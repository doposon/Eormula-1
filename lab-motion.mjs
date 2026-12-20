// Silverstone camera-translation blur. Resolve the browser's MSAA buffer
// once, before cars, rain and overlays. Keep its depth/stencil attachments
// intact, so foreground cars are still occluded by circuit geometry.
export function createTrackBlur(gl,shader){
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`
    attribute vec2 pos;
    varying highp vec2 uv;
    void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}
  `));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    uniform sampler2D scene;
    uniform vec3 deltaClip;
    uniform float depthScale;
    uniform vec2 size;
    varying highp vec2 uv;
    void main(){
      vec4 center=texture2D(scene,uv);
      // The spray pass gives mid-distance depths more precision.
      float invZ=(1.-center.a)/max(depthScale*center.a,.5);
      vec2 flow=.5*((uv*2.-1.)*deltaClip.z-deltaClip.xy)*invZ;
      float pixels=length(flow*size);
      if(pixels<.75){gl_FragColor=vec4(center.rgb,1.);return;}
      // Limit the footprint at very low ride heights. Reject samples
      // across large depth discontinuities to avoid dragging sky onto walls.
      flow*=min(1.,(.026*size.y)/pixels);
      vec3 sum=center.rgb;
      float total=1.;
      for(int i=1;i<=4;i++){
        float t=float(i)*.125;
        vec4 a=texture2D(scene,uv+t*flow);
        vec4 b=texture2D(scene,uv-t*flow);
        vec2 w=(1.-smoothstep(vec2(.025),vec2(.10),abs(vec2(a.a,b.a)-center.a)))*(1.-.8*t);
        sum+=a.rgb*w.x+b.rgb*w.y;
        total+=w.x+w.y;
      }
      gl_FragColor=vec4(mix(center.rgb,sum/total,smoothstep(.75,2.5,pixels)),1.);
    }
  `));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const pos=gl.getAttribLocation(program,'pos');
  const size=gl.getUniformLocation(program,'size');
  const delta=gl.getUniformLocation(program,'deltaClip');
  const scale=gl.getUniformLocation(program,'depthScale');
  const sampler=gl.getUniformLocation(program,'scene');
  const triangle=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const tex=gl.createTexture(),target=gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(target,tex);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  let width=0,height=0;
  return (vp,heading,travel,depthScale=3)=>{
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(target,tex);
    if(w!==width||h!==height){
      width=w;height=h;
      gl.texImage2D(target,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    }
    gl.copyTexSubImage2D(target,0,0,0,0,0,w,h);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.disable(gl.STENCIL_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
    gl.useProgram(program);
    const x=travel*Math.cos(heading),z=travel*Math.sin(heading);
    gl.uniform1f(scale,depthScale);
    gl.uniform3f(delta,vp[0]*x+vp[8]*z,vp[1]*x+vp[9]*z,vp[3]*x+vp[11]*z);
    gl.uniform2f(size,w,h);
    gl.uniform1i(sampler,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
  };
}
