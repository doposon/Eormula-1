export const lensDefaults={bloom:true,colorGrade:true,vignette:true,dither:true,sharpen:false};
export const lensKeys=Object.keys(lensDefaults);
const surfaceDefaults={tyreCarbon:true,softSun:true};
export const surfaceKeys=Object.keys(surfaceDefaults);
export function surfaceOptions(query){
 return Object.fromEntries(surfaceKeys.map(k=>[k,query.get(k)!=='0']));
}
export function lensOptions(query,saved={}){
 const options={...lensDefaults};
 for(const key of lensKeys){
  if(query.get('lens')==='0')options[key]=false;
  else if(query.has(key))options[key]=query.get(key)==='1';
  else if(typeof saved[key]==='boolean')options[key]=saved[key];
 }
 return options;
}
export function showLensControls(root,options,hdr,scale){
 for(const key of [...lensKeys,...surfaceKeys,'msaa']){
  const input=root.getElementById(key);
  if(!input)continue;
  input.disabled=!hdr || ((key==='bloom'||key==='msaa') && scale<.75);
  input.checked=!input.disabled && options[key];
 }
}
export const preset={
 paintReflection:1.6,lightContrast:1.6,
 motionBlur:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:1,
 sprayDensity:1.1,spraySpread:1.2,sprayHeight:1.05,sprayLife:1.1,
 hdr:true,msaa:false,...lensDefaults,...surfaceDefaults,lighting:true,reflections:true,lod:true,shadow:true,selfShadow:true,occlusion:true,rain:true,spray:true
};
export const names={
 msaa:['MSAA antialiasing','MSAA 抗锯齿'],hdr:['HDR','HDR 色调映射'],bloom:['Bloom','泛光'],colorGrade:['Color grading','色彩分级'],
 vignette:['Vignette','暗角'],dither:['Dithering','防色带抖动'],sharpen:['Sharpening','轻锐化'],
 lighting:['Lighting','增强光影'],reflections:['Reflections','环境反射'],
 tyreCarbon:['Tyres & carbon','轮胎与裸碳'],softSun:['Softer sunlight','晴天降曝光'],
 lod:['Distant LOD','远车简化'],shadow:['Shadows','投影'],selfShadow:['Self-shadow','车身自阴影'],
 occlusion:['Occlusion','环境遮蔽'],rain:['Rain particles','雨粒'],spray:['Spray','扬水']
};
const ranges={paintReflection:[0,2],lightContrast:[0,1.6],motionBlur:[0,1],sprayDensity:[0,2],
 spraySpread:[.4,2],sprayHeight:[.4,2],sprayLife:[.4,2]};
export function graphicsSettings(panel,hdrAvailable=true){
 const query=new URLSearchParams(location.search),options={},storage='silverstone.graphics.v1';
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(storage))||{};}catch{}
 const lens=lensOptions(query,saved);
 const group=document.createElement('div');
 group.className='graphics';
 group.dataset.noI18n='';
 const grid=document.createElement('div');
 group.append(grid);
 for(const [key,fallback] of Object.entries(preset)){
  const raw=query.get(key);
  const value=raw && Number.isFinite(+raw)?+raw:typeof saved[key]===typeof fallback?saved[key]:fallback;
  if(typeof fallback==='number'){
   const [min,max]=ranges[key];
   options[key]=Math.min(max,Math.max(min,value));
   continue;
  }
  const [en,zh]=names[key],label=document.createElement('label'),input=document.createElement('input');
  label.innerHTML='<span lang="en">'+en+'</span><span lang="zh">'+zh+'</span>';
  input.type='checkbox';input.id=key;input.checked=options[key]=lens[key]??!!value;
  if(key==='hdr'&&!hdrAvailable){
   input.disabled=true;
   input.checked=options[key]=false;
  }
  input.oninput=()=>{
   saved[key]=options[key]=input.checked;
   try{localStorage.setItem(storage,JSON.stringify(saved));}catch{}
  };
  label.append(input);grid.append(label);
 }
 panel.append(group);
 return options;
}
