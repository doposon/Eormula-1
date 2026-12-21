// Camera-relative volume, world-anchored particles. Each quad follows the
// projected relative velocity of an individual drop over a short exposure.
const streakVertex = `
attribute vec4 particle;
attribute vec2 corner;
uniform mat4 vp;
uniform vec3 eye, velocity;
uniform float time, amount;
uniform vec2 size;
varying mediump vec2 local;
varying mediump float strength;
void main(){
  float seed=particle.w;
  vec3 fall=vec3(1.6+seed*.85,-8.-6.*seed, .65);
  vec3 volume=vec3(44.,16.,44.);
  vec3 delta=mod(particle.xyz+fall*time-eye,volume)-volume*.5;
  vec4 clip=vp*vec4(eye+delta,1.);
  if(clip.w<.55){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec4 motion=vp*vec4(fall-velocity,0.);
  vec2 flow=(motion.xy-clip.xy*motion.w/clip.w)*size*.5/clip.w;
  float rate=length(flow);
  vec2 axis=flow/max(.01,rate);
  float extent=clamp(rate*mix(.004,.010,seed),1.4,size.y*.058);
  float proximity=1.-smoothstep(1.,8.,clip.w);
  float radius=clamp(size.y/900.,.75,1.6)*(.72+.40*seed+proximity*1.4);
  vec2 offset=axis*corner.y*extent+vec2(axis.y,-axis.x)*corner.x*radius;
  clip.xy+=offset*2./size*clip.w;
  gl_Position=clip;
  local=corner;
  vec3 fade=1.-smoothstep(.80*volume*.5,volume*.5,abs(delta));
  strength=fade.x*fade.y*fade.z*smoothstep(.6,2.,clip.w)
    *(.15+.21*seed)*(.72+.28*amount)*(1.-.60*proximity);
}`;
const streakFragment = `
precision mediump float;
varying vec2 local;
varying float strength;
void main(){
  float profile=1.-smoothstep(.0,1.,abs(local.x));
  float tip=(1.-smoothstep(.18,1.,abs(local.y)))*(.81+.19*local.y);
  gl_FragColor=vec4(.77,.83,.86,profile*tip*strength);
}`;

// Draw only pixels covered by water. Use the resolved game frame for the
// curved lens, keeping instrument overlays and HTML controls outside the pass.
const lensVertex = `
attribute vec4 bead;
attribute vec4 direction;
attribute vec2 corner;
uniform vec2 size;
varying mediump vec2 local;
varying mediump vec3 optics;
varying mediump vec2 axis;
void main(){
  axis=direction.xy;
  vec2 offset=vec2(axis.y,-axis.x)*corner.x*bead.z+axis*corner.y*bead.w;
  gl_Position=vec4((bead.xy+offset)*2./size-1.,0.,1.);
  local=corner;
  optics=vec3(direction.zw,bead.z);
}`;
const lensFragment = `
precision highp float;
uniform sampler2D scene;
uniform vec2 size;
varying mediump vec2 local;
varying mediump vec3 optics;
varying mediump vec2 axis;
void main(){
  float phase=optics.y;
  vec2 p=local;
  // A pinched trailing edge and asymmetric meniscus break up round outlines.
  p.x+=.062*sin(phase+p.y*4.2);
  p.x*=1.+.14*p.y+.048*sin(phase*3.+p.y*6.);
  p.y+=.048*sin(phase*2.+p.x*4.);
  float r2=dot(p,p);
  if(r2>1.)discard;
  vec2 normal=vec2(axis.y,-axis.x)*p.x+axis*p.y;
  // Gradient of a smooth cap, flattening into the dry glass at the rim.
  vec2 slope=normal*(1.-r2);
  vec2 uv=gl_FragCoord.xy/size;
  // Slightly offset the focal point so even a level horizon bends in a drop.
  vec2 lens=uv-(slope*3.15+vec2(0.,.18)*(1.-r2))*optics.z/size;
  vec2 blur=vec2(.55+.21*optics.z)/size;
  vec3 color=texture2D(scene,lens).rgb*.36;
  color+=.16*(texture2D(scene,lens+blur).rgb+texture2D(scene,lens-blur).rgb+
              texture2D(scene,lens+vec2(blur.x,-blur.y)).rgb+
              texture2D(scene,lens+vec2(-blur.x,blur.y)).rgb);
  // Let the scene supply the light. Avoid a painted glint on uniform skies.
  float coverage=1.-smoothstep(.13,1.,r2);
  float body=smoothstep(2.,11.,optics.z*820./size.y);
  color*=1.-mix(.21,.48,body)*slope.y-.032*(1.-r2);
  gl_FragColor=vec4(color,optics.x*coverage);
}`;

