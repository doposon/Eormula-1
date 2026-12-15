const defaults = {lighting:true,lod:true,reflections:true,fixture:'grid',camera:'chase',weather:'sunny',sun:1,scale:.75,speed:0,field:true,shadow:true,rain:true};
const choices = {fixture:['grid','corner'],camera:['chase','cockpit','halo','frontwing','rear','orbit','broadcast'],weather:['sunny','cloudy','light','medium','heavy'],sun:[0,1,2],scale:[.5,.75,1]};
export function installLab(gl,canvas,lens,paint){
  let options={...defaults},tick=0,calls=0,triangles=0,last={};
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
    last={tick,options:{...options},calls,triangles,submitMs:performance.now()-start,width:canvas.width,height:canvas.height};
    return structuredClone(last);
  };
  function seek(frame){
    if(!Number.isSafeInteger(frame)||frame<0||frame>180000)throw Error('Invalid tick');
    tick=frame;
    return renderOnce();
  }
  function configure(patch){
    for(const [key,value] of Object.entries(patch)){
      const valid=choices[key]?.includes(value)??(key==='speed'?Number.isFinite(value)&&value>=0&&value<=340:typeof defaults[key]==='boolean'&&typeof value==='boolean');
      if(!valid)throw Error('Invalid setting: '+key);
    }
    options={...options,...patch};
    return renderOnce();
  }
  function capture(){
    const metrics=renderOnce(),copy=document.createElement('canvas');
    copy.width=canvas.width;copy.height=canvas.height;
    const ctx=copy.getContext('2d');
    ctx.drawImage(canvas,0,0);
    if(options.rain && lens.width && lens.height && lens.style.display!=='none')ctx.drawImage(lens,0,0,copy.width,copy.height);
    return {metrics,png:copy.toDataURL('image/png')};
  }
  return {configure,seek,step:(count=1)=>seek(tick+count),renderOnce,capture,metrics:()=>structuredClone(last)};
}
