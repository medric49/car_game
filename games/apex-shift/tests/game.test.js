'use strict';
// Run the actual setup and frame handlers against an in-memory clock. The separate
// browser test covers layout, shader compilation, sound unlock and native events.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../play');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

function session({protocol='file:',narrow=false,coarse=false}={}){
  const nodes=new Map(), hooks={}, storage=new Map(), frames=[], buttons={};
  const ids=/\sid="([\w-]+)"/g, attributes=/\bdata-(step|id|hold|change)="(\w+)"/g;
  let time=0;
  class Element {
    constructor(){this.dataset={};this.style={};this.hidden=false;this.open=false}
    setAttribute(k,v){this[k]=v}
    removeAttribute(k){delete this[k]}
    set innerHTML(s){
      // A pause dialog replaces its buttons with the settings form, and vice versa.
      for(const [,id] of (this.markup||'').matchAll(ids))nodes.delete(id);
      for(const [,name,value] of (this.markup||'').matchAll(attributes))delete buttons[name][value];
      this.markup=s;index(s);
    }
    get innerHTML(){return this.markup}
    showModal(){this.open=true}
    close(){this.open=false}
    addEventListener(k,fn){this[k]=fn}
    setPointerCapture(id){this.pointer=id}
    blur(){}
    closest(){return null}
  }
  function index(s){
    for(const [,id] of s.matchAll(ids))nodes.set(id,new Element());
    for(const [,name,value] of s.matchAll(attributes)){
      const button=new Element();
      button.dataset[name]=value;
      (buttons[name]??={})[value]=button;
    }
  }
  index(html);
  const el=id=>nodes.get(id);
  const document={
    getElementById:el,
    activeElement:new Element(),
    addEventListener(k,fn){this[k]=fn},
    querySelectorAll(selector){
      const [,name]=selector.match(/^\[data-(\w+)\]$/);
      return Object.values(buttons[name]||{});
    }
  };
  const window={
    location:{protocol},
    addEventListener(k,fn){
      const previous=hooks[k];
      hooks[k]=e=>{previous?.(e);fn(e)};
    }
  };
  const log={cues:[]};
  const env=vm.createContext({
    console:{error:e=>log.error=e}, document, window, performance:{now:()=>time},navigator:{},
    requestAnimationFrame:f=>frames.push(f),
    matchMedia:q=>({matches:q==='(pointer:coarse)'?coarse:narrow}),
    localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)}
  });
  class Renderer {
    thumbnail(car){return 'car-'+car.id}
    garage(car,angle){log.car=car;log.angle=angle}
    preview(track){log.track=track}
    race(race,view){log.race=race;log.view=view}
  }
  for(const [,src] of html.matchAll(/<script src="([^"]+)"/g)){
    if(src==='src/game.js'){
      env.Racer.Renderer=Renderer;
      env.Racer.Sound=class extends env.Racer.Sound {
        constructor(){super();log.audio=this}
        cue(name){log.cues.push(name)}
      };
    }
    const filename=path.join(root,src);
    vm.runInContext(fs.readFileSync(filename,'utf8'),env,{filename});
  }
  assert.ok(!el('error').textContent);
  function key(k,code=k,options={}){
    hooks.keydown({key:k,code,preventDefault(){},target:document.activeElement,...options});
  }
  function step(count=1,frameMs=100){
    while(count--){
      time+=frameMs;
      assert.equal(frames.length,1);
      frames.shift()(time);
    }
  }
  return {el,key,step,log,storage,hooks,buttons,document,navigator:env.navigator,api:env.Racer};
}

