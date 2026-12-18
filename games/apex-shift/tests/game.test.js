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

function session(){
  const nodes=new Map(), hooks={}, storage=new Map(), frames=[];
  let time=0;
  class Element {
    constructor(){this.dataset={};this.style={};this.hidden=false;this.open=false}
    setAttribute(k,v){this[k]=v}
    removeAttribute(k){delete this[k]}
    set innerHTML(s){this.markup=s;index(s)}
    get innerHTML(){return this.markup}
    showModal(){this.open=true}
    close(){this.open=false}
    addEventListener(){}
    blur(){}
    closest(){return null}
  }
  function index(s){
    for(const [,id] of s.matchAll(/\bid="([\w-]+)"/g))nodes.set(id,new Element());
  }
  index(html);
  const el=id=>nodes.get(id);
  const document={
    getElementById:el,
    activeElement:new Element(),
    addEventListener(){},
    querySelectorAll(selector){
      if(selector==='[data-step]')return [new Element(),new Element(),new Element()];
      return [];
    }
  };
  const window={addEventListener(k,fn){hooks[k]=fn}};
  const env=vm.createContext({
    console, document, window, performance:{now:()=>time},navigator:{},
    requestAnimationFrame:f=>frames.push(f),matchMedia:()=>({matches:false}),
    localStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)}
  });
  const log={cues:[]};
  class Renderer {
    thumbnail(car){return 'car-'+car.id}
    garage(car){log.car=car}
    preview(track){log.track=track}
    race(race,view){log.race=race;log.view=view}
  }
  for(const [,src] of html.matchAll(/<script src="([^"]+)"/g)){
    if(src==='src/game.js'){
      env.Racer.Renderer=Renderer;
      env.Racer.Sound.prototype.cue=name=>log.cues.push(name);
    }
    vm.runInContext(fs.readFileSync(path.join(root,src),'utf8'),env,{filename:src});
  }
  assert.ok(!el('error').textContent);
  function key(k,code=k){
    hooks.keydown({key:k,code,preventDefault(){},target:document.activeElement});
  }
  function step(count=1,frameMs=100){
    while(count--){
      time+=frameMs;
      assert.equal(frames.length,1);
      frames.shift()(time);
    }
  }
  return {el,key,step,log,storage,hooks,api:env.Racer};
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
