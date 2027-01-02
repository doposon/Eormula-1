// Distances are along the game's Silverstone GP centreline.
const lesson = {start:25, turn:200, brake:585, retryBrake:815, straight:1180, finish:2180};
const popupDuration=8000;
const copyByLanguage={
 zh:{
  title:'新手教程',skip:'跳过',settings:'设置',dialogue:'教学提示',route:'正在读取银石赛道路线…',progress:'资源下载进度',
  download:'正在下载赛车和赛道资源…',unpack:'下载完成，正在解压赛道和奔驰模型…',graphics:'模型已就绪，正在准备光影和辅助线…',
  intro:'你可以用 W、A、S、D 或方向键来控制。点击右上角的「跳过」可以退出教程。',practice:'按住 W、A、S、D 或方向键试一试。',
  followLine:'跟着辅助线往前开一段吧。',turn:'请右转（D 或 →）',brakeCue:'长按刹车（S 或 ↓）',
  controls:['<b>V</b> 切换追尾、座舱、防滚架摄像机、前翼和车尾视角',
   '<b>R</b> 重置车辆，回到当前路段的检查点','<b>Esc / 空格</b> 暂停或继续，<b>Enter</b> 继续教学提示',
   '<b>S / ↓</b> 车停稳后继续按住可以倒车'],
  pages:['你看，抱死了。抱死会大幅磨损轮胎，也会让赛车很难有效转弯。正常驾驶时，高速下长按重刹超过 1.2 秒会触发抱死。',
   '高速重刹时，如果需要继续减速，可每次按住刹车约 1 秒，短暂松开后再按下，以免持续重刹触发抱死。',
   '其他按键','设置里可以调驾驶辅助的介入程度。驾驶辅助的刹车点不一定是最优解，请勿过度依赖。',
   '你可以跟随辅助线行驶。红色代表速度过快，需要减速通过。','发挥你的实力跑完这一段吧！'],
  next:'》按 Enter 继续',finish:'教程结束',exit:'按 Enter 返回大厅',paused:'已暂停。按 Enter 继续。',
  error:'教程资源加载失败。请选择「跳过」返回大厅，然后重试。',
  off:'你似乎偏离了赛道，已重置。',reset:'车辆已重置。',retry:'已回到刹车练习点，再试一次。'
 },
 en:{
  title:'Driving Tutorial',skip:'Skip',settings:'Settings',dialogue:'Tutorial instructions',route:'Loading the Silverstone circuit layout…',progress:'Asset download progress',
  download:'Downloading car and track assets…',unpack:'Download complete. Unpacking Silverstone and the Mercedes…',graphics:'Models ready. Setting up the lighting and racing line…',
  intro:'Use W, A, S, D or the arrow keys to drive. Select Skip in the top-right corner to exit.',practice:'Try holding W, A, S, D or the arrow keys to see how the car responds.',
  followLine:'Follow the racing line for a little while.',turn:'Turn right (D or →)',brakeCue:'Hold the brake (S or ↓)',
  controls:['<b>V</b> Cycle through chase, cockpit, T-cam, front-wing and rear-facing views',
   '<b>R</b> Reset the car to the current checkpoint','<b>Esc / Space</b> Pause or resume. <b>Enter</b> advances the lesson',
   '<b>S / ↓</b> Keep holding once the car stops to reverse'],
  pages:['That was a lock-up. Locked tyres wear quickly and make it much harder to steer. In normal driving, holding heavy brake for over 1.2 seconds at high speed triggers a lock-up.',
   'When braking hard from high speed, hold the brakes for about one second at a time, then release briefly and reapply if you still need to slow down. This helps avoid a lock-up.',
   'Other controls','Adjust the level of driving assistance in Settings. The assists may brake at different points from an experienced driver, so use your own judgement.',
   'Follow the racing line. When it turns red, you are carrying too much speed and need to slow down.','Take it from here and drive to the end of this section!'],
  next:'Press Enter to continue',finish:'Tutorial Complete',exit:'Press Enter to return to the lobby',paused:'Paused. Press Enter to resume.',
  error:'The tutorial could not load. Select Skip to return to the lobby and try again.',
  off:'You left the track. The car has been reset.',reset:'The car has been reset.',retry:'Back at the braking practice point. Give it another go.'
 }
};

