export async function loadSplitCar(gl,full,team,modelName,configureCarTexture){
   const dv=new DataView(full);
   if(dv.getUint32(0,true)!==0x46546c67)throw new Error('Split car GLB header is invalid.');
   const jsonLength=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(full,20,jsonLength)));
   const binHead=20+jsonLength,binType=dv.getUint32(binHead+4,true);
   if(binType!==0x004e4942)throw new Error('Split car binary chunk is missing.');
   const binStart=binHead+8;
   function accessorData(i,kind){
     const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],off=binStart+(v.byteOffset||0)+(a.byteOffset||0);
     if(kind==='f32')return new Float32Array(full,off,a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]));
     if(kind==='u32'){if(a.componentType===5123)return new Uint32Array(new Uint16Array(full,off,a.count));if(a.componentType===5121)return new Uint32Array(new Uint8Array(full,off,a.count));if(a.componentType===5125)return new Uint32Array(full,off,a.count);throw new Error('Unsupported car index format');}
     throw new Error('Unsupported Split car accessor');
   }
   function buffer(target,data){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;}
   const textureCache=new Map();
   async function loadTextureForMaterial(materialIndex){
     const mat=doc.materials[materialIndex]||{};
     const texIndex=mat.pbrMetallicRoughness&&mat.pbrMetallicRoughness.baseColorTexture?mat.pbrMetallicRoughness.baseColorTexture.index:null;
     if(texIndex==null)return null;
     const imageIndex=doc.textures[texIndex]&&doc.textures[texIndex].source;
     if(imageIndex==null)throw new Error('Split car material references a missing image.');
     if(textureCache.has(imageIndex))return textureCache.get(imageIndex);
     const image=doc.images[imageIndex],iv=doc.bufferViews[image.bufferView],offset=binStart+(iv.byteOffset||0),bytes=new Uint8Array(full,offset,iv.byteLength);
     const bitmap=await createImageBitmap(new Blob([bytes],{type:image.mimeType||'image/png'}));
     const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);configureCarTexture(bitmap);
     bitmap.close();textureCache.set(imageIndex,tex);return tex;
   }
   const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
   const steeringBounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
   const smokeTyres=[],batches=[],wheelCenters=[[0,0,0]],wheelAxes=[[0,0,1]],groups={Front_Left:1,Front_Right:2,Rear_Left:3,Rear_Right:4,WHEEL_FL:1,WHEEL_FR:2,WHEEL_RL:3,WHEEL_RR:4,STEERING_WHEEL:5};
   function transformed(node,values,normal=false){
    const out=new Float32Array(values.length),q=node.rotation||[0,0,0,1],scale=node.scale||[1,1,1],t=node.translation||[0,0,0];
    for(let i=0;i<values.length;i+=3){const x=values[i]*(normal?1/scale[0]:scale[0]),y=values[i+1]*(normal?1/scale[1]:scale[1]),z=values[i+2]*(normal?1/scale[2]:scale[2]);
     const tx=2*(q[1]*z-q[2]*y),ty=2*(q[2]*x-q[0]*z),tz=2*(q[0]*y-q[1]*x);
     let rx=x+q[3]*tx+q[1]*tz-q[2]*ty,ry=y+q[3]*ty+q[2]*tx-q[0]*tz,rz=z+q[3]*tz+q[0]*ty-q[1]*tx;
     if(normal){const len=Math.hypot(rx,ry,rz)||1;rx/=len;ry/=len;rz/=len;}
     out.set([rx+(normal?0:t[0]),ry+(normal?0:t[1]),rz+(normal?0:t[2])],i);
    }return out;
   }
   for(const node of doc.nodes){if(node.mesh==null)continue;const group=groups[node.name]||0;
    if(group){wheelCenters[group]=node.translation||[0,0,0];const [qx,qy,qz,qw]=node.rotation||[0,0,0,1];wheelAxes[group]=[2*(qx*qz+qw*qy),2*(qy*qz-qw*qx),1-2*(qx*qx+qy*qy)];}
    for(const pr of doc.meshes[node.mesh].primitives){
     const ids=accessorData(pr.indices,'u32');
     const tex=await loadTextureForMaterial(pr.material);
     const positions=transformed(node,accessorData(pr.attributes.POSITION,'f32'));
     for(let k=0;k<positions.length;k+=3)for(let axis=0;axis<3;axis++){
       bounds.min[axis]=Math.min(bounds.min[axis],positions[k+axis]);
       bounds.max[axis]=Math.max(bounds.max[axis],positions[k+axis]);
       if(group===5){
         steeringBounds.min[axis]=Math.min(steeringBounds.min[axis],positions[k+axis]);
         steeringBounds.max[axis]=Math.max(steeringBounds.max[axis],positions[k+axis]);
       }
     }
     if(group===1||group===2){
       const [axle,,side]=wheelCenters[group],sign=team==='redbull'||team==='mclaren'?1:-1;
       const tyre=smokeTyres[group-1]??={axle:axle*sign,side:side*sign,radius:0,halfWidth:0};
       for(let k=0;k<positions.length;k+=3){
         tyre.radius=Math.max(tyre.radius,Math.abs(positions[k]-axle));
         tyre.halfWidth=Math.max(tyre.halfWidth,Math.abs(positions[k+2]-side));
       }
     }
      const material=doc.materials[pr.material]||{};const batch={name:team==='ferrari'?doc.meshes[node.mesh].name:material.name,materialName:material.name,group,alphaMode:material.alphaMode||'OPAQUE',alphaCutoff:material.alphaCutoff==null?0.5:material.alphaCutoff,baseColorFactor:(material.pbrMetallicRoughness&&material.pbrMetallicRoughness.baseColorFactor)||[1,1,1,1],count:ids.length,ib:buffer(gl.ELEMENT_ARRAY_BUFFER,ids),pb:buffer(gl.ARRAY_BUFFER,positions),nb:buffer(gl.ARRAY_BUFFER,transformed(node,accessorData(pr.attributes.NORMAL,'f32'),true)),uvb:buffer(gl.ARRAY_BUFFER,accessorData(pr.attributes.TEXCOORD_0,'f32')),tex};
     batches.push(batch);
   }
   }
   if([1,2,3,4,5].some(i=>!wheelCenters[i]))throw Error(modelName+' is missing a wheel or steering node');
   const mounts=doc.nodes.filter(node=>node.mesh==null);
   if(team==='mclaren')wheelAxes[5]=[1,0,0];
   // The front tread rings already include camber in these two GLBs.
   if(team==='mclaren'||team==='astonmartin'){
     const leftTilt=(team==='mclaren'?-4.03613:2.89972)*Math.PI/180;
     const y=Math.sin(leftTilt),z=Math.cos(leftTilt);
     wheelAxes[1]=[0,y,z];
     wheelAxes[2]=[0,-y,z];
   }
   return {batches,bounds,steeringBounds,smokeTyres,wheelCenters,wheelAxes,mounts,team,modelName};
}
