// The pyramid uses linear HDR radiance. Only RGB is sampled from the scene,
// whose alpha carries depth for motion blur and particles.
const common = `#version 300 es
precision highp float;
uniform highp sampler2D source;
uniform vec2 inverseSize;
out vec4 color;
vec3 sampleAt(vec2 uv,vec2 offset) {
  return texture(source,uv+offset/vec2(textureSize(source,0))).rgb;
}
`;

const extract = common + `
uniform float footprint;
vec3 bright(vec3 rgb) {
  float peak=max(rgb.r,max(rgb.g,rgb.b));
  float x=peak-1.;
  // Smooth the threshold over 0.75–1.25 so moving highlights fade in.
  float knee=clamp(x+.25,0.,.5);
  float excess=max(x,knee*knee);
  // Limit the influence of isolated specular spikes in the blur only.
  float energy=excess/(1.+excess*.125);
  return rgb*(energy/max(peak,.0001));
}
void main() {
  vec2 uv=gl_FragCoord.xy*inverseSize;
  vec3 sum=bright(sampleAt(uv,vec2(-1.,-1.)*footprint))
          +bright(sampleAt(uv,vec2( 1.,-1.)*footprint))
          +bright(sampleAt(uv,vec2(-1., 1.)*footprint))
          +bright(sampleAt(uv,vec2( 1., 1.)*footprint));
  color=vec4(sum*.25,1.);
}`;

const downsample = common + `
void main() {
  vec2 uv=gl_FragCoord.xy*inverseSize;
  vec3 corners=sampleAt(uv,vec2(-1.,-1.))+sampleAt(uv,vec2(1.,-1.))
              +sampleAt(uv,vec2(-1., 1.))+sampleAt(uv,vec2(1., 1.));
  color=vec4(texture(source,uv).rgb*.5+corners*.125,1.);
}`;

const upsample = common + `
void main() {
  vec2 uv=gl_FragCoord.xy*inverseSize;
  vec3 axes=sampleAt(uv,vec2(-1.,0.))+sampleAt(uv,vec2(1.,0.))
           +sampleAt(uv,vec2(0.,-1.))+sampleAt(uv,vec2(0.,1.));
  vec3 corners=sampleAt(uv,vec2(-1.,-1.))+sampleAt(uv,vec2(1.,-1.))
              +sampleAt(uv,vec2(-1., 1.))+sampleAt(uv,vec2(1., 1.));
  vec3 tent=(4.*texture(source,uv).rgb+2.*axes+corners)/16.;
  // Blend into the finer level in place. The weights sum to one even
  // when changing the number of levels between quality settings.
  color=vec4(tent,.64);
}`;

export function bloomLevels(scale) {
  if (scale >= 1) return 4;
  return scale >= .75 ? 3 : 0;
}

export function createBloom(gl, compile) {
  const levels=[];
  let programs, failed=false;

  function pass(shader) {
    const program=compile(shader);
    return {program, inverseSize:gl.getUniformLocation(program,'inverseSize')};
  }

  function release() {
    for (const level of levels) {
      gl.deleteTexture(level.texture);
      gl.deleteFramebuffer(level.framebuffer);
    }
    levels.length=0;
  }

  function prepare(width,height,count) {
    if (!programs) {
      const stages={};
      try {
        stages.first=pass(extract);
        stages.first.footprint=gl.getUniformLocation(stages.first.program,'footprint');
        stages.down=pass(downsample);
        stages.up=pass(upsample);
        programs=stages;
      } catch(error) {
        for(const stage of Object.values(stages)) gl.deleteProgram(stage.program);
        throw error;
      }
    }
    const divisor=count===4 ? 2 : 4;
    width=Math.ceil(width/divisor);
    height=Math.ceil(height/divisor);
    if (levels.length===count && levels[0].width===width && levels[0].height===height) return;
    release();
    for (let i=0;i<count;i++) {
      const texture=gl.createTexture(), framebuffer=gl.createFramebuffer();
      levels.push({texture,framebuffer,width,height});
      if (!texture || !framebuffer) throw Error('Cannot allocate bloom level');
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,width,height);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
        throw Error('Incomplete bloom framebuffer');
      width=Math.ceil(width/2);
      height=Math.ceil(height/2);
    }
  }

  function draw(pass,source,destination) {
    const {width,height,framebuffer}=destination;
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    gl.viewport(0,0,width,height);
    gl.bindTexture(gl.TEXTURE_2D,source);
    gl.useProgram(pass.program);
    gl.uniform2f(pass.inverseSize,1/width,1/height);
    if (pass===programs.first) gl.uniform1f(pass.footprint,levels.length===4 ? .5 : 1);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }

  function render(scene,count) {
    if (failed) return null;
    try {
      prepare(scene.width,scene.height,count);
    } catch (error) {
      release();
      failed=true;
      console.warn('Bloom unavailable',error);
      return null;
    }
    draw(programs.first,scene.texture,levels[0]);
    for (let i=1;i<count;i++) draw(programs.down,levels[i-1].texture,levels[i]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for (let i=count-1;i>0;i--) draw(programs.up,levels[i].texture,levels[i-1]);
    gl.disable(gl.BLEND);
    return levels[0].texture;
  }

  return {render,release};
}
