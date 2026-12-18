(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {Renderer,Sound,Menu,Race,formatTime,map,mapPoint}=Racer;
  const ticksPerSecond=120, tick=1/ticksPerSecond;
  const held=new Set();
  const panel=$('panel');
  const audio=new Sound();
  let gl, menu, race, state='setup', config, view=0, previous=0, accumulator=0, countdownTicks=0;
  let best=null, gamepadPause=false;

  function fail(error) {
    $('error').hidden=false;
    $('error').textContent='Apex Shift could not start. '+error.message;
    console.error(error);
  }
  function closePanel(){
    if(panel.open)panel.close();
    held.clear();
    document.activeElement?.blur();
  }
  function setup(){
    closePanel();
    audio.park();
    state='setup';
    race=null;
    $('hud').hidden=true;
    $('setup').hidden=false;
    $('scene').setAttribute('aria-label','Three-dimensional car and circuit preview');
    menu.go(0);
  }
  function start(options) {
    closePanel();
    config=options;
    race=new Race(options);
    state='driving';
    countdownTicks=3*ticksPerSecond;
    accumulator=0;
    $('setup').hidden=true;
    $('hud').hidden=false;
    $('scene').setAttribute('aria-label','Race on '+race.track.name);
    $('minimap').innerHTML=map(race.track,race.drivers.length);
    gl.race(race,view);
    hud();
    audio.cue('count');
    previous=performance.now();
  }
  function pause() {
    if(state!=='driving')return;
    state='paused';
    audio.park();
    held.clear();
    showPause();
  }
  function showPause() {
    panel.innerHTML='<div class="eyebrow">'+race.track.name+'</div><h2>Paused</h2>'+
      '<div class="stack"><button class="primary" id="resume">Resume</button><button id="restart">Restart race</button>'+
      '<button id="options">Settings &amp; controls</button><button id="exit">Return to garage</button></div>';
    $('resume').onclick=resume;
    $('restart').onclick=()=>start(config);
    $('options').onclick=()=>menu.options(false,showPause);
    $('exit').onclick=setup;
    panel.oncancel=e=>{e.preventDefault();resume()};
    if(!panel.open)panel.showModal();
  }
  function resume() {
    closePanel();
    state='driving';
    previous=performance.now();
  }
  function finish() {
    state='finished';
    audio.park();
    audio.cue('finish');
    held.clear();
    const player=race.player, rank=race.standings.indexOf(player)+1;
    const fastest=Math.min(...player.lapTimes);
    const key='apex-shift-best-v1-'+race.track.id+'-'+player.car.id;
    best=fastest;
    try{
      const old=Number(localStorage.getItem(key));
      if(old>0 && Number.isFinite(old))best=Math.min(old,fastest);
      localStorage.setItem(key,String(best));
    }catch{ /* Local storage is optional for offline play. */ }
    const title=race.drivers.length===1?'Trial complete':rank===1?'Victory':'Finished P'+rank;
    const table=race.standings.map((d,i)=>{
      const time=d.finishTime===null?'Lap '+d.lap:formatTime(d.finishTime);
      return '<div class="'+(d===player?'you':'')+'"><b>'+(i+1)+'</b><span>'+d.name+'</span><span>'+d.car.name+'</span><strong>'+time+'</strong></div>';
    }).join('');
    panel.innerHTML='<div class="eyebrow">'+race.track.name+'</div><h2>'+title+'</h2>'+
      '<div class="times"><span>Race time <b>'+formatTime(race.time)+'</b></span><span>Best lap <b>'+formatTime(fastest)+'</b></span></div>'+
      '<small>Car record &nbsp; '+formatTime(best)+'</small><div class="standings">'+table+'</div>'+
      '<div class="stack"><button class="primary" id="again">Race again</button><button id="exit">Return to garage</button></div>';
    $('again').onclick=()=>start(config);
    $('exit').onclick=setup;
    panel.oncancel=e=>{e.preventDefault();setup()};
    panel.showModal();
  }
  function hud() {
    const p=race.player;
    $('rank').innerHTML=(race.standings.indexOf(p)+1)+' <em>/ '+race.drivers.length+'</em>';
    $('lap').textContent='Lap '+p.lap+' / '+race.laps;
    $('time').textContent=formatTime(race.time);
    $('velocity').textContent=Math.round(p.speed*3.6);
    $('rpm').style.transform='scaleX('+p.speed*3.6/p.car.speed+')';
    $('signal').textContent=countdownTicks>0?Math.ceil(countdownTicks/ticksPerSecond):race.time<.78?'GO!':'';
    const bend=race.track.sample(p.s+Math.max(10,p.speed*.96)).curvature;
    const demand=Math.abs(bend)*p.speed**2;
    const limit=12+.34*p.car.grip;
    $('hint').textContent=countdownTicks>0 || (p.speed===0&&race.time<3)?
      (matchMedia('(pointer:coarse)').matches?'Hold GAS to accelerate':'Accelerate with W or ↑'):
      demand>limit*.94?'Brake  '+(bend>0?'››':'‹‹'):
      demand>limit*.66?(bend>0?'Right  ››':'‹‹  Left'):'';
    for(let i=0;i<race.drivers.length;i++){
      const d=race.drivers[i], [x,y]=mapPoint(race.track,d.s);
      const dot=$('dot'+i);
      dot.setAttribute('cx',x);dot.setAttribute('cy',y);
      dot.setAttribute('opacity',d.finishTime===null?1:0);
    }
  }

  function gamepad() {
    try{return navigator.getGamepads?.()?.[0]}catch{return null}
  }
  function controls() {
    const down=(a,b)=>held.has(a)||held.has(b);
    const pad=gamepad();
    const axis=pad?.axes[0]||0, stick=Math.abs(axis)<.12?0:axis;
    const pressed=i=>!!pad?.buttons[i]?.pressed;
    if(pressed(9)&&!gamepadPause)pause();
    gamepadPause=pressed(9);
    return {
      gas:down('ArrowUp','KeyW')||pressed(7)||pressed(0),
      brake:down('ArrowDown','KeyS')||pressed(6),
      steer:((+down('ArrowRight','KeyD'))-(+down('ArrowLeft','KeyA')))||stick,
      handbrake:held.has('Space')||pressed(1)
    };
  }
  function frame(now) {
    if(state==='paused' && $('resume')){
      const startPressed=!!gamepad()?.buttons[9]?.pressed;
      if(startPressed&&!gamepadPause)resume();
      gamepadPause=startPressed;
    }
    if(state==='driving'){
      const input=controls();
      if(state!=='driving'){requestAnimationFrame(frame);return}
      const p=race.player, old=p.impact;
      accumulator+=Math.max(0,Math.min((now-previous)/1000,.1));
      previous=Math.max(previous,now);
      // A frame can contain both the last countdown tick and the first driving ticks.
      // Allow one nanosecond for floating-point error at exact tick boundaries.
      while(accumulator+1e-9>=tick&&!race.finished){
        accumulator-=tick;
        if(countdownTicks>0){
          countdownTicks--;
          if(countdownTicks%ticksPerSecond===0)audio.cue(countdownTicks?'count':'go');
        }else race.step(tick,input);
      }
      if(countdownTicks===0){
        if(p.impact>old+.075)audio.cue('impact');
        audio.drive(p.speed,p.car.speed/3.6,input.gas,p.skid>.30);
      }
      gl.race(race,view);
      hud();
      if(race.finished)finish();
    }
    requestAnimationFrame(frame);
  }

  try{
    gl=new Renderer($('scene'));
    menu=new Menu(gl,audio,start);
  }catch(e){fail(e);return}
  if(window.location?.protocol.startsWith('http')){
    $('leave').href='../';
    $('leave').hidden=false;
  }
  const changeView=()=>{view=(view+1)%3};
  $('view').onclick=changeView;
  $('pause').onclick=pause;
  $('scene').addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    pause();
    fail(new Error('Graphics context lost. Reload to reconnect.'));
  });
  const unlock=()=>audio.unlock();
  window.addEventListener('pointerdown',unlock,true);
  window.addEventListener('click',e=>{
    if(e.target.closest('button'))audio.cue('click');
  },true);
  for(const b of document.querySelectorAll('[data-hold]')){
    b.onpointerdown=e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId);
      held.add(b.dataset.hold);
    };
    b.onlostpointercapture=()=>held.delete(b.dataset.hold);
    b.oncontextmenu=e=>e.preventDefault();
  }
  let keyboardFocus=false;
  window.addEventListener('pointerdown',()=>{keyboardFocus=false});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    unlock();
    if(e.key==='Tab')keyboardFocus=true;
    if(panel.open){
      if((e.code==='KeyP'||e.key==='Escape')&&state==='paused'&&$('resume')&&!e.repeat){e.preventDefault();resume()}
      return;
    }
    if(e.code==='KeyM'&&!e.repeat){menu.toggleMute();return}
    if(state==='setup'){
      if(keyboardFocus&&e.target.closest('button, a')&&e.key==='Enter')return;
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Escape'].includes(e.key)){
        e.preventDefault();
        if(e.repeat&&e.key==='Enter')return;
        audio.cue('click');
        menu.key(e.key);
      }
      return;
    }
    if(state!=='driving')return;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code))e.preventDefault();
    held.add(e.code);
    if(e.repeat)return;
    if(e.key==='Escape'||e.code==='KeyP'){e.preventDefault();pause()}
    if(e.code==='KeyC')changeView();
    if(e.code==='KeyR'&&countdownTicks===0)race.resetPlayer();
  });
  window.addEventListener('keyup',e=>held.delete(e.code));
  window.addEventListener('resize',()=>{
    if(state==='setup')menu.render();
    else if(race)gl.race(race,view);
  });
  window.addEventListener('blur',()=>{held.clear();pause();audio.suspend(true)});
  window.addEventListener('focus',()=>{if(audio.ctx)audio.suspend(false);else audio.paused=false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  requestAnimationFrame(frame);
})();
