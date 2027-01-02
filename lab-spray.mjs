const sat=x=>Math.min(1,Math.max(0,x));
const smooth=(a,b,x)=>{const f=sat((x-a)/(b-a));return f*f*(3-2*f);};
const lerp=(a,b,t)=>a+(b-a)*t;
const fract=x=>x-Math.floor(x);
const hash=n=>fract(Math.sin(n*73.16+512.37)*43758.5453);
const maxLife=2.7;

export function waterSampler(bytes){
  function tex(u,v,c){
    const x=u*256-.5,y=v*256-.5,i=Math.floor(x),j=Math.floor(y);
    const a=(j&255)*1024+c,b=((j+1)&255)*1024+c,l=(i&255)*4,r=((i+1)&255)*4;
    return lerp(lerp(bytes[a+l],bytes[a+r],x-i),lerp(bytes[b+l],bytes[b+r],x-i),y-j)/255;
  }
  return (x,z,rain,lane)=>{
    const u=(.8*x-.6*z)*.00044,v=(.6*x+.8*z)*.00044;
    const a=tex(u,v,1)-.5,b=tex(u,v,2)-.5;
    const q=.93*x+.37*z+a*3.3,t=-.37*x+.93*z+b*3.3;
    const patch=c=>tex(q*.00135,t*.00135,c);
    const e=tex((.6*q-.8*t)*.0057+patch(1)*.006,(.8*q+.6*t)*.0057+patch(2)*.006,2);
    const d=Math.abs(lane+.32*b+.16*(patch(2)-.5));
    const drain=(.030*(1-smooth(.6,2.6,d))+.061*(1-smooth(.12,.68,Math.abs(d-.71))))*(.55+patch(3));
    const hollows=.5+.32*a+.30*(patch(0)-.5)+.22*(e-.5);
    const pool=smooth(.624,.89,hollows+.31*rain-drain);
    return rain*(.42+.31*hollows+.79*pool-drain);
  };
}

export function sampleTrail(samples,t){
  if(!samples.length||t<samples[0].t)return null;
  let lo=0,hi=samples.length-1;
  while(lo+1<hi){const m=(lo+hi)>>1;if(samples[m].t<=t)lo=m;else hi=m;}
  const a=samples[lo],b=samples[hi];
  const f=sat((t-a.t)/Math.max(.00001,b.t-a.t)),angle=b.heading-a.heading;
  return {x:lerp(a.x,b.x,f),z:lerp(a.z,b.z,f),heading:a.heading+f*Math.atan2(Math.sin(angle),Math.cos(angle)),
    speed:lerp(a.speed,b.speed,f)};
}

export function rearJets(now,seed,side,visit){
  const wheel=seed+side*7.37;
  const period=.014+.004*hash(wheel);
  const clock=now/period+hash(wheel+9);
  const latest=Math.floor(clock);
  for(let k=0;k<9;k++){
    const stamp=latest-k;
    const t=(clock-stamp)/9;
    const fade=smooth(0,.11,t)*(1-smooth(.39,1,t));
    if(fade<.002)continue;
    const key=wheel+stamp*3.17;
    const kick=hash(key),fan=hash(key+1);
    const weight=fade*(.38+.64*hash(key+2))*(1-.44*t);
    visit(t*9*period,period,kick,fan,weight,hash(key+3));
  }
}

export function frontJets(now,seed,side,car,front,rear,speed,spread,lift,poseAtAge,visit){
  const c=Math.cos(car.heading),s=Math.sin(car.heading);
  if(speed<=1)return;
  const wheel=seed+side*8.63;
  const clock=now*(46+7*hash(wheel))+hash(wheel+1);
  const reach=Math.min(front-rear+.36,speed*.195);
  const power=smooth(1,20,speed);
  const stride=reach/8;
  const plumeLift=lift<=1?lift:1+.32*(lift-1);
  for(let k=0;k<8;k++){
    const stamp=Math.floor(clock)-k;
    const t=(clock-stamp)/8;
    const fade=smooth(0,.105,t)*(1-smooth(.76,1,t));
    if(fade<.002)continue;
    const key=wheel+stamp*4.73;
    const fan=hash(key),kick=hash(key+1),rand=hash(key+2);
    const back=.085+t*reach;
    const pose=poseAtAge(back/speed)??(back<.6?car:null);
    if(!pose)continue;
    const cos=Math.cos(pose.heading),sin=Math.sin(pose.heading);
    const px=pose.x+front*cos-side*.646*sin,pz=pose.z+front*sin+side*.646*cos;
    const drift=(pz-car.z)*c-(px-car.x)*s-side*.646;
    const bend=smooth(0,.86,t);
    const offset=side*(.646+(.025+(.085+.16*fan)*t)*spread)
      +bend*Math.max(-.18,Math.min(.27,drift*side*.65))*side;
    const x=car.x+c*(front-back)-s*offset,z=car.z+s*(front-back)+c*offset;
    const yaw=Math.atan2(sin*c-cos*s,cos*c+sin*s);
    const angle=car.heading+.55*bend*yaw;
    const length=Math.min(back*.82,stride*(1.28+.39*rand));
    const width=Math.min(back*.82,(.103+.16*t)*spread);
    const height=(.065+(.065+.22*kick)*t)*lift;
    const rise=.048+(.045+.18*kick)*t*lift*power;
    const weight=fade*(.48+.46*rand);
    const bias=Math.max(-1,Math.min(1,side*yaw*12));
    const phase=wheel+stamp*.47+Math.sin(stamp*.16+wheel);
    const roll=phase+back*4.2;
    const swirl=Math.sin(roll),lobe=Math.cos(roll);
    const start=.17+.08*fan,peak=1.01+.16*Math.sin(phase);
    const up=sat((back-start)/(peak-start));
    const down=sat((back-peak)/(front-rear+.28-peak));
    const arc=smooth(0,1,up)-.75*smooth(0,1,down);
    const slope=6*up*(1-up)/(peak-start)-4.5*down*(1-down)/(front-rear+.28-peak);
    const level=power*plumeLift*(.42+.16*kick+.038*Math.sin(phase));
    const loft=level*arc*(1+.16*swirl);
    const tilt=level*slope;
    const lateral=side*arc*Math.sqrt(spread)*(.093+.064*lobe+.04*bias);
    const radius=plumeLift*(.11+arc*(.185+.15*fan)+.1*t)+.17*level*arc;
    const ceiling=.54+.09*sat(lift-1);
    const scale=Math.min(.47,(ceiling-.08)/(loft+Math.hypot(radius,tilt*length)));
    const curlY=.08+loft*scale,curlHeight=radius*scale;
    const curl=(1-.13*arc)*power*fade*smooth(.12,.53,back)*(1-smooth(.63,.98,t))*
      (.355+.205*rand+.095*Math.cos(phase))*(1+.12*bias);
    const curlWidth=Math.min(.82*back,width+.12*spread);
    visit({px,pz,back,x,z,angle,length,width,height,rise,weight,rand,
      curl,curlY,curlHeight,curlWidth,fan,lateral,tilt:tilt*scale});
  }
}

