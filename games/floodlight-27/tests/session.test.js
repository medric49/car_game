'use strict';
// Exercise the real menus, HUD, input and frame loop with a manual clock.
// The Chromium suite handles layout, native events and actual WebGL rendering.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
for(const file of ['teams','rules','ai','match','transitions','audio','models','renderer']) require('../play/'+file+'.js');

class Element extends EventTarget {
  dataset={};
  children=[];
  nodes=new Map();
  style={setProperty(key,value){this[key]=value;}};
  classList=Object.assign(new Set(),{
    toggle(name,on){if(on)this.add(name);else this.delete(name);},
    remove(name){this.delete(name);}
  });
  textContent='';
  value='';
  querySelector(key){
    if(!this.nodes.has(key)){
      const node=new Element();
      if(key.startsWith('#')) node.id=key.slice(1);
      this.nodes.set(key,node);
    }
    return this.nodes.get(key);
  }
  querySelectorAll(key){
    if(key==='.listening') return [...this.nodes.values()].filter(el=>el.classList.has('listening'));
    // Dropdown and dialog actions are attached to the attributes rendered by the menu.
    const field=key.match(/^\[data-(\w+)\]$/)?.[1];
    if(!field) return [];
    return [...this.innerHTML.matchAll(/data-(\w+)="(\w+)"/g)]
      .filter(([,name])=>name===field).map(([attr,,value])=>{
        const button=this.querySelector('['+attr+']');
        button.dataset[field]=value;
        return button;
      });
  }
  focus(){}
  closest(){return this;}
  contains(){return true;}
  setAttribute(name,value){this[name]=value;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  append(node){this.children.push(node);}
  replaceChildren(...children){this.children=children;}
  setPointerCapture(){}
  getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
}

function session({touch=false,storage=new Map()}={}){
  const document=new Element(), window=new EventTarget();
  const $=key=>document.querySelector(key), panel=$('#panel');
  const vitals=[new Element(),new Element()];
  const noop=()=>{};
  $('#map').getContext=()=>({clearRect:noop,beginPath:noop,rect:noop,moveTo:noop,lineTo:noop,arc:noop,stroke:noop,fill:noop});
  document.createElement=tag=>{
    const node=new Element();
    if(tag==='div'){
      node.firstChild={firstChild:new Element()};
      node.lastChild={firstChild:new Element()};
    }
    return node;
  };
  const button=key=>$('#touchKeys').children.find(el=>el.dataset.key===key);
  document.querySelectorAll=key=>{
    if(key==='#footballer .vitals') return vitals;
    if(key==='#sound,#pauseSound') return [$('#sound'),$('#pauseSound')];
    if(key==='#touchKeys .active') return $('#touchKeys').children.filter(el=>el.classList.has('active'));
    return [];
  };
  for(const [id,value,label] of [['level','4','4 · Elite'],['duration','3','3 minutes']]){
    Object.assign($('#'+id),{value,selectedOptions:[{textContent:label}]});
  }
  let now=0, request=0;
  const frames=new Map(), log={};
  class Match extends FL.Match {
    constructor(options){super(options);log.live=this;}
  }
  class Renderer {
    draw(m,options){
      log.match=m;
      log.view=options;
      const view=FL.projection(FL.cameraFor(m,options,16/9),1280,720);
      this.screen=view.screen;
      this.basis={x:view.right[2],z:-view.right[0]};
    }
  }
  const context=vm.createContext({
    FL:{...FL,Renderer,Match},document,window,AbortController,location:{protocol:'file:'},
    navigator:{maxTouchPoints:touch?1:0},matchMedia:()=>({matches:false}),
    performance:{now:()=>now},Math:Object.assign(Object.create(Math),{random:()=>.125}),
    requestAnimationFrame:fn=>{frames.set(++request,fn);return request;},
    cancelAnimationFrame:id=>frames.delete(id),
    addEventListener:window.addEventListener.bind(window),
    localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}
  });
  Object.assign(window,{innerWidth:1280,innerHeight:720});
  for(const file of ['keymap','gestures','input','menus','hud','ui']){
    const filename=require.resolve('../play/'+file+'.js');
    vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
  }
  function frame(ms=17){
    assert.equal(frames.size,1);
    const [[id,fn]]=frames;
    frames.delete(id);
    now+=ms;
    fn(now);
  }
  function key(code,type){
    for(const name of type?[type]:['keydown','keyup']){
      window.dispatchEvent(Object.assign(new Event(name,{cancelable:true}),{code}));
    }
  }
  function start(){
    if(touch) document.nodes.set('#touchKeys [data-key="l2"]',button('l2'));
    $('#start').onclick();
    return log.live;
  }
  function finishSequence(){
    for(let i=0;i<190 && !panel.open && (log.match.delivery || log.match.scene);i++) frame();
    assert.ok(panel.open || !(log.match.delivery || log.match.scene));
  }
  return {$,panel,window,document,vitals,log,frames,frame,key,start,button,finishSequence,api:context.FL};
}

