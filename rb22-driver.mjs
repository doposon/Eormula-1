export async function loadDriver(gl) {
  const root = new URL('./assets/rb22-driver/', import.meta.url);
  async function read(file, method) {
    const res = await fetch(new URL(file + "?v=6", root));
    if (!res.ok) throw Error('RB22 driver: ' + file);
    return res[method]();
  }
  const [mesh, uv, indices, data, blob] = await Promise.all([
    read('mesh.json','json'), read('uv.bin','arrayBuffer'), read('indices.bin','arrayBuffer'),
    read('poses.bin','arrayBuffer'), read('suit.jpg','blob')
  ]);
  const bitmap = await createImageBitmap(blob);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,bitmap);
  gl.generateMipmap(gl.TEXTURE_2D);
  bitmap.close();
  function buffer(target, values, usage=gl.STATIC_DRAW) {
    const id=gl.createBuffer();
    gl.bindBuffer(target,id);
    gl.bufferData(target,values,usage);
    return id;
  }
  const positions=new Float32Array(mesh.vertices*3), normals=new Float32Array(positions.length);
  const batch={tex, pb:buffer(gl.ARRAY_BUFFER,positions,gl.DYNAMIC_DRAW),
    nb:buffer(gl.ARRAY_BUFFER,normals,gl.DYNAMIC_DRAW),uvb:buffer(gl.ARRAY_BUFFER,new Float32Array(uv)),
    ib:buffer(gl.ELEMENT_ARRAY_BUFFER,Uint32Array.from(new Uint16Array(indices)))};
  const poses=new Int16Array(data), stride=mesh.vertices*6;
  let previous=-1;
  return (angle,cockpit)=>{
    const sample=Math.max(0,Math.min(10,5+angle*180/Math.PI/15));
    if(sample!==previous){
      const lo=Math.floor(sample), hi=Math.min(10,lo+1), mix=sample-lo;
      for(let i=0;i<stride;i++){
        const v=(poses[lo*stride+i]*(1-mix)+poses[hi*stride+i]*mix)/16000;
        const component=i%6, j=Math.floor(i/6)*3+component%3;
        (component<3?positions:normals)[j]=v;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,batch.pb);gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);
      gl.bindBuffer(gl.ARRAY_BUFFER,batch.nb);gl.bufferSubData(gl.ARRAY_BUFFER,0,normals);
      previous=sample;
    }
    batch.count=cockpit?mesh.cockpit:mesh.total;
    return batch;
  };
}