test('garage wraps the full roster, maps every circuit and enforces field and lap limits',()=>{
  const {el,key,log,api}=session();
  for(let i=0;i<8;i++){assert.equal(log.car.id,i);key('ArrowRight')}
  assert.equal(log.car.id,0);
  key('ArrowLeft');key('Enter');
  for(let i=0;i<20;i++){
    assert.equal(log.track.id,i);
    assert.doesNotMatch(el('details').innerHTML,/NaN|undefined|Infinity/);
    key('ArrowRight');
  }
  key('Enter');
  for(let i=0;i<15;i++)key('ArrowLeft');
  assert.equal(log.race.drivers.length,1);
  for(let i=0;i<15;i++)key('ArrowRight');
  assert.equal(log.race.drivers.length,12);
  key('ArrowDown');
  for(let i=0;i<8;i++)key('ArrowRight');
  assert.equal(log.race.laps,5);
  assert.equal(log.race.player.car.id,7);
  assert.equal(api.formatTime(62.1234),'01:02.123');
});

test('a held throttle produces the same launch across frame rates, including frames spanning GO',()=>{
  let reference;
  for(const frameMs of [100,96,50,16,10,1000/60,1000/144]){
    const {key,step,log,el}=session();
    key('Enter');key('Enter');key('Enter');key('w','KeyW');
    const count=Math.floor(4800/frameMs);
    step(count,frameMs);
    if(count*frameMs<4800)step(1,4800-count*frameMs);
    const {race,cues}=log;
    assert.deepEqual(cues.filter(c=>c!=='click'),['count','count','count','go']);
    assert.ok(Math.abs(race.time-1.8)<1e-9,'race time at '+frameMs+' ms per frame');
    assert.equal(el('time').textContent,'00:01.800');
    const positions=Array.from(race.drivers,d=>[d.s,d.offset,d.speed]);
    reference??=positions;
    assert.deepEqual(positions,reference);
  }
});

test('pause preserves a partial countdown tick and restart clears it',()=>{
  const {key,step,log,el}=session();
  key('Enter');key('Enter');key('Enter');
  step(29);step(1,99);
  assert.equal(String(el('signal').textContent),'1');
  key('Escape');step(50);el('resume').onclick();
  key('w','KeyW');step(1,1);
  assert.equal(el('signal').textContent,'GO!');
  assert.equal(log.race.time,0);
  step(1,8);
  assert.equal(log.race.player.speed,0);
  key('Escape');el('restart').onclick();
  step(30);
  assert.equal(el('signal').textContent,'GO!');
  step(1,1);
  assert.equal(log.race.time,0);
  step(1,8);
  assert.equal(log.race.time,1/120);
});

test('start, countdown, throttle, pause, camera, recovery, finish, record, rematch and exit',()=>{
  const {el,key,log,step,hooks,storage}=session();
  key('Enter');key('Enter');key('ArrowDown');key('ArrowLeft');key('Enter');
  const race=log.race;
  assert.equal(race.laps,1);
  assert.equal(race.drivers.length,6);
  key('w','KeyW');
  step(29);
  assert.equal(race.player.speed,0);
  step(25);
  assert.ok(race.player.speed>10);
  key('c','KeyC');step();assert.equal(log.view,1);
  key('Escape');
  assert.ok(el('panel').open);
  const t=race.time;
  step(16);assert.equal(race.time,t);
  el('resume').onclick();
  key('r','KeyR');
  assert.equal(race.player.speed,0);
  hooks.blur();
  assert.ok(el('panel').open);
  hooks.focus();
  el('resume').onclick();
  key('w','KeyW');
  step(1500);
  assert.equal(race.finished,true);
  assert.ok(el('panel').open);
  assert.match(el('panel').innerHTML,/Race again/);
  assert.equal(storage.size,1);
  assert.ok([...storage.values()][0]>10);
  el('again').onclick();
  assert.equal(log.race.time,0);
  assert.equal(log.race.finished,false);
  key('Escape');el('exit').onclick();
  assert.equal(el('setup').hidden,false);
  assert.equal(el('hud').hidden,true);
});

