// Distances are along the game's Silverstone GP centreline.
const lesson = {start:25, turn:200, brake:692, retryBrake:815, straight:1180, finish:2080};
const intro='你可以用 W、A、S、D 或方向键来控制。';
const practice='按住 W、A、S、D 或方向键试一试。';
const pages=[
 '你看，抱死了。抱死会大幅磨损轮胎，也会让赛车很难有效转弯。',
 '在高速情况下，如需刹车，可以每次按住约 1.5 秒，松开后立即再按，以免持续重刹触发抱死。',
 '其他按键',
 '设置里可以调驾驶辅助的介入程度。驾驶辅助的刹车点不一定是最优解，请勿过度依赖。',
 '你可以跟随辅助线行驶。红色代表速度过快，需要减速通过。',
 '发挥你的实力跑完这一段吧！'
];

export function createDrivingTutorial(exit){
 const ui=document.createElement('section');
 ui.id='drivingTutorial';
 ui.setAttribute('aria-label','新手教程');
 ui.innerHTML=`
  <header class="tutorial-top"><h1>新手教程</h1><button type="button" data-skip>Skip</button></header>
  <div class="tutorial-cue" role="status" hidden></div>
  <section class="tutorial-dialogue" aria-label="教学提示">
   <p aria-live="polite">正在加载银石赛道和奔驰赛车…</p>
   <ul hidden>
    <li><b>V</b> 切换追尾、座舱、Halo、前翼和后视镜头</li>
    <li><b>R</b> 重置车辆。教程中会回到当前路段的检查点</li>
    <li><b>Esc / 空格</b> 暂停或继续</li>
    <li><b>S / ↓</b> 车停稳后继续按住可以倒车</li>
   </ul>
   <div class="tutorial-actions"><button type="button" data-next hidden>》点击屏幕继续</button></div>
  </section>
  <section class="tutorial-finish" hidden><h2 tabindex="-1">教程结束</h2>
   <div class="tutorial-actions"><button type="button" data-exit>继续 →</button></div>
  </section>`;
 document.body.classList.add('tutorial-mode');
 document.body.append(ui);
 const dialogue=ui.querySelector('.tutorial-dialogue'),copy=dialogue.querySelector('p');
 const controls=dialogue.querySelector('ul'),cue=ui.querySelector('.tutorial-cue');
 const next=ui.querySelector('[data-next]'),finish=ui.querySelector('.tutorial-finish');
 let stage='loading',page=-1,hold=0,turned=false,offTrack=0,helpPaused=false;
 let latest=lesson.start,recovery=lesson.start;
 function say(message,continueButton=true,showControls=false){
  copy.textContent=message;controls.hidden=!showControls;
  next.hidden=!continueButton;dialogue.hidden=false;
 }
 function prompt(message){cue.textContent=message;cue.hidden=!message;}
 function showPage(index){
  page=index;stage='reading';prompt('');
  say(pages[index],true,index===2);
 }
 function resume(stageName){
  stage=stageName;page=-1;dialogue.hidden=true;prompt('');
 }
 function advance(){
  if(helpPaused){togglePause();return;}
  if(stage==='intro'){stage='steer';say(practice);return;}
  if(stage==='steer'){dialogue.hidden=true;return;}
  if(stage!=='reading')return;
  if(page===1){resume('after-brake');return;}
  if(page===5){resume('finish-drive');return;}
  showPage(page+1);
 }
 ui.querySelector('[data-skip]').onclick=exit;
 ui.querySelector('[data-exit]').onclick=exit;
 next.onclick=advance;
 dialogue.addEventListener('click',e=>{if(!e.target.closest('button'))advance();});
 window.addEventListener('click',e=>{if(e.target.id==='glcanvas'&&!next.hidden&&!dialogue.hidden)advance();});
 function togglePause(){
  if(stage==='loading'||stage==='error'||stage==='finished'||stage==='reading')return;
  if(helpPaused){
   helpPaused=false;
   if(stage==='intro')say(intro);
   else if(stage==='steer'&&!turned)say(practice);
   else dialogue.hidden=true;
  }else{
   helpPaused=true;
   say('已暂停。点击屏幕或按 Esc / 空格继续。');
  }
 }
 return {
  start:lesson.start,
  get driving(){return !helpPaused&&['intro','steer','brake','after-brake','finish-drive'].includes(stage);},
  ready(){stage='intro';say(intro);},
  fail(){stage='error';say('教程资源加载失败，请点击 Skip 返回大厅后重试。',false);},
  togglePause,
  resetPoint(){hold=0;offTrack=0;return recovery;},
  tick(dt,progress,{right,brake,off,canBrake},checkpoints){
   latest=Math.max(lesson.start,Math.min(lesson.finish,progress));
   const min=stage==='brake'?lesson.brake-95:stage==='finish-drive'?lesson.straight-60:lesson.start;
   recovery=checkpoints.reduce((best,s)=>s>=min&&s<=latest&&s>best?s:best,min);
   offTrack=off?offTrack+dt:0;
   if(offTrack>.3)return {reset:this.resetPoint()};
   if((stage==='intro'||stage==='steer')&&progress>=lesson.turn){
    if(right){turned=true;prompt('');}
    else if(!turned)prompt('请右转（D 或 →）');
   }
   if((stage==='intro'||stage==='steer')&&progress>=lesson.brake){
    stage='brake';dialogue.hidden=true;prompt('长按刹车（S 或 ↓）');
   }
   if(stage==='brake'){
    hold=brake?hold+dt:0;
    if(hold>.8&&canBrake)return {lock:true};
    if(progress>lesson.retryBrake){
     this.resetPoint();
     return {reset:lesson.brake-65};
    }
   }
   if(stage==='after-brake'&&progress>=lesson.straight)showPage(2);
   else if(stage==='finish-drive'&&progress>=lesson.finish){
    stage='finished';dialogue.hidden=true;prompt('');finish.hidden=false;
    finish.querySelector('h2').focus();
   }
   return {};
  },
  locked(){showPage(0);}
 };
}
