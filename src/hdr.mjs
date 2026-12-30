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
uniform float exposure;
out vec4 color;
vec3 aces(vec3 x) {
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
void main(){
  vec3 hdr = texelFetch(scene,ivec2(gl_FragCoord.xy),0).rgb;
  vec3 c = aces(max(hdr,vec3(0.)) * exposure);
  color = vec4(pow(c,vec3(1./2.2)),1.);
}`;

function createOutput({gl,shader}) {
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const stage = shader(type,source);
    gl.attachShader(program,stage);
    gl.deleteShader(stage);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw Error(message);
  }
  return {program, exposure:gl.getUniformLocation(program,'exposure'), vao:gl.createVertexArray()};
}

function dispose(gl, t) {
  if (!t) return;
  gl.deleteFramebuffer(t.draw);
  gl.deleteFramebuffer(t.read);
  gl.deleteRenderbuffer(t.depth);
  gl.deleteRenderbuffer(t.color);
  gl.deleteTexture(t.texture);
}

function allocate(gl, width, height, samples) {
  const t = {width,height,samples,draw:gl.createFramebuffer(),read:gl.createFramebuffer(),
             depth:gl.createRenderbuffer(),color:gl.createRenderbuffer(),texture:gl.createTexture()};
  const fb = gl.FRAMEBUFFER, rb = gl.RENDERBUFFER, target = gl.TEXTURE_2D;
  function attach(buffer, attachment, format) {
    gl.bindRenderbuffer(rb,buffer);
    if (samples) gl.renderbufferStorageMultisample(rb,samples,format,width,height);
    else gl.renderbufferStorage(rb,format,width,height);
    gl.framebufferRenderbuffer(fb,attachment,rb,buffer);
  }
  try {
    if (!t.draw || !t.read || !t.depth || !t.color || !t.texture) throw Error('Allocation failed');
    gl.bindFramebuffer(fb,t.draw);
    attach(t.color,gl.COLOR_ATTACHMENT0,gl.RGBA16F);
    attach(t.depth,gl.DEPTH_STENCIL_ATTACHMENT,gl.DEPTH24_STENCIL8);
    if (gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete HDR scene');
    gl.bindFramebuffer(fb,t.read);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(target,t.texture);
    gl.texStorage2D(target,1,gl.RGBA16F,width,height);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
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
  let output, target, key;
  let active = false, exposure = 1;
  const modes = {0:0};
  const colors = new WeakMap();
  if (available) {
    try {
      const counts = format => gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES);
      const color = counts(gl.RGBA16F), depth = counts(gl.DEPTH24_STENCIL8);
      for (const n of [2,4]) modes[n]=supportedSamples(n,color,depth);
      output = createOutput(renderer);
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
  function begin(enabled, scale) {
    const width=gl.drawingBufferWidth, height=gl.drawingBufferHeight;
    const samples=modes[requestedSamples(scale)];
    if (!available || !enabled) {
      if (target) { dispose(gl,target); target=null; key=null; }
      active=false;
      return;
    }
    const size=width+'x'+height+'@'+samples;
    if (size!==key) {
      key=size;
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
    resolve();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.colorMask(true,true,true,true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(output.program);
    gl.uniform1f(output.exposure,exposure);
    gl.bindVertexArray(output.vao);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.enable(gl.DEPTH_TEST);
  }
  return {
    get available(){return available;},
    get active(){return active;},
    get exposure(){return exposure;},
    get samples(){return active ? target.samples : 0;},
    begin,bind,resolve,present,uploadAlbedo,
    albedo: texture => active ? colors.get(texture) ?? texture : texture,
    variants: texture => colors.has(texture) ? [texture,colors.get(texture)] : [texture]
  };
}