test('a solo race spans all five laps and stores the fastest lap',()=>{
  const {key,log,step,el,storage}=session();
  key('Enter');key('ArrowRight');key('ArrowRight');key('Enter');
  for(let i=0;i<5;i++)key('ArrowLeft');
  key('ArrowDown');
  for(let i=0;i<3;i++)key('ArrowRight');
  key('Enter');key('ArrowUp');step(5000);
  assert.match(el('panel').innerHTML,/Trial complete/);
  const laps=log.race.player.lapTimes;
  assert.equal(laps.length,5);
  assert.equal(Math.min(...laps),Number([...storage.values()][0]));
});

test('pointer selection, rotation and grid edits survive navigation on the compact layout',()=>{
  const {el,buttons,log,hooks}=session({protocol:'https:',narrow:true});
  assert.equal(el('leave').href,'../');
  assert.equal(buttons.step[2].disabled,true);
  assert.equal(Object.keys(buttons.id).length,3);
  const rotate=el('rotate');
  rotate.onpointerdown({pointerId:7,clientX:10});
  assert.equal(rotate.pointer,7);
  rotate.onpointermove({clientX:50});
  const angle=log.angle;
  assert.ok(angle>0);
  rotate.onlostpointercapture();
  rotate.onpointermove({clientX:90});
  assert.equal(log.angle,angle);
  buttons.id[2].onclick();
  assert.equal(log.angle,0);
  assert.equal(log.car.id,2);
  buttons.step[1].onclick();
  assert.equal(buttons.step[1]['aria-current'],'step');
  el('prev').onclick();
  assert.equal(log.track.id,19);
  el('next').onclick();
  assert.equal(log.track.id,0);
  el('continue').onclick();
  buttons.change[0].onclick();
  buttons.change[3].onclick();
  el('back').onclick();
  hooks.resize();
  el('continue').onclick();
  el('continue').onclick();
  assert.equal(log.race.player.car.id,2);
  assert.equal(log.race.track.id,0);
  assert.equal(log.race.drivers.length,5);
  assert.equal(log.race.laps,3);
});

test('keyboard shortcuts respect button focus, modifiers and repeated Enter presses',()=>{
  const {key,el,log,hooks}=session();
  key('ArrowRight','ArrowRight',{altKey:true});
  assert.equal(log.car.id,0);
  key('ArrowDown');
  assert.equal(log.car.id,5);
  key('Tab');
  const button={closest:()=>el('continue')};
  key('Enter','Enter',{target:button});
  assert.equal(Number(el('setup').dataset.page),0);
  hooks.pointerdown();
  const before=log.cues.length;
  hooks.click({target:button});
  assert.deepEqual(log.cues.slice(before),['click']);
  key('Enter','Enter',{target:button});
  key('Enter','Enter',{repeat:true});
  assert.equal(Number(el('setup').dataset.page),1);
  key('ArrowUp');
  assert.equal(log.track.id,15);
  key('Escape');
  key('Escape');
  assert.equal(Number(el('setup').dataset.page),0);
  assert.equal(log.car.id,5);
});

test('sound settings restore both channels after mute and cancel returns to the pause menu',()=>{
  const {el,key,log,step}=session();
  const {audio}=log;
  assert.equal(el('leave').href,undefined);
  el('controls').onclick();
  assert.match(el('panel').innerHTML,/Handbrake/);
  assert.equal(el('song'),undefined);
  el('close').onclick();
  el('mute').onclick();
  assert.deepEqual([audio.music,audio.sfx],[0,0]);
  el('settings').onclick();
  const level=el('music-level');
  level.value='31';
  level.nextElementSibling={};
  level.oninput({target:level});
  assert.equal(level.nextElementSibling.value,'31%');
  assert.deepEqual([audio.music,audio.sfx],[.31,.72]);
  el('song').onchange({target:{value:'3'}});
  assert.equal(audio.index,3);
  assert.match(el('music').innerHTML,/Zero Periapsis/);
  el('close').onclick();
  key('m','KeyM');
  assert.match(el('mute')['aria-label'],/Enable/);
  key('m','KeyM');
  assert.deepEqual([audio.music,audio.sfx],[.31,.72]);
  el('music').onclick();
  assert.equal(Number(el('song').value),3);
  el('close').onclick();
  key('Enter');key('Enter');key('Enter');
  step(32);
  el('pause').onclick();
  const pausedAt=log.race.time;
  el('options').onclick();
  key('p','KeyP');
  el('panel').oncancel({preventDefault(){}});
  step(3);
  assert.equal(log.race.time,pausedAt);
  assert.ok(el('panel').open && el('resume'));
  key('Escape');
  step();
  assert.ok(log.race.time>pausedAt);
});

