export function setupAssists(panel) {
 const key='formula.drivingAssists.v1';
 let saved={};
 try {saved=JSON.parse(localStorage.getItem(key))||{};} catch {}
 const box=document.createElement('details');
 box.className='assist-controls';
 box.dataset.noI18n='';
 const names={steer:['Steering','转向助力'],edge:['Track limits','防越白线'],brake:['Auto brake','自动刹车']};
 const label=(en,zh)=>'<span lang="en">'+en+'</span><span lang="zh">'+zh+'</span>';
 box.innerHTML='<summary>'+label('Controls','操控')+'</summary><label><input type="checkbox"> '+label('Driving assists','驾驶辅助')+'</label><div class="assist-sliders"></div>';
 panel.querySelector('.lang-switch').after(box);
 const master=box.querySelector('input'),rows=box.lastElementChild;
 master.checked=saved.enabled===true;
 const hud=document.createElement('div');
 hud.className='assist-hud';hud.dataset.noI18n='';
 document.body.append(hud);
 const settings={enabled:master.checked}, gauges={};
 function save(){try{localStorage.setItem(key,JSON.stringify(settings));}catch{}}
 const row=document.createElement('label');
  row.innerHTML=label('Assist strength','驾驶辅助强度')+'<input type="range" min="0" max="100" step="1"><output></output>';
  const input=row.querySelector('input'),out=row.lastElementChild;
  const legacy=[saved.steer,saved.edge,saved.brake].filter(Number.isFinite);
  input.value=100*(Number.isFinite(saved.strength)?saved.strength:legacy.length?Math.min(...legacy):.5);
  function sync(){settings.strength=Number(input.value)/100;out.value=input.value+'%';}
  sync();input.oninput=()=>{sync();save();};rows.append(row);
 for(const [id,text] of Object.entries(names)){
  const g=document.createElement('div');g.innerHTML='<i><b></b></i>'+label(...text);hud.append(g);gauges[id]=g.querySelector('b');
 }
 rows.hidden=!master.checked;
 master.onchange=()=>{settings.enabled=master.checked;rows.hidden=!master.checked;hud.hidden=true;save();};
 hud.hidden=true;
 return {settings,show(active,steer=0,edge=0,brake=0){
   hud.hidden=!settings.enabled||!active;
   if(!hud.hidden)for(const [id,value] of Object.entries({steer,edge,brake}))gauges[id].style.height=(Math.min(settings.strength,Math.abs(value))*100)+'%';
 }};
}
