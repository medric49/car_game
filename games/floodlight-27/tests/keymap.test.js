'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
for(const file of ['teams','rules','ai','match','input']) require('../play/'+file+'.js');
const {Keymap,Controls}=FL;

function storage(initial=null) {
  const state=new Map([['floodlight.controls.v1',initial]]);
  return {getItem:key=>state.get(key),setItem:(key,value)=>state.set(key,value)};
}
function setup() {
  const m=new FL.Match({home:FL.teams[0],away:FL.teams[1],seed:42});
  const input=new Controls(new Keymap(null));
  const tap=code=>{input.press(code,m);input.release(code,m);m.step(input.sample(m));};
  tap('KeyL');
  for(let i=0;i<100 && m.ball.owner===null;i++) m.step(input.sample(m));
  assert.equal(m.ball.owner,m.selected);
  return {m,input,tap};
}

test('both layouts expose distinct face buttons, shoulders, stick axes, clicks and D-pad',()=>{
  const map=new Keymap(null);
  assert.equal(map.layout,'wasd');
  assert.equal(map.scheme,'classic');
  for(const [layout,movement,skills,face,shoulder] of [
    ['wasd','W A S D','↑ ← ↓ →','L ; K O','I / , P'],
    ['arrows','↑ ← ↓ →','I J K L','S D A W','Q C Z E']
  ]) {
    map.select(layout);
    const names=ids=>ids.split(' ').map(id=>map.key(id)).join(' ');
    assert.equal(map.move,movement);
    assert.equal(map.stick,skills);
    assert.equal(names('cross circle square triangle'),face);
    assert.equal(names('l1 l2 r1 r2'),shoulder);
    assert.equal(names('l3 r3 dUp dLeft dRight dDown'),'G Space F1 F2 F3 F4');
    for(const [id,code] of Object.entries(map.keys)) assert.equal(map.button(code),id);
  }
});
test('a swap survives reload, stays local to one layout and survives scheme changes',()=>{
  const store=storage(), first=new Keymap(store);
  first.assign('cross','KeyP');
  first.select('arrows','alternate');
  first.assign('r2','KeyB');
  const map=new Keymap(store);
  assert.equal(map.layout,'arrows');
  assert.equal(map.key('r2'),'B');
  assert.equal(map.key(map.shoot),'A');
  map.select('wasd');
  assert.equal(map.key('r2'),'L');
  assert.equal(map.key('cross'),'P');
  assert.equal(map.key(map.shoot),'K');
  map.reset();
  assert.equal(map.key('r2'),'P');
  map.select('arrows','classic');
  assert.equal(map.key('r2'),'B');
  assert.equal(map.key(map.shoot),'D');
});
test('malformed profiles and disabled storage cannot break controls or hide pause',()=>{
  const defaults=new Keymap(null).keys;
  for(const profile of [{}, {...defaults,up:'KeyD'}, {...defaults,pause:'KeyB'}, {...defaults,r2:'<img>'}]) {
    const map=new Keymap(storage(JSON.stringify({profiles:{wasd:profile}})));
    assert.deepEqual(map.keys,defaults);
    for(const code of ['Escape','Tab','MetaLeft',null,{}]) assert.equal(map.assign('up',code),false);
    assert.equal(map.assign('pause','KeyB'),false);
  }
  const fail=()=>{throw new Error('Disabled');};
  for(const store of [storage('{'),{getItem:fail,setItem:fail}]){
    const map=new Keymap(store);
    assert.ok(!map.saved);
    assert.ok(map.assign('up','Numpad8'));
    assert.equal(map.key('up'),'Num 8');
  }
});
test('a moving R3 tap flicks once and never cuts to a remote goalkeeper',()=>{
  const {m,input}=setup();
  input.press('KeyD',m);
  input.press('Space',m);
  for(let t=0;t<7;t++){
    const cmd=input.sample(m);
    assert.ok(!cmd.keeperMove && !cmd.keeperCover);
    assert.equal(cmd.x,1);
    m.step(cmd);
  }
  input.release('Space',m);
  assert.equal(input.sample(m).action,'flick');
  assert.equal(input.sample(m).action,null);
});
test('either stick-click order locks a player without flicking or taking over the keeper',()=>{
  for (const keys of [['Space','KeyG'],['KeyG','Space'],['KeyM']]) {
    const {m,input,tap}=setup();
    for(const code of keys) input.press(code,m);
    m.step(input.sample(m));
    for(const code of keys.reverse()) input.release(code,m);
    m.step(input.sample(m));
    assert.ok(m.playerLock && !m.keeper.locked);
    assert.notEqual(m.players[m.selected].action,'flick');
    const owner=m.ball.owner;
    tap('ArrowUp');
    assert.notEqual(m.selected,owner);
    const next=m.selected;
    m.manualUntil=0;
    m.autoSelect();
    assert.equal(m.selected,next);
    tap('KeyL');
    assert.ok(m.caller===next || m.ball.target===next);
    tap('KeyM');
    assert.ok(!m.playerLock);
  }
});
test('a new possession or a set piece clears manual outfield lock',()=>{
  const {m,tap}=setup();
  tap('KeyM');
  m.control(m.players[12]);
  assert.equal(m.playerLock,false);
  tap('KeyM');
  m.rules.restart('free',0,10,10);
  m.step();
  assert.equal(m.playerLock,false);
});
test('remapped modifiers turn the movement keys into skill directions on both profiles',()=>{
  for(const layout of ['wasd','arrows']){
    const {m,input}=setup(),map=input.map;
    map.select(layout);
    map.assign('knock','KeyB');
    input.press('KeyB',m);
    input.press(map.keys.right,m);
    const cmd=input.sample(m);
    assert.equal(cmd.action,'knock');
    assert.equal(cmd.skillX,1);
    assert.equal(cmd.x,0);
    input.reset();
    input.press(map.keys.skill,m);
    input.press(map.keys.left,m);
    input.press(map.keys.rUp,m);
    assert.equal(input.sample(m).x,-1);
  }
});
test('resetting input while editing a charged shot cannot release it after a remap',()=>{
  const {m,input}=setup();
  input.press('Semicolon',m);
  assert.equal(input.sample(m).charging,true);
  input.reset();
  input.map.assign('circle','KeyB');
  input.release('Semicolon',m);
  assert.equal(input.sample(m).action,null);
  input.press('KeyB',m);
  input.release('KeyB',m);
  assert.equal(input.sample(m).action,'shoot');
});