test('team cycling skips the opponent, and search ignores case and accents',()=>{
  const {$,api,panel}=session();
  assert.ok($('#back').hidden);
  assert.equal($('#levelLabel').textContent,'4 · Elite');
  const {pick}=api.menu;
  $('#home').querySelector('.squad').onclick();
  assert.match(panel.innerHTML,/Starting XI/);
  assert.ok(panel.innerHTML.includes(pick[0].squad[0].name));
  assert.doesNotMatch(panel.innerHTML,/data-out=/);
  $('#dismiss').onclick();
  $('#home').querySelector('.next').onclick();
  assert.equal(pick[0],FL.teams[2]);
  $('#swap').onclick();
  assert.equal(pick[1],FL.teams[2]);
  $('#away').querySelector('.team-name').onclick();
  const search=$('.search input');
  search.value='  SAO PAULO  ';
  search.oninput();
  assert.match($('#results').innerHTML,/São Paulo Verde/);
  panel.querySelector('[data-kind="country"]').onclick();
  assert.equal(search.value,'');
  search.value='xyzzy';
  search.oninput();
  assert.match($('#results').innerHTML,/No matching teams/);
  search.value='Gabon';
  search.oninput();
  const [target]=$('#results').querySelectorAll('[data-index]');
  $('#results').onclick({target});
  assert.equal(pick[1].code,'GAB');
  assert.equal(panel.open,false);
});

test('both squads show the complete ratings for every starter and substitute',()=>{
  const {$,api,panel}=session();
  for (const [side,team] of [['home',api.menu.pick[0]],['away',api.menu.pick[1]]]) {
    const kits=api.kits(...api.menu.pick), index=api.menu.pick.indexOf(team);
    $('#'+side).querySelector('.squad').onclick();
    assert.equal(panel.querySelectorAll('[data-profile]').length,23);
    panel.querySelector('[data-profile="0"]').onclick();
    for (const p of team.squad) {
      const html=panel.innerHTML;
      const kit=p.position==='GK'?api.keeperKit({kits},index):kits[index];
      assert.ok(html.includes('--kit:'+kit.primary));
      assert.ok(html.includes(p.name) && html.includes(team.name));
      assert.ok(html.includes(`<b>${p.rating}</b> OVR`));
      assert.ok(html.includes(p.primaryPosition));
      assert.ok(html.includes(`<b>${p.position}</b> ${FL.positions[p.position].name}`));
      assert.doesNotMatch(html,/Playing at|undefined|NaN/);
      assert.equal(panel.querySelectorAll('[data-group]').length,7);
      assert.equal(panel.querySelectorAll('[data-attribute]').length,34);
      for (const {code,name,fields} of FL.attributeGroups) {
        assert.ok(html.includes(`<small>${code}</small> ${name}<b>${p.ratings[code]}</b>`));
        for (const [key,label] of Object.entries(fields)) {
          assert.ok(html.includes(`<dt>${label}</dt><dd data-attribute="${key}">${p.attributes[key]}</dd>`));
        }
      }
      $('#nextPlayer').onclick();
    }
    assert.ok(panel.innerHTML.includes(team.squad[0].name));
    $('#prevPlayer').onclick();
    assert.ok(panel.innerHTML.includes(team.squad.at(-1).name));
    $('#dismiss').onclick();
    assert.ok(panel.classList.has('lineup'));
    $('#dismiss').onclick();
    assert.equal(panel.open,false);
  }
});