const maxParticles=5600;
const maxBeads=320;
const corners=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1];
function random(n){
  const value=Math.sin(n*127.1+311.7)*43758.5453;
  return value-Math.floor(value);
}

export function createRain(gl,shader){
  function program(vertex,fragment){
    const handle=gl.createProgram();
    gl.attachShader(handle,shader(gl.VERTEX_SHADER,vertex));
    gl.attachShader(handle,shader(gl.FRAGMENT_SHADER,fragment));
    gl.linkProgram(handle);
    if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle));
    const result={handle,buffer:gl.createBuffer()};
    for(let i=0;i<gl.getProgramParameter(handle,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(handle,i).name;
      result[name]=gl.getUniformLocation(handle,name);
    }
    return result;
  }
  function attribute(prog,name,count,stride,offset){
    const index=gl.getAttribLocation(prog.handle,name);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,count,gl.FLOAT,false,stride*4,offset*4);
  }
  const streak=program(streakVertex,streakFragment);
  const lens=program(lensVertex,lensFragment);
  const particles=new Float32Array(maxParticles*36);
  for(let i=0;i<maxParticles;i++){
    const seed=i*4;
    const point=[44*random(seed),16*random(seed+1),44*random(seed+2),random(seed+3)];
    for(let k=0;k<6;k++){
      const index=i*36+k*6;
      particles.set(point,index);
      particles[index+4]=corners[k*2];
      particles[index+5]=corners[k*2+1];
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,streak.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,particles,gl.STATIC_DRAW);
  const beads=new Float32Array(maxBeads*4*60);
  let cursor=0;
  function add(x,y,radius,length,dx,dy,alpha,phase){
    for(let k=0;k<6;k++){
      beads[cursor++]=x; beads[cursor++]=y;
      beads[cursor++]=radius; beads[cursor++]=length;
      beads[cursor++]=dx; beads[cursor++]=dy;
      beads[cursor++]=alpha; beads[cursor++]=phase;
      beads[cursor++]=corners[k*2]; beads[cursor++]=corners[k*2+1];
    }
  }
  const scene=gl.createTexture();
  let width=0,height=0;
  // Store travel in screen heights. Braking changes the next displacement
  // without pulling an already moving drop back to its spawn point.
  const lastRun=new Float64Array(maxBeads);
  const windTravel=new Float64Array(maxBeads);
  const lastSeed=new Float64Array(maxBeads);
  let lastTime=-Infinity;
  function drawWater(w,h,time,amount,airflow,seekable){
    const continuous=!seekable && time>=lastTime && time-lastTime<.2;
    lastTime=time;
    const scale=Math.min(w/1.5,h)/820;
    cursor=0;
    // Reserve part of the budget for medium and large drops away from the
    // driving line. Interleave them so changing rain intensity keeps old seeds.
    const count=Math.min(maxBeads,Math.round((12+98*amount)*w/h*1.2));
    for(let i=0;i<count;i++){
      const period=2.4+random(i+80)*6;
      const age=time/period+random(i+130);
      const seed=13*i+Math.floor(age)*7907;
      const life=age-Math.floor(age);
      const outer=i%6===5;
      let x=random(seed+1),y=random(seed+2);
      if(outer){
        if(random(seed+6)<.45)y=.73+.24*y;
        else{
          x=x<.5 ? .03+.48*x : .97-.48*(1-x);
          y=.12+.70*y;
        }
      }
      const sizeSeed=random(seed+3);
      const bulk=outer ? .45+.55*sizeSeed : sizeSeed**3;
      const radius=Math.max(1.1,(1.9+bulk*(7+3.2*amount))*scale*(outer?1.16:1));
      const phase=random(seed+4)*6.28;
      const slide=Math.max(0,life-.24-.23*random(seed+5));
      const run=slide*slide*(.09+.91*bulk);
      const upper=Math.min(1,Math.max(0,(y-.45)/.42));
      const outward=(x-.5)*(2.6+2.4*upper)+.24*upper*Math.tanh((x-.5)*14);
      const wind=continuous && lastSeed[i]===seed
        ? windTravel[i]+Math.max(0,run-lastRun[i])*airflow
        : run*airflow;
      lastSeed[i]=seed;
      lastRun[i]=run;
      windTravel[i]=wind;
      const drift=.09*Math.sin(phase)+upper*.14*Math.tanh((x-.5)*14);
      const lift=.52+(y-.44)*1.42;
      const vx=outward*airflow+drift,vy=-.56+airflow*lift;
      const length=Math.hypot(vx,vy);
      const dx=length>.001?vx/length:0,dy=length>.001?vy/length:-1;
      const wobble=Math.sin(phase+run*h*.058)*Math.min(radius*.32,run*h*.15);
      const tx=h*(wind*outward+run*drift),ty=h*(wind*lift-.56*run);
      const px=x*w+tx+wobble,py=y*h+ty;
      const travel=Math.hypot(tx,ty);
      if(px<-radius*2||py<-radius*2||px>w+radius*2||py>h+radius*2)continue;
      const center=Math.hypot((px/w-.5)*1.55,py/h-.56);
      const focus=Math.min(1,.15+center*3.1);
      const fade=Math.min(1,life*18,(1-life)*6)*focus;
      const stretch=1+.13*Math.sin(phase)+Math.min(.8,slide*length*bulk*2.1);
      const alpha=fade*(.42+.31*bulk);
      add(px,py,radius,radius*stretch,dx,dy,alpha,phase);
      if(travel>radius*2.5 && bulk>.28){
        // Residue follows the path already covered, even under hard braking.
        const trail=Math.min(travel,radius*6),ux=tx/travel,uy=ty/travel;
        add(px-ux*trail*.5,py-uy*trail*.5,radius*.39,trail*.55,ux,uy,alpha*.29,phase);
        for(let j=1;j<=2;j++){
          const offset=trail*(.48+j*.34);
          add(px-ux*offset,py-uy*offset,radius*.26,radius*.33,ux,uy,alpha*.61,phase+j);
        }
      }
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,scene);
    if(width!==w||height!==h){
      width=w;height=h;
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(lens.handle);
    gl.uniform2f(lens.size,w,h);
    gl.uniform1i(lens.scene,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,lens.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,beads.subarray(0,cursor),gl.STREAM_DRAW);
    attribute(lens,'bead',4,10,0);
    attribute(lens,'direction',4,10,4);
    attribute(lens,'corner',2,10,8);
    gl.drawArrays(gl.TRIANGLES,0,cursor/10);
    gl.enable(gl.DEPTH_TEST);
  }
  return (vp,eye,time,amount,speed,heading,{showLens,seekable,airflow,wake=0})=>{
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(streak.handle);
    gl.uniformMatrix4fv(streak.vp,false,vp);
    gl.uniform3fv(streak.eye,eye);
    gl.uniform3f(streak.velocity,speed*Math.cos(heading),0,speed*Math.sin(heading));
    gl.uniform1f(streak.time,time);
    gl.uniform1f(streak.amount,amount);
    gl.uniform2f(streak.size,w,h);
    gl.bindBuffer(gl.ARRAY_BUFFER,streak.buffer);
    attribute(streak,'particle',4,6,0);
    attribute(streak,'corner',2,6,4);
    gl.drawArrays(gl.TRIANGLES,0,6*Math.round(maxParticles*amount));
    if(showLens)drawWater(w,h,time,amount+.46*wake,airflow,seekable);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
