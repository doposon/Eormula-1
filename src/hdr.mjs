import {bloomLevels,createBloom} from './bloom.mjs?v=p3';

// Units 0–8 carry the track, lighting and material inputs.
const BLOOM_UNIT=9;

// The scene's fourth channel carries camera depth, not display opacity.
// Keep the multisample depth/stencil attachment alive across screen-space
// effects. Only the colour attachment (including packed depth) is resolved.
export function requestedSamples(scale) {
  return scale >= 1 ? 4 : scale >= .75 ? 2 : 0;
}

export function supportedSamples(requested, color, depth) {
  if (!requested) return 0;
  const common = Array.from(color).filter(n => n > 0 && n <= 4 && depth.includes(n));
  // Some WebGL implementations expose 4x as the only multisample mode.
  if (!common.length) return 0;
  return Math.max(0,...common.filter(n => n <= requested)) || Math.min(...common);
}

const vertex = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;
const fragment = `#version 300 es
precision highp float;
uniform highp sampler2D scene;
uniform highp sampler2D bloom;
uniform bool useBloom;
uniform bool colorGrade, vignette, dither, sharpen;
uniform float exposure;
out vec4 color;
vec3 aces(vec3 x) {
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
const vec3 luma=vec3(.2126,.7152,.0722);
// A small, bounded luminance correction. Leave silhouettes, lettering
// and isolated highlights alone where the local contrast is high.
vec3 detail(vec3 rgb,ivec2 p,ivec2 limit) {
  vec3 a=texelFetch(scene,max(p-ivec2(1,0),ivec2(0)),0).rgb;
  vec3 b=texelFetch(scene,min(p+ivec2(1,0),limit),0).rgb;
  vec3 c=texelFetch(scene,max(p-ivec2(0,1),ivec2(0)),0).rgb;
  vec3 d=texelFetch(scene,min(p+ivec2(0,1),limit),0).rgb;
  float y=max(dot(rgb,luma),.015);
  float delta=dot(rgb-.25*(a+b+c+d),luma)/y;
  float weight=1.-smoothstep(.15,.5,abs(delta));
  return rgb*(1.+.22*weight*delta);
}
// Display-referred split tone. Taper both ends so blacks stay black
// and neutral whites don't pick up the highlight tint.
vec3 grade(vec3 c) {
  float y=dot(c,luma);
  float cool=smoothstep(0.,.14,y)*(1.-smoothstep(.18,.45,y));
  float warm=smoothstep(.36,.77,y)*(1.-smoothstep(.78,1.,y));
  vec3 slope=4.*c*(1.-c);
  vec3 tone=cool*vec3(-.012,.001,.021)+warm*vec3(.033,.008,-.024);
  // Open near-black detail slightly without raising the black point.
  tone+=.056*(1.-smoothstep(.055,.24,y));
  // Pull reflected blue out of warm reds without moving neutral decals.
  float red=smoothstep(.03,.29,c.r-max(c.g,c.b));
  float spill=max(c.b-c.g,0.);
  red*=1.-smoothstep(.18,.42,spill);
  tone+=red*vec3(.065,.024,-.012);
  c.b-=.72*red*spill;
  return clamp(c+slope*(.018+tone),0.,1.);
}
float grain(vec2 pixel) {
  // Interleaved gradient noise, locked to the screen and shared by RGB.
  return fract(52.9829189*fract(dot(pixel,vec2(.06711056,.00583715))))-.5;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(scene,0);
  vec2 uv=gl_FragCoord.xy/vec2(size);
  vec3 hdr=texelFetch(scene,p,0).rgb;
  if (sharpen) hdr=detail(hdr,p,size-1);
  if (useBloom) hdr+=.065*texture(bloom,uv).rgb;
  vec3 c = aces(max(hdr,vec3(0.)) * exposure);
  c=pow(c,vec3(1./2.2));
  if (colorGrade) c=grade(c);
  if (vignette) {
    vec2 r=uv-.5;
    float radius2=2.*dot(r,r);
    c*=1.-.045*radius2*radius2;
  }
  if (dither) c+=grain(gl_FragCoord.xy)/255.;
  color=vec4(c,1.);
}`;

function fullscreenProgram({gl,shader},sourceCode) {
  const program = gl.createProgram();
  try {
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,sourceCode]]) {
      const stage = shader(type,source);
      gl.attachShader(program,stage);
      gl.deleteShader(stage);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    return program;
  } catch(error) {
    gl.deleteProgram(program);
    throw error;
  }
}

function dispose(gl, t) {
  if (!t) return;
  gl.deleteFramebuffer(t.draw);
  gl.deleteFramebuffer(t.read);
  gl.deleteRenderbuffer(t.depth);
  gl.deleteRenderbuffer(t.color);
  gl.deleteTexture(t.texture);
  gl.deleteTexture(t.sceneTexture);
}

function allocateTexture(gl, width, height) {
  const target=gl.TEXTURE_2D;
  const texture=gl.createTexture();
  if (!texture) throw Error('Allocation failed');
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(target,texture);
  gl.texStorage2D(target,1,gl.RGBA16F,width,height);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return texture;
}

