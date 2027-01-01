import {orbitHome,ranges} from './graphics-lab-engine.mjs?v=perf1';
import {lensKeys,lensOptions,names,showLensControls,surfaceKeys,surfaceOptions} from './graphics-settings.mjs?v=perf1';
const $=id=>document.getElementById(id);
const frame=document.querySelector('iframe'),controls=$('controls');
const raceURL=new URL($('raceLink').href);
const query=new URLSearchParams(location.search);
if(query.get('webgl')==='1')raceURL.searchParams.set('webgl','1');
raceURL.searchParams.set('msaa',query.get('msaa')==='0'?'0':'1');
if(query.get('hdr')==='0')raceURL.searchParams.set('hdr','0');
const hdrKeys=[...lensKeys,...surfaceKeys];
for(const [key,value] of Object.entries({...lensOptions(query),...surfaceOptions(query)}))raceURL.searchParams.set(key,+value);
const tuning={paintReflection:'整车反光',lightContrast:'明暗对比',motionBlur:'动态模糊',
 sprayDensity:'水雾浓度',spraySpread:'横向扩散',sprayHeight:'扬水高度',sprayLife:'留存时间'};
const specs=[
 ['fixture','场景',{grid:'发车格',corner:'首弯'}],['camera','机位',{chase:'追尾',cockpit:'驾驶舱',halo:'T-Cam',broadcast:'赛道旁转播',orbit:'环绕 · Orbit Car',frontwing:'前翼',rear:'后视'}],
 ['weather','天气',{sunny:'晴',cloudy:'多云',light:'微雨',medium:'中雨',heavy:'大雨'}],['sun','太阳',['正午','下午','傍晚']],['scale','分辨率',{'.5':'50%','.75':'75%','1':'100%'}]
];
let api,playing=false,baseline,lastTime,intervals=[];
const ready=(async()=>{
 try{
  if(location.protocol==='file:')throw Error('请解压后运行 Start-Windows.cmd 启动');
  const labURL=new URL(raceURL);
  labURL.searchParams.set('graphicsLab','24');
  if(query.has('team'))labURL.searchParams.set('team',query.get('team'));
  frame.src=labURL.href;
  const limit=Date.now()+300000;
  while(!frame.contentWindow.labBoot){
   const child=frame.contentWindow;
   if(child.labError)throw Error(child.labError);
   if(Date.now()>limit)throw Error('载入超时 · '+($('status').textContent));
   if(child.labProgress)$('status').textContent=child.labProgress;
   await new Promise(resolve=>setTimeout(resolve,200));
  }
  const doc=frame.contentDocument,style=doc.createElement('style');
  style.textContent='body > *:not(#glcanvas){display:none!important} #glcanvas{position:fixed;inset:0}';
  doc.head.append(style);
  const progress=setInterval(()=>{
   if(frame.contentWindow.labProgress)$('status').textContent=frame.contentWindow.labProgress;
  },200);
  try{
   api=await frame.contentWindow.labBoot;
   show(api.renderOnce());
   document.querySelector('fieldset').disabled=false;
   const shot=query.get('shot');
   if(shot==='front'||shot==='backlit')$(shot).click();
   if(query.get('compare')==='1')$('compareLens').click();
   if(query.get('compare')==='p3')$('compareSurface').click();
   return api;
  }finally{clearInterval(progress);}
 }catch(error){
  $('status').textContent='载入失败 · '+error.message;
  throw error;
 }
})();
window.graphicsLab={ready:()=>ready};
window.addEventListener('resize',()=>{
 if(api&&!playing)show(api.renderOnce());
});
ready.then(engine=>Object.assign(window.graphicsLab,engine)).catch(()=>{});
function show(m){
 const orbit=m.options.camera==='orbit';
 const url=new URL(raceURL);
 for(const key of ['hdr','msaa',...hdrKeys,'spray','lighting','lod','reflections','shadow','selfShadow','occlusion','rain'])url.searchParams.set(key,+m.options[key]);
 for(const key of Object.keys(tuning)){
  $(key).value=m.options[key];
  $(key+'Value').textContent=Math.round(m.options[key]*100)+'%';
  url.searchParams.set(key,m.options[key]);
 }
 $('raceLink').href=url.href;
 viewport.classList.toggle('orbit',orbit);
 $('orbitTip').hidden=!orbit;
 if(!orbit){pointers.clear();pending=null;}
 $('hdr').disabled=!m.hdrAvailable;
 $('hdr').checked=m.options.hdr;
 showLensControls(document,m.options,m.hdr,m.options.scale);
 $('bloom').checked=m.bloomLevels>0;
 $('compareSurface').disabled=$('compareLens').disabled=!m.hdr;
 const format=m.hdr?'HDR · '+(m.samples?m.samples+'× MSAA':'MSAA 关')+' · 曝光 '+m.exposure:'LDR';
 $('status').textContent='WebGL '+m.webglVersion+' · '+format+' · 帧 '+m.tick+' · '+m.width+'×'+m.height+' · '+m.calls+' draws · '+(m.triangles/10000).toFixed(1)+' 万三角形 · 提交 '+m.submitMs.toFixed(1)+' ms'+(intervals.length?' · '+(1000*intervals.length/intervals.reduce((a,b)=>a+b,0)).toFixed(1)+' FPS':'');
}
function control(key,title,el,read){
 const label=document.createElement('label');label.append(title+' ',el);controls.append(label);el.id=key;
 el.onchange=()=>show(api.configure({[key]:read(el)}));
}
for(const [key,title,values] of specs){
 const el=document.createElement('select');
 for(const [value,name] of Object.entries(values))el.add(new Option(name,value));
 el.value=({sun:'1',scale:'.75'})[key]??Object.keys(values)[0];
 control(key,title,el,x=>['scale','sun'].includes(key)?Number(x.value):x.value);
}
const speed=document.createElement('input');Object.assign(speed,{type:'number',min:0,max:340,value:0});
control('speed','车速 km/h',speed,x=>Number(x.value=Math.min(340,Math.max(0,Number(x.value)))));
for(const key of ['lighting','hdr','msaa',...hdrKeys,'reflections','lod','shadow','selfShadow','occlusion','field','rain','spray']){
 const name=key==='field'?'对手':names[key][1];
 const el=document.createElement('input');el.type='checkbox';el.checked=key!=="field";control(key,name,el,x=>x.checked);
}
const panel=document.createElement('details');
panel.id='sprayPanel';
panel.innerHTML='<summary>扬水调节</summary><p>雨天行驶时生效。点击「大雨扬水」预览，播放可查看尾流。进入游戏会带上这组设置。</p>';
for(const [key,title] of Object.entries(tuning)){
 const label=document.createElement('label'),slider=document.createElement('input'),value=document.createElement('output');
 label.className='tuning';value.id=key+'Value';value.htmlFor.add(key);
 Object.assign(slider,{id:key,type:'range',min:ranges[key][0],max:ranges[key][1],step:.05,value:key==='motionBlur'?.55:1});
 let next;
 slider.oninput=()=>{
  value.textContent=Math.round(Number(slider.value)*100)+'%';
  if(!next)next=requestAnimationFrame(()=>{next=0;show(api.configure({[key]:Number(slider.value)}));});
 };
 if(key==='motionBlur')label.title='银石车载、追尾和环绕机位，车速超过 60 km/h 开始生效。0% 关闭。';
 label.append(title,value,slider);(key.startsWith('spray')?panel:controls).append(label);
}
controls.append(panel);
let request;
function pause(){if(pending)show(applyOrbit());playing=false;cancelAnimationFrame(request);$('play').textContent='播放';intervals=[];lastTime=null;}
function animate(now){
 if(!playing)return;
 if(lastTime!=null){intervals.push(now-lastTime);if(intervals.length>30)intervals.shift();}
 lastTime=now;show(pending?applyOrbit(true):api.step());request=requestAnimationFrame(animate);
}
$('play').onclick=()=>{if(playing)return pause();playing=true;$('play').textContent='暂停';request=requestAnimationFrame(animate);};
$('step').onclick=()=>{pause();show(api.step());};
$('reset').onclick=()=>{pause();show(api.seek(0));};
function saveFrame(){
 baseline=api.capture();
 $('overlay').src=baseline.png;
 $('mix').disabled=false;
 $('mix').value=50;
 $('mix').oninput();
}
$('save').onclick=()=>{pause();saveFrame();show(baseline.metrics);};
function compareWithout(keys){
 pause();
 const {options}=api.metrics();
 const restore=Object.fromEntries(keys.map(key=>[key,options[key]]));
 try{
  api.configure(Object.fromEntries(keys.map(key=>[key,false])));
  saveFrame();
 }finally{
  show(api.configure(restore));
 }
}
$('compareLens').onclick=()=>compareWithout(hdrKeys);
$('compareSurface').onclick=()=>compareWithout(surfaceKeys);
$('mix').oninput=()=>{
 const x=Number($('mix').value);
 $('overlay').hidden=x===0;
 $('overlay').style.clipPath='inset(0 '+(100-x)+'% 0 0)';
 $('split').hidden=x===0 || x===100;
 $('split').style.left=x+'%';
};
function download(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
$('png').onclick=()=>download(api.capture().png,'silverstone-frame.png');
$('json').onclick=()=>download('data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({current:api.metrics(),baseline:baseline?.metrics},null,2)),'silverstone-frame.json');

const viewport=frame.parentElement,pointers=new Map();
let pending=null,orbitRequest;
function applyOrbit(advance=false){
 const patch=pending;
 pending=null;
 return api.configure(patch,advance);
}
function orbitInput(dx,dy,scale){
 const opts=api.metrics().options;
 if(opts.camera!=='orbit')return;
 const current=pending||opts;
 const yaw=current.orbitYaw-dx*2*Math.PI/viewport.clientWidth;
 const clamp=(key,x)=>Math.max(ranges[key][0],Math.min(ranges[key][1],x));
 pending={
  orbitYaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),
  orbitPitch:clamp('orbitPitch',current.orbitPitch+dy*2/viewport.clientHeight),
  orbitDistance:clamp('orbitDistance',current.orbitDistance*scale)
 };
 if(!orbitRequest)orbitRequest=requestAnimationFrame(()=>{
  orbitRequest=null;
  if(pending&&!playing)show(applyOrbit());
 });
}
function resetOrbit(){
 if(!api||api.metrics().options.camera!=='orbit')return;
 pending=null;
 show(api.configure(orbitHome));
}
$('home').onclick=resetOrbit;
$('wetRun').onclick=()=>{
 pause();pointers.clear();
 const shot={fixture:'corner',camera:'orbit',weather:'heavy',speed:235,field:false,spray:true,
   orbitYaw:2.36,orbitPitch:.25,orbitDistance:5.45};
 for(const key of ['fixture','camera','weather','speed'])$(key).value=shot[key];
 $('field').checked=false;$('spray').checked=true;
 if(api.metrics().options.sprayDensity===0)shot.sprayDensity=1;
 panel.open=true;
 $('mix').value=0;$('mix').oninput();
 api.configure(shot);show(api.seek(0));
};
$('tail').onclick=()=>{
 pause();pointers.clear();
 $('fixture').value='grid';$('camera').value='orbit';
 api.configure({fixture:'grid',camera:'orbit',orbitYaw:-.622,orbitPitch:.038,orbitDistance:3.42});
 show(api.seek(0));
};
// Pin the P0 settings independently of saved preferences and future default changes.
// Clouds have no time uniform in this build. Tick zero also fixes the rain and spray clocks.
const referenceOptions={
 ...orbitHome,fixture:'grid',camera:'chase',speed:0,field:false,weather:'sunny',sun:1,scale:1,
 lighting:true,reflections:true,lod:true,shadow:true,selfShadow:true,occlusion:true,rain:true,spray:true,
 paintReflection:1.6,lightContrast:1.6,motionBlur:1,sprayDensity:1.1,spraySpread:1.2,sprayHeight:1.05,sprayLife:1.1
};
function reference(patch){
 pending=null;pause();pointers.clear();
 $('mix').value=0;$('mix').oninput();
 const {options:current,tick}=api.metrics();
 const options={...current,...referenceOptions,...patch};
 for(const key of ['fixture','camera','speed','weather','sun','scale'])$(key).value=options[key];
 for(const control of controls.querySelectorAll('input[type=checkbox]'))control.checked=options[control.id];
 if(tick!==0)api.seek(0);
 show(api.configure(options));
}
// Silverstone starting grid, same low front angle as the SF26 comparison.
const front={camera:'orbit',orbitPitch:.075,orbitDistance:4.62,orbitYaw:2.5200052167527325,sun:0};
$('front').onclick=()=>reference(front);
$('backlit').onclick=()=>reference({...front,orbitYaw:front.orbitYaw-.13,sun:2});
for(const [name,label,patch] of [
 ['noon','晴天正午',{sun:0,field:true}],
 ['sunset','傍晚逆光',{sun:2,camera:'orbit',orbitYaw:1.02,orbitPitch:.034,orbitDistance:6.9}],
 ['overcast','阴天',{fixture:'corner',weather:'cloudy'}],
 ['rain','大雨',{fixture:'corner',weather:'heavy',speed:235,camera:'orbit',orbitYaw:2.36,orbitPitch:.25,orbitDistance:5.45}]
]){
 const button=document.createElement('button');
 button.dataset.reference=name;
 button.textContent=label;
 button.onclick=()=>reference(patch);
 $('references').append(button);
}
viewport.addEventListener('dblclick',resetOrbit);
viewport.addEventListener('pointerdown',e=>{
 if(!viewport.classList.contains('orbit')||e.button!==0||pointers.size>=2)return;
 viewport.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,e);
});
function spread(){
 const [a,b]=pointers.values();
 return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
}
viewport.addEventListener('pointermove',e=>{
 const prev=pointers.get(e.pointerId);
 if(!prev)return;
 const before=pointers.size===2?spread():0;
 pointers.set(e.pointerId,e);
 if(before)orbitInput(0,0,before/spread());
 else orbitInput(e.clientX-prev.clientX,e.clientY-prev.clientY,1);
});
for(const type of ['pointerup','pointercancel','lostpointercapture']){
 viewport.addEventListener(type,e=>pointers.delete(e.pointerId));
}
viewport.addEventListener('wheel',e=>{
 if(!viewport.classList.contains('orbit'))return;
 e.preventDefault();
 const unit=e.deltaMode===1?16:e.deltaMode===2?viewport.clientHeight:1;
 orbitInput(0,0,Math.exp(e.deltaY*unit*.0014));
},{passive:false});