test('controller steering has a dead zone and holding Start toggles pause only once',()=>{
  const {key,step,navigator,log,el,hooks}=session();
  const pad={axes:[.08],buttons:Array.from({length:10},()=>({pressed:false}))};
  navigator.getGamepads=()=>[pad];
  key('Enter');key('Enter');key('Enter');
  pad.buttons[7].pressed=true;
  step(40);
  const {player}=log.race;
  assert.ok(player.speed>0);
  assert.equal(player.steer,0);
  pad.axes[0]=-.75;
  step(2);
  assert.ok(player.steer<0);
  key('ArrowRight');
  step(2);
  assert.ok(player.steer>0);
  hooks.keyup({code:'ArrowRight'});
  pad.buttons[9].pressed=true;
  const before=log.race.time;
  step(6);
  assert.ok(el('panel').open);
  assert.equal(log.race.time,before);
  pad.buttons[9].pressed=false;
  step();
  pad.buttons[9].pressed=true;
  step(4);
  assert.ok(!el('panel').open && log.race.time>before);
  assert.ok(player.steer<0);
  const speed=player.speed;
  pad.buttons[6].pressed=true;
  step();
  assert.ok(player.braking && player.speed<speed);
});

test('touch release, visibility changes and graphics loss stop driving input',()=>{
  const {el,key,step,buttons,log,document,hooks}=session({coarse:true});
  key('Enter');key('Enter');key('Enter');
  assert.match(el('hint').textContent,/GAS/);
  const gas=buttons.hold.ArrowUp;
  let blocked=false;
  gas.oncontextmenu({preventDefault(){blocked=true}});
  assert.ok(blocked);
  gas.onpointerdown({pointerId:4,preventDefault(){}});
  assert.equal(gas.pointer,4);
  step(40);
  const {player}=log.race;
  const speed=player.speed;
  assert.ok(speed>0);
  gas.onlostpointercapture();
  step();
  assert.ok(player.speed<speed);
  document.hidden=true;
  document.visibilitychange();
  assert.ok(el('panel').open);
  document.hidden=false;
  el('panel').oncancel({preventDefault(){}});
  el('view').onclick();
  hooks.resize();
  assert.equal(log.view,1);
  const before=log.race.time;
  el('scene').webglcontextlost({preventDefault(){}});
  step(5);
  assert.equal(log.race.time,before);
  assert.equal(el('error').hidden,false);
  assert.match(el('error').textContent,/Graphics context lost.*Reload/);
  assert.match(log.error.message,/Graphics context lost/);
});

test('rematches keep an earlier record and finish normally if storage refuses a write',()=>{
  const {key,step,el,storage}=session();
  const record='apex-shift-best-v1-0-0';
  storage.set(record,'30');
  key('Enter');key('Enter');
  for(let i=0;i<5;i++)key('ArrowLeft');
  key('ArrowDown');key('ArrowLeft');key('Enter');
  key('ArrowUp');step(1200);
  assert.match(el('panel').innerHTML,/Car record &nbsp; 00:30\.000/);
  assert.equal(storage.get(record),'30');
  el('again').onclick();
  storage.clear();
  storage.set=()=>{throw Error('Quota exceeded')};
  key('ArrowUp');step(1200);
  assert.match(el('panel').innerHTML,/Trial complete/);
  assert.doesNotMatch(el('panel').innerHTML,/Car record &nbsp; 00:30\.000/);
  el('panel').oncancel({preventDefault(){}});
  assert.ok(!el('panel').open && !el('setup').hidden);
});