test('inspecting profiles preserves a pending substitution and the squad scroll position',()=>{
  const {$,panel,start,key,frame}=session();
  const m=start(), replacement=m.bench[0][1];
  m.players[2].red=true;
  $('#pause').onclick();
  $('#subs').onclick();
  assert.doesNotMatch(panel.innerHTML,/data-out="2"/);
  panel.querySelector('[data-profile="2"]').onclick();
  assert.match(panel.innerHTML,/Sent off/);
  $('#dismiss').onclick();
  panel.querySelector('[data-out="9"]').onclick();
  panel.scrollTop=320;
  panel.querySelector('[data-profile="12"]').onclick();
  assert.ok(panel.innerHTML.includes(replacement.name));
  panel.oncancel(new Event('cancel',{cancelable:true}));
  assert.equal(panel.scrollTop,320);
  assert.match(panel.innerHTML,/Choose a replacement/);
  assert.equal(m.subs[0],0);
  panel.querySelector('[data-in="1"]').onclick();
  assert.equal(m.subs[0],1);
  assert.equal(panel.querySelectorAll('[data-profile]').length,22);
  // A left back can be asked to play up front and keeps his own skill profile.
  assert.equal(m.players[9].assignedPosition,'ST');
  panel.querySelector('[data-profile="9"]').onclick();
  assert.ok(panel.innerHTML.includes(replacement.name));
  assert.match(panel.innerHTML,/<b>LB<\/b> Left Back/);
  assert.match(panel.innerHTML,/Playing at <b>ST<\/b> Striker/);
  $('#dismiss').onclick();
  $('#dismiss').onclick();
  $('#resume').onclick();
  frame();
  assert.equal($('#footballer span').textContent,'ST · '+replacement.name);
  key('KeyL');
  frame();
  $('#pause').onclick();
  $('#subs').onclick();
  assert.doesNotMatch(panel.innerHTML,/data-out=|data-in=/);
  panel.querySelector('[data-profile="9"]').onclick();
  assert.ok(panel.innerHTML.includes(replacement.name));
  assert.equal(m.subs[0],1);
});

test('tactics discard a draft on close and save applied styles for the next match',()=>{
  const storage=new Map();
  const {$,panel,start}=session({storage});
  const choose=style=>{
    const target=$('#styleList').querySelectorAll('[data-style]').find(el=>el.dataset.style===style);
    $('#styleList').onclick({target});
  };
  $('#tactics').onclick();
  choose('fast');
  assert.equal($('#choice-buildUp').textContent,'Fast build-up');
  $('#dismiss').onclick();
  assert.equal($('#tactics b').textContent,'Balanced · Balanced');
  const m=start();
  m.players[2].red=true;
  $('#pause').onclick();
  $('#adjust').onclick();
  assert.equal($('#shape').innerHTML.match(/<circle /g).length,10);
  choose('short');
  panel.querySelector('[data-phase="defence"]').onclick();
  choose('deep');
  assert.equal(m.styles.defence,'balanced');
  $('#applyPlan').onclick();
  assert.deepEqual(m.styles,{buildUp:'short',defence:'deep'});
  assert.deepEqual(session({storage}).start().styles,m.styles);
});