const sprayVS=`
attribute vec4 center; // world position, camera depth radius
attribute vec4 axes;   // two half axes in screen UVs
attribute vec4 corner; // local coordinates, opacity, variation seed
attribute float age01;
varying float elapsed;
uniform mat4 vp;
varying vec2 local;
varying vec4 data;
varying vec3 origin;
varying vec4 projectedAxes;
void main(){
  vec4 p=vp*vec4(center.xyz,1.);
  p.xy+=2.*p.w*(axes.xy*corner.x+axes.zw*corner.y);
  gl_Position=vec4(p.xy,0.,p.w);
  elapsed=age01;
  projectedAxes=axes;
  local=corner.xy;
  data=vec4(p.w,center.w,corner.zw);
  origin=center.xyz;
}`;
const sprayFS=`
precision highp float;
uniform highp sampler2D scene,noiseTex,uMap;
uniform vec2 pixel;
uniform vec3 sun,light,sunView,sunCol,skyCol;
uniform float clock,shadows;
varying float elapsed;
varying vec2 local;
varying vec4 data;
varying vec3 origin;
varying vec4 projectedAxes;
void main(){
  vec2 uv=gl_FragCoord.xy*pixel;
  float a=texture2D(scene,uv).a;
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
  a+=dither/255.;
  float depth=18.*a/max(.001,1.-a);
  float dz=(depth-data.x)/data.y;
  if(dz< -1.)discard;
  bool smoke=data.w>=1. && data.w<2.;
  vec2 phase=vec2(data.w,fract(data.w*41.));
  vec2 q=local*.37+phase;
  if(smoke){
    float angle=6.283185*fract(data.w*7.13);
    float c=cos(angle),s=sin(angle);
    q=mat2(c,s,-s,c)*(local*.37)+phase;
  }
  vec3 n=texture2D(noiseTex,q+vec2(.025,-.084)*clock).rgb-.5;
  float tyre=step(1.,data.w);
  vec2 p=local+mix(.25,.55,tyre)*n.gb;
  float r=dot(p,p);
  float mask=max(0.,1.-r);
  float fine=texture2D(noiseTex,q*2.8+n.gb*.3-vec2(.04,.11)*clock).r;
  if(smoke){
    mask*=1.-smoothstep(.62,1.,max(abs(local.x),abs(local.y)));
    float field=clamp(.5+n.r+(fine-.5)*.7,0.,1.);
    float cut=elapsed*.8;
    mask*=mix(.68,1.,field)*mix(1.,smoothstep(cut,cut+.32,field),smoothstep(.05,.65,elapsed));
  }
  float thickness=sqrt(mask);
  float visible=clamp((dz+thickness)*.5,0.,thickness);
  float cloud=clamp(.75+1.16*n.r+.64*(fine-.5)+.36*n.b,.15,1.5);
  cloud=mix(cloud,cloud*smoothstep(.20,.62,fine+n.r*.37)*1.65,tyre*.75);
  if(smoke)cloud=mix(.95,cloud,.29+.57*elapsed);
  float tau=mask*visible*data.z*cloud;
  vec2 sunUV=(origin.xz-origin.y*sun.xz/sun.y)/vec2(1280.,1920.)+.5;
  float shade=smoothstep(.38,1.4,texture2D(uMap,sunUV).r*51.-12.-origin.y);
  vec3 tint=light*(1.-.24*shadows*shade)*(.99+.045*local.y+.07*n.g);
  if(data.w>=2.)tint*=vec3(.92,.772,.595);
  else if(smoke){
    vec2 screen=(projectedAxes.xy*p.x+projectedAxes.zw*p.y)/pixel;
    vec2 normalXY=screen/max(length(screen),.0001)*min(length(p),1.);
    vec3 normal=normalize(vec3(normalXY,sqrt(max(0.,1.-r))+.05));
    normal=normalize(normal+vec3(n.gb*.9,0.));
    float wrap=clamp((dot(normal,sunView)+.5)/1.5,0.,1.);
    float core=mix(1.,.65,smoothstep(.3,1.4,tau));
    float rim=pow(max(-sunView.z,0.),4.)*(1.-mask);
    tint=skyCol*(.64+.10*normal.y)
        +sunCol*(.58*wrap*core+.45*rim)*(1.-.8*shadows*shade);
  }
  gl_FragColor=vec4(tint,1.-exp(-tau));
}`;

