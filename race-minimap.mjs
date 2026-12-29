const teamColors={
 mclaren:'#ff8000',redbull:'#4779e6',ferrari:'#e8002d',mercedes:'#27f4d2',
 astonmartin:'#229971',alpine:'#ff87bc',williams:'#64c4ff',haas:'#e0e3e5',
 racingbulls:'#8895ff',audi:'#d9a8aa',cadillac:'#d4af37'
};
const width=240,height=180,padding=16;

export function createRaceMinimap(canvas){
 const ctx=canvas.getContext('2d');
 const outline=document.createElement('canvas');
 outline.width=width;outline.height=height;
 const map=outline.getContext('2d');
 let track,project;
 if(!ctx||!map)return ()=>{};

 function build(key,{line,triangles}){
  let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
  function include([x,z]){
   xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);
   zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);
  }
  if(line)line.forEach(include);
  else for(const {a,b,c} of triangles){include(a);include(b);include(c);}
  if(!Number.isFinite(xmin))return;
  const scale=Math.min((width-2*padding)/Math.max(1,xmax-xmin),(height-2*padding)/Math.max(1,zmax-zmin));
  const cx=(xmin+xmax)/2,cz=(zmin+zmax)/2;
  project=(x,z)=>[width/2+(x-cx)*scale,height/2+(z-cz)*scale];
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
   map.lineWidth=7;map.strokeStyle='#243a47';map.stroke(path);
   map.lineWidth=3;map.strokeStyle='#b3c5ce';map.stroke(path);
  }else{
   for(const {a,b,c,det} of triangles)polygon(det>0?[a,b,c]:[a,c,b]);
   map.fillStyle='#b3c5ce';map.fill(path);
   map.lineWidth=1.2;map.strokeStyle='#b3c5ce';map.stroke(path);
  }
 }

 return (key,geometry,player,field,ghost)=>{
  if(!player){canvas.hidden=true;return;}
  if(track!==key){
   project=null;
   build(key,geometry(key));
  }
  if(!project){canvas.hidden=true;return;}
  canvas.hidden=false;
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(outline,0,0);
  function dot({x,z},team,local=false){
   if(!Number.isFinite(x)||!Number.isFinite(z))return;
   const [px,py]=project(x,z);
   ctx.beginPath();
   ctx.arc(Math.max(6,Math.min(width-6,px)),Math.max(6,Math.min(height-6,py)),local?5.7:3.7,0,Math.PI*2);
   ctx.fillStyle=teamColors[team]||'#ccdce3';ctx.fill();
   ctx.lineWidth=local?2:1.2;ctx.strokeStyle=local?'#fff':'#07131b';ctx.stroke();
  }
  for(const car of field??[])if(!car.player&&!car.retired&&car.pose)dot(car.pose,car.team);
  if(ghost)dot(ghost,ghost.team);
  dot(player,player.team,true);
 };
}
