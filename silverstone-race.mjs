import {spaCenterline} from './src/spa-minimap.mjs';
import {createRouteCheckpoints,routeCheckpointPositions} from './src/route-checkpoints.mjs?v=2';
import {createDrivingTutorial} from './src/driving-tutorial.mjs?v=5';
import {createGuide,createImportedGuide} from './src/silverstone-guide.mjs?v=venues2';
import {singaporeCenterline} from './src/singapore-minimap.mjs?v=1';
import {createSkidSparksLayer, SPARK_LIFETIME_MS} from './src/skid-sparks.mjs?v=4';
import {createSceneTarget} from './src/hdr.mjs?v=perf1';
import {hdrGLSL,bindDaylight} from './src/daylight.mjs?v=sunny2';
import {carPart,partInterface,partVertex,partFragment} from './src/car-materials.mjs?v=p4a';
import {createRaceRenderer} from './src/webgl.mjs?v=p1';
import {createRaceMinimap} from './race-minimap.mjs?v=3';
import {driverFit,rb22SteeringCenter,steeringAngle} from './race-car-fit.mjs?v=1';
import {setupAssists} from './driving-assists.mjs?v=3';
import {loadDriver} from './rb22-driver.mjs?v=6';
import {loadSplitCar} from './split-car.mjs?v=fit1';
import {graphicsSettings,lensKeys,surfaceKeys,showLensControls} from './graphics-settings.mjs?v=perf1';
import {createRain} from './lab-rain.mjs?v=p2';
import {silverstoneGroundSpeed, engineAcceleration, motionMultiplier, makeSilverstoneCircuit, prepareSilverstoneTraffic, advanceSilverstoneCar} from './src/silverstone-gp.mjs?v=race-intervals';

import {createLoadingScreen,loadingImages} from './src/loading-screen.js?v=lobby4';

const labRequested = window.parent !== window && new URLSearchParams(location.search).has('graphicsLab');
const entryParams=new URLSearchParams(location.search);
const tutorialMode=entryParams.get('tutorial')==='1';
const chosenLanguage=entryParams.get('lang');
const tutorialLanguage=chosenLanguage==='zh'?'zh':'en';
const tutorialReturn=!tutorialMode&&(chosenLanguage==='zh'||chosenLanguage==='en');
const tutorialVisitKey='formula.tutorialSeen';
function needsFirstTutorial(){
 if(window.parent!==window||tutorialMode||tutorialReturn||globalThis.raceArchive||
    !['http:','https:'].includes(location.protocol))return false;
 try{return !localStorage.getItem(tutorialVisitKey);}catch{return false;}
}
const firstTutorial=needsFirstTutorial();
if(firstTutorial)location.replace(new URL('./tutorial.html',document.baseURI));
const tutorial=tutorialMode?createDrivingTutorial(tutorialLanguage,()=>{
 try{localStorage.setItem(tutorialVisitKey,'1');}catch{}
 const lobby=new URL('./index.html',document.baseURI);
 lobby.searchParams.set('lang',tutorialLanguage);
 const host=window.parent!==window?window.parent:window;
 host.location.replace(lobby.href);
}):null;
const status = document.getElementById('story');
const story = firstTutorial||labRequested||tutorialMode ? {update(){},remove(){status.remove();}}
 : tutorialReturn ? createTutorialReturnLoader()
 : await createLoadingScreen(status,new URL('./assets/loading/',import.meta.url));
function createTutorialReturnLoader(){
 const chinese=chosenLanguage==='zh';
 try{localStorage.setItem(tutorialVisitKey,'1');}catch{}
 document.documentElement.lang=chinese?'zh-CN':'en';
 document.body.classList.add('tutorial-return');
 status.setAttribute('role','status');
 const loading=chinese?'正在加载大厅…':'Loading the lobby…';
 status.textContent=loading;
 return {
  update(done,total){status.textContent=loading+' '+Math.round(done/total*100)+'%';},
  remove(){status.remove();}
 };
}
const assets = Object.create(null);
try {
 if(!firstTutorial){
  const trackResponse = await fetch(new URL('./assets/silverstone-gp.json?v=gp22', import.meta.url));
  if (!trackResponse.ok) throw new Error('Silverstone geometry: ' + trackResponse.status);
  const trackGeometry = await trackResponse.json();
  const circuit = makeSilverstoneCircuit(trackGeometry);
  let complete = 0;
  const paths = ["assets/alpine_car_glb_deflate_b64.bin", "assets/asset-026.bin", "assets/asset-027.bin", "assets/asset-028.bin", "assets/astonmartin_car_glb_deflate_b64.bin", "assets/audi_car_glb_deflate_b64.bin", "assets/cadillac_car_glb_deflate_b64.bin", "assets/car_col_b64.bin", "assets/car_pos_b64.bin", "assets/engine-source.mp3", "assets/ferrari_car_glb_deflate_b64.bin", "assets/haas_car_glb_deflate_b64.bin", "assets/mercedes_car_glb_deflate_b64.bin", "assets/npc_car_glb_deflate_b64.bin", "assets/racingbulls_car_glb_deflate_b64.bin", "assets/shanghai_route_b64.bin", "assets/shanghai_track_deflate_b64.bin", "assets/silverstone_ground_b64.bin", "assets/silverstone_source_glb_b64.bin", "assets/singapore_original_glb_b64.bin", "assets/spa_original_glb_b64.bin", "assets/spa_precise_terrain_b64.bin", "assets/spa_road_field_b64.bin", "assets/track_col_b64.bin", "assets/track_pos_b64.bin", "assets/user_car_glb_deflate_b64.bin", "assets/williams_car_glb_deflate_b64.bin"];
  const queue = paths.filter(path=>{
    if(tutorialMode)return /\/(?:mercedes_car_|silverstone_|asset-027|car_(?:pos|col)_|track_(?:pos|col)_|engine-source)/.test(path);
    return !labRequested || !/(shanghai|spa_|singapore|engine-source|asset-02[68])/.test(path);
  });
  story.update(0,queue.length);
  const total = queue.length;
  tutorial?.loading('download',0,total);
  if(labRequested)window.labProgress='正在读取资源 0 / '+total;
  await Promise.all(Array.from({length:labRequested?1:4}, async () => {
    while(queue.length) {
      const path=queue.shift();
      const response=await fetch(new URL(path+(path.includes('astonmartin_car_glb')?'?amr26=1':path.includes('mercedes_car_glb')?'?w17=1':/(?:npc|ferrari|user)_car_glb/.test(path)?'?split=2':''),import.meta.url));
      if(!response.ok) throw new Error(path+' ('+response.status+')');
      const blob=await response.blob();
      if(blob.size!=={"assets/user_car_glb_deflate_b64.bin": 32676272, "assets/npc_car_glb_deflate_b64.bin": 18447374, "assets/ferrari_car_glb_deflate_b64.bin": 8521484, "assets/mercedes_car_glb_deflate_b64.bin": 35734363, "assets/williams_car_glb_deflate_b64.bin": 5876077, "assets/alpine_car_glb_deflate_b64.bin": 5773566, "assets/audi_car_glb_deflate_b64.bin": 5923007, "assets/haas_car_glb_deflate_b64.bin": 6027082, "assets/racingbulls_car_glb_deflate_b64.bin": 6018773, "assets/astonmartin_car_glb_deflate_b64.bin": 35326035, "assets/cadillac_car_glb_deflate_b64.bin": 6254929, "assets/track_pos_b64.bin": 426888, "assets/track_col_b64.bin": 426888, "assets/car_pos_b64.bin": 87264, "assets/car_col_b64.bin": 87264, "assets/shanghai_track_deflate_b64.bin": 6902653, "assets/shanghai_route_b64.bin": 108220, "assets/silverstone_source_glb_b64.bin": 46500477, "assets/silverstone_ground_b64.bin": 86287, "assets/spa_precise_terrain_b64.bin": 329085, "assets/spa_road_field_b64.bin": 74812, "assets/spa_original_glb_b64.bin": 46341359, "assets/singapore_original_glb_b64.bin": 29761451, "assets/asset-026.bin": 67935, "assets/asset-027.bin": 114627, "assets/asset-028.bin": 368863, "assets/engine-source.mp3": 1207242}[path]) throw new Error('Incomplete resource: '+path);
      const resource=/(?:_car_glb_|silverstone_source_glb_)/.test(path) ||
        (labRequested && /(?:silverstone_ground|asset-027)/.test(path))
        ? blob : await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      });
      assets[path]=resource;
      complete++;
      tutorial?.loading('download',complete,total);
      story.update(complete,paths.length,complete+' / '+paths.length);
      if(labRequested)window.labProgress='正在读取资源 '+complete+' / '+total;
    }
  }));
  tutorial?.loading('unpack');
  if(tutorial)await new Promise(resolve=>setTimeout(resolve,0));

(()=>{
'use strict';
async function readPackedModel(source){
 if(source instanceof Blob)return new Uint8Array(await source.arrayBuffer());
 const raw=atob(source),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return bytes;
}
const labMode = window.parent !== window && new URLSearchParams(location.search).has('graphicsLab');
const DRIVING_CAMERAS = Object.freeze(['chase', 'cockpit', 'halo', 'frontwing', 'rear']);

function carBodyFrame(team, x, groundY, z, heading, suspension, scale=1) {
  const sign = team === 'mclaren' || team === 'redbull' ? 1 : -1;
  const originY = team === 'mclaren' ? .577 : team === 'redbull' ? .075 : .5;
  return {
    team, x, y: groundY + originY * scale, z, originY, sign, scale,
    heading: heading + (sign < 0 ? Math.PI : 0),
    pitch: suspension.pitch * sign,
    roll: suspension.roll * sign,
  };
}

function bodyDirection(frame, vector) {
  const [x, y, z] = vector;
  const cp = Math.cos(frame.pitch), sp = Math.sin(frame.pitch);
  const cr = Math.cos(frame.roll), sr = Math.sin(frame.roll);
  const px = cp * x - sp * y, py = sp * x + cp * y;
  const ry = cr * py - sr * z, rz = sr * py + cr * z;
  const ch = Math.cos(frame.heading), sh = Math.sin(frame.heading);
  return [ch * px - sh * rz, ry, sh * px + ch * rz];
}

function cockpitCamera(frame, mode = 'cockpit') {
  const halo = mode === 'halo';
  let mount;
  if (mode === 'frontwing') {
    const longNose = frame.team === 'mclaren';
    const height = longNose ? .53 : frame.team === 'redbull' ? .48 : .425;
    mount = { forward: longNose ? 2.39 : 1.77, height, left: .22, lookDown: 18, fov: 62 };
  } else if (frame.team === 'mercedes') {
    mount = halo
      ? { forward: -.18, height: 1.17, lookDown: 15, fov: 64 }
      : { forward: .10, height: .79, lookDown: 5, fov: 72 };
  } else if (frame.team === 'mclaren') {
    mount = halo
      ? { forward: .02, height: 1.19, lookDown: 12, fov: 75 }
      : { forward: .13, height: .81, lookDown: 4, fov: 72 };
  } else if (halo && frame.team === 'redbull') {
    mount = { forward: -.17, height: 1.02, lookDown: 15, fov: 57 };
  } else if (halo) {
    mount = { forward: -.35, height: 1.12, lookDown: 8, fov: 75 };
  } else if (['redbull', 'ferrari', 'astonmartin'].includes(frame.team)) {
    mount = { forward: -.10, height: .72, lookDown: 2, fov: 70 };
  } else {
    return null;
  }
  const offset = bodyDirection(frame, [mount.forward * frame.sign, mount.height - frame.originY, -(mount.left || 0) * frame.sign].map(v=>v*frame.scale));
  const eye = [frame.x + offset[0], frame.y + offset[1], frame.z + offset[2]];
  const angle = mount.lookDown * Math.PI / 180;
  const forward = bodyDirection(frame, [Math.cos(angle) * frame.sign, -Math.sin(angle), 0]);
  return {
    eye,
    center: eye.map((value, i) => value + forward[i] * 22),
    up: bodyDirection(frame, [0, 1, 0]),
    fov: mount.fov,
    near: .05,
  };
}

const APPROVED_AUDIO = {
 source:'屏幕录制 2026-10-30 091321.mp4',duration:75.392,
 banks:{
  acceleration:{key:'acceleration',count:5,nodes:[10.477813253012048,12.340614457831323,13.50796987951807,14.820801204819276,16.797144578313254,21.25367469879518]},
  braking:{key:'braking',count:5,nodes:[21.53753012048193,21.7468734939759,21.938475903614457,22.10524096385542,22.311036144578313,22.821975903614454]},
  coast:{key:'coast',count:1,nodes:[23.134216867469878,23.371945783132528]}
 }
};
function markedSegment(banks,state,gear){const b=banks[state];if(!b?.nodes)return null;const coast=state==='coast',source=coast?1:gear>b.count?5:gear,i=coast?0:state==='braking'?b.count-source:source-1;const start=b.nodes[i],end=b.nodes[i+1];return {start,end,duration:(end-start)*(!coast&&gear>b.count?(gear===6?1.25:1.5):1)};}
function brakeRepeatStart(index,duration){return index*duration+.075*index*(index+1);}
class MarkedTimeline {
 constructor(banks){this.banks=banks;this.reset();}
 reset(){this.gear=1;this.phase=this.banks.coast?.nodes?'coast':'silent';this.intent='coast';this.elapsed=0;this.coastArmed=false;this.revision=0;this.manualRevision=0;}
 enter(phase,elapsed=0){this.phase=phase;this.elapsed=elapsed;this.revision++;}
 coast(){this.coastArmed=false;this.enter(this.banks.coast?.nodes?'coast':'silent');}
 shift(delta){const n=Math.max(1,Math.min(7,this.gear+delta));if(n===this.gear)return;this.manualRevision++;this.gear=n;if(this.intent==='coast')this.coast();else this.enter(this.intent);}
 tick(dt,throttle,brake,auto=true){const next=brake?'braking':throttle?'acceleration':'coast';if(next!==this.intent){this.tick(dt,this.intent==='acceleration',this.intent==='braking',auto);this.intent=next;if(next==='acceleration'){this.coastArmed=false;this.enter(next);}else if(next==='braking')this.enter(next);else this.coast();dt=0;}
  if(this.phase==='silent')return;this.elapsed+=Math.max(0,dt);
  for(let safety=0;safety<32;safety++){const s=markedSegment(this.banks,this.phase,this.gear);if(!s){this.enter('silent');break;}if(this.elapsed<s.duration)break;
   const remaining=this.elapsed-s.duration;
   if(this.phase==='coast'||this.phase==='braking'&&this.gear===1)break;
   if(!auto||(this.phase==='acceleration'&&this.gear===7))break;
   if(this.phase==='braking'){this.gear--;this.coastArmed=true;}else this.gear++;
   this.enter(this.phase,remaining);
  }
 }
}
class MarkedAudio {
 constructor(ctx,buffer,banks){this.ctx=ctx;this.buffer=buffer;this.timeline=new MarkedTimeline(structuredClone(banks));this.master=ctx.createGain();this.master.gain.value=0;this.master.connect(ctx.destination);this.levels={coast:.65,braking:.7};this.node=null;this.nodes=[];this.lastTime=null;this.plan=null;this.active=false;}
 connectSource(n,phase){const gain=this.ctx.createGain();gain.gain.value=this.levels[phase]||1;n.connect(gain);gain.connect(this.master);n.levelGain=gain;}
 stopNode(){for(const n of this.nodes){try{n.stop();}catch{}n.disconnect();n.levelGain?.disconnect();}this.nodes=[];this.node=null;this.repeatPlan=null;}
 reset(){this.stopNode();this.timeline.reset();this.lastTime=null;this.plan=null;}
 dispose(){this.stopNode();this.master.disconnect();}
 update({active,throttle=false,brake=false,auto=true,volume=.4,recordedState=null}){const now=this.ctx.currentTime,dt=this.active&&this.lastTime!==null?now-this.lastTime:0;this.lastTime=now;this.active=active;
  if(!active){this.master.gain.cancelScheduledValues(now);this.master.gain.setValueAtTime(0,now);this.stopNode();this.plan=null;return;}
  if(recordedState){
   const t=this.timeline,s=recordedState;
   if(t.gear!==s.gear||t.phase!==s.phase||t.intent!==s.intent||Math.abs(t.elapsed+dt-s.elapsed)>.2)this.plan=null;
   Object.assign(t,s);
  }else this.timeline.tick(dt,throttle,brake,auto);const t=this.timeline;
  this.master.gain.setTargetAtTime(volume*.8*(t.phase==='coast'?(.3+.7*Math.exp(-t.elapsed/6)):1),now,.03);
  const plan=`${t.intent}:${auto}:${t.manualRevision}`;if(this.plan===plan){this.scheduleRepeats(now);return;}this.stopNode();this.plan=plan;if(t.phase==='silent')return;
  let phase=t.phase,gear=t.gear,elapsed=t.elapsed,at=now;
  for(let i=0;i<9;i++){const s=markedSegment(t.banks,phase,gear);if(!s)break;if(phase==='coast'||phase==='braking'&&gear===1){this.repeatPlan={base:at-elapsed,spec:s,index:0,phase};break;}const finite=auto&&(phase==='braking'||gear<7),remaining=Math.max(0,s.duration-elapsed),n=this.ctx.createBufferSource();n.buffer=this.buffer;this.connectSource(n,phase);n.playbackRate.value=1;
   {const tail=Math.min(.2,s.end-s.start),loopStart=s.end-tail;const offset=elapsed<s.end-s.start?s.start+elapsed:loopStart+(elapsed-(s.end-s.start))%tail;n.loop=true;n.loopStart=loopStart;n.loopEnd=s.end;n.start(at,offset);if(finite)n.stop(at+remaining);}
   this.nodes.push(n);this.node??=n;n.onended=()=>{n.disconnect();n.levelGain?.disconnect();this.nodes=this.nodes.filter(x=>x!==n);};if(!finite)break;at+=remaining;elapsed=0;gear+=phase==='acceleration'?1:-1;
  }
  this.scheduleRepeats(now);
 }
 scheduleRepeats(now){const p=this.repeatPlan;if(!p)return;const d=p.spec.duration;
  p.index=Math.max(p.index,Math.max(0,Math.floor((-(d+.075)+Math.sqrt((d+.075)**2+.3*Math.max(0,now-p.base)))/.15)));
  while(true){const start=p.base+brakeRepeatStart(p.index,d);if(start>now+30)break;const repeat=p.index++;const end=start+d;if(end<=now)continue;const n=this.ctx.createBufferSource(),at=Math.max(now,start);n.buffer=this.buffer;n.playbackRate.value=1;this.connectSource(n,p.phase);
   if(repeat>0){const fade=Math.min(.09,d*.2),g=n.levelGain.gain,level=this.levels[p.phase]||1;
    const initial=level*Math.min(1,(end-at)/fade);g.setValueAtTime(initial,at);g.setValueAtTime(initial,Math.max(at,end-fade));g.linearRampToValueAtTime(0,end);
   }
   const offset=p.spec.start+at-start;n.start(at,offset,end-at);n.stop(end);this.nodes.push(n);this.node??=n;n.onended=()=>{n.disconnect();n.levelGain?.disconnect();this.nodes=this.nodes.filter(x=>x!==n);};}
 }
}

//
//
const i18n = (() => {
  const STORAGE_KEY = 'formulaLanguage';
  const ATTRIBUTES = ['aria-label', 'title', 'alt', 'placeholder'];
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA']);

  const DICTIONARY = {
    'Formula Racing 2.17.7 · Cockpit Camera': '方程式赛车 2.17.7 · 座舱镜头',
    'FORMULA RACING 2.17.7 / MULTI-CIRCUIT': '方程式赛车 2.17.7 / 多赛道',
    'MULTI-CIRCUIT · PLAYER MODEL + CONTROLS PRESERVED · VARIABLE-PACE AI': '多赛道 · 保留玩家模型与操控 · 变速 AI',
    'Interactive car and camera test on a fixed oval circuit': '固定椭圆赛道上的赛车与镜头互动测试',
    'Studio': '工作室',
    'JS Studio': 'JS 工作室',

    'DOWNLOAD OFFLINE HTML': '下载离线 HTML',
    'PREPARING DOWNLOAD…': '正在准备下载…',
    'DOWNLOAD FAILED · CLICK TO RETRY': '下载失败 · 点击重试',
    '⚙ SETTINGS': '⚙ 设置',
    'Game settings': '游戏设置',
    'GAME SETTINGS': '游戏设置',
    'Close settings': '关闭设置',
    'Beginner Tutorial': '新手教程',
    'RESET TO CHECKPOINT (R)': '重置到检查点 (R)',
    'KM/H': '公里/小时',
    "REPLAY MATCH": "比赛回放",
    "Choose your team and the best-lap ghost team.": "选择你的车队和最快圈幽灵车的车队。",
    "Choose your team. You take one seat and an AI teammate takes the other.": "选择车队。你和 AI 队友各占一个车位。",
    "Race Laps": "比赛圈数",
    "FORMULA RACING · GRAND PRIX": "方程式赛车 · 大奖赛",
    "Start at P7 at 100 km/h. Complete a full out lap before your flying-lap timer begins.": "以 100 km/h 从第 7 位出发。完成一整圈出场圈后开始计时。",
    "Quick flying lap qualifying followed by the existing Grand Prix race.": "完成快速飞驰圈排位赛后进入大奖赛。",
    "CHOOSE TEAM": "选择车队",
    "R · RESET RUN AND KEEP BEST LAP · K / SKIP · SHOW GRID": "R · 重置并保留最快圈 · K / 跳过 · 查看发车位",
    "← BACK TO RACE MODE": "← 返回赛事模式",
    "SKIP": "跳过",
    "QUICK QUALIFYING": "快速排位",
    "OUT LAP": "出场圈",
    "PERSONAL BEST": "个人最快",
    "VALID LAPS": "有效圈",
    "FORMULA RACING": "方程式赛车",
    "RETIRE FROM RACE": "退出比赛",
    "← MAIN MENU": "← 主菜单",
    "CONTINUE →": "继续 →",
    "Formula Racing": "方程式赛车",
    'OPTIONS': '设置',
    'CHOOSE YOUR TRACK': '选择赛道',
    'CHOOSE A TEAM': '选择车队',
    'Track minimap': '赛道小地图',
    'Leader': '领跑',
    'Car preview. Drag or use the arrow keys to rotate.': '车辆预览。拖动或使用方向键旋转。',
    'LAP LENGTH': '单圈长度',
    'RACE': '开始比赛',
    '← BACK': '← 返回',
    'SHANGHAI INT.': '上海国际赛道',
    'Options': '设置',
    'GAMEPLAY': '游戏',
    'CONTROLS': '操控',
    'RACE': '赛事',
    'DISPLAY': '显示',
    'CONTINUE': '继续',
    'SUN ANGLE': '太阳角度',
    'POSITION': '车辆位置',
    'RENDER RESOLUTION': '渲染分辨率',
    'Render resolution': '渲染分辨率',
    'LOW': '低',
    'MID': '中',
    'HIGH': '高',
    'CAMERA VIEWS': '镜头视角',
    'V: Chase → Cockpit → Halo → Front wing → Rear': 'V 键：追尾 → 座舱 → 防滚架摄像机 → 前翼 → 车尾',
    'CHASE': '追尾',
    'COCKPIT': '座舱',
    'HALO / T-CAM': '防滚架摄像机',
    'FRONT WING': '前翼',
    'REAR VIEW': '车尾视角',
    'TRACK OVERVIEW': '赛道全景',
    'Orbit and overview are independent of V cycling': '环绕与全景不参与 V 键切换',
    'ORBIT CAR': '环绕赛车',
    'FULL TRACK OVERVIEW': '完整赛道全景',
    'ADVANCED & DEBUG': '高级与调试',
    'CHASE CAM': '追尾镜头',
    'RESET VIEW': '重置视角',
    'Change sunlight angle and real 3D projected shadows': '切换阳光角度和真实 3D 投影阴影',
    'Cycles Ferrari texture orientation: normal, flip V, flip U, flip both': '循环切换法拉利贴图方向：正常、翻转 V、翻转 U、两者都翻转',
    'Cycles render resolution only; physics and textures stay unchanged': '仅切换渲染分辨率，物理和贴图不变',
    'RESET GRID (R)': '重置发车位 (R)',
    'MIDDAY': '正午',
    'AFTERNOON': '下午',
    'EVENING': '傍晚',
    'NORMAL': '正常',
    'FLIP V': '翻转 V',
    'FLIP U': '翻转 U',
    'FLIP U+V': '翻转 U+V',
    'ENGINE AUDIO': '发动机音效',
    'Weather': '天气',
    'Sunny': '晴天',
    'Cloudy': '多云',
    'Light Rain': '小雨',
    'Medium Rain': '中雨',
    'Heavy Rain': '大雨',

    'ⓘ HELP': 'ⓘ 帮助',
    '✕ CLOSE HELP': '✕ 关闭帮助',
    'Show controls and information': '显示操控与说明',
    'EXIT': '退出',
    'GAS': '油门',
    'BRAKE': '刹车',
    'ROTATE YOUR PHONE TO LANDSCAPE': '请将手机横屏使用',
    'Touch controls': '触屏操控',
    'Steer left (A)': '向左转 (A)',
    'Steer right (D)': '向右转 (D)',
    'Brake (S)': '刹车 (S)',
    'Throttle (W)': '油门 (W)',
    'Change camera view (V)': '切换镜头视角 (V)',
    'Exit / pause (Esc)': '退出 / 暂停 (Esc)',
    'SPACE': '空格',
    'accelerate ·': '加速 ·',
    'progressive brake / reverse ·': '渐进刹车 / 倒车 ·',
    'steer ·': '转向 ·',
    'pause menu ·': '暂停菜单 ·',
    'pause/resume (3-second restart) ·': '暂停/继续（3 秒倒计时重新开始） ·',
    'reset player + NPC grid ·': '重置玩家与 NPC 发车位 ·',
    'cycle camera views.': '循环切换镜头视角。',
    'Player model:': '玩家车模：',
    'NPC model:': 'NPC 车模：',
    'Ferrari model:': '法拉利车模：',
    '· Mercedes model:': '· 梅赛德斯车模：',
    'LOADING CUSTOM CAR…': '正在加载自定义赛车…',
    'CUSTOM MODEL READY': '自定义车模已就绪',
    'MODEL LOAD FAILED · DEFAULT CAR': '车模加载失败 · 使用默认赛车',
    'LOADING AI CAR…': '正在加载 AI 赛车…',
    'NPC LOAD FAILED': 'NPC 加载失败',
    'LOADING FERRARI SF26…': '正在加载法拉利 SF26…',
    'FERRARI LOAD FAILED': '法拉利加载失败',
    'LOADING MERCEDES…': '正在加载梅赛德斯…',
    'MERCEDES CAR READY': '梅赛德斯赛车已就绪',
    'MERCEDES LOAD FAILED': '梅赛德斯加载失败',
    '· Williams, Alpine, Audi, Haas, Racing Bulls, Aston Martin and Cadillac load when selected · GHOST SPAWNS AFTER YOUR FIRST COMPLETE LAP; IT REPLAYS YOUR BEST RECORDED LAP':
      '· 威廉姆斯、阿尔派、奥迪、哈斯、红牛二队、阿斯顿·马丁和凯迪拉克会在选中时才加载 · 幽灵车会在你完成第一个完整圈后出现，并回放你记录到的最佳圈',
    'Holding heavy brake for 1.2 seconds from 310 km/h or faster can lock the front tyres. Low-speed braking will not lock the tyres. Track selection: Oval Circuit, Silverstone GP, Shanghai International, Spa-Francorchamps and Singapore. Spa and Singapore use your annotated original tracks; the original model is kept at full geometry / texture quality. Singapore uses its annotated FINISH .020 as a timing gate, and Spa uses its authored .026 finish marker. Silverstone uses a provisional virtual finish gate for lap timing; exact painted-line alignment still needs visual calibration. No independent NPC race line or difficulty selection: finish a valid lap to summon your best-lap ghost. Shanghai collisions use actual vertical geometry rather than an invisible raceline boundary. All eleven team models are available: McLaren, Red Bull, Ferrari, Mercedes, Aston Martin, Alpine, Williams, Haas, Racing Bulls, Audi and Cadillac. Green is grass; driving off-road causes strong speed loss and very weak acceleration. Road, edge lines and low red/white kerbs are prebuilt. Cars cast accurate sun-directed silhouettes instead of ellipse decals; the SUN button changes the light angle. Mouse drag orbits; scroll zooms. Chase camera pulls back smoothly and moves forward when braking. Ferrari UV test: use FERRARI UV to compare texture orientations.':
      '在时速达到 310 公里时开始持续重刹，按住 1.2 秒可触发前轮抱死。低速刹车不会抱死轮胎。赛道可选：椭圆赛道、银石大奖赛赛道、上海国际赛车场、斯帕-弗朗科尔尚和新加坡。斯帕和新加坡使用你标注过的原始赛道，原始模型保留完整的几何与贴图质量。新加坡以标注的 FINISH .020 作为计时门，斯帕使用自己标注的 .026 终点标记。银石使用临时的虚拟终点门来计圈；与地面喷涂线的精确对齐仍需目测校准。没有独立的 NPC 赛车线，也没有难度选择：完成一个有效圈后，你的最佳圈幽灵车就会出现。上海的碰撞使用真实的垂直几何，而不是看不见的赛车线边界。十一支车队的车模全部可用：迈凯伦、红牛、法拉利、梅赛德斯、阿斯顿·马丁、阿尔派、威廉姆斯、哈斯、红牛二队、奥迪和凯迪拉克。绿色是草地；驶出赛道会大幅掉速，加速也非常弱。路面、边线和低矮的红白路肩都是预先建好的。赛车投下与阳光方向一致的精确影子，而不是椭圆贴花；“光照”按钮可以改变光线角度。鼠标拖动可环绕观察，滚轮缩放。追尾镜头会平滑拉远，刹车时向前移动。法拉利贴图测试：用“法拉利 UV”按钮对比贴图方向。',

    'SPEED': '速度',
    'TURN RADIUS': '转弯半径',
    'GEAR': '挡位',
    'AUTO': '自动',
    'TRACK': '赛道',
    'ROAD': '路面',
    'GRASS': '草地',
    'GRAVEL': '碎石',
    'KERB': '路肩',
    'SHOULDER': '硬路肩',
    'KERB RUMBLE': '路肩震动',
    'WALL IMPACT': '撞墙',
    'TYRE LOCK': '轮胎抱死',
    'GRIP RECOVERY': '抓地力恢复',
    'LOCK-UP': '抱死',
    'WRONG WAY': '逆向行驶',
    'WRONG WAY – LAP INVALID': '逆向行驶 · 本圈无效',
    'WRONG WAY – +5s PENALTY': '逆向行驶 · 加罚 5 秒',
    'LAP INVALID · WRONG WAY': '本圈无效 · 逆向行驶',
    'LAST LAP INVALID · WRONG WAY': '上一圈无效 · 逆向行驶',
    'Driving instruments': '驾驶仪表',
    'TYRES ·': '轮胎 ·',
    'CONDITION': '状态',
    'FL CONDITION': '左前轮状态',
    'FR CONDITION': '右前轮状态',
    'RL CONDITION': '左后轮状态',
    'RR CONDITION': '右后轮状态',
    'FL': '左前',
    'FR': '右前',
    'RL': '左后',
    'RR': '右后',
    'SOFT · S': '软胎 · S',
    'MEDIUM · M': '中性胎 · M',
    'HARD · H': '硬胎 · H',
    'INTERMEDIATE · I': '半雨胎 · I',
    'FULL WET · W': '全雨胎 · W',
    'R · RESTART SESSION': 'R · 重新开始本场',

    'BEST LAP CHALLENGE': '最佳圈速挑战',
    'TOTAL TIME': '总用时',
    'CURRENT LAP': '当前圈',
    'LAST LAP': '上一圈',
    'VS PREVIOUS': '较上一圈',
    'GHOST: waiting for your first valid lap': '幽灵车：等待你完成第一个有效圈',
    'No completed laps yet': '还没有完成的圈',
    'WAIT FOR LIGHTS OUT': '等待熄灯起步',
    'Five red start lights': '五盏红色起步灯',

    'PAUSED': '已暂停',
    'Press SPACE to resume': '按空格键继续',
    'ESC / SPACE · resume with a 3-second countdown': 'ESC / 空格 · 以 3 秒倒计时继续',
    'SPACE · 3-second restart countdown': '空格 · 3 秒重新开始倒计时',
    'This browser lacks DEFLATE support.': '此浏览器不支持 DEFLATE 解压。',
    'This browser lacks built-in DEFLATE support.': '此浏览器不支持内置 DEFLATE 解压。',
    'This browser lacks built-in DEFLATE support. Please use a current Chrome or Edge.': '此浏览器不支持内置 DEFLATE 解压。请使用最新版 Chrome 或 Edge。',
    'This browser lacks 32-bit WebGL index support.': '此浏览器不支持 32 位 WebGL 索引。',
    'This browser lacks 32-bit WebGL index support. Please use a current Chrome or Edge.': '此浏览器不支持 32 位 WebGL 索引。请使用最新版 Chrome 或 Edge。',
    'Browser requires OES_element_index_uint to draw original Silverstone geometry': '浏览器需要 OES_element_index_uint 扩展才能绘制原始银石赛道几何。',
    'Wait for the 3-second countdown': '请等待 3 秒倒计时',
    'QUIT': '退出',
    'VIEW TRACK': '查看赛道',
    'SETTINGS': '设置',
    'REPLAY': '回放',
    'BACK TO PAUSE MENU · ESC': '返回暂停菜单 · ESC',
    'LAP REPLAY': '单圈回放',
    'Recorded lap': '已记录的圈',
    'Complete a lap to unlock replay.': '完成一圈后即可解锁回放。',
    'PAUSE': '暂停',
    'PLAY': '播放',
    'RESTART': '重新开始',
    'Replay camera': '回放镜头',
    'Replay position': '回放进度',
    'Chase': '追尾',
    'Cockpit': '座舱',
    'Halo / T-Cam': '光环 / 车顶摄像机',
    'Front Wing': '前翼',
    'Rear View': '车尾视角',
    'Orbit Car': '环绕赛车',
    'Track Overview': '赛道全景',
    'Drag to orbit · Scroll to zoom · Esc to return': '拖动环绕 · 滚轮缩放 · Esc 返回',

    'Engine Audio Setup': '发动机音效设置',
    'Select the original video or audio used in Audio Lab, then choose Continue.': '请选择音频实验室中使用的原始视频或音频，然后点击“继续”。',
    'Load the original 75-second Audio Lab recording to enable engine audio.': '请载入原始的 75 秒音频实验室录音以启用发动机音效。',
    'Volume': '音量',
    'Continue': '继续',
    'Skip for Now': '暂时跳过',
    'Engine audio ready': '发动机音效已就绪',
    'Engine audio ready · source saved for future visits': '发动机音效已就绪 · 录音已保存，下次访问可直接使用',
    'Engine ready · browser storage unavailable; download offline HTML to keep the recording.': '发动机音效已就绪 · 浏览器存储不可用；请下载离线 HTML 来保留录音。',
    'Unable to decode audio.': '无法解码音频。',
    'Select the original 75-second Audio Lab recording.': '请选择原始的 75 秒音频实验室录音。',
    'Audio download failed. Open ENGINE AUDIO to select a recording, or reload to retry.': '音频下载失败。请打开“发动机音效”选择录音，或刷新页面重试。',

    'CHOOSE YOUR': '选择你的',
    'RACE MODE': '比赛模式',
    'CIRCUIT': '赛道',
    'TEAMS': '车队',
    'Same car and physics. Choose a circuit, then choose your practice opponent pace.': '同样的赛车与物理。先选择赛道，再选择练习对手的速度。',
    '01 / DRIVE': '01 / 驾驶',
    'PRACTICE': '练习赛',
    'Free driving with the AI car. Choose Oval or Silverstone, then select Easy, Normal, Hard or Master.': '与 AI 赛车一起自由驾驶。选择椭圆或银石赛道，再选择简单、普通、困难或大师难度。',
    'ENTER PRACTICE': '进入练习赛',
    '02 / RACE WEEKEND': '02 / 比赛周末',
    'GRAND PRIX': '大奖赛',
    'COMING SOON': '敬请期待',
    'Grid start, race distance, results and more AI opponents.': '发车位起步、比赛圈数、成绩榜以及更多 AI 对手。',
    'MODE RESERVED': '模式预留中',
    'PRACTICE IS PLAYABLE NOW · GRAND PRIX IS A RESERVED PLACEHOLDER': '练习赛现已可玩 · 大奖赛为预留占位',
    'GRAND PRIX IS RESERVED FOR A FUTURE UPDATE · PRACTICE IS AVAILABLE NOW': '大奖赛将在以后的更新中推出 · 练习赛现已可玩',

    'Choose Oval, Silverstone, Shanghai, Spa or Singapore. Spa and Singapore load their unmodified original GLB textures on selection as free-drive previews.': '可选择椭圆、银石、上海、斯帕或新加坡。斯帕和新加坡在选中时会载入未经修改的原始 GLB 贴图，作为自由驾驶预览。',
    'TRACK 01 / SHORT': '赛道 01 / 短赛道',
    'OVAL CIRCUIT': '椭圆赛道',
    'The familiar compact closed loop. Best for testing acceleration, braking, tyre lock and camera behaviour.': '熟悉的紧凑封闭环形赛道。最适合测试加速、刹车、轮胎抱死和镜头表现。',
    'SELECT OVAL': '选择椭圆赛道',
    'TRACK 02 / GRAND PRIX': '赛道 02 / 大奖赛',
    'SILVERSTONE GP': '银石大奖赛赛道',
    'SILVERSTONE · GRAND PRIX': '银石 · 大奖赛',
    '02 / QUALIFY & RACE': '02 / 排位和正赛',
    'Qualify or press K to start from the back of the 22-car grid.': '参加排位，或按 K 从 22 辆车的末位发车。',
    'Silverstone 2024 · Grand Prix circuit': '银石 2024 · 大奖赛赛道',
    'New 2024-model Silverstone visual replacement. Free-drive preview; AI path and lap timing require route calibration.': '全新的 2024 款银石赛道视觉替换模型。自由驾驶预览；AI 路线和计圈需要校准路线。',
    'SELECT SILVERSTONE PREVIEW': '选择银石预览版',
    'SELECT SILVERSTONE 2024': '选择银石 2024',
    'LOADING TRACK MODEL…': '正在加载赛道模型…',
    'TRACK 03 / INTERNATIONAL': '赛道 03 / 国际',
    'SHANGHAI INTERNATIONAL CIRCUIT': '上海国际赛车场',
    'Your imported Shanghai 2018 circuit model. Pit complex, start lights, grid markings, asphalt, grass and kerbs are included; distant scenery is simplified.': '你导入的上海 2018 赛道模型。包含维修区、起步灯、发车格标线、沥青、草地和路肩；远景已简化。',
    'LOADING SHANGHAI…': '正在加载上海…',
    'SELECT SHANGHAI': '选择上海',
    'SHANGHAI FAILED TO LOAD': '上海加载失败',
    'TRACK 04 / BELGIUM · PREVIEW': '赛道 04 / 比利时 · 预览',
    'SPA-FRANCORCHAMPS': '斯帕-弗朗科尔尚',
    'Original 2022 GLB visual mesh; Blender-labelled ROAD, KERB, WALL and GRID_000–025 with separate FINISH. Free driving; no verified AI path yet.': '原始 2022 GLB 视觉网格；在 Blender 中标注了 ROAD、KERB、WALL 和 GRID_000–025，终点 FINISH 单独标注。自由驾驶；尚无经验证的 AI 路线。',
    'LOAD ORIGINAL SPA': '加载原始斯帕',
    'TRACK 05 / SINGAPORE · PREVIEW': '赛道 05 / 新加坡 · 预览',
    'MARINA BAY / SINGAPORE': '滨海湾 / 新加坡',
    'Original GLB, 30 preserved grid markers, missing .021, and .020 reserved exclusively for FINISH. Free driving; mesh terrain and AI pending calibration.': '原始 GLB，保留 30 个发车格标记，缺少 .021，.020 专门留给 FINISH。自由驾驶；网格地形和 AI 有待校准。',
    'LOAD SINGAPORE': '加载新加坡',
    'DECOMPRESSING ORIGINAL GLB / LOADING TEXTURES…': '正在解压原始 GLB / 加载贴图…',
    'FIVE CIRCUITS · SPA/SINGAPORE ARE PREVIEW MAPS · ORIGINAL MODEL DETAILS RETAINED': '五条赛道 · 斯帕/新加坡为预览地图 · 保留原始模型细节',
    'ORIGINAL SILVERSTONE 2024 GLB · ORIGINAL TEXTURES · FREE-DRIVE PREVIEW': '原始银石 2024 GLB · 原始贴图 · 自由驾驶预览',
    'SHANGHAI READY · MESH COLLISION BARRIERS · BLUE GRID MARKERS HIDDEN · DAYLIGHT': '上海已就绪 · 网格碰撞护栏 · 蓝色发车格标记已隐藏 · 白天',
    '← BACK TO CIRCUIT SELECT': '← 返回赛道选择',
    '← BACK TO TRACKS': '← 返回赛道',

    'Choose your team and the AI opponent team. All eleven team models are available; additional models load only when selected to save memory. Red Bull uses the detailed 2026 RB22 model.': '选择你的车队和 AI 对手车队。十一支车队的车模全部可用；为节省内存，其余车模只在选中时加载。红牛使用精细的 2026 款 RB22 模型。',
    'PLAYER · YOU DRIVE': '玩家 · 由你驾驶',
    'Your team': '你的车队',
    'Choose your team': '选择你的车队',
    "The selected team's model becomes your player car.": '所选车队的车模将成为你的玩家赛车。',
    'GHOST · BEST LAP': '幽灵车 · 最佳圈',
    'Ghost car': '幽灵赛车',
    'Choose NPC team': '选择 NPC 车队',
    'This car appears only after you complete your first valid lap, replaying your best lap. You may choose either available team.': '这辆车只会在你完成第一个有效圈之后出现，回放你的最佳圈。你可以选择任一可用车队。',
    'Additional available teams': '其他可用车队',
    '11 TEAMS · BEST-LAP GHOST REPLAY · NO AI DIFFICULTY': '11 支车队 · 最佳圈幽灵回放 · 无 AI 难度',
    'Choose your player and future best-lap ghost car; the ghost stays hidden until a valid lap is completed.': '选择你的玩家赛车和将来的最佳圈幽灵赛车；幽灵车在完成有效圈之前保持隐藏。',
    'Tyres': '轮胎',
    'Soft · High grip / Higher wear': '软胎 · 高抓地 / 磨损更快',
    'Medium · Balanced': '中性胎 · 均衡',
    'Hard · Longer life / Lower grip': '硬胎 · 寿命更长 / 抓地较低',
    'Intermediate · High wear in dry conditions': '半雨胎 · 干地磨损大',
    'Full Wet · Low dry grip / High dry wear': '全雨胎 · 干地抓地低 / 磨损大',
    'Session Laps': '本场圈数',
    '1 Lap': '1 圈',
    '2 Laps': '2 圈',
    '3 Laps': '3 圈',
    '4 Laps': '4 圈',
    '5 Laps': '5 圈',
    'Unlimited': '不限',
    'Weather affects road grip and braking distance. Every lap is recorded. Timing stops at the selected lap count. Press R to restart.': '天气会影响路面抓地力和刹车距离。每一圈都会被记录。到达所选圈数后计时停止。按 R 重新开始。',
    'Enable Tyre Wear': '启用轮胎磨损',
    'Tyres wear while moving. Off-track driving, braking and front-wheel lock-ups increase wear. Disable wear to keep fresh tyres. Restarting fits a new set.': '轮胎会在行驶中磨损。驶出赛道、刹车和前轮抱死都会加剧磨损。关闭磨损可一直保持新胎。重新开始会换上新的一套轮胎。',
    'START SESSION →': '开始比赛 →',
    'CARS READY · START LIGHTS NEXT': '赛车已就绪 · 接下来是起步灯',

    'WebGL unavailable': 'WebGL 不可用',
    'This test needs WebGL enabled in the browser. Try a current version of Chrome or Edge with hardware acceleration enabled.': '此测试需要浏览器启用 WebGL。请使用最新版 Chrome 或 Edge，并开启硬件加速。',
    'Game script error': '游戏脚本错误',
    'Unable to load the game. Check the local server and resource files, then reload.': '无法加载游戏。请检查本地服务器和资源文件，然后刷新页面。',
    'CLICK FOR ANOTHER F1 FACT': '点击查看另一条 F1 趣闻',
    'Next Formula 1 fun fact': '下一条 F1 趣闻',
    'PHOTO COULD NOT LOAD · CLICK TO CONTINUE': '图片无法加载 · 点击继续',
    'Game resource download': '游戏资源下载进度',

    'Fernando Alonso': '费尔南多·阿隆索',
    'Kimi Räikkönen': '基米·莱科宁',
    'Sebastian Vettel': '塞巴斯蒂安·维特尔',
    'Max Verstappen': '马克斯·维斯塔潘',
    'Michael Schumacher': '迈克尔·舒马赫',
    'Lewis Hamilton': '刘易斯·汉密尔顿',
    'Jenson Button': '詹森·巴顿',
    'Charles Leclerc': '夏尔·勒克莱尔',
    'Daniel Ricciardo': '丹尼尔·里卡多',
    'Carlos Sainz': '卡洛斯·塞恩斯',
    'Behind the memes, Fernando Alonso is a two-time F1 World Champion.': '梗图背后的费尔南多·阿隆索，是两届 F1 世界冠军。',
    'They call him “The Iceman.” Kimi Räikkönen became World Champion in 2007—by just one point.': '人称“冰人”。基米·莱科宁在 2007 年夺得世界冠军——仅凭 1 分的优势。',
    'Sebastian Vettel became F1’s youngest World Champion at just 23 years old.': '塞巴斯蒂安·维特尔 23 岁就成为 F1 史上最年轻的世界冠军。',
    'Max Verstappen won his first Grand Prix at 18. What were you doing at 18?': '马克斯·维斯塔潘 18 岁就赢下了自己的第一场大奖赛。你 18 岁在做什么？',
    'Michael Schumacher won seven world titles. One trophy cabinet probably wasn’t enough.': '迈克尔·舒马赫拿过七个世界冠军。一个奖杯柜大概是不够放的。',
    'Lewis Hamilton won the soaking-wet 2008 British Grand Prix by more than a minute. Rain mode: mastered.': '刘易斯·汉密尔顿在大雨倾盆的 2008 年英国大奖赛上以超过一分钟的优势夺冠。雨战模式：精通。',
    'Jenson Button was running last in the 2011 Canadian Grand Prix. He still won the race. Never give up.': '詹森·巴顿在 2011 年加拿大大奖赛中一度跑在最后一名，却依然赢下了比赛。永不放弃。',
    'Charles Leclerc grew up in Monaco—and finally won his home Grand Prix in 2024.': '夏尔·勒克莱尔在摩纳哥长大——并在 2024 年终于赢下了自己的主场大奖赛。',
    'Daniel Ricciardo celebrates podiums by drinking champagne from his shoe. Yes, his actual racing shoe.': '丹尼尔·里卡多登上领奖台后会用鞋子喝香槟。没错，就是他真正的比赛靴。',
    'Carlos Sainz won the 2024 Australian Grand Prix just weeks after appendix surgery. That’s quite a comeback.': '卡洛斯·塞恩斯在阑尾手术后仅几周，就赢下了 2024 年澳大利亚大奖赛。这个回归相当惊艳。'
  };

  const NAMES = {
    'mclaren': '迈凯伦', 'red bull': '红牛', 'red bull rb22': '红牛 RB22', 'ferrari': '法拉利',
    'ferrari sf26': '法拉利 SF26', 'mercedes': '梅赛德斯', 'aston martin': '阿斯顿·马丁',
    'alpine': '阿尔派', 'williams': '威廉姆斯', 'haas': '哈斯', 'racing bulls': '红牛二队',
    'audi': '奥迪', 'cadillac': '凯迪拉克', 'silverstone': '银石', 'shanghai': '上海',
    'spa': '斯帕', 'singapore': '新加坡', 'oval': '椭圆'
  };

  const lookup = new Map();
  for (const [english, chinese] of Object.entries(DICTIONARY)) lookup.set(normalise(english), chinese);

  function normalise(text) { return text.replace(/\s+/g, ' ').trim().toLowerCase(); }

  const PATTERNS = [
    [/^LAP (\d+) \/ ∞$/i, (m) => `第 ${m[1]} / ∞ 圈`],
    [/^LAP (\d+) \/ (\d+)$/i, (m) => `第 ${m[1]} / ${m[2]} 圈`],
    [/^LAP (\d+) · (.+)$/i, (m) => `第 ${m[1]} 圈 · ${m[2]}`],
    [/^LAP (\d+) (.+)$/i, (m) => `第 ${m[1]} 圈 ${m[2]}`],
    [/^LAP (\d+)$/i, (m) => `第 ${m[1]} 圈`],
    [/^FINISHED · (\d+) \/ (\d+)$/i, (m) => `已完成 · ${m[1]} / ${m[2]}`],
    [/^(\d+) LAPS COMPLETE · (.+)$/i, (m) => `${m[1]} 圈完成 · ${m[2]}`],
    [/^GHOST: BEST (.+) · replaying$/i, (m) => `幽灵车：最佳 ${m[1]} · 回放中`],
    [/^RESUMING IN (\d+)$/i, (m) => `${m[1]} 秒后继续`],
    [/^SUN: (.+)$/i, (m) => `光照：${tr(m[1])}`],
    [/^FERRARI UV: (.+)$/i, (m) => `法拉利 UV：${tr(m[1])}`],
    [/^RES: AUTO \((\d+)%\)$/i, (m) => `分辨率：自动 (${m[1]}%)`],
    [/^RES: (\d+)%$/i, (m) => `分辨率：${m[1]}%`],
    [/^FPS: (.+)$/i, (m) => `帧率：${m[1]}`],
    [/^(.+) · ROAD GRIP (\d+)%$/i, (m) => `${tr(m[1])} · 路面抓地力 ${m[2]}%`],
    [/^(.+) · WEAR OFF$/i, (m) => `${tr(m[1])} · 磨损关闭`],
    [/^(.+) · Available$/i, (m) => `${tr(m[1])} · 可用`],
    [/^(.+) READY · (\d+) MATERIAL (PARTS|BATCHES)$/i, (m) => `${tr(m[1])} 已就绪 · ${m[2]} 个材质${m[3].toUpperCase() === 'PARTS' ? '部件' : '批次'}`],
    [/^LOADING (.+) \+ (.+)…$/i, (m) => `正在加载 ${tr(m[1])} + ${tr(m[2])}…`],
    [/^LOADING (.+) MODEL…$/i, (m) => `正在加载 ${tr(m[1])} 模型…`],
    [/^(.+) MODEL READY$/i, (m) => `${tr(m[1])} 模型已就绪`],
    [/^(.+) LOAD FAILED · (.+)$/i, (m) => `${tr(m[1])} 加载失败 · ${m[2]}`],
    [/^CAR LOAD ERROR · (.+)$/i, (m) => `赛车加载错误 · ${m[1]}`],
    [/^FAILED: (.+)$/i, (m) => `失败：${m[1]}`],
    [/^SILVERSTONE LOAD FAILED · (.+)$/i, (m) => `银石加载失败 · ${m[1]}`],
    [/^SHANGHAI MODEL FAILED TO LOAD · (.+)$/i, (m) => `上海模型加载失败 · ${m[1]}`],
    [/^SELECT (SPA|SINGAPORE|SILVERSTONE|SHANGHAI) PREVIEW$/i, (m) => `选择${tr(m[1])}预览版`],
    [/^PLAYER: (.+) · GHOST: AFTER YOUR FIRST VALID LAP$/i, (m) => `玩家：${tr(m[1])} · 幽灵车：完成第一个有效圈后出现`],
    [/^FORMULA RACING · BUILD (.+)$/i, (m) => `方程式赛车 · 版本 ${m[1]}`],
    [/^FORMULA RACING · CIRCUIT SELECT$/i, () => '方程式赛车 · 赛道选择'],
    [/^FORMULA RACING · GRID SELECTION$/i, () => '方程式赛车 · 发车队伍选择'],
    [/^LOADING (\d+)%(?: · (\d+) \/ (\d+) FILES)?$/i, (m) => `加载中 ${m[1]}%${m[2] ? ` · ${m[2]} / ${m[3]} 个文件` : ''}`],
    [/^Spa model load failed: (.+)$/i, (m) => `斯帕模型加载失败：${m[1]}`],
    [/^Singapore model load failed: (.+)$/i, (m) => `新加坡模型加载失败：${m[1]}`]
  ];

  function translateCore(core) {
    if (!/[A-Za-z]/.test(core)) return null;
    const key = normalise(core);
    const exact = lookup.get(key);
    if (exact !== undefined) return exact;
    const named = NAMES[key];
    if (named !== undefined) return named;
    const flat = core.replace(/\s+/g, ' ').trim();
    for (const [pattern, build] of PATTERNS) {
      const match = pattern.exec(flat);
      if (match) return build(match);
    }
    return null;
  }
  function tr(text) { return translateCore(text) ?? text; }

  function translate(text) {
    const parts = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    if (!parts || !parts[2]) return null;
    const result = translateCore(parts[2]);
    return result === null ? null : parts[1] + result + parts[3];
  }

  let language = 'en';
  let observer = null;
  let started = false;
  const originalText = new WeakMap();   // text node -> English text
  const writtenText = new WeakMap();    // text node -> Chinese text we wrote
  const originalAttr = new WeakMap();   // element -> {attribute: English}
  const writtenAttr = new WeakMap();    // element -> {attribute: Chinese}

  function skipped(node) {
    const element = node.nodeType === 1 ? node : node.parentElement;
    if (!element) return true;
    if (SKIP_TAGS.has(element.tagName)) return true;
    return Boolean(element.closest && element.closest('[data-no-i18n]'));
  }

  function translateTextNode(node) {
    const current = node.nodeValue;
    if (writtenText.get(node) === current) return;
    if (skipped(node)) return;
    const result = translate(current);
    if (result !== null && result !== current) {
      originalText.set(node, current);
      writtenText.set(node, result);
      node.nodeValue = result;
    } else {
      originalText.delete(node);
      writtenText.delete(node);
    }
  }

  function translateAttributes(element) {
    if (skipped(element)) return;
    for (const attribute of ATTRIBUTES) {
      if (!element.hasAttribute(attribute)) continue;
      const current = element.getAttribute(attribute);
      const written = writtenAttr.get(element);
      if (written && written[attribute] === current) continue;
      const result = translate(current);
      if (result !== null && result !== current) {
        const originals = originalAttr.get(element) || {};
        const writes = written || {};
        originals[attribute] = current;
        writes[attribute] = result;
        originalAttr.set(element, originals);
        writtenAttr.set(element, writes);
        element.setAttribute(attribute, result);
      }
    }
  }

  function walk(root, handleText, handleElement) {
    if (root.nodeType === 3) { handleText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) handleElement(root);
    const doc = root.ownerDocument || root;
    const walker = doc.createTreeWalker(root, 1 | 4);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === 3) handleText(node); else handleElement(node);
    }
  }

  function restoreTextNode(node) {
    if (!originalText.has(node)) return;
    if (writtenText.get(node) === node.nodeValue) node.nodeValue = originalText.get(node);
    originalText.delete(node);
    writtenText.delete(node);
  }
  function restoreAttributes(element) {
    const originals = originalAttr.get(element);
    if (!originals) return;
    const writes = writtenAttr.get(element) || {};
    for (const attribute of Object.keys(originals)) {
      if (element.getAttribute(attribute) === writes[attribute]) element.setAttribute(attribute, originals[attribute]);
    }
    originalAttr.delete(element);
    writtenAttr.delete(element);
  }

  function onMutations(records) {
    for (const record of records) {
      if (record.type === 'characterData') translateTextNode(record.target);
      else if (record.type === 'attributes') translateAttributes(record.target);
      else for (const added of record.addedNodes) walk(added, translateTextNode, translateAttributes);
    }
  }

  function updateSwitches() {
    for (const button of document.querySelectorAll('[data-lang]')) {
      button.setAttribute('aria-pressed', String(button.dataset.lang === language));
    }
  }

  function setLanguage(next, persist = true) {
    if (next !== 'en' && next !== 'zh') return language;
    language = next;
    if (persist) { try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage can be blocked */ } }
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
    if (observer) observer.disconnect();
    if (next === 'zh') {
      walk(document.documentElement, translateTextNode, translateAttributes);
      if (observer) observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    } else {
      walk(document.documentElement, restoreTextNode, restoreAttributes);
    }
    updateSwitches();
    for(const button of document.querySelectorAll('[data-label-zh]')){
      button.setAttribute('aria-label',next==='zh'?button.dataset.labelZh:button.dataset.labelEn);
    }
    return language;
  }

  function init() {
    if (started) return language;
    started = true;
    observer = new MutationObserver(onMutations);
    document.addEventListener('click', (event) => {
      const button = event.target.closest && event.target.closest('[data-lang]');
      if (button) setLanguage(button.dataset.lang);
    });
    let saved = 'en';
    try { saved = localStorage.getItem(STORAGE_KEY) || 'en'; } catch { /* ignore */ }
    setLanguage(tutorialMode||tutorialReturn?tutorialLanguage:(saved==='zh'?'zh':'en'), false);
    return language;
  }

  return { init, setLanguage, translate, get language() { return language; } };
})();

//
//
//
//
const touchControls = (() => {
  const REPEAT_MS = 90;     // re-send held keys, like keyboard auto-repeat
  const held = new Map();   // key -> { code, timer }
  let started = false;
  let enabled = false;
  let steerDirection = null;

  const ICON_LEFT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_RIGHT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_EXIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_CAMERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h9A1.5 1.5 0 0 1 15 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 3 16.5zM15 10.5l5.5-3v9l-5.5-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

  function shouldEnable() {
    const forced = new URLSearchParams(window.location.search).get('touch');
    if (forced === '1') return true;
    if (forced === '0') return false;
    const media = window.matchMedia ? (query) => window.matchMedia(query).matches : () => false;
    return media('(pointer: coarse)') || ('ontouchstart' in window && !media('(hover: hover)'));
  }

  function fire(type, key, code, repeat = false) {
    window.dispatchEvent(new KeyboardEvent(type, { key, code, repeat, bubbles: true, cancelable: true }));
  }
  function press(key, code) {
    if (held.has(key)) return;
    fire('keydown', key, code);
    held.set(key, { code, timer: setInterval(() => fire('keydown', key, code, true), REPEAT_MS) });
    if (navigator.vibrate) navigator.vibrate(8);
  }
  function release(key) {
    const entry = held.get(key);
    if (!entry) return;
    clearInterval(entry.timer);
    held.delete(key);
    fire('keyup', key, entry.code);
  }
  function releaseAll() {
    for (const key of [...held.keys()]) release(key);
    setSteer(null);
  }
  function tap(key, code) {
    fire('keydown', key, code);
    fire('keyup', key, code);
    if (navigator.vibrate) navigator.vibrate(8);
  }

  function holdButton(element, key, code) {
    const down = (event) => {
      event.preventDefault();
      element.classList.add('down');
      if (element.setPointerCapture && event.pointerId !== undefined) { try { element.setPointerCapture(event.pointerId); } catch { /* ignore */ } }
      press(key, code);
    };
    const up = () => { element.classList.remove('down'); release(key); };
    element.addEventListener('pointerdown', down);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, up);
  }

  function setSteer(direction, zone) {
    if (direction === steerDirection) return;
    if (steerDirection) release(steerDirection);
    steerDirection = direction;
    if (direction) press(direction, direction === 'a' ? 'KeyA' : 'KeyD');
    const root = zone || document.getElementById('touchSteer');
    if (root) {
      root.querySelector('.tc-left').classList.toggle('down', direction === 'a');
      root.querySelector('.tc-right').classList.toggle('down', direction === 'd');
    }
  }
  function steerZone(zone) {
    const pick = (event) => {
      const box = zone.getBoundingClientRect();
      setSteer(event.clientX < box.left + box.width / 2 ? 'a' : 'd', zone);
    };
    zone.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (zone.setPointerCapture && event.pointerId !== undefined) { try { zone.setPointerCapture(event.pointerId); } catch { /* ignore */ } }
      pick(event);
    });
    zone.addEventListener('pointermove', (event) => { if (steerDirection) pick(event); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(type, () => setSteer(null, zone));
  }

  function build() {
    const controls = document.createElement('div');
    controls.id = 'touchControls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Touch controls');
    controls.innerHTML =
      '<div id="touchSteer" class="tc-steer">' +
        '<div class="tc-btn tc-left" role="button" aria-label="Steer left (A)">' + ICON_LEFT + '</div>' +
        '<div class="tc-btn tc-right" role="button" aria-label="Steer right (D)">' + ICON_RIGHT + '</div>' +
      '</div>' +
      '<div class="tc-pedals">' +
        '<div id="touchBrake" class="tc-pedal tc-brake" role="button" aria-label="Brake (S)"><span>BRAKE</span></div>' +
        '<div id="touchGas" class="tc-pedal tc-gas" role="button" aria-label="Throttle (W)"><span>GAS</span></div>' +
      '</div>' +
      '<div class="tc-rotate">ROTATE YOUR PHONE TO LANDSCAPE</div>';
    document.body.append(controls);

    const exit = document.createElement('button');
    exit.id = 'touchExit';
    exit.type = 'button';
    exit.className = 'tc-exit';
    exit.setAttribute('aria-label', 'Exit / pause (Esc)');
    exit.innerHTML = ICON_EXIT + '<span>EXIT</span>';
    exit.addEventListener('pointerdown', (event) => { event.preventDefault(); });
    exit.addEventListener('click', () => tap('Escape', 'Escape'));
    document.body.append(exit);

    const camera = document.createElement('button');
    camera.id = 'touchCamera';
    camera.type = 'button';
    camera.className = 'tc-camera';
    camera.title = 'Change camera view (V)';
    camera.setAttribute('aria-label', 'Change camera view (V)');
    camera.innerHTML = ICON_CAMERA;
    camera.addEventListener('pointerdown', (event) => { event.preventDefault(); });
    camera.addEventListener('click', () => tap('v', 'KeyV'));
    const settings = document.getElementById('settingsToggle');
    if (settings && settings.parentNode) settings.parentNode.insertBefore(camera, settings); else document.body.append(camera);

    holdButton(controls.querySelector('#touchGas'), 'w', 'KeyW');
    holdButton(controls.querySelector('#touchBrake'), 's', 'KeyS');
    steerZone(controls.querySelector('#touchSteer'));
    for (const element of [controls, exit, camera]) element.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  function init() {
    if (started) return enabled;
    started = true;
    enabled = shouldEnable();
    if (!enabled) return false;
    document.body.classList.add('touch-mode');
    build();
    new MutationObserver(() => { if (!document.body.classList.contains('drive-active')) releaseAll(); })
      .observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    return true;
  }

  return { init, get enabled() { return enabled; } };
})();


function startGame(__embeddedAssets) {
i18n.init();
touchControls.init();
document.getElementById("studioSplash")?.remove();

window.addEventListener('error',function(event){
  if(tutorial){tutorial.fail();console.error(event.error||event.message);return;}
  const panel=document.getElementById('error');
  if(!panel)return;
  panel.style.display='grid';
  const box=panel.querySelector('.errbox');
  if(box){
    box.innerHTML='';
    const heading=document.createElement('h2');heading.textContent='Game script error';
    const paragraph=document.createElement('p');paragraph.textContent=(event.message||'An unexpected JavaScript error occurred.')+' Please take a screenshot of this message.';
    box.append(heading,paragraph);
  }
  console.error(event.error||event.message);
});
(()=>{'use strict';
const canvas=document.getElementById('glcanvas');
if(tutorial){
 canvas.setAttribute('aria-label',tutorialLanguage==='zh'?'银石赛道驾驶画面':'Silverstone driving view');
 canvas.tabIndex=-1;
}
const renderer=createRaceRenderer(canvas,new URLSearchParams(location.search).get('webgl')==='1');
const {gl,webgl2,shader,uintIndices,derivatives,textureLod}=renderer;
const skidSparks=labMode?null:createSkidSparksLayer(canvas);
const replaySparks=labMode?null:createSkidSparksLayer(canvas);
if(!gl && labMode)throw new Error('WebGL 无法启动，请在 Chrome 或 Edge 启用图形加速。');
if(!gl){if(tutorial)tutorial.fail();else document.getElementById('error').style.display='grid';return;}
const sceneTarget=createSceneTarget(renderer);
renderer.scene=sceneTarget;
const L=40,R=27,SW=80,ROAD=12,ARC=Math.PI*R,TOTAL=2*SW+2*ARC,rad=Math.PI/180;

const QUICK_FLYING_LAP = Object.freeze({
 spawnGridPosition: 7,
 spawnSpeedKmh: 100,
 bannerHoldMs: 2000,
 bannerFadeMs: 300,
 skipKey: 'k',
 trafficCount: 6,
 trafficSpeedKmh: 72,
 ovalBaselineMs: 23_100,
 silverstoneMinimumLapDistance: 4700,
 silverstoneFlyingDistanceRatio: .75,
 silverstoneMinimumCells: 20,
 silverstoneCellSize: 100,
 offTrackGraceMs: 800,
 idleRpm: 4500,
 runningRpm: 7000,
 shiftRpm: 12_000,
});
const GP_TEAM_DRIVERS = {
 mclaren:['L. Norris','O. Piastri'], redbull:['M. Verstappen','I. Hadjar'], ferrari:['C. Leclerc','L. Hamilton'],
 mercedes:['G. Russell','K. Antonelli'], astonmartin:['F. Alonso','L. Stroll'], alpine:['P. Gasly','F. Colapinto'],
 williams:['A. Albon','C. Sainz'], haas:['E. Ocon','O. Bearman'], racingbulls:['L. Lawson','A. Lindblad'],
 audi:['N. Hulkenberg','G. Bortoleto'], cadillac:['S. Perez','V. Bottas']
};
const GP_TEAM_TIME_OFFSETS = {
 mclaren:0, redbull:100, ferrari:180, mercedes:150, astonmartin:940, alpine:1580,
 williams:810, haas:1360, racingbulls:1220, audi:2220, cadillac:2860,
};
const GP_DRIVER_TIME_OFFSETS = {VER:-260, HAD:190, BEA:390};
let grandPrixMode = 'practice';
let grandPrix = null;
const gpElement = id => document.getElementById(id);
const gpWrap = (value, length) => ((value % length) + length) % length;

function createGrandPrixRoster(playerTeam) {
 return Object.entries(GP_TEAM_DRIVERS).flatMap(([team, names], index) => names.map((name, seat) => {
  const player = team === playerTeam && seat === 0;
  const slot = index*2+seat;
  const code = 'NOR PIA VER HAD LEC HAM RUS ANT ALO STR GAS COL ALB SAI OCO BEA LAW LIN HUL BOR PER BOT'.split(' ')[slot];
  return { team, player, code, name: player ? 'YOU' : name, slot:index * 2 + seat, active:true, finishAt:null, pace: 1 - ((index * 13 + seat * 5) % 23) * .006 };
 }));
}

function gpOvalPose(progress, lane) {
 let s = gpWrap(progress + SW / 2, TOTAL);
 const radius = R - lane;
 if (s < SW) return {x:-L + s, z:lane, heading:0, curve:false};
 s -= SW;
 if (s < ARC) {
  const a = -Math.PI / 2 + s / R;
  return {x:L + radius * Math.cos(a), z:R + radius * Math.sin(a), heading:a + Math.PI / 2, curve:true};
 }
 s -= ARC;
 if (s < SW) return {x:L - s, z:2 * R - lane, heading:Math.PI, curve:false};
 const a = Math.PI / 2 + (s - SW) / R;
 return {x:-L + radius * Math.cos(a), z:R + radius * Math.sin(a), heading:a + Math.PI / 2, curve:true};
}

function gpGridSlot(index) {
 const lane = index % 2 ? 2 : -2;
 const progress = -3 - index * 3.25;
 return {progress,lane,pose:gpOvalPose(progress,lane)};
}

function gpResetDriver(car, index) {
 const grid = grandPrix.silverstone ? grandPrix.silverstone.grid[index] : gpGridSlot(index);
 const rain = WEATHER[weatherKey].rain || 0;
 const compound = car.player ? tyreCompound[0].toUpperCase() : rain >= .6 ? 'W' : rain ? 'I' : 'MMHSMH'[car.slot%6];
 if (car.basePace!==undefined || grandPrix.silverstone) {
  car.pace = (car.basePace ?? 1.04) * ({S:1.007,H:.994}[compound] ?? 1);
 }
 Object.assign(car, grid, {compound, bestLap:Infinity, splits:[], targetLane:grid.lane, speed:0, spin:0, steer:0, lapStart:null, nextSector:1, offTimingDistance:0, laps:0, finishAt:null, penaltyMs:0, retired:false});
}

function gpRecordSplit(car,now) {
 const log = car.splits;
 if (car.retired || car.finishAt !== null || (log.length && log.at(-1)[0]>=car.progress)) return;
 log.push([car.progress,now]);
 if (log.length>3600) log.splice(0,600);
}

function gpInterval(car,ahead,length,now) {
 if (car.retired) return 'Out';
 if (!ahead) return 'Leader';
 const down = car.finishAt !== null ? ahead.laps-car.laps :
   Math.floor(((ahead.finishAt !== null ? ahead.laps*length : ahead.progress)-car.progress)/length);
 if (down>0) return '+'+down+(down===1?' Lap':' Laps');
 if (car.finishAt !== null && ahead.finishAt !== null)
  return '+'+Math.max(0,(car.finishAt+(car.penaltyMs||0)-ahead.finishAt-(ahead.penaltyMs||0))/1000).toFixed(1);
 if (car.finishAt !== null) return '—';
 const log = ahead.splits;
 let a=0,b=log.length-1;
 if (b<1 || car.progress<log[0][0]) return '—';
 while (b-a>1) {
  const mid=(a+b)>>1;
  if (log[mid][0]<=car.progress) a=mid; else b=mid;
 }
 const [x,t]=log[a], [y,u]=log[b];
 if (x===y) return '—';
 const passed=t+(u-t)*Math.min(1,(car.progress-x)/(y-x));
 return '+'+Math.max(0,(now-passed)/1000).toFixed(1);
}

function gpRaceOrder(drivers) {
 return [...drivers].sort((a,b) => Number(a.retired) - Number(b.retired) || b.laps - a.laps ||
  ((a.finishAt ?? Infinity)+(a.penaltyMs || 0)) - ((b.finishAt ?? Infinity)+(b.penaltyMs || 0)) || b.progress - a.progress || a.tieOrder - b.tieOrder);
}

function gpCheckSector(lap, from, to, length) {
 if(lap.lapStart===null)return;
 while(lap.nextSector<4){
  const checkpoint=lap.nextSector*length/4;
  if(from>=checkpoint||to<checkpoint)break;
  lap.nextSector++;
 }
}

function gpTrackRaceLap(state, car, previous, progress, time) {
 if (car.retired || car.finishAt !== null) return;
 const length = state.silverstone?.length ?? TOTAL;
 const from = gpWrap(previous, length), to = gpWrap(progress, length);
 if (progress <= previous) return;
 if (to > from) {
  gpCheckSector(car,from,to,length);
  return;
 }
 if (from < length * .85 || to > length * .15) return;
 if (car.lapStart !== null && car.nextSector === 4) {
  car.bestLap = Math.min(car.bestLap, time-car.lapStart);
  car.laps++;
  if ((state.winner && time >= state.winner.finishAt) || car.laps >= state.raceLaps) {
   if (!state.winner) state.winner = car;
   car.finishAt = time;
   car.splits.push([Math.round(progress/length)*length,time]);
  }
 }
 car.lapStart = time;
 car.nextSector = 1;
}

const silverstoneCornerGates=[746,899];
function newSilverstoneCheckpoints(){
 // Village and The Loop get explicit gates in addition to the whole-lap spacing.
 return createRouteCheckpoints(circuit,(x,z,heading)=>silverstoneTyreTouchesTrack(x,z,heading,.15),silverstoneCornerGates);
}
function qflResetAttempt(lap, pose) {
 Object.assign(lap,{phase:'OUT_LAP',lapStart:null,nextSector:1,legal:true,previousPose:pose,
  outLapStarted:false,distance:0,cells:new Set(),offTrackMs:0,invalidReason:null});
}

function qflObserveLap(lap, previousProgress, progress, pose, forward, onTrack, frameStart, frameMs) {
 const previousPose = lap.previousPose;
 lap.previousPose = pose;
 lap.offTrackMs = onTrack ? 0 : lap.offTrackMs + frameMs;
 const silverstone = selectedTrack === 'silverstone';
 const dx=pose.x-previousPose.x,dz=pose.z-previousPose.z,move=Math.hypot(dx,dz);
 if (!forward || (!silverstone && progress <= previousProgress)) return;
 let fraction,route;
 if (silverstone) {
  const g=SILVERSTONE_FINISH_GEOMETRY;
  const before=(previousPose.x-g.x)*g.nx+(previousPose.z-g.z)*g.nz;
  const after=(pose.x-g.x)*g.nx+(pose.z-g.z)*g.nz;
  if (lap.outLapStarted && move > 0 && move < 40 &&
      dx*Math.cos(pose.heading)+dz*Math.sin(pose.heading)>move*.5) {
   lap.distance+=move;
   lap.cells.add(Math.floor(pose.x/QUICK_FLYING_LAP.silverstoneCellSize)+','+Math.floor(pose.z/QUICK_FLYING_LAP.silverstoneCellSize));
  }
  if (!(before<0 && after>=0) || after-before<.005) return;
  fraction=-before/(after-before);
  const x=previousPose.x+dx*fraction,z=previousPose.z+dz*fraction;
  if (Math.abs((x-g.x)*g.tx+(z-g.z)*g.tz)>g.halfWidth) return;
  route=grandPrix.checkpoints?.finish();
  if(lap.phase==='FLYING_LAP'&&route?.missed&&lap.invalidReason!=='CUT CORNER')gpReportCornerCut(grandPrix);
 } else {
  const from = gpWrap(previousProgress,TOTAL), to = gpWrap(progress,TOTAL);
  if (to > from && (lap.lapStart !== null || lap.outLapStarted)) {
   const checkpoint = lap.nextSector * TOTAL / 4;
   if ((onTrack || lap.offTrackMs<QUICK_FLYING_LAP.offTrackGraceMs) && lap.nextSector < 4 && from < checkpoint && to >= checkpoint) lap.nextSector++;
  }
  if (previousPose.x >= 0 || pose.x < 0) return;
  fraction = -previousPose.x / dx;
  const zAtLine = previousPose.z + dz*fraction;
  if (Math.abs(zAtLine) > ROAD / 2) return;
 }
 const at = frameStart + fraction * frameMs;
 const complete=silverstone
  ? lap.distance>=(lap.phase==='FLYING_LAP' && lap.referenceDistance
    ? lap.referenceDistance*QUICK_FLYING_LAP.silverstoneFlyingDistanceRatio
    : QUICK_FLYING_LAP.silverstoneMinimumLapDistance) && lap.cells.size>=QUICK_FLYING_LAP.silverstoneMinimumCells
  : lap.nextSector === 4;
 if (lap.phase === 'OUT_LAP') {
  if (!lap.outLapStarted || !complete) {
   Object.assign(lap,{outLapStarted:true,nextSector:1,distance:0,cells:new Set(),legal:true,invalidReason:null});
   return;
  }
  if (silverstone) lap.referenceDistance=lap.distance;
 } else {
  if (lap.legal && complete) {
   const ms = Math.max(1,Math.floor(at - lap.lapStart));
   lap.history.push(ms);
   if (lap.best === null || ms < lap.best) {lap.best = ms;lap.bestAt = at;}
   lap.last = 'valid';
  } else {
   lap.last = 'invalid';
   lap.lastReason = lap.invalidReason || (!complete ? 'INCOMPLETE LAP' : 'OFF TRACK');
  }
 }
 const firstCompletedOutLap=lap.phase==='OUT_LAP';
 Object.assign(lap,{phase:'FLYING_LAP',lapStart:at,nextSector:1,legal:true,distance:0,cells:new Set(),offTrackMs:0,invalidReason:null});
 return firstCompletedOutLap ? 'flying' : 'completed';
}

function gpSetPace(drivers, random = Math.random, silverstone = selectedTrack==='silverstone') {
 const wet = Math.sqrt(WEATHER[weatherKey].grip);
 const session=(random()-.5)*.48;
 const teamForm=Object.fromEntries(Object.keys(GP_TEAM_DRIVERS).map(team=>[team,(random()-.5)*380]));
 for (const car of drivers) {
  if (car.player) continue;
  const tier=GP_TEAM_TIME_OFFSETS[car.team];
  const lapForm=(random()+random()-1)*(tier<200?480:620);
  const missedTime=tier>=800&&random()<.19?180+random()*620:0;
  const offset=tier+teamForm[car.team]+lapForm+missedTime+(GP_DRIVER_TIME_OFFSETS[car.code]??0);
  const baseline=silverstone?83700:QUICK_FLYING_LAP.ovalBaselineMs;
  const displayOffset=offset*(silverstone?1:.57);
  car.qualifyingMs=Math.round((baseline+session*1000+displayOffset)/wet);
  const deficit=Math.max(0,tier+teamForm[car.team]*.65+lapForm*.55)/1000;
  car.racePower=1-deficit*.042;
  car.basePace=(silverstone?1.280:1.055)-deficit*(silverstone?.038:.044);
  car.pace=car.basePace+.012;
 }
}

function gpSetRacePace(field, silverstone, random = Math.random) {
 // Race pace is separate from the grid. Adjacent pace bands build real
 // intervals over the first two laps without reserving a finishing spot.
 const ranked=field.filter(car=>!car.player)
  .map(car=>({car,form:car.qualifyingMs+(random()-.5)*360}))
  .sort((a,b)=>a.form-b.form);
 let deficit=0;
 const reference=silverstone?106:38;
 ranked.forEach(({car},index)=>{
  if(index){
   const roll=random(), variation=random();
   const interval=index<=4 ? .25+variation*2.25
    : roll<.12 ? .15+variation*1.8
    : roll>.87 && index>=11 ? 6+variation*9
    : 3+variation*2+(index>=16?.45:0);
   deficit+=interval*(silverstone?1:.24);
  }
  const ratio=reference/(reference+deficit);
  car.basePace=(silverstone?1.28:1.055)*ratio;
  car.racePower=.83+.17*ratio;
  car.raceTopSpeed=silverstone ? silverstoneGroundSpeed(340)*Math.sqrt(ratio) : undefined;
 });
}

function qflClassify(drivers, lap) {
 const times=drivers.map(car=>({car,best:car.player?lap.best:car.qualifyingMs??null,
  bestAt:car.player?lap.bestAt:Infinity}));
 return times.sort((a,b) => (a.best ?? Infinity) - (b.best ?? Infinity) || a.bestAt - b.bestAt || a.car.slot - b.car.slot)
  .map((row,index) => ({...row,position:index + 1}));
}

function gpCanDrive() {
 return !grandPrix || (grandPrix.phase === 'qualifying' ||
  (grandPrix.phase === 'race' && grandPrix.player.finishAt === null && !grandPrix.player.retired));
}

function gpPrepareSession() {
 clearDriveKeys();
 clearPracticeTiming();
 gpElement('practiceTiming').classList.add('hidden');
 gpElement('grandPrixOverlay').classList.add('hidden');
 gpElement('grandPrixRacePanel').classList.add('hidden');
 gpElement('quickLapPanel').classList.add('hidden');
 gamePaused = false; resumeCountdownActive = false; countdownActive = false; gameStarted = false;
 hidePauseOverlay(); gpElement('startLights').classList.add('hidden');
 grandPrix.elapsed = 0;
 grandPrix.lastHud = -Infinity;
}

function gpPlacePlayer({x,y,z,heading}, speedKmh = 0) {
 resetCar();
 carX = previousRidePX = x; carZ = previousRidePZ = z;
 resetGravelSlide();
 carHeading = travelHeading = heading;
 playerRideY = y ?? rideTargetY(x,z);
 if (selectedTrack === 'spa'||selectedTrack === 'singapore') settleImportedPlayerRide();
 else if (selectedTrack === 'silverstone') updateRoadFeedback(0);
 carSpeed = speedKmh / MAX_DASH_SPEED * MAX_WORLD_SPEED;
 displayGear = speedKmh ? qflEngineAtSpeed(speedKmh).gear : 1;
 gpElement('speed').textContent = String(speedKmh).padStart(3,'0');
 gpElement('gear').textContent = speedKmh ? String(displayGear) : 'N';
}

function qflShowBanner(phase) {
 const banner = gpElement('quickLapBanner');
 const label = phase === 'OUT_LAP' ? 'OUT LAP' : 'FLYING LAP';
 banner.hidden = false;
 banner.textContent = label;
 banner.getAnimations().forEach(animation => animation.cancel());
 banner.animate([{opacity:1},{opacity:0}],{
  delay:QUICK_FLYING_LAP.bannerHoldMs, duration:matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : QUICK_FLYING_LAP.bannerFadeMs, fill:'both',
 });
}

function qflSetControls(visible) {
 gpElement('quickLapPanel').classList.toggle('hidden',!visible);
 gpElement('quickLapSkip').hidden = !visible;
 if (!visible) gpElement('quickLapBanner').hidden = true;
}

function qflResetPlayer() {
 const {player,quickLap} = grandPrix;
 const slot = QUICK_FLYING_LAP.spawnGridPosition - 1;
 const spawn = grandPrix.silverstone ? grandPrix.silverstone.grid[slot] : gpGridSlot(slot);
 Object.assign(player,spawn,{speed:0,lateral:0});
 gpPlacePlayer(spawn.pose,QUICK_FLYING_LAP.spawnSpeedKmh);
 qflResetAttempt(quickLap,spawn.pose);
 grandPrix.notice='';grandPrix.outside=false;
 if(grandPrix.silverstone)grandPrix.checkpoints=newSilverstoneCheckpoints();
 quickLap.audio = null;
 quickLap.justReset = true;
 gameAudioEngine?.reset();
 quickLap.last = null;
 clearDriveKeys();
 chase();
 qflShowBanner(quickLap.phase);
 qflRenderHud();
}

function qflMakeTraffic(drivers) {
 if (selectedTrack==='silverstone') return [];
 const opponents = drivers.filter(car => !car.player);
 const count = Math.min(QUICK_FLYING_LAP.trafficCount,opponents.length);
 return Array.from({length:count},(_,index) => {
  const car = opponents[Math.floor(index * opponents.length / count)];
  const progress = (index + .42) * TOTAL / count, lane = index % 2 ? 4 : -4;
  const speed = QUICK_FLYING_LAP.trafficSpeedKmh / MAX_DASH_SPEED * MAX_WORLD_SPEED * (1 + (index % 3 - 1) * .1);
  return {...car,progress,lane,speed,pose:gpOvalPose(progress,lane),spin:0,steer:0,retired:false};
 });
}

function qflStartSilverstoneTraffic(state) {
 const opponents = state.drivers.filter(car => !car.player);
 const {length, poseAt} = state.silverstone;
 state.field = opponents.map((car,index) => {
  const progress = (index + .5) * length / opponents.length;
  const lane = state.silverstone.line.at(progress);
  const pose = poseAt(progress,lane);
  return {...car, progress, pose, speed:Math.min(silverstoneGroundSpeed(340),pose.speedLimit*car.pace*Math.sqrt(WEATHER[weatherKey].grip)),
    lane, targetLane:lane, finishAt:null, spin:0, steer:0, retired:false};
 });
}

function qflStepTraffic(car,dt) {
 if (selectedTrack==='silverstone') {
  advanceSilverstoneCar(car,grandPrix,dt,WEATHER[weatherKey].grip);
  return;
 } else {
  car.progress += car.speed * dt * (car.pose.curve ? R / (R - car.lane) : 1);
  car.pose = gpOvalPose(car.progress,car.lane);
  car.steer = car.pose.curve ? .10 : 0;
 }
 car.spin = (car.spin + car.speed * dt / .3) % (2 * Math.PI);
}

function gpStartQualifying() {
 const state = grandPrix;
 state.phase = 'qualifying';
 state.quickLap = {history:[],best:null,bestAt:Infinity};
 gpSetPace(state.drivers,labMode?()=>.5:Math.random,!!state.silverstone);
 if (state.silverstone) {
  qflStartSilverstoneTraffic(state);
 } else state.field = qflMakeTraffic(state.drivers);
 gpPrepareSession();
 qflResetPlayer();
 qflSetControls(true);
 gameStarted = true;
}

function gpStartRace() {
 const state = grandPrix;
 state.phase = 'race';
 state.field = state.classified.map(row => row.car);
 state.winner = null;
 state.matchReplay = {samples:[],duration:0};
 state.field.forEach((car,index) => {car.active = true; car.tieOrder = index;});
 gpPrepareSession();
 state.limitsCount=0; state.outside=false; state.notice='';
 if(state.silverstone)state.checkpoints=newSilverstoneCheckpoints();
 state.lastLimitsNotice=-Infinity; state.noticeUntil=0;state.reportedMissed=0;state.lastRouteFinish=-Infinity;
 gpSetRacePace(state.field,!!state.silverstone,labMode?()=>.5:Math.random);
 state.field.forEach(gpResetDriver);
 state.field.forEach(car=>gpRecordSplit(car,0));
 gpBuildTower(state);
 gpPlacePlayer(state.player.pose);
 chase();
 gpElement('grandPrixRacePanel').classList.remove('hidden');
 setLightCount(1);
 gpElement('startLights').classList.remove('hidden');
 lightsStartedAt = performance.now();
 countdownActive = true;
 gpRenderRaceHud();
}

function gpBeginWeekend(team) {
 const drivers = createGrandPrixRoster(team);
 const player = drivers.find(car => car.player);
 if (!player) throw new Error('Choose one of the 11 Grand Prix teams.');
 selectedPlayerTeam = team;
 const raceLaps = Number(gpElement('grandPrixRaceLaps').querySelector('input:checked')?.value ?? 5);
 grandPrix = {drivers, player, silverstone:selectedTrack==='silverstone' ? circuit : null, raceLaps};
 tyreWearEnabled = gpElement('tyreWearEnabled').checked;
 tyreCompound = gpElement('tyreCompound').value;
 practiceConfigured = true;
 gpElement('teamScreen').classList.add('hidden');
 document.querySelector('.sub').textContent = selectedTrack.toUpperCase()+' GRAND PRIX · ' + teamDisplayName(team);
 gpStartQualifying();
}

function gpReturnToMenu() {
 qflSetControls(false);
 gpElement('gpEndActions').hidden=true;
 grandPrix = null;
 grandPrixMode = 'practice';
 gameStarted = false; practiceConfigured = false; countdownActive = false; gamePaused = false; resumeCountdownActive = false;
 clearDriveKeys(); clearPracticeTiming(); hidePauseOverlay(); closeSettings();
 pauseBack.hidden = true;
 for (const id of ['startLights','practiceTiming','grandPrixRacePanel','grandPrixOverlay','teamScreen','trackScreen']) gpElement(id).classList.add('hidden');
 gpElement('modeScreen').classList.remove('hidden');
 fullTrack();
}

function gpExitToTrackSelection() {
 gpReturnToMenu();
 grandPrixMode='weekend';
 gpElement('modeScreen').classList.add('hidden');
 gpElement('grandPrixSessionScreen').classList.remove('hidden');
 qflSetText('gpNotice','');
}

function gpCruise(state,dt) {
 const car=state.player;
 if(car.retired || car.finishAt===null || dt<=0)return;
 const speed=moveToward(carSpeed,16,10*dt);
 const distance=(state.cruiseDistance??car.progress)+speed*dt;
 state.cruiseDistance=distance;
 const lane=state.silverstone?.line.at(distance)??0;
 car.lane=moveToward(car.lane,lane,2*dt);
 const pose=state.silverstone?state.silverstone.poseAt(distance,car.lane):gpOvalPose(distance,car.lane);
 car.pose=pose;
 carX=pose.x;carZ=pose.z;carHeading=travelHeading=pose.heading;
 carSpeed=speed;wheelSpin=(wheelSpin+speed*dt/.3)%(2*Math.PI);
 updateRideHeights(dt);
}

function gpOverlay(title, subtitle, renderRows, action, actionLabel) {
 gameStarted = false;
 clearDriveKeys();
 gpElement('grandPrixRacePanel').classList.add('hidden');
 gpElement('grandPrixOverlayTitle').textContent = title;
 gpElement('grandPrixOverlayStatus').textContent = subtitle;
 renderRows(gpElement('grandPrixOverlayRows'));
 const next = gpElement('grandPrixNext');
 next.textContent = actionLabel;
 next.onclick = action;
 gpElement('grandPrixOverlay').classList.remove('hidden');
 next.focus();
}

function gpRenderRows(container, rows) {
 container.replaceChildren(...rows.map(({car, left, right}) => {
  const row = document.createElement('div');
  row.className = 'lap-history-row';
  for (const text of [left + ' · ' + car.name, teamDisplayName(car.team), right]) {
   const cell = document.createElement('span'); cell.textContent = text; row.append(cell);
  }
  if (car.player) row.classList.add('gp-player');
  return row;
 }));
}

function qflGridLine({car,position,best}) {
 return (position === 1 ? 'POLE' : position) + ' : ' + car.name + ' - ' + (best === null ? 'NO TIME' : formatStopwatch(best));
}

function qflSkip() {
 const state = grandPrix;
 if (state?.phase !== 'qualifying') return;
 state.phase = 'grid';
 state.classified = qflClassify(state.drivers,state.quickLap);
 qflSetControls(false);
 gamePaused = false; resumeCountdownActive = false;
 hidePauseOverlay(); pauseBack.hidden = true; closeSettings(); closeReplay();
 const playerRow = state.classified.find(row => row.car.player);
 gpOverlay('STARTING GRID','YOU START P' + playerRow.position + ' · ' + state.raceLaps + ' LAPS',container => {
  container.replaceChildren(...state.classified.map(row => {
   const line = document.createElement('div');
   line.className = row.car.player ? 'gp-grid-line gp-player' : 'gp-grid-line';
   line.textContent = qflGridLine(row);
   return line;
  }));
  container.scrollTop = 0;
 },gpStartRace,'START RACE →');
}

function gpCompleteRace() {
 grandPrix.phase = 'results';
 gameStarted=false;
 clearDriveKeys();
 if(gpElement('gpEndActions').hidden)raceEndOrbit();
 gpRenderRaceHud();
 gpElement('gpEndActions').hidden=false;

}

function qflRenderHud() {
 const {quickLap:lap,elapsed} = grandPrix;
 const flying = lap.phase === 'FLYING_LAP';
 qflSetText('quickLapPhase',flying ? 'FLYING LAP' : 'OUT LAP');
 qflSetText('quickLapClock',flying ? formatStopwatch(elapsed - lap.lapStart) : 'OUT LAP');
 qflSetText('quickLapBest',!flying ? 'OUT LAP' : lap.best === null ? '—' : formatStopwatch(lap.best));
 qflSetText('quickLapCount',flying ? String(lap.history.length) : 'OUT LAP');
 qflSetText('quickLapRpm',flying ? String(qflEngineAtSpeed(Math.max(0,carSpeed)/MAX_WORLD_SPEED*MAX_DASH_SPEED).rpm) : 'OUT LAP');
 qflSetText('quickLapStatus',!flying ? 'COMPLETE A FULL OUT LAP TO START TIMING'
  : !lap.legal ? 'LAP INVALID · ' + lap.invalidReason
  : lap.last === 'invalid' ? 'LAST LAP INVALID · ' + lap.lastReason
  : lap.last === 'valid' ? 'LAP SAVED · CONTINUE OR SKIP' : '');
}

function qflSetText(id,text) {
 const element=gpElement(id);
 if (element.textContent!==text) element.textContent=text;
}

const gpMarks = {
 mercedes:'<circle cx="12" cy="12" r="10" fill="none" stroke="white" stroke-width="1.4"/><path d="M12 2 14 12 21 17 12 14 3 17 10 12Z"/>',
 ferrari:'<path fill="#ffe332" d="M4 3H20V13Q20 19 12 23Q4 19 4 13Z"/><path fill="#101116" d="M9 6 14 5 13 8 17 13 14 18 14 14 9 12 7 8 11 10 12 7Z"/>',
 mclaren:'<path fill="#ff8714" d="M0 13Q36 -4 16 20Q18 11 0 13"/>',
 redbull:'<circle fill="#ffd348" cx="12" cy="12" r="6"/><path fill="#ff1749" d="M0 16 4 9 8 10 12 14 16 10 20 9 24 16 19 14 16 17 12 15 8 17 5 14Z"/>',
 audi:[5,10,15,20].map(x=>'<circle cx="'+x+'" cy="12" r="4" fill="none" stroke="white"/>').join(''),
 alpine:'<path fill="#38bcec" d="M0 19 21 3 15 17 23 16 11 21 13 16 8 16 11 14 14 14 16 10Z"/>',
 williams:'<path d="M1 5H6V14L11 5H15V14L20 5H24L16 19H11V12L7 19H1Z"/>',
 astonmartin:'<path fill="#8ee0c6" d="M0 8H24L21 12 14 15 12 17 10 15 3 12Z"/><path fill="#124d43" d="M6 9H18V12H6Z"/>',
 haas:'<circle cx="12" cy="12" r="9" stroke="#fa2344" stroke-width="2" fill="none"/><path fill="#fa2344" d="M9 6H12L11 11H14L16 6H19L15 18H12L13 14H10L8 18H5Z"/>',
 cadillac:'<path d="M0 7H24L20 12H16L12 17 8 12H4Z"/><path fill="#333" d="M5 9H19L17 11H7Z"/>',
 racingbulls:'<text x="0" y="17" fill="white" font-size="14" font-weight="900" font-style="italic">RB</text>'
};
function gpBuildTower(state) {
 const board=gpElement('grandPrixRaceStandings');
 gpElement('gpTotal').textContent=state.raceLaps;
 state.rows=state.field.map(() => {
  const row=document.createElement('div');
  row.className='lap-history-row';
  row.innerHTML='<b></b><svg viewBox="0 0 24 24"></svg><strong></strong><span></span><i></i><em></em>';
  return row;
 });
 board.replaceChildren(...state.rows);
}

function gpRenderRaceHud() {
 const state=grandPrix, order=gpRaceOrder(state.field);
 const leader=order[0], fastest=Math.min(...order.map(c=>c.bestLap));
 qflSetText('gpLap',String(Math.min(state.raceLaps,leader.laps+1)));
 qflSetText('grandPrixPlayerStatus',state.player.retired?'OUT':state.player.finishAt!==null?'FINISHED':'');
 gpElement('grandPrixEndRun').hidden=!gameStarted || !gpCanDrive();
 order.forEach((car,i)=>{
  const row=state.rows[i];
  const [pos,logo,code,gap,tyre,flags]=row.children;
  if (row.driver!==car) {
   row.driver=car;
   pos.textContent=i+1;
   logo.innerHTML=gpMarks[car.team];
   code.textContent=car.code;
   row.title=car.name+' · '+teamDisplayName(car.team);
   row.classList.toggle('gp-player',car.player);
  }
  row.classList.toggle('out',car.retired);
  const ahead=order[i-1];
  const interval=gpInterval(car,ahead,state.silverstone?.length??TOTAL,state.elapsed);
  gap.title=ahead && !car.retired ? 'Interval to '+ahead.code : '';
  const display=car.penaltyMs && car.finishAt===null ? interval+' ⁺'+car.penaltyMs/1000+'s' : interval;
  if (gap.textContent!==display) gap.textContent=display;
  if (tyre.textContent!==car.compound) {
   tyre.textContent=car.compound;
   tyre.className=car.compound;
  }
  const best=Number.isFinite(fastest)&&car.bestLap===fastest;
  const done=car.finishAt!==null;
  const status=(best?'fast ':'')+(done?'finished':'');
  if (flags.className!==status) {
   flags.className=status;
   flags.title=[best?'Fastest lap '+formatStopwatch(fastest):'',done?'Finished':''].filter(Boolean).join(' · ');
  }
 });
}

function gpStepOpponent(car, state, dt) {
 if (state.silverstone) return advanceSilverstoneCar(car, state, dt, WEATHER[weatherKey].grip);
 const from = car.progress;
 const aheadCurve = gpOvalPose(from + 12, car.lane).curve;
 const actualCurve = car.pose.curve;
 const wet = Math.sqrt(clamp(WEATHER[weatherKey].grip, .5, 1));
 const cooling = car.finishAt !== null;
 let target = (cooling ? 10 : actualCurve ? 18 : aheadCurve ? 20 : 29) * car.pace * wet;
 const others = state.field.filter(other => other !== car && !other.retired);
 const gap = other => gpWrap(other.progress - from, TOTAL);
 const ahead = others.filter(other => Math.abs(other.lane - car.lane) < 2.1 && gap(other) < 17).sort((a,b) => gap(a) - gap(b))[0];
 if (ahead && ahead.speed < target && Math.abs(car.targetLane - car.lane) < .2) {
  const passLane = [-3.4, 0, 3.4].filter(lane => Math.abs(lane - car.lane) > 2)
   .find(lane => others.every(other => Math.abs(other.lane - lane) > 2.15 || (gap(other) > 13 && gap(other) < TOTAL - 9)));
  if (passLane !== undefined) car.targetLane = passLane;
 }
 if (ahead && Math.abs(car.lane - ahead.lane) < 1.85) target = Math.min(target, Math.max(0, ahead.speed + (gap(ahead) - 6.15) * 1.45));
 car.lane = moveToward(car.lane, car.targetLane, 2.5 * dt);
 car.speed = moveToward(car.speed, target, (target > car.speed ? 5*(car.racePower??1) : 22) * dt);
 car.progress += car.speed * dt * (actualCurve ? R / (R - car.lane) : 1);
 car.pose = gpOvalPose(car.progress, car.lane);
 car.spin = (car.spin + car.speed * dt / .3) % (2 * Math.PI);
 car.steer = actualCurve ? .10 : 0;
 if (car.progress > from) {
  const left = gpWrap(from, TOTAL);
  const fraction = gpWrap(car.progress, TOTAL) < left ? Math.min(1, (TOTAL - left) / (car.progress - from)) : 1;
  return [car, from, car.progress, state.elapsed - dt * 1000 * (1 - fraction), true];
 }
}

function gpOutsideLimits(overlaps, x, z, heading, steer=0) {
 const cos=Math.cos(heading), sin=Math.sin(heading);
 return wheelOffsets.every(([axle,side],i)=>{
  const angle=heading+(i<2?steer:0);
  return !overlaps(x+axle*cos-side*sin,z+axle*sin+side*cos,angle,i<2?.1525:.2025);
 });
}
function gpOvalTyreTouchesTrack(x,z,angle,halfWidth) {
 const cos=Math.cos(angle),sin=Math.sin(angle);
 for(const longitudinal of [-.12,0,.12]) for(const lateral of [-halfWidth,0,halfWidth]){
  const px=x+longitudinal*cos-lateral*sin, pz=z+longitudinal*sin+lateral*cos;
  if(trackDistance(px,pz)<=(Math.abs(px)>38?7.45:ROAD/2))return true;
 }
 return false;
}
function gpTrackLimits(state,outside) {
 if(state.phase==='qualifying' && state.quickLap.phase!=='FLYING_LAP'){
  state.outside=false;
  return;
 }
 if(state.phase==='qualifying' && !state.quickLap.legal){
  state.outside=outside;
  return;
 }
 if(!outside){state.outside=false;return;}
 if(state.outside)return;
 state.outside=true;
 if(state.elapsed-(state.lastLimitsNotice??-Infinity)<2000)return;
 state.lastLimitsNotice=state.elapsed;
 state.limitsCount=(state.limitsCount||0)+1;
 const strike=(state.limitsCount-1)%4;
 if(strike<3)state.notice='TRACK LIMITS – '+['1ST','2ND','3RD'][strike]+' WARNING';
 else if(state.phase==='qualifying'){
  state.quickLap.legal=false;
  state.quickLap.invalidReason='TRACK LIMITS';
  state.notice='TRACK LIMITS – LAP INVALID';
 } else {
  state.player.penaltyMs=(state.player.penaltyMs||0)+5000;
  state.notice='TRACK LIMITS – +5s PENALTY';
 }
 state.noticeUntil=state.elapsed+4500;
}
function gpReportCornerCut(state){
 if(state.phase==='qualifying'){
  state.quickLap.legal=false;
  state.quickLap.invalidReason='CUT CORNER';
  state.notice='CUT CORNER – LAP INVALID';
 }else{
  state.player.penaltyMs+=10000;
  state.notice='CUT CORNER – +10s PENALTY';
 }
 state.noticeUntil=state.elapsed+4500;
}
function gpSilverstonePlayerFinish(state,time){
 if(time-(state.lastRouteFinish??-Infinity)<4000)return;
 state.lastRouteFinish=time;
 const car=state.player,route=state.checkpoints.finish();
 // Skips already reported at the first later gate should not be charged again.
 if(route.missed>(state.reportedMissed??0))gpReportCornerCut(state);
 const completed=route.started&&route.coverage>=.75;
 if(completed){
  if(!route.missed&&car.lapStart!==null)car.bestLap=Math.min(car.bestLap,time-car.lapStart);
  car.laps++;
 }
 // A physical crossing still completes a cut lap with a time penalty.
 // Crossing the line after skipping most of the circuit cannot earn a lap.
 car.progress=car.laps*state.silverstone.length;
 if(route.started&&!completed){
  while(car.splits.length&&car.splits.at(-1)[0]>car.progress)car.splits.pop();
 }
 car.lapStart=time;car.nextSector=1;car.offTimingDistance=0;
 state.reportedMissed=0;
 if(completed&&((state.winner&&time>=state.winner.finishAt)||car.laps>=state.raceLaps)){
  if(!state.winner)state.winner=car;
  car.finishAt=time;
  car.splits.push([car.progress,time]);
 }
}
function gpStep(dt, frameMs) {
 const state = grandPrix;
 if(state?.phase==='results'){
  gpCruise(state,dt);
  return;
 }
 if (!state || !gameStarted || gamePaused || resumeCountdownActive || dt <= 0) return;
 const qualifying = state.phase === 'qualifying';
 const frameStart = state.elapsed;
 state.elapsed += qualifying ? frameMs : dt * 1000;
 const observations = [];
 const player = state.player;
 if (gpCanDrive()) {
  const from = player.progress;
  const silverstone=selectedTrack==='silverstone';
  const previousPose=player.pose;
  const length=state.silverstone?.length ?? TOTAL;
  let delta = 0;
  let finishFraction = null,physicalFinish=null;
  if (!silverstone) {
   delta = gpWrap(ovalLapProgress(carX, carZ) - from + TOTAL / 2, TOTAL) - TOTAL / 2;
  } else {
   const stepDistance=Math.hypot(carX-previousPose.x,carZ-previousPose.z);
   const sample=state.silverstone.project(carX,carZ,from);
   if(sample.distance<=18){
    const change=sample.progress-from;
    const rejoinDistance=player.offTimingDistance??0;
    // A local rejoin may cross a timing checkpoint. Keep the sectors already earned.
    if(Math.abs(change)<=Math.max(8,stepDistance*3+rejoinDistance*2)&&Math.abs(change)<length/4){
     delta=change;
    }else if(rejoinDistance&&sample.distance<=9){
     player.progress=sample.progress;
     player.nextSector=1;
     player.lapStart=null;
    }
    player.offTimingDistance=0;
   }else{
    player.offTimingDistance=(player.offTimingDistance??0)+stepDistance;
    const nearest=state.silverstone.project(carX,carZ);
    if(nearest.distance<=9){
     player.progress=nearest.progress+Math.round((from-nearest.progress)/length)*length;
     player.nextSector=1;
     player.lapStart=null;
     player.offTimingDistance=0;
    }
   }
   physicalFinish=stepDistance<=25?silverstoneFinishFraction(previousPose,{x:carX,z:carZ},true):null;
   finishFraction=physicalFinish;
   const remaining = length - gpWrap(from,length);
   if (finishFraction !== null && carSpeed > 0 && remaining < length*.15) {
    delta = Math.max(delta,remaining+.0001);
   } else {
    finishFraction = null;
    if (delta >= remaining)delta = Math.max(0,remaining-.0001);
   }
  }
  player.frameStartProgress = player.progress;
  player.progress += delta;
  player.speed = Math.max(0, delta / dt);
  player.pose = {x:carX, z:carZ, heading:carHeading};
  if (!silverstone) {
   const centre = gpOvalPose(player.progress, 0);
   player.lane = (carZ - centre.z) * Math.cos(centre.heading) - (carX - centre.x) * Math.sin(centre.heading);
  } else {
   const centre = state.silverstone.poseAt(player.progress);
   const oldLane=player.lane;
   player.frameStartLane=oldLane;
   player.lane = (carZ-centre.z)*Math.cos(centre.heading) - (carX-centre.x)*Math.sin(centre.heading);
   player.lateral=Math.max(-10,Math.min(10,(player.lane-oldLane)/dt));
  }
  const overlaps=silverstone ? silverstoneTyreTouchesTrack : gpOvalTyreTouchesTrack;
  const outside=gpOutsideLimits(overlaps,carX,carZ,carHeading,frontWheelSteer);
  let cut=false;
  if(silverstone&&state.checkpoints&&(!qualifying||state.quickLap.phase==='FLYING_LAP')){
   const missed=state.checkpoints.observe(previousPose,player.pose);
   if(missed){
    cut=true;
    if(!qualifying||state.quickLap.invalidReason!=='CUT CORNER')gpReportCornerCut(state);
    state.reportedMissed=(state.reportedMissed??0)+missed;
   }
  }
  if(!cut)gpTrackLimits(state,outside);
  if (qualifying) {
   if (qflObserveLap(state.quickLap,from,player.progress,player.pose,carSpeed > 0,!outside,frameStart,frameMs) === 'flying') {
    qflShowBanner('FLYING_LAP');
   }
  } else if(silverstone&&state.checkpoints){
   if(physicalFinish!==null&&carSpeed>0){
    observations.push([player,from,player.progress,frameStart+dt*1000*physicalFinish]);
   }
  } else if (player.frameStartProgress===from && carSpeed > 0 && delta > 0) {
   const left = gpWrap(from,length);
   const fraction = finishFraction ?? (gpWrap(player.progress,length)<left ? Math.min(1,(length-left)/delta) : 1);
   observations.push([player,from,player.progress,frameStart+dt*1000*fraction]);
  }
 }
 if (state.silverstone) prepareSilverstoneTraffic(state);
 if (qualifying) {
  for (const car of state.field) qflStepTraffic(car,dt);
  qflRenderHud();
  return;
 }
 for (const car of state.field) {
  if (car.player || car.retired) continue;
  const observation = gpStepOpponent(car, state, dt);
  if (observation) observations.push(observation);
 }
 const wasDriving = gpCanDrive();
 observations.sort((a,b)=>a[3]-b[3]).forEach(observation=>{
  if(observation[0]===player&&state.checkpoints)gpSilverstonePlayerFinish(state,observation[3]);
  else gpTrackRaceLap(state,...observation);
 });
 if (wasDriving && !gpCanDrive()) {
  if(player.finishAt!==null)recordMatchFrame(true);
  clearDriveKeys(); raceEndOrbit(); gpElement('gpEndActions').hidden=false;
 }
 if(player.finishAt!==null)gpCruise(state,dt);
 if (state.field.every(car => car.finishAt !== null || car.retired)) {gpCompleteRace();return;}
 if (state.elapsed - state.lastHud >= 100) {
  state.lastHud = state.elapsed;
  for (const car of state.field) gpRecordSplit(car,state.elapsed);
  gpRenderRaceHud();
 }
}

let labOptions, labLight, singaporeLight, spaLight, spaMirror, previousLight, carShadows, labMirror, drawMirror, blurTrack;
let distantCars = new Map();
const playerReceiver={player:true},ghostReceiver={player:false};
const assist=setupAssists(gpElement('settingsAssistsSlot'));
const preferences=graphicsSettings(gpElement('settingsVideoGraphicsSlot'),sceneTarget.available);
const liveOptions={...preferences,field:true,sun:1};
const roadAt=(x,z)=>venueContactAt(
 ['spa','singapore'].includes(selectedTrack)?selectedTrack:'silverstone','road',x,z
)??trackGroundY(x,z);
function particleGravelHeight(x,z){
 return venueContactAt(selectedTrack,'gravel',x,z,playerRideY)??trackGroundY(x,z);
}
function shadowGroundAt(x,z){
 if(selectedTrack!=='spa'&&selectedTrack!=='silverstone')return roadAt(x,z);
 const road=roadAt(x,z);
 const kerb=venueContactAt(selectedTrack,'kerb',x,z,road);
 const gravel=venueContactAt(selectedTrack,'gravel',x,z,road);
 return Math.max(road,kerb??road,gravel??road);
}
function modelRoadHeight(team,x,z){
 return roadAt(x,z)-carShadows.bottom(team)*raceCarScale(team);
}
function liveRenderField(){
 const field=[];
 if(!grandPrix||grandPrix.player.active){
  playerReceiver.team=selectedPlayerTeam;
  playerReceiver.pose={x:carX,z:carZ,heading:carHeading};
  field.push(playerReceiver);
 }
 if(grandPrix&&(!replayView||replayView.match)){
  for(const car of replayView?.field??grandPrix.field){
   if(car.player||car.retired)continue;
   field.push(car);
  }
 }else if(!grandPrix&&npcGhostActive){
  ghostReceiver.team=selectedNpcTeam;
  ghostReceiver.pose={x:npcX,z:npcZ,heading:npcHeading};
  field.push(ghostReceiver);
 }
 return field;
}
function drawLiveShadows(vp,field){
 carShadows.draw(vp,field,true,sunDirection,WEATHER[weatherKey].cloud,activeCarCameraPosition,liveOptions.shadow&&(selectedTrack!=='spa'||cachedStencilBits>=2),selectedTrack==='singapore',selectedTrack!=='spa');
 gl.useProgram(prog);
}
function gpDrawField(viewProj) {
 if (!grandPrix || (replayView&&!replayView.match)) return;
 activeCarSuspension = null;
 for (const car of replayView?.field??grandPrix.field) {
  if (car.player || car.retired) continue;
  const {x,y,z,heading} = car.pose;
  if (grandPrix.silverstone) {
   const h=y ?? trackGroundY(x,z);
   const w=viewProj[3]*x+viewProj[7]*h+viewProj[11]*z+viewProj[15];
   const sx=viewProj[0]*x+viewProj[4]*h+viewProj[8]*z+viewProj[12];
   if (w < -5 || Math.abs(sx)>w+18) continue;
  }
  const ground=!labMode&&labOptions?.lighting?modelRoadHeight(car.team,x,z):
   selectedTrack==='silverstone'?modelGroundY(car.team,y ?? trackGroundY(x,z)):0;
  const p = carBodyFrame(car.team,x,ground,z,heading,{pitch:0,roll:0},raceCarScale(car.team));
  let asset = car.team === 'mclaren' ? userCarAsset : car.team === 'redbull' ? npcCarAsset :
    car.team === 'ferrari' ? ferrariCarAsset : car.team === 'mercedes' ? mercedesCarAsset : additionalTeamAssets[car.team];
  if(labOptions?.lod){
   if(!visibleImportedBounds(viewProj,[x,ground+.5,z,3.1]))continue;
   const dist=Math.hypot(x-activeCarCameraPosition[0],z-activeCarCameraPosition[2]);
   if(dist>(window.labBroadcast?50:24))asset=distantCars.get(asset) || asset;
  }
  drawSingleCarAt(viewProj,asset,p.x,p.y,p.z,p.heading,car.spin,car.steer,car);
 }
}


const MAX_WORLD_SPEED=23,MAX_DASH_SPEED=340;
const vs=`attribute vec3 aPos; attribute vec3 aColor; uniform mat4 uMvp; uniform mat4 uModel; varying vec3 vColor; varying float vLight; void main(){vec4 world=uModel*vec4(aPos,1.0);gl_Position=uMvp*world;vColor=aColor;vLight=0.91+0.09*clamp((world.x*0.004+world.z*0.003+0.5),0.0,1.0);}`;
const fs=`precision mediump float;
${hdrGLSL}
 varying vec3 vColor; varying float vLight; uniform float uOpacity; void main(){vec3 c=uHDR?decodeSRGB(vColor)*vLight*(uSkyRGB+uSunRGB*uSunDirection.y):vColor*vLight;
 gl_FragColor=vec4(wetRoad(c,1.0),uOpacity);}`;
// Only base colour textures need an sRGB view. Do not convert the other
// images in the GLBs (material data, normals, and unused images).
function baseColorSources(doc){
 const sources=new Set();
 for(const material of doc.materials){
  const info=material.pbrMetallicRoughness?.baseColorTexture;
  if(info)sources.add(doc.textures[info.index].source);
 }
 return sources;
}
function configureCarTexture(bitmap){
 const pot=n=>n>0&&(n&(n-1))===0,mipmap=pot(bitmap.width)&&pot(bitmap.height);
 if(mipmap)gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmap?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,mipmap?gl.REPEAT:gl.CLAMP_TO_EDGE);
}
const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,weatherFragment(fs)));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);
const locPos=gl.getAttribLocation(prog,'aPos'),locCol=gl.getAttribLocation(prog,'aColor'),locMvp=gl.getUniformLocation(prog,'uMvp'),locModel=gl.getUniformLocation(prog,'uModel'),locOpacity=gl.getUniformLocation(prog,'uOpacity');gl.uniform1f(locOpacity,1);

const sunVisibilityGLSL=`
uniform highp vec3 uLightDir;
uniform highp sampler2D uMap;
uniform highp vec2 uMapStep;
uniform bool uSingaporeMap;
float sunVisibility(highp vec3 world){
 highp vec2 uv=(world.xz-world.y*uLightDir.xz/uLightDir.y)/vec2(1280.,1920.)+.5;
 if(uSingaporeMap)uv=(world.xz-vec2(64.,160.)-(world.y-44.)*uLightDir.xz/uLightDir.y)/2048.+.5;
 if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return 1.;
 highp vec2 grid=uv/uMapStep-.5;
 highp vec2 f=fract(grid);
 highp vec2 lo=(floor(grid)+.5)*uMapStep,hi=lo+uMapStep;
 highp vec4 heights=vec4(texture2D(uMap,lo).r,texture2D(uMap,vec2(hi.x,lo.y)).r,
                         texture2D(uMap,vec2(lo.x,hi.y)).r,texture2D(uMap,hi).r);
 heights=uSingaporeMap?heights*102.+32.:heights*51.-12.;
 float bias=uSingaporeMap?.54:.28;
 vec4 blocked=smoothstep(vec4(world.y+bias),vec4(world.y+bias+.34),heights);
 return 1.-mix(mix(blocked.x,blocked.y,f.x),mix(blocked.z,blocked.w,f.x),f.y);
}`;
const lightFunctions=`
${hdrGLSL}
uniform vec3 uLighting;
uniform highp vec3 uLightEye;
uniform float uEvening;
uniform samplerCube uProbe;
uniform samplerCube uNextProbe;
uniform float uProbeMix;
${sunVisibilityGLSL}
float sunlight(highp vec3 world, float cloud){
 return (uLighting.y>.5?sunVisibility(world):1.)*(1.-.82*cloud);
}
vec3 sunColor(){
 return mix(vec3(1.08,1.01,.92),vec3(1.38,.85,.54),uEvening);
}
vec3 reflectedWorld(vec3 ray,float rough,vec2 weather){
 float lod=1.10+rough*4.2;
 #ifdef CAR_LOD
 vec4 local=mix(textureCubeLodEXT(uProbe,ray,lod),textureCubeLodEXT(uNextProbe,ray,lod),clamp(uProbeMix,0.,1.));
 #else
 vec4 local=mix(textureCube(uProbe,ray,lod-.55),textureCube(uNextProbe,ray,lod-.55),clamp(uProbeMix,0.,1.));
 #endif
 if(uHDR){
  float cover=max(local.a,1.-smoothstep(-.23,0.,ray.y));
  return local.rgb*(uSkyRGB+uSunRGB*.21)+(1.-cover)*hdrSky(ray);
 }
 float h=pow(smoothstep(-.025,.65,ray.y),.54);
 vec3 sky=mix(mix(vec3(.78,.86,.94),vec3(1.,.69,.45),uEvening),
              mix(vec3(.085,.35,.67),vec3(.26,.34,.57),uEvening),h);
 float alignment=max(0.,dot(ray,uLightDir));
 vec3 clear=sky*sky*(2.35-.52*h)+sunColor()*(.52*pow(alignment,9.));
 vec3 storm=mix(vec3(.66,.72,.77),vec3(.22,.29,.38),h);
 vec3 openSky=mix(clear,storm*storm*(1.9-.4*weather.y),weather.x);
 vec3 surface=local.rgb*mix(vec3(1.),vec3(1.1,.88,.75),uEvening*(1.-weather.x));
 float cover=max(local.a,1.-smoothstep(-.23,0.,ray.y));
 return surface*surface*mix(.72,1.34,smoothstep(-.18,.15,ray.y))+(1.-cover)*openSky;
}
vec3 air(vec3 rgb,highp vec3 world){
 if(uHDR)return rgb; // The common weather pass handles distance haze once.
 float fog=1.-exp(-length(world-uLightEye)*.00079);
 return mix(rgb,mix(vec3(.68,.78,.90),vec3(.95,.73,.57),uEvening),fog);
}`;
const carVs=`attribute vec3 aCarPos; attribute vec3 aCarNormal; attribute vec2 aCarUV;
attribute vec2 aSky;
uniform vec4 uProjection;
uniform float uCarScale;
uniform vec4 uDriverFit;
uniform mat4 uCarVP; uniform vec3 uCarPosition; uniform float uCarHeading; uniform vec3 uCarCameraPosition; uniform float uCarGloss; uniform vec3 uCarSunDir;
uniform float uWheelGroup; uniform vec3 uWheelCenter; uniform vec3 uWheelAxis; uniform float uWheelSpin; uniform float uFrontWheelSteer; uniform float uIsFront; uniform float uCarUVFlipMode; uniform float uBodyRoll; uniform float uBodyPitch; uniform float uWheelLift;
varying highp vec3 vWorld;
varying vec3 vNormal;
varying highp vec4 vReceiver;
varying vec2 vFinishSide;
varying vec2 vCarUV; varying float vCarLight; varying float vCarSpec;
${partInterface}
void main(){
 ${partVertex}
 vec3 p=aCarPos*vec3(uDriverFit.w,abs(uDriverFit.w),uDriverFit.w)+uDriverFit.xyz;
 vec3 n=aCarNormal*vec3(sign(uDriverFit.w),1.,sign(uDriverFit.w));
 if(uWheelGroup>0.5){
   vec3 c=uWheelCenter; vec3 d=p-c; vec3 nn=n;
   float cs=cos(uWheelSpin), sn=sin(uWheelSpin);
   vec3 axis=uWheelAxis;
   p=c+d*cs+cross(axis,d)*sn+axis*dot(axis,d)*(1.0-cs);
   n=nn*cs+cross(axis,nn)*sn+axis*dot(axis,nn)*(1.0-cs);
   if(uIsFront>0.5){
     d=p-c; nn=n; cs=cos(uFrontWheelSteer); sn=sin(uFrontWheelSteer);
     p.x=c.x+d.x*cs-d.z*sn; p.z=c.z+d.x*sn+d.z*cs;
     n.x=nn.x*cs-nn.z*sn; n.z=nn.x*sn+nn.z*cs;
   }
 }
 float height=p.y+uProjection.w;
 vec2 flatPoint=p.xz*uProjection.z+(height-.5)*uProjection.xy;
 vReceiver=vec4(.5+flatPoint/vec2(8.,6.),height,aSky.x);
 if(uWheelGroup>0.5)p.y+=uWheelLift;
 float cp=cos(uBodyPitch),sp=sin(uBodyPitch),cr=cos(uBodyRoll),sr=sin(uBodyRoll);
 vec3 pp=p,nn=n;
 p.x=cp*pp.x-sp*pp.y;p.y=sp*pp.x+cp*pp.y;
 n.x=cp*nn.x-sp*nn.y;n.y=sp*nn.x+cp*nn.y;
 pp=p;nn=n;
 p.y=cr*pp.y-sr*pp.z;p.z=sr*pp.y+cr*pp.z;
 n.y=cr*nn.y-sr*nn.z;n.z=sr*nn.y+cr*nn.z;
 float ch=cos(uCarHeading), sh=sin(uCarHeading);
 p*=uCarScale;
 vec3 world=vec3(uCarPosition.x+ch*p.x-sh*p.z,uCarPosition.y+p.y,uCarPosition.z+sh*p.x+ch*p.z);
 vec3 wn=normalize(vec3(ch*n.x-sh*n.z,n.y,sh*n.x+ch*n.z));
 vNormal=wn;
 vWorld=world;
 vec3 lightDir=normalize(uCarSunDir);
 // Project sunlight onto the car's transverse axis. Both the axis and
 // local z flip on reversed chassis, so the sunlit side stays consistent.
 float across=dot(lightDir.xz,vec2(-sh,ch));
 vFinishSide=vec2(aSky.y,across*clamp(p.z/.55,-1.,1.));
 float ndl=max(dot(wn,lightDir),0.0);
 vCarLight=0.64+0.36*ndl;
 vec3 viewDir=normalize(uCarCameraPosition-world);
 vec3 halfDir=normalize(lightDir+viewDir);
 vCarSpec=pow(max(dot(wn,halfDir),0.0),30.0)*uCarGloss;
 vec2 uv=aCarUV; if(uCarUVFlipMode>0.5 && uCarUVFlipMode<1.5){uv.y=1.0-uv.y;}else if(uCarUVFlipMode>=1.5 && uCarUVFlipMode<2.5){uv.x=1.0-uv.x;}else if(uCarUVFlipMode>=2.5){uv=vec2(1.0-uv.x,1.0-uv.y);}
 vCarUV=uv; gl_Position=uCarVP*vec4(world,1.0);
}`;
const carFs=`${!webgl2&&derivatives?'#extension GL_OES_standard_derivatives : enable':''}
${!webgl2&&textureLod?'#extension GL_EXT_shader_texture_lod : enable':''}
${textureLod?'#define CAR_LOD':''}
precision highp float;
varying vec2 vCarUV;
varying float vCarLight;
varying float vCarSpec;
varying vec3 vNormal;
varying highp vec4 vReceiver;
varying vec2 vFinishSide;
varying highp vec3 vWorld;
uniform sampler2D uCarTexture;
uniform bool uSprayDepth;
uniform float uCarAlphaMode;
uniform float uCarAlphaCutoff;
uniform vec4 uCarBaseColor;
uniform vec4 uSurface;
uniform vec2 uFinish;
uniform vec3 uCrop;
uniform highp sampler2D uSelfMap;
uniform float uUseAO;
uniform bool uStudio;
uniform vec3 uCarCameraPosition;
${lightFunctions}
${partInterface}
${partFragment}
float carBlock(vec2 pixel,float limit,float soft){
 float h=1.4*dot(texture2D(uSelfMap,(pixel+.5)/vec2(1792.,1152.)).ba,vec2(1.,1./255.));
 return smoothstep(limit,limit+soft,h);
}
float carVisibility(float nl,float cloud){
 vec2 q=vReceiver.xy;
 if(uCrop.z<.5||max(abs(q.x-.5),abs(q.y-.5))>.49)return 1.;
 vec2 grid=(uCrop.xy+uCrop.z*q)*vec2(256.,192.)-.5;
 vec2 p=floor(grid+.5),f=grid-p;
 vec2 a=.5*(.5-f)*(.5-f),b=.75-f*f,c=.5*(.5+f)*(.5+f);
 float texel=.03125/uCrop.z;
 float limit=vReceiver.z+.003+texel*(.23+1.32*(1.-nl));
 float soft=texel*mix(.80,1.5,cloud);
 vec2 x=vec2(1.,0.),y=vec2(0.,1.);
 vec3 weights=vec3(a.x,b.x,c.x);
 vec3 row0=vec3(carBlock(p-x-y,limit,soft),carBlock(p-y,limit,soft),carBlock(p+x-y,limit,soft));
 vec3 row1=vec3(carBlock(p-x,limit,soft),carBlock(p,limit,soft),carBlock(p+x,limit,soft));
 vec3 row2=vec3(carBlock(p-x+y,limit,soft),carBlock(p+y,limit,soft),carBlock(p+x+y,limit,soft));
 return 1.-dot(weights,a.y*row0+b.y*row1+c.y*row2);
}
float fifth(float x){float xx=x*x;return xx*xx*x;}
float highlight(float rough,float nh,float nv,float nl){
 float a=rough*rough,a2=a*a;
 float d=nh*nh*(a2-1.)+1.;
 float v=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
 return a2*.5/max(d*d*v,.000001);
}
void main(){
 // Keep one copy of the fleet textures. Material factors are already linear.
 vec4 texel=texture2D(uCarTexture,vCarUV);
 vec4 t=texel*uCarBaseColor;
 vec3 base=uHDR?decodeSRGB(texel.rgb)*uCarBaseColor.rgb:t.rgb*t.rgb;
 vec4 finish=partFinish(t.rgb);
 if(finish.w>0.)base=mix(base,max(base,vec3(.020,.019,.018)),finish.z*finish.w);
 if(uCarAlphaMode>.5 && uCarAlphaMode<1.5 && t.a<uCarAlphaCutoff)discard;
 // Approximate sky blocked by the centre of the car on the shaded side.
 // Broad tread and wing surfaces can have identical normals on both sides.
 float side=vFinishSide.y;
 float contrast=1.-smoothstep(0.,.42,uWeather.x);
 float farSide=contrast*smoothstep(0.,.70,-side);
 float nearSide=contrast*smoothstep(0.,.70,side);
 vec3 rgb;
 if(uStudio){
  vec3 n=normalize(vNormal),v=normalize(uCarCameraPosition-vWorld);
  if(dot(n,v)<0.)n=-n;
  vec3 key=normalize(vec3(1.,3.,2.)), fill=normalize(vec3(-2.,2.,-1.));
  vec3 rimLight=normalize(vec3(2.,2.,-2.));
  float diffuse=.29+.18*max(n.y,0.)+.42*max(dot(n,key),0.)+.25*max(dot(n,fill),0.)+.13*max(dot(n,rimLight),0.);
  vec3 ray=reflect(-v,n);
  float strip=exp(-pow((ray.z-.44)*6.,2.))*smoothstep(.05,.55,ray.y);
  float rim=pow(1.-max(0.,dot(n,v)),4.);
  float gloss=.12+.42*smoothstep(.08,.65,max(t.r,max(t.g,t.b)));
  float spec=gloss*(.26*strip+.22*pow(max(0.,dot(n,normalize(v+key))),24.))+.055*rim*max(ray.y,0.);
  if(finish.w>0.){
   float lobe=pow(max(0.,dot(n,normalize(v+key))),2./pow(finish.x,4.)-2.);
   spec=mix(spec,finish.y*(.085*strip+.105*lobe+.14*rim*max(ray.y,0.)),finish.w);
  }
  vec3 lit=base*diffuse+spec*vec3(1.,.98,.95);
  rgb=uHDR?lit:sqrt(clamp(lit,0.,1.));
 }else if(uLighting.x>.5){
  vec3 n=normalize(vNormal);
  vec3 view=normalize(uLightEye-vWorld);
  if(dot(n,view)<0.)n=-n;
  float nl=clamp(dot(n,uLightDir),0.,1.);
  float nv=clamp(dot(n,view),.001,1.);
  float trackSun=uLighting.y>.5?sunVisibility(vWorld):1.;
  float selfSun=carVisibility(nl,uWeather.x);
  float visible=clamp(trackSun*selfSun,0.,1.);
  float direct=visible*(1.-.82*uWeather.x);
  float shelter=(1.-trackSun)*(1.-.69*uWeather.x);
  float ao=mix(max(.055,-uSurface.w),1.,pow(mix(1.,clamp(vReceiver.w,0.,1.),uUseAO),1.38));
  float sky=clamp(.5+.5*n.y,0.,1.);
  vec3 ambient=mix(vec3(.077,.073,.081),vec3(.39,.48,.62),sky);
  float clear=(1.-uWeather.x)*uFinish.y;
  ambient*=mix(vec3(1.),vec3(.50,.57,.66),shelter)*ao;
  ambient*=1.-clear*(.29-.13*sky);
  if(uHDR){
   ambient=uSkyRGB*mix(.43,1.,sky)*ao*(1.-.24*shelter);
   float facing=smoothstep(.0,.65,nl)*visible;
   float strength=clamp(uFinish.y/1.6,0.,1.);
   ambient*=1.-strength*(.36*farSide+.18*contrast*(1.-facing));
   direct=visible*(1.+.20*(uFinish.y-1.6)*(1.-uWeather.x))*(1.+strength*(.20*nearSide-.29*farSide));
  }
  float chroma=max(t.r,max(t.g,t.b))-min(t.r,min(t.g,t.b));
  float darkNeutral=(1.-smoothstep(.065,.25,max(t.r,max(t.g,t.b))))*(1.-smoothstep(.01,.08,chroma));
  float mask=clamp(vFinishSide.x,0.,1.);
  float uncoated=max(1.-mask,max(0.,uSurface.w)*darkNeutral);
  float rough=mix(uSurface.x,.63,uncoated);
  float wetPaint=uWeather.y*mask*(1.-uncoated)*(1.-smoothstep(.40,.60,uSurface.x));
  wetPaint*=1.-finish.w;
  rough=max(.21,rough-.07*wetPaint);
  rough=mix(rough,finish.x,finish.w);
  ${derivatives?`// Broaden subpixel GGX peaks where normals vary quickly across a pixel.
  vec3 dx=dFdx(n),dy=dFdy(n);
  rough=min(1.,sqrt(rough*rough+min(.16,.40*(dot(dx,dx)+dot(dy,dy)))));`:''}
  float metal=uSurface.y*(1.-finish.w);
  float level=mix(uSurface.z*mask*(1.-.78*uncoated),finish.y,finish.w);
  vec3 f0=mix(vec3(.04),base,metal);
  vec3 h=normalize(uLightDir+view);
  float nh=clamp(dot(n,h),0.,1.),vh=clamp(dot(view,h),0.,1.);
  vec3 sunF=mix(f0,vec3(1.),fifth(1.-vh));
  vec3 diffuse=base*(1.-metal)*(1.-f0);
  vec3 radiance=uHDR?(ambient+uSunRGB*direct*nl)*diffuse:
    ambient*diffuse+sunColor()*direct*nl*(1.+.32*clear)*diffuse;
  float amount=clamp(uFinish.x,0.,2.);
  if(amount>0.){
   vec3 sunSpec=sunF*highlight(rough,nh,nv,nl)*level;
   if(!uHDR)sunSpec/=1.+max(sunSpec.r,max(sunSpec.g,sunSpec.b))*.94;
   radiance+=(uHDR?uSunRGB:sunColor())*direct*nl*sunSpec*amount;
   if(uLighting.z>.5){
    vec3 env=reflectedWorld(reflect(-view,n),rough,uWeather);
    env=partEnvironment(env,finish);
    float specAO=ao*mix(.10,1.,visible)*mix(.29,1.,smoothstep(-.15,.34,dot(n,uLightDir)));
    // Diffuse sky remains visible in shadow. The solar visibility test
    // already attenuates direct light and must not black out the sky.
    if(uHDR)specAO=ao*mix(.55,1.,sky)*(1.-.35*shelter);
    specAO=mix(specAO,sqrt(specAO),.62*finish.w);
    // Apply after the rubber/CF AO adjustment. Keep a reflection floor
    // even inside the car's own shadow, without adding probe lookups.
    if(uHDR){
     float facing=smoothstep(-.12,.62,dot(n,uLightDir))*visible;
     float shade=(.51*farSide+.24*contrast*(1.-facing))*(1.-.28*finish.z*finish.w);
     specAO*=1.+clamp(uFinish.y/1.6,0.,1.)*(.10*nearSide*facing-shade);
    }
    vec3 envF=mix(f0,max(f0,vec3(1.-rough)),fifth(1.-nv));
    float coat=(1.-smoothstep(.24,.39,rough))*(1.-metal)*level;
    float coatF=coat*(.035+.40*fifth(1.-nv));
    vec3 reflected=env*specAO*(envF*level+coatF*.55)*amount*(1.+.72*wetPaint);
    if(!uHDR)reflected/=1.+1.65*max(reflected.r,max(reflected.g,reflected.b));
    radiance=radiance*(1.-coatF*specAO*min(1.,amount))+reflected;
   }
  }
  if(uHDR)rgb=radiance;
  else {
   float peak=max(radiance.r,max(radiance.g,radiance.b));
   float excess=max(0.,peak-.68);
   radiance*=(peak-excess+excess/(1.+excess/.32))/max(peak,.00001);
   rgb=air(sqrt(max(radiance,vec3(0.))),vWorld);
  }
 }else if(uHDR){
  float nl=clamp((vCarLight-.64)/.36,0.,1.);
  vec3 incident=uSkyRGB*(1.-.42*farSide)+uSunRGB*nl*(1.+.20*nearSide-.29*farSide);
  rgb=base*incident+uSunRGB*(vCarSpec*min(1.,uFinish.x));
  if(finish.w>0.){
   // Tracks without a probe still have the HDR sky and sun.
   vec3 v=normalize(uCarCameraPosition-vWorld),n=normalize(vNormal);
   if(dot(n,v)<0.)n=-n;
   vec3 h=normalize(v+uSunDirection);
   float nv=clamp(dot(n,v),.001,1.),nh=clamp(dot(n,h),0.,1.);
   vec3 ray=reflect(-v,n);
   vec3 spec=uSunRGB*nl*highlight(finish.x,nh,nv,nl)*(.04+.96*fifth(1.-clamp(dot(h,v),0.,1.)));
   if(uPartSky)spec+=(1.-.54*farSide)*partEnvironment(hdrSky(ray),finish)*smoothstep(-.35,.25,ray.y)*(.04+(.96-finish.x)*fifth(1.-nv));
   rgb=mix(rgb,base*incident+spec*finish.y*uFinish.x,finish.w);
  }
 }else rgb=min(t.rgb*vCarLight+vec3(vCarSpec*min(1.,uFinish.x)),vec3(1.));
 gl_FragColor=vec4(rgb,(uSprayDepth && uCarAlphaMode<1.5)?1./(1.+18.*gl_FragCoord.w):t.a);
}`;
const carProg=gl.createProgram();gl.attachShader(carProg,shader(gl.VERTEX_SHADER,carVs));gl.attachShader(carProg,shader(gl.FRAGMENT_SHADER,weatherFragment(carFs)));gl.linkProgram(carProg);if(!gl.getProgramParameter(carProg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(carProg));
const carLoc={pos:gl.getAttribLocation(carProg,'aCarPos'),normal:gl.getAttribLocation(carProg,'aCarNormal'),uv:gl.getAttribLocation(carProg,'aCarUV'),vp:gl.getUniformLocation(carProg,'uCarVP'),position:gl.getUniformLocation(carProg,'uCarPosition'),heading:gl.getUniformLocation(carProg,'uCarHeading'),camera:gl.getUniformLocation(carProg,'uCarCameraPosition'),gloss:gl.getUniformLocation(carProg,'uCarGloss'),sun:gl.getUniformLocation(carProg,'uCarSunDir'),alphaMode:gl.getUniformLocation(carProg,'uCarAlphaMode'),alphaCutoff:gl.getUniformLocation(carProg,'uCarAlphaCutoff'),baseColor:gl.getUniformLocation(carProg,'uCarBaseColor'),group:gl.getUniformLocation(carProg,'uWheelGroup'),center:gl.getUniformLocation(carProg,'uWheelCenter'),axis:gl.getUniformLocation(carProg,'uWheelAxis'),spin:gl.getUniformLocation(carProg,'uWheelSpin'),steer:gl.getUniformLocation(carProg,'uFrontWheelSteer'),front:gl.getUniformLocation(carProg,'uIsFront'),bodyRoll:gl.getUniformLocation(carProg,'uBodyRoll'),bodyPitch:gl.getUniformLocation(carProg,'uBodyPitch'),wheelLift:gl.getUniformLocation(carProg,'uWheelLift'),uvFlipMode:gl.getUniformLocation(carProg,'uCarUVFlipMode'),texture:gl.getUniformLocation(carProg,'uCarTexture')};
const sprayDepth=gl.getUniformLocation(carProg,'uSprayDepth');
const driverFitLoc=gl.getUniformLocation(carProg,'uDriverFit');
const carScaleLoc=gl.getUniformLocation(carProg,'uCarScale');
const studioLoc=gl.getUniformLocation(carProg,'uStudio');
const skyLocCar=gl.getAttribLocation(carProg,'aSky');
gl.useProgram(carProg);
gl.uniform2f(gl.getUniformLocation(carProg,'uFinish'),1,1);
gl.useProgram(prog);
const surfaceLoc=gl.getUniformLocation(carProg,'uSurface');
const partLoc=gl.getUniformLocation(carProg,'uPart');
const partSkyLoc=gl.getUniformLocation(carProg,'uPartSky');
const useAoLoc=gl.getUniformLocation(carProg,'uUseAO');
function bindCarSurface(batch){
 gl.uniform1i(partLoc,sceneTarget.active&&(labMode?labOptions:preferences).tyreCarbon?(batch.part??=carPart(batch)):0);
 if(labOptions?.lighting&&batch.surface){
  gl.uniform4fv(surfaceLoc,batch.surface);
  gl.bindBuffer(gl.ARRAY_BUFFER,batch.ao);
  gl.enableVertexAttribArray(skyLocCar);
  gl.vertexAttribPointer(skyLocCar,2,gl.UNSIGNED_BYTE,true,0,0);
  return;
 }
 gl.disableVertexAttribArray(skyLocCar);
 gl.vertexAttrib2f(skyLocCar,1,1);
}
const cachedStencilBits=gl.getParameter(gl.STENCIL_BITS); // cache expensive WebGL state query instead of every frame

const USER_CAR_GLB_DEFLATE_B64=assets["assets/user_car_glb_deflate_b64.bin"];
const NPC_CAR_GLB_DEFLATE_B64=assets["assets/npc_car_glb_deflate_b64.bin"];
const FERRARI_CAR_GLB_DEFLATE_B64=assets["assets/ferrari_car_glb_deflate_b64.bin"];
const MERCEDES_CAR_GLB_DEFLATE_B64=assets["assets/mercedes_car_glb_deflate_b64.bin"];
const WILLIAMS_CAR_GLB_DEFLATE_B64=assets["assets/williams_car_glb_deflate_b64.bin"];
const ALPINE_CAR_GLB_DEFLATE_B64=assets["assets/alpine_car_glb_deflate_b64.bin"];
const AUDI_CAR_GLB_DEFLATE_B64=assets["assets/audi_car_glb_deflate_b64.bin"];
const HAAS_CAR_GLB_DEFLATE_B64=assets["assets/haas_car_glb_deflate_b64.bin"];
const RACINGBULLS_CAR_GLB_DEFLATE_B64=assets["assets/racingbulls_car_glb_deflate_b64.bin"];
const ASTONMARTIN_CAR_GLB_DEFLATE_B64=assets["assets/astonmartin_car_glb_deflate_b64.bin"];
const CADILLAC_CAR_GLB_DEFLATE_B64=assets["assets/cadillac_car_glb_deflate_b64.bin"];
const ADDITIONAL_TEAM_MODEL_B64={williams:WILLIAMS_CAR_GLB_DEFLATE_B64,alpine:ALPINE_CAR_GLB_DEFLATE_B64,audi:AUDI_CAR_GLB_DEFLATE_B64,haas:HAAS_CAR_GLB_DEFLATE_B64,racingbulls:RACINGBULLS_CAR_GLB_DEFLATE_B64,astonmartin:ASTONMARTIN_CAR_GLB_DEFLATE_B64,cadillac:CADILLAC_CAR_GLB_DEFLATE_B64};

let npcCarAsset=null;
let ferrariCarAsset=null;
let mercedesCarAsset=null;
let userCarAsset=null;
const TRACK_POS_B64=assets["assets/track_pos_b64.bin"];
const TRACK_COL_B64=assets["assets/track_col_b64.bin"];
const positions=decodeFloat32(TRACK_POS_B64), colors=decodeFloat32(TRACK_COL_B64);
function bindMesh(m){gl.bindBuffer(gl.ARRAY_BUFFER,m.pb);gl.enableVertexAttribArray(locPos);gl.vertexAttribPointer(locPos,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,m.cb);gl.enableVertexAttribArray(locCol);gl.vertexAttribPointer(locCol,3,gl.FLOAT,false,0,0)}

const CAR_POS_B64=assets["assets/car_pos_b64.bin"];
const CAR_COL_B64=assets["assets/car_col_b64.bin"];
function decodeFloat32(b64){const raw=atob(b64),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return new Float32Array(bytes.buffer)}
const carPositions=decodeFloat32(CAR_POS_B64),carColors=decodeFloat32(CAR_COL_B64);
function makeMeshBuffers(pos,col){const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,pos,gl.STATIC_DRAW);const cb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,cb);gl.bufferData(gl.ARRAY_BUFFER,col,gl.STATIC_DRAW);return {pb,cb,count:pos.length/3}}
const ovalTrackBuffers=makeMeshBuffers(positions,colors);
const SUN_PRESETS=[
 {label:'MIDDAY',direction:[-0.30,0.92,-0.25]},
 {label:'AFTERNOON',direction:[-0.52,0.72,-0.39]},
 {label:'EVENING',direction:[-0.70,0.35,-0.43]}
];
let sunPresetIndex=1;
let sunDirection=new Float32Array(SUN_PRESETS[sunPresetIndex].direction);
function selectSunPreset(index){
 sunPresetIndex=((index%SUN_PRESETS.length)+SUN_PRESETS.length)%SUN_PRESETS.length;
 const d=SUN_PRESETS[sunPresetIndex].direction,l=Math.hypot(...d);
 sunDirection=new Float32Array([d[0]/l,d[1]/l,d[2]/l]);
 const button=document.getElementById('sunAngleButton');if(button)button.textContent='SUN: '+SUN_PRESETS[sunPresetIndex].label;
}
selectSunPreset(1);
document.getElementById('sunAngleButton').addEventListener('click',()=>selectSunPreset(sunPresetIndex+1));

const WEATHER={sunny:{label:'Sunny',rain:0,cloud:0,grip:1},cloudy:{label:'Cloudy',rain:0,cloud:.42,grip:1},light:{label:'Light Rain',rain:.25,cloud:.58,grip:.82},medium:{label:'Medium Rain',rain:.6,cloud:.82,grip:.64},heavy:{label:'Heavy Rain',rain:1,cloud:1,grip:.46}};
let weatherKey='sunny';
try{if(WEATHER[localStorage.getItem('formulaWeather')])weatherKey=localStorage.getItem('formulaWeather');}catch{}
const weatherPrograms=[];
function setWeather(key){
 if(!WEATHER[key])return;weatherKey=key;
 try{if(!labMode&&!tutorialMode)localStorage.setItem('formulaWeather',key);}catch{}
 document.querySelectorAll('.weather-select').forEach(el=>el.value=key);
 const w=WEATHER[key];
 for(const [program,loc] of weatherPrograms){gl.useProgram(program);gl.uniform2f(loc,w.cloud,w.rain);}
 gl.useProgram(prog);
 document.getElementById('weatherStatus').textContent=w.label.toUpperCase()+' · ROAD GRIP '+Math.round(w.grip*100)+'%';
}
for(const [parent,id] of [[document.querySelector('#teamScreen .session-options'),'practiceWeather'],[document.getElementById('settingsRaceWeatherSlot'),'settingsWeather']]){
 const label=document.createElement('label');label.className='weather-control';label.textContent='Weather ';
 const select=document.createElement('select');select.id=id;select.className='weather-select';
 for(const [key,w] of Object.entries(WEATHER)){const opt=document.createElement('option');opt.value=key;opt.textContent=w.label;select.append(opt);}
 select.onchange=()=>setWeather(select.value);label.append(select);parent.append(label);
}
const weatherStatus=document.createElement('span');weatherStatus.id='weatherStatus';document.getElementById('telemetry').append(weatherStatus);
function registerWeather(program){weatherPrograms.push([program,gl.getUniformLocation(program,'uWeather')]);}
function weatherFragment(source){
 const helpers=`uniform vec2 uWeather;
 vec3 wetRoad(vec3 c,float up){if(uWeather.y<.001)return c;
 if(uHDR){
  float road=smoothstep(.75,.98,up)*(1.-smoothstep(.26,.52,max(c.r,max(c.g,c.b))));
  return mix(c,c*.62+uHorizon*.07,road*uWeather.y);
 }
 float gray=1.0-smoothstep(.04,.15,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)));
 float road=gray*smoothstep(.75,.98,up)*(1.0-smoothstep(.55,.78,max(c.r,max(c.g,c.b))));
 return mix(c,c*.65+vec3(.025,.04,.055),road*uWeather.y);
 }
 `;
 return source.replace('void main()',helpers+`void weatherMain()`).replace(/}\s*$/,`}
 void main(){weatherMain();
 if(uHDR){
  highp float distanceToEye=max(0.,1./gl_FragCoord.w-6.);
  float density=.00036+.00046*uWeather.x+.0028*uWeather.y;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,uHorizon,1.-exp(-distanceToEye*density));
  return;
 }
 if(uWeather.x<.001)return;float r=uWeather.y;
 float fog=(1.0-exp(-max(0.0,1.0/gl_FragCoord.w-25.0)*r*.0025));
 gl_FragColor.rgb=mix(gl_FragColor.rgb*(1.0-uWeather.x*.13-r*.16),vec3(.56,.62,.67),min(.83,fog));}`);
}
let rainClock=0;
let drawRain,sprayPass,labSprayPose,labOffset,wakeWater=0;
function renderWeather(vp,eye,dt){
 const amount=WEATHER[weatherKey].rain;
 if(!amount || cameraMode==='track')return;
 if(replayView)rainClock=replayView.time/1000;
 else if(!gamePaused&&!resumeCountdownActive)rainClock+=dt;
 const stationary=labMode && window.labBroadcast;
 const kmh=Math.abs(carSpeed)/MAX_WORLD_SPEED*MAX_DASH_SPEED;
 const scale=selectedTrack==='shanghai'?SHANGHAI_MOTION_SCALE:
   selectedTrack==='oval'?1:SILVERSTONE_MOTION_SCALE;
 const speed=carSpeed*motionMultiplier(kmh)*scale;
 drawRain??=createRain(gl,shader,sceneTarget);
 drawRain(vp,eye,rainClock,amount,stationary?0:speed,travelHeading,{
   showLens:labMode||gameStarted||!!replayView,
   seekable:labMode||!!replayView,
   airflow:Math.min(1.2,kmh/265),wake:wakeWater
 });
 gl.useProgram(prog);
}

const skyVs=`attribute vec2 aSkyCorner;varying vec2 vSkyUV;void main(){vSkyUV=aSkyCorner*.5+.5;gl_Position=vec4(aSkyCorner,0.9999,1.0);}`;
const skyFs=`precision highp float;
${hdrGLSL}

uniform vec3 uLighting;
uniform highp vec3 uLightDir;varying vec2 vSkyUV;
uniform vec2 uWeather;uniform float uSkyMode;uniform float uSkyAspect;uniform float uSkyTanHalfFov;
uniform vec3 uSkyForward;uniform vec3 uSkyRight;uniform vec3 uSkyUp;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(hash2(i),hash2(i+vec2(1.0,0.0)),f.x),
            mix(hash2(i+vec2(0.0,1.0)),hash2(i+vec2(1.0,1.0)),f.x),f.y);}
void main(){
 vec2 screen=vSkyUV*2.0-1.0;
 vec3 ray=normalize(uSkyForward+uSkyRight*(screen.x*uSkyAspect*uSkyTanHalfFov)+uSkyUp*(screen.y*uSkyTanHalfFov));
 float elevation=max(0.0,ray.y), skyHeight=clamp(elevation*1.22,0.0,1.0);
 float evening=step(1.5,uSkyMode);
 float noon=1.0-step(0.5,uSkyMode);
 vec3 top=mix(vec3(0.28,0.59,0.85),vec3(0.38,0.62,0.84),evening);
 vec3 horizon=mix(vec3(0.80,0.88,0.96),vec3(0.96,0.79,0.69),evening);
 top=mix(top,vec3(0.25,0.57,0.88),noon);
 vec3 col=mix(horizon,top,smoothstep(0.0,1.0,skyHeight));
 vec2 p=ray.xz*(3.6/(0.45+elevation))+vec2(2.3,-1.5);
 float wisps=noise2(p*1.25)+0.45*noise2(p*2.55+7.4)+0.16*noise2(p*5.2);
 float bands=0.5+0.5*sin(p.x*1.8+p.y*3.3+noise2(p*0.7)*1.9);
 if(uHDR){
  float detail=.23*noise2(p*10.)+.14*noise2(p*20.)+.08*noise2(p*40.)+.045*noise2(p*80.);
  float density=wisps+.17*bands+detail-.24;
  float cover=smoothstep(.95-.66*uWeather.x,1.38-.54*uWeather.x,density)*smoothstep(.01,.19,elevation);
  vec3 litCloud=mix(uSkyRGB*1.46+uSunRGB*.75,uSkyRGB*.63+uSunRGB*vec3(.72,.44,.28),evening);
  vec3 overcast=uSkyRGB*max(.20,1.04-density*.65);
  vec3 clouds=mix(litCloud,overcast,uWeather.x);
  gl_FragColor=vec4(mix(hdrSky(ray),clouds,cover*.90),1.);
  return;
 }
 float cloud=smoothstep(0.88-uWeather.x*.48,1.28-uWeather.x*.42,wisps+0.2*bands);
 cloud*=smoothstep(0.30,0.49,elevation)*(1.0-smoothstep(0.985,1.0,elevation));
 col=mix(col,vec3(1.0,0.99,0.97),cloud*(.30+uWeather.x*.65));
 float haze=0.09*(1.0-smoothstep(0.06,0.30,elevation));
 col=mix(col,vec3(0.96,0.97,1.0),haze);
 col=mix(col,mix(vec3(.57,.63,.69),vec3(.25,.31,.38),uWeather.y),uWeather.x*.65+uWeather.y*.25);if(uLighting.x>.5){
  float vertical=smoothstep(-.025,.65,elevation);
  vec3 zenith=mix(vec3(.085,.35,.67),vec3(.26,.34,.57),evening);
  vec3 dusk=mix(vec3(.78,.86,.94),vec3(1.,.69,.45),evening);
  vec3 clear=mix(dusk,zenith,pow(vertical,.54));
  float detail=.23*noise2(p*10.)+.14*noise2(p*20.)+.08*noise2(p*40.)+.045*noise2(p*80.);
  float density=wisps+.17*bands+detail-.24;
  float cover=smoothstep(.99-uWeather.x*.55-uWeather.y*.22,1.42-uWeather.x*.42-uWeather.y*.30,density);
  cover*=smoothstep(.025,.24,elevation);
  clear=mix(clear,mix(vec3(.99,.98,.95),vec3(.91,.67,.54),evening),cover*.66);
  float sun=max(0.,dot(ray,uLightDir));
  clear+=vec3(1.,.83,.55)*(.18*pow(sun,8.)+.42*pow(sun,64.));
  vec3 storm=mix(vec3(.66,.72,.77),vec3(.22,.29,.38),vertical);
  storm=mix(dusk*.88,storm,cover);
  storm+=vec3(.17,.17,.16)*(density-.75);
  col=mix(clear,storm*(1.-uWeather.y*.27),uWeather.x);
 }
 gl_FragColor=vec4(col,1.0);
}`;
const skyProg=gl.createProgram();gl.attachShader(skyProg,shader(gl.VERTEX_SHADER,skyVs));gl.attachShader(skyProg,shader(gl.FRAGMENT_SHADER,skyFs));gl.linkProgram(skyProg);
if(!gl.getProgramParameter(skyProg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(skyProg));
const skyLoc={pos:gl.getAttribLocation(skyProg,'aSkyCorner'),mode:gl.getUniformLocation(skyProg,'uSkyMode'),aspect:gl.getUniformLocation(skyProg,'uSkyAspect'),tanHalfFov:gl.getUniformLocation(skyProg,'uSkyTanHalfFov'),forward:gl.getUniformLocation(skyProg,'uSkyForward'),right:gl.getUniformLocation(skyProg,'uSkyRight'),up:gl.getUniformLocation(skyProg,'uSkyUp')};
const skyBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]),gl.STATIC_DRAW);
function renderAtmosphericSky(cameraEye,cameraTarget,aspect,fovDegrees,cameraUp=[0,1,0]){
 gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.BLEND);gl.disable(gl.STENCIL_TEST);
 const forward=norm(sub(cameraTarget,cameraEye));
 let right=cross(forward,cameraUp);const rLen=Math.hypot(...right);
 right=rLen>1e-5?right.map(v=>v/rLen):[1,0,0];
 const up=norm(cross(right,forward));
 gl.useProgram(skyProg);
 gl.uniform1f(skyLoc.mode,sunPresetIndex);
 gl.uniform1f(skyLoc.aspect,Math.max(0.3,aspect));
 gl.uniform1f(skyLoc.tanHalfFov,Math.tan(fovDegrees*rad*0.5));
 gl.uniform3fv(skyLoc.forward,new Float32Array(forward));
 gl.uniform3fv(skyLoc.right,new Float32Array(right));
 gl.uniform3fv(skyLoc.up,new Float32Array(up));
 gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);gl.enableVertexAttribArray(skyLoc.pos);gl.vertexAttribPointer(skyLoc.pos,2,gl.FLOAT,false,0,0);
 gl.drawArrays(gl.TRIANGLES,0,6);
 gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.useProgram(prog);
}

const skylineVs=`attribute vec3 aSkylinePosition;attribute vec2 aSkylineTexcoord;attribute vec3 aSkylineNormal;
uniform mat4 uSkylineVP;uniform vec3 uSkylineEye;uniform vec3 uSkylineSun;
varying vec2 vFacadeUV;varying float vFacadeLight;varying float vFacadeFog;
void main(){gl_Position=uSkylineVP*vec4(aSkylinePosition,1.0);vFacadeUV=aSkylineTexcoord;
 vec3 n=normalize(aSkylineNormal),l=normalize(uSkylineSun);
 vFacadeLight=0.72+0.27*max(dot(n,l),0.0);
 vFacadeFog=clamp((distance(aSkylinePosition.xz,uSkylineEye.xz)-510.0)/1680.0,0.0,0.64);
}`;
const skylineFs=`precision mediump float;
${hdrGLSL}

varying vec2 vFacadeUV;varying float vFacadeLight;varying float vFacadeFog;
uniform sampler2D uFacadeAtlas;uniform float uSkylineTime;
void main(){vec3 c=texture2D(uFacadeAtlas,vFacadeUV).rgb*vFacadeLight;
 if(uHDR){
  c*=(uSkyRGB+uSunRGB*max(0.,(vFacadeLight-.72)/.27))/vFacadeLight;
  gl_FragColor=vec4(mix(c,uHorizon,vFacadeFog),1.);
  return;
 }
 vec3 fog=mix(vec3(.76,.86,.93),vec3(.95,.78,.68),step(1.5,uSkylineTime));
 gl_FragColor=vec4(mix(c,fog,vFacadeFog),1.0);}`;
const skylineProg=gl.createProgram();gl.attachShader(skylineProg,shader(gl.VERTEX_SHADER,skylineVs));gl.attachShader(skylineProg,shader(gl.FRAGMENT_SHADER,skylineFs));gl.linkProgram(skylineProg);
if(!gl.getProgramParameter(skylineProg,gl.LINK_STATUS))throw new Error('Distant buildings shader: '+gl.getProgramInfoLog(skylineProg));
const skylineLoc={position:gl.getAttribLocation(skylineProg,'aSkylinePosition'),uv:gl.getAttribLocation(skylineProg,'aSkylineTexcoord'),normal:gl.getAttribLocation(skylineProg,'aSkylineNormal'),vp:gl.getUniformLocation(skylineProg,'uSkylineVP'),eye:gl.getUniformLocation(skylineProg,'uSkylineEye'),sun:gl.getUniformLocation(skylineProg,'uSkylineSun'),atlas:gl.getUniformLocation(skylineProg,'uFacadeAtlas'),time:gl.getUniformLocation(skylineProg,'uSkylineTime')};
function makeSkylineFacadeAtlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('2D texture atlas unavailable');
 const facades=['#667884','#87999e','#c1b7a6','#768b9b','#a1a9b2','#867e79','#667d7e','#b6a997','#536b80','#8b9aa8','#c2b6a1','#68737b'];
 let seed=728034;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let idx=0;idx<16;idx++){
  const ox=(idx%4)*256,oy=Math.floor(idx/4)*256;
  ctx.fillStyle=facades[idx%facades.length]||'#777f82';ctx.fillRect(ox,oy,256,256);
  if(idx>=12){ // flat rooftop textures: concrete, skylights, mechanical plant
   ctx.fillStyle=idx%2?'#777e80':'#969b9c';ctx.fillRect(ox+6,oy+6,244,244);
   for(let j=0;j<9;j++){const xx=ox+15+(j%3)*78,yy=oy+15+Math.floor(j/3)*78;
    ctx.fillStyle=j%3===0?'#606b71':'#aeb8b8';ctx.fillRect(xx,yy,49,43);
    ctx.fillStyle='#4a5a66';ctx.fillRect(xx+6,yy+7,37,27);
   }
  }else{
   ctx.fillStyle='rgba(17,29,38,0.22)';ctx.fillRect(ox+8,oy,7,256);ctx.fillRect(ox+239,oy,7,256);
   const cols=idx%3===0?7:(idx%3===1?9:6),rows=idx%4===0?11:(idx%4===1?13:9);
   const wx=232/cols,wy=237/rows;
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
     const x=ox+12+c*wx,y=oy+8+r*wy,ill=rand();
     const glass=ill<.16?'#b6cbd5':ill<.39?'#597181':ill<.74?'#344c5c':'#839dac';
     ctx.fillStyle=glass;ctx.fillRect(Math.round(x+2),Math.round(y+2),Math.max(3,Math.round(wx-5)),Math.max(4,Math.round(wy-5)));
     ctx.fillStyle='rgba(255,255,255,0.13)';ctx.fillRect(Math.round(x+3),Math.round(y+3),Math.max(1,Math.round(wx*.18)),Math.max(2,Math.round(wy*.55)));
     if(rand()<.036){ctx.fillStyle='#e4d8ae';ctx.fillRect(Math.round(x+4),Math.round(y+3),Math.max(2,Math.round(wx-10)),Math.max(3,Math.round(wy-7)));}
   }
   ctx.fillStyle='rgba(35,46,51,0.27)';for(let r=3;r<rows;r+=4)ctx.fillRect(ox+1,oy+8+r*wy,254,3);
   ctx.fillStyle='rgba(233,231,211,0.24)';ctx.fillRect(ox,oy+246,256,7);
  }
 }
 const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
 gl.activeTexture(gl.TEXTURE0);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
 const tex=sceneTarget.uploadAlbedo(canvas,()=>{
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
 });
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);
 return tex;
}
const skylineTexture=makeSkylineFacadeAtlas();
function buildDistantCitySkyline(){
 const p=[],uv=[],nor=[];let seed=1618033;
 const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 function tileBounds(k){let c=k%4,r=Math.floor(k/4),eps=.0025;return [c*.25+eps,1-(r+1)*.25+eps,(c+1)*.25-eps,1-r*.25-eps];}
 function quad(a,b,c,d,normal,tile){const [u0,v0,u1,v1]=tileBounds(tile);const ps=[a,b,c,a,c,d];const tx=[[u0,v0],[u1,v0],[u1,v1],[u0,v0],[u1,v1],[u0,v1]];
  for(let i=0;i<6;i++){p.push(...ps[i]);uv.push(...tx[i]);nor.push(...normal);}}
 function building(x,z,w,depth,height,style){
  const x0=x-w*.5,x1=x+w*.5,z0=z-depth*.5,z1=z+depth*.5;
  const y0=-5.4,y1=y0+height;
  const a=[x0,y0,z0],b=[x1,y0,z0],c=[x1,y1,z0],d=[x0,y1,z0];
  quad(a,b,c,d,[0,0,-1],style); // south facade
  quad([x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1],[0,0,1],style);
  quad([x0,y0,z1],a,d,[x0,y1,z1],[-1,0,0],(style+3)%12);
  quad(b,[x1,y0,z1],[x1,y1,z1],c,[1,0,0],(style+3)%12);
  quad(d,c,[x1,y1,z1],[x0,y1,z1],[0,1,0],12+(style%4));
  if(height>71&&rng()<.36){const ww=Math.min(w*.36,23),dd=Math.min(depth*.40,20),hh=4+rng()*5;
   const xx=x+(rng()-.5)*w*.20,zz=z+(rng()-.5)*depth*.20;
   const xa=xx-ww/2,xb=xx+ww/2,za=zz-dd/2,zb=zz+dd/2,Y=y1+hh;
   quad([xa,y1,za],[xb,y1,za],[xb,Y,za],[xa,Y,za],[0,0,-1],14);
   quad([xb,y1,zb],[xa,y1,zb],[xa,Y,zb],[xb,Y,zb],[0,0,1],14);
   quad([xa,y1,zb],[xa,y1,za],[xa,Y,za],[xa,Y,zb],[-1,0,0],13);
   quad([xb,y1,za],[xb,y1,zb],[xb,Y,zb],[xb,Y,za],[1,0,0],13);
   quad([xa,Y,za],[xb,Y,za],[xb,Y,zb],[xa,Y,zb],[0,1,0],13);
  }
 }
 const edges=[
  {axis:'x',constant:565,from:-830,to:1000},
  {axis:'x',constant:-1285,from:-820,to:1040},
  {axis:'z',constant:-855,from:-1130,to:640},
  {axis:'z',constant:1080,from:-1140,to:700}
 ];
 let buildings=0;
 for(let ei=0;ei<edges.length;ei++){
  const e=edges[ei];let along=e.from+18;
  while(along<e.to-25){
   const w=21+rng()*37, gap=7+rng()*19;
   if(rng()<.07){along+=w+gap+22;continue;}
   let h=19+rng()*40;
   if(rng()<.23)h+=22+rng()*46;
   const d=12+rng()*22,offset=(rng()-.5)*76;
   if(e.axis==='x')building(along+w*.5, e.constant+offset, w,d,h,Math.floor(rng()*12));
   else building(e.constant+offset,along+w*.5,d,w,h,Math.floor(rng()*12));
   buildings++;along+=w+gap;
  }
 }
 const pos=new Float32Array(p),texcoords=new Float32Array(uv),normals=new Float32Array(nor);
 function buffer(data){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);return b;}
 return {pb:buffer(pos),ub:buffer(texcoords),nb:buffer(normals),count:pos.length/3,buildings};
}
const distantSkyline=buildDistantCitySkyline();
function makeDistantOutskirtsGround(){
 const p=[],c=[];let seed=2026;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const steps=24,xmin=-1460,xmax=1460,zmin=-1740,zmax=910,y=-5.65;
 for(let ix=0;ix<steps;ix++)for(let iz=0;iz<steps;iz++){
  const x0=xmin+(xmax-xmin)*ix/steps,x1=xmin+(xmax-xmin)*(ix+1)/steps;
  const z0=zmin+(zmax-zmin)*iz/steps,z1=zmin+(zmax-zmin)*(iz+1)/steps;
  const vv=[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z0],[x1,y,z1],[x0,y,z1]];
  const shade=.84+rand()*.20;const tint=[.17*shade,.26*shade,.19*shade];
  for(const a of vv){p.push(...a);c.push(...tint);}
 }
 return makeMeshBuffers(new Float32Array(p),new Float32Array(c));
}
const distantOutskirtsGround=makeDistantOutskirtsGround();
function renderShanghaiOutskirts(vp,eye){
 if(selectedTrack!=='shanghai')return;
 gl.useProgram(prog);gl.uniformMatrix4fv(locMvp,false,vp);gl.uniformMatrix4fv(locModel,false,IDENTITY);gl.uniform1f(locOpacity,1);
 bindMesh(distantOutskirtsGround);gl.drawArrays(gl.TRIANGLES,0,distantOutskirtsGround.count);
 gl.useProgram(skylineProg);gl.uniformMatrix4fv(skylineLoc.vp,false,vp);
 gl.uniform3f(skylineLoc.eye,eye[0],eye[1],eye[2]);gl.uniform3fv(skylineLoc.sun,sunDirection);
 gl.uniform1f(skylineLoc.time,sunPresetIndex);gl.uniform1i(skylineLoc.atlas,0);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,sceneTarget.albedo(skylineTexture));
 gl.bindBuffer(gl.ARRAY_BUFFER,distantSkyline.pb);gl.enableVertexAttribArray(skylineLoc.position);gl.vertexAttribPointer(skylineLoc.position,3,gl.FLOAT,false,0,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,distantSkyline.ub);gl.enableVertexAttribArray(skylineLoc.uv);gl.vertexAttribPointer(skylineLoc.uv,2,gl.FLOAT,false,0,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,distantSkyline.nb);gl.enableVertexAttribArray(skylineLoc.normal);gl.vertexAttribPointer(skylineLoc.normal,3,gl.FLOAT,false,0,0);
 gl.drawArrays(gl.TRIANGLES,0,distantSkyline.count);
 gl.useProgram(prog);
}

const sunVs=`attribute vec3 aSunPoint;uniform mat4 uSunVP;uniform vec3 uSunPosition;uniform float uSunSize;
void main(){gl_Position=uSunVP*vec4(aSunPoint+uSunPosition,1.0);gl_PointSize=uSunSize;}`;
const sunFs=`precision mediump float;
${hdrGLSL}
uniform float uSunHalo;
void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.0;
float a=uSunHalo>0.5?0.16*pow(max(0.0,1.0-r),2.4):0.93*(1.0-smoothstep(0.72,1.0,r));
vec3 c=uSunHalo>0.5?vec3(1.0,0.92,0.70):vec3(1.0,0.98,0.86);
if(uHDR)c=uSunRGB*(uSunHalo>.5?2.:10.);
gl_FragColor=vec4(c,a);}`;
const sunProg=gl.createProgram();gl.attachShader(sunProg,shader(gl.VERTEX_SHADER,sunVs));gl.attachShader(sunProg,shader(gl.FRAGMENT_SHADER,sunFs));gl.linkProgram(sunProg);if(!gl.getProgramParameter(sunProg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(sunProg));
const sunLoc={point:gl.getAttribLocation(sunProg,'aSunPoint'),vp:gl.getUniformLocation(sunProg,'uSunVP'),pos:gl.getUniformLocation(sunProg,'uSunPosition'),size:gl.getUniformLocation(sunProg,'uSunSize'),halo:gl.getUniformLocation(sunProg,'uSunHalo')};
const sunPointBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,sunPointBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,0]),gl.STATIC_DRAW);
function renderSunDisc(vp,eye,screenHeight){
 if(weatherKey!=='sunny')return;
 const distance=(selectedTrack==='oval'?200:1900);
 gl.useProgram(sunProg);gl.uniformMatrix4fv(sunLoc.vp,false,vp);
 gl.uniform3f(sunLoc.pos,eye[0]+sunDirection[0]*distance,eye[1]+sunDirection[1]*distance,eye[2]+sunDirection[2]*distance);
 gl.bindBuffer(gl.ARRAY_BUFFER,sunPointBuffer);gl.enableVertexAttribArray(sunLoc.point);gl.vertexAttribPointer(sunLoc.point,3,gl.FLOAT,false,0,0);
 gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 const scale=Math.min(1.4,Math.max(.65,screenHeight/850));
 gl.uniform1f(sunLoc.halo,1);gl.uniform1f(sunLoc.size,290*scale);gl.drawArrays(gl.POINTS,0,1);
 gl.uniform1f(sunLoc.halo,0);gl.uniform1f(sunLoc.size,85*scale);gl.drawArrays(gl.POINTS,0,1);
 gl.depthMask(true);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.useProgram(prog);
}

const castVs=`attribute vec3 aCastPos;
uniform mat4 uCastVP;uniform vec3 uCastCarPosition;uniform float uCastHeading;uniform float uCastGroundY;
uniform vec3 uCastSunDirection;uniform mat4 uCastPartMatrix;uniform float uCastScale;
uniform float uCastWheelGroup;uniform vec3 uCastWheelCenter;uniform vec3 uCastWheelAxis;uniform float uCastWheelSpin;uniform float uCastFrontWheelSteer;uniform float uCastIsFront;
void main(){
 vec3 p=(uCastPartMatrix*vec4(aCastPos,1.0)).xyz;
 if(uCastWheelGroup>0.5){
  vec3 c=uCastWheelCenter,d=p-c;float co=cos(uCastWheelSpin),si=sin(uCastWheelSpin);
  vec3 axis=uCastWheelAxis;p=c+d*co+cross(axis,d)*si+axis*dot(axis,d)*(1.0-co);
  if(uCastIsFront>0.5){d=p-c;co=cos(uCastFrontWheelSteer);si=sin(uCastFrontWheelSteer);
   p.x=c.x+d.x*co-d.z*si;p.z=c.z+d.x*si+d.z*co;}
 }
 float ch=cos(uCastHeading),sh=sin(uCastHeading);
 p*=uCastScale;
 vec3 world=vec3(uCastCarPosition.x+ch*p.x-sh*p.z,uCastCarPosition.y+p.y,uCastCarPosition.z+sh*p.x+ch*p.z);
 float fall=max(0.0,world.y-uCastGroundY)/max(0.15,uCastSunDirection.y);
 vec3 hit=vec3(world.x-uCastSunDirection.x*fall,uCastGroundY+0.046,world.z-uCastSunDirection.z*fall);
 gl_Position=uCastVP*vec4(hit,1.0);
}`;
const castFs=`precision mediump float;void main(){gl_FragColor=vec4(0.0,0.0,0.0,1.0);}`;
const castProg=gl.createProgram();gl.attachShader(castProg,shader(gl.VERTEX_SHADER,castVs));gl.attachShader(castProg,shader(gl.FRAGMENT_SHADER,castFs));gl.linkProgram(castProg);if(!gl.getProgramParameter(castProg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(castProg));
const castLoc={pos:gl.getAttribLocation(castProg,'aCastPos'),vp:gl.getUniformLocation(castProg,'uCastVP'),car:gl.getUniformLocation(castProg,'uCastCarPosition'),heading:gl.getUniformLocation(castProg,'uCastHeading'),ground:gl.getUniformLocation(castProg,'uCastGroundY'),sun:gl.getUniformLocation(castProg,'uCastSunDirection'),part:gl.getUniformLocation(castProg,'uCastPartMatrix'),wheel:gl.getUniformLocation(castProg,'uCastWheelGroup'),center:gl.getUniformLocation(castProg,'uCastWheelCenter'),axis:gl.getUniformLocation(castProg,'uCastWheelAxis'),spin:gl.getUniformLocation(castProg,'uCastWheelSpin'),steer:gl.getUniformLocation(castProg,'uCastFrontWheelSteer'),front:gl.getUniformLocation(castProg,'uCastIsFront')};

const darkVs=`attribute vec2 aDarkQuad;void main(){gl_Position=vec4(aDarkQuad,0.0,1.0);}`;
const darkFs=`precision mediump float;
${hdrGLSL}
void main(){gl_FragColor=uHDR?vec4(.002,.003,.005,.64):vec4(0.015,0.018,0.025,0.43);}`;
const darkProg=gl.createProgram();gl.attachShader(darkProg,shader(gl.VERTEX_SHADER,darkVs));gl.attachShader(darkProg,shader(gl.FRAGMENT_SHADER,darkFs));gl.linkProgram(darkProg);if(!gl.getProgramParameter(darkProg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(darkProg));
const darkLoc=gl.getAttribLocation(darkProg,'aDarkQuad');
const darkQuadBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,darkQuadBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]),gl.STATIC_DRAW);
const castScaleLoc=gl.getUniformLocation(castProg,'uCastScale');
function casterMesh(batch){
 if(!batch||!batch.pb)return;
 gl.bindBuffer(gl.ARRAY_BUFFER,batch.pb);gl.enableVertexAttribArray(castLoc.pos);gl.vertexAttribPointer(castLoc.pos,3,gl.FLOAT,false,0,0);
 if(batch.ib){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,batch.ib);gl.drawElements(gl.TRIANGLES,batch.count,gl.UNSIGNED_INT,0);}
 else gl.drawArrays(gl.TRIANGLES,0,batch.count);
}
let shanghaiGroundShadowReceiver=null;
function buildShanghaiGroundShadowReceiver(positions){
 const verts=[];
 for(let i=0;i+8<positions.length;i+=9){
  const ax=positions[i+3]-positions[i],ay=positions[i+4]-positions[i+1],az=positions[i+5]-positions[i+2];
  const bx=positions[i+6]-positions[i],by=positions[i+7]-positions[i+1],bz=positions[i+8]-positions[i+2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
  const length=Math.hypot(nx,ny,nz);
  const maxY=Math.max(positions[i+1],positions[i+4],positions[i+7]);
  if(length<0.015||Math.abs(ny)/length<0.75||maxY>12.0)continue;
  for(let j=0;j<9;j++)verts.push(positions[i+j]);
 }
 if(!verts.length){shanghaiGroundShadowReceiver=null;return;}
 const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
 shanghaiGroundShadowReceiver={pb,count:verts.length/3};
 console.info('Shanghai shadow receiving ground triangles',verts.length/9);
}
let shanghaiBuildingShadowCaster=null;
function buildShanghaiBuildingShadowCaster(positions){
 const elevated=[];let lowerGantries=0,highBuildings=0;
 for(let i=0;i+8<positions.length;i+=9){
  const y0=positions[i+1],y1=positions[i+4],y2=positions[i+7];
  const minY=Math.min(y0,y1,y2),averageY=(y0+y1+y2)/3;
  if(minY<4.5||averageY<7.0)continue;
  const ax=positions[i+3]-positions[i],ay=positions[i+4]-positions[i+1],az=positions[i+5]-positions[i+2];
  const bx=positions[i+6]-positions[i],by=positions[i+7]-positions[i+1],bz=positions[i+8]-positions[i+2];
  const cx=ay*bz-az*by,cy=az*bx-ax*bz,cz=ax*by-ay*bx;
  const area=.5*Math.hypot(cx,cy,cz),horizontalProjectedArea=.5*Math.abs(cy);
  if(!Number.isFinite(area)||area<0.025||area>950||horizontalProjectedArea>850)continue;
  if(Math.max(Math.hypot(ax,ay,az),Math.hypot(bx,by,bz))>135)continue;
  if(averageY<18)lowerGantries++;else highBuildings++;
  for(let k=0;k<9;k++)elevated.push(positions[i+k]);
 }
 if(!elevated.length){shanghaiBuildingShadowCaster=null;return;}
 const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(elevated),gl.STATIC_DRAW);
 shanghaiBuildingShadowCaster={pb,count:elevated.length/3};
 console.info('Shanghai shadow casters, lower gantry/sign surfaces',lowerGantries,'building surfaces',highBuildings);
}

function renderShanghaiBuildingShadow(){
 if(selectedTrack!=='shanghai'||!shanghaiBuildingShadowCaster)return;
 gl.uniform3f(castLoc.car,0,0,0);gl.uniform1f(castLoc.heading,0);
 gl.uniform1f(castLoc.ground,0);gl.uniformMatrix4fv(castLoc.part,false,IDENTITY);
 gl.uniform1f(castLoc.wheel,0);gl.uniform1f(castLoc.spin,0);
 gl.uniform1f(castLoc.steer,0);gl.uniform1f(castLoc.front,0);
 casterMesh(shanghaiBuildingShadowCaster);
}
const SHADOW_WHEEL_CENTERS=[[0,0,0],[1.277133,-.184574,-.637920],[1.277133,-.184345,.640129],[-1.728492,-.198543,-.653947],[-1.729950,-.198543,.654607]];
function renderCasterShadow(team,x,z,heading,spin,steer,rideHeight){
 let asset=null,offset=.5,carHeading=heading;
 if(team==='mclaren'){asset=userCarAsset;offset=.577;}
 else if(team==='redbull'){asset=npcCarAsset;offset=.075;}
 else{asset=team==='ferrari'?ferrariCarAsset:team==='mercedes'?mercedesCarAsset:additionalTeamAssets[team];carHeading+=Math.PI;}
 const gy=(['shanghai','silverstone','spa','singapore'].includes(selectedTrack)&&Number.isFinite(rideHeight))?rideHeight:trackGroundY(x,z);
 const scale=raceCarScale(team);
 gl.uniform1f(castScaleLoc,asset?scale:1);
 gl.uniform3f(castLoc.car,x,gy+offset*scale,z);gl.uniform1f(castLoc.heading,carHeading);gl.uniform1f(castLoc.ground,gy);
 gl.uniformMatrix4fv(castLoc.part,false,IDENTITY);gl.uniform1f(castLoc.wheel,0);gl.uniform1f(castLoc.spin,(team==='redbull'||team==='mclaren')?-spin:spin);gl.uniform1f(castLoc.steer,steer);
 if(asset&&(asset.batch||asset.batches)){
  const grouped=(team==='mclaren'||asset.wheelCenters)&&asset.batches;
  for(const batch of (asset.batches||[asset.batch])){
   if(batch.alphaMode==='BLEND')continue; // transparent glass shouldn't cast a solid wall-like shadow
   const group=grouped?(batch.group||0):0;
   const c=(asset.wheelCenters||SHADOW_WHEEL_CENTERS)[group]||SHADOW_WHEEL_CENTERS[0];
   gl.uniform3fv(castLoc.axis,asset.wheelAxes?.[group]||[0,0,1]);gl.uniform1f(castLoc.wheel,group);gl.uniform3f(castLoc.center,c[0],c[1],c[2]);gl.uniform1f(castLoc.front,group===1||group===2?1:0);
   gl.uniform1f(castLoc.spin,group===5?steeringAngle(steer):((team==='redbull'||team==='mclaren')?-spin:spin));
   casterMesh(batch);
  }
 }else{
  gl.uniform1f(castLoc.wheel,0);gl.uniform1f(castLoc.front,0);
  gl.uniform3f(castLoc.car,x,gy+.077,z);gl.uniform1f(castLoc.heading,heading);
  casterMesh(carBuffers);
  const wheelSet=[{x:-1.337,z:-.96,front:false},{x:-1.337,z:.96,front:false},{x:1.093,z:-.96,front:true},{x:1.093,z:.96,front:true}];
  for(const wheel of wheelSet){
   let part=translationMatrix(wheel.x,.34,wheel.z);
   if(wheel.front)part=multiply(part,carModelMatrix(0,0,0,steer));
   part=multiply(part,rotationZMatrix(spin));
   gl.uniformMatrix4fv(castLoc.part,false,part);
   casterMesh(wheelBuffers);
  }
  gl.uniformMatrix4fv(castLoc.part,false,IDENTITY);
 }
}
function renderRealCarShadows(vp){
 if(cachedStencilBits<2)return;
 // must NOT be depth-tested against the varying track height (source of old flicker/gaps).
 gl.enable(gl.STENCIL_TEST);
 gl.stencilFunc(gl.EQUAL,3,1); // compare only the scene-receiver bit
 gl.stencilMask(2);           // write only shadow-coverage bit
 gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE); // reference 3 preserves both bits
 gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
 gl.colorMask(false,false,false,false);gl.disable(gl.BLEND);
 gl.useProgram(castProg);gl.uniformMatrix4fv(castLoc.vp,false,vp);gl.uniform3fv(castLoc.sun,sunDirection);
 gl.uniform1f(castScaleLoc,1);renderShanghaiBuildingShadow();
 if(npcGhostActive)renderCasterShadow(selectedNpcTeam,npcX,npcZ,npcHeading,npcWheelSpin,npcFrontWheelSteer,modelGroundY(selectedNpcTeam,npcRideY));
 if (!grandPrix || grandPrix.player.active) renderCasterShadow(selectedPlayerTeam,carX,carZ,carHeading,wheelSpin,frontWheelSteer,modelGroundY(selectedPlayerTeam,playerRideY));
 gl.colorMask(true,true,true,false);gl.stencilMask(0);
 gl.stencilFunc(gl.EQUAL,3,3);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
 gl.useProgram(darkProg);gl.bindBuffer(gl.ARRAY_BUFFER,darkQuadBuffer);
 gl.enableVertexAttribArray(darkLoc);gl.vertexAttribPointer(darkLoc,2,gl.FLOAT,false,0,0);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 gl.drawArrays(gl.TRIANGLES,0,6);
 gl.disable(gl.BLEND);gl.colorMask(true,true,true,false);
 gl.stencilMask(255);gl.disable(gl.STENCIL_TEST);
 gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 gl.useProgram(prog);
}

const SHANGHAI_TRACK_DEFLATE_B64=assets["assets/shanghai_track_deflate_b64.bin"];
const SHANGHAI_ROUTE_B64=assets["assets/shanghai_route_b64.bin"];
const SHANGHAI_ROUTE=labMode||tutorialMode?new Float32Array():decodeFloat32(SHANGHAI_ROUTE_B64); // x,z,height,heading,absolute curvature
const SHANGHAI_ORIGINAL_KERB_B64="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAkACkAMAA5AEMATwBbAGcAcwB+AIgAkACXAJ4AowCpAK4AtAC6AMAAxQDLANAA1ADYANsA3gDgAOEA4gDjAOMA4wDjAOIA4ADdANkA0wDLAMIAtwCrAJ4AkQCEAHkAbgBlAF0AVgBRAEwAAAAAAAAAAAAAAABjAF8AXABZAFYAVABSAFEAUABPAE8AUABRAFLSU89Vy1fIWcNbv125X7RhrWKlZJwAkgCHAHsAbwBjAFgATgBGAD8AOgA3ADQAMQAvAC0AKwApACcAJQAkACIAIgAiACIAIgAiAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAyADQANQA3ADgAOQA7ADsAPAA9AD0APQA9AD0APQA9ADwAPAA7ADsAOwA6ADsAOwA7ADwAPQA+AD8AQABBAEMARABFAEcASABJAEoATABNAE4AUABRAFIAVABWAFkAXABgAGQAaQBtAHAAcwB1AHcAeAB5AHkAegB6AHsAewB8AHwAfQB9AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAI8AjwCPAI8AkACQAJEAkgCSAJQAlQCXAJkAnACfAKMApwCrALAAtQC6AMAAxQDKNs811DXYNNwz4DLjMeYw5zDnL+cuAC4ALQAtAC0ALgAvADAAMgA0ADYAOQA9AEAARABIAEwAUABVAFkAXgBiAGcAawBwAHUAeQB+AIMAiACMAJEAlQCZAJwAoACjAKUAqACqAKsArQCuAK8AsACxALIAsgCzALMAAAAAAABAAD8APwA+AD0APAA8ADsAOgA5ADkAOQA5ADoAPAA+AEIARwBNAFMAWgBhAGgAbwB1AHsAfwCEAIcyijEALwAtACwAKwApACgAJwAmACUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGMAYwBjAGMAYwBkAGQAZQBlAGYAZgBmAGcAZwBoAGgAaABoAGgAaABoAGgAaABoAGgAZwBnAGcAZgBmAGYAZQBlAGUAZABkAGQAZABjAGMAYwBjAGQAZABkAGUAZgBmAGcAaABqAGsAbL1uvHC7crpzuXW3eLZ6tHyyfrCArYKrhKiFpYeiiJ6JmouWi5KMjo2JjYQAfwB5AHQAbgBoAGMAXgBZAFQAUABMAEkARgBEAEIAQQA/AD8APgA+AD4APgA+AD8APwBAAEAAQQBBAEEAQgBCAEIAQwBDAEMAQwBEAEQARQBGAEcASABKAEwATwBRAFUAWABcAGAAZQBpAG8AdAB6AH8AhYWLhJGDl4GcgKJ+p3yserB3tXS5cb5twmnHZctgz1vTVtdR20veRuFB5D3nOOc15zHnLecq5yfnJAAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACMAJQAnACkAKwAuADAAMwA2ADkAPAA/AEEARABGAEgASgBMAE0ATwBQAFEAUQBSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAxQDCAL8AugC2ALAAqgCjAJwAlACNAIUAfQB2AG8AaABiAFwAWABUAFEAUABPAFAAUgBUAFgAXABhAGcAbGJxYHdffF2AW4RZAFcAVQBSAFAATQBLAEkARwBEAEIAQQA/AD0APAA7ADoAOgA5ADkAOQA5ADkAOQA5ADgAOAA4ADgANwA3ADYANQA1ADQANAAzADMAMwAzADMAMwAzADIAMgAyADIAMgAyADEAMQAwADAALwAvAC0ALAArACkAKAAmACUAIwAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAyADEAMQAwAC8ALwAuAC0ALAAsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACwALAAsACwALAAsACwALAAsACwALAAsACwALQAtAC0ALQAsACwALAAsACsAKwArACsAKwArACsAKwArACsAKwArACsAKwArACsAKwArACsAKwAsACwALAAsACwALQAtAC0ALgAuAC4ALwAvAC8AMAAwADAAMAAwAC8ALwAvAC8ALgAuAC4ALQAtAC0ALAAsACwALAArACsAKwArACsAKwArACwALAAsAC0ALQAtAC4ALgAvAC8AMAAwADEAMQAyADIAMwAzADQANQA2ADcAOQA6ADwAPgBAAEIARQBHAEoATABPAFEAUwBWAFgAWQBbAFwAXgBfAF8AYABhAGEAAAAAAAAAAAAARgBFAEQAQgBBAD8APQA7ADkANgA0ADIALwAtACwAKwArACsALAAuADEANAA3ADsAPwBDAEcASwBPAFIAVQBYAFoAXABeAF91AHQAcgBwAG4AbABqAGcAZABhAF0AWQBVAFEATQBIAEUAQQA+ADsAOQA3ADUANAAzADIAMgAxADEAMQAxADAAMAAwADAAMAAwADAAMAAwADEAMQAyADIAMwA0ADUANgA3ADkAOwA9AD8AQQBDAEYASABLAE4AUABTAFUAVwBaAFsAXQBfAGAAYQBinGOYZJQAkACMAIgAgwB/AHoAdQBwAGsAZQBfAFkAUwBNAEYAQAA6ADUALwArACcAJAAiACIAIgAiACIAIgAiACQAJwArAC8AMwA4AD0AQgBIAE4AVABaAGAAZQBqAG8AcwB3AHoAfQB/AIEAgwCEAIUAAAAAAAAAAAAAAABKAEcAQwBAAD0AOgA4ADYANAAzADIAMgAzADQANgA4ADsAPgBAAEIARQBHAEgASgBMAE0ATwBQAFEAUwBUAFYAWQBbAF8AZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKwApACgAJgAlACUAJAAjACMAIwAjACMAIwAkACUAJgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAASgBLAE0ATgBPAFAAUABRAFEAUgBSAFIAUgBSAFIAUQBRAFAAUABPAE4ATQBNAEwATABLAEsASwBKAEoASQBJAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+AIAAgwCFAIgAiwCOAJIAlgCaAJ8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAuADAAMQAzADUANwA5ADwAPgBAAEIARABGAEcASQBKAEsASwBMAEwATABLAEoASQBHAEUAQgBAAD4APAA7ADoAOQA5ADgAOAA4ADgAOAA5ADkAOgA8AD0APwBBAEMARQBHAEoATQBQAFMAVgBZAFwAXgBhAGMAZABmAGgAaQBrAG0AbgBwAHIAdAB2AHgAeQB7AHwAfQB/AIAAgQCCAIQAhQCGAIcAiACJAIoAigCLAIsAiwCLAIoAigCJAIkAiACHAIYAhQCEAIIAgQB/AH0AewB5AHcAdQBzAHIAcQBxAHEAcgB0AHYAeAB7AH0AfwCCAIMAhQCGAIcAiACJAIkAigCKAIoAigCKAIkAiQCIAIcAhgAAAAAAAAAAAAAAAAAAAAAAAAAAAHoAeQB5AHkAeAB4AHgAeAB4AHkAeQB6AHoAewB8AH0AfgB/AH8AfwB/AH8AfwB+AH0AfAB7AHkAdgB0AHEAbgBrAGcAZABhAF8AXABZAFcAVABSAE8ATQBKAEcARQBCAEAAPQA6ADcANAAxAC4AKwApACcAJgAlACQAIwAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACIAIgAiACMAJAAlACYAJwApACoAKwAsAC4ALwAwADEAMQAyADMANAA1ADYANgA3ADcANwA3ADcANwA3ADcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAI8AlACZAJwAoACjAKYAqQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABNAE4ATwBQAFEAUgBTAFQAVQBWAFcAWABZAFoAWwBcAFwAXQBdAF0AXgBeAF4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAdwB2AHYAdgB2AHYAdQB1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlACTAJMAkgCRAJAAjwCOAI0AjACKAIgAhgCEAIIAgAB+AHwAegB4AHYAcwBxAG0AagBmAGIAXgBaAFcAVABRAE8ATQBLAEkARwBGAEQAQwBCAEEAQABAAD8APwA/AEAAQABAAEEAQQBCAEIAQwBDAEQARABFAEUARQBFAEUARgBGAEYARgBGAEYARwBHAEcASABIAEkASgBKAEsASwBMAEwATABMAEwATABLAEsASgBKAEkASABHAEcARgBFAEUARABDAEIAQgBBAEAAQAA/AD4APQA8ADwAOwA6ADkAOAA2ADUANAAzADIAMQAwADAALwAuAC4ALgAtAC0ALgAuAC4ALwAvADAAMQAxADIAMgAzADMAMwAzADQANAA0ADQAMwAzADMAMwAyADIAMQAxADAAMAAvAC8ALwAvAC8AMAAxADEAMwA0ADUANwA4ADoAOwA8AD4APwBAAEIAQwBEAEUAAIUAhACDAIIAgQCAAH4AfQB7AHgAdgBzAHAAbQBqAGcAZABhAF4AXABaAFkAWQBZAFoAXQBgAGQAaABtAHIAeAB9AIMAiACNAJIAlwCbAJ8AolqlWqhaqlqsWa5ZAFkAWABXAFUAUQBNAEcAQAA4ADEAKgAlACIAIgAiACIAIgAiACIAIgAiACIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJMAkQCPAI0AigCHAIMAfwB6AHUAcABrAGYAYQBdAFoAVwBVAFMAUgBQAE8ATgBOAE0ATQBNAE4ATwBQAFEAVABWAFkAXABgAGQAaABsAHAAdAB4AHwAgQCFAIkAjgCSAJYAmgCeAKEApACnAKkAqwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAvwC9ALoAtwCzALAArQCqAKcApACiAJ8AnQCbAJkAlwCVAJQAkgCQAI4AjQCLAIoAiACHAIUAhACCAIEAfwB+AHwAewB5AHgAdgB1AHMAcgBwAG8AbQBsAGoAaABmAGQAYgBgAF4AXQBbAFkAVwBWAFUAUwBSAFEATwBOAE0ATABLAEoASQBIAEcARgBFAEQAQwBCAEEAQABAAD8APgA+AD0APAA8ADsAOgA6ADkAOAA4ADcANgA2ADUANQA0ADQANAA0ADQANAA0ADQANAA0ADQANQA1ADYANwA4ADkAOgA7AD0APgA/AEEAQgBDAEQARQBHAEgASQBJAEoASwBMAE0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAcwByAHEAcABvAG0AawBpAGcAZABhAF4AWgBWAFMATwBLAEcAQwBAADwAOQA2ADMAMQAuACwAKgAoACYAJQAjACIAIgAiACIAIgAiACIAIgAiACMAJAAlACYAJwAoACoAKwAsAC0ALwAwADEAMgAyADPWNNA0yTXDNb0AtwCyAK4AqQClAKEAngCaAJYAkQCNAIkAhAB/AHoAdQBwAGsAZgBhAF0AWABVAFEATgBLAEkARwBFAEQAQwBDAEMAQwBDAEQARQBGAEgASgBMAE4AUQBUAFcAWgBeAGIAZgBqAG4AcgB2AHsAfwCDAIgAjACPAJMAl3Wacp1wn26ia6RopmanY6lgql6rW6xYrVUAUgBPAEwASABFAEEAPQA5ADYAMgAvACwAKgAoACYAJQAkACQAJAAlACYAKAAqACwALwAyADUAOAA8AD8AQwBGAEoATQBQAFQAVgBZAFwAXgBfAGEAYgBjAGQAZABkAGQAZABkAGMAYgBhAGAAXwBeAFwAWwBaAFkAVwBWAFUAVABTAFMAUgBRAFEAUQBQAFAAUABQAE8ATwBPlACRAI8AiwCIAIUAgQB+AHoAdgByAG4AagBlAGEAXABYAFMATwBLAEcAQwBAAD0AOwA5ADcANgA2ADUANQA2ADYANwA5ADoAPAA+AEAAQQBDAEUARwBIAEoASwBMAE0ATgBOAE8AUABQAFAAUABRAFEAUQBRAFEAUQBSAFIAUwBTAFQAVQBWAFcAWABaAFsAXABdAF4AYABhAGIAZABlAGcAaABqAGsAbABtAG4AbwBvAHAAcABxAHEAcgBzAHQAdQB2AHcAdwB4AHgAdwB2AHUAdAByAHEAbwBuAGwAawBqAGkAaABnAGYAZQBkAGQAYwBjAGIAYgBhAGEAYQBgAGAAYABgAGAAYQBiAGMAZABmAGgAaQBrAGwAbQBuAG4AbgBuAG4AbgBuAG4AbgBtAG0AbQBsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFcAVgBUAFMAUgBQAE8ATQBMAEoASQBHAEYARQBEAEIAQQBBAEAAPwA/AD4APgA9AD0APAA8ADwAPQA+AD8AQABDAEUASABKAE0ATwBRAFMAVQBWAFgAWQBaAFwAXQBfAGAAYgBjAGQAZQBmAGcAaABpAGoAawBsAG0AbwBwAHIAdAB2AHgAegB7AH0AfwCAAIIAhACGAIgAigCNAI8AkgCVAJgAmwCeAKEApACnAKoArACvALIAtAC2ALkAuwC9AL8AwQDDAMUAxwDIAMoAzADNAM4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADYANgA2ADYANQA1ADUANAA0ADMAMgAxADAALwAtACwAKgApACgAJwAmACYAJQAlACUAJAAkACQAIwAjACIAIgAiACIAIgAiACIAIgAiACIAIgAjACMAJAAlACUAJgAmACcAKAAoACkAKQAqACsAKwArACsALAAsACwALAArACsAKwArACwALAAsAC0ALgAvADEANAA4ADwAQABEAEcASQBLAEwATABMAEwATABLAEoASgBJAEgASABHAEYARgBFAEUARABEAEQAQwBDAEMAQwBCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
const SHANGHAI_KERB_BYTES=(()=>{const b=atob(SHANGHAI_ORIGINAL_KERB_B64),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;})();
const SHANGHAI_ROUTE_STRIDE=5;
const SHANGHAI_SAMPLE_COUNT=SHANGHAI_ROUTE.length/SHANGHAI_ROUTE_STRIDE;
const SHANGHAI_LOOP_LENGTH=5411.110360;
const SHANGHAI_PATH_STEP=1.000020395;
const SHANGHAI_MOTION_SCALE=2.45;
const SHANGHAI_BRAKE_DISTANCE_SCALE=2.45;
const SHANGHAI_CORNER_RADIUS=62.0;
const SHANGHAI_COLLIDER_CELL=6.0;
let shanghaiWallGrid=null,shanghaiColliderCount=0;
let solidWallImpactTimer=0;
const SHANGHAI_PLAYER_GRID_S=2.639;
const SHANGHAI_PLAYER_GRID_LANE=-2.533;
const SHANGHAI_NPC_GRID_S=SHANGHAI_LOOP_LENGTH-6.489;
const SHANGHAI_NPC_LANE_OFFSET=1.599;
const SHANGHAI_GRID_ORIGIN=Object.freeze({x:0,y:0,z:0});

const SILVERSTONE_SOURCE_GLB_B64=assets["assets/silverstone_source_glb_b64.bin"];
let silverstoneTrackBuffers=null;
const SILVERSTONE_SAMPLE_COUNT = circuit.center.length;
const SILVERSTONE_LOOP_LENGTH = circuit.length;
const SILVERSTONE_PATH_STEP = circuit.step;
const SILVERSTONE_MOTION_SCALE=2.45; // scale displayed speed to the authored track's metre-like dimensions
const SILVERSTONE_BRAKE_DISTANCE_SCALE=2.45;
const SILVERSTONE_CORNER_RADIUS=360;

const SILVERSTONE_GROUND_B64=assets["assets/silverstone_ground_b64.bin"];
let silverstoneTerrainH=null,silverstoneTerrainD=null;
async function loadSilverstoneTerrain(){
 const str=labMode?'':atob(SILVERSTONE_GROUND_B64),a=labMode?await readPackedModel(SILVERSTONE_GROUND_B64):new Uint8Array(str.length);
 for(let i=0;i<str.length;i++)a[i]=str.charCodeAt(i);
 const bytes=new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
 if(bytes.length!==419*591*3)throw new Error('Silverstone terrain data invalid');
 silverstoneTerrainH=new Int16Array(bytes.buffer,0,419*591);
 silverstoneTerrainD=new Uint8Array(bytes.buffer,419*591*2,419*591);
}
function silverstoneField(x,z,road){
 if(!silverstoneTerrainH)return road?0:0;
 const fx=Math.max(0,Math.min(417.999,(x+1030)/5)),fz=Math.max(0,Math.min(589.999,(z+1480)/5));
 const ix=Math.floor(fx),iz=Math.floor(fz),ax=fx-ix,az=fz-iz;
 const a=iz*419+ix,arr=road?silverstoneTerrainD:silverstoneTerrainH;
 return (arr[a]*(1-ax)*(1-az)+arr[a+1]*ax*(1-az)+arr[a+419]*(1-ax)*az+arr[a+420]*ax*az)*(road?.1:.01);
}


const SPA_SEMANTIC_META = {"model":"spa_track_annotated_roles (1).glb","model_source":"spa_track_annotated_roles (1).glb","road_object":"Object_13","kerb_object":"Object_33","grass_objects":["Object_76","Object_79"],"wall_objects":["Object_31","Object_61"],"guide_object":"Object_37","grid":[{"index":0,"original_name":"空物体","role":"grid","position":[-305.8957824707031,0,-727.26123046875]},{"index":1,"original_name":"空物体.001","role":"grid","position":[-307.7304382324219,0,-716.4781494140625]},{"index":2,"original_name":"空物体.002","role":"grid","position":[-297.4913635253906,0,-714.0962524414062]},{"index":3,"original_name":"空物体.003","role":"grid","position":[-299.5329895019531,0,-703.0838623046875]},{"index":4,"original_name":"空物体.004","role":"grid","position":[-289.1701965332031,0,-700.609130859375]},{"index":5,"original_name":"空物体.005","role":"grid","position":[-290.8406066894531,0,-689.4358520507812]},{"index":6,"original_name":"空物体.006","role":"grid","position":[-280.4840087890625,0,-686.83740234375]},{"index":7,"original_name":"空物体.007","role":"grid","position":[-282.4884948730469,0,-676.258056640625]},{"index":8,"original_name":"空物体.008","role":"grid","position":[-272.0205383300781,0,-673.1028442382812]},{"index":9,"original_name":"空物体.009","role":"grid","position":[-274.09185791015625,0,-662.9318237304688]},{"index":10,"original_name":"空物体.010","role":"grid","position":[-263.35662841796875,0,-659.635498046875]},{"index":11,"original_name":"空物体.011","role":"grid","position":[-265.76202392578125,0,-648.9893188476562]},{"index":12,"original_name":"空物体.012","role":"grid","position":[-254.89315795898438,0,-646.0939331054688]},{"index":13,"original_name":"空物体.013","role":"grid","position":[-257.0758361816406,0,-635.536865234375]},{"index":14,"original_name":"空物体.014","role":"grid","position":[-246.69696044921875,0,-632.68603515625]},{"index":15,"original_name":"空物体.015","role":"grid","position":[-248.34510803222656,0,-621.9508056640625]},{"index":16,"original_name":"空物体.016","role":"grid","position":[-237.87713623046875,0,-619.1444702148438]},{"index":17,"original_name":"空物体.017","role":"grid","position":[-240.2250518798828,0,-608.4010009765625]},{"index":18,"original_name":"空物体.018","role":"grid","position":[-229.52496337890625,0,-605.3062133789062]},{"index":19,"original_name":"空物体.019","role":"grid","position":[-231.5662078857422,0,-594.6719970703125]},{"index":20,"original_name":"空物体.020","role":"grid","position":[-220.99781799316406,0,-592.10400390625]},{"index":21,"original_name":"空物体.021","role":"grid","position":[-223.0390625,0,-581.1076049804688]},{"index":22,"original_name":"空物体.022","role":"grid","position":[-212.53651428222656,0,-578.3749389648438]},{"index":23,"original_name":"空物体.023","role":"grid","position":[-214.3143768310547,0,-567.6090087890625]},{"index":24,"original_name":"空物体.024","role":"grid","position":[-204.00936889648438,0,-564.8434448242188]},{"index":25,"original_name":"空物体.025","role":"grid","position":[-205.88600158691406,0,-554.2750244140625]}],"finish":{"index":26,"original_name":"空物体.026","role":"finish","position":[-245.11671447753906,0,-624.2530517578125],"rotation":[0,0.9431052207946777,0,0.33249443769454956]},"heading":1.0026245940777287,"orientation":"xy_horizontal_z_up","status":"geometry matches marked Blender mesh; free drive until validated racing-line","terrain":{"origin":[-721.4506225585938,-1049.554931640625],"step":6.0,"nx":243,"nz":367,"height_scale":0.01,"near_road_distance_scale":0.2,"packed_layout":"i16 height then u8 nearest road vertex distance"},"model_transform":"root X +90 deg: raw (x,y,z) -> world (x,-z,y); grid empties are world (x,y,z)"};
const SINGAPORE_SEMANTIC_META = {"model":"singapore GLB","source":"singapor track.glb","markers":[{"index":0,"original_name":"\u7a7a\u7269\u4f53","role":"grid","position":[-600.1569213867188,0,300.1205749511719],"rotation":null},{"index":1,"original_name":"\u7a7a\u7269\u4f53.001","role":"grid","position":[-595.0401611328125,0,291.7666931152344],"rotation":null},{"index":2,"original_name":"\u7a7a\u7269\u4f53.002","role":"grid","position":[-597.1110229492188,0,275.98858642578125],"rotation":null},{"index":3,"original_name":"\u7a7a\u7269\u4f53.003","role":"grid","position":[-602.227783203125,0,284.34246826171875],"rotation":null},{"index":4,"original_name":"\u7a7a\u7269\u4f53.004","role":"grid","position":[-606.4953002929688,0,251.6217041015625],"rotation":null},{"index":5,"original_name":"\u7a7a\u7269\u4f53.005","role":"grid","position":[-601.3785400390625,0,243.26780700683594],"rotation":null},{"index":6,"original_name":"\u7a7a\u7269\u4f53.006","role":"grid","position":[-599.3076782226562,0,259.0459289550781],"rotation":null},{"index":7,"original_name":"\u7a7a\u7269\u4f53.007","role":"grid","position":[-604.4244384765625,0,267.3998107910156],"rotation":null},{"index":8,"original_name":"\u7a7a\u7269\u4f53.008","role":"grid","position":[-612.6429443359375,0,203.1411590576172],"rotation":null},{"index":9,"original_name":"\u7a7a\u7269\u4f53.009","role":"grid","position":[-607.5261840820312,0,194.7872772216797],"rotation":null},{"index":10,"original_name":"\u7a7a\u7269\u4f53.010","role":"grid","position":[-609.5970458984375,0,179.0091552734375],"rotation":null},{"index":11,"original_name":"\u7a7a\u7269\u4f53.011","role":"grid","position":[-614.7138061523438,0,187.36305236816406],"rotation":null},{"index":12,"original_name":"\u7a7a\u7269\u4f53.012","role":"grid","position":[-610.4462890625,0,220.0838165283203],"rotation":null},{"index":13,"original_name":"\u7a7a\u7269\u4f53.013","role":"grid","position":[-605.3295288085938,0,211.7299346923828],"rotation":null},{"index":14,"original_name":"\u7a7a\u7269\u4f53.014","role":"grid","position":[-603.2586669921875,0,227.50804138183594],"rotation":null},{"index":15,"original_name":"\u7a7a\u7269\u4f53.015","role":"grid","position":[-608.3754272460938,0,235.86192321777344],"rotation":null},{"index":16,"original_name":"\u7a7a\u7269\u4f53.016","role":"grid","position":[-624.9089965820312,0,107.75001525878906],"rotation":null},{"index":17,"original_name":"\u7a7a\u7269\u4f53.017","role":"grid","position":[-619.792236328125,0,99.39613342285156],"rotation":null},{"index":18,"original_name":"\u7a7a\u7269\u4f53.018","role":"grid","position":[-621.8630981445312,0,83.61802673339844],"rotation":null},{"index":19,"original_name":"\u7a7a\u7269\u4f53.019","role":"grid","position":[-626.9798583984375,0,91.97190856933594],"rotation":null},{"index":20,"original_name":"\u7a7a\u7269\u4f53.020","role":"finish","position":[-617.9863891601562,0,136.38790893554688],"rotation":[0,-0.044662680476903915,0,0.9990021586418152]},{"index":22,"original_name":"\u7a7a\u7269\u4f53.022","role":"grid","position":[-624.0597534179688,0,66.67536926269531],"rotation":null},{"index":23,"original_name":"\u7a7a\u7269\u4f53.023","role":"grid","position":[-629.176513671875,0,75.02925109863281],"rotation":null},{"index":24,"original_name":"\u7a7a\u7269\u4f53.024","role":"grid","position":[-620.9580078125,0,139.28790283203125],"rotation":null},{"index":25,"original_name":"\u7a7a\u7269\u4f53.025","role":"grid","position":[-615.8412475585938,0,130.93402099609375],"rotation":null},{"index":26,"original_name":"\u7a7a\u7269\u4f53.026","role":"grid","position":[-617.912109375,0,115.15589904785156],"rotation":null},{"index":27,"original_name":"\u7a7a\u7269\u4f53.027","role":"grid","position":[-623.0288696289062,0,123.50979614257812],"rotation":null},{"index":28,"original_name":"\u7a7a\u7269\u4f53.028","role":"grid","position":[-618.7613525390625,0,156.23056030273438],"rotation":null},{"index":29,"original_name":"\u7a7a\u7269\u4f53.029","role":"grid","position":[-613.6445922851562,0,147.87667846679688],"rotation":null},{"index":30,"original_name":"\u7a7a\u7269\u4f53.030","role":"grid","position":[-611.57373046875,0,163.65478515625],"rotation":null},{"index":31,"original_name":"\u7a7a\u7269\u4f53.031","role":"grid","position":[-616.6904907226562,0,172.0086669921875],"rotation":null}],"grid":[{"index":0,"original_name":"\u7a7a\u7269\u4f53","role":"grid","position":[-600.1569213867188,0,300.1205749511719],"rotation":null},{"index":1,"original_name":"\u7a7a\u7269\u4f53.001","role":"grid","position":[-595.0401611328125,0,291.7666931152344],"rotation":null},{"index":2,"original_name":"\u7a7a\u7269\u4f53.002","role":"grid","position":[-597.1110229492188,0,275.98858642578125],"rotation":null},{"index":3,"original_name":"\u7a7a\u7269\u4f53.003","role":"grid","position":[-602.227783203125,0,284.34246826171875],"rotation":null},{"index":4,"original_name":"\u7a7a\u7269\u4f53.004","role":"grid","position":[-606.4953002929688,0,251.6217041015625],"rotation":null},{"index":5,"original_name":"\u7a7a\u7269\u4f53.005","role":"grid","position":[-601.3785400390625,0,243.26780700683594],"rotation":null},{"index":6,"original_name":"\u7a7a\u7269\u4f53.006","role":"grid","position":[-599.3076782226562,0,259.0459289550781],"rotation":null},{"index":7,"original_name":"\u7a7a\u7269\u4f53.007","role":"grid","position":[-604.4244384765625,0,267.3998107910156],"rotation":null},{"index":8,"original_name":"\u7a7a\u7269\u4f53.008","role":"grid","position":[-612.6429443359375,0,203.1411590576172],"rotation":null},{"index":9,"original_name":"\u7a7a\u7269\u4f53.009","role":"grid","position":[-607.5261840820312,0,194.7872772216797],"rotation":null},{"index":10,"original_name":"\u7a7a\u7269\u4f53.010","role":"grid","position":[-609.5970458984375,0,179.0091552734375],"rotation":null},{"index":11,"original_name":"\u7a7a\u7269\u4f53.011","role":"grid","position":[-614.7138061523438,0,187.36305236816406],"rotation":null},{"index":12,"original_name":"\u7a7a\u7269\u4f53.012","role":"grid","position":[-610.4462890625,0,220.0838165283203],"rotation":null},{"index":13,"original_name":"\u7a7a\u7269\u4f53.013","role":"grid","position":[-605.3295288085938,0,211.7299346923828],"rotation":null},{"index":14,"original_name":"\u7a7a\u7269\u4f53.014","role":"grid","position":[-603.2586669921875,0,227.50804138183594],"rotation":null},{"index":15,"original_name":"\u7a7a\u7269\u4f53.015","role":"grid","position":[-608.3754272460938,0,235.86192321777344],"rotation":null},{"index":16,"original_name":"\u7a7a\u7269\u4f53.016","role":"grid","position":[-624.9089965820312,0,107.75001525878906],"rotation":null},{"index":17,"original_name":"\u7a7a\u7269\u4f53.017","role":"grid","position":[-619.792236328125,0,99.39613342285156],"rotation":null},{"index":18,"original_name":"\u7a7a\u7269\u4f53.018","role":"grid","position":[-621.8630981445312,0,83.61802673339844],"rotation":null},{"index":19,"original_name":"\u7a7a\u7269\u4f53.019","role":"grid","position":[-626.9798583984375,0,91.97190856933594],"rotation":null},{"index":22,"original_name":"\u7a7a\u7269\u4f53.022","role":"grid","position":[-624.0597534179688,0,66.67536926269531],"rotation":null},{"index":23,"original_name":"\u7a7a\u7269\u4f53.023","role":"grid","position":[-629.176513671875,0,75.02925109863281],"rotation":null},{"index":24,"original_name":"\u7a7a\u7269\u4f53.024","role":"grid","position":[-620.9580078125,0,139.28790283203125],"rotation":null},{"index":25,"original_name":"\u7a7a\u7269\u4f53.025","role":"grid","position":[-615.8412475585938,0,130.93402099609375],"rotation":null},{"index":26,"original_name":"\u7a7a\u7269\u4f53.026","role":"grid","position":[-617.912109375,0,115.15589904785156],"rotation":null},{"index":27,"original_name":"\u7a7a\u7269\u4f53.027","role":"grid","position":[-623.0288696289062,0,123.50979614257812],"rotation":null},{"index":28,"original_name":"\u7a7a\u7269\u4f53.028","role":"grid","position":[-618.7613525390625,0,156.23056030273438],"rotation":null},{"index":29,"original_name":"\u7a7a\u7269\u4f53.029","role":"grid","position":[-613.6445922851562,0,147.87667846679688],"rotation":null},{"index":30,"original_name":"\u7a7a\u7269\u4f53.030","role":"grid","position":[-611.57373046875,0,163.65478515625],"rotation":null},{"index":31,"original_name":"\u7a7a\u7269\u4f53.031","role":"grid","position":[-616.6904907226562,0,172.0086669921875],"rotation":null}],"finish":{"index":20,"original_name":"\u7a7a\u7269\u4f53.020","role":"finish","position":[-617.9863891601562,0,136.38790893554688],"rotation":[0,-0.044662680476903915,0,0.9990021586418152]},"heading":2.1203570044458067,"status":"source marker numbering preserved, no index21, preview only; road mesh roles not provided"};

const SPA_PRECISE_TERRAIN_META={"origin":[-656,-1080],"step":1.5,"nx":880,"nz":1470,"height_scale":0.01,"distance_scale":1.0,"packed_layout":"i16 precise triangle height + u8 distance in metres"};
const SPA_PRECISE_TERRAIN_B64=assets["assets/spa_precise_terrain_b64.bin"];
let spaPreciseTerrainHeight=null,spaPreciseTerrainDistance=null;
async function preparePreciseSpaTerrain(){
 if(spaPreciseTerrainHeight)return;
 const packed=Uint8Array.from(atob(SPA_PRECISE_TERRAIN_B64),v=>v.charCodeAt(0));
 const bytes=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 const t=SPA_PRECISE_TERRAIN_META,cells=t.nx*t.nz;
 if(bytes.byteLength!==cells*3)throw new Error('Spa precise terrain size invalid');
 spaPreciseTerrainHeight=new Int16Array(bytes,0,cells);
 spaPreciseTerrainDistance=new Uint8Array(bytes,cells*2,cells);
 console.info('SPA precise road triangle terrain loaded',t.nx,t.nz,'at',t.step,'m resolution');
}
// SURFACE_CONTACT_BEGIN
const venueContacts={};
function addVenueContact(key,kind,positions,indices,scale=1,rotate=false){
 const venue=venueContacts[key]||(venueContacts[key]={});
 const field=venue[kind]||(venue[kind]={bins:new Map(),triangles:[],step:8});
 const point=i=>{const q=i*3;return [positions[q]*scale,(rotate?positions[q+1]:positions[q+2])*scale,(rotate?-positions[q+2]:positions[q+1])*scale];}; // x,z,height
 const count=indices?indices.length:positions.length/3;
 for(let i=0;i+2<count;i+=3){
  const a=point(indices?indices[i]:i),b=point(indices?indices[i+1]:i+1),c=point(indices?indices[i+2]:i+2);
  const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
  const ux=b[0]-a[0],uz=b[1]-a[1],uy=b[2]-a[2],vx=c[0]-a[0],vz=c[1]-a[1],vy=c[2]-a[2];
  const normal=Math.hypot(uz*vy-uy*vz,uy*vx-ux*vy,det);
  if(Math.abs(det)<1e-6||Math.abs(det)/normal<.65)continue; // exclude vertical kerb ends/walls
  const minX=Math.floor(Math.min(a[0],b[0],c[0])/field.step),maxX=Math.floor(Math.max(a[0],b[0],c[0])/field.step);
  const minZ=Math.floor(Math.min(a[1],b[1],c[1])/field.step),maxZ=Math.floor(Math.max(a[1],b[1],c[1])/field.step);
  const tri={a,b,c,det};field.triangles.push(tri);
  for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){const k=x+','+z;let bin=field.bins.get(k);if(!bin)field.bins.set(k,bin=[]);bin.push(tri);}
 }
}
function venueContactAt(key,kind,x,z,reference=0,details=false){
 const f=venueContacts[key]?.[kind];if(!f)return null;
 const bin=f.bins.get(Math.floor(x/f.step)+','+Math.floor(z/f.step));if(!bin)return null;
 let best=null,bestTriangle=null;
 for(const t of bin){const {a,b,c,det}=t;
  const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(z-c[1]))/det;
  const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(z-c[1]))/det,w=1-u-v;
  if(u< -1e-5||v< -1e-5||w< -1e-5)continue;
  const y=u*a[2]+v*b[2]+w*c[2];
  if(best===null||(key==='singapore'?y>best:Math.abs(y-reference)<Math.abs(best-reference))){best=y;bestTriangle=t;}
 }
 if(details&&bestTriangle){const {a,b,c,det}=bestTriangle;
  return {height:best,gradX:((a[2]-c[2])*(b[1]-c[1])-(b[2]-c[2])*(a[1]-c[1]))/det,
   gradZ:((a[0]-c[0])*(b[2]-c[2])-(b[0]-c[0])*(a[2]-c[2]))/det};}
 return best;
}
function silverstoneTyreTouchesTrack(x,z,heading,halfWidth){
 const cos=Math.cos(heading), sin=Math.sin(heading), halfLength=.12;
 const radiusX=Math.abs(cos)*halfLength+Math.abs(sin)*halfWidth;
 const radiusZ=Math.abs(sin)*halfLength+Math.abs(cos)*halfWidth;
 for(const kind of ['road','kerb']){
  const field=venueContacts.silverstone?.[kind];
  if(!field)continue;
  for(let bx=Math.floor((x-radiusX)/field.step);bx<=Math.floor((x+radiusX)/field.step);bx++){
   for(let bz=Math.floor((z-radiusZ)/field.step);bz<=Math.floor((z+radiusZ)/field.step);bz++){
    const bin=field.bins.get(bx+','+bz);
    if(!bin)continue;
    for(const {a,b,c} of bin){
     const points=[a,b,c].map(([px,pz])=>[(px-x)*cos+(pz-z)*sin,-(px-x)*sin+(pz-z)*cos]);
     if(triangleTouchesTyre(points,halfLength,halfWidth))return true;
    }
   }
  }
 }
 return false;
}

function triangleTouchesTyre(points,halfLength,halfWidth){
 const separates=(x,z)=>{
  const reach=Math.abs(x)*halfLength+Math.abs(z)*halfWidth;
  const projected=points.map(p=>p[0]*x+p[1]*z);
  return Math.min(...projected)>reach || Math.max(...projected)<-reach;
 };
 if(separates(1,0)||separates(0,1))return false;
 return points.every(([x,z],i)=>{
  const next=points[(i+1)%3];
  return !separates(next[1]-z,x-next[0]);
 });
}
// SURFACE_CONTACT_END
function spaPreciseHeightAt(x,z){
 const mesh=venueContactAt('spa','road',x,z);if(mesh!==null)return mesh;
 if(!spaPreciseTerrainHeight)return -spaField(x,z,false);
 const t=SPA_PRECISE_TERRAIN_META;
 const fx=Math.max(0,Math.min(t.nx-1.001,(x-t.origin[0])/t.step));
 const fz=Math.max(0,Math.min(t.nz-1.001,(z-t.origin[1])/t.step));
 const ix=Math.floor(fx),iz=Math.floor(fz),dx=fx-ix,dz=fz-iz,ind=iz*t.nx+ix;
 const a=spaPreciseTerrainHeight;
 const height=(a[ind]*(1-dx)*(1-dz)+a[ind+1]*dx*(1-dz)+a[ind+t.nx]*(1-dx)*dz+a[ind+t.nx+1]*dx*dz)*t.height_scale;
 const d=spaPreciseTerrainDistance;
 const gap=(d[ind]*(1-dx)*(1-dz)+d[ind+1]*dx*(1-dz)+d[ind+t.nx]*(1-dx)*dz+d[ind+t.nx+1]*dx*dz);
 const fade=Math.max(0,Math.min(1,(gap-13)/9));
 return height*(1-fade)+(-spaField(x,z,false))*fade;
}
function singaporeGroundPose(x,z,heading){
 let contact=venueContactAt('singapore','road',x,z,47.54,true);
 if(!contact){
  for(const r of [.7,1.4,2.8]){
   for(const [dx,dz] of [[r,0],[-r,0],[0,r],[0,-r]]){
    const q=venueContactAt('singapore','road',x+dx,z+dz,47.54,true);
    if(q){contact={...q,height:q.height-Math.max(-.08,Math.min(.08,q.gradX))*dx-Math.max(-.08,Math.min(.08,q.gradZ))*dz};break;}
   }if(contact)break;
  }
 }
 if(!contact)return {y:47.54,pitch:0,roll:0};
 const heights=[[-1,0],[1,0],[0,-1],[0,1]].map(([dx,dz])=>{
  const y=venueContactAt('singapore','road',x+dx,z+dz,contact.height);
  return y!==null&&Math.abs(y-contact.height)<.25?y:contact.height;
 });
 const angles=roadSlopeAngles((heights[1]-heights[0])/2,(heights[3]-heights[2])/2,heading);
 return {y:contact.height+.005,pitch:Math.max(-.08,Math.min(.08,angles.pitch)),roll:Math.max(-.08,Math.min(.08,angles.roll))};
}
// Continuous local terrain plane, not a changing maximum of five wheel samples.
function spaContinuousHeight(x,z){
 const mesh=venueContactAt('spa','road',x,z);if(mesh!==null)return mesh;
 if(!spaPreciseTerrainHeight)return spaPreciseHeightAt(x,z);
 const m=SPA_PRECISE_TERRAIN_META,arr=spaPreciseTerrainHeight;
 const fx=Math.max(1,Math.min(m.nx-2.002,(x-m.origin[0])/m.step));
 const fz=Math.max(1,Math.min(m.nz-2.002,(z-m.origin[1])/m.step));
 const ix=Math.floor(fx),iz=Math.floor(fz),u=fx-ix,v=fz-iz;
 const cr=(a,b,c,d,t)=>b+0.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
 const r=[];
 for(let j=-1;j<=2;j++){const q=(iz+j)*m.nx+ix;
  r.push(cr(arr[q-1],arr[q],arr[q+1],arr[q+2],u));}
 const h=cr(r[0],r[1],r[2],r[3],v)*m.height_scale;
 const c=spaPreciseHeightAt(x,z);
 return Math.max(c-0.22,Math.min(c+0.22,h));
}
// ROAD_ANGLES_BEGIN
function roadSlopeAngles(gradX,gradZ,heading){
 const c=Math.cos(heading),s=Math.sin(heading);
 const forward=gradX*c+gradZ*s,across=-gradX*s+gradZ*c;
 return {pitch:Math.atan(forward/Math.hypot(1,across)),roll:-Math.atan(across)};
}
// ROAD_ANGLES_END
function spaGroundPose(x,z,heading){
 const contact=venueContactAt('spa','road',x,z,0,true);
 if(contact){const angles=roadSlopeAngles(contact.gradX,contact.gradZ,heading);
  return {y:contact.height+.005,rawY:contact.height,...angles,gradX:contact.gradX,gradZ:contact.gradZ};}
 const c=Math.cos(heading),s=Math.sin(heading),frontSpan=1.7,sideSpan=.92;
 const hc=spaContinuousHeight(x,z);
 const hf=spaContinuousHeight(x+c*frontSpan,z+s*frontSpan);
 const hr=spaContinuousHeight(x-c*frontSpan,z-s*frontSpan);
 const hl=spaContinuousHeight(x-s*sideSpan,z+c*sideSpan);
 const ht=spaContinuousHeight(x+s*sideSpan,z-c*sideSpan);
 const planeHeight=.36*hc+.17*(hf+hr)+.15*(hl+ht);
 const riseForward=(hf-hr)/(2*frontSpan),riseLeft=(hl-ht)/(2*sideSpan);
 const {pitch,roll}=roadSlopeAngles(c*riseForward-s*riseLeft,s*riseForward+c*riseLeft,heading);
 const rawY=spaPreciseHeightAt(x,z);
 const y=Math.max(planeHeight+.005,rawY+.005);
 return {y,rawY,pitch:Math.max(-.32,Math.min(.32,pitch)),roll:Math.max(-.32,Math.min(.32,roll)),
  gradX:c*riseForward-s*riseLeft,gradZ:s*riseForward+c*riseLeft};
}
function makeSpaRideFilter(){return {valid:false,x:0,z:0,y:0,pitch:0,roll:0,gradX:0,gradZ:0};}
function resetSpaRideFilter(st){st.valid=false;}
function filterSpaRide(st,pose,x,z,dt){
 const dx=x-st.x,dz=z-st.z;
 if(!st.valid||dx*dx+dz*dz>144||dt<=0){
  st.valid=true;st.x=x;st.z=z;st.y=pose.y;st.pitch=pose.pitch;st.roll=pose.roll;
 }else{
  const predicted=st.y+st.gradX*dx+st.gradZ*dz;
  const error=pose.y-predicted;
  const absorbRate=Math.abs(error)>.030?9.0:16.0;
  st.y=predicted+error*(1-Math.exp(-Math.min(.05,dt)*absorbRate));
  st.y=Math.max(st.y,pose.rawY+.005);
  const poseAlpha=1-Math.exp(-Math.min(.05,dt)*12.0);
  st.pitch+=(pose.pitch-st.pitch)*poseAlpha;
  st.roll+=(pose.roll-st.roll)*poseAlpha;
  st.x=x;st.z=z;
 }
 st.gradX=pose.gradX;st.gradZ=pose.gradZ;
 return st;
}
function spaChassisGroundAt(x,z,heading){return spaGroundPose(x,z,heading).y;}


const SPA_ROAD_FIELD_B64=assets["assets/spa_road_field_b64.bin"];
const SPA_ORIGINAL_GLB_B64=assets["assets/spa_original_glb_b64.bin"];
const SINGAPORE_ORIGINAL_GLB_B64=assets["assets/singapore_original_glb_b64.bin"];
const UNVERIFIED_TRACKS=['spa','singapore'];
let spaFieldH=null,spaFieldD=null;
async function prepareSpaField(){
 if(spaFieldH)return;
 const raw=atob(SPA_ROAD_FIELD_B64),data=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
 const decoded=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 const t=SPA_SEMANTIC_META.terrain,cells=t.nx*t.nz;
 if(decoded.byteLength!==cells*3)throw new Error('Spa road-field size mismatch');
 spaFieldH=new Int16Array(decoded,0,cells);spaFieldD=new Uint8Array(decoded,cells*2,cells);
}
function spaField(x,z,distance){
 if(!spaFieldH)return distance?255:0;
 const t=SPA_SEMANTIC_META.terrain;
 const fx=Math.max(0,Math.min(t.nx-1.001,(x-t.origin[0])/t.step));
 const fz=Math.max(0,Math.min(t.nz-1.001,(z-t.origin[1])/t.step));
 const ix=Math.floor(fx),iz=Math.floor(fz),dx=fx-ix,dz=fz-iz;
 const arr=distance?spaFieldD:spaFieldH;
 if(distance){const a=iz*t.nx+ix;
  return (arr[a]*(1-dx)*(1-dz)+arr[a+1]*dx*(1-dz)+arr[a+t.nx]*(1-dx)*dz+arr[a+t.nx+1]*dx*dz)*.2;
 }
 const sample=(i,j)=>arr[Math.max(0,Math.min(t.nz-1,j))*t.nx+Math.max(0,Math.min(t.nx-1,i))];
 const cubic=(a,b,c,d,f)=>b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
 const row=[];
 for(let j=-1;j<=2;j++)row.push(cubic(sample(ix-1,iz+j),sample(ix,iz+j),sample(ix+1,iz+j),sample(ix+2,iz+j),dx));
 const v=cubic(row[0],row[1],row[2],row[3],dz);
 const corners=[sample(ix,iz),sample(ix+1,iz),sample(ix,iz+1),sample(ix+1,iz+1)];
 return Math.max(Math.min(...corners)-40,Math.min(Math.max(...corners)+40,v))*.01;
}

const TRACK_WALL_PACKED={
 spa:assets["assets/asset-026.bin"],
 silverstone:assets["assets/asset-027.bin"],
 singapore:assets["assets/asset-028.bin"]
};
const trackWallGrids=Object.create(null);
const TRACK_WALL_CELL=16;
async function prepareVenueWallCollision(track){
 if(trackWallGrids[track])return;
 const packed=TRACK_WALL_PACKED[track];if(!packed)return;
 const zipped=await readPackedModel(packed);
 const bytes=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 const data=new Float32Array(bytes);const grid=new Map(),cell=TRACK_WALL_CELL;
 for(let k=0;k+5<data.length;k+=6){
  const seg=[data[k],data[k+1],data[k+2],data[k+3],data[k+4],data[k+5]];
  const x0=Math.floor((Math.min(seg[0],seg[2])-1.2)/cell),x1=Math.floor((Math.max(seg[0],seg[2])+1.2)/cell);
  const z0=Math.floor((Math.min(seg[1],seg[3])-1.2)/cell),z1=Math.floor((Math.max(seg[1],seg[3])+1.2)/cell);
  for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){
   const key=ix+','+iz;let list=grid.get(key);
   if(!list){list=[];grid.set(key,list);}list.push(seg);
  }
 }
 trackWallGrids[track]=grid;
 console.info('VENUE SOLID WALL',track,'segments',data.length/6,'cells',grid.size);
}
function venueWallHit(track,x0,z0,x1,z1){
 const grid=trackWallGrids[track];if(!grid)return false;
 const cell=TRACK_WALL_CELL,radius=.8,checked=new Set();
 const ground=rideTargetY(x1,z1);
 const lowX=Math.floor((Math.min(x0,x1)-radius)/cell),highX=Math.floor((Math.max(x0,x1)+radius)/cell);
 const lowZ=Math.floor((Math.min(z0,z1)-radius)/cell),highZ=Math.floor((Math.max(z0,z1)+radius)/cell);
 for(let ix=lowX;ix<=highX;ix++)for(let iz=lowZ;iz<=highZ;iz++){
  const list=grid.get(ix+','+iz);if(!list)continue;
  for(const wall of list){if(checked.has(wall))continue;checked.add(wall);
   if(ground+1.35<wall[4]||ground>wall[5]+.45)continue;
   const ax=wall[0],az=wall[1],bx=wall[2],bz=wall[3];
   const ux=x1-x0,uz=z1-z0,vx=bx-ax,vz=bz-az,wx=x0-ax,wz=z0-az;
   const A=ux*ux+uz*uz,B=ux*vx+uz*vz,C=vx*vx+vz*vz,D=ux*wx+uz*wz,E=vx*wx+vz*wz;
   let sn=0,tn=0,den=A*C-B*B;
   if(den>1e-8)sn=Math.max(0,Math.min(1,(B*E-C*D)/den));
   tn=C>1e-8?Math.max(0,Math.min(1,(B*sn+E)/C)):0;
   sn=A>1e-8?Math.max(0,Math.min(1,(B*tn-D)/A)):0;
   const dx=wx+sn*ux-tn*vx,dz=wz+sn*uz-tn*vz;
   if(dx*dx+dz*dz<radius*radius)return true;
  }
 }
 return false;
}

function wallSegmentClosest(ax,az,bx,bz,cx,cz,dx,dz){
 const ux=bx-ax,uz=bz-az,vx=dx-cx,vz=dz-cz,cross=ux*vz-uz*vx;
 if(Math.abs(cross)>1e-9){const wx=cx-ax,wz=cz-az,t=(wx*vz-wz*vx)/cross,u=(wx*uz-wz*ux)/cross;if(t>=0&&t<=1&&u>=0&&u<=1)return {x:0,z:0,d:0};}
 let best={d:Infinity};
 function test(px,pz,qx,qz,rx,rz,sign){const vx=rx-qx,vz=rz-qz,t=clamp(((px-qx)*vx+(pz-qz)*vz)/(vx*vx+vz*vz||1),0,1),x=(px-qx-t*vx)*sign,z=(pz-qz-t*vz)*sign,d=Math.hypot(x,z);if(d<best.d)best={x,z,d};}
 test(ax,az,cx,cz,dx,dz,1);test(bx,bz,cx,cz,dx,dz,1);test(cx,cz,ax,az,bx,bz,-1);test(dx,dz,ax,az,bx,bz,-1);return best;
}
function resolveCarWalls(track,from,to){
 const grid=track==='shanghai'?shanghaiWallGrid:trackWallGrids[track];if(!grid)return {...to,hit:false};
 const cell=track==='shanghai'?SHANGHAI_COLLIDER_CELL:TRACK_WALL_CELL,radius=1.06,half=1.7;
 const ground=track==='shanghai'?shanghaiHeightAt(from.x,from.z):rideTargetY(from.x,from.z);
 const walls=new Set(),reach=half+radius+.5;
 for(let ix=Math.floor((Math.min(from.x,to.x)-reach)/cell);ix<=Math.floor((Math.max(from.x,to.x)+reach)/cell);ix++)for(let iz=Math.floor((Math.min(from.z,to.z)-reach)/cell);iz<=Math.floor((Math.max(from.z,to.z)+reach)/cell);iz++)for(const w of grid.get(ix+','+iz)||[])if(ground+1.35>=w[4]&&ground<=w[5]+.45)walls.add(w);
 function contact(p,w){const c=Math.cos(p.h)*half,s=Math.sin(p.h)*half;return wallSegmentClosest(p.x-c,p.z-s,p.x+c,p.z+s,...w.slice(0,4));}
 let p={...from},hit=false;
 for(let pass=0;pass<16;pass++){let moved=false;for(const w of walls){const v=contact(p,w);if(v.d>=radius)continue;let nx=v.x,nz=v.z;if(v.d<1e-8){nx=-(w[3]-w[1]);nz=w[2]-w[0];if(nx*(from.x-w[0])+nz*(from.z-w[1])<0){nx=-nx;nz=-nz;}}const len=Math.hypot(nx,nz)||1;p.x+=nx/len*(radius-v.d+.015);p.z+=nz/len*(radius-v.d+.015);moved=true;hit=true;}if(!moved)break;}
 if(hit)return {...p,hit};
 const angle=lerpAngle(from.h,to.h,1)-from.h,distance=Math.hypot(to.x-from.x,to.z-from.z),steps=Math.max(1,Math.ceil((distance+Math.abs(angle)*(half+radius))/.2));
 for(let i=1;i<=steps;i++){const u=i/steps,next={x:from.x+(to.x-from.x)*u,z:from.z+(to.z-from.z)*u,h:from.h+angle*u};for(const w of walls)if(contact(next,w).d<radius)return {...p,hit:true};p=next;}
 return {...p,hit:false};
}

// Separate native GLB drawing path for Spa and Singapore.
const importedVs=`attribute vec3 aImportPos;attribute vec2 aImportUV;attribute vec3 aImportNormal;
uniform mat4 uImportVP;uniform mat4 uImportObject;uniform vec3 uImportSun;
varying highp vec3 vImportWorld;varying vec3 vImportNormal;
varying vec2 vImportUV;varying float vImportLight;varying float vImportUp;
void main(){vec4 w=uImportObject*vec4(aImportPos,1.0);
 gl_Position=uImportVP*w;vImportUV=aImportUV;
 vec3 n=normalize(mat3(uImportObject)*aImportNormal);
 vImportWorld=w.xyz;vImportNormal=n;vImportUp=abs(n.y);vImportLight=.68+.32*max(dot(n,normalize(uImportSun)),0.0);}`;
const importedFs=`precision highp float;
${lightFunctions}
uniform float uImportRoad;uniform sampler2D uGrain;
uniform bool uImportOriginalGrass;
uniform bool uImportSmokeDepth;
uniform sampler2D uMirror;
uniform float uMirrorActive;
uniform vec4 uRoadPlane;
uniform mat4 uImportVP;
uniform sampler2D uImportTex;uniform vec4 uImportColor;
uniform float uImportHasTex;uniform float uImportCutoff;uniform float uImportOpacity;uniform float uImportOpaque;
varying highp vec3 vImportWorld;varying vec3 vImportNormal;
varying vec2 vImportUV;varying float vImportLight;varying float vImportUp;
void main(){vec4 c=uImportColor*(uImportHasTex>.5?texture2D(uImportTex,vImportUV):vec4(1.0));
 if(uImportOpaque>.5)c.a=1.0;
 if(c.a<uImportCutoff)discard;
 c.rgb=wetRoad(c.rgb,vImportUp);
 vec3 rgb=uHDR?c.rgb*(uSkyRGB+uSunRGB*max(0.,(vImportLight-.68)/.32)):min(c.rgb*vImportLight,vec3(1.));
 if(uLighting.x>.5&&!uImportOriginalGrass){
  vec3 n=normalize(vImportNormal);
  float visibility=uLighting.y>.5?sunVisibility(vImportWorld):1.;
  float facing=max(dot(n,uLightDir),0.);
  float sky=clamp(.52+.48*n.y,0.,1.);
  vec3 incident=uHDR?uSkyRGB*mix(.38,1.,sky)*mix(.81,1.,visibility)+uSunRGB*visibility*facing:
    mix(vec3(.09,.095,.11),vec3(.31,.39,.51),sky)+sunColor()*visibility*(1.-.82*uWeather.x)*facing*.79;
  rgb=c.rgb*(uHDR?incident:sqrt(incident));
  if(uImportRoad>.5){
   float wet=uWeather.y;
   vec3 grit=texture2D(uGrain,vImportWorld.xz*.42).rgb-.5;
   vec3 normal=normalize(vec3(n.x,abs(n.y),n.z)+vec3(grit.g,0.,grit.b)*mix(.12,.036,wet));
   vec3 view=normalize(uLightEye-vImportWorld),ray=reflect(-view,normal);
   float graze=pow(1.-clamp(dot(view,normal),0.,1.),4.);
   float wetPatch=texture2D(uGrain,vImportWorld.xz*.00135).r;
   float film=wet*smoothstep(.12,.85,wetPatch);
   float reflection=(.012+.062*graze+film*(.12+.65*graze))*uLighting.z;
   vec3 base=(uHDR?c.rgb:c.rgb*c.rgb)*incident*(1.+.35*grit.r)*(1.-.31*film);
   vec3 env=reflectedWorld(ray,mix(.78,.23,film),uWeather);
   if(uMirrorActive>.5){
    vec4 clip=uImportVP*vec4(vImportWorld,1.);
    vec2 uv=.5+.5*clip.xy/clip.w;
    uv+=grit.gb*wet*vec2(.004,.014);
    vec4 local=texture2D(uMirror,uv);
    float slopeError=abs(dot(vec4(vImportWorld,1.),uRoadPlane));
    float fade=(1.-smoothstep(.075,.48,slopeError))*(1.-smoothstep(20.,65.,length(uLightEye-vImportWorld)));
    env=env*(1.-local.a*fade)+local.rgb*fade;
   }
   vec3 lit=mix(base,env,reflection);
   rgb=uHDR?lit:sqrt(max(lit,vec3(0.)));
  }
  rgb=air(rgb,vImportWorld);
 }
 gl_FragColor=vec4(rgb,uImportSmokeDepth?1./(1.+18.*gl_FragCoord.w):c.a*uImportOpacity);}`;
const importedProg=gl.createProgram();gl.attachShader(importedProg,shader(gl.VERTEX_SHADER,importedVs));gl.attachShader(importedProg,shader(gl.FRAGMENT_SHADER,weatherFragment(importedFs)));gl.linkProgram(importedProg);
if(!gl.getProgramParameter(importedProg,gl.LINK_STATUS))throw new Error('Imported circuit shader: '+gl.getProgramInfoLog(importedProg));
const impLoc={smokeDepth:gl.getUniformLocation(importedProg,'uImportSmokeDepth'),originalGrass:gl.getUniformLocation(importedProg,'uImportOriginalGrass'),mirror:gl.getUniformLocation(importedProg,'uMirror'),mirrorActive:gl.getUniformLocation(importedProg,'uMirrorActive'),lighting:gl.getUniformLocation(importedProg,'uLighting'),road:gl.getUniformLocation(importedProg,'uImportRoad'),p:gl.getAttribLocation(importedProg,'aImportPos'),n:gl.getAttribLocation(importedProg,'aImportNormal'),uv:gl.getAttribLocation(importedProg,'aImportUV'),vp:gl.getUniformLocation(importedProg,'uImportVP'),obj:gl.getUniformLocation(importedProg,'uImportObject'),sun:gl.getUniformLocation(importedProg,'uImportSun'),tex:gl.getUniformLocation(importedProg,'uImportTex'),color:gl.getUniformLocation(importedProg,'uImportColor'),has:gl.getUniformLocation(importedProg,'uImportHasTex'),cut:gl.getUniformLocation(importedProg,'uImportCutoff'),opacity:gl.getUniformLocation(importedProg,'uImportOpacity'),opaque:gl.getUniformLocation(importedProg,'uImportOpaque')};
const IMP_SPA_MODEL=new Float32Array([1,0,0,0, 0,0,1,0, 0,-1,0,0, 0,0,0,1]); // exported Spa root: x,y,z -> x,-z,y
const IMP_SG_MODEL=new Float32Array([2.1,0,0,0, 0,0,2.1,0, 0,-2.1,0,0, 0,0,0,1]);
const spaTarmac=new Set([45,58,59,60,63,65,72,81]);
const spaKerbs=new Set([3,66]);
// Large authored structures. Small fences and detailed foliage would add
// considerable overdraw to a 512×288 reflection that is blurred by the road.
const spaFacadeTones=new Map([
 [9,.26],[10,.40],[11,.35],[20,.38],[28,.34],[29,.42],[43,.30],
 [46,.35],[48,.34],[52,.37],[55,.34],[56,.25],[57,.36],[83,.32]
]);
let importedTracks={spa:null,singapore:null},importedLoading={};
async function loadImportedCircuit(key){
 if(importedTracks[key])return importedTracks[key];
 if(importedLoading[key])return importedLoading[key];
 const card=document.getElementById(key==='spa'?'selectSpaTrack':'selectSingaporeTrack');
 const action=card.querySelector('.mode-action');
 delete card.dataset.loadError;card.disabled=true;action.textContent='DECOMPRESSING ORIGINAL GLB / LOADING TEXTURES…';
 importedLoading[key]=(async()=>{
  const b64=key==='spa'?SPA_ORIGINAL_GLB_B64:SINGAPORE_ORIGINAL_GLB_B64;
  const ascii=atob(b64),deflated=new Uint8Array(ascii.length);
  for(let i=0;i<ascii.length;i++)deflated[i]=ascii.charCodeAt(i);
  const decompressed=await new Response(new Blob([deflated]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const dv=new DataView(decompressed);if(dv.getUint32(0,true)!==0x46546c67)throw new Error('Invalid '+key+' GLB');
  const jsonLength=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(decompressed,20,jsonLength)));
  const binOff=20+jsonLength+8,bin=decompressed.slice(binOff,binOff+dv.getUint32(20+jsonLength,true));
  const white=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,white);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  const imageTex=doc.images.map(()=>white),sources=baseColorSources(doc);
  for(let i=0;i<(doc.images||[]).length;i++){
   if(!sources.has(i))continue;
   try{
    const img=doc.images[i],bv=doc.bufferViews[img.bufferView];
    const blob=new Blob([bin.slice(bv.byteOffset||0,(bv.byteOffset||0)+bv.byteLength)],{type:img.mimeType||'image/png'});
    const bitmap=await createImageBitmap(blob,{premultiplyAlpha:'none'});
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    const tex=sceneTarget.uploadAlbedo(bitmap,()=>{
     const powerOfTwo=n=>(n&(n-1))===0;
     const wrap=(powerOfTwo(bitmap.width)&&powerOfTwo(bitmap.height))?gl.REPEAT:gl.CLAMP_TO_EDGE;
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    });
    bitmap.close();imageTex[i]=tex;
   }catch(e){console.warn(key,'source image',i,'could not load',e);}
   if(i%12===0)await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  let mirror;
  if(key==='spa'){
   try{
    const {makeMirror}=await import('./lab-mirror.mjs?v=spa1');
    mirror=makeMirror(gl,shader,sceneTarget,spaFacadeTones);
   }catch(e){console.warn('Spa wet reflections unavailable',e);}
  }
  const draws=[];
  for(let meshIndex=0;meshIndex<doc.meshes.length;meshIndex++){
   const mesh=doc.meshes[meshIndex];
   for(const prim of mesh.primitives){
   if(prim.mode!==undefined&&prim.mode!==4)continue;
   const sourceMaterial=doc.materials[prim.material]||{};
   if(key==='spa' && /^treesline(?:\.|$)/i.test(sourceMaterial.name||''))continue;
   const a=prim.attributes,p=silverstoneAccessor(doc,bin,a.POSITION,false);
   const uv=a.TEXCOORD_0===undefined?null:silverstoneAccessor(doc,bin,a.TEXCOORD_0,false);
   const normal=a.NORMAL===undefined?null:silverstoneAccessor(doc,bin,a.NORMAL,false);
   const inds=prim.indices===undefined?null:silverstoneAccessor(doc,bin,prim.indices,true);
   if(key==='spa'&&spaTarmac.has(prim.material))addVenueContact(key,'road',p.array,inds?.array,1,true);
   if(key==='spa'&&/grass/i.test(sourceMaterial.name||''))addVenueContact(key,'grass',p.array,inds?.array,1,true);
   if(key==='spa'&&/^sand/i.test(sourceMaterial.name||''))addVenueContact(key,'gravel',p.array,inds?.array,1,true);
   if(key==='spa'&&spaKerbs.has(prim.material))addVenueContact(key,'kerb',p.array,inds?.array,1,true);
   if(key==='singapore'&&[29,182,183,184].includes(prim.material))addVenueContact(key,'road',p.array,inds?.array,2.1,true);
   if(key==='singapore'&&[185,186].includes(prim.material))addVenueContact(key,'kerb',p.array,inds?.array,2.1,true);
   if(inds&&inds.componentType===5125&&!uintIndices)throw new Error(key+' requires OES_element_index_uint');
   const mat=doc.materials[prim.material]||{},pbr=mat.pbrMetallicRoughness||{},ti=pbr.baseColorTexture;
   const texEntry=ti?doc.textures[ti.index]:null;
   const tarmac=key==='spa'?spaTarmac.has(prim.material):[29,182].includes(prim.material);
   const receivesShadow=key==='spa'?tarmac||spaKerbs.has(prim.material)||[7,12,16,17,40,41,47,61,62,64,76,82].includes(prim.material)||/grass/i.test(mat.name||''):
     [29,178,179,180,181,182,183,184,185,186,187].includes(prim.material);
   if(mirror&&inds)mirror.collect(prim.material,p.array,inds.array);
   const spaFoliage=key==='spa'&&/^(trees[12]_|bushes)/i.test(mat.name||'');
   // Foliage cards need depth writes after cutting away the transparent texels.
   const forceOpaque=!spaFoliage&&((key==='singapore'&&[29,178,182,183,184,185,186].includes(prim.material))||(!mat.alphaMode||mat.alphaMode==='OPAQUE'));
   draws.push({bounds:authoredBounds(doc.accessors[a.POSITION],key==='singapore'?2.1:1),pb:silverstoneBuffer(p.array,gl.ARRAY_BUFFER),nb:normal?silverstoneBuffer(normal.array,gl.ARRAY_BUFFER):null,ub:uv?silverstoneBuffer(uv.array,gl.ARRAY_BUFFER):null,ib:inds?silverstoneBuffer(inds.array,gl.ELEMENT_ARRAY_BUFFER):null,count:inds?inds.count:p.count,indexType:inds?(inds.componentType===5125?gl.UNSIGNED_INT:inds.componentType===5123?gl.UNSIGNED_SHORT:gl.UNSIGNED_BYTE):null,tex:texEntry?imageTex[texEntry.source]:white,useTex:!!texEntry,color:key==='singapore'&&tarmac?[.55,.57,.60,1]:(pbr.baseColorFactor||[1,1,1,1]),material:prim.material,tarmac,receivesShadow,originalGrass:key==='spa'&&/grass/i.test(mat.name||''),forceOpaque,cut:spaFoliage?.45:forceOpaque?0:(mat.alphaMode==='MASK'?(mat.alphaCutoff??.5):.001),blended:!spaFoliage&&!forceOpaque&&mat.alphaMode==='BLEND',twoSided:!!mat.doubleSided});
   }
   if(meshIndex%4===0)await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  if(key==='spa'){await prepareSpaField();await preparePreciseSpaTerrain();}
  await prepareVenueWallCollision(key);
  importedTracks[key]={draws,transform:key==='spa'?IMP_SPA_MODEL:IMP_SG_MODEL,mirror};
  console.info(key,'original GLB loaded, primitives',draws.length,'grid count',key==='spa'?SPA_SEMANTIC_META.grid.length:SINGAPORE_SEMANTIC_META.grid.length);
  action.innerHTML='SELECT '+key.toUpperCase()+' PREVIEW <b>→</b>';
  card.disabled=false;return importedTracks[key];
 })().catch(err=>{console.error('Imported track load failed:',err);card.disabled=false;card.dataset.loadError='';action.textContent='FAILED: '+err.message;throw err;}).finally(()=>{importedLoading[key]=null;});
 return importedLoading[key];
}

function visibleImportedBounds(vp,b){
 if(!b)return true;
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const a=axis, nx=vp[3]+sign*vp[a],ny=vp[7]+sign*vp[4+a],nz=vp[11]+sign*vp[8+a];
  const w=vp[15]+sign*vp[12+a];
  const norm=Math.hypot(nx,ny,nz);
  if(nx*b[0]+ny*b[1]+nz*b[2]+w < -b[3]*norm)return false;
 }
 return true;
}
function authoredBounds(acc,scale=1){
 if(!acc||!acc.min||!acc.max)return null;
 const a=acc.min,b=acc.max,cx=(a[0]+b[0])*.5*scale;
 const cy=-(a[2]+b[2])*.5*scale,cz=(a[1]+b[1])*.5*scale;
 const r=.5*Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])*scale+2;
 return [cx,cy,cz,r];
}

function renderImportedCircuit(key,vp,smokeDepth=false){
 const asset=importedTracks[key];if(!asset)return;
 gl.useProgram(importedProg);gl.uniformMatrix4fv(impLoc.vp,false,vp);gl.uniformMatrix4fv(impLoc.obj,false,asset.transform);gl.uniform3fv(impLoc.sun,sunDirection);gl.uniform1i(impLoc.tex,0);gl.activeTexture(gl.TEXTURE0);
 // The imported road program also runs in Singapore. Always clear any Spa
 // mirror state when starting another venue or when the mirror pass is absent.
 if(key!=='spa'||!spaMirror)gl.uniform1f(impLoc.mirrorActive,0);
 const enhanced=labOptions?.lighting&&(key==='spa'?spaLight:singaporeLight);
 const drawPart=d=>{
  if(enhanced){
   gl.uniform1i(impLoc.originalGrass,+d.originalGrass);
   gl.uniform1f(impLoc.road,+d.tarmac);
   if(cachedStencilBits>=2){
    // Transparent track decals preserve the receiver underneath.
    gl.stencilMask(d.blended?0:255);
    gl.stencilFunc(gl.ALWAYS,+d.receivesShadow,255);
   }
  }
  if(d.twoSided)gl.disable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE); // preserve authored winding under axis changes
  gl.uniform4fv(impLoc.color,d.color);gl.uniform1f(impLoc.cut,d.cut);gl.uniform1f(impLoc.opacity,1.);gl.uniform1f(impLoc.opaque,d.forceOpaque?1.:0.);
  gl.uniform1f(impLoc.has,d.useTex?1.:0.);gl.bindTexture(gl.TEXTURE_2D,sceneTarget.albedo(d.tex));
  gl.bindBuffer(gl.ARRAY_BUFFER,d.pb);gl.enableVertexAttribArray(impLoc.p);gl.vertexAttribPointer(impLoc.p,3,gl.FLOAT,false,0,0);
  if(d.ub){gl.bindBuffer(gl.ARRAY_BUFFER,d.ub);gl.enableVertexAttribArray(impLoc.uv);gl.vertexAttribPointer(impLoc.uv,2,gl.FLOAT,false,0,0);}else{gl.disableVertexAttribArray(impLoc.uv);gl.vertexAttrib2f(impLoc.uv,0,0);}
  if(d.nb){gl.bindBuffer(gl.ARRAY_BUFFER,d.nb);gl.enableVertexAttribArray(impLoc.n);gl.vertexAttribPointer(impLoc.n,3,gl.FLOAT,false,0,0);}else{gl.disableVertexAttribArray(impLoc.n);gl.vertexAttrib3f(impLoc.n,0,0,1);}
  if(d.ib){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,d.ib);gl.drawElements(gl.TRIANGLES,d.count,d.indexType,0);}else gl.drawArrays(gl.TRIANGLES,0,d.count);
 };
 gl.disable(gl.BLEND);gl.depthMask(true);
 gl.uniform1i(impLoc.smokeDepth,+smokeDepth);
 for(const d of asset.draws)if(!d.blended&&visibleImportedBounds(vp,d.bounds))drawPart(d);
 gl.uniform1i(impLoc.smokeDepth,0);
 // Transparent overlays use their own opacity and leave solid depth intact.
 if(smokeDepth)gl.colorMask(true,true,true,false);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
 for(const d of asset.draws)if(d.blended&&visibleImportedBounds(vp,d.bounds))drawPart(d);
 if(enhanced&&cachedStencilBits>=2)gl.stencilMask(255);
 gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.useProgram(prog);
}
function markedTrackGrid(track,index){
 const markers=track==='spa'?SPA_SEMANTIC_META.grid:SINGAPORE_SEMANTIC_META.grid;
 return markers.find(m=>m.index===index)||markers[0];
}
function markedTrackPose(track,index){
 const marker=markedTrackGrid(track,index),p=marker.position;
 if(track==='spa')return {x:p[0],z:p[2],heading:SPA_SEMANTIC_META.heading+Math.PI}; // Spa: face 180 degrees opposite the original model-grid heading.
 const heading=SINGAPORE_SEMANTIC_META.heading-2*Math.PI/9; // Singapore: another 20 degrees counterclockwise from v2.16.5.
 const retreat=index===0?1.0:0; // Singapore: move driver 2m forward from v2.16.6; NPC grid remains authored.
 return {x:p[0]-Math.cos(heading)*retreat,z:p[2]-Math.sin(heading)*retreat,heading};
}
function semanticTrackHeight(x,z){return selectedTrack==='spa'?spaPreciseHeightAt(x,z):(selectedTrack==='singapore'?singaporeGroundPose(x,z,0).y:0);}

function drainageLanes(positions){
 const bins=new Map(),step=20;
 const key=(x,z)=>x+z*1024;
 for(let i=0;i<circuit.center.length;i+=2){
  const pose=circuit.poseAt(i*circuit.step,circuit.line.at(i*circuit.step));
  const id=key(Math.floor(pose.x/step),Math.floor(pose.z/step));
  if(!bins.has(id))bins.set(id,[]);
  bins.get(id).push(pose);
 }
 const lanes=new Float32Array(positions.length/3);
 for(let i=0;i<lanes.length;i++){
  const x=positions[3*i],z=positions[3*i+1];
  const bx=Math.floor(x/step),bz=Math.floor(z/step);
  let nearest=step*step,lane=32;
  for(let j=bz-1;j<=bz+1;j++)for(let k=bx-1;k<=bx+1;k++){
   const segment=bins.get(key(k,j));
   if(!segment)continue;
   for(const point of segment){
    const dx=x-point.x,dz=z-point.z,d2=dx*dx+dz*dz;
    if(d2>=nearest)continue;
    nearest=d2;
    lane=dz*Math.cos(point.heading)-dx*Math.sin(point.heading);
   }
  }
  lanes[i]=lane;
 }
 return silverstoneBuffer(lanes,gl.ARRAY_BUFFER);
}
const silverstoneVs=`attribute float aLane;varying float vLane;
attribute vec3 aP;attribute vec2 aUV;attribute vec3 aN;
varying highp vec3 vTrackPosition;
varying vec3 vTrackNormal;
uniform mat4 uVP;uniform vec3 uSun;varying vec2 vUV;varying float vLit;varying float vRoadUp;
void main(){vec3 p=vec3(aP.x,-aP.z,aP.y);vec3 n=normalize(vec3(aN.x,-aN.z,aN.y));
 vTrackPosition=p;vLane=aLane;
 vTrackNormal=n;
 vRoadUp=abs(n.y);gl_Position=uVP*vec4(p,1.0);vUV=aUV;vLit=0.67+0.33*max(dot(n,normalize(uSun)),0.0);}`;
const silverstoneFs=`precision highp float;
uniform float uVelocityDepth;
varying highp vec3 vTrackPosition;
varying vec3 vTrackNormal;
varying float vLane;
uniform sampler2D uGrain;
uniform sampler2D uMirror;
uniform float uMirrorActive;
uniform vec4 uRoadPlane;
uniform mat4 uVP;
${lightFunctions}
varying vec2 vUV;varying float vLit;varying float vRoadUp;
uniform sampler2D uTex;uniform vec4 uColor;uniform float uCutoff;uniform float uUseTex;uniform float uSurfaceClass;
uniform sampler2D uGrass;uniform float uGrassOn;
vec2 groundOffset(vec2 cell){
 vec3 h=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.xx+h.yz)*h.zy);
}
vec4 groundSample(vec2 uv,vec2 a,vec2 b,vec2 c,vec3 w){
 return texture2D(uGrass,uv+a)*w.x+texture2D(uGrass,uv+b)*w.y+texture2D(uGrass,uv+c)*w.z;
}
void main(){vec4 c=uColor*(uUseTex>0.5?texture2D(uTex,vUV):vec4(1.0));
 if(c.a<uCutoff)discard;
 vec3 rgb=c.rgb*vLit;
 if(uHDR)rgb=c.rgb*(uSkyRGB+uSunRGB*max(0.,(vLit-.67)/.33));
 else if(uSurfaceClass>0.5&&uSurfaceClass<1.5)rgb=min(vec3(1.0),pow(max(rgb,vec3(0.0)),vec3(0.80))*1.08);
 else if(uSurfaceClass>1.5&&uSurfaceClass<2.5)rgb=min(vec3(1.0),pow(max(rgb,vec3(0.0)),vec3(0.88))*1.08);
 if(uSurfaceClass>.5&&uSurfaceClass<1.5)rgb=wetRoad(rgb,vRoadUp);
 if(uLighting.x>.5){
  vec3 p=vTrackPosition;
  vec3 n=normalize(vTrackNormal);
  vec3 view=normalize(uLightEye-p);
  float visibility=uLighting.y>.5?sunVisibility(p):1.;
  float direct=visibility*(1.-.82*uWeather.x);
  float facing=max(dot(n,uLightDir),0.);
  float sky=clamp(.52+.48*n.y,0.,1.);
  vec3 fill=mix(vec3(.09,.095,.11),vec3(.31,.39,.51),sky);
  fill*=mix(1.-.59*(1.-uWeather.x),1.,visibility);
  vec3 incident=fill+sunColor()*direct*facing*.79;
  if(uHDR){
   fill=uSkyRGB*mix(.38,1.,sky)*mix(.81,1.,visibility);
   incident=fill+uSunRGB*visibility*facing;
  }
  rgb=c.rgb*(uHDR?incident:sqrt(incident));
  if(uSurfaceClass>1.5&&uSurfaceClass<2.5){
   vec2 gp=p.xz;
   float gd=length(uLightEye-p);
   if(uGrassOn>.5){
    vec2 uv=gp*.36;
    vec2 lattice=vec2(uv.x-.57735*uv.y,1.1547*uv.y);
    vec2 cell=floor(lattice),f=fract(lattice);
    float upper=step(1.,f.x+f.y);
    vec2 a=groundOffset(cell+vec2(upper));
    vec2 b=groundOffset(cell+vec2(1.,0.));
    vec2 d=groundOffset(cell+vec2(0.,1.));
    vec3 w=vec3(abs(1.-f.x-f.y),mix(f.x,1.-f.y,upper),mix(f.y,1.-f.x,upper));
    w=w*w;
    w/=dot(w,vec3(1.));
    vec4 gA=groundSample(uv,a,b,d,w);
    float nearK=1.-smoothstep(12.,85.,gd);
    vec3 gn=n;
    if(nearK>.01){
     float e=1.5/1024.;
     float hx=groundSample(uv+vec2(e,0.),a,b,d,w).a-gA.a;
     float hz=groundSample(uv+vec2(0.,e),a,b,d,w).a-gA.a;
     gn=normalize(n+vec3(-hx,0.,-hz)*22.*nearK);
    }
    float ndl=dot(gn,uLightDir);
    float wrap=clamp((ndl+.32)/1.32,0.,1.);
    float fwd=pow(max(dot(-view,uLightDir),0.),4.);
    float graze=pow(1.-clamp(dot(n,view),0.,1.),5.);
    vec3 ginc=fill*(.912+.3*(gA.a-.206))+sunColor()*direct*(wrap*.79+fwd*.24*(1.-wrap*.5));
    if(uHDR)ginc=fill*(.912+.3*(gA.a-.206))+uSunRGB*visibility*(wrap+fwd*.24*(1.-wrap*.5));
    vec3 alb=gA.rgb;
    float al=dot(c.rgb,vec3(.30,.59,.11));
    alb*=mix(vec3(1.),c.rgb/max(al,.06),.30);
    float ao=mix(.42,1.05,smoothstep(.04,.55,gA.a));
    alb*=ao/(uHDR?.81:.577);
    float m1=texture2D(uGrain,gp*.0042).r;
    float m2=texture2D(uGrain,mat2(.8,.6,-.6,.8)*gp*.0011).g;
    alb*=1.+(m1-.5)*.36+(m2-.5)*.34;
    alb=mix(alb,vec3(dot(alb,vec3(.30,.59,.11))),.32)*vec3(.90,.88,.80);
    alb=mix(alb,vec3(dot(alb,vec3(.30,.59,.11))),.30*uWeather.y);
    alb*=mix(vec3(1.),vec3(.70,.74,.72),uWeather.y)*(1.-.12*uWeather.x);
    rgb=alb*(uHDR?ginc:sqrt(ginc))+vec3(.50,.64,.84)*graze*.11*(1.-.55*uWeather.y)*(1.-.5*uWeather.x);
   }else{
    float macro=texture2D(uGrain,gp*.0013).r;
    float mid=texture2D(uGrain,mat2(.8,.6,-.6,.8)*gp*.017).g;
    float fine=texture2D(uGrain,gp*.31).b;
    float micro=texture2D(uGrain,mat2(.6,-.8,.8,.6)*gp*1.7).r;
    float nearFade=1.-smoothstep(8.,70.,gd);
    float midFade=1.-smoothstep(40.,280.,gd);
    float lum=dot(c.rgb,vec3(.30,.59,.11));
    vec3 gbase=mix(c.rgb,vec3(lum),.52)*vec3(.86,.93,.74);
    gbase=pow(max(gbase,vec3(0.)),vec3(1.18));
    gbase*=mix(vec3(1.),vec3(.66,.71,.69),uWeather.y)*(1.-.12*uWeather.x);
    float gv=1.+(macro-.5)*.46+(mid-.5)*.50*midFade+(fine-.5)*.58*nearFade+(micro-.5)*.42*nearFade;
    rgb=gbase*gv*(uHDR?incident:sqrt(incident));
   }
  }
  if(uSurfaceClass>.5 && uSurfaceClass<1.5){
   vec2 uv=p.xz;
   vec4 grit=texture2D(uGrain,uv*.42);
   float macro=texture2D(uGrain,uv*.0018).r;
   float fleck=grit.r-.5;
   float value=dot(c.rgb,vec3(.22,.68,.10));
   vec3 base=mix(c.rgb,vec3(value),.77)*(uHDR?vec3(.85,.79,.72):vec3(.88,.92,.96));
   base*=.91+.13*macro+.4*fleck;
   float wet=uWeather.y;
   float pool=0.,film=0.,stone=0.;
   vec2 ripple=vec2(0.);
   if(wet>0.){
    vec2 basin=texture2D(uGrain,mat2(.8,.6,-.6,.8)*uv*.00044).gb-.5;
    vec2 q=mat2(.93,-.37,.37,.93)*uv+basin*3.3;
    vec4 wetPatch=texture2D(uGrain,q*.00135);
    vec4 edge=texture2D(uGrain,mat2(.6,.8,-.8,.6)*q*.0057+wetPatch.gb*.006);
    vec4 chips=texture2D(uGrain,uv*.0237+edge.gb*.004);
    vec4 pores=texture2D(uGrain,mat2(.72,-.69,.69,.72)*uv*.093);
    float hollows=.50+.32*basin.x+.30*(wetPatch.r-.5)+.22*(edge.b-.5)
                         +.14*(chips.r-.5)+.095*(pores.g-.5);
    float lane=abs(vLane+.32*basin.y+.16*(wetPatch.b-.5));
    float tracks=1.-smoothstep(.12,.68,abs(lane-.71));
    float drained=(.030*(1.-smoothstep(.6,2.6,lane))+.061*tracks)*(.55+wetPatch.a);
    float level=hollows+.31*wet-drained;
    pool=smoothstep(.624,.89,level);
    film=wet*(.69+.31*smoothstep(.38,.76,hollows)-drained);
    stone=(pores.a-.5)*.59+fleck*.93+(chips.a-.5)*.23;
    ripple=(chips.gb-.5)*.46+(pores.rb-.5)*.62+(grit.gb-.5)*.72;
    base*=1.+wet*((.5-macro)*.13+stone*.44*(1.-pool*.67));
   }
   float water=film*.39+pool*.61;
   vec3 normal=normalize(vec3(n.x,abs(n.y),n.z)+vec3(grit.g-.5,0.,grit.b-.5)*(.12-.084*water));
   vec3 ray=reflect(-view,normal);
   float ndv=clamp(dot(view,normal),0.,1.);
   float grazing=pow(1.-ndv,4.);
   float reflection=.012+.062*grazing;
   if(wet>0.){
    float fresnel=.02+.98*grazing*(1.-ndv);
    float gloss=clamp(.34*film+.65*pool+stone*wet*.45,0.,1.);
    reflection+=gloss*(.13+.55*fresnel+.27*(1.-ndv));
   }
   reflection*=uLighting.z;
   float vertical=smoothstep(-.025,.65,max(0.,ray.y));
   vec3 clear=mix(mix(vec3(.78,.86,.94),vec3(1.,.69,.45),uEvening),
                  mix(vec3(.085,.35,.67),vec3(.26,.34,.57),uEvening),pow(vertical,.54));
   vec3 storm=mix(vec3(.66,.72,.77),vec3(.22,.29,.38),vertical)*(1.-wet*.27);
   storm=mix(storm,mix(vec3(.74,.78,.84),vec3(.43,.49,.58),vertical),wet);
   vec3 env=uHDR?hdrSky(ray):mix(clear,storm,uWeather.x);
   if(uMirrorActive>.5){
    vec4 clip=uVP*vec4(p,1.);
    vec2 coord=.5+.5*clip.xy/clip.w;
    float slopeError=abs(dot(vec4(p,1.),uRoadPlane));
    float fade=(1.-smoothstep(.075,.48,slopeError))*(1.-smoothstep(25.,75.,length(uLightEye-p)));
    vec2 sampleUV=coord+ripple*vec2(.007,.024)*(1.-.53*pool);
    vec2 blur=vec2(1.02/512.,1.58/288.)*(1.55-.95*pool);
    vec2 a=blur*vec2(.924,.383),b=blur*vec2(-.383,.924);
    vec4 local=texture2D(uMirror,sampleUV)*.32+.17*(
       texture2D(uMirror,sampleUV+a)+texture2D(uMirror,sampleUV-a)+
       texture2D(uMirror,sampleUV+b)+texture2D(uMirror,sampleUV-b));
    env=env*(1.-local.a*fade)+local.rgb*fade;
   }
   reflection*=.84-.16*smoothstep(30.,110.,length(uLightEye-p));
   float paint=uHDR?smoothstep(.146,.498,value):smoothstep(.418,.734,value);
   vec3 diffuse=(uHDR?base:base*base)*incident*(1.-(.38*film+.25*pool)*(1.-.7*paint));
   diffuse+=(uHDR?uSkyRGB*.36:vec3(.54,.57,.59))*paint*wet;
   reflection*=1.-.77*paint*wet;
   float spec=pow(max(dot(ray,uLightDir),0.),10.+water*80.);
   if(uHDR)rgb=mix(diffuse,env,reflection)+visibility*spec*uSunRGB*(.024+water*.28*uLighting.z);
   else rgb=sqrt(mix(diffuse,env*env,reflection)+direct*spec*sunColor()*(.024+water*.28*uLighting.z));
  }
  rgb=air(rgb,p);
 }
 float alpha=uVelocityDepth>.5?1./(1.+uVelocityDepth*gl_FragCoord.w):1.;
 gl_FragColor=vec4(rgb,uSurfaceClass>2.5?c.a*0.30:alpha);}`;
const silverstoneProg=gl.createProgram();
gl.attachShader(silverstoneProg,shader(gl.VERTEX_SHADER,silverstoneVs));
gl.attachShader(silverstoneProg,shader(gl.FRAGMENT_SHADER,weatherFragment(silverstoneFs)));
gl.linkProgram(silverstoneProg);
if(!gl.getProgramParameter(silverstoneProg,gl.LINK_STATUS))throw new Error('Silverstone shader: '+gl.getProgramInfoLog(silverstoneProg));
const velocityDepth=gl.getUniformLocation(silverstoneProg,'uVelocityDepth');
const silverstoneLoc={lane:gl.getAttribLocation(silverstoneProg,'aLane'),p:gl.getAttribLocation(silverstoneProg,'aP'),uv:gl.getAttribLocation(silverstoneProg,'aUV'),n:gl.getAttribLocation(silverstoneProg,'aN'),vp:gl.getUniformLocation(silverstoneProg,'uVP'),sun:gl.getUniformLocation(silverstoneProg,'uSun'),tex:gl.getUniformLocation(silverstoneProg,'uTex'),color:gl.getUniformLocation(silverstoneProg,'uColor'),cutoff:gl.getUniformLocation(silverstoneProg,'uCutoff'),useTex:gl.getUniformLocation(silverstoneProg,'uUseTex'),surfaceClass:gl.getUniformLocation(silverstoneProg,'uSurfaceClass'),grass:gl.getUniformLocation(silverstoneProg,'uGrass'),grassOn:gl.getUniformLocation(silverstoneProg,'uGrassOn')};
const GRASS_UNIT=8;
let grassTexture=null;
if(gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)>GRASS_UNIT){
 (async()=>{
  try{
   const res=await fetch(new URL('./assets/grass/ground003_1k.png?v=seamless-height',import.meta.url));
   if(!res.ok)throw new Error('HTTP '+res.status);
   const bmp=await createImageBitmap(await res.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
   const prevUnit=gl.getParameter(gl.ACTIVE_TEXTURE);
   gl.activeTexture(gl.TEXTURE0+GRASS_UNIT);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   const tex=sceneTarget.uploadAlbedo(bmp,()=>{
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
   });
   bmp.close();
   gl.activeTexture(prevUnit);
   grassTexture=tex;
  }catch(err){console.warn('Grass texture unavailable, using procedural ground detail:',err);}
 })();
}
let silverstoneOriginalDraws=[];
let silverstoneOriginalTextures=[];
function silverstoneAccessor(glb,bin,accessorId,asIndex){
 const a=glb.accessors[accessorId],bv=glb.bufferViews[a.bufferView];
 const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
 const bytes={5121:1,5123:2,5125:4,5126:4}[a.componentType];
 if(!components||!bytes)throw new Error('Unsupported GLB accessor');
 const stride=bv.byteStride||bytes*components;
 const length=a.count*components;let out;
 const dv=new DataView(bin,bv.byteOffset||0,bv.byteLength);
 if(asIndex){out=a.componentType===5125?new Uint32Array(length):(a.componentType===5123?new Uint16Array(length):new Uint8Array(length));}
 else out=new Float32Array(length);
 for(let i=0;i<a.count;i++)for(let k=0;k<components;k++){
  const o=(a.byteOffset||0)+i*stride+k*bytes;
  const v=a.componentType===5126?dv.getFloat32(o,true):a.componentType===5125?dv.getUint32(o,true):a.componentType===5123?dv.getUint16(o,true):dv.getUint8(o);
  out[i*components+k]=v;
 }
 return {array:out,count:a.count,componentType:a.componentType};
}
function silverstoneBuffer(arr,target){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,arr,gl.STATIC_DRAW);return b;}
async function loadSilverstoneTrack(){
 try{
  const packed=await readPackedModel(SILVERSTONE_SOURCE_GLB_B64);
  const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  const dv=new DataView(bytes.buffer);if(dv.getUint32(0,true)!==0x46546c67)throw new Error('Invalid Silverstone GLB');
  const jsonLength=dv.getUint32(12,true),jsonText=new TextDecoder().decode(bytes.subarray(20,20+jsonLength));
  const doc=JSON.parse(jsonText);const binStart=20+jsonLength+8;
  const scene = doc.scenes[doc.scene ?? 0];
  for (const node of trackGeometry.nodes) {
   scene.nodes.push(doc.nodes.length);
   doc.nodes.push(node);
  }
  const buffers=bytes.buffer.slice(binStart,binStart+dv.getUint32(20+jsonLength,true));
  const opaqueWhite=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,opaqueWhite);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  silverstoneOriginalTextures=doc.images.map(()=>opaqueWhite);
  const sources=baseColorSources(doc);
  const texturePromises=doc.images.map(async(img,i)=>{
   if(!sources.has(i))return;
   try{const bv=doc.bufferViews[img.bufferView],slice=buffers.slice(bv.byteOffset||0,(bv.byteOffset||0)+bv.byteLength);
    const blob=new Blob([slice],{type:img.mimeType||'image/png'});// glTF alphaMode OPAQUE means sampled RGB must survive even when the source PNG
    // createImageBitmap premultiplication can turn healthy grey pixels near black.
    const bitmap=await createImageBitmap(blob,{premultiplyAlpha:'none'});
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    const tex=sceneTarget.uploadAlbedo(bitmap,()=>{
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    });
    bitmap.close();
    silverstoneOriginalTextures[i]=tex;
   }catch(e){console.warn('Silverstone texture skipped',i,e);}
  });
  const result=[];
  for(const mesh of doc.meshes)for(const prim of mesh.primitives){
   if(prim.mode!==undefined&&prim.mode!==4)continue;
   const attrs=prim.attributes,p=silverstoneAccessor(doc,buffers,attrs.POSITION,false),uv=attrs.TEXCOORD_0!==undefined?silverstoneAccessor(doc,buffers,attrs.TEXCOORD_0,false):null;
   const normal=attrs.NORMAL!==undefined?silverstoneAccessor(doc,buffers,attrs.NORMAL,false):null;
   const indices=silverstoneAccessor(doc,buffers,prim.indices,true);
   labMirror?.collect(prim.material,p.array,indices.array);
   const grassSurface=[54,57,58].includes(prim.material);
   if(grassSurface)addVenueContact('silverstone','grass',p.array,indices.array,1,true);
   if(prim.material===32)addVenueContact('silverstone','gravel',p.array,indices.array,1,true);
   if(prim.material===52)addVenueContact('silverstone','pitlane',p.array,indices.array,1,true);
   if(prim.material===55)addVenueContact('silverstone','road',p.array,indices.array,1,true);
   if([44,56].includes(prim.material))addVenueContact('silverstone','kerb',p.array,indices.array,1,true);
   if(indices.componentType===5125&&!uintIndices)throw new Error('Browser requires OES_element_index_uint to draw original Silverstone geometry');
   const material=doc.materials[prim.material]||{},pbr=material.pbrMetallicRoughness||{},texInfo=pbr.baseColorTexture;
   const texEntry=texInfo?doc.textures[texInfo.index]:null;
   result.push({receivesCarShadow:[4,5,6,30,32,44,52,53,54,55,56,57,58,59].includes(prim.material),
    lane:prim.material===55?drainageLanes(p.array):null,
    bounds:authoredBounds(doc.accessors[attrs.POSITION]),p:silverstoneBuffer(p.array,gl.ARRAY_BUFFER),uv:uv?silverstoneBuffer(uv.array,gl.ARRAY_BUFFER):null,n:normal?silverstoneBuffer(normal.array,gl.ARRAY_BUFFER):null,
    index:silverstoneBuffer(indices.array,gl.ELEMENT_ARRAY_BUFFER),indexType:indices.componentType,count:indices.count,material,
    color:pbr.baseColorFactor||[1,1,1,1],image:texEntry?texEntry.source:-1,doubleSided:!!material.doubleSided,
    surfaceClass:[4,5,6,53].includes(prim.material)?3:([52,55].includes(prim.material)?1:(grassSurface?2:0))});
  }
  silverstoneOriginalDraws=result;
  await loadSilverstoneTerrain();
  await prepareVenueWallCollision('silverstone');
  silverstoneTrackBuffers=makeMeshBuffers(new Float32Array(0),new Float32Array(0));
  if(selectedTrack==='silverstone')trackBuffers=silverstoneTrackBuffers;
  const button=document.getElementById('selectSilverstoneTrack');if(button){button.disabled=false;const action=button.querySelector('.mode-action');if(action)action.innerHTML='SELECT SILVERSTONE 2024 <b>→</b>';}
  const qualifyingButton=document.getElementById('grandPrixSilverstoneMode');
  if(qualifyingButton){qualifyingButton.disabled=false;qualifyingButton.querySelector('.mode-action').textContent='CHOOSE TEAM →';}

  await Promise.allSettled(texturePromises);
 }catch(err){console.error('Could not load original Silverstone GLB:',err);const footer=document.querySelector('#trackScreen .mode-footer');if(footer)footer.textContent='SILVERSTONE LOAD FAILED · '+err.message;const button=document.getElementById('grandPrixSilverstoneMode');if(button)button.querySelector('.mode-action').textContent='TRACK LOAD FAILED';}
}
function renderOriginalSilverstone(vp){
 if(!silverstoneOriginalDraws.length)return;
 gl.useProgram(silverstoneProg);gl.uniformMatrix4fv(silverstoneLoc.vp,false,vp);
 gl.uniform3fv(silverstoneLoc.sun,sunDirection);gl.uniform1i(silverstoneLoc.tex,0);gl.activeTexture(gl.TEXTURE0);
 gl.uniform1f(silverstoneLoc.grassOn,grassTexture?1:0);
 if(grassTexture){gl.uniform1i(silverstoneLoc.grass,GRASS_UNIT);gl.activeTexture(gl.TEXTURE0+GRASS_UNIT);gl.bindTexture(gl.TEXTURE_2D,sceneTarget.albedo(grassTexture));gl.activeTexture(gl.TEXTURE0);}
 // Importantly, source textures are decoded WITHOUT alpha premultiplication;
 function drawTrackPart(d){
  if(labOptions?.lighting && cachedStencilBits>=2){
   gl.stencilFunc(gl.ALWAYS,d.receivesCarShadow?1:0,255);
  }
  if(d.doubleSided)gl.disable(gl.CULL_FACE);else gl.enable(gl.CULL_FACE);
  gl.uniform4fv(silverstoneLoc.color,d.color);
  gl.uniform1f(silverstoneLoc.cutoff,(d.material.alphaMode==='MASK')?(d.material.alphaCutoff||.5):0.002);
  gl.uniform1f(silverstoneLoc.useTex,d.image>=0?1:0);
  gl.uniform1f(silverstoneLoc.surfaceClass,d.surfaceClass);
  if(d.lane){
   gl.bindBuffer(gl.ARRAY_BUFFER,d.lane);
   gl.enableVertexAttribArray(silverstoneLoc.lane);
   gl.vertexAttribPointer(silverstoneLoc.lane,1,gl.FLOAT,false,0,0);
  }else{
   gl.disableVertexAttribArray(silverstoneLoc.lane);
   gl.vertexAttrib1f(silverstoneLoc.lane,32);
  }
  gl.bindTexture(gl.TEXTURE_2D,sceneTarget.albedo(d.image>=0?silverstoneOriginalTextures[d.image]:null));
  gl.bindBuffer(gl.ARRAY_BUFFER,d.p);gl.enableVertexAttribArray(silverstoneLoc.p);gl.vertexAttribPointer(silverstoneLoc.p,3,gl.FLOAT,false,0,0);
  if(d.uv){gl.bindBuffer(gl.ARRAY_BUFFER,d.uv);gl.enableVertexAttribArray(silverstoneLoc.uv);gl.vertexAttribPointer(silverstoneLoc.uv,2,gl.FLOAT,false,0,0);}else{gl.disableVertexAttribArray(silverstoneLoc.uv);gl.vertexAttrib2f(silverstoneLoc.uv,0,0);}
  if(d.n){gl.bindBuffer(gl.ARRAY_BUFFER,d.n);gl.enableVertexAttribArray(silverstoneLoc.n);gl.vertexAttribPointer(silverstoneLoc.n,3,gl.FLOAT,false,0,0);}else{gl.disableVertexAttribArray(silverstoneLoc.n);gl.vertexAttrib3f(silverstoneLoc.n,0,1,0);}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,d.index);gl.drawElements(gl.TRIANGLES,d.count,d.indexType,0);
 }
 gl.disable(gl.BLEND);gl.depthMask(true);
 for(const d of silverstoneOriginalDraws){if(d.surfaceClass!==3&&visibleImportedBounds(vp,d.bounds))drawTrackPart(d);}
 gl.colorMask(true,true,true,false);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 gl.depthMask(false);gl.stencilMask(0);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-1.5,-1.5);
 for(const d of silverstoneOriginalDraws){if(d.surfaceClass===3&&visibleImportedBounds(vp,d.bounds))drawTrackPart(d);}
 gl.disable(gl.POLYGON_OFFSET_FILL);gl.stencilMask(255);gl.depthMask(true);gl.disable(gl.BLEND);
 gl.disable(gl.CULL_FACE);gl.useProgram(prog);
 gl.colorMask(true,true,true,true);
}
function buildShanghaiWallColliders(pos){
 const cell=SHANGHAI_COLLIDER_CELL,grid=new Map(),dedup=new Set();let count=0;
 const key=(ix,iz)=>ix+','+iz;
 function register(ax,az,bx,bz,low,high){
  let x0=ax,z0=az,x1=bx,z1=bz;
  if(x1<x0||(x1===x0&&z1<z0)){[x0,x1]=[x1,x0];[z0,z1]=[z1,z0];}
  const signature=[x0,z0,x1,z1].map(v=>Math.round(v*2)).join(',');
  if(dedup.has(signature))return;dedup.add(signature);
  const seg=[ax,az,bx,bz,low,high];
  for(let ix=Math.floor((Math.min(ax,bx)-1.3)/cell);ix<=Math.floor((Math.max(ax,bx)+1.3)/cell);ix++)
   for(let iz=Math.floor((Math.min(az,bz)-1.3)/cell);iz<=Math.floor((Math.max(az,bz)+1.3)/cell);iz++){
    const k=key(ix,iz);let bucket=grid.get(k);if(!bucket){bucket=[];grid.set(k,bucket);}bucket.push(seg);
   }
  count++;
 }
 for(let i=0;i+8<pos.length;i+=9){
  const ax=pos[i],ay=pos[i+1],az=pos[i+2],bx=pos[i+3],by=pos[i+4],bz=pos[i+5],cx=pos[i+6],cy=pos[i+7],cz=pos[i+8];
  const height=Math.max(ay,by,cy)-Math.min(ay,by,cy);
  if(height<.64||height>4.8)continue;
  const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,mag=Math.hypot(nx,ny,nz);
  if(mag<.02||Math.abs(ny)/mag>.28)continue; // vertical surfaces only
  const vertices=[[ax,ay,az],[bx,by,bz],[cx,cy,cz]];
  let best=null,bestLen=0;
  for(let a=0;a<3;a++)for(let b=a+1;b<3;b++){
   const A=vertices[a],B=vertices[b],h=Math.hypot(B[0]-A[0],B[2]-A[2]);
   if(Math.abs(A[1]-B[1])<.22&&h>.55&&h<14&&h>bestLen){best=[A,B];bestLen=h;}
  }
  if(!best)continue;
  const lo=Math.min(ay,by,cy),hi=Math.max(ay,by,cy);
  if(lo>7.5||hi<-.8)continue;
  register(best[0][0],best[0][2],best[1][0],best[1][2],lo,hi);
 }
 shanghaiWallGrid=grid;shanghaiColliderCount=count;
 console.info('Shanghai visible mesh barrier colliders:',count,'spatial cells:',grid.size);
}
function shanghaiWallHit(x0,z0,x1,z1){
 if(!shanghaiWallGrid)return false;
 const cell=SHANGHAI_COLLIDER_CELL,limit=1.0,checked=new Set();
 const midX=(x0+x1)*.5,midZ=(z0+z1)*.5;
 const lowX=Math.min(x0,x1,midX)-limit,highX=Math.max(x0,x1,midX)+limit;
 const lowZ=Math.min(z0,z1,midZ)-limit,highZ=Math.max(z0,z1,midZ)+limit;
 const groundY=shanghaiHeightAt(x1,z1);
 for(let ix=Math.floor(lowX/cell);ix<=Math.floor(highX/cell);ix++)for(let iz=Math.floor(lowZ/cell);iz<=Math.floor(highZ/cell);iz++){
  const bucket=shanghaiWallGrid.get(ix+','+iz);if(!bucket)continue;
  for(const wall of bucket){if(checked.has(wall))continue;checked.add(wall);
   if(groundY+1.0<wall[4]||groundY>wall[5]+.45)continue;
   const [ax,az,bx,bz]=wall;
   const ux=x1-x0,uz=z1-z0,vx=bx-ax,vz=bz-az,wx=x0-ax,wz=z0-az;
   const A=ux*ux+uz*uz,B=ux*vx+uz*vz,C=vx*vx+vz*vz,D=ux*wx+uz*wz,E=vx*wx+vz*wz;
   let sn=0,tn=0,den=A*C-B*B;
   if(den>1e-8){sn=Math.max(0,Math.min(1,(B*E-C*D)/den));}
   tn=C>1e-8?Math.max(0,Math.min(1,(B*sn+E)/C)):0;
   sn=A>1e-8?Math.max(0,Math.min(1,(B*tn-D)/A)):0;
   const dx=wx+sn*ux-tn*vx,dz=wz+sn*uz-tn*vz;
   if(dx*dx+dz*dz<limit*limit)return true;
  }
 }
 return false;
}
async function loadShanghaiTrack(){
 try{
  if(typeof DecompressionStream==='undefined')throw new Error('This browser lacks DEFLATE support.');
  const raw=atob(SHANGHAI_TRACK_DEFLATE_B64),zip=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)zip[i]=raw.charCodeAt(i);
  const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('deflate'));
  const full=await new Response(stream).arrayBuffer(),dv=new DataView(full),n=dv.getUint32(0,true);
  if(!n||n%3!==0||full.byteLength!==4+n*8)throw new Error('Shanghai track mesh payload is invalid.');
  const positions=new Float32Array(full,4,n),colors=new Float32Array(full,4+n*4,n);
  const markerBlue=[0.14117648,0.33333334,0.5921569];
  const cleanPositions=new Float32Array(n),cleanColors=new Float32Array(n);let write=0,hiddenGridMarkerTriangles=0;
  for(let k=0;k+8<n;k+=9){
   let isMarker=true;
   for(let v=0;v<3&&isMarker;v++)for(let c=0;c<3;c++)if(Math.abs(colors[k+v*3+c]-markerBlue[c])>0.008){isMarker=false;break;}
   if(isMarker){hiddenGridMarkerTriangles++;continue;}
   cleanPositions.set(positions.subarray(k,k+9),write);cleanColors.set(colors.subarray(k,k+9),write);write+=9;
  }
  buildShanghaiWallColliders(cleanPositions.subarray(0,write));
  buildShanghaiGroundShadowReceiver(cleanPositions.subarray(0,write));
  buildShanghaiBuildingShadowCaster(cleanPositions.subarray(0,write));
  shanghaiTrackBuffers=makeMeshBuffers(cleanPositions.subarray(0,write),cleanColors.subarray(0,write));
  if(selectedTrack==='shanghai')trackBuffers=shanghaiTrackBuffers;
  const button=document.getElementById('selectShanghaiTrack');
  if(button){button.disabled=false;const action=button.querySelector('.mode-action');if(action)action.innerHTML='SELECT SHANGHAI <b>→</b>';}
  const footer=document.querySelector('#trackScreen .mode-footer');
  if(footer)footer.textContent='';
 }catch(err){
  console.error('Could not load Shanghai circuit:',err);
  const button=document.getElementById('selectShanghaiTrack');if(button){button.disabled=true;const action=button.querySelector('.mode-action');if(action)action.textContent='SHANGHAI FAILED TO LOAD';}
  const footer=document.querySelector('#trackScreen .mode-footer');if(footer)footer.textContent='SHANGHAI MODEL FAILED TO LOAD · '+err.message;
 }
}

let selectedTrack='oval';
let shanghaiTrackBuffers=null;
let trackBuffers=ovalTrackBuffers;
const carBuffers=makeMeshBuffers(carPositions,carColors);
function makeWheelMesh(){
 const p=[],c=[];
 const tire=[.028,.033,.039], tread=[.075,.083,.09], rim=[.51,.59,.63],rimLight=[.72,.78,.80],hub=[.06,.76,.83],hubDark=[.06,.22,.25];
 function t(a,b,d,col){for(const v of [a,b,d]){p.push(v[0],v[1],v[2]);c.push(col[0],col[1],col[2]);}}
 function q(a,b,d,e,col){t(a,b,d,col);t(a,d,e,col);}
 function point(r,a,z){return [r*Math.cos(a),r*Math.sin(a),z];}
 const prof=[[.17,.154],[.225,.154],[.278,.138],[.316,.116],[.337,.078],[.337,-.078],[.316,-.116],[.278,-.138],[.225,-.154],[.17,-.154]];
 const seg=40;
 for(let k=0;k<prof.length;k++){
   const n=(k+1)%prof.length, [r0,z0]=prof[k], [r1,z1]=prof[n];
   const col=(k>=3&&k<=5)?tire:(k===1||k===7?tread:tire);
   for(let i=0;i<seg;i++){
     const a=2*Math.PI*i/seg,b=2*Math.PI*(i+1)/seg;
     q(point(r0,a,z0),point(r0,b,z0),point(r1,b,z1),point(r1,a,z1),col);
   }
 }
 for(let i=0;i<32;i++){
   const a=2*Math.PI*i/32, b=a+.018;
   q(point(.338,a,-.064),point(.338,b,-.064),point(.338,b,.064),point(.338,a,.064),tread);
 }
 for(const side of [-1,1]){
   const z=side*.157, inner=.066, outer=.188;
   for(let i=0;i<seg;i++){
     const a=2*Math.PI*i/seg,b=2*Math.PI*(i+1)/seg;
     q(point(inner,a,z),point(outer,a,z),point(outer,b,z),point(inner,b,z),i%4===0?rimLight:rim);
   }
   for(let i=0;i<8;i++){
     const a=2*Math.PI*i/8+.05, r0=.055,r1=.169, half=.012,zs=side*.160;
     const ux=Math.cos(a),uy=Math.sin(a),px=-uy*half,py=ux*half;
     const v0=[r0*ux+px,r0*uy+py,zs],v1=[r1*ux+px,r1*uy+py,zs];
     const v2=[r1*ux-px,r1*uy-py,zs],v3=[r0*ux-px,r0*uy-py,zs];
     q(v0,v1,v2,v3,i%2===0?rimLight:rim);
   }
   for(let i=0;i<seg;i++){
     const a=2*Math.PI*i/seg,b=2*Math.PI*(i+1)/seg;
     t([0,0,z+side*.0005],point(.055,a,z+side*.0005),point(.055,b,z+side*.0005),hubDark);
     t([0,0,z+side*.001],point(.027,a,z+side*.001),point(.027,b,z+side*.001),hub);
   }
 }
 return makeMeshBuffers(new Float32Array(p),new Float32Array(c));
}
const wheelBuffers=makeWheelMesh();
function bindMesh(m){gl.bindBuffer(gl.ARRAY_BUFFER,m.pb);gl.enableVertexAttribArray(locPos);gl.vertexAttribPointer(locPos,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,m.cb);gl.enableVertexAttribArray(locCol);gl.vertexAttribPointer(locCol,3,gl.FLOAT,false,0,0)}

async function loadCustomCar(){
 const status=document.getElementById('modelStatus');
 try{
   if(!uintIndices)throw new Error('This browser lacks 32-bit WebGL index support. Please use a current Chrome or Edge.');
   if(typeof DecompressionStream==='undefined')throw new Error('This browser lacks built-in DEFLATE support. Please use a current Chrome or Edge.');
   const zipped=await readPackedModel(USER_CAR_GLB_DEFLATE_B64);
   const stream=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('deflate'));
   userCarAsset=await loadSplitCar(gl,await new Response(stream).arrayBuffer(),'mclaren','MCL40',configureCarTexture);
   userCarAsset.wheelAxes[5]=[-1,0,0];
   status.textContent='McLAREN MCL40 READY';status.style.color='#8be2a1';
 }catch(e){status.textContent='MODEL LOAD FAILED · DEFAULT CAR';status.style.color='#ffb2a4';console.error('Could not load embedded custom car model:',e);}
}
let activeCarSuspension=null;
const ferrariUvMode=1;
const orderedCarBatches=new WeakMap();
const alphaOrder=batch=>batch.alphaMode==='BLEND'?2:batch.alphaMode==='MASK'?1:0;
function drawSingleCarAt(viewProj,asset,x,y,z,heading,spin=0,steer=0,car=labMode?grandPrix?.player:playerReceiver,studioScale=0){
 if(!asset||(!asset.batch&&!asset.batches))return false;
 gl.useProgram(carProg);
 gl.uniform4f(driverFitLoc,0,0,0,1);
 gl.uniform1f(carScaleLoc,studioScale||raceCarScale(asset.team));
 gl.uniform1i(studioLoc,studioScale>0);
 gl.uniform1i(partSkyLoc,(labMode?labOptions:preferences).reflections);
 if(!studioScale)carShadows?.bind(car,labOptions?.lighting && labOptions.selfShadow);
 gl.uniform3fv(carLoc.sun,sunDirection);gl.uniformMatrix4fv(carLoc.vp,false,viewProj);gl.uniform3f(carLoc.position,x,y,z);gl.uniform1f(carLoc.heading,heading);gl.uniform3f(carLoc.camera,activeCarCameraPosition[0],activeCarCameraPosition[1],activeCarCameraPosition[2]);gl.uniform1f(carLoc.gloss,(asset.team==='redbull'||asset.modelName==='RB22')?0.28:0.0);gl.uniform1f(carLoc.spin,0);gl.uniform1f(carLoc.steer,0);gl.uniform1f(carLoc.group,0);gl.uniform3f(carLoc.center,0,0,0);gl.uniform1f(carLoc.front,0);
 const suspensionSign=asset.team==='redbull'||asset.team==='mclaren'?1:-1; // Ferrari/Mercedes/etc are modelled facing -X.
 gl.uniform1f(carLoc.bodyRoll,activeCarSuspension?activeCarSuspension.roll*suspensionSign:0);
 gl.uniform1f(carLoc.bodyPitch,activeCarSuspension?activeCarSuspension.pitch*suspensionSign:0);
 gl.uniform1f(carLoc.wheelLift,0);
 gl.uniform1f(carLoc.uvFlipMode,asset.team==='ferrari'?ferrariUvMode:0);gl.uniform1i(carLoc.texture,0);gl.activeTexture(gl.TEXTURE0);
  const drawBatch=(batch,tex)=>{
    const group=batch.group||0,center=asset.wheelCenters?.[group]||[0,0,0];
    gl.uniform3fv(carLoc.axis,asset.wheelAxes?.[group]||[0,0,1]);gl.uniform1f(carLoc.group,group);gl.uniform3fv(carLoc.center,center);gl.uniform1f(carLoc.front,group===1||group===2?1:0);
    const angle=wheelAngle(car,group,spin);
    gl.uniform1f(carLoc.spin,group===5?steeringAngle(steer):((asset.team==='redbull'||asset.team==='mclaren')?-angle:angle));gl.uniform1f(carLoc.steer,steer);
    gl.uniform1f(carLoc.wheelLift,activeCarSuspension&&group>=1&&group<=4?activeCarSuspension.wheels[group-1]*.45:0);
    const alphaMode=batch.alphaMode==='BLEND'?2:(batch.alphaMode==='MASK'?1:0);gl.uniform1f(carLoc.alphaMode,alphaMode);gl.uniform1f(carLoc.alphaCutoff,batch.alphaCutoff==null?0.5:batch.alphaCutoff);const factor=batch.baseColorFactor||[1,1,1,1];gl.uniform4f(carLoc.baseColor,factor[0],factor[1],factor[2],factor[3]);if(alphaMode===2){gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);gl.depthMask(false);}else{gl.disable(gl.BLEND);gl.depthMask(true);}
    gl.bindTexture(gl.TEXTURE_2D,tex||asset.tex);
   bindCarSurface(batch);
   gl.bindBuffer(gl.ARRAY_BUFFER,batch.pb);gl.enableVertexAttribArray(carLoc.pos);gl.vertexAttribPointer(carLoc.pos,3,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,batch.nb);gl.enableVertexAttribArray(carLoc.normal);gl.vertexAttribPointer(carLoc.normal,3,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,batch.uvb);gl.enableVertexAttribArray(carLoc.uv);gl.vertexAttribPointer(carLoc.uv,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,batch.ib);gl.drawElements(gl.TRIANGLES,batch.count,gl.UNSIGNED_INT,0);if(alphaMode===2){gl.depthMask(true);gl.disable(gl.BLEND);}
 };
  if(asset.batches){
   let ordered=orderedCarBatches.get(asset);
   if(!ordered){
     ordered=asset.batches.slice().sort((a,b)=>alphaOrder(a)-alphaOrder(b));
     orderedCarBatches.set(asset,ordered);
   }
   for(const batch of ordered)drawBatch(batch,batch.tex);
 }
 else drawBatch(asset.batch,asset.tex);
  if(sharedRaceDriver&&asset.team){
    const player=car===playerReceiver||car===grandPrix?.player;
    const near=player||studioScale||Math.hypot(x-activeCarCameraPosition[0],z-activeCarCameraPosition[2])<28;
    if(near){
      const fit=asset.driverMount??(asset.driverMount=driverFit(asset.team,asset));
      const batch=sharedRaceDriver(fit.animated?-steeringAngle(steer):0,player&&!studioScale&&cameraMode==='cockpit');
      const axes=[fit.sign,1,fit.sign];
      const offset=fit.pivot.map((v,i)=>v-rb22SteeringCenter[i]*fit.scale*axes[i]);
      gl.uniform4f(driverFitLoc,...offset,fit.scale*fit.sign);
      gl.uniform4fv(surfaceLoc,[.62,0,.16,0]);
      drawBatch(batch,batch.tex);
      gl.uniform4f(driverFitLoc,0,0,0,1);
    }
  }
    gl.depthMask(true);gl.disable(gl.BLEND);
 gl.useProgram(prog);return true;
}
function originalKerbWheelSample(wx,wz,chassisIndex,worldSpeed){
 if(selectedTrack!=='shanghai')return 0;
 let best=1e20,segment=-1,tAlong=0,side=0,dist=0;
 for(let k=-9;k<=9;k++){
   const i=(chassisIndex+k+SHANGHAI_SAMPLE_COUNT)%SHANGHAI_SAMPLE_COUNT;
   const j=(i+1)%SHANGHAI_SAMPLE_COUNT,o=i*SHANGHAI_ROUTE_STRIDE,q=j*SHANGHAI_ROUTE_STRIDE;
   const ax=SHANGHAI_ROUTE[o],az=SHANGHAI_ROUTE[o+1],dx=SHANGHAI_ROUTE[q]-ax,dz=SHANGHAI_ROUTE[q+1]-az;
   const den=Math.max(1e-5,dx*dx+dz*dz),t=Math.max(0,Math.min(1,((wx-ax)*dx+(wz-az)*dz)/den));
   const xx=ax+dx*t,zz=az+dz*t,ex=wx-xx,ez=wz-zz,d2=ex*ex+ez*ez;
   if(d2<best){
     best=d2;segment=i;tAlong=t;
     const heading=SHANGHAI_ROUTE[o+3]+Math.PI;
     side=(ex*(-Math.sin(heading))+ez*Math.cos(heading))>=0?1:0;
     dist=Math.sqrt(d2);
   }
 }
 if(segment<0||dist<3.7||dist>9.5)return 0;
 const i1=(segment+1)%SHANGHAI_SAMPLE_COUNT;
 const a=SHANGHAI_KERB_BYTES[segment*2+side],b=SHANGHAI_KERB_BYTES[i1*2+side];
 if(!a&&!b)return 0;
 const presence=(a?1:0)*(1-tAlong)+(b?1:0)*tAlong;
 const kerbOffset=((a||b)-1)/50+4.0;
 const across=Math.abs(dist-kerbOffset);
 const profile=Math.exp(-Math.pow(across/.70,4));
 if(profile<0.005)return 0;
 const pace=Math.min(1,Math.abs(worldSpeed)/25);
 const stripes=0.006*Math.sin(2*Math.PI*(segment+tAlong)/2.2);
 return Math.max(0,(0.046+stripes*pace)*profile*presence);
}
function makeKerbSuspension(){return {heave:0,heaveV:0,roll:0,rollV:0,pitch:0,pitchV:0,wheels:[0,0,0,0],active:false};}
const playerKerbSusp=makeKerbSuspension(),npcKerbSusp=makeKerbSuspension();
function clearKerbSuspension(st){st.heave=st.heaveV=st.roll=st.rollV=st.pitch=st.pitchV=0;st.active=false;st.wheels.fill(0);}
const wheelOffsets=[[1.30,-.67],[1.30,.67],[-1.70,-.67],[-1.70,.67]];
function updateKerbSuspension(st,x,z,heading,motionKmh,dt){
 if(!['shanghai','silverstone','singapore'].includes(selectedTrack)){clearKerbSuspension(st);return;}
 const chassisIndex=selectedTrack==='shanghai'?shanghaiNearest(x,z).index:0;
 const cosine=Math.cos(heading),sine=Math.sin(heading);
 const offsets=wheelOffsets;
 let total=0;
 for(let k=0;k<4;k++){
   const ox=offsets[k][0],oz=offsets[k][1],wx=x+cosine*ox-sine*oz,wz=z+sine*ox+cosine*oz;
   let target;
   if(selectedTrack==='shanghai')target=originalKerbWheelSample(wx,wz,chassisIndex,motionKmh/3.6);
   else{
    const contact=venueContactAt(selectedTrack,'kerb',wx,wz,rideTargetY(wx,wz));
    const pace=Math.min(1,Math.abs(motionKmh)/90);
    target=contact===null?0:.046+.009*pace*Math.sin((wx+wz)*2*Math.PI/.65);
    if(selectedTrack==='silverstone'&&contact===null&&venueContactAt('silverstone','gravel',wx,wz)!==null&&getSurfaceAt(wx,wz)==='GRAVEL'){
     const roughness=.045+.028*Math.sin(1.9*wx+.73*wz)+.016*Math.sin(1.31*wz-2.7*wx);
     target=roughness*Math.min(1,Math.abs(motionKmh)/35);
    }
   }
   const travelAlpha=1-Math.exp(-Math.min(dt,.05)*29);
   st.wheels[k]+=(target-st.wheels[k])*travelAlpha;
   total+=st.wheels[k];
 }
 const front=(st.wheels[0]+st.wheels[1])*.5,rear=(st.wheels[2]+st.wheels[3])*.5;
 const left=(st.wheels[0]+st.wheels[2])*.5,right=(st.wheels[1]+st.wheels[3])*.5;
 const heaveTarget=total*.25*.66;
 const rollTarget=Math.max(-.07,Math.min(.07,1.6*(left-right)/1.34));
 const pitchTarget=Math.max(-.045,Math.min(.045,1.45*(front-rear)/3.0));
 const dtSafe=Math.min(dt,.04),w=19,damping=1.0;
 function damp(value,velocity,target){velocity+=(w*w*(target-value)-2*damping*w*velocity)*dtSafe;value+=velocity*dtSafe;return [value,velocity];}
 [st.heave,st.heaveV]=damp(st.heave,st.heaveV,heaveTarget);
 [st.roll,st.rollV]=damp(st.roll,st.rollV,rollTarget);
 [st.pitch,st.pitchV]=damp(st.pitch,st.pitchV,pitchTarget);
 st.active=total>.010;
}
function trackGroundY(x,z){return selectedTrack==='shanghai'?shanghaiHeightAt(x,z):(selectedTrack==='silverstone'?silverstoneField(x,z,false):((selectedTrack==='spa'||selectedTrack==='singapore')?semanticTrackHeight(x,z):0));}
let playerRideY=0,npcRideY=0,previousRidePX=0,previousRidePZ=0,previousRideNX=0,previousRideNZ=0;
function rideTargetY(x,z){
 if(selectedTrack==='silverstone')return silverstoneField(x,z,false);
  if(selectedTrack==='spa'||selectedTrack==='singapore')return semanticTrackHeight(x,z);
 if(selectedTrack!=='shanghai')return 0;
  return shanghaiHeightAt(x,z);
}
const playerSpaRideFilter=makeSpaRideFilter(),npcSpaRideFilter=makeSpaRideFilter();
const playerRoadFeedback={heave:0,pitch:0,roll:0};
let brakeDive=0;
const singaporeRoadAngles={pitch:0,roll:0};
const playerVisualSuspension={heave:0,pitch:0,roll:0,wheels:playerKerbSusp.wheels,active:false};
function resetRoadFeedback(){
 playerVisualSuspension.heave=playerVisualSuspension.pitch=playerVisualSuspension.roll=0;
 playerVisualSuspension.active=false;
 brakeDive=0;singaporeRoadAngles.pitch=singaporeRoadAngles.roll=0;playerRoadFeedback.heave=playerRoadFeedback.pitch=playerRoadFeedback.roll=0;resetSpaRideFilter(playerSpaRideFilter);resetSpaRideFilter(npcSpaRideFilter);}
function settleImportedPlayerRide(){
 if(selectedTrack==='spa'){
  const pose=spaGroundPose(carX,carZ,carHeading);
  filterSpaRide(playerSpaRideFilter,pose,carX,carZ,0);
  playerRideY=pose.y;
  playerKerbSusp.pitch=pose.pitch;
  playerKerbSusp.roll=pose.roll;
 }else{
  const pose=singaporeGroundPose(carX,carZ,carHeading);
  playerRideY=pose.y;
  singaporeRoadAngles.pitch=pose.pitch;
  singaporeRoadAngles.roll=pose.roll;
 }
 updateRoadFeedback(0);
}
function updateRoadFeedback(dt){
 const kmh=Math.abs(carSpeed)/MAX_WORLD_SPEED*MAX_DASH_SPEED;
 const pace=Math.max(0,Math.min(1,(kmh-22)/145));
 const amp=(selectedTrack==='spa'?.004:(selectedTrack==='shanghai'?.005:.010))*pace;
 const f=carX*1.12+carZ*.49,g=carZ*1.43-carX*.63;
 const targetH=amp*(.60*Math.sin(f)+.40*Math.sin(g));
 const targetP=amp*.20*Math.sin(f+.75);
 const targetR=amp*.20*Math.cos(g-.30);
 const alpha=1-Math.exp(-Math.min(.05,dt)*13);
 playerRoadFeedback.heave+=(targetH-playerRoadFeedback.heave)*alpha;
 playerRoadFeedback.pitch+=(targetP-playerRoadFeedback.pitch)*alpha;
 playerRoadFeedback.roll+=(targetR-playerRoadFeedback.roll)*alpha;
 playerVisualSuspension.heave=playerKerbSusp.heave+playerRoadFeedback.heave;
 // A small visual pitch response, blended independently of the road slope.
 const diveTarget=carSpeed>0?-.015*pedalResponse(brakePressure)*Math.min(1,kmh/60):0;
 brakeDive+=(diveTarget-brakeDive)*(1-Math.exp(-dt*(diveTarget<brakeDive?18:8)));
 playerVisualSuspension.pitch=playerKerbSusp.pitch+playerRoadFeedback.pitch+brakeDive;
 playerVisualSuspension.roll=playerKerbSusp.roll+playerRoadFeedback.roll;
 if(selectedTrack==='singapore'){
  const road=singaporeGroundPose(carX,carZ,carHeading);
  playerVisualSuspension.heave=Math.max(0,playerVisualSuspension.heave);
  const blend=1-Math.exp(-Math.min(.05,dt)*8);
  singaporeRoadAngles.pitch+=(road.pitch-singaporeRoadAngles.pitch)*blend;
  singaporeRoadAngles.roll+=(road.roll-singaporeRoadAngles.roll)*blend;
  playerVisualSuspension.pitch+=singaporeRoadAngles.pitch;playerVisualSuspension.roll+=singaporeRoadAngles.roll;
 }
 playerVisualSuspension.active=playerKerbSusp.active;
}
function updateRideHeights(dt){
 if(!['shanghai','silverstone','spa','singapore'].includes(selectedTrack)){
  playerRideY=0;npcRideY=0;clearKerbSuspension(playerKerbSusp);clearKerbSuspension(npcKerbSusp);
  resetSpaRideFilter(playerSpaRideFilter);resetSpaRideFilter(npcSpaRideFilter);
 }else if(selectedTrack==='spa'){
  const pose=spaGroundPose(carX,carZ,carHeading);
  const smooth=filterSpaRide(playerSpaRideFilter,pose,carX,carZ,dt);
  playerRideY=smooth.y;playerKerbSusp.pitch=smooth.pitch;playerKerbSusp.roll=smooth.roll;playerKerbSusp.heave=0;
  if(npcGhostActive){const other=spaGroundPose(npcX,npcZ,npcHeading);
   const npcSmooth=filterSpaRide(npcSpaRideFilter,other,npcX,npcZ,dt);
   npcRideY=npcSmooth.y;npcKerbSusp.pitch=npcSmooth.pitch;npcKerbSusp.roll=npcSmooth.roll;npcKerbSusp.heave=0;}
 }else if(selectedTrack==='singapore'){
  playerRideY=singaporeGroundPose(carX,carZ,carHeading).y;
  npcRideY=singaporeGroundPose(npcX,npcZ,npcHeading).y;
 }else{
  const playerTarget=rideTargetY(carX,carZ),npcTarget=rideTargetY(npcX,npcZ);
  const blend=1-Math.exp(-Math.max(0,dt)*21);
  if(Math.hypot(carX-previousRidePX,carZ-previousRidePZ)>18)playerRideY=playerTarget;
  else playerRideY+=(playerTarget-playerRideY)*blend;
  if(Math.hypot(npcX-previousRideNX,npcZ-previousRideNZ)>18)npcRideY=npcTarget;
  else npcRideY+=(npcTarget-npcRideY)*blend;
 }
 previousRidePX=carX;previousRidePZ=carZ;previousRideNX=npcX;previousRideNZ=npcZ;
 const playerKmh=Math.abs(carSpeed)/MAX_WORLD_SPEED*MAX_DASH_SPEED;
 if(['shanghai','silverstone','singapore'].includes(selectedTrack))updateKerbSuspension(playerKerbSusp,carX,carZ,carHeading,playerKmh,dt);
 else if(selectedTrack!=='spa')clearKerbSuspension(playerKerbSusp);
 if(['shanghai','silverstone','singapore'].includes(selectedTrack)&&npcGhostActive)updateKerbSuspension(npcKerbSusp,npcX,npcZ,npcHeading,npcSpeedKmh,dt);
 else if(selectedTrack!=='spa')clearKerbSuspension(npcKerbSusp);
 updateRoadFeedback(dt);
}
function modelGroundY(team,y){return y-(['spa','singapore'].includes(selectedTrack)&&team==='redbull'?.075:0);}
function playerBodyFrame(){
 const gy=!labMode&&selectedTrack!=='spa'&&labOptions?.lighting?modelRoadHeight(selectedPlayerTeam,carX,carZ)+playerVisualSuspension.heave:
   (['shanghai','silverstone','spa','singapore'].includes(selectedTrack))?playerRideY+playerVisualSuspension.heave:trackGroundY(carX,carZ);
 return carBodyFrame(selectedPlayerTeam,carX,modelGroundY(selectedPlayerTeam,gy),carZ,carHeading,playerVisualSuspension,raceCarScale(selectedPlayerTeam));
}
let sharedRaceDriver=null,raceDriverLoading;
function prepareRaceDriver(){
 return raceDriverLoading??=loadDriver(gl).then(driver=>{sharedRaceDriver=driver;setupFrame='';})
  .catch(error=>{raceDriverLoading=null;console.warn('Driver model unavailable',error);});
}
function raceCarAsset(team){
 return team==='redbull'?npcCarAsset:team==='mclaren'?userCarAsset:
  team==='ferrari'?ferrariCarAsset:team==='mercedes'?mercedesCarAsset:additionalTeamAssets[team];
}
function raceCarScale(team){
 const bounds=raceCarAsset(team)?.bounds,reference=mercedesCarAsset?.bounds;
 return bounds&&reference?(reference.max[0]-reference.min[0])/(bounds.max[0]-bounds.min[0]):1;
}
function drawCustomCar(viewProj){
 activeCarSuspension=playerVisualSuspension;
 const p=playerBodyFrame();
 return drawSingleCarAt(viewProj,raceCarAsset(selectedPlayerTeam),p.x,p.y,p.z,p.heading,wheelSpin,frontWheelSteer);
}
async function loadNpcCar(){
 const status=document.getElementById('npcModelStatus');
 try{
   if(!uintIndices)throw new Error('This browser lacks 32-bit WebGL index support.');
   if(typeof DecompressionStream==='undefined')throw new Error('This browser lacks built-in DEFLATE support.');
   const zip=await readPackedModel(NPC_CAR_GLB_DEFLATE_B64);
   const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('deflate'));
   npcCarAsset=await loadSplitCar(gl,await new Response(stream).arrayBuffer(),'redbull','RB22',configureCarTexture);
   prepareRaceDriver();
   status.textContent='RED BULL RB22 READY · '+npcCarAsset.batches.length+' MATERIAL PARTS';status.style.color='#8be1a2';
 }catch(e){status.textContent='NPC LOAD FAILED';status.style.color='#ffb2a4';console.error('Could not load Red Bull RB22 model:',e);}
}
async function loadFerrariCar(){
 const status=document.getElementById('ferrariModelStatus');
 try{
   if(!uintIndices)throw new Error('This browser lacks 32-bit WebGL index support.');
   if(typeof DecompressionStream==='undefined')throw new Error('This browser lacks built-in DEFLATE support.');
   const zip=await readPackedModel(FERRARI_CAR_GLB_DEFLATE_B64);
   const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('deflate'));
   ferrariCarAsset=await loadSplitCar(gl,await new Response(stream).arrayBuffer(),'ferrari','SF26',configureCarTexture);
   status.textContent='FERRARI SF26 READY · '+ferrariCarAsset.batches.length+' MATERIAL BATCHES';status.style.color='#8eeda5';
   document.querySelectorAll('option[value="ferrari"]').forEach(o=>{o.disabled=false;o.textContent='Ferrari SF26 · Available';});
 }catch(e){status.textContent='FERRARI LOAD FAILED';status.style.color='#ffb2a4';console.error('Could not load Ferrari SF26 model:',e);}
}
async function loadMercedesCar(){
 const status=document.getElementById('mercedesModelStatus');
 try{
   if(!uintIndices)throw new Error('This browser lacks 32-bit WebGL index support.');
   if(typeof DecompressionStream==='undefined')throw new Error('This browser lacks built-in DEFLATE support.');
   const zip=await readPackedModel(MERCEDES_CAR_GLB_DEFLATE_B64);
   const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('deflate'));
   mercedesCarAsset=await loadSplitCar(gl,await new Response(stream).arrayBuffer(),'mercedes','W17',configureCarTexture);
   status.textContent='MERCEDES CAR READY';status.style.color='#8be1a2';document.querySelectorAll('option[value="mercedes"]').forEach(o=>{o.disabled=false;o.textContent='Mercedes · Available';});
 }catch(e){status.textContent='MERCEDES LOAD FAILED';status.style.color='#ffb2a4';console.error('Could not load Mercedes model:',e);}
}

async function loadAdditionalTeamCar(team){
 if(additionalTeamAssets[team])return additionalTeamAssets[team];
 if(additionalTeamLoading[team])return additionalTeamLoading[team];
 const packed=ADDITIONAL_TEAM_MODEL_B64[team];
 if(!packed)throw new Error('No additional model is registered for '+teamDisplayName(team)+'.');
 const status=document.querySelector('#confirmTeamSelection[data-loading="1"]')&&document.getElementById('teamLoadStatus');
 if(status)status.textContent='LOADING '+teamDisplayName(team)+' MODEL…';
 additionalTeamLoading[team]=(async()=>{
  try{
   if(!uintIndices)throw new Error('This browser lacks 32-bit WebGL index support.');
   if(typeof DecompressionStream==='undefined')throw new Error('This browser lacks built-in DEFLATE support.');
   const zip=await readPackedModel(packed);
   const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('deflate'));
   const full=await new Response(stream).arrayBuffer(),dv=new DataView(full);
   if(team==='astonmartin'){
     const asset=await loadSplitCar(gl,full,team,'AMR26',configureCarTexture);
     asset.wheelAxes[5]=[1,0,0];
     additionalTeamAssets[team]=asset;
     if(status)status.textContent='ASTON MARTIN AMR26 READY';
     return asset;
   }
   if(dv.getUint32(0,true)!==0x46546c67)throw new Error(teamDisplayName(team)+' GLB header is invalid.');
   const jsonLength=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(full,20,jsonLength)));
   const binHead=20+jsonLength,binType=dv.getUint32(binHead+4,true);
   if(binType!==0x004e4942)throw new Error(teamDisplayName(team)+' binary chunk is missing.');
   const binStart=binHead+8;
   function acc(i,kind){const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],off=binStart+(v.byteOffset||0)+(a.byteOffset||0);if(kind==='f32')return new Float32Array(full,off,a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]));if(kind==='u32'){if(a.componentType!==5125)throw new Error('Expected 32-bit indices for '+teamDisplayName(team));return new Uint32Array(full,off,a.count);}throw new Error('Unsupported '+teamDisplayName(team)+' accessor');}
   function buf(target,data){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;}
   const pr=doc.meshes[0].primitives[0],ids=acc(pr.indices,'u32');
   const batch={name:team+'Body',group:0,count:ids.length,ib:buf(gl.ELEMENT_ARRAY_BUFFER,ids),pb:buf(gl.ARRAY_BUFFER,acc(pr.attributes.POSITION,'f32')),nb:buf(gl.ARRAY_BUFFER,acc(pr.attributes.NORMAL,'f32')),uvb:buf(gl.ARRAY_BUFFER,acc(pr.attributes.TEXCOORD_0,'f32'))};
   const img=doc.images[0],iv=doc.bufferViews[img.bufferView],off=binStart+(iv.byteOffset||0),bytes=new Uint8Array(full,off,iv.byteLength);
   const bitmap=await createImageBitmap(new Blob([bytes],{type:img.mimeType||'image/jpeg'}));
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,bitmap);configureCarTexture(bitmap);
   const positionBounds=doc.accessors[pr.attributes.POSITION];
   const asset={team,batch,tex,bounds:{min:positionBounds.min,max:positionBounds.max}};additionalTeamAssets[team]=asset;
   if(status)status.textContent=teamDisplayName(team)+' MODEL READY';
   return asset;
  }catch(e){delete additionalTeamLoading[team];if(status)status.textContent=teamDisplayName(team)+' LOAD FAILED · '+e.message;console.error('Could not load additional team model '+team+':',e);throw e;}
 })();
 return additionalTeamLoading[team];
}
async function ensureTeamModelReady(team){
 if(ADDITIONAL_TEAM_MODEL_B64[team])return loadAdditionalTeamCar(team);
 await coreModelLoadPromise;
 const assets={mclaren:userCarAsset,redbull:npcCarAsset,ferrari:ferrariCarAsset,mercedes:mercedesCarAsset};
 if(!assets[team])throw new Error(teamDisplayName(team)+' model did not finish loading.');
 return assets[team];
}

function drawNpcCar(viewProj){
 if(!npcGhostActive)return false;
 activeCarSuspension=npcKerbSusp;
 const gy=selectedTrack!=='spa'&&labOptions?.lighting?modelRoadHeight(selectedNpcTeam,npcX,npcZ)+npcKerbSusp.heave:
   (['shanghai','silverstone','spa','singapore'].includes(selectedTrack))?modelGroundY(selectedNpcTeam,npcRideY+npcKerbSusp.heave):trackGroundY(npcX,npcZ);
 const p=carBodyFrame(selectedNpcTeam,npcX,gy,npcZ,npcHeading,npcKerbSusp,raceCarScale(selectedNpcTeam));
 return drawSingleCarAt(viewProj,raceCarAsset(selectedNpcTeam),p.x,p.y,p.z,p.heading,npcWheelSpin,npcFrontWheelSteer,ghostReceiver);
}
gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.clearColor(0.69,0.83,0.97,1); // pale-blue daytime sky; track uses the stable base-colour shader, cars retain their own lighting
function norm(v){const n=Math.hypot(...v)||1;return v.map(x=>x/n)}function sub(a,b){return a.map((x,i)=>x-b[i])}function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}function dot(a,b){return a.reduce((s,x,i)=>s+x*b[i],0)}
function lookAt(eye,center,up){const z=norm(sub(eye,center)),x=norm(cross(up,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function perspective(fovy,aspect,near,far){const f=1/Math.tan(fovy/2),nf=1/(near-far);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);}
function multiply(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
let yaw=-.62,pitch=.55,distance=13,drag=false,lastX=0,lastY=0;
let cameraMode='chase';
let gameStarted=false;
let carX=0,carZ=0,carHeading=0,carSpeed=0,offroad=false;
let gravelSliding=false,previousGravelShare=0,gravelYawRate=0;
function resetGravelSlide(){gravelSliding=false;previousGravelShare=0;gravelYawRate=0;}
let travelHeading=0; // movement direction; lags behind body heading on grass to simulate loss of traction
let wheelSpin=0,frontWheelSteer=0,steeringInput=0,actualTurnRadius=Infinity;
let brakePressure=0,assistedPedal=0;
let aidPlanAge=Infinity,aidPlan=null,aidSilverHint;
let brakeHoldTime=0;
let brakeStartSpeedKmh=0; // entry speed for the current uninterrupted hard-brake application
let tireLocked=false;
let lockedFront=0,smokingFront=0,frontSlip=0,gravelWheels=0;
function hasFrontLockEffects(){return selectedTrack==='silverstone'||selectedTrack==='spa'||selectedTrack==='singapore';}
const frontSpin=[0,0];
function wheelAngle(car,group,spin){
 if(car!==playerReceiver||!hasFrontLockEffects()||group<1||group>2)return spin;
 return replayView?.sample?.frontSpin?.[group-1]??frontSpin[group-1];
}
let tireRecovery=0;
let chaseBackCurrent=6.8,chaseHeightCurrent=2.25,chaseLookAheadCurrent=6.0,chaseFovCurrent=50;

const NPC_LANE_OFFSET=2.45, NPC_LANE_RADIUS=R-NPC_LANE_OFFSET;
const NPC_LOOP_LENGTH=2*SW+2*Math.PI*NPC_LANE_RADIUS;
let NPC_STRAIGHT_KMH=300, NPC_CORNER_KMH=170, NPC_BRAKE_ZONE=42;
const NPC_DIFFICULTIES={
 easy:{straight:260,corner:145,brakeZone:42},
 normal:{straight:300,corner:170,brakeZone:42},
 hard:{straight:320,corner:200,brakeZone:48},
 master:{straight:320,corner:220,brakeZone:52}
};
let selectedNpcDifficulty='normal';
let selectedPlayerTeam='mclaren', selectedNpcTeam='redbull';
const additionalTeamAssets=Object.create(null);
const additionalTeamLoading=Object.create(null);
let coreModelLoadPromise=Promise.resolve();
function teamDisplayName(team){const names={mclaren:'McLAREN',redbull:'RED BULL',ferrari:'FERRARI',mercedes:'MERCEDES',astonmartin:'ASTON MARTIN',alpine:'ALPINE',williams:'WILLIAMS',haas:'HAAS',racingbulls:'RACING BULLS',audi:'AUDI',cadillac:'CADILLAC'};return names[team]||String(team||'').toUpperCase();}
let npcWheelSpin=0, npcFrontWheelSteer=0;
const NPC_ACCEL_KMH_PER_SEC=62, NPC_BRAKE_KMH_PER_SEC=145;
let npcDistance=56.0, npcX=16, npcZ=NPC_LANE_OFFSET, npcHeading=0, npcSpeedKmh=235;
function silverstonePoseAt(s,laneOffset=0){
 const pose = circuit.poseAt(s,laneOffset);
 const curvature = Math.abs(pose.curvature);
 return {...pose, curvature, radius:curvature>1e-5 ? 1/curvature : Infinity};
}
function silverstoneNearest(x,z){
 const {distance,progress} = circuit.project(x,z);
 const index = Math.round(progress/circuit.step) % SILVERSTONE_SAMPLE_COUNT;
 const k = Math.abs(circuit.curvature[index]);
 return {distance,index,radius:k>1e-5 ? 1/k : Infinity};
}
function shanghaiPoseAt(s,laneOffset=0){
 s=((s%SHANGHAI_LOOP_LENGTH)+SHANGHAI_LOOP_LENGTH)%SHANGHAI_LOOP_LENGTH;
 const sourceS=(SHANGHAI_LOOP_LENGTH-s)%SHANGHAI_LOOP_LENGTH;
 const f=sourceS/SHANGHAI_PATH_STEP,i=Math.floor(f)%SHANGHAI_SAMPLE_COUNT,j=(i+1)%SHANGHAI_SAMPLE_COUNT,t=f-Math.floor(f);
 const o=i*SHANGHAI_ROUTE_STRIDE,q=j*SHANGHAI_ROUTE_STRIDE;
 const x=SHANGHAI_ROUTE[o]+(SHANGHAI_ROUTE[q]-SHANGHAI_ROUTE[o])*t;
 const z=SHANGHAI_ROUTE[o+1]+(SHANGHAI_ROUTE[q+1]-SHANGHAI_ROUTE[o+1])*t;
 const y=SHANGHAI_ROUTE[o+2]+(SHANGHAI_ROUTE[q+2]-SHANGHAI_ROUTE[o+2])*t;
 const h0=SHANGHAI_ROUTE[o+3],h1=SHANGHAI_ROUTE[q+3],dh=Math.atan2(Math.sin(h1-h0),Math.cos(h1-h0));
 const heading=h0+dh*t+Math.PI;
 const curvature=Math.max(0,SHANGHAI_ROUTE[o+4]+(SHANGHAI_ROUTE[q+4]-SHANGHAI_ROUTE[o+4])*t);
 const nx=-Math.sin(heading),nz=Math.cos(heading);
 return {x:x+nx*laneOffset,z:z+nz*laneOffset,y,heading,curvature,radius:curvature>1e-5?1/curvature:Infinity};
}
function shanghaiNearest(x,z){
 let coarse=Infinity,nearestIndex=0;
 for(let i=0;i<SHANGHAI_SAMPLE_COUNT;i+=2){
  const o=i*SHANGHAI_ROUTE_STRIDE,dx=x-SHANGHAI_ROUTE[o],dz=z-SHANGHAI_ROUTE[o+1];
  const d=dx*dx+dz*dz;if(d<coarse){coarse=d;nearestIndex=i;}
 }
 let best=Infinity,segment=nearestIndex,at=0,px=0,pz=0,height=0,angle=0,curvature=0;
 for(let k=-4;k<=3;k++){
  const i=(nearestIndex+k+SHANGHAI_SAMPLE_COUNT)%SHANGHAI_SAMPLE_COUNT;
  const j=(i+1)%SHANGHAI_SAMPLE_COUNT;
  const a=i*SHANGHAI_ROUTE_STRIDE,b=j*SHANGHAI_ROUTE_STRIDE;
  const ax=SHANGHAI_ROUTE[a],az=SHANGHAI_ROUTE[a+1],bx=SHANGHAI_ROUTE[b],bz=SHANGHAI_ROUTE[b+1];
  const dx=bx-ax,dz=bz-az,len2=Math.max(dx*dx+dz*dz,0.000001);
  const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len2));
  const xx=ax+dx*t,zz=az+dz*t,d=(x-xx)*(x-xx)+(z-zz)*(z-zz);
  if(d<best){
   best=d;segment=i;at=t;px=xx;pz=zz;
   height=SHANGHAI_ROUTE[a+2]*(1-t)+SHANGHAI_ROUTE[b+2]*t;
   const ha=SHANGHAI_ROUTE[a+3],hb=SHANGHAI_ROUTE[b+3];
   angle=ha+Math.atan2(Math.sin(hb-ha),Math.cos(hb-ha))*t+Math.PI;
   curvature=SHANGHAI_ROUTE[a+4]*(1-t)+SHANGHAI_ROUTE[b+4]*t;
  }
 }
 const nx=-Math.sin(angle),nz=Math.cos(angle);
 const progressIndex=(segment+at)%SHANGHAI_SAMPLE_COUNT;
 return {distance:Math.sqrt(best),index:Math.round(progressIndex)%SHANGHAI_SAMPLE_COUNT,
   progressIndex,heading:angle,radius:curvature>1e-5?1/curvature:Infinity,height,
   signedOffset:(x-px)*nx+(z-pz)*nz,centerX:px,centerZ:pz};
}
function shanghaiHeightAt(x,z){return shanghaiNearest(x,z).height;}
function shanghaiTargetSpeedAt(s){
 const here=shanghaiPoseAt(s,0),cornerRadius=SHANGHAI_CORNER_RADIUS;
 if(here.radius<cornerRadius)return NPC_CORNER_KMH;
 let distanceToCorner=Infinity;
 const brakeZone=NPC_BRAKE_ZONE;
 const scanAhead=Math.min(brakeZone+82*SHANGHAI_BRAKE_DISTANCE_SCALE,SHANGHAI_LOOP_LENGTH);
 for(let d=SHANGHAI_PATH_STEP;d<=scanAhead;d+=SHANGHAI_PATH_STEP*2){if(shanghaiPoseAt(s+d,0).radius<cornerRadius){distanceToCorner=d;break;}}
 if(distanceToCorner<=brakeZone){const blend=npcSmooth01(distanceToCorner/brakeZone);return NPC_CORNER_KMH+(NPC_STRAIGHT_KMH-NPC_CORNER_KMH)*blend;}
 if(distanceToCorner<brakeZone+65*SHANGHAI_BRAKE_DISTANCE_SCALE){const t=(distanceToCorner-brakeZone)/(65*SHANGHAI_BRAKE_DISTANCE_SCALE);const blend=npcSmooth01(t);return NPC_CORNER_KMH+(NPC_STRAIGHT_KMH-NPC_CORNER_KMH)*blend;}
 return NPC_STRAIGHT_KMH;
}
function silverstoneTargetSpeedAt(s){
 const here=silverstonePoseAt(s,0), cornerRadius=59.5;
 if(here.radius<cornerRadius)return NPC_CORNER_KMH;
 let distanceToCorner=Infinity;
 const brakeZone=NPC_BRAKE_ZONE;
 const scanAhead=Math.min(brakeZone+70*SILVERSTONE_BRAKE_DISTANCE_SCALE,SILVERSTONE_LOOP_LENGTH);
 for(let d=SILVERSTONE_PATH_STEP;d<=scanAhead;d+=SILVERSTONE_PATH_STEP){
  if(silverstonePoseAt(s+d,0).radius<cornerRadius){distanceToCorner=d;break;}
 }
 if(distanceToCorner<=brakeZone){const blend=npcSmooth01(distanceToCorner/brakeZone);return NPC_CORNER_KMH+(NPC_STRAIGHT_KMH-NPC_CORNER_KMH)*blend;}
 return NPC_STRAIGHT_KMH;
}
function npcPathPose(s){
 if(selectedTrack==='silverstone')return silverstonePoseAt(s,NPC_LANE_OFFSET);
 if(selectedTrack==='shanghai')return shanghaiPoseAt(s,SHANGHAI_NPC_LANE_OFFSET);
 s=((s%NPC_LOOP_LENGTH)+NPC_LOOP_LENGTH)%NPC_LOOP_LENGTH;
 const straight=SW, arc=Math.PI*NPC_LANE_RADIUS;
 if(s<straight) return {x:-L+s,z:NPC_LANE_OFFSET,heading:0};
 s-=straight;
 if(s<arc){const a=-Math.PI/2+s/NPC_LANE_RADIUS;return {x:L+NPC_LANE_RADIUS*Math.cos(a),z:R+NPC_LANE_RADIUS*Math.sin(a),heading:a+Math.PI/2};}
 s-=arc;
 if(s<straight) return {x:L-s,z:2*R-NPC_LANE_OFFSET,heading:Math.PI};
 s-=straight;
 const a=Math.PI/2+s/NPC_LANE_RADIUS;
 return {x:-L+NPC_LANE_RADIUS*Math.cos(a),z:R+NPC_LANE_RADIUS*Math.sin(a),heading:a+Math.PI/2};
}
function npcSmooth01(t){t=clamp(t,0,1);return t*t*(3-2*t);}
function npcTargetSpeedAt(s){
 if(selectedTrack==='silverstone')return silverstoneTargetSpeedAt(s);
 if(selectedTrack==='shanghai')return shanghaiTargetSpeedAt(s);
 s=((s%NPC_LOOP_LENGTH)+NPC_LOOP_LENGTH)%NPC_LOOP_LENGTH;
 const straight=SW, arc=Math.PI*NPC_LANE_RADIUS, firstCornerEnd=straight+arc, secondStraightEnd=firstCornerEnd+straight;
 let distanceToCorner;
 if(s<straight) distanceToCorner=straight-s;
 else if(s<firstCornerEnd) return NPC_CORNER_KMH;
 else if(s<secondStraightEnd) distanceToCorner=secondStraightEnd-s;
 else return NPC_CORNER_KMH;
 if(distanceToCorner>=NPC_BRAKE_ZONE) return NPC_STRAIGHT_KMH;
 const blend=npcSmooth01(distanceToCorner/NPC_BRAKE_ZONE);
 return NPC_CORNER_KMH+(NPC_STRAIGHT_KMH-NPC_CORNER_KMH)*blend;
}
function lerpAngle(a,b,t){const d=Math.atan2(Math.sin(b-a),Math.cos(b-a));return a+d*t;}
function sampleNpcReplay(now){
 if(!npcLapReplay||npcLapReplay.length<2)return false;
 const elapsed=Math.max(0,now-npcReplayStartAt);
 const samples=npcLapReplay;
 const loopElapsed=elapsed%Math.max(1,npcReplayDurationMs);
 let lo=0,hi=samples.length-1;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(samples[mid].t<=loopElapsed)lo=mid;else hi=mid;}
 const a=samples[lo],b=samples[hi],span=Math.max(1,b.t-a.t),t=clamp((loopElapsed-a.t)/span,0,1);
 const lane=0, ah=a.travelHeading??a.heading, bh=b.travelHeading??b.heading;
 const ax=a.x-Math.sin(ah)*lane, az=a.z+Math.cos(ah)*lane;
 const bx=b.x-Math.sin(bh)*lane, bz=b.z+Math.cos(bh)*lane;
 npcX=ax+(bx-ax)*t;npcZ=az+(bz-az)*t;npcHeading=lerpAngle(a.heading,b.heading,t);
 npcFrontWheelSteer=(a.frontWheelSteer||0)+((b.frontWheelSteer||0)-(a.frontWheelSteer||0))*t;
 npcWheelSpin=lerpAngle(a.wheelSpin||0,b.wheelSpin||0,t);
 npcSpeedKmh=(a.speedKmh||0)+((b.speedKmh||0)-(a.speedKmh||0))*t;
 return true;
}

function resetIndependentNpc(){}
function updateNpc(dt){
 if(!npcGhostActive||!npcLapReplay)return;
 sampleNpcReplay(performance.now());return;
 const oldHeading=npcHeading;
 const targetKmh=npcTargetSpeedAt(npcDistance);
 if(targetKmh<npcSpeedKmh) npcSpeedKmh=moveToward(npcSpeedKmh,targetKmh,NPC_BRAKE_KMH_PER_SEC*dt);
 else npcSpeedKmh=moveToward(npcSpeedKmh,targetKmh,NPC_ACCEL_KMH_PER_SEC*dt);
 const boostT=clamp((npcSpeedKmh-200)/140,0,1);
 const motionMultiplier=1+0.65*boostT*boostT*(3-2*boostT);
 const trackMotionScale=selectedTrack==='shanghai'?SHANGHAI_MOTION_SCALE:1;
 const pathSpeed=MAX_WORLD_SPEED*(npcSpeedKmh/MAX_DASH_SPEED)*motionMultiplier*trackMotionScale;
 const pathLength=selectedTrack==='silverstone'?SILVERSTONE_LOOP_LENGTH:(selectedTrack==='shanghai'?SHANGHAI_LOOP_LENGTH:NPC_LOOP_LENGTH);
 const moved=Math.max(0,pathSpeed*dt);
 npcDistance=(npcDistance+moved)%pathLength;
 const pose=npcPathPose(npcDistance);npcX=pose.x;npcZ=pose.z;npcHeading=pose.heading;
 if(moved>0.0001){const dh=Math.atan2(Math.sin(npcHeading-oldHeading),Math.cos(npcHeading-oldHeading));npcFrontWheelSteer=clamp(Math.atan2(3.13*dh,moved),-0.42,0.42);npcWheelSpin=(npcWheelSpin+moved/0.30)%(Math.PI*2);}
 else npcFrontWheelSteer=moveToward(npcFrontWheelSteer,0,dt*1.8);
}

const keys=Object.create(null);
const controlsKeys=new Set(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright','r',' ']);
window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase();
 if(tutorial){
  if(!document.getElementById('settingsPanel').hidden){
   if(k==='escape'&&!e.repeat){e.preventDefault();finishSettings();}
   return;
  }
  if(k==='escape'||(k===' '&&!e.target?.closest?.('button'))){
   e.preventDefault();
   if(!e.repeat){clearDriveKeys();tutorial.togglePause();}
  }else if(k==='v'&&tutorial.driving&&!e.repeat){
   cycleCameraView();
  }else if(k==='r'&&tutorial.driving&&!e.repeat){
   resetDrivingPosition();
  }else if(controlsKeys.has(k)&&k!==' '&&k!=='r'){
   e.preventDefault();
   if(tutorial.driving)keys[k]=true;
  }
  return;
 }
 if(!settingsPanel.hidden){
  if(k==='escape'&&!e.repeat){e.preventDefault();finishSettings();}
  return;
 }
 if(replayView?.match){
  if(k==='escape'&&!e.repeat){e.preventDefault();closeReplay();}
  if(k!=='v')return;
 }
 if(!replayView?.match && grandPrix && (grandPrix.phase==='results'||(grandPrix.phase==='race'&&grandPrix.player.finishAt!==null))){
  if(k==='k'){e.preventDefault();if(!e.repeat)gpExitToTrackSelection();}
  return;
 }
 if (grandPrix?.phase==='qualifying' && k===QUICK_FLYING_LAP.skipKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
  if (!e.target?.closest?.('input, textarea, select, [contenteditable]')) {e.preventDefault();if(!e.repeat)qflSkip();}
  return;
 }
 if(controlsKeys.has(k)||e.code==='Space')e.preventDefault();
 if(k==='escape'){if(practiceConfigured&&gameStarted&&!countdownActive){e.preventDefault();if(e.repeat)return;if(!gamePaused&&!resumeCountdownActive){pauseCameraMode=cameraMode;gamePaused=true;pauseStartedAt=performance.now();clearDriveKeys();showPauseMenu();}else if(!resumeCountdownActive){if(pausePage!=='menu')showPauseMenu();else resumePractice();}}return;}
 if(k==='r'){if(!e.repeat&&practiceConfigured&&!gamePaused&&!resumeCountdownActive)resetDrivingPosition();return;}
 if(k==='v'){e.preventDefault();cycleCameraView();return;}
 if(e.code==='Space'||k===' '){
   if(!practiceConfigured||!gameStarted||countdownActive)return;
   if(resumeCountdownActive)return;
   if(gamePaused){
     resumePractice();
   }else{
     pauseCameraMode=cameraMode;gamePaused=true;pauseStartedAt=performance.now();clearDriveKeys();showPauseMenu();
   }
   return;
 }
 if(!gameStarted||countdownActive||gamePaused||resumeCountdownActive)return;
 keys[k]=true;
});
window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});
window.addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
function fit(){distance=13;}
function resetOrbit(){cameraMode='orbit';yaw=-.62;pitch=.55;distance=13;syncCameraChoice();}
function raceEndOrbit(){orbitCar();distance=145;pitch=.58;}
function orbitCar(){cameraMode='orbit';yaw=-.72;pitch=.66;distance=15;syncCameraChoice();}
function fitTrack(){const aspect=Math.max(.45,canvas.clientWidth/Math.max(1,canvas.clientHeight));if(selectedTrack==='spa')distance=6900;else if(selectedTrack==='singapore')distance=4800;else if(selectedTrack==='shanghai')distance=Math.max(1750,(980/(Math.tan(21*rad)*aspect))*1.2);else if(selectedTrack==='silverstone')distance=Math.max(1600,(880/(Math.tan(21*rad)*aspect))*1.25);else distance=Math.max(126,78/(Math.tan(21*rad)*aspect));}
function fullTrack(){cameraMode='track';yaw=-.28;pitch=1.20;fitTrack();syncCameraChoice();}
function chase(){cameraMode='chase';syncCameraChoice();}
const CAMERA_SEQUENCE=DRIVING_CAMERAS;
function setCameraView(mode){
 if(mode!=='track'&&mode!=='orbit'&&!CAMERA_SEQUENCE.includes(mode))return;
 if(mode==='orbit'){orbitCar();}else if(mode==='track'){fullTrack();}else{cameraMode=mode;}
 if(gamePaused&&pausePage==='settings')pauseCameraMode=mode;
 syncCameraChoice();
}
function syncCameraChoice(){document.querySelectorAll('.camera-choice').forEach(b=>{const active=b.dataset.view===cameraMode;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));});}
function cycleCameraView(){const idx=CAMERA_SEQUENCE.indexOf(cameraMode);setCameraView(CAMERA_SEQUENCE[(idx+1)%CAMERA_SEQUENCE.length]);}

function resetCar(){
 skidSparks?.reset();
 wrongWaySample=wrongWayTime=wrongWayRecovery=0;wrongWayNotice='';
 assistedPedal=0;aidPlan=null;aidPlanAge=Infinity;aidSilverHint=undefined;
 lockedFront=smokingFront=frontSlip=gravelWheels=0;frontSpin.fill(0);
 if(!labMode)sprayPass?.reset();tyreHealth.fill(100);if(selectedTrack==='silverstone'){
    const silverstoneGridHeading=2.19+Math.PI;
    const silverstoneGridForward=70.5; // modest forward adjustment, preserving known correct straight
    const silverstoneGridLeft=-3.5; // move another 5.7 units towards the visual LEFT, not the previous inverted direction
    carX=-423.0+Math.cos(silverstoneGridHeading)*silverstoneGridForward-Math.sin(silverstoneGridHeading)*silverstoneGridLeft;
    carZ= 295.0+Math.sin(silverstoneGridHeading)*silverstoneGridForward+Math.cos(silverstoneGridHeading)*silverstoneGridLeft;
    carHeading=silverstoneGridHeading;
   }else if(selectedTrack==='spa'||selectedTrack==='singapore'){const p=markedTrackPose(selectedTrack,0);carX=p.x;carZ=p.z;carHeading=p.heading;}else if(selectedTrack==='shanghai'){const p=shanghaiPoseAt(SHANGHAI_PLAYER_GRID_S,SHANGHAI_PLAYER_GRID_LANE);carX=p.x;carZ=p.z;carHeading=p.heading;}else{carX=0;carZ=0;carHeading=0;}travelHeading=carHeading;resetGravelSlide();clearKerbSuspension(playerKerbSusp);resetRoadFeedback();playerRideY=rideTargetY(carX,carZ);previousRidePX=carX;previousRidePZ=carZ;carSpeed=0;offroad=false;wheelSpin=0;frontWheelSteer=0;steeringInput=0;brakePressure=0;brakeHoldTime=0;brakeStartSpeedKmh=0;tireLocked=false;tireRecovery=0;solidWallImpactTimer=0;actualTurnRadius=Infinity;document.getElementById('speed').textContent='000';document.getElementById('gear').textContent='N';document.getElementById('radius').textContent='—';document.getElementById('speedFx').style.opacity='0';const resetSurface=getSurfaceAt(carX,carZ),surfaceEl=document.getElementById('surface');surfaceEl.textContent=resetSurface;surfaceEl.style.color=resetSurface==='ROAD'?'#68f0f0':resetSurface==='KERB'?'#ffc66d':'#8be1a2';
 if(selectedTrack==='spa'||selectedTrack==='singapore')settleImportedPlayerRide();
}
function resetNpcToGrid(){
 npcDistance=selectedTrack==='shanghai'?SHANGHAI_NPC_GRID_S:(selectedTrack==='silverstone'?0:SW/2);
 npcSpeedKmh=0;npcWheelSpin=0;npcFrontWheelSteer=0;
 const p=(selectedTrack==='spa'||selectedTrack==='singapore')?markedTrackPose(selectedTrack,1):
  selectedTrack==='silverstone'?{x:carX-10*Math.cos(carHeading)-2.4*Math.sin(carHeading),z:carZ-10*Math.sin(carHeading)+2.4*Math.cos(carHeading),heading:carHeading}:npcPathPose(npcDistance);
 npcX=p.x;npcZ=p.z;npcHeading=p.heading;
 clearKerbSuspension(npcKerbSusp);npcRideY=rideTargetY(npcX,npcZ);previousRideNX=npcX;previousRideNZ=npcZ;
 resetIndependentNpc();
}
function resetDrivingPosition(){
 if (!practiceConfigured) return;
 if(tutorial){resetTutorialCar(tutorial.resetPoint());tutorial.resetNotice('reset');return;}
 if (grandPrix?.phase === 'qualifying' && gameStarted && !gamePaused && !resumeCountdownActive) qflResetPlayer();
 else if (!grandPrix) {gameAudioEngine?.reset();startPracticeCountdown(true);}
}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function moveToward(v,target,step){return v<target?Math.min(target,v+step):Math.max(target,v-step)}
function trackDistance(x,z){
 if(selectedTrack==='silverstone')return silverstoneNearest(x,z).distance;
  if(selectedTrack==='spa')return spaField(x,z,true);
  if(selectedTrack==='singapore')return 0; // Singapore road material classification pending
 if(selectedTrack==='shanghai')return shanghaiNearest(x,z).distance;
 if(x>=-40&&x<=40)return Math.min(Math.abs(z),Math.abs(z-54));
 const cx=x>40?40:-40,cz=27;
 return Math.abs(Math.hypot(x-cx,z-cz)-27);
}
function getSurfaceAt(x,z){
  if(selectedTrack==='spa'){
   const road=venueContactAt('spa','road',x,z);
   const kerb=venueContactAt('spa','kerb',x,z);
   const gravel=venueContactAt('spa','gravel',x,z);
   if(gravel!==null&&gravel>=Math.max(road??-Infinity,kerb??-Infinity)-.003)return 'GRAVEL';
   if(kerb!==null&&kerb>=(road??-Infinity))return 'KERB';
   if(road!==null)return 'ROAD';
   if(venueContacts.spa?.road){
    for(const [dx,dz] of [[.7,0],[-.7,0],[0,.7],[0,-.7],[.495,.495],[-.495,.495],[.495,-.495],[-.495,-.495]]){
     if(venueContactAt('spa','road',x+dx,z+dz)!==null)return 'ROAD';
     if(venueContactAt('spa','kerb',x+dx,z+dz)!==null)return 'KERB';
    }return 'GRASS';
   }
   const d=spaField(x,z,true);return d<12?'ROAD':d<17?'KERB':'GRASS';
  }
  if(selectedTrack==='singapore')return 'ROAD'; // preview: no reliable surface mesh classification yet
 if(selectedTrack==='silverstone'){
   if(venueContacts.silverstone?.grass){
    if(venueContactAt('silverstone','kerb',x,z)!==null)return 'KERB';
    if(venueContactAt('silverstone','road',x,z)!==null||venueContactAt('silverstone','pitlane',x,z)!==null)return 'ROAD';
    if(venueContactAt('silverstone','gravel',x,z)!==null)return 'GRAVEL';
    if(venueContactAt('silverstone','grass',x,z)!==null)return 'GRASS';
   }
   const td=silverstoneField(x,z,true);
   if(td<=4.8)return 'ROAD';
   if(td<=9.0)return 'KERB';
   return 'GRASS';
 }
 if(selectedTrack==='shanghai'){
   const td=shanghaiNearest(x,z).distance;
   if(td<=5.8)return 'ROAD';
   if(td<=7.8)return 'KERB';
   return 'GRASS';
 }
 const td=trackDistance(x,z),curved=Math.abs(x)>38;
 if(td<=6)return 'ROAD';
 if(curved&&td<=7.45)return 'KERB';
 return 'GRASS';
}
// TYRE_WEAR_BEGIN
const tyreHealth=[100,100,100,100];
let tyreWearEnabled=true,tyreCompound='medium';
const TYRE_COMPOUNDS={soft:{name:'SOFT · S',grip:1.08,wear:1.35},medium:{name:'MEDIUM · M',grip:1,wear:1},hard:{name:'HARD · H',grip:.94,wear:.65},inter:{name:'INTERMEDIATE · I',grip:.82,wear:1.8},wet:{name:'FULL WET · W',grip:.68,wear:2.4}};
function tyreGripAt(axle){return WEATHER[weatherKey].grip*TYRE_COMPOUNDS[tyreCompound].grip*(tyreWearEnabled?.25+.75*Math.pow((tyreHealth[axle]+tyreHealth[axle+1])/200,1.3):1);}
function wheelSurfaces(){
 const c=Math.cos(carHeading),s=Math.sin(carHeading);
 return wheelOffsets.map(([x,z])=>getSurfaceAt(carX+c*x-s*z,carZ+s*x+c*z));
}
function wearTyres(dt,distance,braking,locked,surfaces,sliding=false){
 if(!tyreWearEnabled||distance<.0001||dt<=0)return;
 const moving=Math.min(1,distance/dt/3);
 tyreHealth.forEach((health,i)=>{
  const gravel=surfaces[i]==='GRAVEL',grass=surfaces[i]==='GRASS';
  const surfaceRate=gravel?.025:grass?.008:.0001;
  const slipRate=Math.max(locked&&i<2?4:0,gravel&&sliding?5:0);
  const wear=TYRE_COMPOUNDS[tyreCompound].wear*(distance*surfaceRate+dt*moving*(braking*(i<2?.03:.012)+slipRate));
  tyreHealth[i]=Math.max(0,tyreHealth[i]-wear);
 });
}
function updateTyreHud(){
 const panel=document.getElementById('tyreHud');panel.hidden=!practiceConfigured;
 document.getElementById('tyreMode').textContent=TYRE_COMPOUNDS[tyreCompound].name+(tyreWearEnabled?'':' · WEAR OFF');
 tyreHealth.forEach((v,i)=>{const el=document.getElementById('tyre'+i);el.querySelector('strong').textContent=v.toFixed(1)+'%';el.querySelector('meter').value=v;});
}
// TYRE_WEAR_END
const wheelbase=3.13;
function steeringLock(kmh){
 const v=clamp(kmh/165,0,1);
 return .42-.40*Math.pow(clamp(kmh/MAX_DASH_SPEED,0,1),.55)+.08*(1-v*v*(3-2*v));
}
function fullBrakeDecel(speed){
 return 2+8*Math.pow(1-clamp(speed/MAX_WORLD_SPEED,0,1),.82);
}
function pedalResponse(pressure){return pressure*pressure*(3-2*pressure);}
function lateralCapacity(frontGrass){
 const grip=(tireLocked?.24:1-.38*clamp(tireRecovery/1.5,0,1))*(1-.72*frontGrass)*tyreGripAt(0);
 return (selectedTrack==='oval'?17:45)*grip;
}
// Forecast a normal pedal application in track coordinates. The forecast only selects inputs.
function cornerBrakeRequest(speed,motionScale,brakeGrip,frontGrass,curvatureAt){
 const cap=assist.settings.strength,service=Math.min(.84,cap);
 const lateral=lateralCapacity(frontGrass),frontGrip=tyreGripAt(0);
 const ground=v=>v*motionMultiplier(v/MAX_WORLD_SPEED*MAX_DASH_SPEED)*motionScale;
 const coastTime=assistedPedal>0?.55:.38;
 const horizon=Math.min(360,Math.max(20,speed*5));
 let v=carSpeed,pressure=brakePressure,elapsed=0,request=0;
 for(let d=0;d<=horizon;d+=4){
  const pathSpeed=ground(v);
  if(pathSpeed<3)break;
  const curvature=curvatureAt(d);
  if(curvature>0){
   const available=Math.min(lateral/(pathSpeed*pathSpeed),Math.tan(steeringLock(v/MAX_WORLD_SPEED*MAX_DASH_SPEED))*frontGrip/wheelbase);
   const ratio=curvature/available;
   if(ratio>1){
    request=service;
    if(ratio>1.65)return cap;
   }
  }
  const dt=4/pathSpeed;
  const brakingTime=Math.max(0,Math.min(dt,elapsed+dt-coastTime));
  if(brakingTime>0){
   pressure=moveToward(pressure,service,brakingTime*1.35);
   v=Math.max(0,v-fullBrakeDecel(v)*pedalResponse(pressure)*brakeGrip*WEATHER[weatherKey].grip*(tireLocked?.67:1)*brakingTime);
  }
  elapsed+=dt;
 }
 return request;
}
function drivingAidInput(speed,kmh,manualBrake,driverSteer,manualSteer,motionScale,brakeGrip,frontGrass){
 const settings=assist.settings;
 const result={brake:0,edge:0,steer:0};
 if(!settings.enabled||carSpeed<=0||speed<3||!settings.strength)return result;
 const oval=selectedTrack==='oval',silver=selectedTrack==='silverstone';
 if(!oval&&!silver&&selectedTrack!=='shanghai'){
  const legal=(x,z)=>venueContactAt(selectedTrack,'road',x,z)!==null||venueContactAt(selectedTrack,'kerb',x,z)!==null;
  if(!legal(carX,carZ))return result;
  const forward=Math.cos(travelHeading),side=Math.sin(travelHeading);
  function roadAhead(d,offset){
   return legal(carX+forward*d-side*offset,carZ+side*d+forward*offset);
  }
  if(!manualSteer&&!gravelSliding){
   const lead=clamp(speed*.7,6,36);
   if(!roadAhead(lead,0)){
    for(let offset=1;offset<=14;offset+=2){
     const turn=Number(roadAhead(lead,offset))-Number(roadAhead(lead,-offset));
     if(turn){result.steer=turn*Math.min(settings.strength,offset/lead*2);break;}
    }
   }
  }
  if(settings.strength){
   const d=Math.min(22,speed*.48);
   const touches=(x,z,a,w)=>legal(x,z)||legal(x-w*Math.sin(a),z+w*Math.cos(a))||legal(x+w*Math.sin(a),z-w*Math.cos(a));
   if(gpOutsideLimits(touches,carX+d*forward,carZ+d*side,carHeading,frontWheelSteer)){
    for(let n=1;n<=12;n+=2){
     const direction=Number(roadAhead(d,n))-Number(roadAhead(d,-n));
     if(direction){result.edge=clamp(driverSteer+direction*Math.min(settings.strength,n/8),-1,1)-driverSteer;break;}
    }
   }
  }
  if(!manualBrake&&!gravelSliding){
   result.brake=cornerBrakeRequest(speed,motionScale,brakeGrip,frontGrass,d=>{
    if(d<8||roadAhead(d,0))return 0;
    for(let n=2;n<=24;n+=2){
     if(roadAhead(d,n)||roadAhead(d,-n))return 2*n/(d*d+n*n);
    }
    return 0;
   });
  }
  return result;
 }
 let s;
 if(silver){
  let nearest=circuit.project(carX,carZ,aidSilverHint);
  if(aidSilverHint!==undefined&&nearest.distance>12)nearest=circuit.project(carX,carZ);
  s=nearest.progress;aidSilverHint=s;
 }else s=playerLapProgress();
 const pose=oval?gpOvalPose:silver?circuit.poseAt:shanghaiPoseAt;
 const here=pose(s,0);
 if(Math.cos(travelHeading-here.heading)<.45)return result;
 if(!manualSteer&&!gravelSliding){
  const lead=clamp(speed*.65,5,35);
  const next=pose(s+lead,0);
  const headingChange=Math.atan2(Math.sin(next.heading-here.heading),Math.cos(next.heading-here.heading));
  const error=Math.atan2(Math.sin(next.heading-carHeading),Math.cos(next.heading-carHeading));
  if(Math.abs(headingChange)>.025 && error*headingChange>0){
   const lock=steeringLock(kmh);
   result.steer=clamp(Math.atan(wheelbase*error/lead)/lock,-settings.strength,settings.strength);
  }
 }
 if(!manualBrake&&!gravelSliding){
  result.brake=cornerBrakeRequest(speed,motionScale,brakeGrip,frontGrass,d=>{
   const p=pose(s+d,0);
   return oval?(p.curve?1/R:0):Math.abs(p.curvature);
  });
 }
 if(settings.strength){
  const lead=Math.min(22,speed*.48),angle=travelHeading+frontWheelSteer*lead/(2*wheelbase);
  const x=carX+lead*Math.cos(angle),z=carZ+lead*Math.sin(angle);
  const mid=pose(s+lead,0);
  const lane=(z-mid.z)*Math.cos(mid.heading)-(x-mid.x)*Math.sin(mid.heading);
  const outside=silver||oval?gpOutsideLimits(silver?silverstoneTyreTouchesTrack:gpOvalTyreTouchesTrack,x,z,carHeading,frontWheelSteer):Math.abs(lane)>8.7;
  if(outside){
   const correction=-Math.sign(lane)*Math.min(settings.strength,Math.abs(lane)/10);
   result.edge=clamp(driverSteer+correction,-1,1)-driverSteer;
  }
 }
 return result;
}
function update(dt){
 const previousCarHeading=carHeading;
 const throttle=keys['w']||keys['arrowup'],brakeOrReverse=keys['s']||keys['arrowdown'],left=keys['a']||keys['arrowleft'],right=keys['d']||keys['arrowright'];
 const silverstone=selectedTrack==='silverstone';
 const surfaceBefore=getSurfaceAt(carX,carZ);
 const surfaces=wheelSurfaces();
 const [fl,fr,rl,rr]=surfaces.map(surface=>Number(surface==='GRASS'));
 const gravelShare=surfaces.filter(surface=>surface==='GRAVEL').length/4;
 const rearGravel=(Number(surfaces[2]==='GRAVEL')+Number(surfaces[3]==='GRAVEL'))/2;
 const frontGrass=silverstone?(fl+fr)/2:Number(surfaceBefore==='GRASS');
 const rearGrass=silverstone?(rl+rr)/2:frontGrass;
 const grassShare=(frontGrass+rearGrass)/2;
 const brakeGrip=silverstone?1-(.58*frontGrass+.42*rearGrass)*(.62+.10*WEATHER[weatherKey].rain):1;
 const currentKmh=carSpeed<0?Math.abs(carSpeed)*3.6:(Math.abs(carSpeed)/MAX_WORLD_SPEED)*MAX_DASH_SPEED;
 if(!gravelShare||carSpeed===0)resetGravelSlide();
 if(!gravelSliding&&gravelShare>previousGravelShare&&currentKmh>=45){
  const leftWheels=Number(surfaces[0]==='GRAVEL')+Number(surfaces[2]==='GRAVEL');
  const imbalance=2*gravelShare-leftWheels;
  gravelYawRate=clamp(imbalance*.85+frontWheelSteer*3,-1,1)*Math.min(1,currentKmh/100);
  gravelSliding=true;
 }
 previousGravelShare=gravelShare;
 const driverSteer=Number(!!right)-Number(!!left);
 const motionScale=['silverstone','spa','singapore'].includes(selectedTrack)?SILVERSTONE_MOTION_SCALE:(selectedTrack==='shanghai'?SHANGHAI_MOTION_SCALE:1);
 const manualSteer=!!(left||right),manualBrake=!!brakeOrReverse,cap=assist.settings.strength;
 aidPlanAge+=dt;
 if(!aidPlan||aidPlanAge>=.075||aidPlan.driverSteer!==driverSteer||aidPlan.manualSteer!==manualSteer||
    aidPlan.manualBrake!==manualBrake||aidPlan.cap!==cap||aidPlan.enabled!==assist.settings.enabled||
    aidPlan.track!==selectedTrack||aidPlan.sliding!==gravelSliding){
  const inputs=drivingAidInput(carSpeed*motionMultiplier(currentKmh)*motionScale,currentKmh,manualBrake,driverSteer,manualSteer,motionScale,brakeGrip,frontGrass);
  aidPlan={...inputs,driverSteer,manualSteer,manualBrake,cap,enabled:assist.settings.enabled,track:selectedTrack,sliding:gravelSliding};
  aidPlanAge=0;
 }
 const aids=aidPlan;
 assistedPedal=carSpeed>.001?aids.brake:0;
 const forward=throttle&&!gravelSliding&&!assistedPedal;
 const reverse=brakeOrReverse&&(!gravelSliding||carSpeed>0);
 const brakeTarget=reverse?1:assistedPedal;
 const isBraking=brakeTarget>0 && carSpeed>0.001;
 const hardBrake=isBraking&&brakeTarget>=.9;
 if(!hardBrake){
   if(tireLocked){tireLocked=false;tireRecovery=1.5;}
   else tireRecovery=Math.max(0,tireRecovery-dt);
   brakeHoldTime=0;
   brakeStartSpeedKmh=0;
 }else{
   if(brakeHoldTime===0)brakeStartSpeedKmh=currentKmh;
   brakeHoldTime+=dt;
 }
 if(isBraking){
   brakePressure=moveToward(brakePressure,brakeTarget,dt*1.35); // reach full pressure in ~0.74 s
   const pressure=pedalResponse(brakePressure); // smooth ramp-in
   if(!tutorial&&!tireLocked&&brakeStartSpeedKmh>=310&&currentKmh>=90&&brakePressure>.88&&brakeHoldTime+1e-8>=1.2){
     tireLocked=true;
     tireRecovery=1.5;
   }
   const speedDependentDecel=fullBrakeDecel(carSpeed);
   const lockEfficiency=tireLocked?0.67:1.0; // locked tyres still slow the car, but less effectively
   carSpeed=Math.max(0,carSpeed-speedDependentDecel*pressure*lockEfficiency*brakeGrip*WEATHER[weatherKey].grip*dt);
 }else if(forward){
   brakePressure=moveToward(brakePressure,0,dt*3.5);
   if(carSpeed<0)carSpeed=Math.min(0,carSpeed+8.0*dt);
   else {
     const recoveryAcceleration=1.0-0.42*clamp(tireRecovery/1.5,0,1);
     const driveFactor=1-.96*rearGrass-.72*rearGravel;
     carSpeed=Math.min(MAX_WORLD_SPEED,carSpeed+engineAcceleration(currentKmh)*recoveryAcceleration*driveFactor*tyreGripAt(2)*dt);
   }
 }else if(reverse){
   brakePressure=moveToward(brakePressure,0,dt*3.0);
   carSpeed=Math.max(-7,carSpeed-5.5*(1-.72*rearGravel)*dt); // reverse after the car has stopped
 }else{
   brakePressure=moveToward(brakePressure,0,dt*2.8);
   carSpeed=moveToward(carSpeed,0,1.15*dt);
 }
 if(grassShare>0){
   const grassSpeed=Math.abs(carSpeed);
   const grassDragPerSecond=selectedTrack==='spa'?(forward?(0.18+.22*grassSpeed+1.4*Math.max(0,grassSpeed-2)):(2.0+1.8*grassSpeed)):(forward?(0.18+.22*grassSpeed):(2.0+.26*grassSpeed));
   carSpeed=moveToward(carSpeed,0,grassDragPerSecond*grassShare*dt);
 }
 if(gravelShare>0){
  const powered=forward||(!isBraking&&reverse);
  const resistance=powered?.32+.40*Math.abs(carSpeed):3+.48*Math.abs(carSpeed);
  carSpeed=moveToward(carSpeed,0,resistance*gravelShare*dt);
 }
 const displayedBeforeTurn=carSpeed<0?Math.abs(carSpeed)*3.6:(Math.abs(carSpeed)/MAX_WORLD_SPEED)*MAX_DASH_SPEED;
 const turnAssist=aids.edge?0:aids.steer;
 const steerTarget=clamp(driverSteer+aids.edge+turnAssist,-1,1),speedRatio=clamp(displayedBeforeTurn/MAX_DASH_SPEED,0,1);
 const speedMotionMultiplier=motionMultiplier(displayedBeforeTurn);
 const motionSpeed=carSpeed*speedMotionMultiplier*motionScale,speedAbs=Math.abs(motionSpeed);
 const steerResponse=12-5.0*speedRatio;
 steeringInput+=(steerTarget-steeringInput)*Math.min(1,dt*steerResponse);
 const maxFrontLock=steeringLock(displayedBeforeTurn);
 frontWheelSteer+=(steeringInput*maxFrontLock-frontWheelSteer)*Math.min(1,dt*(12-3.0*speedRatio));
 const displayForSpin=Math.abs(carSpeed)/MAX_WORLD_SPEED*MAX_DASH_SPEED;
 const spinStep=Math.sign(carSpeed)*(displayForSpin/3.6)/.30*dt;
 if(hasFrontLockEffects()){
  gravelWheels=surfaces.reduce((bits,surface,i)=>surface==='GRAVEL'?bits|(1<<i):bits,0);
  if(!tireLocked)lockedFront=0;
  else if(!lockedFront)lockedFront=Math.abs(steeringInput)<.13?3:steeringInput>0?2:1;
  smokingFront=lockedFront&((surfaces[0]==='ROAD'?1:0)|(surfaces[1]==='ROAD'?2:0));
  for(let i=0;i<2;i++){
   if(!(lockedFront&(1<<i)))frontSpin[i]=(frontSpin[i]+spinStep)%(Math.PI*2);
  }
 }
 if(hasFrontLockEffects()||!tireLocked)wheelSpin=(wheelSpin+spinStep)%(Math.PI*2);
 const bicycleYawRate=(motionSpeed/wheelbase)*Math.tan(frontWheelSteer)*tyreGripAt(0);
 const maxLateralAcceleration=lateralCapacity(frontGrass);
 const maxGripYawRate=speedAbs>0.15?maxLateralAcceleration/speedAbs:Infinity;
 const yawRate=Math.sign(bicycleYawRate)*Math.min(Math.abs(bicycleYawRate),maxGripYawRate);
 actualTurnRadius=(speedAbs>0.15 && Math.abs(yawRate)>0.002)?speedAbs/Math.abs(yawRate):Infinity;
 carHeading+=yawRate*dt*(1+Math.max(0,1-tyreGripAt(2))*.7*Math.min(1,speedAbs/10));
 if(gravelSliding){
  carHeading+=gravelYawRate*dt*Math.min(1,speedAbs/6);
  gravelYawRate*=Math.exp(-1.25*dt);
  if(carSpeed===0){travelHeading=carHeading;gravelSliding=false;gravelYawRate=0;}
 }
 const headingDelta=Math.atan2(Math.sin(carHeading-travelHeading),Math.cos(carHeading-travelHeading));
 if(silverstone&&grassShare>0){
  const side=(fr+rr-fl-rl)*.5;
  carHeading+=side*(.07-.22*(isBraking?brakePressure:0))*Math.sign(motionSpeed)*Math.min(1,speedAbs/20)*dt;
 }
 const movementSurface=surfaceBefore;
 const directionCatchup=gravelSliding?.08:(movementSurface==='KERB'?3.8:8.5)*(1-rearGrass)+(0.35+0.30*speedRatio)*rearGrass;
 const baseCatch=Math.min(1,dt*directionCatchup*tyreGripAt(2));
 travelHeading+=headingDelta*baseCatch;
 if(hasFrontLockEffects())frontSlip=smokingFront?brakePressure:0;
 const previousCarX=carX,previousCarZ=carZ;
 carX+=Math.cos(travelHeading)*motionSpeed*dt;
 carZ+=Math.sin(travelHeading)*motionSpeed*dt;
 const collision=resolveCarWalls(selectedTrack,{x:previousCarX,z:previousCarZ,h:previousCarHeading},{x:carX,z:carZ,h:carHeading});
 carX=collision.x;carZ=collision.z;carHeading=collision.h;
 if(collision.hit){resetGravelSlide();carSpeed=0;solidWallImpactTimer=.42;travelHeading=carHeading;}
 wearTyres(dt,Math.hypot(carX-previousCarX,carZ-previousCarZ),isBraking?brakePressure:0,tireLocked,surfaces,gravelSliding);
 solidWallImpactTimer=Math.max(0,solidWallImpactTimer-dt);
 const currentSurface=getSurfaceAt(carX,carZ);offroad=currentSurface==='GRASS'||currentSurface==='GRAVEL';
 const displayedKmh=carSpeed<0?Math.abs(carSpeed)*3.6:(Math.abs(carSpeed)/MAX_WORLD_SPEED)*MAX_DASH_SPEED;
 skidSparks?.advance(dt,displayedKmh,isBraking&&brakeTarget>=.9);
 document.getElementById('speed').textContent=String(Math.round(displayedKmh)).padStart(3,'0');
 document.getElementById('gear').textContent=carSpeed<-.15?'R':Math.abs(carSpeed)<.15?'N':'D';
 const surfaceEl=document.getElementById('surface');
 if(solidWallImpactTimer>0){surfaceEl.textContent='WALL IMPACT';surfaceEl.style.color='#ff8f7d';}
 else if(tireLocked){surfaceEl.textContent='TYRE LOCK';surfaceEl.style.color='#ff6b67';}
 else if(tireRecovery>0.05){surfaceEl.textContent='GRIP RECOVERY';surfaceEl.style.color='#ffc66d';}
 else if(gravelShare>0){surfaceEl.textContent='GRAVEL';surfaceEl.style.color='#d6bd93';}
 else if(currentSurface==='ROAD'){surfaceEl.textContent='ROAD';surfaceEl.style.color='#68f0f0';}
 else if(playerKerbSusp.active){surfaceEl.textContent='KERB RUMBLE';surfaceEl.style.color='#ffc66d';}
 else if(currentSurface==='KERB'){surfaceEl.textContent=selectedTrack==='shanghai'?'SHOULDER':'KERB';surfaceEl.style.color='#ffc66d';}
 else {surfaceEl.textContent='GRASS';surfaceEl.style.color='#8be1a2';}
 document.getElementById('radius').textContent=Number.isFinite(actualTurnRadius)&&Math.abs(steeringInput)>.08?Math.round(actualTurnRadius)+' m':'—';
 const speedFx=document.getElementById('speedFx');
 const speedBlend=clamp((displayedKmh-150)/190,0,1);
 speedFx.style.opacity=String(selectedTrack!=='silverstone'&&cameraMode==='chase'?0.42*Math.pow(speedBlend,0.85):0);
 if (!grandPrix) updatePracticeTiming(performance.now());
}
const IDENTITY=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function carModelMatrix(x,y,z,a){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,s,0,0,1,0,0,-s,0,c,0,x,y,z,1]);}
function translationMatrix(x,y,z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);}
function rotationZMatrix(a){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]);}
const DASH_SHIFT_KMH=[0,72,112,152,192,232,272,312,360];
let displayGear=1;
function qflEngineAtSpeed(kmh){
 const {idleRpm,runningRpm,shiftRpm}=QUICK_FLYING_LAP;
 let gear=1;
 while(gear<7&&kmh>DASH_SHIFT_KMH[gear])gear++;
 const low=DASH_SHIFT_KMH[gear-1],high=DASH_SHIFT_KMH[gear];
 const rev=clamp((kmh-low)/(high-low),0,1);
 const minimum=gear===1?idleRpm:runningRpm;
 const rpm=Math.round(minimum+(shiftRpm-minimum)*rev);
 return {gear,rev,rpm};
}

function updateDrivingHud(kmh){
 updateTyreHud();
 const hud=document.getElementById('drivingHud');hud.hidden=!practiceConfigured;
 const shifts=DASH_SHIFT_KMH;
 if(kmh<3)displayGear=1;
 while(displayGear<8&&kmh>shifts[displayGear])displayGear++;
 while(displayGear>1&&kmh<shifts[displayGear-1]-8)displayGear--;
 const flyingTelemetry=grandPrix && ['qualifying','grid'].includes(grandPrix.phase) ? qflEngineAtSpeed(kmh) : null;
 if(flyingTelemetry)displayGear=flyingTelemetry.gear;
 else if(replayView?.sample)displayGear=replayView.sample.gear||1;else if(gameAudioEngine)displayGear=gameAudioEngine.timeline.gear;
 if(grandPrix?.phase==='qualifying' && grandPrix.quickLap.phase==='FLYING_LAP')qflSetText('quickLapRpm',String(flyingTelemetry.rpm));
 document.getElementById('lockupAlert').hidden=!tireLocked;
 const label=carSpeed<-.15?'R':Math.abs(carSpeed)<.15?'N':String(displayGear);
 document.getElementById('hudGear').textContent=label;
 document.getElementById('hudSpeed').textContent=String(Math.round(kmh)).padStart(3,'0');
 const progress=label==='N'||label==='R'?0:(flyingTelemetry?.rev??clamp((kmh-shifts[displayGear-1])/(shifts[displayGear]-shifts[displayGear-1]),0,1));
 document.querySelectorAll('#shiftLights i').forEach((lamp,i)=>lamp.classList.toggle('lit',i<Math.round(progress*12)));
}
let activeCarCameraPosition=[0,6,12];
let studioFloor;
function drawStudio(stage,aspect){
 if(!studioFloor){
  const handle=gl.createProgram();
  gl.attachShader(handle,shader(gl.VERTEX_SHADER,`attribute vec2 point;
   uniform mat4 vp; uniform bool backdrop; varying vec2 floorPoint;
   void main(){floorPoint=point;gl_Position=backdrop?vec4(point/120.,0.,1.):vp*vec4(point.x,0.,point.y,1.);}`));
  gl.attachShader(handle,shader(gl.FRAGMENT_SHADER,`precision highp float;
   ${hdrGLSL}
   varying vec2 floorPoint; uniform vec2 footprint; uniform vec4 axles;
   uniform bool backdrop; uniform float invHeight;
   float falloff(vec2 p){return exp(-dot(p,p)*2.);}
   void main(){
    vec2 p=floorPoint;
    float castShadow=falloff((p+vec2(.43,.55))/vec2(footprint.x*1.26,footprint.y*1.72));
    float under=falloff(p/vec2(footprint.x*.94,footprint.y*.92));
    float contact=falloff((vec2(p.x,abs(p.y))-axles.xy)/vec2(.32,.24))
                 +falloff((vec2(p.x,abs(p.y))-axles.zw)/vec2(.34,.26));
    float screenY=gl_FragCoord.y*invHeight;
    vec3 base=mix(vec3(.62,.65,.68),vec3(.215,.263,.302),smoothstep(.19,.98,screenY));
    float pool=falloff((p-vec2(.3,1.8))/vec2(7.8,5.1))*.11;
    float shadow=1.-.23*castShadow-.29*under-.42*contact;
    vec3 rgb=backdrop?base:(base+pool)*shadow;
    gl_FragColor=vec4(uHDR?decodeSRGB(rgb):rgb,1.);

   }`));
  gl.linkProgram(handle);
  if(!gl.getProgramParameter(handle,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(handle));
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-120,-120,120,-120,-120,120,120,120]),gl.STATIC_DRAW);
  studioFloor={handle,buffer,hdr:gl.getUniformLocation(handle,'uHDR'),point:gl.getAttribLocation(handle,'point'),
   vp:gl.getUniformLocation(handle,'vp'),footprint:gl.getUniformLocation(handle,'footprint'),
   axles:gl.getUniformLocation(handle,'axles'),backdrop:gl.getUniformLocation(handle,'backdrop'),
   invHeight:gl.getUniformLocation(handle,'invHeight')};
 }
 const asset=teamPreviewAsset,reference=mercedesCarAsset?.bounds;
 const b=asset?.bounds;
 const length=reference?reference.max[0]-reference.min[0]:5.7;
 const scale=b?length/(b.max[0]-b.min[0]):1;
 const mid=b?scale*(b.min[0]+b.max[0])*.5:0;
 const sign=selectedPlayerTeam==='redbull'||selectedPlayerTeam==='mclaren'?1:-1;
 const width=b?(b.max[2]-b.min[2])*scale*.5:1;
 const radius=Math.max(length*1.7,length*1.72/aspect,length*.70/Math.max(.2,stage.height/innerHeight));
 const horizontal=radius*Math.cos(studioPitch);
 const eye=[horizontal*Math.sin(studioYaw),.58+radius*Math.sin(studioPitch),horizontal*Math.cos(studioYaw)];
 const projection=perspective(42*rad,aspect,.1,180);
 projection[9]=(stage.top+stage.bottom)/innerHeight-1;
 const vp=multiply(projection,lookAt(eye,[0,.58,0],[0,1,0]));
 const floor=studioFloor;
 gl.useProgram(floor.handle);gl.uniformMatrix4fv(floor.vp,false,vp);
 gl.uniform1i(floor.hdr,+sceneTarget.active);
 gl.uniform2f(floor.footprint,length*.5,width);
 const wheels=asset?.wheelCenters;
 const contact=(group,fallback)=>wheels?.[group]?
  [(wheels[group][0]*scale-mid)*sign,Math.abs(wheels[group][2]*scale)]:[fallback*length,width*.76];
 gl.uniform4f(floor.axles,...contact(1,.24),...contact(3,-.31));
 gl.bindBuffer(gl.ARRAY_BUFFER,floor.buffer);gl.enableVertexAttribArray(floor.point);
 gl.vertexAttribPointer(floor.point,2,gl.FLOAT,false,0,0);
 gl.uniform1f(floor.invHeight,1/gl.drawingBufferHeight);
 gl.depthMask(false);gl.uniform1i(floor.backdrop,1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 gl.depthMask(true);gl.uniform1i(floor.backdrop,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 activeCarSuspension=null;activeCarCameraPosition=eye;
 if(b)drawSingleCarAt(vp,asset,-mid*sign,-b.min[1]*scale,0,sign<0?Math.PI:0,0,0,playerReceiver,scale);
}
const updateRaceMinimap=createRaceMinimap(gpElement('raceMinimap'));
function minimapGeometry(track){
 if(track==='spa')return {line:spaCenterline,rotation:-110*rad};
 if(track==='singapore')return {line:singaporeCenterline};
 if(track==='oval')return {line:Array.from({length:160},(_,i)=>{
  const {x,z}=gpOvalPose(i*TOTAL/160,0);return [x,z];
 })};
 if(track==='silverstone')return {line:circuit.center};
 if(track==='shanghai')return {line:Array.from({length:SHANGHAI_SAMPLE_COUNT},(_,i)=>{
  const index=i*SHANGHAI_ROUTE_STRIDE;return [SHANGHAI_ROUTE[index],SHANGHAI_ROUTE[index+1]];
 })};
 return {triangles:venueContacts[track]?.road?.triangles??[]};
}
const racingGuides=new Map();
let guideBuffer;
const guideControl=document.createElement('div');
guideControl.className='assist-controls';
guideControl.dataset.noI18n='';
guideControl.innerHTML=`
 <label><input type="checkbox"> <span lang="en">Racing line</span><span lang="zh">辅助线</span></label>
 <div class="assist-sliders"><label><span lang="en">Line opacity</span><span lang="zh">辅助线不透明度</span>
 <input type="range" min="0" max="100" step="1" value="50"><output></output></label></div>`;
gpElement('settingsAssistsSlot').append(guideControl);
const [guideToggle,guideOpacity]=guideControl.querySelectorAll('input');
const guideOutput=guideControl.querySelector('output');
guideToggle.checked=true;
try{
 guideToggle.checked=localStorage.getItem('silverstone.guide')!=='off';
 guideOpacity.value=localStorage.getItem('silverstone.guideOpacity')??'50';
}catch{}
guideToggle.onchange=()=>{try{localStorage.setItem('silverstone.guide',guideToggle.checked?'on':'off');}catch{}};
function updateGuideOpacity(){guideOutput.value=guideOpacity.value+'%';}
updateGuideOpacity();
guideOpacity.oninput=()=>{
 updateGuideOpacity();
 try{localStorage.setItem('silverstone.guideOpacity',guideOpacity.value);}catch{}
};
const importedGuideLines={singapore:[...singaporeCenterline].reverse(),spa:spaCenterline};
function currentRacingGuide(){
 let guide=racingGuides.get(selectedTrack);
 if(!guide){
  const physics={lock:steeringLock,wheelbase,decel:fullBrakeDecel,pedal:pedalResponse};
  const onRoad=(x,z)=>getSurfaceAt(x,z)==='ROAD'&&venueContactAt(selectedTrack,'road',x,z)!==null;
  guide=selectedTrack==='silverstone'?createGuide(circuit,physics):createImportedGuide(importedGuideLines[selectedTrack],physics,onRoad);
  racingGuides.set(selectedTrack,guide);
 }
 return guide;
}
function guidePointIndex(guide){
 if(selectedTrack==='silverstone')return Math.floor(circuit.project(carX,carZ).progress/guide.step)%guide.points.length;
 let nearest=Infinity,index=0;
 for(const [i,{x,z}] of guide.points.entries()){
  const distance=(carX-x)**2+(carZ-z)**2;
  if(distance<nearest){nearest=distance;index=i;}
 }
 return index;
}
function guideTangent(points,index){
 const count=points.length;
 const silverstone=selectedTrack==='silverstone';
 const before=points[(index+(silverstone?0:count-2))%count];
 const after=points[(index+(silverstone?1:2))%count];
 return [after.x-before.x,after.z-before.z];
}
let wrongWaySample=0,wrongWayTime=0,wrongWayRecovery=0,wrongWayNotice='';
function updateWrongWay(dt){
 if(Math.abs(carSpeed)<1.2){wrongWaySample=wrongWayTime=wrongWayRecovery=0;return;}
 wrongWaySample+=dt;
 if(wrongWaySample<.08)return;
 const sampleTime=wrongWaySample;
 wrongWaySample=0;
 let alignment;
 const surface=getSurfaceAt(carX,carZ);
 if(surface!=='ROAD'&&surface!=='KERB'){wrongWayTime=wrongWayRecovery=0;return;}
 const motionHeading=travelHeading+(carSpeed<0?Math.PI:0);
 if(selectedTrack==='silverstone'||Object.hasOwn(importedGuideLines,selectedTrack)){
  const guide=currentRacingGuide(),index=guidePointIndex(guide),point=guide.points[index];
  if(Math.hypot(carX-point.x,carZ-point.z)>24){wrongWayTime=wrongWayRecovery=0;return;}
  const [dx,dz]=guideTangent(guide.points,index);
  alignment=(Math.cos(motionHeading)*dx+Math.sin(motionHeading)*dz)/Math.hypot(dx,dz);
 }else{
  const heading=selectedTrack==='shanghai'?shanghaiNearest(carX,carZ).heading:gpOvalPose(ovalLapProgress(carX,carZ),0).heading;
  alignment=Math.cos(motionHeading-heading);
 }
 if(alignment>.25){
  wrongWayTime=0;
  wrongWayRecovery+=sampleTime;
  if(wrongWayRecovery>=.6)wrongWayNotice='';
  return;
 }
 wrongWayRecovery=0;
 if(alignment>-.55){wrongWayTime=0;return;}
 wrongWayTime+=sampleTime;
 if(wrongWayTime<.6||wrongWayNotice)return;
 const state=grandPrix;
 wrongWayNotice='WRONG WAY';
 if(state?.phase==='qualifying'&&state.quickLap.phase==='FLYING_LAP'){
  state.quickLap.legal=false;
  state.quickLap.invalidReason='WRONG WAY';
  wrongWayNotice='WRONG WAY – LAP INVALID';
 }else if(state?.phase==='race'){
  state.player.penaltyMs=(state.player.penaltyMs||0)+5000;
  wrongWayNotice='WRONG WAY – +5s PENALTY';
 }
}
function drawRacingGuide(vp){
 const guide=currentRacingGuide();
 guideBuffer??=gl.createBuffer();
 const {points,step,limit}=guide,count=points.length;
 const silverstone=selectedTrack==='silverstone',first=guidePointIndex(guide);
 const kmh=Math.abs(carSpeed)*MAX_DASH_SPEED/MAX_WORLD_SPEED;
 const vertices=[];
 const grip=tyreGripAt(0),weather=WEATHER[weatherKey].grip;
 const lead=silverstoneGroundSpeed(kmh)*.30/step;
 const leadIndex=Math.floor(lead),leadFraction=lead-leadIndex;
 for(let ahead=0;ahead<48;ahead++){
  const i=(first+ahead)%count,p=points[i];
  const [dx,dz]=guideTangent(points,i);
  const len=Math.hypot(dx,dz);
  // Look ahead by the equivalent lost distance during pedal-pressure buildup.
  const current=limit(i,grip,weather),aheadLimit=limit(i+leadIndex,grip,weather);
  const safe=Math.min(current,aheadLimit+(limit(i+leadIndex+1,grip,weather)-aheadLimit)*leadFraction);
  const red=kmh>safe;
  if(!p.arrow)p.arrow=[[1.05,0],[-.85,.62],[-.24,0],[1.05,0],[-.24,0],[-.85,-.62]].map(([along,side])=>{
   const x=p.x+(along*dx-side*dz)/len,z=p.z+(along*dz+side*dx)/len;
   const y=silverstone?roadAt(x,z):venueContactAt(selectedTrack,'road',x,z);
   return y===null?null:[x,y+.045,z];
  });
  if(p.arrow.includes(null))continue;
  for(const [x,y,z] of p.arrow)vertices.push(x,y,z,red?1:.08,red?.035:.95,.055);
 }
 gl.useProgram(prog);gl.uniformMatrix4fv(locMvp,false,vp);gl.uniformMatrix4fv(locModel,false,IDENTITY);gl.uniform1f(locOpacity,tutorial?Math.max(.5,Number(guideOpacity.value)/100):Number(guideOpacity.value)/100);
 gl.bindBuffer(gl.ARRAY_BUFFER,guideBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STREAM_DRAW);
 gl.enableVertexAttribArray(locPos);gl.vertexAttribPointer(locPos,3,gl.FLOAT,false,24,0);
 gl.enableVertexAttribArray(locCol);gl.vertexAttribPointer(locCol,3,gl.FLOAT,false,24,12);
 gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
 gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(locOpacity,1);
}
function draw(now,dt){
 if(!labMode){
  const active=(gameStarted||countdownActive||replayView)&&pausePage!=='settings'&&
   (replayView||!gamePaused||!gpElement('grandPrixRacePanel').classList.contains('hidden'));
  const player=active?{x:carX,z:carZ,team:selectedPlayerTeam,slot:grandPrix?.player.slot}:null;
  const field=replayView?replayView.field:grandPrix?.field;
  const ghost=!grandPrix&&!replayView&&npcGhostActive?{x:npcX,z:npcZ,team:selectedNpcTeam}:null;
  let ranks;
  if(active&&replayView?.match)ranks=new Map(field.flatMap(car=>car.mapRank?[[car.slot,car.mapRank]]:[]));
  else if(active&&!replayView&&grandPrix?.phase==='race'){
   ranks=new Map(gpRaceOrder(field).map((car,index)=>[car.slot,index+1]));
  }
  updateRaceMinimap(selectedTrack,minimapGeometry,player,field,ghost,ranks);
 }
 gl.useProgram(prog);
 const dpr=Math.min(window.devicePixelRatio||1,2)*renderResolutionScale,w=Math.max(1,Math.floor(canvas.clientWidth*dpr)),h=Math.max(1,Math.floor(canvas.clientHeight*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const settings=labMode?labOptions:preferences;
 sceneTarget.begin(settings.hdr,renderResolutionScale,settings);
 const daylight=setDaylight(sceneTarget.active,weatherKey,sunPresetIndex,sunDirection,settings.softSun);
 gl.viewport(0,0,w,h);gl.colorMask(true,true,true,true);gl.clearStencil(0);gl.stencilMask(255);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
 if(!labMode&&!gpElement('teamScreen').classList.contains('hidden')){
  drawStudio(studioStage.getBoundingClientRect(),w/h);
  sceneTarget.present(.86);
  requestAnimationFrame(loop);
  return;
 }
 const aspect=w/h;let eye,center,cameraUp=[0,1,0],nearPlane=selectedTrack==='silverstone'?.45:.1;
 let currentDisplayKmh=carSpeed<0?Math.abs(carSpeed)*3.6:(Math.abs(carSpeed)/MAX_WORLD_SPEED)*MAX_DASH_SPEED;
 updateDrivingHud(currentDisplayKmh);
 const speedRatio=clamp(currentDisplayKmh/MAX_DASH_SPEED,0,1);
 let fovDegrees=42;
 if(cameraMode==='chase'){
   const fx=Math.cos(carHeading),fz=Math.sin(carHeading);
   const post200=clamp((currentDisplayKmh-120)/220,0,1);
   const ramp=Math.pow(post200,1.35);
   const brakePush=brakePressure*brakePressure*(3-2*brakePressure);
   const backTarget=6.8+1.8*ramp-.7*brakePush;
   const heightTarget=2.25+.35*ramp-.08*brakePush;
   const lookAheadTarget=6.0+3.0*ramp-1.0*brakePush;
   const backRate=brakePressure>0.04?4.8:1.35;
   chaseBackCurrent+=(backTarget-chaseBackCurrent)*(1-Math.exp(-dt*backRate));
   chaseHeightCurrent+=(heightTarget-chaseHeightCurrent)*(1-Math.exp(-dt*2.0));
   chaseLookAheadCurrent+=(lookAheadTarget-chaseLookAheadCurrent)*(1-Math.exp(-dt*(brakePressure>0.04?4.0:1.5)));
   const fovTarget=50+10*ramp-2.5*brakePush;
   chaseFovCurrent+=(fovTarget-chaseFovCurrent)*(1-Math.exp(-dt*1.65));
   const groundY=(['shanghai','silverstone','spa','singapore'].includes(selectedTrack))?playerRideY:trackGroundY(carX,carZ);
   let cameraBack=chaseBackCurrent;
   if(trackWallGrids[selectedTrack]){
     for(let d=1.8;d<=chaseBackCurrent;d+=.4){
       if(venueWallHit(selectedTrack,carX,carZ,carX-fx*d,carZ-fz*d)){cameraBack=Math.max(1.8,d-.5);break;}
     }
   }
   const slope=selectedTrack==='spa'?Math.tan(playerKerbSusp.pitch):0;
   const cameraGround=trackGroundY(carX-fx*cameraBack,carZ-fz*cameraBack);
   const cameraY=Math.max(groundY+chaseHeightCurrent-cameraBack*slope,cameraGround+.55);
   eye=[carX-fx*cameraBack,cameraY+playerVisualSuspension.heave*.14,carZ-fz*cameraBack];
   center=[carX+fx*chaseLookAheadCurrent,.48+groundY,carZ+fz*chaseLookAheadCurrent];
   fovDegrees=chaseFovCurrent;
 }else if(cameraMode==='cockpit'||cameraMode==='halo'||cameraMode==='frontwing'||cameraMode==='rear'){
   const fx=Math.cos(carHeading),fz=Math.sin(carHeading);
   const gy=(['shanghai','silverstone','spa','singapore'].includes(selectedTrack))?playerRideY:trackGroundY(carX,carZ);
   const bump=playerVisualSuspension.heave*.18;
   const mount=cameraMode==='rear'&&selectedPlayerTeam==='mclaren'&&userCarAsset?.mounts.find(n=>n.name==='back view');
   if(mount){
     const frame=playerBodyFrame(),offset=bodyDirection(frame,mount.translation);
     eye=[frame.x+offset[0],frame.y+offset[1],frame.z+offset[2]];
     const direction=bodyDirection(frame,[cameraMode==='rear'?-1:1,-.035,0]);
     center=eye.map((v,i)=>v+direction[i]*22);cameraUp=bodyDirection(frame,[0,1,0]);nearPlane=.05;fovDegrees=75;
   }else if(cameraMode!=='rear'){
     const mounted=cockpitCamera(playerBodyFrame(),cameraMode);
     if(mounted){
       eye=mounted.eye;center=mounted.center;cameraUp=mounted.up;
       fovDegrees=mounted.fov;nearPlane=mounted.near;
     }else{
       eye=[carX+fx*.45,gy+1.85+bump,carZ+fz*.45];
       center=[eye[0]+fx*22,eye[1]-.07,eye[2]+fz*22];fovDegrees=66;
     }
   }else{
     eye=[carX-fx*1.2,gy+1.36+bump,carZ-fz*1.2];
     center=[eye[0]-fx*25,eye[1]-.08,eye[2]-fz*25];fovDegrees=75;
   }
 }else{
   const cp=Math.cos(pitch),sp=Math.sin(pitch);
   const target=(cameraMode==='track')?(selectedTrack==='spa'?[0,15,-420]:(selectedTrack==='singapore'?[0,45,0]:(selectedTrack==='silverstone'?[0,.12,0]:(selectedTrack==='shanghai'?[70,.12,-300]:[0,.12,27])))):[carX,((['shanghai','silverstone','spa','singapore'].includes(selectedTrack))?playerRideY:trackGroundY(carX,carZ))+.65,carZ];
   eye=[target[0]+distance*cp*Math.sin(yaw),target[1]+distance*sp,target[2]+distance*cp*Math.cos(yaw)];
   if(cameraMode==='orbit'&&selectedTrack==='silverstone'){
     nearPlane=distance<5?.09:.35;
     eye[1]=Math.max(eye[1],trackGroundY(eye[0],eye[2])+.24);
   }
   center=target;
 }
 if(labMode && window.labBroadcast){
   const stand=window.labBroadcast;
   eye=[stand.x,trackGroundY(stand.x,stand.z)+6,stand.z];
   center=[carX,playerRideY+.7,carZ];fovDegrees=28;
 }
 const view=lookAt(eye,center,cameraUp),proj=perspective(fovDegrees*rad,aspect,nearPlane,(['silverstone','shanghai','spa','singapore'].includes(selectedTrack))?12000:650),mvp=multiply(proj,view);
 activeCarCameraPosition=eye;
 const venueLight=selectedTrack==='spa'?spaLight:selectedTrack==='singapore'?singaporeLight:selectedTrack==='silverstone'?labLight:null;
 if(previousLight&&(previousLight===singaporeLight||previousLight===spaLight)&&venueLight!==previousLight){
  gl.useProgram(importedProg);gl.uniform3f(impLoc.lighting,0,0,0);
 }
 if(venueLight||previousLight){
   if(!labMode){
    liveOptions.sun=sunPresetIndex;
    Object.assign(liveOptions,preferences);
    liveOptions.lighting=preferences.lighting && !!venueLight;
    liveOptions.lod=preferences.lod && liveOptions.lighting;
    labOptions=liveOptions;
   }
   (venueLight||previousLight)(labOptions,sunDirection,eye,carX,carZ);
   previousLight=venueLight;
   gl.useProgram(carProg);gl.uniform1f(useAoLoc,+labOptions.occlusion);
 }
 const liveField=!labMode&&venueLight ? liveRenderField() : null;
 const venueMirror=selectedTrack==='spa'?spaMirror:selectedTrack==='silverstone'?drawMirror:null;
 if(venueMirror){
   const wet=labOptions.lighting && labOptions.reflections && WEATHER[weatherKey].rain>0;
   const contact=(x,z)=>venueContactAt(selectedTrack,'road',x,z,playerRideY,true);
   venueMirror(mvp,eye,carX,carZ,wet?contact(carX,carZ):null,
     liveField||grandPrix?.field,labOptions.field,carShadows,contact,visibleImportedBounds);
 }
 // Reuse the track's packed depth for soft spray, including car silhouettes.
 const tyreFrame=!labMode&&gameStarted&&gpCanDrive()&&!replayView?
  {x:carX,z:carZ,heading:carHeading,travelHeading,speed:carSpeed,frontWheelSteer,smokingFront,frontSlip,gravelWheels}:null;
 const wetRun=sprayPass && selectedTrack==='silverstone' && labOptions?.spray &&
    labOptions.sprayDensity>0 && WEATHER[weatherKey].rain>0 && (labMode || gameStarted || replayView);
 const effects=sprayPass&&hasFrontLockEffects()&&(wetRun||tyreFrame||replayView);
 if(!effects)sprayPass?.reset();
 const smokeCar=selectedPlayerTeam==='redbull'?npcCarAsset:selectedPlayerTeam==='ferrari'?ferrariCarAsset:
    selectedPlayerTeam==='mercedes'?mercedesCarAsset:selectedPlayerTeam==='mclaren'?userCarAsset:additionalTeamAssets[selectedPlayerTeam];
 const spraying=effects && sprayPass.prepare({
    daylight,tyreFrame,wetRun,wheelOffsets,gravelAt:particleGravelHeight,smokeTyres:smokeCar?.smokeTyres,smokeScale:raceCarScale(selectedPlayerTeam),
    field:replayView?.match?liveField?.filter(car=>car.player):liveField||grandPrix?.field,options:labOptions,eye,view,vp:mvp,bakedSun:selectedTrack==='silverstone',
    rain:WEATHER[weatherKey].rain,cloud:WEATHER[weatherKey].cloud,mode:window.labBroadcast?'broadcast':cameraMode,
    sun:sunDirection,labOffset,labPose:labSprayPose,labTime:labMode?rainClock:null,replay:replayView,
    dt:gamePaused||resumeCountdownActive?0:dt,playerSpeed:carSpeed>0?silverstoneGroundSpeed(currentDisplayKmh):0,
    ghostSpeed:silverstoneGroundSpeed(npcSpeedKmh)
 });
 const motionEnabled=blurTrack && selectedTrack==='silverstone' && labOptions?.motionBlur>0 &&
   cameraMode!=='track' && !(labMode&&window.labBroadcast) && currentDisplayKmh>60 &&
   (labMode || (replayView?replayView.playing:gameStarted&&!gamePaused&&!resumeCountdownActive));
 gl.colorMask(true,true,true,false);
 renderAtmosphericSky(eye,center,aspect,fovDegrees,cameraUp);
 renderSunDisc(mvp,eye,h);gl.useProgram(prog);
 gl.uniformMatrix4fv(locMvp,false,mvp);
 gl.uniformMatrix4fv(locModel,false,IDENTITY);gl.uniform1f(locOpacity,1);
 renderShanghaiOutskirts(mvp,eye); // decorative skyline sits beyond authored buildings, before track and shadows
 const shadowStencilReady=cachedStencilBits>=2;
 if(shadowStencilReady&&selectedTrack!=='shanghai'){
  gl.enable(gl.STENCIL_TEST);gl.stencilMask(255);
  gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
 }
 if(selectedTrack==='silverstone'){
   gl.colorMask(true,true,true,!!(motionEnabled||spraying));
   gl.useProgram(silverstoneProg);
   gl.uniform1f(velocityDepth,spraying?18:motionEnabled?3:0);
   renderOriginalSilverstone(mvp);
   gl.colorMask(true,true,true,false);
 }else if(selectedTrack==='spa'||selectedTrack==='singapore'){
   gl.colorMask(true,true,true,!!spraying);
   renderImportedCircuit(selectedTrack,mvp,!!spraying);
   gl.colorMask(true,true,true,false);
 }else{bindMesh(trackBuffers);gl.drawArrays(gl.TRIANGLES,0,trackBuffers.count);}
 if(shadowStencilReady&&selectedTrack!=='shanghai')gl.disable(gl.STENCIL_TEST);
 if(shadowStencilReady&&selectedTrack==='shanghai'&&shanghaiGroundShadowReceiver){
  gl.enable(gl.STENCIL_TEST);gl.stencilMask(1);
  gl.stencilFunc(gl.ALWAYS,1,1);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
  gl.colorMask(false,false,false,false);gl.depthMask(false);
  gl.depthFunc(gl.LEQUAL);
  gl.bindBuffer(gl.ARRAY_BUFFER,shanghaiGroundShadowReceiver.pb);
  gl.enableVertexAttribArray(locPos);gl.vertexAttribPointer(locPos,3,gl.FLOAT,false,0,0);
  gl.disableVertexAttribArray(locCol);gl.vertexAttrib3f(locCol,1,1,1);
  gl.drawArrays(gl.TRIANGLES,0,shanghaiGroundShadowReceiver.count);
  gl.colorMask(true,true,true,false);gl.depthMask(true);
  gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);
 }
 if(motionEnabled){
   const ramp=Math.min(1,(currentDisplayKmh-60)/110);
   const travel=silverstoneGroundSpeed(currentDisplayKmh)*labOptions.motionBlur*ramp*ramp*(3-2*ramp)/85;
   gl.colorMask(true,true,true,!spraying);
   blurTrack(mvp,travelHeading,travel,spraying?18:3);
   gl.colorMask(true,true,true,false);
   gl.useProgram(prog);
 }
 if(!labMode&&(selectedTrack==='silverstone'||Object.hasOwn(importedGuideLines,selectedTrack))&&(tutorial||(guideToggle.checked&&Number(guideOpacity.value)>0))&&(gameStarted||countdownActive||replayView))drawRacingGuide(mvp);
 if(liveField && labOptions.lighting)drawLiveShadows(mvp,liveField);
 else if(!liveField || labOptions.shadow)renderRealCarShadows(mvp);
 if(spraying){
   gl.colorMask(true,true,true,true);
   gl.useProgram(carProg);gl.uniform1i(sprayDepth,1);gl.useProgram(prog);
 }
 if (grandPrix) gpDrawField(mvp);
 else drawNpcCar(mvp);
  if((!grandPrix||grandPrix.player.active)&&cameraMode!=='rear'&&!drawCustomCar(mvp)){
   const carM=carModelMatrix(carX,.077+((['shanghai','silverstone','spa','singapore'].includes(selectedTrack))?playerRideY:trackGroundY(carX,carZ)),carZ,carHeading);
   gl.uniformMatrix4fv(locModel,false,carM);bindMesh(carBuffers);gl.drawArrays(gl.TRIANGLES,0,carBuffers.count);
   bindMesh(wheelBuffers);
   const wheelSet=[{x:-1.337,z:-.96,front:false},{x:-1.337,z:.96,front:false},{x:1.093,z:-.96,front:true},{x:1.093,z:.96,front:true}];
   for(const wheel of wheelSet){let wm=multiply(carM,translationMatrix(wheel.x,.34,wheel.z));if(wheel.front)wm=multiply(wm,carModelMatrix(0,0,0,frontWheelSteer));wm=multiply(wm,rotationZMatrix(wheelSpin));gl.uniformMatrix4fv(locModel,false,wm);gl.drawArrays(gl.TRIANGLES,0,wheelBuffers.count);}
 }
 wakeWater=0;
 if(spraying){
   gl.useProgram(carProg);gl.uniform1i(sprayDepth,0);
   wakeWater=sprayPass.draw();
   gl.useProgram(prog);
 }
 if(labMode||selectedTrack!=='silverstone'||preferences.rain)renderWeather(mvp,eye,dt);
 gl.colorMask(true,true,true,true);
 sceneTarget.present(daylight.exposure);
 if(replayView&&!replayView.match){
  replaySparks?.draw(mvp,carX,()=>selectedTrack==='silverstone'?roadAt(carX,carZ):trackGroundY(carX,carZ),carZ,carHeading);
 }else if(gameStarted&&gpCanDrive()&&!replayView){
  skidSparks?.draw(mvp,carX,()=>selectedTrack==='silverstone'?roadAt(carX,carZ):trackGroundY(carX,carZ),carZ,carHeading);
 }else skidSparks?.reset();
 if(!labMode)requestAnimationFrame(loop);
}
function clearDriveKeys(){for(const k in keys)keys[k]=false;}
let countdownActive=false, lightsStartedAt=0;
const START_LIGHT_STEP_SECONDS=0.65, START_LIGHTS_OUT_SECONDS=4.15;
let practiceConfigured=false;
let lapLimit=Infinity,sessionFinished=false,resultTimer;
let timingActive=false, sessionStartedAt=0, lapStartedAt=0, lapTimes=[], lastLapDeltaMs=null, previousLapProgress=null, lastLapCrossAt=0;
let recordedLaps=[],replayView=null;
let practiceCheckpoints,practiceRouteStarted=false,practicePenaltyMs=0,practiceMissedGates=0,practiceCutUntil=0;
function reportPracticeCut(now){
 practicePenaltyMs+=10000;practiceCutUntil=now+4500;
}
let currentPlayerLapSamples=[],lastPlayerLapSamples=[],npcLapReplay=null,npcReplayStartAt=0,npcReplayDurationMs=0;
let npcGhostActive=false,bestLapMs=Infinity,bestLapSamples=[],playerLapDistance=0;
let lastDriveX=null,lastDriveZ=null;
const MIN_GHOST_LAP_DISTANCE={spa:650,silverstone:450,singapore:350,shanghai:200,oval:65};
function samplePlayerForGhost(now){
 if(!timingActive)return;
 if(lastDriveX!==null){const delta=Math.hypot(carX-lastDriveX,carZ-lastDriveZ);
  if(delta<30)playerLapDistance+=delta;}
 lastDriveX=carX;lastDriveZ=carZ;
 const elapsed=now-lapStartedAt,tail=currentPlayerLapSamples[currentPlayerLapSamples.length-1];
 if(!tail||elapsed-tail.t>=50||tail.sparkEmission!==!!skidSparks?.emitting)currentPlayerLapSamples.push(makePlayerLapSample(elapsed));
}
function spawnBestLapGhost(now){
 if(!bestLapSamples.length)return;
 npcLapReplay=bestLapSamples;npcReplayDurationMs=bestLapMs;npcReplayStartAt=now;
 npcGhostActive=true;
 const ghostLabel=document.getElementById('ghostState');if(ghostLabel)ghostLabel.textContent='GHOST: BEST '+formatStopwatch(bestLapMs)+' · replaying';
 const first=bestLapSamples[0];npcX=first.x;npcZ=first.z;
 npcHeading=first.heading;npcWheelSpin=first.wheelSpin||0;
 npcFrontWheelSteer=first.frontWheelSteer||0;npcSpeedKmh=first.speedKmh||0;
 npcRideY=rideTargetY(npcX,npcZ);
}
function showSessionResult(){
 const box=document.getElementById('sessionResult'),total=lapTimes.reduce((a,b)=>a+b,0);
 box.replaceChildren();const title=document.createElement('strong');title.textContent=Number.isFinite(lapLimit)?lapTimes.length+' LAPS COMPLETE · '+formatStopwatch(total):'LAP '+lapTimes.length+' · '+formatStopwatch(lapTimes.at(-1));box.append(title);
 const rows=Number.isFinite(lapLimit)?lapTimes:[lapTimes.at(-1)];
 rows.forEach((ms,i)=>{const row=document.createElement('div');row.textContent='LAP '+(Number.isFinite(lapLimit)?i+1:lapTimes.length)+'  '+formatStopwatch(ms);box.append(row);});
 if(Number.isFinite(lapLimit)){const hint=document.createElement('small');hint.textContent='R · RESTART SESSION';box.append(hint);}
 clearTimeout(resultTimer);box.hidden=false;box.style.animation='none';void box.offsetWidth;box.style.animation='';resultTimer=setTimeout(()=>{box.hidden=true;},2600);
}
function finishRecordedPlayerLap(now,route=null){
 if(!timingActive||sessionFinished)return;
 const ms=now-lapStartedAt,penalty=practicePenaltyMs;
 const enough=playerLapDistance>=(MIN_GHOST_LAP_DISTANCE[selectedTrack]||100)&&ms>8000&&(!route||route.coverage>=.75);
 if(enough){
  const samples=currentPlayerLapSamples.slice();samples.push(makePlayerLapSample(ms));
  const scored=ms+penalty;
  recordedLaps.push({duration:ms,penalty,samples});
  // The ghost is a physical replay, so use the recorded lap's actual clock.
  if(!penalty&&samples.length>=3&&scored<bestLapMs){
   bestLapMs=ms;bestLapSamples=samples;
   spawnBestLapGhost(now);
  }
  lastLapDeltaMs=lapTimes.length?scored-lapTimes[lapTimes.length-1]:null;
  lapTimes.push(scored);renderLapHistory();
    if(lapTimes.length>=lapLimit){sessionFinished=true;timingActive=false;showSessionResult();}
    else if(!Number.isFinite(lapLimit))showSessionResult();
  console.info('COMPLETED LAP',selectedTrack,'lap',lapTimes.length,'best',Math.round(bestLapMs),'ghost active',npcGhostActive);
 }else console.info('Crossed start/finish; waiting for a complete lap',selectedTrack,Math.round(playerLapDistance));
 lapStartedAt=now;lastLapCrossAt=now;playerLapDistance=0;
 currentPlayerLapSamples=[makePlayerLapSample(0)];lastDriveX=carX;lastDriveZ=carZ;
}

let gamePaused=false, resumeCountdownActive=false, resumeCountdownStartedAt=0, pauseStartedAt=0;
const pauseOverlay=document.createElement('div');
pauseOverlay.style.cssText='position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(3,8,13,.64);color:#f5fbff;font-family:Arial,Helvetica,sans-serif;text-align:center;pointer-events:auto;';
pauseOverlay.innerHTML='<div style="padding:30px 48px;border:1px solid #48606e;border-radius:18px;background:rgba(8,18,27,.96);box-shadow:0 18px 70px #0008"><div id="pauseTitle" style="font-size:38px;font-weight:900;letter-spacing:4px">PAUSED</div><div id="pauseSubtitle" style="margin-top:12px;font-size:14px;letter-spacing:1px;color:#9feaf0">Press SPACE to resume</div></div>';
pauseOverlay.id='pauseOverlay';
const pauseActions=document.createElement('div');pauseActions.id='pauseActions';
pauseActions.innerHTML='<button id="pauseQuit">QUIT</button><button id="pauseTrack">VIEW TRACK</button><button id="pauseSettings">SETTINGS</button><button id="pauseReplay">REPLAY</button>';
pauseOverlay.firstElementChild.appendChild(pauseActions);
document.body.appendChild(pauseOverlay);
let pausePage='menu',pauseCameraMode='chase';
const pauseBack=document.createElement('button');pauseBack.id='pauseBack';pauseBack.textContent='BACK TO PAUSE MENU · ESC';pauseBack.hidden=true;document.body.appendChild(pauseBack);
function showPauseMenu(){
 closeReplay();
 pausePage='menu';pauseBack.hidden=true;closeSettings();cameraMode=pauseCameraMode;syncCameraChoice();
 showPauseOverlay('PAUSED','ESC / SPACE · resume with a 3-second countdown');
}
function resumePractice(){
 closeReplay();
 pauseBack.hidden=true;closeSettings();cameraMode=pauseCameraMode;syncCameraChoice();
 resumeCountdownActive=true;resumeCountdownStartedAt=performance.now();
 showPauseOverlay('RESUMING IN 3','Wait for the 3-second countdown');
}
pauseBack.addEventListener('click',showPauseMenu);
document.getElementById('pauseTrack').addEventListener('click',()=>{pausePage='track';hidePauseOverlay();pauseBack.hidden=false;fullTrack();});
document.getElementById('pauseSettings').addEventListener('click',()=>{pausePage='settings';hidePauseOverlay();openSettings(document.getElementById('pauseSettings'));});
document.getElementById('pauseQuit').addEventListener('click',()=>{
 if (grandPrix) {gpReturnToMenu();return;}
 gameStarted=false;practiceConfigured=false;gamePaused=false;resumeCountdownActive=false;countdownActive=false;pauseStartedAt=0;
 clearDriveKeys();clearPracticeTiming();hidePauseOverlay();pauseBack.hidden=true;closeSettings();
 document.getElementById('startLights').classList.add('hidden');document.getElementById('practiceTiming').classList.add('hidden');
 document.getElementById('teamScreen').classList.add('hidden');document.getElementById('trackScreen').classList.remove('hidden');fullTrack();
});
function showPauseOverlay(title,subtitle){document.getElementById('pauseTitle').textContent=title;document.getElementById('pauseSubtitle').textContent=subtitle;pauseActions.hidden=resumeCountdownActive;pauseOverlay.style.display='flex';}
function hidePauseOverlay(){pauseOverlay.style.display='none';}
const replayPanel=document.createElement('div');replayPanel.id='replayPanel';replayPanel.hidden=true;
replayPanel.innerHTML='<strong>LAP REPLAY</strong><select id="replayLap" aria-label="Recorded lap"></select><span id="replayEmpty">Complete a lap to unlock replay.</span><button id="replayPlay">PAUSE</button><button id="replayRestart">RESTART</button><select id="replayCamera" aria-label="Replay camera"><option value="chase">Chase</option><option value="cockpit">Cockpit</option><option value="halo">Halo / T-Cam</option><option value="frontwing">Front Wing</option><option value="rear">Rear View</option><option value="orbit">Orbit Car</option><option value="track">Track Overview</option></select><input id="replaySeek" type="range" min="0" max="1000" value="0" aria-label="Replay position"><span id="replayTime"></span><button id="replayMatchBack" hidden>BACK TO RESULTS</button><small>Drag to orbit · Scroll to zoom · Esc to return</small>';
document.body.append(replayPanel);
function closeReplay(){replaySparks?.reset();if(replayView?.match&&grandPrix){cameraMode='orbit';syncCameraChoice();gpElement('gpEndActions').hidden=false;gpElement('grandPrixRacePanel').classList.remove('hidden');}if(replayView){gameAudioEngine?.reset();if(gameAudioEngine&&replayView.savedAudio)Object.assign(gameAudioEngine.timeline,replayView.savedAudio);yaw=replayView.savedYaw;pitch=replayView.savedPitch;distance=replayView.savedDistance;}replayView=null;replayPanel.hidden=true;}
function recordMatchFrame(finish=false){
 const state=grandPrix,lap=state?.matchReplay;
 if(labMode||state?.phase!=='race'||!gameStarted||gamePaused||resumeCountdownActive||replayView||(!finish&&state.player.finishAt!==null)||!lap)return;
 if(!finish&&lap.samples.length&&state.elapsed-lap.duration<50)return;
 const sample=makePlayerLapSample(state.elapsed);
 const ranks=new Map(gpRaceOrder(state.field).map((car,index)=>[car,index+1]));
 sample.field=state.field.map(car=>[car.pose.x,car.pose.y??0,car.pose.z,car.pose.heading,car.spin,car.steer,car.speed,car.retired,ranks.get(car)]);
 lap.samples.push(sample);
 lap.duration=sample.t;
 if(finish)lap.finishTime=state.player.finishAt;
}
function openMatchReplay(){
 if(!grandPrix?.matchReplay?.duration)return;
 gpElement('gpEndActions').hidden=true;
 gpElement('grandPrixRacePanel').classList.add('hidden');
 replayPanel.hidden=false;
 replayPanel.querySelector('strong').textContent='MATCH REPLAY';
 gpElement('replayMatchBack').hidden=false;
 gpElement('replayLap').hidden=true;
 gpElement('replayEmpty').hidden=true;
 for(const id of ['replayPlay','replayRestart','replaySeek','replayCamera'])gpElement(id).disabled=false;
 chooseReplayLap(grandPrix.matchReplay);
 gpElement('replayCamera').value='chase';
 setCameraView('chase');
}
function chooseReplayLap(match=null){
 replaySparks?.reset();
 skidSparks?.reset();
 if(!match&&!recordedLaps.length)return;
 const lap=match||recordedLaps[Number(document.getElementById('replayLap').value)||0];replayView={lap,match:!!match,time:0,playing:true,savedAudio:replayView?.savedAudio??(gameAudioEngine?{gear:gameAudioEngine.timeline.gear,phase:gameAudioEngine.timeline.phase,intent:gameAudioEngine.timeline.intent,elapsed:gameAudioEngine.timeline.elapsed}:null),last:performance.now(),savedYaw:replayView?.savedYaw??yaw,savedPitch:replayView?.savedPitch??pitch,savedDistance:replayView?.savedDistance??distance};document.getElementById('replayPlay').textContent='PAUSE';}
document.getElementById('pauseReplay').onclick=()=>{
 pausePage='replay';hidePauseOverlay();pauseBack.hidden=false;replayPanel.hidden=false;closeSettings();
 gpElement('replayMatchBack').hidden=true;
 replayPanel.querySelector('strong').textContent='LAP REPLAY';
 const select=document.getElementById('replayLap');select.hidden=false;select.replaceChildren();recordedLaps.forEach((lap,i)=>{const option=document.createElement('option');option.value=i;option.textContent='LAP '+(i+1)+' · '+formatStopwatch(lap.duration+(lap.penalty??0));select.append(option);});
 document.getElementById('replayEmpty').hidden=!!recordedLaps.length;
 for(const id of ['replayLap','replayPlay','replayRestart','replaySeek','replayCamera'])document.getElementById(id).disabled=!recordedLaps.length;
 chooseReplayLap();document.getElementById('replayCamera').value='chase';setCameraView('chase');
};
document.getElementById('replayLap').onchange=()=>chooseReplayLap();
document.getElementById('replayPlay').onclick=()=>{if(!replayView)return;replayView.playing=!replayView.playing;replayView.last=performance.now();document.getElementById('replayPlay').textContent=replayView.playing?'PAUSE':'PLAY';};
document.getElementById('replayRestart').onclick=()=>chooseReplayLap(replayView?.match?replayView.lap:null);
document.getElementById('replaySeek').oninput=e=>{if(replayView){replayView.sparkTime=undefined;replayView.time=Number(e.target.value)/1000*replayView.lap.duration;replayView.last=performance.now();}};
document.getElementById('replayCamera').onchange=e=>setCameraView(e.target.value);
function updateReplaySparks(replay){
 if(!replaySparks||replay.match||replay.sparkTime===replay.time)return;
 const {time,lap:{samples}}=replay;
 let cursor=replay.sparkTime;
 if(cursor===undefined||time<cursor||time-cursor>SPARK_LIFETIME_MS){
  replaySparks.reset();
  cursor=Math.max(0,time-SPARK_LIFETIME_MS);
 }
 // Find the recorded emission state at the start of this playback interval.
 let lo=0,hi=samples.length;
 while(lo+1<hi){
  const mid=(lo+hi)>>1;
  if(samples[mid].t<=cursor)lo=mid;else hi=mid;
 }
 while(cursor<time){
  const end=Math.min(time,samples[lo+1]?.t??time);
  replaySparks.advance((end-cursor)/1000,0,false,!!samples[lo].sparkEmission);
  cursor=end;
  lo++;
 }
 replay.sparkTime=time;
}
function drawReplayFrame(now,dt){
 if(!replayView){draw(now,dt);return;}
 const r=replayView;if(r.playing)r.time=Math.min(r.lap.duration,r.time+Math.max(0,now-r.last));r.last=now;
 if(r.time>=r.lap.duration){r.playing=false;document.getElementById('replayPlay').textContent='PLAY';}
 updateReplaySparks(r);
 const samples=r.lap.samples;let lo=0,hi=samples.length-1;while(lo+1<hi){const m=(lo+hi)>>1;if(samples[m].t<=r.time)lo=m;else hi=m;}
 const a=samples[lo],b=samples[hi]||a,u=Math.max(0,Math.min(1,(r.time-a.t)/Math.max(1,b.t-a.t))),mix=k=>(a[k]||0)+((b[k]||0)-(a[k]||0))*u;
 if(r.match){
  r.field=grandPrix.field.map((car,i)=>{
   const from=a.field[i],to=b.field[i];
   const at=j=>from[j]+(to[j]-from[j])*u;
   return {...car,retired:from[7],mapRank:(u>=1?to:from)[8],pose:{x:at(0),y:at(1),z:at(2),heading:lerpAngle(from[3],to[3],u)},
    spin:lerpAngle(from[4],to[4],u),steer:at(5),speed:at(6)};
  });
 }
 r.sample=a;r.audioState=a.audio?{...a.audio,elapsed:a.audio.elapsed+(r.time-a.t)/1000}:null;r.throttle=a.throttle??(b.speed>a.speed);r.brake=a.brake??(b.speed<a.speed);document.getElementById('replaySeek').value=String(r.time/r.lap.duration*1000);document.getElementById('replayTime').textContent=formatStopwatch(r.time)+' / '+formatStopwatch(r.lap.duration);
 const saved={carX,carZ,carHeading,travelHeading,carSpeed,playerRideY,wheelSpin,frontWheelSteer,tireLocked,npcGhostActive,displayGear,health:[...tyreHealth],suspension:{...playerVisualSuspension}};
 try{
  carX=mix('x');carZ=mix('z');carHeading=lerpAngle(a.heading,b.heading,u);travelHeading=carHeading;carSpeed=mix('speed');playerRideY=mix('rideY');wheelSpin=a.wheelSpin+(a.locked&&selectedTrack!=='silverstone'?0:Math.sign(a.speed||0)*(a.speedKmh||0)/3.6/.3*(r.time-a.t)/1000);frontWheelSteer=mix('frontWheelSteer');tireLocked=!!a.locked;npcGhostActive=false;
  if(a.tyres)tyreHealth.splice(0,4,...a.tyres);if(a.suspension)Object.assign(playerVisualSuspension,a.suspension);draw(now,dt);
 }finally{({carX,carZ,carHeading,travelHeading,carSpeed,playerRideY,wheelSpin,frontWheelSteer,tireLocked,npcGhostActive,displayGear}=saved);tyreHealth.splice(0,4,...saved.health);Object.assign(playerVisualSuspension,saved.suspension);}
}
function makePlayerLapSample(t){
 const kmh=carSpeed<0?Math.abs(carSpeed)*3.6:(Math.abs(carSpeed)/MAX_WORLD_SPEED)*MAX_DASH_SPEED;
 const audio=gameAudioEngine?.timeline;
 return {t,sparkEmission:!!skidSparks?.emitting,throttle:!assistedPedal&&!!(keys.w||keys.arrowup),brake:!!(assistedPedal||keys.s||keys.arrowdown),audio:audio?{gear:audio.gear,phase:audio.phase,intent:audio.intent,elapsed:audio.elapsed}:null,speed:carSpeed,rideY:playerRideY,gear:displayGear,locked:tireLocked,frontSpin:[...frontSpin],smokingFront,frontSlip,gravelWheels,tyres:[...tyreHealth],suspension:{...playerVisualSuspension,wheels:[...playerVisualSuspension.wheels]},x:carX,z:carZ,heading:carHeading,travelHeading,wheelSpin,frontWheelSteer,speedKmh:kmh};
}
function setLightCount(count){document.querySelectorAll('#startLights .light-lamp').forEach((lamp,i)=>lamp.classList.toggle('lit',i<count));}
function formatStopwatch(ms){
 const safe=Math.max(0,Math.floor(ms||0)),minutes=Math.floor(safe/60000),seconds=Math.floor(safe/1000)%60,millis=safe%1000;
 return String(minutes).padStart(2,'0')+':'+String(seconds).padStart(2,'0')+'.'+String(millis).padStart(3,'0');
}
function clearPracticeTiming(){
 closeReplay();recordedLaps=[];
 sessionFinished=false;clearTimeout(resultTimer);document.getElementById('sessionResult').hidden=true;
 practiceCheckpoints=null;practiceRouteStarted=false;practicePenaltyMs=0;practiceMissedGates=0;practiceCutUntil=0;
 timingActive=false;sessionStartedAt=0;lapStartedAt=0;lapTimes=[];lastLapDeltaMs=null;previousLapProgress=null;lastLapCrossAt=0;singaporePreviousTimingPosition=null;spaPreviousTimingPosition=null;silverstonePreviousTimingPosition=null;
 currentPlayerLapSamples=[];lastPlayerLapSamples=[];npcLapReplay=null;npcReplayStartAt=0;npcReplayDurationMs=0;
 npcGhostActive=false;bestLapMs=Infinity;bestLapSamples=[];playerLapDistance=0;lastDriveX=null;lastDriveZ=null;
 const ghostLabel=document.getElementById('ghostState');if(ghostLabel)ghostLabel.textContent='GHOST: waiting for your first valid lap';
 renderLapHistory();updatePracticeTimingDisplay(0);
}
function updatePracticeTimingDisplay(now){
 const totalEl=document.getElementById('sessionTime'),currentEl=document.getElementById('currentLapTime'),lastEl=document.getElementById('lastLapTime'),deltaEl=document.getElementById('lapDelta'),lapNoEl=document.getElementById('timingLapNumber');
 if(!totalEl)return;
 const total=sessionFinished?lapTimes.reduce((a,b)=>a+b,0):timingActive?now-sessionStartedAt:0,current=sessionFinished?(lapTimes.at(-1)||0):timingActive?now-lapStartedAt:0;
 totalEl.textContent=formatStopwatch(total);currentEl.textContent=formatStopwatch(current);
 lapNoEl.textContent=sessionFinished?'FINISHED · '+lapTimes.length+' / '+lapLimit:'LAP '+(lapTimes.length+1)+(Number.isFinite(lapLimit)?' / '+lapLimit:' / ∞');
 lastEl.textContent=lapTimes.length?formatStopwatch(lapTimes.at(-1))+(recordedLaps.at(-1)?.penalty?' (+'+recordedLaps.at(-1).penalty/1000+'s)':''):'—';
 deltaEl.classList.remove('faster','slower');
 if(lastLapDeltaMs===null){deltaEl.textContent='—';}
 else {deltaEl.textContent=(lastLapDeltaMs>0?'+':'−')+formatStopwatch(Math.abs(lastLapDeltaMs));deltaEl.classList.add(lastLapDeltaMs>0?'slower':'faster');}
}
function renderLapHistory(){
 const box=document.getElementById('lapHistory');if(!box)return;
 if(!lapTimes.length){box.innerHTML='<div class="lap-empty">No completed laps yet</div>';return;}
 const rows=lapTimes.map((time,i)=>{
   const delta=i===0?null:time-lapTimes[i-1];
   const penalty=recordedLaps[i]?.penalty??0;
   let deltaText='—',cls='';
   if(delta!==null){deltaText=(delta>0?'+':'−')+formatStopwatch(Math.abs(delta));cls=delta>0?'slower':'faster';}
   return '<div class="lap-history-row"><span>LAP '+String(i+1).padStart(2,'0')+'</span><span class="lap-time">'+formatStopwatch(time)+(penalty?' (+'+penalty/1000+'s)':'')+'</span><span class="lap-delta '+cls+'">'+deltaText+'</span></div>';
 }).join('');
 box.innerHTML=rows;box.scrollTop=box.scrollHeight;
}
function ovalLapProgress(x,z){
 let bestDist=Infinity,bestRaw=0;
 function offer(px,pz,raw){const d=(x-px)*(x-px)+(z-pz)*(z-pz);if(d<bestDist){bestDist=d;bestRaw=raw;}}
 const tb=clamp(x+L,0,SW);offer(-L+tb,0,tb);
 const ar=clamp(Math.atan2(z-R,x-L),-Math.PI/2,Math.PI/2);offer(L+R*Math.cos(ar),R+R*Math.sin(ar),SW+(ar+Math.PI/2)*R);
 const tt=clamp(L-x,0,SW);offer(L-tt,2*R,SW+Math.PI*R+tt);
 let al=Math.atan2(z-R,x+L);if(al<Math.PI/2)al+=Math.PI*2;al=clamp(al,Math.PI/2,Math.PI*1.5);offer(-L+R*Math.cos(al),R+R*Math.sin(al),2*SW+Math.PI*R+(al-Math.PI/2)*R);
 return ((bestRaw-SW/2+TOTAL)%TOTAL+TOTAL)%TOTAL;
}
function playerLapProgress(){
 if(selectedTrack==='silverstone'){
   const n=silverstoneNearest(carX,carZ);
   return ((n.index*SILVERSTONE_PATH_STEP)%SILVERSTONE_LOOP_LENGTH+SILVERSTONE_LOOP_LENGTH)%SILVERSTONE_LOOP_LENGTH;
 }
 if(selectedTrack==='shanghai'){
   const n=shanghaiNearest(carX,carZ);
   return ((SHANGHAI_LOOP_LENGTH-n.progressIndex*SHANGHAI_PATH_STEP)%SHANGHAI_LOOP_LENGTH+SHANGHAI_LOOP_LENGTH)%SHANGHAI_LOOP_LENGTH;
 }
 return ovalLapProgress(carX,carZ);
}
 // width. The marker is world-space and must not inherit the GLB mesh's 2.1 scale.
 const SINGAPORE_FINISH_WIDTH=80.0; // 40 units to each side of the center
 const SINGAPORE_FINISH_GEOMETRY=(()=>{
   const f=SINGAPORE_SEMANTIC_META.finish;
   const q=f.rotation||[0,0,0,1];
   const tangentX=1-2*(q[1]*q[1]+q[2]*q[2]);
   const tangentZ=2*(q[0]*q[2]-q[3]*q[1]);
   let nx=-tangentZ,nz=tangentX; // perpendicular to the marker's local X
   const p0=markedTrackGrid('singapore',0).position;
   const dx=f.position[0]-p0[0],dz=f.position[2]-p0[2];
   if(dx*nx+dz*nz<0){nx=-nx;nz=-nz;}
   const L=Math.hypot(nx,nz)||1;nx/=L;nz/=L;
   return {x:f.position[0],z:f.position[2],nx,nz,tx:-nz,tz:nx,halfWidth:SINGAPORE_FINISH_WIDTH/2};
 })();
 let singaporePreviousTimingPosition=null;
 function singaporeFinishCrossed(start,end){
   const g=SINGAPORE_FINISH_GEOMETRY;
   const a=(start.x-g.x)*g.nx+(start.z-g.z)*g.nz;
   const b=(end.x-g.x)*g.nx+(end.z-g.z)*g.nz;
   if(!((a<0&&b>=0)||(a>0&&b<=0))||Math.abs(b-a)<0.005)return false;
   const fraction=-a/(b-a);
   const hitX=start.x+(end.x-start.x)*fraction;
   const hitZ=start.z+(end.z-start.z)*fraction;
   const lateral=(hitX-g.x)*g.tx+(hitZ-g.z)*g.tz;
   return Math.abs(lateral)<=g.halfWidth;
 }
 const SPA_FINISH_GEOMETRY=(()=>{
   const p=SPA_SEMANTIC_META.finish.position;
   const a=markedTrackGrid('spa',0).position,b=markedTrackGrid('spa',2).position;
   const len=Math.hypot(b[0]-a[0],b[2]-a[2])||1;
   const nx=(b[0]-a[0])/len,nz=(b[2]-a[2])/len;
   return {x:p[0],z:p[2],nx,nz,tx:-nz,tz:nx,halfWidth:30};
 })();
 let spaPreviousTimingPosition=null;
 function spaFinishCrossed(start,end){
   const g=SPA_FINISH_GEOMETRY;
   const a=(start.x-g.x)*g.nx+(start.z-g.z)*g.nz;
   const b=(end.x-g.x)*g.nx+(end.z-g.z)*g.nz;
   if(!((a<0&&b>=0)||(a>0&&b<=0))||Math.abs(b-a)<0.005)return false;
   const t=-a/(b-a),x=start.x+(end.x-start.x)*t,z=start.z+(end.z-start.z)*t;
   return Math.abs((x-g.x)*g.tx+(z-g.z)*g.tz)<=g.halfWidth;
 }
 function updateSpaTiming(now){
   const current={x:carX,z:carZ},last=spaPreviousTimingPosition;
   spaPreviousTimingPosition=current;
   if(last && now-lastLapCrossAt>4000 && spaFinishCrossed(last,current))finishRecordedPlayerLap(now);
 updatePracticeTimingDisplay(now);
 }
 function updateSingaporeTiming(now){
   const current={x:carX,z:carZ};
   const last=singaporePreviousTimingPosition;
   singaporePreviousTimingPosition=current;
   if(last && now-lastLapCrossAt>4000 && singaporeFinishCrossed(last,current))finishRecordedPlayerLap(now);
 updatePracticeTimingDisplay(now);
 }
const SILVERSTONE_FINISH_GEOMETRY = circuit.gate;
let silverstonePreviousTimingPosition=null;
function silverstoneFinishFraction(start,end,race=false){
 const g=SILVERSTONE_FINISH_GEOMETRY;
 const before=(start.x-g.x)*g.nx+(start.z-g.z)*g.nz;
 const after=(end.x-g.x)*g.nx+(end.z-g.z)*g.nz;
 if(!(before<0&&after>=0))return null;
 const t=-before/(after-before),x=start.x+(end.x-start.x)*t,z=start.z+(end.z-start.z)*t;
 const lateral=Math.abs((x-g.x)*g.tx+(z-g.z)*g.tz);
 if(lateral<=g.halfWidth)return t;
 return race&&lateral<=18&&!gpOutsideLimits(silverstoneTyreTouchesTrack,x,z,Math.atan2(g.nz,g.nx))?t:null;
}
function silverstoneFinishCrossed(start,end){
 return silverstoneFinishFraction(start,end)!==null;
}
function updateSilverstoneTiming(now){
 const p={x:carX,z:carZ},last=silverstonePreviousTimingPosition;
 silverstonePreviousTimingPosition=p;
 const missed=practiceCheckpoints?.observe(last,p)??0;
 if(missed){
  practiceMissedGates+=missed;
  reportPracticeCut(now);
 }
 if(last&&(!practiceRouteStarted||now-lastLapCrossAt>4000)&&Math.hypot(p.x-last.x,p.z-last.z)<=25&&silverstoneFinishCrossed(last,p)){
  const route=practiceCheckpoints?.finish();
  if(route?.missed>practiceMissedGates)reportPracticeCut(now);
  if(route?.started||!practiceCheckpoints)finishRecordedPlayerLap(now,route);
  else{
   practiceRouteStarted=true;
   lapStartedAt=now;lastLapCrossAt=now;playerLapDistance=0;
   currentPlayerLapSamples=[makePlayerLapSample(0)];
   lastDriveX=p.x;lastDriveZ=p.z;
  }
  practicePenaltyMs=0;practiceMissedGates=0;
 }
 updatePracticeTimingDisplay(now);
}
function updatePracticeTiming(now){
 if(!timingActive)return;
 if(selectedTrack==='spa'){updateSpaTiming(now);return;}
 if(selectedTrack==='silverstone'){updateSilverstoneTiming(now);return;}
 if(selectedTrack==='singapore'){updateSingaporeTiming(now);return;}
 const len=selectedTrack==='shanghai'?SHANGHAI_LOOP_LENGTH:TOTAL;
 const progress=playerLapProgress();
 const crossing=previousLapProgress!==null&&carSpeed>.25&&previousLapProgress>len*.84&&progress<len*.16&&now-lastLapCrossAt>4000;
 if(crossing)finishRecordedPlayerLap(now);
 previousLapProgress=progress;
 updatePracticeTimingDisplay(now);
}

function startPracticeCountdown(resetCars){
 gamePaused=false;resumeCountdownActive=false;resumeCountdownStartedAt=0;pauseStartedAt=0;hidePauseOverlay();
 if(resetCars){resetCar();resetNpcToGrid();}
 clearDriveKeys();clearPracticeTiming();
 document.getElementById('practiceTiming').classList.remove('hidden');
 const lights=document.getElementById('startLights');lights.classList.remove('hidden');setLightCount(1);
 lightsStartedAt=performance.now();countdownActive=true;gameStarted=false;
}
function beginPracticeStart(difficulty){
 const cfg=NPC_DIFFICULTIES[difficulty||selectedNpcDifficulty]||NPC_DIFFICULTIES.normal;
 selectedNpcDifficulty=difficulty||selectedNpcDifficulty;
 selectedPlayerTeam=document.getElementById('playerTeamSelect').value||'mclaren';
 selectedNpcTeam=document.getElementById('npcTeamSelect').value||'redbull';
 NPC_STRAIGHT_KMH=cfg.straight;NPC_CORNER_KMH=cfg.corner;NPC_BRAKE_ZONE=cfg.brakeZone;
 tyreWearEnabled=document.getElementById('tyreWearEnabled').checked;
 tyreCompound=document.getElementById('tyreCompound').value;
 lapLimit=Number(document.getElementById('lapLimit').value)||Infinity;
 practiceConfigured=true;
 cameraMode='chase';chase();
 document.getElementById('teamScreen').classList.add('hidden');
 document.querySelector('.sub').textContent='PLAYER: '+teamDisplayName(selectedPlayerTeam)+' · GHOST: AFTER YOUR FIRST VALID LAP';
 startPracticeCountdown(true);
}
function updateStartLights(now){
 if(!countdownActive)return;
 const elapsed=Math.max(0,(now-lightsStartedAt)/1000);
 const count=Math.min(5,1+Math.floor(elapsed/START_LIGHT_STEP_SECONDS));
 setLightCount(count);
 if(elapsed>=START_LIGHTS_OUT_SECONDS){
   setLightCount(0);document.getElementById('startLights').classList.add('hidden');
   countdownActive=false;gameStarted=true;clearDriveKeys();
   if (grandPrix) {gpRenderRaceHud();return;}
  timingActive=true;sessionStartedAt=now;lapStartedAt=now;previousLapProgress=(selectedTrack==='singapore'||selectedTrack==='spa')?null:playerLapProgress();lastLapCrossAt=now;
   singaporePreviousTimingPosition=selectedTrack==='singapore'?{x:carX,z:carZ}:null;
   spaPreviousTimingPosition=selectedTrack==='spa'?{x:carX,z:carZ}:null;
   silverstonePreviousTimingPosition=selectedTrack==='silverstone'?{x:carX,z:carZ}:null;
   if(selectedTrack==='silverstone')practiceCheckpoints=newSilverstoneCheckpoints();
   currentPlayerLapSamples=[makePlayerLapSample(0)];
   updatePracticeTimingDisplay(now);
 }
}
function updateResumeCountdown(now){
 if(!resumeCountdownActive)return;
 const elapsed=Math.max(0,(now-resumeCountdownStartedAt)/1000);
 if(elapsed>=3){
   const pausedFor=Math.max(0,now-pauseStartedAt);
   sessionStartedAt+=pausedFor;lapStartedAt+=pausedFor;lastLapCrossAt+=pausedFor;
   if(npcLapReplay&&npcReplayStartAt)npcReplayStartAt+=pausedFor;
   resumeCountdownActive=false;gamePaused=false;pauseStartedAt=0;clearDriveKeys();hidePauseOverlay();
   updatePracticeTimingDisplay(now);
 }else{
   const remaining=Math.max(1,3-Math.floor(elapsed));
   showPauseOverlay('RESUMING IN '+remaining,'SPACE · 3-second restart countdown');
 }
}
coreModelLoadPromise=labMode?null:tutorialMode?loadMercedesCar():Promise.all([loadCustomCar(),loadNpcCar(),loadFerrariCar(),loadMercedesCar()]);
const silverstoneSelectButton=document.getElementById('selectSilverstoneTrack');if(silverstoneSelectButton){silverstoneSelectButton.disabled=true;const action=silverstoneSelectButton.querySelector('.mode-action');if(action)action.textContent='LOADING TRACK MODEL…';}
const silverstoneReady=labMode?null:(async()=>{
 try{
  const {makeMirror}=await import('./lab-mirror.mjs?v=spa1');
  labMirror=makeMirror(gl,shader,sceneTarget);
 }catch(e){console.warn('Mirror unavailable',e);}
 await loadSilverstoneTrack();
})();
if(!labMode&&!tutorialMode)loadShanghaiTrack();

let gameAudioContext,gameAudioEngine;
const audioControls=document.createElement('div');
audioControls.className='settings-section';
audioControls.innerHTML='<label>ENGINE AUDIO<input id="engineAudioFile" type="file" accept="video/*,audio/*"></label><p id="engineAudioStatus">Load the original 75-second Audio Lab recording to enable engine audio.</p><label>Volume <input id="engineAudioVolume" type="range" min="0" max="1" step="0.01" value="0.3"></label>';
const audioSetup=document.createElement('div');audioSetup.id='audioSetup';audioSetup.setAttribute('role','dialog');audioSetup.setAttribute('aria-modal','true');audioSetup.setAttribute('aria-labelledby','audioSetupTitle');
audioSetup.innerHTML='<div class="audio-setup-card"><h1 id="audioSetupTitle">Engine Audio Setup</h1><p>Select the original video or audio used in Audio Lab, then choose Continue.</p><div id="audioSetupControls"></div><div class="audio-setup-actions"><button id="audioSetupContinue" disabled>Continue</button><button id="audioSetupSkip">Skip for Now</button></div></div>';
audioSetup.hidden=true;document.body.append(audioSetup);document.getElementById('audioSetupControls').append(audioControls);
document.getElementById('audioSetupContinue').onclick=document.getElementById('audioSetupSkip').onclick=()=>{audioSetup.hidden=true;document.getElementById('practiceMode').focus();};
const audioInput=document.getElementById('engineAudioFile'),audioStatus=document.getElementById('engineAudioStatus');
function engineStore(mode,action){return new Promise((resolve,reject)=>{
 const request=indexedDB.open('formula-engine-audio',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('recordings');
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('recordings',mode);let result;
 const op=action(tx.objectStore('recordings'));op.onsuccess=()=>result=op.result;
 tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=()=>{db.close();reject(tx.error);};};
});}
async function installEngineAudio(bytes){
 gameAudioContext??=new AudioContext();
 const decoded=await gameAudioContext.decodeAudioData(bytes.slice(0));
 if(Math.abs(decoded.duration-75.392)>.2)throw Error('Select the original 75-second Audio Lab recording.');
 gameAudioEngine?.dispose();gameAudioEngine=new MarkedAudio(gameAudioContext,decoded,APPROVED_AUDIO.banks);
 const data=new Uint8Array(bytes),parts=[];
 for(let i=0;i<data.length;i+=24576)parts.push(btoa(String.fromCharCode(...data.subarray(i,i+24576))));
 window.__engineSourceBase64=parts.join('');
 audioStatus.textContent='Engine audio ready';document.getElementById('audioSetupContinue').disabled=false;
}
audioInput.onchange=async()=>{const file=audioInput.files[0];if(!file)return;audioInput.disabled=true;
 try{const bytes=await file.arrayBuffer();await installEngineAudio(bytes);gameAudioContext.resume().catch(()=>{});
 try{await engineStore('readwrite',store=>store.put(bytes,'original'));audioStatus.textContent='Engine audio ready · source saved for future visits';}catch{audioStatus.textContent='Engine ready · browser storage unavailable; download offline HTML to keep the recording.';}
 }catch(error){audioStatus.textContent=error.message||'Unable to decode audio.';}finally{audioInput.disabled=false;}};
async function restoreEngineAudio(){
 try{
  let bytes;
  if(__embeddedAssets?.engineAudio){const raw=atob(__embeddedAssets.engineAudio);bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer;}
  else{
   try{const response=await fetch('assets/engine-source.mp3?v=media14');if(!response.ok)throw Error('No bundled recording');bytes=await response.arrayBuffer();}
   catch{bytes=await engineStore('readonly',store=>store.get('original'));if(!bytes)throw Error('No saved recording');}
  }
  if(!gameAudioEngine){await installEngineAudio(bytes);audioSetup.hidden=true;}
 }catch{if(!gameAudioEngine){audioStatus.textContent='Audio download failed. Open ENGINE AUDIO to select a recording, or reload to retry.';}}
}
restoreEngineAudio();
for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>{if(gameAudioContext?.state==='suspended')gameAudioContext.resume().catch(()=>{});});
function qflAudioState(dt,throttle,brake){
 const lap = grandPrix.quickLap;
 const {gear,rev}=qflEngineAtSpeed(Math.max(0,carSpeed)/MAX_WORLD_SPEED*MAX_DASH_SPEED);
 const phase=brake?'braking':throttle?'acceleration':'coast';
 const prior=lap.audio;
 if (prior?.gear === gear && prior.phase === phase) {prior.elapsed+=dt;return prior;}
 const bank=APPROVED_AUDIO.banks[phase];
 const sampledGear=Math.min(gear,bank.count);
 const index=phase==='coast'?0:phase==='braking'?bank.count-sampledGear:sampledGear-1;
 const duration=bank.nodes[index+1]-bank.nodes[index];
 return lap.audio={gear,phase,intent:phase,elapsed:phase==='coast'?0:duration*(phase==='braking'?1-rev:rev)*.95,manualRevision:(prior?.manualRevision??0)+1};
}

function updateGameAudio(dt){if(!gameAudioEngine)return;const active=(replayView?replayView.playing:gameStarted&&gpCanDrive()&&!gamePaused&&!resumeCountdownActive)&&!document.hidden&&audioSetup.hidden&&(!tutorial||tutorial.driving);
 if(!gameStarted&&!replayView)gameAudioEngine.reset();
 const throttle=replayView?replayView.throttle:!assistedPedal&&!!(keys.w||keys.arrowup),brake=replayView?replayView.brake:!!(assistedPedal||keys.s||keys.arrowdown);
 const qualifying=grandPrix?.phase==='qualifying';
 const recordedState=qualifying&&active?qflAudioState(dt,throttle,brake):replayView?.audioState;
 gameAudioEngine.update({active,throttle,brake,recordedState,auto:!qualifying,volume:Number(document.getElementById('engineAudioVolume').value)});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&gameAudioEngine)gameAudioEngine.update({active:false});});

gl.useProgram(importedProg);
gl.uniform1i(impLoc.mirror,4);
for(const program of [carProg,silverstoneProg,importedProg]){
 gl.useProgram(program);
 gl.uniform1i(gl.getUniformLocation(program,'uProbe'),2);
 gl.uniform1i(gl.getUniformLocation(program,'uNextProbe'),7);
}
for(const program of [prog,carProg,importedProg,silverstoneProg,skyProg])registerWeather(program);
const setDaylight=bindDaylight(gl,[prog,carProg,importedProg,silverstoneProg,skyProg,skylineProg,sunProg,darkProg]);
setWeather(weatherKey);
let previous=performance.now(),setupFrame='';
const setupScreens=['modeScreen','trackScreen','grandPrixSessionScreen','teamScreen'].map(gpElement);
function loop(t){
 if(!gameStarted&&!countdownActive){
  if(tutorial){previous=t;requestAnimationFrame(loop);return;}
  const menu=setupScreens.find(el=>!el.classList.contains('hidden'));
  if(menu){
   gpElement('raceMinimap').hidden=true;
   const key=[menu.id,selectedTrack,selectedPlayerTeam,innerWidth,innerHeight,devicePixelRatio,weatherKey,sunPresetIndex,renderResolutionScale,preferences.hdr,...[...lensKeys,...surfaceKeys,'msaa'].map(k=>preferences[k]),studioYaw,studioPitch].join('/');
   const skip=key===setupFrame||menu.id==='modeScreen'||gpElement('confirmTeamSelection').dataset.loading==='1';
   if(!setupFrame){
    skidSparks?.reset();
    document.body.classList.remove('in-session','drive-active');
    updateGameAudio(0);
   }
   setupFrame=key;
   if(skip){previous=t;requestAnimationFrame(loop);return;}
  }else setupFrame='';
 }else setupFrame='';
 const spawned=grandPrix?.phase==='qualifying' && grandPrix.quickLap.justReset;
 if (spawned) grandPrix.quickLap.justReset=false;
 const frameMs=spawned?0:Math.max(0,t-previous);
 const dt=Math.min(.04,frameMs/1000);previous=t;
 document.body.classList.toggle('in-session',practiceConfigured);
 document.body.classList.toggle('drive-active',practiceConfigured&&gpCanDrive()&&!gamePaused&&!resumeCountdownActive&&!replayView&&(!tutorial||tutorial.driving));
 updateStartLights(t);updateResumeCountdown(t);
 if(tutorial){
  if(gameStarted&&tutorial.driving){
   update(dt);updateRideHeights(dt);stepTutorial(dt);
  }
 }else if(gameStarted&&!gamePaused&&!resumeCountdownActive){
  if(!grandPrix){update(dt);samplePlayerForGhost(t);updateNpc(dt);updateRideHeights(dt);}
  else if(gpCanDrive()&&dt>0){update(dt);updateRideHeights(dt);}
 }
 if(!replayView&&gameStarted&&!gamePaused&&!resumeCountdownActive&&gpCanDrive()&&(!tutorial||tutorial.driving))updateWrongWay(dt);
 if(!replayView?.match)gpStep(dt,frameMs);
 recordMatchFrame();
 const finished=grandPrix && (grandPrix.phase==='results' || grandPrix.phase==='race' && grandPrix.player.finishAt!==null);
 let message='';
 if(finished&&!replayView?.match){
  if(cameraMode!=='orbit')raceEndOrbit();
  yaw+=dt*.22;
  const place=gpRaceOrder(grandPrix.field).indexOf(grandPrix.player)+1;
  message='RACE END – '+(grandPrix.player.retired?'DNF':'P'+place);
 } else if(!replayView&&gpCanDrive()&&wrongWayNotice)message=wrongWayNotice;
 else if(!replayView&&grandPrix&&grandPrix.elapsed<grandPrix.noticeUntil)message=grandPrix.notice||'';
 else if(!replayView&&!grandPrix&&practiceConfigured&&t<practiceCutUntil)message='CUT CORNER – +10s PENALTY';
 drawReplayFrame(t,grandPrix?.phase==='grid'||(tutorial&&!tutorial.driving)?0:dt);
 if(replayView?.match && replayView.time>=replayView.lap.finishTime)message='FINISHED';
 qflSetText('gpNotice',message);
 updateGameAudio(dt);
}
if(!labMode)requestAnimationFrame(loop);

 const settingsToggle=document.getElementById('settingsToggle'),settingsPanel=document.getElementById('settingsPanel');
 const settingsTabs=[...settingsPanel.querySelectorAll('[role=tab]')];
 let settingsOpener;
 function activateSettingsTab(tab){
  for(const choice of settingsTabs){
   const active=choice===tab;
   choice.classList.toggle('is-active',active);
   choice.setAttribute('aria-selected',String(active));
   choice.tabIndex=active?0:-1;
   gpElement(choice.getAttribute('aria-controls')).hidden=!active;
  }
 }
 for(const [index,tab] of settingsTabs.entries()){
  tab.onclick=()=>activateSettingsTab(tab);
  tab.onkeydown=e=>{
   const next={ArrowLeft:(index+settingsTabs.length-1)%settingsTabs.length,
    ArrowRight:(index+1)%settingsTabs.length,Home:0,End:settingsTabs.length-1}[e.key];
   if(next===undefined)return;
   e.preventDefault();activateSettingsTab(settingsTabs[next]);settingsTabs[next].focus();
  };
 }
 activateSettingsTab(settingsTabs.at(-1));
 function openSettings(opener){
  settingsOpener=opener;
  clearDriveKeys();
  settingsPanel.hidden=false;
  tutorial?.setSettingsOpen(true);
  settingsToggle.setAttribute('aria-expanded','true');
  settingsPanel.querySelector('[aria-selected=true]').focus();
 }
 function closeSettings(){
  settingsPanel.hidden=true;
  tutorial?.setSettingsOpen(false);
  settingsToggle.setAttribute('aria-expanded','false');
 }
 function finishSettings(){
  if(gamePaused&&pausePage==='settings')showPauseMenu();else closeSettings();
  settingsOpener?.focus();
 }
 const menuActions = ['practiceMode','grandPrixMode','menuSettings'].map(gpElement);
 function highlightMenu(button) {
  for (const item of menuActions) item.setAttribute('aria-pressed',String(item===button));
 }
 for (const button of menuActions) {
  for (const event of ['pointerenter','focus','click']) {
   button.addEventListener(event,()=>highlightMenu(button));
  }
 }
 gpElement('menuSettings').addEventListener('click',e=>openSettings(e.currentTarget));
 settingsToggle.addEventListener('click',()=>settingsPanel.hidden?openSettings(settingsToggle):finishSettings());
 const tutorialButton=gpElement('launchTutorial');
 tutorialButton.hidden=!!globalThis.raceArchive||!!tutorial;
 if(tutorial){
  const languageLabel=document.createElement('p');
  languageLabel.textContent=tutorialLanguage==='zh'?'当前语言：中文':'Current language: English';
  gpElement('settings-gameplay').replaceChildren(languageLabel);
 }
 if(tutorial){
  guideOpacity.setAttribute('aria-label',tutorialLanguage==='zh'?'辅助线不透明度':'Racing line opacity');
  tutorial.settingsButton.onclick=()=>openSettings(tutorial.settingsButton);
  guideToggle.checked=true;
  guideToggle.disabled=true;
  guideOpacity.min='50';
  updateGuideOpacity();
  gpElement('resetCar').textContent='RESET TO CHECKPOINT (R)';
 }
 tutorialButton.onclick=()=>location.assign(new URL('./tutorial.html',document.baseURI).href);
 for(const id of ['settingsClose','settingsContinue'])gpElement(id).addEventListener('click',finishSettings);
 document.querySelectorAll('.camera-choice').forEach(btn=>btn.addEventListener('click',()=>setCameraView(btn.dataset.view)));
 syncCameraChoice();
 const helpToggle=document.getElementById('helpToggle'),gameInfo=document.getElementById('gameInfo');
 helpToggle.addEventListener('click',()=>{const collapsed=gameInfo.classList.toggle('help-collapsed');helpToggle.setAttribute('aria-expanded',String(!collapsed));helpToggle.textContent=collapsed?'ⓘ HELP':'✕ CLOSE HELP';});

document.getElementById('fullTrackView').addEventListener('click',()=>setCameraView('track'));
const renderChoices=[...gpElement('renderQuality').querySelectorAll('button')];
let renderResolutionScale=1;
function updateLensControls(){
 showLensControls(document,preferences,preferences.hdr,renderResolutionScale);
}
gpElement('hdr').addEventListener('input',updateLensControls);
updateLensControls();
function selectRenderResolution(percent){
 renderResolutionScale=percent/100;
 updateLensControls();
 for(const choice of renderChoices)choice.setAttribute('aria-pressed',String(Number(choice.dataset.resolution)===percent));
}
try{
 const saved=Number(localStorage.getItem('formula.renderResolution'));
 if([50,75,100].includes(saved))selectRenderResolution(saved);
}catch{}
for(const choice of renderChoices)choice.onclick=()=>{
 const percent=Number(choice.dataset.resolution);
 selectRenderResolution(percent);
 try{localStorage.setItem('formula.renderResolution',String(percent));}catch{}
};
document.getElementById('resetCar').addEventListener('click',resetDrivingPosition);
canvas.addEventListener('pointerdown',e=>{if(cameraMode==='chase'||replayView&&cameraMode!=='track'&&cameraMode!=='orbit')resetOrbit();drag=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag)return;yaw-=(e.clientX-lastX)*.006;pitch=Math.max(cameraMode==='orbit'&&selectedTrack==='silverstone'?.025:.12,Math.min(1.5,pitch+(e.clientY-lastY)*.005));lastX=e.clientX;lastY=e.clientY});
canvas.addEventListener('pointerup',()=>drag=false);canvas.addEventListener('pointercancel',()=>drag=false);
canvas.addEventListener('wheel',e=>{e.preventDefault();if(cameraMode==='chase'){/* chase distance remains stable for consistent driving */}else distance=Math.max(cameraMode==='orbit'&&selectedTrack==='silverstone'?2.9:4.5,Math.min((['silverstone','shanghai','spa','singapore'].includes(selectedTrack))?8500:260,distance*Math.exp(e.deltaY*.001)))},{passive:false});
window.addEventListener('resize',()=>{if(cameraMode==='track'&&!drag)fitTrack();});
document.getElementById('practiceMode').addEventListener('click',()=>{
 grandPrixMode='practice';practiceConfigured=true;
 document.getElementById('modeScreen').classList.add('hidden');
 document.getElementById('trackScreen').classList.remove('hidden');
 cameraMode='track';fullTrack();
});
const teamScreen=gpElement('teamScreen');
const teamStrip=teamScreen.querySelector('.team-strip');
const teamSelect=gpElement('playerTeamSelect');
const confirmTeam=gpElement('confirmTeamSelection');
const teamStatus=gpElement('teamLoadStatus');
const studioStage=teamScreen.querySelector('.car-stage');
let studioYaw=Math.atan2(.39,.86),studioPitch=.27;
let studioDrag=null;

function rotateStudio(dx,dy){
 studioYaw=(studioYaw-dx)%(2*Math.PI);
 studioPitch=clamp(studioPitch+dy,.03,Math.PI/2-.04);
}
studioStage.addEventListener('pointerdown',event=>{
 if(studioDrag||event.button!==0)return;
 studioDrag={id:event.pointerId,x:event.clientX,y:event.clientY};
 studioStage.setPointerCapture(event.pointerId);
});
studioStage.addEventListener('pointermove',event=>{
 if(studioDrag?.id!==event.pointerId)return;
 rotateStudio((event.clientX-studioDrag.x)*.008,(event.clientY-studioDrag.y)*.008);
 studioDrag.x=event.clientX;studioDrag.y=event.clientY;
});
for(const type of ['pointerup','pointercancel','lostpointercapture']){
 studioStage.addEventListener(type,event=>{
  if(studioDrag?.id===event.pointerId)studioDrag=null;
 });
}
studioStage.addEventListener('keydown',event=>{
 const direction={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.09],ArrowDown:[0,-.09]}[event.key];
 if(!direction)return;
 event.preventDefault();event.stopPropagation();rotateStudio(...direction);
});
let teamPreviewRequest=0,teamPreviewAsset=null;

function setTeamStripBusy(busy){
 for(const chip of teamStrip.querySelectorAll('.team-chip'))chip.disabled=busy;
}
async function showTeamPreview(team){
 const request=++teamPreviewRequest;
 teamPreviewAsset=null;
 teamSelect.value=team;
 selectedPlayerTeam=team;
 confirmTeam.disabled=true;
 teamStatus.textContent='LOADING '+teamDisplayName(team)+' MODEL…';
 for(const chip of teamStrip.querySelectorAll('.team-chip')){
  const selected=chip.dataset.team===team;
  chip.classList.toggle('is-active',selected);
  chip.setAttribute('aria-pressed',String(selected));
 }
 try{
  const asset=await ensureTeamModelReady(team);
  if(request!==teamPreviewRequest||teamScreen.classList.contains('hidden'))return;
  teamPreviewAsset=asset;
  setupFrame='';
  teamStatus.textContent=teamDisplayName(team)+' · READY';
  confirmTeam.disabled=false;
 }catch(err){
  if(request===teamPreviewRequest)teamStatus.textContent='CAR LOAD ERROR · '+err.message;
 }
}
teamStrip.addEventListener('click',event=>{
 const chip=event.target.closest('.team-chip');
 if(chip&&!chip.disabled)showTeamPreview(chip.dataset.team);
});
teamSelect.addEventListener('change',()=>showTeamPreview(teamSelect.value));

const trackLengths={oval:TOTAL,silverstone:circuit.length,shanghai:SHANGHAI_LOOP_LENGTH};
for(const label of document.querySelectorAll('[data-track-length]')){
 const length=trackLengths[label.dataset.trackLength];
 if(length!==undefined)label.textContent=Math.round(length*10)/10;
}

function chooseCircuit(name){
 selectedTrack=name;
 trackBuffers=selectedTrack==='silverstone'?silverstoneTrackBuffers:(selectedTrack==='shanghai'?shanghaiTrackBuffers:ovalTrackBuffers); // imported tracks render through their own GLB batch path
 if(!labMode){
  resetCar();orbitCar();yaw=Math.PI*.83-carHeading;pitch=.31;
  showTeamPreview(teamSelect.value||'mclaren');
 }else fullTrack();
 document.getElementById('trackScreen').classList.add('hidden');
 document.getElementById('teamScreen').classList.remove('hidden');
 const weekend=grandPrixMode==='weekend';
 gpElement('teamScreen').classList.toggle('gp-setup',weekend);

}
 document.getElementById('selectSpaTrack').addEventListener('click',async()=>{try{await loadImportedCircuit('spa');chooseCircuit('spa');}catch(e){alert('Spa model load failed: '+e.message);}});
 document.getElementById('selectSingaporeTrack').addEventListener('click',async()=>{try{await loadImportedCircuit('singapore');chooseCircuit('singapore');}catch(e){alert('Singapore model load failed: '+e.message);}});
 document.getElementById('selectOvalTrack').addEventListener('click',()=>chooseCircuit('oval'));
 document.getElementById('selectSilverstoneTrack').addEventListener('click',()=>{if(silverstoneTrackBuffers)chooseCircuit('silverstone');});
 document.getElementById('selectShanghaiTrack').addEventListener('click',()=>{if(shanghaiTrackBuffers)chooseCircuit('shanghai');});
 document.getElementById('backFromTrackSelect').addEventListener('click',()=>{
  document.getElementById('trackScreen').classList.add('hidden');
  document.getElementById('modeScreen').classList.remove('hidden');
 });
document.getElementById('confirmTeamSelection').addEventListener('click',async function(){
 const button=this,status=document.getElementById('teamLoadStatus'),back=gpElement('backToDifficulty');
 if(button.disabled||button.dataset.loading==='1')return;
 button.dataset.loading='1';button.disabled=true;back.disabled=true;setTeamStripBusy(true);
 try{
  const playerTeam=document.getElementById('playerTeamSelect').value||'mclaren';
  if(grandPrixMode==='weekend'){
   const teams=Object.keys(GP_TEAM_DRIVERS);
   for (const [i,team] of teams.entries()){
    if(status)status.textContent='LOADING GRID · '+(i+1)+' / '+teams.length+' · '+teamDisplayName(team);
    await ensureTeamModelReady(team);
    if (grandPrixMode !== 'weekend') return;
   }
   if(['silverstone','singapore','spa'].includes(selectedTrack))await prepareLiveGraphics(status,true);
   gpBeginWeekend(playerTeam);
  }else{
   const npcTeam=document.getElementById('npcTeamSelect').value||'redbull';
   if(status)status.textContent='LOADING '+teamDisplayName(playerTeam)+' + '+teamDisplayName(npcTeam)+'…';
   await Promise.all([ensureTeamModelReady(playerTeam),ensureTeamModelReady(npcTeam)]);
   if(['silverstone','singapore','spa'].includes(selectedTrack))await prepareLiveGraphics(status,false);
   if(status)status.textContent='CARS READY · START LIGHTS NEXT';
   beginPracticeStart(selectedNpcDifficulty);
  }
 }catch(err){if(status)status.textContent='CAR LOAD ERROR · '+err.message;console.error('Could not prepare selected grid:',err);}
 finally{button.disabled=false;back.disabled=false;setTeamStripBusy(false);delete button.dataset.loading;}
});
document.getElementById('backToDifficulty').addEventListener('click',()=>{
 teamPreviewRequest++;
 document.getElementById('teamScreen').classList.add('hidden');
 document.getElementById(grandPrixMode==='weekend'?'grandPrixSessionScreen':'trackScreen').classList.remove('hidden');
});
document.getElementById('grandPrixMode').addEventListener('click',()=>{
 document.getElementById('modeScreen').classList.add('hidden');
 document.getElementById('grandPrixSessionScreen').classList.remove('hidden');
});
document.getElementById('grandPrixQualifyingMode').addEventListener('click',()=>{
 grandPrixMode='weekend';
 document.getElementById('grandPrixSessionScreen').classList.add('hidden');
 chooseCircuit('oval');
});
document.getElementById('grandPrixSilverstoneMode').addEventListener('click',()=>{
 if (!silverstoneTrackBuffers) return;
 grandPrixMode='weekend';
 document.getElementById('grandPrixSessionScreen').classList.add('hidden');
 chooseCircuit('silverstone');
});
document.getElementById('backFromGrandPrixSession').addEventListener('click',()=>{
 document.getElementById('grandPrixSessionScreen').classList.add('hidden');
 document.getElementById('modeScreen').classList.remove('hidden');
});
let attachCarSurfaces;
async function prepareTyreEffects(lighting){
 if(!sprayPass&&gl.getContextAttributes().alpha){
  try{
   const {createSpray}=await import('./lab-spray.mjs?v=venue-tyres2');
   sprayPass=createSpray(gl,shader,roadAt,lighting.aggregateBytes(),circuit,silverstoneGroundSpeed,sceneTarget);
  }catch(e){
   if(labMode)throw e;
   console.warn('Spray unavailable',e);
  }
 }
}
async function prepareSilverstoneGraphics(fullGrid){
 const lighting=await import('./lab-lighting.mjs?v=spa1');
 await prepareTyreEffects(lighting);
 if(blurTrack===undefined){
  try{
   const {createTrackBlur}=await import('./lab-motion.mjs?v=p2');
   blurTrack=gl.getContextAttributes().alpha?createTrackBlur(gl,shader,sceneTarget):null;
  }catch(e){blurTrack=null;console.warn('Motion blur unavailable',e);}
 }
 await prepareCarGraphics(lighting,fullGrid);
 if(!labLight)labLight=await lighting.prepareLighting(gl,[carProg,skyProg,silverstoneProg],Array.from(new Set(silverstoneOriginalTextures)).flatMap(sceneTarget.variants),circuit);
}
async function prepareCarGraphics(lighting,fullGrid){
 const teamAssets=[
  userCarAsset,mercedesCarAsset,...['alpine','astonmartin','audi','haas','cadillac','racingbulls','williams'].map(team=>additionalTeamAssets[team]),
  ferrariCarAsset,npcCarAsset
 ];
 attachCarSurfaces??=await lighting.loadCarSurfaces(gl);
 attachCarSurfaces(teamAssets);
 if(fullGrid&&!distantCars.size)distantCars=await lighting.loadDistanceModels(gl,teamAssets);
 if(!carShadows)carShadows=await lighting.createCarShadows(renderer,shadowGroundAt,visibleImportedBounds,sunVisibilityGLSL,carProg,raceCarScale);
}
async function prepareLiveGraphics(status,fullGrid){
 if(status)status.textContent=selectedTrack.toUpperCase()+' · PREPARING LIGHTING…';
 try{
  if(selectedTrack==='spa'||selectedTrack==='singapore'){
   const lighting=await import('./lab-lighting.mjs?v=spa1');
   await coreModelLoadPromise;
   await prepareCarGraphics(lighting,fullGrid);
   await prepareTyreEffects(lighting);
   if(selectedTrack==='spa'){
    spaLight??=lighting.prepareOpenSkyLighting(gl,[carProg,skyProg,importedProg]);
    if(!spaMirror){
     try{spaMirror=importedTracks.spa.mirror?.upload(importedProg);}
     catch(e){console.warn('Spa wet reflections unavailable',e);}
    }
   }else if(!singaporeLight){
    const textures=Array.from(new Set(importedTracks.singapore.draws.map(d=>d.tex))).flatMap(sceneTarget.variants);
    singaporeLight=await lighting.prepareLighting(gl,[carProg,skyProg,importedProg],textures,null,true);
   }
   return;
  }
  await Promise.all([silverstoneReady,coreModelLoadPromise]);
  await prepareSilverstoneGraphics(fullGrid);
  if(!drawMirror&&labMirror)drawMirror=labMirror.upload(silverstoneProg);
 }catch(e){
  // A partial update on an older installation must not block the race.
  if(!labLight)drawMirror=null;
  console.warn(selectedTrack+' lighting unavailable',e);
 }
}
let tutorialProgress,tutorialPreviousPosition,tutorialProjectionAllowance=0;
const tutorialFinishPose=tutorial?circuit.poseAt(tutorial.finishDistance):null;
const tutorialGates=tutorial?routeCheckpointPositions(circuit,silverstoneCornerGates):null;
function resetTutorialCar(progress){
 const wear=[...tyreHealth];
 const pose=circuit.poseAt(progress);
 gpPlacePlayer(pose);
 tyreHealth.splice(0,4,...wear);
 tutorialProgress=progress;
 tutorialPreviousPosition={x:carX,z:carZ};
 tutorialProjectionAllowance=0;
 clearDriveKeys();updateRideHeights(0);updateTyreHud();
}
function stepTutorial(dt){
 const previous=tutorialPreviousPosition;
 tutorialPreviousPosition={x:carX,z:carZ};
 const moved=Math.hypot(carX-previous.x,carZ-previous.z);
 const off=gpOutsideLimits(silverstoneTyreTouchesTrack,carX,carZ,carHeading,frontWheelSteer);
 // A brief excursion must not leave the progress cursor stuck behind the car.
 tutorialProjectionAllowance=Math.min(32,tutorialProjectionAllowance+moved*1.5);
 const pose=circuit.project(carX,carZ,tutorialProgress);
 if(!off&&Math.abs(pose.progress-tutorialProgress)<=6+tutorialProjectionAllowance){
  tutorialProgress=pose.progress;
  tutorialProjectionAllowance=0;
 }
 // Test the actual forward crossing, even if the centreline cursor is behind.
 const {x,z,heading}=tutorialFinishPose;
 const fx=Math.cos(heading),fz=Math.sin(heading);
 const before=(previous.x-x)*fx+(previous.z-z)*fz;
 const after=(carX-x)*fx+(carZ-z)*fz;
 let crossedFinish=false;
 if(before<0&&after>=0&&moved<=25){
  const t=-before/(after-before);
  const crossX=previous.x+(carX-previous.x)*t;
  const crossZ=previous.z+(carZ-previous.z)*t;
  crossedFinish=Math.abs((crossZ-z)*fx-(crossX-x)*fz)<=12;
 }
 const result=tutorial.tick(dt,tutorialProgress,{
  brake:keys.s||keys.arrowdown,right:keys.d||keys.arrowright,
  canBrake:carSpeed>.25,off,crossedFinish
 },tutorialGates);
 if(result.reset!==undefined)resetTutorialCar(result.reset);
 if(result.lock){
  tireLocked=true;tireRecovery=1.5;lockedFront=smokingFront=3;frontSlip=1;
  // Demonstrate wear before freezing the car. This is a one-off lesson effect.
  wearTyres(.8,Math.max(3,carSpeed),1,true,wheelSurfaces());
  updateTyreHud();clearDriveKeys();tutorial.locked();
 }
 if(!tutorial.driving)clearDriveKeys();
}
if(tutorial){
 (async()=>{
  selectedTrack='silverstone';selectedPlayerTeam='mercedes';
  await Promise.all([silverstoneReady,coreModelLoadPromise]);
  if(!silverstoneTrackBuffers||!mercedesCarAsset)throw Error('Tutorial car or track failed to load');
  tutorial.loading('graphics');
  await prepareLiveGraphics(null,false);
  trackBuffers=silverstoneTrackBuffers;
  setWeather('sunny');
  assist.settings.enabled=false;
  const assistToggle=gpElement('settingsAssistsSlot').querySelector('input');
  assistToggle.checked=false;
  assistToggle.closest('.assist-controls').querySelector('.assist-sliders').hidden=true;
  tyreWearEnabled=true;tyreCompound='medium';
  practiceConfigured=true;timingActive=false;
  document.getElementById('modeScreen').classList.add('hidden');
  resetTutorialCar(tutorial.start);
  chase();gameStarted=true;tutorial.ready();
  if(window.parent!==window)window.focus();
 })().catch(error=>{console.error(error);tutorial.fail();});
}
if(labMode){
 window.labBoot=(async()=>{
  window.labProgress='正在解压银石模型与纹理…';
  const {makeMirror}=await import('./lab-mirror.mjs?v=spa1');
  labMirror=makeMirror(gl,shader,sceneTarget);
  await loadSilverstoneTrack();
  drawMirror=labMirror.upload(silverstoneProg);
  if(!uintIndices)throw new Error('WebGL 缺少 32 位索引支持。请尝试启用硬件加速并重启浏览器。');
  coreModelLoadPromise=(async()=>{
   for(const [team,load] of [['McLaren',loadCustomCar],['Red Bull',loadNpcCar],['Ferrari',loadFerrariCar],['Mercedes',loadMercedesCar]]){
    window.labProgress='正在解压车辆 · '+team;
    await load();
   }
  })();
  await coreModelLoadPromise;
  if(!silverstoneTrackBuffers)throw new Error('Silverstone track failed to load');
  for(const team of Object.keys(GP_TEAM_DRIVERS)){
   window.labProgress='正在准备发车格 · '+teamDisplayName(team);
   await ensureTeamModelReady(team);
  }
  window.labProgress='正在加载光照和远车模型…';
  await prepareSilverstoneGraphics(true);
  window.labProgress='正在生成第一帧…';
  chooseCircuit('silverstone');
  const labTeam=new URLSearchParams(location.search).get('team');
  gpBeginWeekend(Object.hasOwn(GP_TEAM_DRIVERS,labTeam)?labTeam:'redbull');qflSkip();gpStartRace();
  countdownActive=false;gameStarted=true;
  const {installLab}=await import('./graphics-lab-engine.mjs?v=perf1');
  const grid=grandPrix.field.map(car=>({car,pose:{...car.pose},progress:car.progress,lane:car.lane}));
  const anchor=grid.find(slot=>slot.car.player);
  const renderPasses={shadow:renderRealCarShadows,field:gpDrawField,rain:renderWeather};
  const skip=()=>{};
  function fieldShadows(vp){
   carShadows.draw(vp,grandPrix.field,labOptions.field,sunDirection,WEATHER[weatherKey].cloud,activeCarCameraPosition,labOptions.shadow);
   gl.useProgram(prog);
  }
  return installLab(renderer,canvas,(options,tick)=>{
   labOptions=options;
   const travel=silverstoneGroundSpeed(options.speed)*tick/50;
   const startDistance=options.fixture==='corner'?480:0;
   const offset=travel+startDistance;
   labOffset=offset;labSprayPose=(car,back)=>circuit.poseAt(car.progress+offset-back,car.lane);
   window.labBroadcast=options.camera==='broadcast'?circuit.poseAt(anchor.progress+startDistance+40,11):null;
   for(const slot of grid){
    const car=slot.car;
    car.pose=offset===0?slot.pose:circuit.poseAt(slot.progress+offset,slot.lane);
    if(options.lighting){
     const {x,z}=car.pose;
     car.pose={...car.pose,y:roadAt(x,z)-carShadows.bottom(car.team)*raceCarScale(car.team)};
    }
    car.spin=travel/.3;
   }
   gpPlacePlayer(anchor.car.pose,options.speed);
   wheelSpin=travel/.3;
   if(weatherKey!==options.weather)setWeather(options.weather);
   if(sunPresetIndex!==options.sun)selectSunPreset(options.sun);
   setCameraView(options.camera==='broadcast'?'orbit':options.camera);
   if(options.camera==='orbit'){
    yaw=options.orbitYaw;pitch=options.orbitPitch;distance=options.orbitDistance;
   }
   renderResolutionScale=options.scale;
   gpDrawField=options.field?renderPasses.field:skip;
   renderRealCarShadows=options.lighting
    ? (options.shadow||options.selfShadow?fieldShadows:skip)
    : (options.shadow?renderPasses.shadow:skip);
   renderWeather=options.rain?renderPasses.rain:skip;
   rainClock=tick/50;
   draw(tick*20,0);
  });
 })();
}
gpElement('grandPrixExit').addEventListener('click',gpReturnToMenu);
gpElement('quickLapSkip').addEventListener('click',qflSkip);
gpElement('gpReturn').onclick=gpExitToTrackSelection;
gpElement('gpReplayMatch').onclick=openMatchReplay;
gpElement('replayMatchBack').onclick=closeReplay;
gpElement('grandPrixEndRun').addEventListener('click',()=>{
 if (grandPrix?.phase!=='race' || !gpCanDrive() || !gameStarted) return;
 const player=grandPrix.player;
 player.retired=true;player.lapStart=null;
 clearDriveKeys();carSpeed=0;fullTrack();gpRenderRaceHud();
});
})();

}

startGame({engineAudio:assets["assets/engine-source.mp3"]});
})();

story.remove();
const download=document.getElementById('downloadOffline');
if(download && !tutorialMode && !labRequested && !globalThis.raceArchive && location.protocol!=='file:'){
 download.hidden=false;
 download.onclick=async()=>{
  const label=download.querySelector('span');
  const zh=document.documentElement.lang.startsWith('zh');
  download.disabled=true;
  try{
   const {saveGame}=await import('./src/race-offline.mjs?v=singapore1');
   await saveGame(assets,loadingImages,import.meta.url,percent=>{
    label.textContent=(zh?'打包中 ':'Packing ')+percent+'%';
   });
   label.textContent=zh?'已生成 HTML':'HTML ready';
  }catch(error){
   console.error('Offline export failed',error);
   label.textContent=zh?'失败 · 重试':'Failed · Retry';
  }finally{
   download.disabled=false;
   setTimeout(()=>{if(!download.disabled)label.textContent='';},3500);
  }
 };
}
 }
} catch(error) { tutorial?.fail(); if(labRequested)window.labError=error.message; status.textContent='Unable to load Silverstone: '+error.message; console.error(error); }