// Low-resolution colour is premultiplied. Weight the four nearest samples
const composeFS=`
precision highp float;
uniform highp sampler2D scene,fog;
uniform vec2 size;
uniform float driving;
varying vec2 uv;
void tap(inout vec4 sum,inout float weight,vec2 p,float f,float d){
 float diff=abs(texture2D(scene,p).a-d);
 float w=f/(1.+diff*diff*10600.);
 sum+=texture2D(fog,p)*w;
 weight+=w;
}
void main(){
 vec4 base=texture2D(scene,uv);
 vec2 cell=uv*size-.5;
 vec2 t=fract(cell),a=(floor(cell)+.5)/size,b=a+1./size;
 vec4 sum=vec4(0.);
 float weight=0.;
 tap(sum,weight,a,(1.-t.x)*(1.-t.y),base.a);
 tap(sum,weight,vec2(b.x,a.y),t.x*(1.-t.y),base.a);
 tap(sum,weight,vec2(a.x,b.y),(1.-t.x)*t.y,base.a);
 tap(sum,weight,b,t.x*t.y,base.a);
 sum/=max(.0001,weight);
 float near=1.-smoothstep(.30,.76,base.a);
 float red=smoothstep(.55,.92,base.r-max(base.g,base.b));
 float limit=mix(.97,.66,near*driving);
 float scale=min(1.,limit/max(.001,sum.a))*(1.-.67*red*near);
 sum*=scale;
 gl_FragColor=vec4(base.rgb*(1.-sum.a)+sum.rgb,1.);
}`;

const lampVS=`
attribute vec4 point;
uniform mat4 vp;
uniform float height;
varying float glow;
void main(){
 gl_Position=vp*vec4(point.xyz,1.);
 gl_PointSize=clamp(height*.43/max(.1,gl_Position.w),4.,78.);
 glow=point.w;
}`;
const lampFS=`
precision mediump float;
varying float glow;
void main(){
 vec2 p=gl_PointCoord-.5;
 float r=dot(p,p);
 vec3 core=vec3(1.,.23,.08)*(1.-smoothstep(.045,.10,max(abs(p.x),abs(p.y))));
 gl_FragColor=vec4(core+vec3(1.,.017,.004)*exp(-r*17.),glow);
}`;

