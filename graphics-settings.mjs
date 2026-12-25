export const preset={
 paintReflection:1.6,lightContrast:1.6,
 motionBlur:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:1,
 sprayDensity:1.1,spraySpread:1.2,sprayHeight:1.05,sprayLife:1.1,
 lighting:true,reflections:true,lod:true,shadow:true,selfShadow:true,occlusion:true,rain:true,spray:true,cloudShadows:true,sunHaze:true
};
const names={
 paintReflection:['Car reflection','整车反光',2],lightContrast:['Contrast','明暗对比',1.6],
 motionBlur:['Motion blur','动态模糊',1],sprayDensity:['Spray density','水雾浓度',2],
 spraySpread:['Spread','横向扩散',2,.4],sprayHeight:['Spray height','扬水高度',2,.4],
 sprayLife:['Lifetime','留存时间',2,.4],lighting:['Lighting','增强光影'],reflections:['Reflections','环境反射'],
 lod:['Distant LOD','远车简化'],shadow:['Shadows','投影'],selfShadow:['Self-shadow','车身自阴影'],
 occlusion:['Occlusion','环境遮蔽'],rain:['Rain particles','雨粒'],spray:['Spray','扬水'],
 cloudShadows:['Cloud shadows','云影'],sunHaze:['Sun haze','太阳雾']
};
export function graphicsSettings(panel){
 const query=new URLSearchParams(location.search),options={},storage='silverstone.graphics.v1';
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(storage))||{};}catch{}
 const box=document.createElement('details');
 box.className='graphics';box.dataset.noI18n='';
 box.innerHTML='<summary>Silverstone · Graphics / 银石画质</summary><div></div><button type="button">Reset / 重置</button><p><a href="./graphics-lab.html">Graphics Lab</a> · <a href="./classic.html">Classic / 旧版离线下载</a></p>';
 const group=box.querySelector('div'),reset=box.querySelector('button');
 const resets=[];
 for(const [key,[en,zh,max,min=0]] of Object.entries(names)){
  const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
  input.id=key;
  if(max)Object.assign(input,{type:'range',min,max,step:.05});
  else input.type='checkbox';
  label.innerHTML='<span lang="en">'+en+'</span><span lang="zh">'+zh+'</span>';
  label.append(input);
  if(max){label.append(out);box.insertBefore(label,reset);}else group.append(label);
  function update(){
   options[key]=max?+input.value:input.checked;
   if(max)out.textContent=Math.round(options[key]*100)+'%';
  }
  function set(value){
   if(max)input.value=value;else input.checked=!!value;
   update();
  }
  const raw=query.get(key);
  set(raw && Number.isFinite(+raw)?+raw:typeof saved[key]===typeof preset[key]?saved[key]:preset[key]);
  input.oninput=()=>{update();saved[key]=options[key];try{localStorage.setItem(storage,JSON.stringify(saved));}catch{}};
  resets.push(()=>set(preset[key]));
 }
 reset.onclick=()=>{saved={};try{localStorage.removeItem(storage);}catch{}resets.forEach(fn=>fn());};
 panel.append(box);
 return options;
}
