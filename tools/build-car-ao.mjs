// From the Lab root: g++ -O3 -fopenmp tools/bake-car-ao.cpp -lembree4 -o /tmp/bake-car-ao
// node tools/build-car-ao.mjs /tmp/bake-car-ao
import fs from 'node:fs';
import zlib from 'node:zlib';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const blocks=[];
const raw=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
// Match each loader's batch order exactly, even for transparent receivers.
// Keep animated wheels separate so they don't spin a baked chassis shadow.
const teams=['user','mercedes','alpine','astonmartin','audi','haas','cadillac','racingbulls','williams','ferrari','npc'];
for(const key of teams){
 const bytes=zlib.inflateSync(fs.readFileSync('assets/'+key+'_car_glb_deflate_b64.bin'));
 const n=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+n));
 function view(i){
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
  const C=({5125:Uint32Array,5123:Uint16Array,5121:Uint8Array,5126:Float32Array})[a.componentType];
  if(!C||v.byteStride)throw Error('Unexpected accessor format');
  return new C(bytes.buffer,bytes.byteOffset+n+28+(a.byteOffset||0)+(v.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
 }
 const nodes=key==='npc'?doc.nodes:doc.meshes.map((_,mesh)=>({mesh}));
 const parts=[];
 for(const node of nodes){
  if(node.mesh==null)continue;
  for(const p of doc.meshes[node.mesh].primitives){
   if(p.indices==null||(key==='ferrari'&&!p.indices))continue;
   const mat=doc.materials[p.material],alpha=mat.pbrMetallicRoughness?.baseColorFactor?.[3]??1;
   const pos=view(p.attributes.POSITION),normal=view(p.attributes.NORMAL),idx=view(p.indices);
   const cast=mat.alphaMode!=='BLEND'&&(mat.alphaMode!=='MASK'||alpha>=(mat.alphaCutoff??.5));
   const wheel=key==='npc'&&/^(Front|Rear)_(Left|Right)$/.test(node.name)?node.name:
      key==='user'&&p.extras.animationGroup!=='body'?p.extras.animationGroup:null;
   parts.push({pos,normal,idx,cast,wheel,node});
  }
 }
 for(const group of new Set(parts.map(p=>p.wheel))){
  // The body sees the wheels in their rest pose. A moving wheel sees only its own parts.
  const batch=group===null?parts:parts.filter(p=>p.wheel===group);
  const nv=batch.reduce((s,p)=>s+p.pos.length/3,0);
  const ni=batch.reduce((s,p)=>s+(p.cast?p.idx.length:0),0);
  const xyz=new Float32Array(nv*3),normals=new Float32Array(nv*3),ids=new Uint32Array(ni);
  let cursor=0,base=0;
  for(const p of batch){
   const {node,pos,normal,idx}=p;
   const s=node.scale||[1,1,1],t=node.translation||[0,0,0],[a,b,c,w]=node.rotation||[0,0,0,1];
   for(const isNormal of [false,true]){
    const src=isNormal?normal:pos,dst=isNormal?normals:xyz;
    for(let i=0;i<src.length;i+=3){
     const x=src[i]*(isNormal?1/s[0]:s[0]),y=src[i+1]*(isNormal?1/s[1]:s[1]),z=src[i+2]*(isNormal?1/s[2]:s[2]);
     const dx=2*(b*z-c*y),dy=2*(c*x-a*z),dz=2*(a*y-b*x);
     dst[base+i]=x+w*dx+b*dz-c*dy+(isNormal?0:t[0]);
     dst[base+i+1]=y+w*dy+c*dx-a*dz+(isNormal?0:t[1]);
     dst[base+i+2]=z+w*dz+a*dy-b*dx+(isNormal?0:t[2]);
    }
   }
   if(p.cast)for(const i of idx)ids[cursor++]=i+base/3;
   p.start=base/3;
   base+=pos.length;
  }
  const input=Buffer.concat([new Uint32Array([nv,ni]),xyz,normals,ids].map(raw));
  const proc=spawn(process.argv[2],[],{stdio:['pipe','pipe','inherit']});
  const chunks=[];
  proc.stdout.on('data',chunk=>chunks.push(chunk));
  proc.stdin.end(input);
  const [code]=await once(proc,'close');
  if(code!==0)throw Error('Baker failed '+code);
  const result=Buffer.concat(chunks);
  if(result.length!==nv)throw Error('Incomplete bake');
  for(const p of batch)if(p.wheel===group)p.ao=result.subarray(p.start,p.start+p.pos.length/3);
 }
 for(const p of parts)blocks.push(raw(new Uint32Array([p.idx.length,p.ao.length])),p.ao);
 console.log(key,parts.length,parts.reduce((s,p)=>s+p.ao.length,0));
}
fs.writeFileSync('assets/lab-car-ao.bin',zlib.deflateSync(Buffer.concat(blocks),{level:9}));