test('remapping requires confirmation for swaps and updates the live kick-off prompt',()=>{
  const {$,panel,start,window}=session();
  const click=(field,value,root=panel)=>{
    const target=root.querySelectorAll('[data-'+field+']').find(el=>el.dataset[field]===value);
    assert.ok(target,field+' '+value);
    const event=new Event('click');
    Object.defineProperty(event,'target',{value:target});
    panel.dispatchEvent(event);
  };
  const key=(code,type='keydown')=>panel.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}));
  $('#help').onclick();
  click('layout','arrows');
  click('scheme','alternate');
  click('section','2');
  click('bind','camera',$('#assignments'));
  panel.oncancel(new Event('cancel',{cancelable:true}));
  assert.ok(panel.open);
  assert.equal($('#done').textContent,'Done');
  click('section','0');
  key('KeyA');
  assert.match($('#testPad').textContent,/Shoot/);
  key('KeyA','keyup');
  assert.doesNotMatch($('#testPad').textContent,/Shoot/);
  key('ArrowUp');
  window.dispatchEvent(new Event('blur'));
  assert.doesNotMatch($('#testPad').textContent,/Move up/);
  click('bind','cross',$('#assignments'));
  key('CapsLock');
  assert.match($('#keyMessage').textContent,/Choose a letter/);
  key('KeyE');
  assert.equal($('#done').textContent,'Swap keys');
  $('#restore').onclick();
  assert.match($('#assignments').innerHTML,/Change X key, Short pass \/ contain, S/);
  click('bind','cross',$('#assignments'));
  key('KeyE');
  $('#done').onclick();
  assert.match($('#assignments').innerHTML,/Change X key, Short pass \/ contain, E/);
  $('#restore').onclick();
  assert.equal($('#done').textContent,'Reset keys');
  $('#done').onclick();
  assert.match($('#assignments').innerHTML,/Change X key, Short pass \/ contain, S/);
  click('bind','cross',$('#assignments'));
  key('KeyB');
  click('section','3');
  assert.match($('#assignments').innerHTML,/Fake shot.*<kbd>B<\/kbd>/);
  click('section','4');
  assert.match($('#assignments').innerHTML,/Throw .*<kbd>B<\/kbd>/);
  $('#done').onclick();
  assert.equal(panel.open,false);
  start();
  assert.equal($('#restart span').textContent,'Press B to pass');
});

test('pause, substitutions and blur preserve the match and clear a charged kick',()=>{
  const {$,panel,start,frame,key,window,frames,vitals,finishSequence}=session();
  const m=start();
  assert.equal(m.level,4);
  assert.equal(m.minutes,3);
  assert.equal($('#setup').hidden,true);
  const replacement=m.bench[0][1];
  key('Escape');
  assert.equal(frames.size,0);
  $('#pauseSound').onclick();
  assert.equal($('#pauseSound')['aria-label'],'Unmute audio');
  $('#subs').onclick();
  panel.querySelector('[data-out="3"]').onclick();
  panel.querySelector('[data-in="1"]').onclick();
  assert.equal(m.players[3].name,replacement.name);
  assert.match(panel.innerHTML,/1 \/ 6 substitutions used/);
  $('#dismiss').onclick();
  $('#resume').onclick();
  key('KeyL','keydown');
  frame(100);
  assert.equal($('#charge').hidden,false);
  window.dispatchEvent(new Event('blur'));
  key('KeyL','keyup');
  assert.equal(frames.size,0);
  $('#resume').onclick();
  frame();
  assert.equal($('#charge').hidden,true);
  assert.equal(m.phase,'restart');
  key('KeyL');
  frame();
  assert.equal(m.phase,'play');
  finishSequence();
  const p=m.players[m.selected];
  Object.assign(p,{stamina:.194,sprintEnergy:.08,exhausted:true});
  $('#camera').onclick();
  assert.deepEqual(vitals.map(row=>row.querySelector('output').textContent),['19%','8%']);
  assert.ok($('#footballer').classList.has('low') && $('#footballer').classList.has('spent'));
  assert.match($('#hint').textContent,/Sprint recovering/);
  key('KeyN');
  assert.equal($('#sound')['aria-label'],'Mute audio');
  $('#pause').onclick();
  $('#exit').onclick();
  assert.equal($('#hud').hidden,true);
  assert.equal($('#setup').hidden,false);
  assert.equal(frames.size,0);
});

