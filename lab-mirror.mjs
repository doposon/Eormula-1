export function makeMirror(gl, shader, sceneTarget, {scale=1, facadeHeight}={}) {
  const imported=facadeHeight!==undefined;
  const surfaces=new Map([
    [.26,[16,17,18,20,35,46,49,51,68]], // stands and bridges
    [.52,[19,23,24,33,36,39,40,42,50]], // concrete and pit buildings
    [.21,[21,25,26]],                   // windows
    [.32,[1,31,34]]                     // trackside barriers
  ].flatMap(([tone,ids])=>ids.map(id=>[id,tone])));
  const chunks=[];
  let count=0;
  function collect(id,positions,indices){
    const tone=surfaces.get(id);
    if(!tone&&!imported)return;
    const data=new Float32Array(indices.length*4);
    let i=0;
    for(let k=0;k<indices.length;k+=3){
      const a=3*indices[k],b=3*indices[k+1],c=3*indices[k+2];
      const ux=positions[b]-positions[a],uy=positions[b+1]-positions[a+1],uz=positions[b+2]-positions[a+2];
      const vx=positions[c]-positions[a],vy=positions[c+1]-positions[a+1],vz=positions[c+2]-positions[a+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      const area2=Math.sqrt(x*x+y*y+z*z);
      if(imported){
        // City meshes can be dense. Reflect large above-road facades only;
        // the shared pass still reflects cars and blends in the sky.
        if(area2*scale*scale<32||Math.abs(z)>.8*area2||
           Math.min(positions[a+2],positions[b+2],positions[c+2])>=-facadeHeight/scale)continue;
      }else if(area2<1.2)continue;
      const light=(imported?.31:tone)*(.8+.2*Math.abs(z)/area2);
      for(let j=k;j<k+3;j++){
        const n=indices[j]*3;
        data[i++]=positions[n]*scale;data[i++]=-positions[n+2]*scale;data[i++]=positions[n+1]*scale;data[i++]=light;
      }
    }
    if(i){chunks.push(data.slice(0,i));count+=i/4;}
  }

  function upload(track){
    const size=gl.TEXTURE_2D,fb=gl.createFramebuffer(),tex=gl.createTexture();
    const width=512,height=288;
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.bindTexture(size,tex);
    gl.texImage2D(size,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(size,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(size,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(size,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,size,tex,0);
    const depth=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,width,height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    const ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    gl.useProgram(track);
    gl.uniform1i(gl.getUniformLocation(track,'uMirror'),4);
    const planeLoc=gl.getUniformLocation(track,'uRoadPlane');
    const enabled=gl.getUniformLocation(track,'uMirrorActive');
    if(!ready){
      gl.deleteFramebuffer(fb);gl.deleteTexture(tex);gl.deleteRenderbuffer(depth);
      return ()=>{gl.useProgram(track);gl.uniform1f(enabled,0);};
    }
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,count*16,gl.STATIC_DRAW);
    let offset=0;
    for(const chunk of chunks){
      gl.bufferSubData(gl.ARRAY_BUFFER,offset,chunk);
      offset+=chunk.byteLength;
    }
    chunks.length=0;
    const program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,`
      attribute vec4 aSource;
      uniform mat4 uVP;
      uniform vec4 uPlane;
      uniform vec3 uEye;
      varying vec3 info;
      void main(){
        float h=dot(vec4(aSource.xyz,1.),uPlane);
        gl_Position=uVP*vec4(aSource.xyz-2.*h*uPlane.xyz,1.);
        info=vec3(h,length(uEye-aSource.xyz),aSource.w);
      }`));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec3 info;
      uniform bool uHDR;
      void main(){
        if(info.x<.02)discard;
        float weight=smoothstep(.02,.42,info.x)*(1.-smoothstep(50.,115.,info.y));
        vec3 rgb=vec3(.88,.94,1.)*info.z;
        gl_FragColor=vec4((uHDR?rgb*rgb:rgb)*weight,weight);
      }`));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const hdrLoc=gl.getUniformLocation(program,'uHDR');
    const vertex=gl.getAttribLocation(program,'aSource');
    const vpLoc=gl.getUniformLocation(program,'uVP');
    const plane=gl.getUniformLocation(program,'uPlane');
    const camera=gl.getUniformLocation(program,'uEye');
    const car=gl.createProgram();
    gl.attachShader(car,shader(gl.VERTEX_SHADER,`
      attribute vec3 aPoint, aColor;
      uniform mat4 uVP;
      uniform vec3 uCenter;
      uniform vec2 uHeading;
      uniform float uScale;
      uniform vec3 uNormal;
      varying mediump vec3 tint;
      void main(){
        vec3 p=aPoint/8192.;
        vec2 d=vec2(dot(p.xz,vec2(uHeading.x,-uHeading.y)),dot(p.xz,uHeading.yx));
        vec3 offset=vec3(d.x,p.y,d.y)*uScale;
        vec3 reflected=uCenter+offset-2.*dot(offset,uNormal)*uNormal;
        gl_Position=uVP*vec4(reflected,1.);
        tint=aColor*(.38+.37*smoothstep(.02,.7,p.y))+.025;
      }`));
    gl.attachShader(car,shader(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying mediump vec3 tint;
      uniform bool uHDR;
      uniform float uFade;
      void main(){gl_FragColor=vec4((uHDR?tint*tint:tint)*uFade,uFade);}`));
    gl.linkProgram(car);
    if(!gl.getProgramParameter(car,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(car));
    const point=gl.getAttribLocation(car,'aPoint'),color=gl.getAttribLocation(car,'aColor');
    const loc=name=>gl.getUniformLocation(car,name);
    const carHDR=loc('uHDR'),carVP=loc('uVP'),center=loc('uCenter'),heading=loc('uHeading'),normal=loc('uNormal'),fade=loc('uFade'),carScale=loc('uScale');
    function drawCars(vp,eye,field,showField,shapes,contact,visible){
      gl.useProgram(car);
      gl.uniform1i(carHDR,+sceneTarget.active);
      gl.uniformMatrix4fv(carVP,false,vp);
      gl.enableVertexAttribArray(point);
      for(const entry of field){
        if(entry.retired || (!entry.player && !showField))continue;
        const {x,z,heading:yaw}=entry.pose;
        const distance=Math.hypot(x-eye[0],z-eye[2]);
        if(distance>=45)continue;
        const mesh=shapes.mirrorMesh(entry.team);
        gl.uniform1f(carScale,shapes.scale(entry.team));
        const hit=contact(x,z);
        if(!mesh||!hit||!visible(vp,[x,hit.height-.5,z,3.1]))continue;
        const {height,gradX,gradZ}=hit;
        const k=1/Math.hypot(gradX,1,gradZ);
        gl.uniform3f(normal,-gradX*k,k,-gradZ*k);
        gl.uniform3f(center,x,height,z);
        gl.uniform2f(heading,Math.cos(yaw),Math.sin(yaw));
        gl.uniform1f(fade,Math.min(1,(45-distance)/15));
        gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pos);
        gl.vertexAttribPointer(point,3,gl.SHORT,false,0,0);
        if(mesh.color){
          gl.enableVertexAttribArray(color);
          gl.bindBuffer(gl.ARRAY_BUFFER,mesh.color);
          gl.vertexAttribPointer(color,3,gl.UNSIGNED_BYTE,true,0,0);
        }else{
          gl.disableVertexAttribArray(color);
          gl.vertexAttrib3f(color,.13,.14,.16);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ids);
        gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
      }
    }
    return (vp,eye,x,z,surface,field,showField,shapes,contact,visible)=>{
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(size,tex);
      gl.activeTexture(gl.TEXTURE0);
      gl.useProgram(track);
      gl.uniform1f(enabled,surface?1:0);
      if(!surface)return;
      const {height:h,gradX:dx,gradZ:dz}=surface;
      const scale=1/Math.hypot(dx,1,dz);
      const eq=[-dx*scale,scale,-dz*scale,(dx*x+dz*z-h)*scale];
      gl.uniform4fv(planeLoc,eq);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.viewport(0,0,width,height);
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.useProgram(program);
      gl.uniform1i(hdrLoc,+sceneTarget.active);
      gl.uniformMatrix4fv(vpLoc,false,vp);
      gl.uniform4fv(plane,eq);
      gl.uniform3fv(camera,eye);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.enableVertexAttribArray(vertex);
      gl.vertexAttribPointer(vertex,4,gl.FLOAT,false,0,0);
      if(count)gl.drawArrays(gl.TRIANGLES,0,count);
      if(shapes && field)drawCars(vp,eye,field,showField,shapes,contact,visible);
      sceneTarget.bind();
      gl.clearColor(.69,.83,.97,1);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    };
  }
  return {collect,upload};
}