function cloudNoise(bytes){
  const noise=new Uint8Array(256*256*4);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++)for(let c=0;c<3;c++){
    let sum=0,total=0;
    for(let k=4,w=1;k<=128;k*=2,w*=.71){
      const u=x*k/256,v=y*k/256,i=u|0,j=v|0;
      const a=smooth(0,1,u-i),b=smooth(0,1,v-j);
      const at=(l,m)=>bytes[4*(((l%k)+k-4)+(m%k)*256)+c];
      sum+=w*lerp(lerp(at(i,j),at(i+1,j),a),lerp(at(i,j+1),at(i+1,j+1),a),b);
      total+=w;
    }
    noise[4*(x+y*256)+c]=255*sat(.5+1.65*(sum/total/255-.5));
  }
  return noise;
}
const maxPuffs=1800,vertexStride=13;
const corners=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1];
export function createSpray(gl,shader,roadAt,grain,circuit,groundSpeed,sceneTarget){
  const target=gl.TEXTURE_2D;
  const water=waterSampler(grain);
  function program(vs,fs,names){
    const handle=gl.createProgram();
    gl.attachShader(handle,shader(gl.VERTEX_SHADER,vs));
    gl.attachShader(handle,shader(gl.FRAGMENT_SHADER,fs));
    gl.linkProgram(handle);
    if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle));
    const pass={handle,buffer:gl.createBuffer()};
    for(const name of names.split(' '))pass[name]=gl.getUniformLocation(handle,name);
    return pass;
  }
  const spray=program(sprayVS,sprayFS,'vp scene noiseTex uMap pixel sun light sunView sunCol skyCol clock shadows');
  const lamp=program(lampVS,lampFS,'vp height');
  const composite=program(`attribute vec2 pos; varying vec2 uv;
    void main(){uv=.5+.5*pos;gl_Position=vec4(pos,0.,1.);}`,composeFS,'scene fog size driving');
  function bind(p,name,n,stride,offset){
    const index=gl.getAttribLocation(p.handle,name);
    gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,n,gl.FLOAT,false,stride*4,offset*4);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,composite.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.activeTexture(gl.TEXTURE0);
  function texture(repeat=false){
    const tex=gl.createTexture();
    gl.bindTexture(target,tex);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,repeat?gl.LINEAR_MIPMAP_LINEAR:gl.NEAREST);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,repeat?gl.LINEAR:gl.NEAREST);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(target,axis,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    return tex;
  }
  const scene=texture(),fog=texture(),fb=gl.createFramebuffer(),noise=texture(true);
  gl.texImage2D(target,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,cloudNoise(grain));
  gl.generateMipmap(target);
  const data=new Float32Array(maxPuffs*6*vertexStride),lights=new Float32Array(22*4);
  let width,height,w,h,frame,now=0,cursor=0,bulbs=0,wake=0;
  const depths=new Float32Array(maxPuffs);
  const order=new Uint16Array(maxPuffs),indices=new Uint16Array(maxPuffs*6);
  const sortedBuffer=gl.createBuffer();
  let hasSmoke=false;
  const trails=new Map();
  const tyreTrail=[];
  function reset(){trails.clear();tyreTrail.length=0;now=0;}
  let floatFog=false;
  function resize(){
    floatFog=sceneTarget.active;
    width=gl.drawingBufferWidth;height=gl.drawingBufferHeight;
    w=Math.ceil(width/2);h=Math.ceil(height/2);
    if(!floatFog){
      gl.bindTexture(target,scene);
      gl.texImage2D(target,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    }
    gl.bindTexture(target,fog);
    gl.texImage2D(target,0,floatFog?gl.RGBA16F:gl.RGBA,w,h,0,gl.RGBA,floatFog?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,fog,0);
    const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    sceneTarget.bind();
    return ok;
  }

  function puff(x,y,z,c,s,length,wide,tall,density,seed,tilt=0,age01=0){
    if(density<.004||cursor>=data.length)return;
    const {vp,view}=frame;
    const depth=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
    if(depth<=.32)return;
    const u=(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/depth;
    const v=(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/depth;
    const dx=vp[0],dy=vp[4],dz=vp[8];
    const ex=vp[1],ey=vp[5],ez=vp[9];
    const a=(dx*c+dz*s-dy*tilt)*length,b=(dz*c-dx*s)*wide,d=dy*tall;
    const e=(ex*c+ez*s-ey*tilt)*length,f=(ez*c-ex*s)*wide,g=ey*tall;
    const xx=a*a+b*b+d*d,yy=e*e+f*f+g*g;
    const rx=Math.sqrt(xx),ry=Math.sqrt(yy);
    if(Math.abs(u)>1+rx/depth||Math.abs(v)>1+ry/depth)return;
    const thick=Math.sqrt(((view[2]*c+view[10]*s-view[6]*tilt)*length)**2+
      ((view[10]*c-view[2]*s)*wide)**2+(view[6]*tall)**2);
    const shear=(a*e+b*f+d*g)/Math.max(.001,rx);
    const scale=.5/Math.max(depth,thick*.94);
    const ax=rx*scale,ay=shear*scale,by=Math.sqrt(Math.max(.00001,yy-shear*shear))*scale;
    density*=smooth(.36,Math.max(.85,thick*1.28),depth);
    if(density<.005)return;
    const slot=cursor/(6*vertexStride);
    depths[slot]=depth;
    order[slot]=slot;
    if(seed>=1&&seed<2)hasSmoke=true;
    for(let k=0;k<12;k+=2){
      data[cursor++]=x;data[cursor++]=y;data[cursor++]=z;data[cursor++]=thick;
      data[cursor++]=ax;data[cursor++]=ay;data[cursor++]=0;data[cursor++]=by;
      data[cursor++]=corners[k];data[cursor++]=corners[k+1];
      data[cursor++]=density;data[cursor++]=seed;data[cursor++]=age01;
    }
  }

  function emit(car,id,speed,history){
    const {options:o,eye,mode,rain,labPose,replay}=frame;
    const {x,z,heading}=car.pose,c=Math.cos(heading),s=Math.sin(heading);
    const distance=Math.hypot(x-eye[0],z-eye[2]);
    if(distance>190)return;
    const strength=o.sprayDensity*(1-smooth(110,190,distance));
    const driving=!['orbit','broadcast'].includes(mode);
    const traffic=car.player?1:driving?.50:.69;
    const lift=o.sprayHeight,spread=o.spraySpread;
    const front=car.team==='redbull'?1.22:1.27;
    const rear=car.team==='redbull'?-1.615:car.team==='ferrari'?-1.65:-1.71;
    const seed=13*id+35;
    const rearView=((x-eye[0])*c+(z-eye[2])*s)/Math.max(distance,.01);
    const own=car.player;
    const follow=own && mode==='chase';
    const onboard=own && ['cockpit','halo','frontwing'].includes(mode);
    const detail=1-smooth(21,48,distance);
    const power=smooth(1,17,speed)*(.34+.66*sat(speed/42));
    if(speed<=1 && !replay && !history?.some(p=>p.speed>1))return;
    const height=roadAt(x,z);
    if(speed>1 && distance<96 && rearView>.16 && !onboard && !(own&&mode==='rear')){
      const back=car.team==='redbull'||car.team==='ferrari'?2.265:2.18;
      const pulse=.35+.65*smooth(.21,.29,Math.cos(13*now+seed));
      lights[bulbs++]=x-c*back;lights[bulbs++]=height+.35;lights[bulbs++]=z-s*back;
      lights[bulbs++]=pulse*smooth(.16,.66,rearView)*smooth(1,5,speed);
    }
    if(!labPose&&!replay && history.length){
      const prev=history.at(-2);
      history.at(-1).progress=circuit.project(x,z,prev?.progress).progress;
    }
    const progress=labPose?car.progress+frame.labOffset:
       replay?circuit.project(x,z).progress:history.at(-1).progress;
    const mid=circuit.poseAt(progress);
    const lane=(z-mid.z)*Math.cos(mid.heading)-(x-mid.x)*Math.sin(mid.heading);
    const poseAtAge=age=>labPose?labPose(car,age*speed):
      sampleTrail(history,replay?(now-age)*1000:now-age);
    const speedAt=pose=>labPose?speed:replay?groundSpeed(Math.max(0,pose.speed)*340/23):pose.speed;
    if(detail>0 && power>0){
      const alpha=detail*power*strength*(follow?.54:onboard?.32:1);
      for(const side of [-1,1]){
        frontJets(now,seed,side,car.pose,front,rear,speed,spread,lift,poseAtAge,
          ({px,pz,back,x:dx,z:dz,angle,length,width,height,rise,weight,rand,
            curl,curlY,curlHeight,curlWidth,fan,lateral,tilt})=>{
            const wet=water(px,pz,rain,lane+side*.646-circuit.line.at(progress-back));
            const ground=roadAt(dx,dz),cos=Math.cos(angle),sin=Math.sin(angle);
            puff(dx,ground+rise,dz,cos,sin,length,width,height,alpha*wet*weight,rand);
            if(curl>0){
              const extent=length/Math.sqrt(1+tilt*tilt);
              puff(dx-s*lateral,ground+curlY,dz+c*lateral,cos,sin,extent,
                curlWidth,curlHeight,alpha*wet*curl,fan,tilt);
            }
          });
      }
    }
    if(onboard)return;
    if(detail>0 && power>0){
      for(const side of [-1,1]){
        const offset=side*.64;
        rearJets(now,seed,side,(age,period,kick,fan,weight,rand)=>{
          const pose=poseAtAge(age);
          if(!pose)return;
          const velocity=speedAt(pose);
          if(velocity<=1)return;
          const cos=Math.cos(pose.heading),sin=Math.sin(pose.heading);
          const px=pose.x+cos*rear-sin*offset,pz=pose.z+sin*rear+cos*offset;
          const run=velocity*age;
          const wet=water(px,pz,rain,lane+offset-circuit.line.at(progress-run));
          const carry=run*(.10+.13*rand)-.09;
          const out=side*(.035+run*(.014+.112*fan)*spread);
          const dx=px+cos*carry-sin*out,dz=pz+sin*carry+cos*out;
          const rise=run*(.026+.115*kick)*lift;
          const alpha=power*detail*strength*wet*weight*(follow?.46:1);
          puff(dx,roadAt(dx,dz)+.05+rise,dz,cos,sin,
            .23+velocity*period*.7+run*.14,(.12+run*.096)*spread,
            (.078+run*(.08+.075*fan))*lift,alpha,rand);
        });
      }
    }
    const period=.032,life=(.65+.55*rain)*o.sprayLife;
    const phase=fract(now/period+hash(seed));
    const first=Math.floor(now/period+hash(seed));
    const far=smooth(38,92,distance);
    const ownFade=follow?.20:own&&mode==='rear'?.46:traffic;
    for(let k=0;k<Math.ceil(life/period);k++){
      const age=(k+phase)*period;
      if(age>=life)break;
      const stamp=first-k;
      const sparse=smooth(.23,.49,age);
      const skip=1-(1-far)*(1-sparse);
      const lod=stamp%2===0?1+skip:1-skip;
      if(lod<.01)continue;
      const pose=poseAtAge(age);
      if(!pose)break;
      const velocity=speedAt(pose);
      if(velocity<1)continue;
      const speedFactor=smooth(1,19,velocity)*(.35+.65*sat(velocity/43));
      const back=2.16+age*Math.min(4.5,velocity*.13);
      const cos=Math.cos(pose.heading),sin=Math.sin(pose.heading);
      const ax=pose.x-back*cos,az=pose.z-back*sin;
      const eyeDistance=(ax-eye[0])*frame.vp[3]+(az-eye[2])*frame.vp[11];
      if(eyeDistance < -10 && Math.abs(frame.vp[7])<.35)continue;
      const road=roadAt(ax,az);
      const run=age*velocity;
      const t=age/life;
      const rise=(1-Math.exp(-run*.29))*speedFactor*(.65+.35*rain);
      const width=(.92+1.62*rise+age*2.2)*spread;
      const tall=(.52+1.30*rise+age*1.38)*lift;
      const rand=hash(seed+stamp),jitter=hash(95+stamp+seed)-.5;
      const y=road+tall*(.46+.24*rand);
      const along=.71+velocity*period*(1.07+skip*.82)+age*2.0;
      const skew=jitter*width*.59;
      const wx=ax-sin*skew+age*.73,wz=az+cos*skew+age*.35;
      const wet=water(ax,az,rain,lane-circuit.line.at(progress-run));
      const amount=wet*strength*speedFactor*(1-smooth(.08,1,t));
      const start=smooth(0,period,age);
      const alpha=amount*ownFade*start*lod*(.31+.91*Math.exp(-run*.15))/
        ((1+.53*skip)*(1+age*3.5));
      puff(wx,y,wz,cos,sin,along,width,tall,alpha,rand);
      if(far<1 && age<.65){
        const side=stamp%2?1:-1;
        const lateral=side*(.49+width*(.2+rand*.27));
        puff(ax-sin*lateral,road+tall*(.35+rand*.55),az+cos*lateral,cos,sin,
          along*.94,width*.66,tall*(.72+jitter*.3),
          alpha*(1-far)*(1-smooth(.26,.65,age))*1.05,hash(stamp+seed+63));
      }
      if(!own && ['cockpit','halo','frontwing','chase'].includes(mode)){
        const dist=Math.hypot(wx-eye[0],wz-eye[2]);
        wake=Math.max(wake,amount*(1-smooth(width*.6,width+2,dist)));
      }
    }
  }
  const defaultFrontTyres=[-.67,.67].map(side=>({axle:1.30,side,radius:.34,halfWidth:.15}));

  function frontSmoke(a,b,at,i,age,span,step,source){
    const tyre=(frame.smokeTyres??defaultFrontTyres)[i],scale=frame.smokeScale??1;
    const speed=groundSpeed(Math.abs(lerp(a.speed,b.speed,at))*340/23);
    const strength=smooth(.09,.96,a.frontSlip??1)*smooth(1.5,19,speed)*(1-.83*frame.rain);
    if(strength<.01)return;
    const angle=a.heading+at*Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading));
    const c=Math.cos(angle),s=Math.sin(angle);
    const px=lerp(a.x,b.x,at)+(c*tyre.axle-s*tyre.side)*scale;
    const pz=lerp(a.z,b.z,at)+(s*tyre.axle+c*tyre.side)*scale;
    const steer=angle+lerp(a.frontWheelSteer||0,b.frontWheelSteer||0,at);
    const wc=Math.cos(steer),ws=Math.sin(steer);
    const ground=roadAt(px,pz),r=tyre.radius*scale,halfWidth=tyre.halfWidth*scale,side=Math.sign(tyre.side);
    // Three overlapping lobes hug the rear semicircle of the locked tyre.
    if(source){
      for(const h of [.20,1,1.82]){
        const back=r*Math.sqrt(1-(h-1)**2);
        const out=side*halfWidth*.56;
        puff(px-wc*back-ws*out,ground+r*h,pz-ws*back+wc*out,wc,ws,
          r*(h===1?.95:.65),halfWidth*.94,r*.60,
          strength*(h>1?.68:1.05),1.12+.24*i+h*.08);
      }
      return;
    }
    const t=age/2.35;
    if(t>=1)return;
    const along=a.travelHeading??angle,dx=Math.cos(along),dz=Math.sin(along);
    const run=speed*age,mix=smooth(.24,4,run);
    const phase=.17*px+.113*pz+2.73*i;
    const curl=Math.sin(phase+2.3*age)+.48*Math.sin(.53*phase-3.7*age);
    const eddy=Math.cos(.83*phase+2.6*age)+.44*Math.cos(1.93*phase-1.7*age);
    const spread=.38*mix+.78*age;
    const drift=side*halfWidth*.55+spread*(side*.24+.37*curl);
    const back=.82*r;
    const y=ground+r*(.91+.12*eddy)+spread*(.59+.20*eddy);
    const x=px-wc*back-dz*drift+.24*age,z=pz-ws*back+dx*drift+.08*age;
    // Size and optical depth use the swept distance, including the partial head segment.
    const length=r*.67+span*(.84+.09*curl)+spread*.60;
    const density=strength*(1-smooth(.32,1,t))*Math.min(1.4,span/length*2)/
      (1+.48*age);
    const seed=1.49+.22*Math.sin(phase*.42+i)+.16*Math.sin(.82*phase+.18*step);
    puff(x,y,z,dx,dz,length,halfWidth*1.20+spread*(.88+.12*curl),
      r*.90+spread*(.65+.12*eddy),density*(1.06+.24*curl),seed,-.12*eddy*mix,t);
  }

  function emitTyres(){
    const {tyreFrame,replay,wheelOffsets,rain}=frame;
    const samples=replay?replay.lap.samples:tyreTrail;
    if(replay)tyreTrail.length=0;
    if(tyreFrame&&!replay){
      if(!samples.length&&!tyreFrame.smokingFront&&!tyreFrame.gravelWheels)return;
      const last=samples.at(-1);
      if(last&&Math.hypot(tyreFrame.x-last.x,tyreFrame.z-last.z)>12)samples.length=0;
      if(!samples.length||last.t<now*1000)samples.push({...tyreFrame,t:now*1000});
      while(samples.length>1&&samples[1].t<(now-2.5)*1000)samples.shift();
      if(!samples[0].smokingFront&&!samples[0].gravelWheels)samples.shift();
    }
    if(!samples.length)return;
    let end=samples.length-1;
    if(replay){
      let lo=0,hi=end;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(samples[mid].t<now*1000)lo=mid+1;else hi=mid;
      }
      end=lo;
    }
    const time=now*1000;
    const next=samples[end],prev=next.t>time&&end>0?samples[end-1]:next;
    const fraction=next===prev?0:sat((time-prev.t)/(next.t-prev.t));
    if(time>=prev.t&&time-next.t<180&&next.t-prev.t<=180&&Math.hypot(next.x-prev.x,next.z-prev.z)<=15){
      for(let i=0;i<2;i++)if((prev.smokingFront&~prev.gravelWheels)&(1<<i))
        frontSmoke(prev,next,fraction,i,0,0,0,true);
    }
    let start=end;
    while(start>0&&samples[start].t>(now-2.5)*1000)start--;
    for(let j=start;j<end;j++){
      const a=samples[j],b=samples[j+1];
      const smokingWheels=(a.smokingFront&3)&~a.gravelWheels;
      if(!a.gravelWheels&&!smokingWheels)continue;
      const interval=b.t-a.t;
      if(interval<=0||interval>180||Math.hypot(a.x-b.x,a.z-b.z)>15)continue;
      const speed=groundSpeed(Math.abs(a.speed)*340/23);
      if(speed<.6)continue;
      if(smokingWheels){
        const until=Math.min(time,b.t);
        const distance=Math.hypot(b.x-a.x,b.z-a.z);
        for(let lo=a.t;lo<until;){
          const step=Math.floor(lo/32);
          const hi=Math.min(until,(step+1)*32,lo+interval*.62/Math.max(.01,distance));
          const mid=(lo+hi)*.5;
          const span=distance*(hi-lo)/interval;
          for(let i=0;i<2;i++)if(smokingWheels&(1<<i))
            frontSmoke(a,b,(mid-a.t)/interval,i,(time-mid)/1000,span,step,false);
          lo=hi;
        }
      }
      if(!a.gravelWheels)continue;
      const direction=a.travelHeading??a.heading;
      const c=Math.cos(direction),s=Math.sin(direction);
      for(let stamp=Math.ceil(a.t/20);stamp*20<b.t&&stamp*20<=now*1000;stamp++){
        const age=now-stamp*.02;
        const f=(stamp*20-a.t)/interval;
        const angle=a.heading+f*Math.atan2(Math.sin(b.heading-a.heading),Math.cos(b.heading-a.heading));
        const cos=Math.cos(angle),sin=Math.sin(angle);
        for(let i=0;i<4;i++){
          const dust=!!(a.gravelWheels&(1<<i));
          if(!dust)continue;
          const [axle,side]=wheelOffsets[i];
          const px=lerp(a.x,b.x,f)+cos*axle-sin*side,pz=lerp(a.z,b.z,f)+sin*axle+cos*side;
          const rand=hash(stamp+11.71*i),eddy=hash(stamp*2.17+8.3*i);
          const life=1.95*(.75+.5*rand);
          if(age>=life)continue;
          const power=smooth(.6,14,speed)*(.28+.72*sat(speed/45))*(1-.96*rain);
          const wake=1-Math.exp(-age*speed*.38);
          const spread=wake*.60+age*1.24;
          const wakePhase=px*.26+pz*.31+i*2.22;
          const roll=wakePhase+age*5.1;
          const curl=Math.sin(roll);
          const billow=.65+.35*Math.sin(wakePhase*.64+1.3);
          const drift=Math.sign(side)*wake*.22+(eddy-.5)*spread*.70+
            curl*spread*.63;
          const rise=spread*.65*(.79+.33*rand+.36*Math.cos(roll));
          const width=.25+spread*(.57+.36*eddy+.30*billow);
          const height=.16+spread*1.06*(.62+.48*billow);
          const opacity=power*1.12*(.65+.56*billow)*
            (1-smooth(.15,life,age))/(1+age*1.85);
          const length=.29+.021*speed+spread*.65;
          const behind=Math.min(.38,age*speed*.5);
          const directionOffset=.54*curl*wake;
          const x=px-s*drift+age*.42-c*behind;
          const z=pz+c*drift-s*behind;
          const ground=(frame.gravelAt??roadAt)(px,pz);
          const seed=rand+2;
          puff(x,ground+.11+rise,z,Math.cos(direction+directionOffset),
            Math.sin(direction+directionOffset),length,width,height,opacity,seed,
            -.22*Math.cos(roll)*wake,age/life);
          if(stamp%2===0&&wake>.20){
            const scatter=spread*(.47+.35*rand)*Math.cos(roll+.7);
            puff(x-s*scatter,ground+.11+rise+spread*.52,z+c*scatter,
              c,s,length*.67,width*.70,height*.64,opacity*.38,eddy+2,0,age/life);
          }
        }
      }
    }
  }

  function prepare(input){
    frame=input;cursor=0;hasSmoke=false;bulbs=0;wake=0;
    const {field,options,mode,labTime,replay,dt,playerSpeed,ghostSpeed}=frame;
    if(input.wetRun&&!field){reset();return false;}
    now=labTime??(replay?replay.time/1000:now+dt);
    if(replay)trails.clear();
    if(input.tyreFrame||replay)emitTyres();
    if(!input.wetRun&&!cursor){trails.clear();return false;}
    const active=new Set();
    if(input.wetRun&&mode!=='track')for(const [i,car] of field.entries()){
      if(car.retired||(!car.player&&!options.field))continue;
      const speed=labTime!==null||car.player?playerSpeed:car.speed??ghostSpeed;
      let history=replay?.lap.samples;
      if(!replay&&labTime===null){
        active.add(car);
        history=trails.get(car);
        if(!history){history=[];trails.set(car,history);}
        const last=history.at(-1),{x,z,heading}=car.pose;
        if(last&&Math.hypot(last.x-x,last.z-z)>10)history.length=0;
        if(!history.length||now>last.t){
          if(history.length>1&&now-history.at(-2).t<.016)history.pop();
          history.push({x,z,heading,speed,t:now});
          while(history.length>2&&history[1].t<now-maxLife)history.shift();
        }
      }else if(speed<=1&&!replay)continue;
      emit(car,car.tieOrder??i,speed,history);
    }
    for(const car of trails.keys())if(!active.has(car))trails.delete(car);
    if(!cursor)return false;
    if(floatFog!==sceneTarget.active||width!==gl.drawingBufferWidth||height!==gl.drawingBufferHeight){
      gl.activeTexture(gl.TEXTURE0);
      if(!resize()){width=0;return false;}
    }
    return true;
  }
  function draw(){
    const {vp,options,view,sun,rain}=frame;
    gl.disable(gl.STENCIL_TEST);gl.disable(gl.CULL_FACE);gl.depthMask(false);
    gl.activeTexture(gl.TEXTURE0);
    if(bulbs){
      gl.colorMask(true,true,true,false);
      gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      gl.useProgram(lamp.handle);
      gl.uniformMatrix4fv(lamp.vp,false,vp);gl.uniform1f(lamp.height,height);
      gl.bindBuffer(gl.ARRAY_BUFFER,lamp.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,lights.subarray(0,bulbs),gl.STREAM_DRAW);
      bind(lamp,'point',4,4,0);
      gl.drawArrays(gl.POINTS,0,bulbs/4);
      gl.disable(gl.BLEND);
    }
    gl.colorMask(true,true,true,true);gl.disable(gl.DEPTH_TEST);
    if(sceneTarget.active)sceneTarget.resolve(true);
    else {
      gl.bindTexture(target,scene);
      gl.copyTexSubImage2D(target,0,0,0,0,0,width,height);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(spray.handle);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(target,noise);
    gl.uniform1i(spray.noiseTex,2);gl.uniform1i(spray.scene,0);gl.uniform1i(spray.uMap,1);
    gl.uniformMatrix4fv(spray.vp,false,vp);
    gl.uniform2f(spray.pixel,1/w,1/h);
    gl.uniform3fv(spray.sun,sun);
    const sx=sun[0]*view[0]+sun[1]*view[4]+sun[2]*view[8];
    const sy=sun[0]*view[1]+sun[1]*view[5]+sun[2]*view[9];
    const sz=sun[0]*view[2]+sun[1]*view[6]+sun[2]*view[10];
    const magnitude=Math.hypot(sx,sy,sz)||1;
    gl.uniform3f(spray.sunView,sx/magnitude,sy/magnitude,sz/magnitude);
    const backlight=sat(-sun[0]*view[2]-sun[1]*view[6]-sun[2]*view[10]);
    if(sceneTarget.active){
      const {sun:beam,sky}=frame.daylight;
      const scattered=sky.map((v,i)=>v*.66+beam[i]*(.28+.17*backlight));
      gl.uniform3fv(spray.sunCol,beam);
      gl.uniform3fv(spray.skyCol,sky);
      gl.uniform3fv(spray.light,scattered);
    }else{
      const evening=options.sun===2;
      const direct=(options.lighting?1:.25)*(1-.78*(frame.cloud??rain));
      gl.uniform3f(spray.sunCol,.82*direct,(evening?.71:.80)*direct,(evening?.60:.77)*direct);
      gl.uniform3f(spray.skyCol,.79-.09*rain,.81-.08*rain,.84-.08*rain);
      const lit=(1-.105*rain)*(1+.09*backlight)*(options.sun===2?.9:1);
      gl.uniform3f(spray.light,.85*lit,.886*lit,.92*lit);
    }
    gl.uniform1f(spray.clock,now);
    gl.uniform1f(spray.shadows,+(frame.bakedSun!==false&&options.lighting&&options.shadow));
    gl.bindBuffer(gl.ARRAY_BUFFER,spray.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,cursor),gl.STREAM_DRAW);
    bind(spray,'center',4,vertexStride,0);bind(spray,'axes',4,vertexStride,4);bind(spray,'corner',4,vertexStride,8);
    bind(spray,'age01',1,vertexStride,12);
    const vertices=cursor/vertexStride;
    if(hasSmoke){
      const puffs=order.subarray(0,vertices/6);
      puffs.sort((a,b)=>depths[b]-depths[a]||a-b);
      for(let i=0;i<puffs.length;i++){
        const start=puffs[i]*6;
        for(let k=0;k<6;k++)indices[i*6+k]=start+k;
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,sortedBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices.subarray(0,vertices),gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES,vertices,gl.UNSIGNED_SHORT,0);
    }else gl.drawArrays(gl.TRIANGLES,0,vertices);
    gl.disable(gl.BLEND);
    sceneTarget.bind();
    gl.clearColor(.69,.83,.97,1);
    gl.viewport(0,0,width,height);
    if(sceneTarget.active)gl.colorMask(true,true,true,false);
    gl.useProgram(composite.handle);
    gl.bindTexture(target,fog);
    gl.uniform1i(composite.fog,2);gl.uniform1i(composite.scene,0);
    gl.uniform2f(composite.size,w,h);
    gl.uniform1f(composite.driving,['broadcast','orbit'].includes(frame.mode)?0:1);
    gl.bindBuffer(gl.ARRAY_BUFFER,composite.buffer);
    bind(composite,'pos',2,2,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.activeTexture(gl.TEXTURE0);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.colorMask(true,true,true,false);
    return sat(wake);
  }
  return {reset,prepare,draw};
}