test('goal celebration, half-time, full-time and rematch each hand over to one clock',()=>{
  const {$,panel,start,frame,key,frames,log,finishSequence}=session();
  const m=start();
  key('KeyL');
  frame();
  assert.ok(log.match.delivery);
  finishSequence();
  Object.assign(m.ball,{x:52.55,z:0,y:.75,vx:22,vy:0,vz:0});
  frame();
  assert.equal(m.phase,'goal');
  assert.equal($('#goals').textContent,'1 – 0');
  const clock=m.clock;
  assert.equal(log.match.scene.kind,'goal');
  frame(100);
  assert.ok(log.match.ball.x>m.ball.x+.8);
  frame(100);
  assert.ok(log.match.net);
  assert.ok(!panel.open);
  $('#pause').onclick();
  assert.match(panel.innerHTML,/Match paused/);
  $('#resume').onclick();
  assert.equal(log.match.scene.kind,'goal');
  finishSequence();
  assert.equal(m.clock,clock);
  assert.deepEqual(m.score,[1,0]);
  assert.match(panel.innerHTML,/Goal!/);
  assert.equal(frames.size,0);
  $('#resume').onclick();
  assert.equal(m.restart.team,1);
  m.clock=2700;
  frame();
  assert.equal(log.match.scene.kind,'halftime');
  finishSequence();
  assert.match(panel.innerHTML,/Half-time/);
  $('#resume').onclick();
  assert.equal(m.half,2);
  m.clock=5400;
  frame();
  assert.equal(log.match.scene.kind,'fulltime');
  finishSequence();
  assert.match(panel.innerHTML,/Full-time · Victory/);
  assert.doesNotMatch(panel.innerHTML,/id="subs"/);
  $('#resume').onclick();
  assert.notEqual(log.match,m);
  assert.deepEqual(log.match.score,[0,0]);
  assert.equal($('#clock').textContent,'00:00');
  assert.equal(frames.size,1);
});

test('set-piece camera follows a cross until the next touch then restores the preferred view',()=>{
  const {$,start,frame,key,log,finishSequence}=session();
  const m=start();
  key('KeyU');
  assert.equal($('#camera span').textContent,'Wide');
  key('KeyL');
  frame();
  finishSequence();
  // A deflection from the opposition crosses their own goal line.
  Object.assign(m.ball,{last:14,x:52.55,z:12,y:.75,vx:22,vy:0,vz:0});
  frame();
  assert.equal(log.match.scene.kind,'corner');
  assert.equal(log.view.camera,'wide');
  assert.equal($('#restart').hidden,true);
  finishSequence();
  assert.equal($('#camera span').textContent,'Close');
  assert.match($('#restart span').textContent,/Height 42%/);
  key('KeyK');
  frame();
  assert.ok(log.match.delivery);
  finishSequence();
  assert.equal(log.view.strike.kind,'corner');
  assert.equal(log.view.camera,'close');
  m.control(m.players[13]);
  frame();
  assert.equal(log.view.strike,null);
  assert.equal(log.view.camera,'wide');
});

test('losing the graphics context pauses until the restored field can resume',()=>{
  const {$,start,panel,frames,frame}=session();
  const m=start();
  const lost=new Event('webglcontextlost',{cancelable:true});
  $('#field').dispatchEvent(lost);
  assert.ok(lost.defaultPrevented && panel.open);
  $('#field').dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(frames.size,0);
  $('#resume').onclick();
  frame();
  assert.equal(m.time,1/60);
});

