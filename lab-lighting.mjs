// Fixed world-space light maps. Each texel stores the highest sun-facing
// surface at (x,z) projected onto y=0 along one of the three sun directions.
async function inflate(name) {
  const response = await fetch('./assets/' + name + '.bin');
  if (!response.ok) throw Error(name + ' · ' + response.status);
  return new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}

export async function loadDistanceModels(gl, assets) {
  // The index order matches each model loader, including the animated wheels.
  const data = new Uint32Array(await inflate('lab-lod'));
  const models = new Map();
  let cursor = 0;
  for (const asset of assets) {
    const batches = (asset.batches || [asset.batch]).map(batch => {
      if (data[cursor++] !== batch.count) throw Error('远车模型与原车版本不匹配');
      const count = data[cursor++];
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.subarray(cursor, cursor + count), gl.STATIC_DRAW);
      cursor += count;
      return {...batch, ib, count};
    });
    models.set(asset, {...asset, batches});
  }
  if (cursor !== data.length) throw Error('远车索引文件损坏');
  return models;
}

function createCube(gl, bytes, offset) {
  const target = gl.TEXTURE_CUBE_MAP;
  const cube = gl.createTexture();
  gl.bindTexture(target, cube);
  for (let face = 0; face < 6; face++) {
    const size = 256 * 256 * 4;
    const pixels = new Uint8Array(bytes, (offset + face) * size, size);
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  }
  gl.generateMipmap(target);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return cube;
}

function createLightMap(gl, bytes) {
  const target = gl.TEXTURE_2D;
  const texture = gl.createTexture();
  gl.bindTexture(target, texture);
  const small = gl.getParameter(gl.MAX_TEXTURE_SIZE) < 6144;
  const width = small ? 2048 : 4096;
  const height = small ? 3072 : 6144;
  if (small) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) bytes[y*width+x] = bytes[y*8192+x*2];
    }
  }
  gl.texImage2D(target, 0, gl.LUMINANCE, width, height, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes.subarray(0,width*height));
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function makeGrain(gl) {
  // A repeatable, mip-filtered aggregate texture anchored to the circuit.
  let seed = 8221;
  const bytes = new Uint8Array(256*256*4);
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    bytes[i] = seed>>>24;
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return texture;
}

export async function prepareLighting(gl, programs, trackTextures) {
  const bytes = await inflate('lab-probes');
  const cubes = [createCube(gl, bytes, 0),createCube(gl, bytes, 6)];
  const grain = makeGrain(gl);
  const maps = [];
  for (let i = 0; i < 3; i++) {
    maps.push(createLightMap(gl,new Uint8Array(await inflate('sun-'+i))));
  }
  const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
  const samples = anisotropy ? Math.min(4, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
  for (const tex of trackTextures) {
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  const uniforms = programs.map(program => {
    const loc = name => gl.getUniformLocation(program,name);
    gl.useProgram(program);
    gl.uniform1i(loc('uMap'),1);
    gl.uniform1i(loc('uProbe'),2);
    gl.uniform1i(loc('uGrain'),3);
    return {program, mode:loc('uLighting'),sun:loc('uLightDir'),eye:loc('uLightEye'),tone:loc('uEvening')};
  });
  let filtered;
  return (options, sun, eye, onStraight) => {
    if (filtered !== options.lighting) {
      filtered = options.lighting;
      gl.activeTexture(gl.TEXTURE0);
      for (const texture of trackTextures) {
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filtered?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
        if(anisotropy) gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,filtered?samples:1);
      }
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,maps[options.sun]);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,cubes[onStraight?0:1]);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,grain);
    gl.activeTexture(gl.TEXTURE0);
    for(const u of uniforms){
      gl.useProgram(u.program);
      gl.uniform3fv(u.sun,sun);
      gl.uniform3fv(u.eye,eye);
      gl.uniform1f(u.tone,options.sun===2?1:0);
      gl.uniform3f(u.mode,+options.lighting,+options.shadow,+options.reflections);
    }
  };
}

