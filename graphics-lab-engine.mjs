import {preset,lensOptions,surfaceOptions} from './graphics-settings.mjs?v=perf1';
export const orbitHome={orbitYaw:-.72,orbitPitch:.66,orbitDistance:15};
export const ranges={sprayDensity:[0,2],spraySpread:[.4,2],sprayHeight:[.4,2],sprayLife:[.4,2],motionBlur:[0,1],paintReflection:[0,2],lightContrast:[0,1.6],speed:[0,340],orbitYaw:[-Math.PI,Math.PI],orbitPitch:[.025,1.54],orbitDistance:[2.9,55]};
const defaults={...orbitHome,...preset,fixture:'grid',camera:'chase',weather:'sunny',sun:1,scale:.75,speed:0,field:false};
const choices = {fixture:['grid','corner'],camera:['chase','cockpit','halo','frontwing','rear','orbit','broadcast'],weather:['sunny','cloudy','light','medium','heavy'],sun:[0,1,2],scale:[.5,.75,1]};
export function installLab({gl,webgl2,scene},canvas,paint){
  const webglVersion=webgl2?2:1;
  const query=new URLSearchParams(location.search);
  let options={...defaults,msaa:query.get('msaa')!=='0',hdr:scene.available&&query.get('hdr')!=='0',...lensOptions(query),...surfaceOptions(query)};
  let tick=0,calls=0,triangles=0,last={};
  for(const method of ['drawArrays','drawElements']){
    const original=gl[method].bind(gl);
    gl[method]=(...args)=>{
      calls++;
      const count=method==='drawArrays'?args[2]:args[1];
      if(args[0]===gl.TRIANGLES)triangles+=count/3;
      if(args[0]===gl.TRIANGLE_STRIP)triangles+=Math.max(0,count-2);
      return original(...args);
    };
  }
  const renderOnce=()=>{
    calls=triangles=0;
    const start=performance.now();
    paint(options,tick);
    last={webglVersion,bloomLevels:scene.bloomLevels,hdr:scene.active,hdrAvailable:scene.available,samples:scene.samples,exposure:scene.exposure,
          tick,options:{...options},calls,triangles,submitMs:performance.now()-start,width:canvas.width,height:canvas.height};
    return structuredClone(last);
  };
  function seek(frame){
    if(!Number.isSafeInteger(frame)||frame<0||frame>180000)throw Error('Invalid tick');
    tick=frame;
    return renderOnce();
  }
  function configure(patch,advance=false){
    for(const [key,value] of Object.entries(patch)){
      const range=ranges[key];
      const valid=choices[key]?.includes(value)??(range
        ? Number.isFinite(value)&&value>=range[0]&&value<=range[1]
        : typeof defaults[key]==='boolean'&&typeof value==='boolean');
      if(!valid)throw Error('Invalid setting: '+key);
    }
    options={...options,...patch};
    options.hdr=options.hdr&&scene.available;
    if(advance)return seek(tick+1);
    return renderOnce();
  }
  function capture(){
    const metrics=renderOnce(),copy=document.createElement('canvas');
    copy.width=canvas.width;copy.height=canvas.height;
    const ctx=copy.getContext('2d');
    ctx.drawImage(canvas,0,0);
    return {metrics,png:copy.toDataURL('image/png')};
  }
  return {configure,seek,step:(count=1)=>seek(tick+count),renderOnce,capture,metrics:()=>structuredClone(last)};
}