test('touch sticks ignore a second pointer and lost capture cancels a pass',()=>{
  const {$,start,button,frame,finishSequence}=session({touch:true});
  const m=start();
  assert.equal($('#restart span').textContent,'Tap Pass to start');
  const stick=$('#stick'),thumb=$('#stick i');
  stick.onpointerdown({pointerId:1,clientX:100,clientY:50});
  const held=thumb.style.transform;
  assert.match(held,/32px/);
  stick.onpointermove({pointerId:2,clientX:0,clientY:50});
  assert.equal(thumb.style.transform,held);
  stick.onlostpointercapture({pointerId:1});
  assert.equal(thumb.style.transform,'');
  const pass=button('short');
  pass.onpointerdown({pointerId:3});
  frame();
  pass.onlostpointercapture({pointerId:3});
  frame();
  assert.equal(m.phase,'restart');
  pass.onpointerdown({pointerId:4});
  pass.onpointerup({pointerId:4});
  pass.onlostpointercapture({pointerId:4});
  frame();
  assert.equal(m.phase,'play');
  finishSequence();
  assert.equal(button('l2').textContent,'Shield');
  m.control(m.players[14]);
  frame();
  assert.equal(button('l2').textContent,'Jostle');
  const sprint=button('sprint');
  sprint.onpointerdown({pointerId:5});
  assert.ok(sprint.classList.has('active'));
  $('#pause').onclick();
  assert.ok(!sprint.classList.has('active'));
});

test('graphics startup failure shows the cause, returns to setup and allows retry',()=>{
  const {$,api,panel,start,frames}=session();
  const renderer=api.Renderer;
  api.Renderer=class {constructor(){throw new Error('WebGL 2 is unavailable');}};
  start();
  assert.equal(frames.size,0);
  assert.equal($('#setup').hidden,false);
  assert.equal($('#problem').textContent,'WebGL 2 is unavailable');
  assert.match(panel.innerHTML,/Unable to start/);
  $('#dismiss').onclick();
  api.Renderer=renderer;
  assert.equal(start().phase,'restart');
  assert.equal(frames.size,1);
});

test('hiding the page freezes the clock and returning from controls keeps the match paused',()=>{
  const {$,panel,start,frames,document}=session();
  const m=start();
  Object.assign(m.stats[0],{possession:1,yellow:2});
  Object.assign(m.stats[1],{possession:2,red:1});
  document.hidden=true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.match(panel.innerHTML,/33%<\/b>Possession<b>67%/);
  assert.match(panel.innerHTML,/2 \/ 0<\/b>Yellow \/ red cards<b>0 \/ 1/);
  $('#commands').onclick();
  panel.oncancel(new Event('cancel',{cancelable:true}));
  assert.match(panel.innerHTML,/Match paused/);
  assert.equal(frames.size,0);
});

test('restart hints use the chosen controls and distinguish the team taking the kick',()=>{
  const {$,api,start}=session();
  const m=start(),controls=new api.Controls();
  controls.map.select('arrows','alternate');
  const renderer={screen:()=>null};
  for(const [kind,team,tip] of [
    ['penalty',0,/A Shoot/],['penalty',1,/J \/ L Dive/],
    ['free',0,/S Pass +A Shoot/],['indirect',1,/Opponent to restart/],
    ['goalKick',0,/D Long pass/],['throw',0,/S Throw/],['drop',1,/contact with the ground/]
  ]){
    m.rules.restart(kind,team,22,10);
    controls.prepare(m);
    api.hud.draw(m,renderer,'close',controls);
    assert.match($('#restart span').textContent,tip);
    assert.equal($('#hint').hidden,true);
  }
});

