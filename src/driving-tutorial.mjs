// Distances are along the game's Silverstone GP centreline.
const lesson = {start:25, turn:200, brake:585, retryBrake:815, straight:1180, finish:2180};
const popupDuration=8000;
const followLine='跟着辅助线往前开一段吧。';
const brakeCue='长按刹车（S 或 ↓）';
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
  <div class="tutorial-reset" role="status" hidden></div>
  <section class="tutorial-dialogue" aria-label="教学提示">
   <p aria-live="polite">正在读取银石赛道路线…</p>
   <progress class="tutorial-progress" aria-label="资源下载进度"></progress>
   <ul hidden>
    <li><b>V</b> 切换追尾、座舱、Halo、前翼和后视镜头</li>
    <li><b>R</b> 重置车辆。教程中会回到当前路段的检查点</li>
    <li><b>Esc / 空格</b> 暂停或继续，<b>Enter</b> 继续教学提示</li>
    <li><b>S / ↓</b> 车停稳后继续按住可以倒车</li>
   </ul>
   <div class="tutorial-actions"><button type="button" data-next hidden>》按 Enter 继续</button></div>
  </section>
  <section class="tutorial-finish" hidden><h2 tabindex="-1">教程结束</h2>
   <div class="tutorial-actions"><button type="button" data-exit>按 Enter 返回大厅</button></div>
  </section>`;
 document.body.classList.add('tutorial-mode');
 document.body.append(ui);
 if(window.parent!==window)window.parent.postMessage('tutorial-loading-visible',location.origin);
 const dialogue=ui.querySelector('.tutorial-dialogue'),copy=dialogue.querySelector('p');
 const controls=dialogue.querySelector('ul'),cue=ui.querySelector('.tutorial-cue');
 const next=ui.querySelector('[data-next]'),skip=ui.querySelector('[data-skip]'),finish=ui.querySelector('.tutorial-finish');
 const resetNotice=ui.querySelector('.tutorial-reset'),loadingBar=dialogue.querySelector('progress');
 let stage='loading',page=-1,hold=0,turned=false,turnPrompted=false,offTrack=0,helpPaused=false;
 let recovery=lesson.start,dialogueTimer,cueTimer,resetTimer,finishTimer;
 function hideDialogue(){
  clearTimeout(dialogueTimer);
  dialogue.hidden=true;
 }
 function say(message,{timed=true,showControls=false}={}){
  clearTimeout(dialogueTimer);
  copy.textContent=message;controls.hidden=!showControls;
  next.hidden=!timed;dialogue.hidden=false;loadingBar.hidden=true;
  if(timed)dialogueTimer=setTimeout(advance,popupDuration);
 }
 function prompt(message){
  clearTimeout(cueTimer);
  cue.textContent=message;cue.hidden=!message;
  if(message)cueTimer=setTimeout(()=>{cue.hidden=true;},popupDuration);
 }
 function showPage(index){
  page=index;stage='reading';prompt('');
  say(pages[index],{showControls:index===2});
 }
 function resume(stageName){
  stage=stageName;page=-1;hideDialogue();prompt('');
 }
 function advance(){
  if(stage==='finished'){end();return;}
  if(dialogue.hidden||next.hidden)return;
  if(helpPaused){togglePause();return;}
  if(stage==='intro'){stage='try-controls';say(practice);return;}
  if(stage==='try-controls'){stage='steer';say(followLine);return;}
  if(stage==='steer'){hideDialogue();return;}
  if(stage!=='reading')return;
  if(page===1){resume('after-brake');return;}
  if(page===5){resume('finish-drive');return;}
  showPage(page+1);
 }
 function end(){
  clearTimeout(finishTimer);
  exit();
 }
 skip.onclick=end;
 ui.querySelector('[data-exit]').onclick=end;
 next.onclick=advance;
 window.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||event.target===skip)return;
  event.preventDefault();
  if(!event.repeat)advance();
 });
 function togglePause(){
  if(stage==='loading'||stage==='error'||stage==='finished'||stage==='reading')return;
  if(helpPaused){
   helpPaused=false;
   if(stage==='intro')say(intro);
   else if(stage==='try-controls')say(practice);
   else if(stage==='steer'&&!turned)say(followLine);
   else hideDialogue();
  }else{
   helpPaused=true;
   say('已暂停。按 Enter 继续。');
  }
 }
 return {
  start:lesson.start,
  get driving(){return !helpPaused&&['intro','try-controls','steer','brake','after-brake','finish-drive'].includes(stage);},
  loading(message,loaded=0,total=0){
   copy.textContent=message;
   loadingBar.hidden=false;
   if(total>0){loadingBar.max=total;loadingBar.value=loaded;}
   else loadingBar.removeAttribute('value');
  },
  resetNotice(message='你似乎偏离了赛道，已重置。'){
   clearTimeout(resetTimer);
   resetNotice.textContent=message;resetNotice.hidden=false;
   resetTimer=setTimeout(()=>{resetNotice.hidden=true;},popupDuration);
  },
  ready(){stage='intro';say(intro);},
  fail(){stage='error';say('教程资源加载失败，请点击 Skip 返回大厅后重试。',{timed:false});},
  togglePause,
  resetPoint(){hold=0;offTrack=0;return recovery;},
  tick(dt,progress,{right,brake,off,canBrake},checkpoints){
   const latest=Math.max(lesson.start,Math.min(lesson.finish,progress));
   const min=stage==='brake'?lesson.brake-95:stage==='finish-drive'?lesson.straight-60:lesson.start;
   recovery=checkpoints.reduce((best,s)=>s>=min&&s<=latest&&s>best?s:best,min);
   offTrack=off?offTrack+dt:0;
   if(offTrack>.3){
    this.resetNotice();
    if(stage==='brake')prompt(brakeCue);
    return {reset:this.resetPoint()};
   }
   const learningControls=['intro','try-controls','steer'].includes(stage);
   if(learningControls&&progress>=lesson.turn){
    if(right){turned=true;prompt('');}
    else if(!turned&&!turnPrompted){turnPrompted=true;prompt('请右转（D 或 →）');}
   }
   if(learningControls&&progress>=lesson.brake){
    stage='brake';hideDialogue();prompt(brakeCue);
   }
   if(stage==='brake'){
    hold=brake?hold+dt:0;
    if(hold>.8&&canBrake)return {lock:true};
    if(progress>lesson.retryBrake){
     this.resetPoint();
     this.resetNotice('已回到刹车练习点，再试一次。');
     prompt(brakeCue);
     return {reset:lesson.brake};
    }
   }
   if(stage==='after-brake'&&progress>=lesson.straight)showPage(2);
   else if(stage==='finish-drive'&&progress>=lesson.finish){
    stage='finished';hideDialogue();prompt('');finish.hidden=false;
    finishTimer=setTimeout(end,popupDuration);
    finish.querySelector('h2').focus();
   }
   return {};
  },
  locked(){showPage(0);}
 };
}
