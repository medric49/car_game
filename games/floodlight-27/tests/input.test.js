'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/input.js');
const {Controls} = globalThis.FL;
const pitch = {restart:null,dir:team=>team===0?1:-1};

test('short, high, through, lofted through, shots and chips charge then fire exactly once',()=>{
  for (const [key,action] of [['KeyL','short'],['KeyK','long'],['KeyO','through'],['KeyO','lob'],['Semicolon','shoot'],['Semicolon','chip']]) {
    const input = new Controls();
    if (action==='lob' || action==='chip') input.press('KeyI',pitch);
    input.press(key,pitch);
    for(let i=0;i<40;i++) assert.equal(input.sample(pitch).action,null);
    input.release(key,pitch);
    const result = input.sample(pitch);
    assert.equal(result.action,action);
    assert.equal(result.power,1);
    assert.equal(input.sample(pitch).action,null);
    input.down(1,action);
    input.up(1,true);
    assert.equal(input.sample(pitch).action,null);
  }
});
test('movement follows the active camera, with stick and keyboard sharing the same speed limit',()=>{
  const input=new Controls();
  input.down('w','up');
  assert.equal(input.sample(pitch,{x:1,z:0}).x,1);
  input.stick=[1,0];
  const {x,z}=input.sample(pitch,{x:1,z:0});
  assert.ok(x>0 && z>0 && Math.hypot(x,z)<=1);
  input.reset();
  assert.equal(input.sample(pitch).x,0);
});
test('a new set piece cancels a queued kick and preserves aim across camera changes',()=>{
  for (const kind of ['corner','penalty','free','indirect']) {
    const input=new Controls();
    const m={...pitch,restart:{kind,x:kind==='corner'?52.5:32,z:kind==='corner'?34:0,team:0}};
    input.down('K','shoot');
    input.up('K');
    const start=input.sample(m);
    assert.equal(start.action,null);
    input.down('a','left');input.down('w','up');
    for(let i=0;i<12;i++)input.sample(m);
    input.up('a'); input.up('w');
    const {aimX,aimZ,lift}=input.aim();
    assert.notEqual(aimZ,start.aimZ);
    assert.ok(lift>start.lift);
    const changed=input.sample(m,{x:-1,z:0});
    assert.equal(changed.aimX,aimX);
    assert.equal(changed.aimZ,aimZ);
    assert.equal(changed.lift,lift);
    assert.equal(input.sample(pitch).aimZ,0);
  }
});
test('defending a penalty respects which goal is in use',()=>{
  for (const dir of [-1,1]) {
    const m={dir:()=>dir,restart:{kind:'penalty',x:41.5*dir,z:0,team:1}};
    const input=new Controls();
    input.prepare(m);
    input.down('d','right');
    assert.equal(input.sample(m).z,dir);
  }
});

test('cancelling a held or just-released kick discards it before the next tick',()=>{
  for(const released of [false,true]){
    const input=new Controls();
    input.press('Semicolon',pitch);
    if(released) input.release('Semicolon',pitch);
    input.press('Period',pitch);
    const command=input.sample(pitch);
    assert.ok(command.cancel && !command.charging);
    assert.equal(command.action,null);
    input.release('Period',pitch);
    input.release('Semicolon',pitch);
    assert.equal(input.sample(pitch).action,null);
  }
});

test('the defender switch fires once and a simultaneous cancel takes priority',()=>{
  const defending={...pitch,time:1,players:[{team:1}],ball:{owner:0}};
  const input=new Controls();
  input.press('KeyI',defending);
  assert.equal(input.sample(defending).action,'switch');
  input.release('KeyI',defending);
  assert.equal(input.sample(defending).action,null);
  for(const key of ['KeyI','Comma','Slash','KeyP']) input.press(key,defending);
  const cancelled=input.sample(defending);
  assert.equal(cancelled.cancel,true);
  assert.equal(cancelled.action,null);
});