test('HUD hints prioritize keeper duties, duels and player lock over a general pass prompt',()=>{
  const {$,api,start}=session();
  const m=start(),controls=new api.Controls();
  m.step({action:'short'});
  const p=m.players[m.selected];
  function hint(pattern){
    api.hud.draw(m,{screen:()=>null},'close',controls);
    assert.match($('#hint').textContent,pattern);
  }
  m.ball.owner=13;
  hint(/Tackle.*Slide/);
  p.duelPose='jostle';
  hint(/Keep jostling/);
  p.duelPose='stumble';
  hint(/Off balance/);
  m.ball.owner=p.id;
  p.duelPose='brace';
  hint(/Shield.*Pass/);
  p.duelPose=null;
  m.playerLock=true;
  m.ball.owner=1;
  hint(/Call for ball/);
  m.playerLock=false;
  m.keeper.update({keeperRush:true});
  hint(/Keeper rushing/);
  m.keeper.update({keeperMove:true});
  hint(/Manual keeper/);
  m.keeper.update({keeperToggle:true});
  hint(/Dive.*Exit GK/);
  m.ball.owner=m.keeper.player.id;
  m.keeper.player.held=true;
  hint(/Throw.*Punt.*Drop/);
});

test('the same kick-off reaches the same 60 Hz tick across display refresh rates',()=>{
  let reference;
  for(const hz of [30,60,120,144]){
    const {start,key,frame}=session();
    const m=start();
    key('KeyL');
    for(let i=0;i<hz;i++) frame(1000/hz);
    // Sample just past the tick boundary to avoid floating-point rounding at 1 s.
    frame(1);
    // The first 14 display ticks belong to the taker's approach.
    assert.ok(Math.abs(m.time-46/60)<1e-9);
    assert.equal(m.clock,23);
    assert.equal(m.ball.owner,m.selected);
    const state={ball:m.ball,players:m.players.map(p=>[p.x,p.z,p.stamina])};
    if(reference) assert.deepEqual(state,reference);
    reference=state;
  }
});

test('a penalty preserves the challenge through the whistle and accepts a dive during the run-up',()=>{
  for(const touch of [false,true]) {
    const {$,start,key,frame,finishSequence,log}=session({touch});
    const m=start();
    key('KeyL');
    frame();
    finishSequence();
    const attacker=m.players[20], offender=m.players[3];
    Object.assign(attacker,{x:-40,z:4,vx:0,angle:Math.PI});
    Object.assign(offender,{x:-38,z:4,cooldown:0});
    m.rules.clear();
    m.control(attacker);
    m.carry(attacker);
    m.selected=offender.id;
    m.manualUntil=m.time+1;
    m.rng=()=>.1;
    key('KeyK');
    frame();
    const v=log.match;
    assert.equal(v.scene.kind,'penalty');
    assert.equal(v.scene.offender,offender.id);
    assert.equal(v.scene.victim,attacker.id);
    assert.equal(v.players[offender.id].action,'slide');
    assert.equal(m.restart.elapsed,0);
    assert.equal($('#decision').hidden,false);
    assert.equal($('#decision').dataset.card,'yellow');
    assert.equal($('#restart').hidden,true);
    assert.equal($('#camera').disabled,true);
    const clock=m.clock;
    frame(120);
    frame(120);
    assert.equal(m.clock,clock);
    assert.equal(m.restart.elapsed,0);
    finishSequence();
    assert.equal($('#restart').hidden,false);
    assert.equal($('#camera').disabled,false);
    for(let i=0;i<75 && !log.match.delivery;i++) frame();
    assert.equal(log.match.delivery,true);
    assert.ok($('#hud').classList.has('saving'));
    assert.equal(m.penalty.saveSide,0);
    if(touch) $('#stick').onpointerdown({pointerId:1,clientX:96,clientY:50});
    else key('ArrowRight');
    frame();
    assert.equal(m.penalty.saveSide,-1);
    finishSequence();
    frame();
    const g=m.keeper.player;
    assert.equal(g.action,'dive');
    assert.ok(g.z<0);
  }
});