function allocate(gl, width, height, samples) {
  const t = {width,height,samples,draw:gl.createFramebuffer(),read:gl.createFramebuffer(),
             depth:gl.createRenderbuffer(),color:samples?gl.createRenderbuffer():null,texture:null,sceneTexture:null};
  const fb = gl.FRAMEBUFFER, rb = gl.RENDERBUFFER, target = gl.TEXTURE_2D;
  function attach(buffer, attachment, format) {
    gl.bindRenderbuffer(rb,buffer);
    if (samples) gl.renderbufferStorageMultisample(rb,samples,format,width,height);
    else gl.renderbufferStorage(rb,format,width,height);
    gl.framebufferRenderbuffer(fb,attachment,rb,buffer);
  }
  try {
    if (!t.draw || !t.read || !t.depth || (samples && !t.color)) throw Error('Allocation failed');
    gl.bindFramebuffer(fb,t.draw);
    if (samples) attach(t.color,gl.COLOR_ATTACHMENT0,gl.RGBA16F);
    else {
      t.sceneTexture=allocateTexture(gl,width,height);
      gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,target,t.sceneTexture,0);
    }
    attach(t.depth,gl.DEPTH_STENCIL_ATTACHMENT,gl.DEPTH24_STENCIL8);
    if (gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete HDR scene');
    gl.bindFramebuffer(fb,t.read);
    t.texture=allocateTexture(gl,width,height);
    gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,target,t.texture,0);
    if (gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete HDR resolve');
    return t;
  } catch (error) {
    dispose(gl,t);
    throw error;
  } finally {
    gl.bindRenderbuffer(rb,null);
    gl.bindFramebuffer(fb,null);
    gl.bindTexture(target,null);
  }
}

export function createSceneTarget(renderer) {
  const {gl,webgl2} = renderer;
  let available = webgl2 && !!gl.getExtension('EXT_color_buffer_float');
  let output, target, key, bloom;
  let levels=0, lens;
  let active = false, exposure = 1;
  const modes = {0:0};
  const colors = new WeakMap();
  if (available) {
    try {
      const counts = format => gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES);
      const color = counts(gl.RGBA16F), depth = counts(gl.DEPTH24_STENCIL8);
      for (const n of [2,4]) modes[n]=supportedSamples(n,color,depth);
      const program=fullscreenProgram(renderer,fragment);
      const loc=name=>gl.getUniformLocation(program,name);
      output={program,vao:gl.createVertexArray(),exposure:loc('exposure'),
              bloom:loc('bloom'),useBloom:loc('useBloom'),colorGrade:loc('colorGrade'),
              vignette:loc('vignette'),dither:loc('dither'),sharpen:loc('sharpen')};
      bloom=createBloom(gl,source=>fullscreenProgram(renderer,source));
    } catch (error) {
      available=false;
      console.warn('HDR output unavailable, using LDR',error);
    }
  }

  // World albedo has a second, hardware-decoded view so live A/B retains
  // exactly the previous mip chain. Alpha (including grass height) is linear.
  function uploadAlbedo(image, configure) {
    function upload(format) {
      const texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,format,gl.RGBA,gl.UNSIGNED_BYTE,image);
      configure();
      return texture;
    }
    const original=upload(gl.RGBA);
    if (available) colors.set(original,upload(gl.SRGB8_ALPHA8));
    return original;
  }
  function bind() { gl.bindFramebuffer(gl.FRAMEBUFFER,active ? target.draw : null); }
  function begin(enabled, scale, options={}) {
    const width=gl.drawingBufferWidth, height=gl.drawingBufferHeight;
    const samples=options.msaa===false ? 0 : modes[requestedSamples(scale)];
    lens=options;
    levels=available && enabled && lens.bloom ? bloomLevels(scale) : 0;
    if (!levels) bloom?.release();
    if (!available || !enabled) {
      if (target) { dispose(gl,target); target=null; key=null; }
      active=false;
      return;
    }
    const size=width+'x'+height+'@'+samples;
    if (size!==key) {
      key=size;
      bloom.release();
      dispose(gl,target);
      target=null;
      for (const count of samples ? [samples,0] : [0]) {
        try {
          target=allocate(gl,width,height,count);
          break;
        } catch (error) {
          console.warn('HDR framebuffer failed',width,height,count,error);
        }
      }
    }
    active=!!target;
    if (!active) levels=0;
    if (active) bind();
  }
  function resolve(nearest=false) {
    const {width:w,height:h,draw,read,texture}=target;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,draw);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,read);
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    bind();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    if (!!target.nearest !== nearest) {
      const filter=nearest ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
      target.nearest=nearest;
    }
  }
  function present(value) {
    exposure=active ? value : 1;
    if (!active) return;
    if (target.samples) resolve();
    const texture=target.sceneTexture??target.texture;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.colorMask(true,true,true,true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(output.vao);
    if (levels) {
      const glow=bloom.render({width:target.width,height:target.height,texture},levels);
      if (!glow) levels=0;
      gl.viewport(0,0,target.width,target.height);
      gl.activeTexture(gl.TEXTURE0+BLOOM_UNIT);
      gl.bindTexture(gl.TEXTURE_2D,glow);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,texture);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.useProgram(output.program);
    gl.uniform1f(output.exposure,exposure);
    gl.uniform1i(output.bloom,levels ? BLOOM_UNIT : 0);
    gl.uniform1i(output.useBloom,levels>0);
    gl.uniform1i(output.colorGrade,!!lens.colorGrade);
    gl.uniform1i(output.vignette,!!lens.vignette);
    gl.uniform1i(output.dither,!!lens.dither);
    gl.uniform1i(output.sharpen,!!lens.sharpen);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D,null);
    if (levels) {
      gl.activeTexture(gl.TEXTURE0+BLOOM_UNIT);
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.enable(gl.DEPTH_TEST);
  }
  return {
    get available(){return available;},
    get active(){return active;},
    get bloomLevels(){return levels;},
    get exposure(){return exposure;},
    get samples(){return active ? target.samples : 0;},
    begin,bind,resolve,present,uploadAlbedo,
    albedo: texture => active ? colors.get(texture) ?? texture : texture,
    variants: texture => colors.has(texture) ? [texture,colors.get(texture)] : [texture]
  };
}
