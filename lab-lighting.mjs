// Fixed world-space light maps. Each texel stores the highest sun-facing
// surface at (x,z) projected onto y=0 along one of the three sun directions.
async function inflate(name) {
  const response = await fetch('./assets/' + name + '.bin');
  if (!response.ok) throw Error(name + ' · ' + response.status);
  return new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}

// Two bytes per vertex, environment visibility and coating mask. Share the
// normalized byte buffer with both LODs and every instance of the same car.
export async function loadCarSurfaces(gl) {
  const data = new DataView(await inflate('lab-surface'));
  return assets => {
    let offset=0;
    for (const asset of assets) {
      // Only the optional, single-batch teams can be absent in practice.
      const batches = asset?.batches || [asset?.batch];
      for (const batch of batches) {
        const count=data.getUint32(offset,true), size=data.getUint32(offset+4,true);
        offset+=8;
        if (batch && !batch.ao) {
          gl.bindBuffer(gl.ARRAY_BUFFER,batch.pb);
          if (count!==batch.count || size*12!==gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE))
            throw Error('赛车遮蔽数据与车型不匹配');
          batch.ao=gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER,batch.ao);
          gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(data.buffer,offset,2*size),gl.STATIC_DRAW);
          batch.surface=surfaceProfile(batch);
        }
        offset+=2*size;
      }
    }
    if (offset!==data.byteLength) throw Error('赛车遮蔽文件损坏');
  };
}

// Perceptual roughness, metal fraction, reflection strength, mixed-atlas flag.
// Most GLBs export a single base-colour atlas or identical roughness values.
function surfaceProfile(batch) {
  const name=(batch.materialName||batch.name||'').toLowerCase();
  // A negative fourth component specifies a small minimum indirect
  // bounce for recessed controls. A positive value flags mixed atlases.
  if (/steeringwheel|_sw|carbon[.]sw|lcd|sw_decals|kers_|clearled|vehicle_revs/.test(name)) return [.68,0,.065,-.58];
  if (/tread|sidewall|tyre|tire/.test(name)) return [.86,0,.055,0];
  if (/discs|wheel_hub|chrome|exhaust/.test(name)) return [.41,.61,.53,0];
  if (batch.group) return [.79,0,.10,0];
  if (/carbon/.test(name)) return [.65,0,.12,0];
  if (/glass|mirror/.test(name)) return [.28,.09,.51,0];
  if (/decal|number/.test(name)) return [.39,0,.34,0];
  if (/paint|_color/.test(name)) return [.265,0,.87,0];
  if (/detail|generic/.test(name)) return [.55,.12,.32,0];
  if (/body/.test(name)) return [.28,0,.82,1];
  return [.59,0,.22,0];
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
    const size = 128 * 128 * 4;
    const pixels = new Uint8Array(bytes, offset + face * size, size);
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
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

export function aggregateBytes() {
  // A repeatable, mip-filtered aggregate texture anchored to the circuit.
  let seed = 8221;
  const bytes = new Uint8Array(256*256*4);
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    bytes[i] = seed>>>24;
  }
  return bytes;
}
function makeGrain(gl) {
  const bytes=aggregateBytes();
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return texture;
}

