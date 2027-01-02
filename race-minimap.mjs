const teamColors={
 mclaren:'#ff8000',redbull:'#4779e6',ferrari:'#e8002d',mercedes:'#27f4d2',
 astonmartin:'#229971',alpine:'#ff87bc',williams:'#64c4ff',haas:'#e0e3e5',
 racingbulls:'#8895ff',audi:'#d9a8aa',cadillac:'#d4af37'
};
const width=240,height=180,padding=15,pixelRatio=2;

export function createRaceMinimap(canvas){
 const ctx=canvas.getContext('2d');
 const outline=document.createElement('canvas');
 outline.width=width*pixelRatio;outline.height=height*pixelRatio;
 const map=outline.getContext('2d');
 let track,project;
 if(!ctx||!map)return ()=>{};
 canvas.width=outline.width;canvas.height=outline.height;
 map.scale(pixelRatio,pixelRatio);ctx.scale(pixelRatio,pixelRatio);

 function build(key,{line,triangles,rotation=0}){
  const c=Math.cos(rotation),s=Math.sin(rotation);
  const rotate=(x,z)=>[c*x-s*z,s*x+c*z];
  let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
  function include([x,z]){
   const [u,v]=rotate(x,z);
   xmin=Math.min(xmin,u);xmax=Math.max(xmax,u);
   zmin=Math.min(zmin,v);zmax=Math.max(zmax,v);
  }
  if(line)line.forEach(include);
  else for(const {a,b,c} of triangles){include(a);include(b);include(c);}
  if(!Number.isFinite(xmin))return;
  const scale=Math.min((width-2*padding)/Math.max(1,xmax-xmin),(height-2*padding)/Math.max(1,zmax-zmin));
  const cx=(xmin+xmax)/2,cz=(zmin+zmax)/2;
  project=(x,z)=>{
   const [u,v]=rotate(x,z);
   return [width/2+(u-cx)*scale,height/2+(v-cz)*scale];
  };
  track=key;
  map.clearRect(0,0,width,height);
  const path=new Path2D();
  function polygon(points){
   path.moveTo(...project(...points[0]));
   for(let i=1;i<points.length;i++)path.lineTo(...project(...points[i]));
   path.closePath();
  }
  map.lineJoin='round';
  if(line){
   polygon(line);
   map.lineWidth=7;map.strokeStyle='#182732b8';map.stroke(path);
   map.lineWidth=4.4;map.strokeStyle='#fbfdff';map.stroke(path);
  }else{
   for(const {a,b,c,det} of triangles)polygon(det>0?[a,b,c]:[a,c,b]);
   map.lineWidth=3.5;map.strokeStyle='#182732b8';map.stroke(path);
   map.fillStyle='#fbfdff';map.fill(path);
   map.lineWidth=1.2;map.strokeStyle='#fbfdff';map.stroke(path);
  }
 }

 return (key,geometry,player,field,ghost,ranks)=>{
  if(!player){canvas.hidden=true;return;}
  if(track!==key){
   project=null;
   build(key,geometry(key));
  }
  if(!project){canvas.hidden=true;return;}
  canvas.hidden=false;
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(outline,0,0,width,height);
  function dot({x,z},team,local=false,rank){
   if(!Number.isFinite(x)||!Number.isFinite(z))return;
   const radius=rank?(local?8.8:7):(local?6:4.3);
   const [px,py]=project(x,z);
   const cx=Math.max(radius+2,Math.min(width-radius-2,px));
   const cy=Math.max(radius+2,Math.min(height-radius-2,py));
   ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);
   const color=teamColors[team]||'#ccdce3';
   ctx.fillStyle=color;ctx.fill();
   ctx.lineWidth=local?1.8:1.15;ctx.strokeStyle=local?'#fff':'#182732';ctx.stroke();
   if(!rank)return;
   const rgb=Number.parseInt(color.slice(1),16);
   const brightness=.299*(rgb>>16)+.587*((rgb>>8)&255)+.114*(rgb&255);
   ctx.fillStyle=brightness>=147?'#06131b':'#fff';
   ctx.font=`bold ${local?10:8.5}px Arial`;
   ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillText(String(rank),cx,cy+.4);
  }
  // Draw leaders above nearby traffic, with the player's marker always on top.
  const cars=(field??[]).filter(car=>!car.player&&!car.retired&&car.pose);
  if(ranks)cars.sort((a,b)=>(ranks.get(b.slot)??99)-(ranks.get(a.slot)??99));
  for(const car of cars)dot(car.pose,car.team,false,ranks?.get(car.slot));
  if(ghost)dot(ghost,ghost.team);
  dot(player,player.team,true,ranks?.get(player.slot));
 };
}