// All cars share one dynamic buffer. The shadow footprint follows local
// road height and extends opposite the sun in each car's local frame.
export function contactRenderer(gl, shader, heightAt) {
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`
    attribute vec3 aWorld;
    attribute vec4 aFootprint;
    varying highp vec3 shadowWorld;
    uniform mat4 uVP;
    varying vec4 footprint;
    void main(){
      gl_Position=uVP*vec4(aWorld,1.);
      footprint=aFootprint;shadowWorld=aWorld;
    }`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec4 footprint;
    uniform float uDirect;
    varying highp vec3 shadowWorld;
    uniform highp vec3 uSun;
    uniform highp sampler2D uMap;
    // Sweep each soft ellipse along the projection of its support, so a
    // low sun never detaches the wing or wheel from its contact patch.
    float sweep(vec2 p,vec2 end,vec2 radius){
      p/=radius;end/=radius;
      vec2 d=p-end*clamp(dot(p,end)/max(dot(end,end),.001),0.,1.);
      return 1.-smoothstep(.10,1.,dot(d,d));
    }
    void main(){
      vec2 p=footprint.xy,shift=footprint.zw;
      vec2 wheel=abs(p+vec2(.19,0.))-vec2(1.43,.64);
      float contact=sweep(p+vec2(1.37,0.),vec2(2.53,0.),vec2(.82,.87))*.7;
      contact=max(contact,sweep(wheel,vec2(0.),vec2(.49,.29))*.83);
      float shade=sweep(p+vec2(1.32,0.),shift*.8+vec2(1.95,0.),vec2(.71,.63));
      shade=max(shade,sweep(p+vec2(1.46,0.),shift*.83-vec2(.44,0.),vec2(.53,.84))*.84);
      shade=max(shade,sweep(p-vec2(1.26,0.),shift*.18+vec2(.77,0.),vec2(.39,.94))*.78);
      vec2 tireShift=shift*.35;
      vec2 tire=abs(p+vec2(.19,0.)-tireShift*.5)-vec2(1.43,.64);
      shade=max(shade,sweep(tire,vec2(0.),vec2(.43,.25)+abs(tireShift)*.5));
      highp vec2 uv=(shadowWorld.xz-shadowWorld.y*uSun.xz/uSun.y)/vec2(1280.,1920.)+.5;
      float lit=1.-smoothstep(.45,1.15,texture2D(uMap,uv).r*51.-12.-shadowWorld.y);
      gl_FragColor=vec4(.018,.027,.046,max(contact,shade*uDirect*lit));
    }`));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const world=gl.getAttribLocation(program,'aWorld');
  const local=gl.getAttribLocation(program,'aFootprint');
  const vpLoc=gl.getUniformLocation(program,'uVP');
  const direct=gl.getUniformLocation(program,'uDirect');
  const light=gl.getUniformLocation(program,'uSun');
  const map=gl.getUniformLocation(program,'uMap');
  const buffer=gl.createBuffer();
  const vertices=new Float32Array(22*6*7);
  const corners=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];
  return (vp,field,showField,sun,cloud)=>{
    let i=0;
    for(const car of field){
      if(car.retired||(!car.player&&!showField))continue;
      const {x,z,heading}=car.pose;
      const c=Math.cos(heading),s=Math.sin(heading);
      const dx=-(sun[0]*c+sun[2]*s)/sun[1];
      const dz=(sun[0]*s-sun[2]*c)/sun[1];
      for(const [a,b] of corners){
        const u=a*2.6+dx*(.5+.5*a*Math.sign(dx));
        const v=b*1.24+dz*(.5+.5*b*Math.sign(dz));
        const X=x+c*u-s*v,Z=z+s*u+c*v;
        vertices.set([X,heightAt(X,Z)+.035,Z,u,v,dx,dz],i);
        i+=7;
      }
    }
    gl.useProgram(program);
    gl.uniformMatrix4fv(vpLoc,false,vp);
    gl.uniform1f(direct,cloud ? .11 : .51);
    gl.uniform3fv(light,sun);
    gl.uniform1i(map,1);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(world);
    gl.enableVertexAttribArray(local);
    gl.vertexAttribPointer(world,3,gl.FLOAT,false,28,0);
    gl.vertexAttribPointer(local,4,gl.FLOAT,false,28,12);
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilMask(0);
    gl.stencilFunc(gl.EQUAL,1,1);
    gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,i/7);
    gl.disable(gl.BLEND);
    gl.stencilMask(255);
    gl.disable(gl.STENCIL_TEST);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  };
}