export async function prepareLighting(gl, programs, trackTextures, circuit) {
  const bytes = await inflate('lab-track-probes');
  const count = new Uint32Array(bytes,0,1)[0];
  const start = 4+4*count, stride = 128*128*4*6;
  if(count<2 || start+stride*count!==bytes.byteLength)throw Error('银石反射数据损坏');
  const at = Array.from(new Float32Array(bytes,4,count));
  const cubes = at.map((_,i)=>createCube(gl,bytes,start+i*stride));
  at.push(circuit.length);
  let hint,previousX,previousZ;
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
    const mapScale=gl.getParameter(gl.MAX_TEXTURE_SIZE)<6144?2:1;
    gl.uniform2f(loc('uMapStep'),mapScale/4096,mapScale/6144);
    gl.uniform1i(loc('uProbe'),2);
    gl.uniform1i(loc('uNextProbe'),7);
    gl.uniform1i(loc('uGrain'),3);
    return {program, tuning:loc('uFinish'),blend:loc('uProbeMix'),mode:loc('uLighting'),sun:loc('uLightDir'),eye:loc('uLightEye'),tone:loc('uEvening')};
  });
  let filtered;
  return (options, sun, eye, x, z) => {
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
    // Cache the circuit search locally. Recover from a seek, reset or
    // teleport by reacquiring the nearest segment across the whole lap.
    if(x!==previousX||z!==previousZ){
      const local=Math.abs(x-previousX)+Math.abs(z-previousZ)<50;
      hint=circuit.project(x,z,local?hint:undefined).progress;
      previousX=x;previousZ=z;
    }
    // project() intentionally tracks signed, unwrapped race distance.
    // Only the lookup wraps. Never extrapolate the last two cubemaps.
    const distance=((hint%circuit.length)+circuit.length)%circuit.length;
    let i=0;
    while(i<count-1 && distance>=at[i+1])i++;
    const t=Math.min(1,Math.max(0,(distance-at[i])/(at[i+1]-at[i])));
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,cubes[i]);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,cubes[(i+1)%count]);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,grain);
    gl.activeTexture(gl.TEXTURE0);
    for(const u of uniforms){
      gl.useProgram(u.program);
      if(u.tuning)gl.uniform2f(u.tuning,options.paintReflection??1,options.lightContrast??1);
      if(u.blend)gl.uniform1f(u.blend,t*t*(3-2*t));
      gl.uniform3fv(u.sun,sun);
      gl.uniform3fv(u.eye,eye);
      gl.uniform1f(u.tone,options.sun===2?1:0);
      gl.uniform3f(u.mode,+options.lighting,+options.shadow,+options.reflections);
    }
  };
}

