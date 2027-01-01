// Regenerate with Node and meshoptimizer 1.2.0. Input coordinates follow
// silverstone-race.mjs. Store all casters facing +X, with Y=0 at the road.
import fs from 'node:fs';
import zlib from 'node:zlib';
const {MeshoptSimplifier:meshopt}=await import(process.env.MESHOPT_MODULE || 'meshoptimizer');
await meshopt.ready;
const out=[];
// Orthographic bottom view of each chassis. The lowest triangle above each
// patch of asphalt controls the amount of occluded ambient light. Higher
// pieces occlude less sky and have a wider transition on the ground.
function underbody(vertices,indices){
 const w=256,h=128,ppm=40,low=new Float32Array(w*h).fill(10);
 for(let k=0;k<indices.length;k+=3){
  const a=indices[k]*3,b=indices[k+1]*3,c=indices[k+2]*3;
  const x=vertices[a]*ppm+w/2-.5,y=vertices[a+2]*ppm+h/2-.5;
  const u=(vertices[b]-vertices[a])*ppm,v=(vertices[b+2]-vertices[a+2])*ppm;
  const s=(vertices[c]-vertices[a])*ppm,t=(vertices[c+2]-vertices[a+2])*ppm;
  const det=u*t-v*s;
  if(Math.abs(det)<1e-7)continue;
  const xmax=Math.min(w-1,x+Math.max(u,s,0)),ymax=Math.min(h-1,y+Math.max(v,t,0));
  for(let j=Math.max(0,Math.ceil(y+Math.min(v,t,0)));j<=ymax;j++){
   for(let i=Math.max(0,Math.ceil(x+Math.min(u,s,0)));i<=xmax;i++){
    const m=((i-x)*t-(j-y)*s)/det,n=((j-y)*u-(i-x)*v)/det;
    if(m<0||n<0||m+n>1)continue;
    low[j*w+i]=Math.min(low[j*w+i],vertices[a+1]*(1-m-n)+vertices[b+1]*m+vertices[c+1]*n);
   }
  }
 }
 const occlusion=new Float32Array(w*h);
 for(let k=0;k<low.length;k++){
  const d=Math.max(0,low[k]);
  if(d>.85)continue;
  const sigma=ppm*(.042+d*.53),r=Math.ceil(2.8*sigma);
  const weight=Math.exp(-d*3.7)/(2*Math.PI*sigma*sigma);
  const x=k%w,y=Math.floor(k/w);
  for(let j=Math.max(0,y-r);j<=Math.min(h-1,y+r);j++)
   for(let i=Math.max(0,x-r);i<=Math.min(w-1,x+r);i++)
    occlusion[j*w+i]+=weight*Math.exp(-((i-x)**2+(j-y)**2)/(2*sigma*sigma));
 }
 return Uint8Array.from(occlusion,v=>Math.min(255,Math.round(255*v)));
}
function write(data){out.push(Buffer.from(data.buffer,data.byteOffset,data.byteLength));}
const teams=['redbull','mclaren','mercedes','alpine','astonmartin','audi','haas','cadillac','racingbulls','williams','ferrari'];
for(const team of teams){
 const key=({redbull:'npc',mclaren:'user'})[team]||team;
 const bytes=zlib.inflateSync(fs.readFileSync('assets/'+key+'_car_glb_deflate_b64.bin'));
 const n=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+n));
 function view(i){
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
  const C=({5125:Uint32Array,5123:Uint16Array,5121:Uint8Array,5126:Float32Array})[a.componentType];
  if(!C||v.byteStride)throw Error('Unexpected accessor format');
  return new C(bytes.buffer,bytes.byteOffset+n+28+(a.byteOffset||0)+(v.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
 }
 const sign=key==='npc'||key==='user'?1:-1;
 const lift=key==='npc'?.075:key==='user'?.577:.5;
 const parts=[];
 let count=0,total=0;
 // Match loadSplitCar for wheel and chassis transforms. Single-mesh cars
 // are uploaded directly by loadAdditionalTeamCar.
 const split=['redbull','mclaren','mercedes','astonmartin','ferrari'].includes(team);
 const nodes=split?doc.nodes:[{mesh:0}];
 for(const node of nodes){
  if(node.mesh==null)continue;
  for(const p of doc.meshes[node.mesh].primitives){
   if(p.indices==null||doc.materials[p.material]?.alphaMode==='BLEND')continue;
   const pos=view(p.attributes.POSITION),idx=view(p.indices);
   parts.push({pos,idx,node});
   count+=pos.length;
   total+=idx.length;
  }
 }
 const vertices=new Float32Array(count),indices=new Uint32Array(total);
 let base=0,cursor=0;
 for(const {pos,idx,node} of parts){
  const s=node.scale||[1,1,1],t=node.translation||[0,0,0],[a,b,c,w]=node.rotation||[0,0,0,1];
  for(let i=0;i<pos.length;i+=3){
   const x=pos[i]*s[0],y=pos[i+1]*s[1],z=pos[i+2]*s[2];
   const dx=2*(b*z-c*y),dy=2*(c*x-a*z),dz=2*(a*y-b*x);
   vertices[base+i]=sign*(x+w*dx+b*dz-c*dy+t[0]);
   vertices[base+i+1]=y+w*dy+c*dx-a*dz+t[1]+lift;
   vertices[base+i+2]=sign*(z+w*dz+a*dy-b*dx+t[2]);
  }
  for(const index of idx)indices[cursor++]=index+base/3;
  base+=pos.length;
 }
 let bottom=Infinity;
 for(const i of indices)bottom=Math.min(bottom,vertices[i*3+1]);
 for(let i=1;i<vertices.length;i+=3)vertices[i]-=bottom;
 // Merge UV seams before simplification. Preserve thin suspension links and
 // wing elements by keeping the position error small on the near mesh.
 const remap=meshopt.generatePositionRemap(vertices,3);
 for(let i=0;i<indices.length;i++)indices[i]=remap[indices[i]];
 const name=Buffer.alloc(16);
 name.write(team);write(name);write(new Float32Array([bottom]));write(underbody(vertices,indices));
 for(const [goal,error] of [[18000,.004],[3600,.014]]){
  let [lod]=meshopt.simplifyWithAttributes(indices,vertices,3,new Float32Array(0),0,[],null,goal*3,error,['Permissive','Prune']);
  if(lod.length>goal*4) [lod]=meshopt.simplifySloppy(lod,vertices,3,null,goal*3,error*2);
  const [map,size]=meshopt.compactMesh(lod);
  if(size>=65536)throw Error('Shadow mesh too large');
  const v=new Int16Array(size*3);
  for(let i=0;i<map.length;i++){
   if(map[i]===0xffffffff)continue;
   for(let j=0;j<3;j++)v[map[i]*3+j]=Math.round(vertices[i*3+j]*8192);
  }
  console.log(team,size,lod.length/3);
  write(new Uint32Array([size,lod.length]));
  write(v); write(new Uint16Array(lod));
  if((v.length+lod.length)%2)write(new Int16Array(1));
 }
}
fs.writeFileSync('assets/lab-casters.bin',zlib.deflateSync(Buffer.concat(out),{level:9}));