export function createDrivingTutorial(language,exit){
 const strings=copyByLanguage[language];
 const {intro,practice,followLine,brakeCue,pages}=strings;
 const ui=document.createElement('section');
 ui.id='drivingTutorial';
 ui.setAttribute('aria-label',strings.title);
 ui.dataset.noI18n='';
 document.documentElement.lang=language==='zh'?'zh-CN':'en';
 ui.innerHTML=`
  <header class="tutorial-top"><h1>${strings.title}</h1><div class="tutorial-top-actions"><button type="button" data-settings aria-controls="settingsPanel" hidden>${strings.settings}</button><button type="button" data-skip>${strings.skip}</button></div></header>
  <div class="tutorial-cue" role="status" hidden></div>
  <div class="tutorial-reset" role="status" hidden></div>
  <section class="tutorial-dialogue" aria-label="${strings.dialogue}">
   <p aria-live="polite">${strings.route}</p>
   <progress class="tutorial-progress" aria-label="${strings.progress}"></progress>
   <ul hidden>${strings.controls.map(control=>'<li>'+control+'</li>').join('')}</ul>
   <div class="tutorial-actions"><button type="button" data-next hidden>${strings.next}</button></div>
  </section>
  <section class="tutorial-finish" hidden><h2 tabindex="-1">${strings.finish}</h2>
   <div class="tutorial-actions"><button type="button" data-exit>${strings.exit}</button></div>
  </section>`;
 document.body.classList.add('tutorial-mode');
 document.body.append(ui);
 if(window.parent!==window)window.parent.postMessage('tutorial-loading-visible',location.origin);
 const dialogue=ui.querySelector('.tutorial-dialogue'),copy=dialogue.querySelector('p');
 const controls=dialogue.querySelector('ul'),cue=ui.querySelector('.tutorial-cue');
 const next=ui.querySelector('[data-next]'),skip=ui.querySelector('[data-skip]'),finish=ui.querySelector('.tutorial-finish');
 const settingsButton=ui.querySelector('[data-settings]');
 const resetNotice=ui.querySelector('.tutorial-reset'),loadingBar=dialogue.querySelector('progress');
 let stage='loading',page=-1,hold=0,turned=false,turnPrompted=false,offTrack=0,helpPaused=false,settingsOpen=false;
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
  if(event.key!=='Enter'||settingsOpen||event.target===skip||event.target===settingsButton)return;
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
   say(strings.paused);
  }
 }
 return {
  start:lesson.start,
  finishDistance:lesson.finish,
  settingsButton,
  setSettingsOpen(open){
   settingsOpen=open;
   settingsButton.setAttribute('aria-expanded',String(open));
   clearTimeout(dialogueTimer);
   if(!open&&!dialogue.hidden&&!next.hidden)dialogueTimer=setTimeout(advance,popupDuration);
  },
  get driving(){return !settingsOpen&&!helpPaused&&['intro','try-controls','steer','brake','after-brake','finish-drive'].includes(stage);},
  loading(key,loaded=0,total=0){
   copy.textContent=strings[key]+(total?' '+loaded+' / '+total:'');
   loadingBar.hidden=false;
   if(total>0){loadingBar.max=total;loadingBar.value=loaded;}
   else loadingBar.removeAttribute('value');
  },
  resetNotice(key='off'){
   clearTimeout(resetTimer);
   resetNotice.textContent=strings[key];resetNotice.hidden=false;
   resetTimer=setTimeout(()=>{resetNotice.hidden=true;},popupDuration);
  },
  ready(){stage='intro';settingsButton.hidden=false;say(intro);},
  fail(){stage='error';say(strings.error,{timed:false});},
  togglePause,
  resetPoint(){hold=0;offTrack=0;return recovery;},
  tick(dt,progress,{right,brake,off,canBrake,crossedFinish},checkpoints){
   const latest=Math.max(lesson.start,Math.min(lesson.finish,progress));
   const min=stage==='brake'?lesson.brake-95:stage==='finish-drive'?lesson.straight-60:lesson.start;
   recovery=checkpoints.reduce((best,s)=>s>=min&&s<=latest&&s>best?s:best,min);
   if(stage==='finish-drive'&&(crossedFinish||(!off&&progress>=lesson.finish))){
    stage='finished';hideDialogue();prompt('');finish.hidden=false;
    finishTimer=setTimeout(end,popupDuration);
    finish.querySelector('h2').focus();
    return {};
   }
   offTrack=off?offTrack+dt:0;
   if(offTrack>.3){
    this.resetNotice();
    if(stage==='brake')prompt(brakeCue);
    return {reset:this.resetPoint()};
   }
   const learningControls=['intro','try-controls','steer'].includes(stage);
   if(learningControls&&progress>=lesson.turn){
    if(right){turned=true;prompt('');}
    else if(!turned&&!turnPrompted){turnPrompted=true;prompt(strings.turn);}
   }
   if(learningControls&&progress>=lesson.brake){
    stage='brake';hideDialogue();prompt(brakeCue);
   }
   if(stage==='brake'){
    hold=brake?hold+dt:0;
    if(hold>.8&&canBrake)return {lock:true};
    if(progress>lesson.retryBrake){
     this.resetPoint();
     this.resetNotice('retry');
     prompt(brakeCue);
     return {reset:lesson.brake};
    }
   }
   if(stage==='after-brake'&&progress>=lesson.straight)showPage(2);
   return {};
  },
  locked(){showPage(0);}
 };
}