// Each car gets a separate 8 x 6 m patch in a sun-space atlas. The player
// gets twice the linear resolution. The same texture serves all cameras.
export async function createCarShadows(gl, shader, roadAt, visible, visibilityGLSL, carProg) {
  const [bytes,colors]=await Promise.all([
    inflate('lab-casters'),
    inflate('lab-mirror-colors').catch(()=>null)
  ]);
  const paint=colors && new DataView(colors);
  let colorOffset=0;
  const models=new Map();
  const receivers=new Map();
  const projection=gl.getUniformLocation(carProg,'uProjection');
  const crop=gl.getUniformLocation(carProg,'uCrop');
  gl.useProgram(carProg);
  gl.uniform1i(gl.getUniformLocation(carProg,'uSelfMap'),5);
  // Transform model-space receivers into the very same tile as their caster.
  function bind(car,enabled){
    const job=enabled && receivers.get(car);
    if(!job){gl.uniform3f(crop,0,0,0);return;}
    const {dx,dz,col,row,scale,model}=job;
    const sign=car.team==='mclaren'||car.team==='redbull'?1:-1;
    const lift=car.team==='mclaren'?.577:car.team==='redbull'?.075:.5;
    gl.uniform4f(projection,dx,dz,sign,lift-model.bottom);
    gl.uniform3f(crop,col,row,scale);
  }
  const bottoms=new Uint8Array(256*128*16);
  const texture=(w,h,format,pixels)=>{
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,format,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  };
  function buffer(target,values){
    const b=gl.createBuffer();
    gl.bindBuffer(target,b);
    gl.bufferData(target,values,gl.STATIC_DRAW);
    return b;
  }
  let offset=0;
  while(offset<bytes.byteLength){
    const name=new TextDecoder().decode(new Uint8Array(bytes,offset,16)).replace(/\0+$/,'');
    offset+=16;
    const bottom=new Float32Array(bytes,offset,1)[0];offset+=4;
    const row=models.size;
    bottoms.set(new Uint8Array(bytes,offset,256*128),row*256*128);
    offset+=256*128;
    const levels=[];
    for(let i=0;i<2;i++){
      const [size,count]=new Uint32Array(bytes,offset,2);offset+=8;
      const pos=buffer(gl.ARRAY_BUFFER,new Int16Array(bytes,offset,size*3));offset+=size*6;
      const ids=buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(bytes,offset,count));offset+=count*2;
      offset=(offset+3)&~3;
      // The reflection shares the far shadow geometry, including its wheel
      // contact datum. Colour data is optional for an older local installation.
      let color;
      if(i===1 && paint && colorOffset+20+size*3<=paint.byteLength){
        const team=new TextDecoder().decode(new Uint8Array(colors,colorOffset,16)).replace(/\0+$/,'');
        if(team===name && paint.getUint32(colorOffset+16,true)===size){
          color=buffer(gl.ARRAY_BUFFER,new Uint8Array(colors,colorOffset+20,size*3));
          colorOffset+=20+size*3;
        }
      }
      levels.push({pos,ids,count,color});
    }
    models.set(name,{bottom,levels,row});
  }
  const ao=texture(256,2048,gl.LUMINANCE,bottoms);
  const width=1792,height=1152; // Seven by six tiles, including four by four for the player.
  const atlas=texture(width,height,gl.RGBA,null);
  const fb=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,atlas,0);
  const depth=gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,width,height);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,null);
  if(!complete)throw Error('无法创建赛车阴影缓冲区');
  function program(vs,fs){
    const p=gl.createProgram();
    gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));
    gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  // For a vertex P the ray hits horizontal ground at P.xz - P.y * L.xz/L.y.
  // Center the atlas crop half a metre up the car, so long evening shadows fit.
  const cast=program(`
    attribute vec3 aPoint;
    uniform vec2 uSlope;
    varying highp float h;
    void main(){
      vec3 p=aPoint/8192.;
      h=p.y;
      vec2 flatPoint=p.xz+(p.y-.5)*uSlope;
      gl_Position=vec4(flatPoint/vec2(4.,3.),.95-1.5*p.y,1.);
    }`,`
    precision highp float;
    varying highp float h;
    void main(){
      // RG retain the ground filter. BA encode height up to 1.4 m,
      // sampled at texel centres so empty sky never becomes a blocker.
      float q=clamp(h/1.4,0.,1.)*255.;
      gl_FragColor=vec4(1.,h,floor(q)/255.,fract(q));
    }`);
  const point=gl.getAttribLocation(cast,'aPoint');
  const slope=gl.getUniformLocation(cast,'uSlope');
  const derivatives=gl.getExtension('OES_standard_derivatives');
  const dither=gl.isEnabled(gl.DITHER);
  const composite=program(`
    attribute vec3 aWorld;
    attribute vec3 aMask;
    attribute vec3 aContact;
    varying highp vec3 world;
    varying highp vec3 mask;
    varying highp vec3 contact;
    uniform mat4 uVP;
    void main(){
      world=aWorld;mask=aMask;contact=aContact;
      gl_Position=uVP*vec4(world,1.);
    }`,`
    ${derivatives?'#extension GL_OES_standard_derivatives : enable':''}
    precision highp float;
    uniform highp sampler2D uShapes;
    uniform sampler2D uUnderbody;
    uniform float uCloud;
    varying highp vec3 world;
    varying highp vec3 mask;
    varying highp vec3 contact;
    ${visibilityGLSL}
    void main(){
      vec2 uv=mask.xy;
      vec2 center=texture2D(uShapes,uv).rg;
      // Filter coverage, never blend the overlapping triangles individually.
      // High wing elements and oblique sunlight give wider penumbrae.
      vec2 unit=vec2(1./1792.,1./1152.);
      vec2 probe=unit*mix(.95,1.45,uCloud);
      float height=max(center.g,max(max(texture2D(uShapes,uv+probe).g,texture2D(uShapes,uv-probe).g),
                      max(texture2D(uShapes,uv+vec2(probe.x,-probe.y)).g,texture2D(uShapes,uv-vec2(probe.x,-probe.y)).g)));
      float lengthScale=height/max(.4,uLightDir.y);
      float sunny=.61+mask.z*(.105+lengthScale*.345);
      float cloudy=.68+mask.z*(.36+lengthScale*.72);
      vec2 r=unit*mix(sunny,cloudy,uCloud);
      // Widen the filter only where a screen pixel covers several atlas
      // texels. The rotated taps must stay within the car's own tile.
      ${derivatives?`vec2 dx=dFdx(uv),dy=dFdy(uv);
      r=max(r,.48*sqrt(dx*dx+dy*dy));
      r=min(r,unit*(3.2*mask.z));`:''}
      vec2 a=vec2(.92388*r.x,.38268*r.y),b=vec2(-.38268*r.x,.92388*r.y);
      float coverage=center.r*.2;
      coverage+=.13*(texture2D(uShapes,uv+a).r+texture2D(uShapes,uv-a).r+
                     texture2D(uShapes,uv+b).r+texture2D(uShapes,uv-b).r);
      coverage+=.07*(texture2D(uShapes,uv+a+b).r+texture2D(uShapes,uv-a-b).r+
                     texture2D(uShapes,uv+a-b).r+texture2D(uShapes,uv-a+b).r);
      vec2 patchUV=clamp(contact.xy,vec2(.003,.006),vec2(.997,.994));
      float ambient=texture2D(uUnderbody,vec2(patchUV.x,(contact.z+patchUV.y)/16.)).r;
      float strength=mix(.59,.68,smoothstep(.45,.92,uLightDir.y));
      float shadow=coverage*sunVisibility(world)*mix(strength,.075,uCloud);
      float alpha=1.-(1.-shadow)*(1.-.79*ambient);
      gl_FragColor=vec4(.018,.024,.036,alpha);
    }`);
  const loc=name=>gl.getUniformLocation(composite,name);
  gl.useProgram(composite);
  gl.uniform1i(loc('uMap'),1);
  gl.uniform1i(loc('uShapes'),5);
  gl.uniform1i(loc('uUnderbody'),6);
  const vpLoc=loc('uVP'),sunLoc=loc('uLightDir'),cloudLoc=loc('uCloud'),stepLoc=loc('uMapStep');
  const attrs=['aWorld','aMask','aContact'].map(name=>gl.getAttribLocation(composite,name));
  const patch=gl.createBuffer(),vertices=new Float32Array(22*4*3*6*9);
  const corners=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
  const slots=Array.from({length:42},(_,i)=>i).filter(i=>i%7>=4 || i>=28);
  const mapSmall=gl.getParameter(gl.MAX_TEXTURE_SIZE)<6144;
  const mapWidth=mapSmall?2048:4096;
  // Silhouettes are local to a car. Moving it, crossing a bridge or
  // rotating the camera only changes the receiver, not the atlas texels.
  const cache=[];
  const points=Array.from({length:20},()=>new Float32Array(9));
  function draw(vp,field,showField,sun,cloud,eye,ground=true){
    receivers.clear();
    const jobs=[];
    let next=0,dirty=false;
    for(const car of field){
      if(car.retired||(!car.player&&!showField))continue;
      const {x,z,heading}=car.pose;
      const model=models.get(car.team);
      const h=roadAt(x,z);
      if(!visible(vp,[x,h,z,4.6]))continue;
      const tile=car.player?0:slots[next++];
      const scale=car.player?4:1;
      const c=Math.cos(heading),s=Math.sin(heading);
      // Quantization error at the highest bodywork is below 1/8 texel.
      const resolution=128*scale;
      const dx=Math.round(-(sun[0]*c+sun[2]*s)/sun[1]*resolution)/resolution;
      const dz=Math.round((sun[0]*s-sun[2]*c)/sun[1]*resolution)/resolution;
      const mesh=model.levels[car.player||Math.hypot(x-eye[0],z-eye[2])<22?0:1];
      const prev=cache[tile];
      const update=!prev||prev.mesh!==mesh||prev.dx!==dx||prev.dz!==dz;
      if(update)dirty=true;
      const job={x,z,h,c,s,dx,dz,mesh,model,scale,col:tile%7,row:Math.floor(tile/7),tile,update};
      jobs.push(job);
      if(mesh===model.levels[0])receivers.set(car,job);
    }
    if(!jobs.length)return;
    if(dirty){
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.colorMask(true,true,true,true);
      // The blue and alpha bytes store a single height. One dithered
      // high byte would shift the self-shadow comparison by 5.5 mm.
      if(dither)gl.disable(gl.DITHER);
      gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
      gl.enable(gl.SCISSOR_TEST);
      gl.clearColor(0,0,0,0);
      gl.useProgram(cast);
      gl.enableVertexAttribArray(point);
      for(const {dx,dz,mesh,scale,col,row,tile,update} of jobs){
        if(!update)continue;
        gl.viewport(col*256,row*192,scale*256,scale*192);
        gl.scissor(col*256,row*192,scale*256,scale*192);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(slope,dx,dz);
        gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pos);
        gl.vertexAttribPointer(point,3,gl.SHORT,false,0,0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ids);
        gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
        cache[tile]={dx,dz,mesh};
      }
      gl.disable(gl.SCISSOR_TEST);
      if(dither)gl.enable(gl.DITHER);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.colorMask(true,true,true,false);
      gl.clearColor(.69,.83,.97,1);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    }
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,atlas);
    gl.activeTexture(gl.TEXTURE0);
    if(!ground)return;
    let i=0;
    for(const {x,z,h,c,s,dx,dz,model,scale,col,row} of jobs){
      // Project the receiver back along the same rays. The height term keeps
      // the silhouette attached on banked asphalt and changes of gradient.
      let pt=0;
      for(let j=0;j<=3;j++)for(let k=0;k<=4;k++){
        const u=(k-2)*1.88+dx*.5,v=(j-1.5)*1.83+dz*.5;
        const X=x+c*u-s*v,Z=z+s*u+c*v,Y=roadAt(X,Z);
        const a=Math.max(.02,Math.min(.98,.5+(u+dx*(Y-h-.5))/8));
        const b=Math.max(.025,Math.min(.975,.5+(v+dz*(Y-h-.5))/6));
        const aoX=.5+u/6.4;
        const aoY=.5+v/3.2;
        const vtx=points[pt++];
        vtx[0]=X;vtx[1]=Y;vtx[2]=Z;
        vtx[3]=(col+scale*a)/7;vtx[4]=(row+scale*b)/6;vtx[5]=scale;
        vtx[6]=aoX;vtx[7]=aoY;vtx[8]=model.row;
      }
      for(let j=0;j<3;j++)for(let k=0;k<4;k++)for(const [a,b] of corners){
        vertices.set(points[(j+b)*5+k+a],i);i+=9;
      }
    }
    gl.useProgram(composite);
    gl.uniformMatrix4fv(vpLoc,false,vp);
    gl.uniform3fv(sunLoc,sun);
    gl.uniform2f(stepLoc,1/mapWidth,1/(mapWidth*1.5));
    gl.uniform1f(cloudLoc,cloud);
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,ao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindBuffer(gl.ARRAY_BUFFER,patch);
    gl.bufferData(gl.ARRAY_BUFFER,vertices.subarray(0,i),gl.DYNAMIC_DRAW);
    for(let j=0;j<3;j++){
      gl.enableVertexAttribArray(attrs[j]);
      gl.vertexAttribPointer(attrs[j],3,gl.FLOAT,false,36,j*12);
    }
    gl.depthMask(false);gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.STENCIL_TEST);gl.stencilMask(0);
    gl.stencilFunc(gl.EQUAL,1,1);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,i/9);
    gl.disable(gl.BLEND);gl.stencilMask(255);gl.disable(gl.STENCIL_TEST);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
  }
  return {draw,bind,bottom:team=>models.get(team).bottom,mirrorMesh:team=>models.get(team)?.levels[1]};
}
