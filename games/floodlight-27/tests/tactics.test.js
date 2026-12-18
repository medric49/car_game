'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for(const file of ['teams','rules','ai','match','input']) require('../play/'+file+'.js');

function fixture(half=1,owner=9) {
  const m=new FL.Match({home:FL.teams[0],away:FL.teams[1]});
  m.phase='play';
  m.restart=null;
  m.half=half;
  m.resetFormation();
  for(const p of m.players.slice(12)) p.x=30*m.dir(0);
  Object.assign(m.players[owner],{x:0,z:0});
  Object.assign(m.ball,{owner,last:owner,x:0,z:0});
  return m;
}

test('D-pad and numbered tactics move the home line in both halves, without changing the rival plan',()=>{
  for(const half of [1,2]) {
    const m=fixture(half), ai=m.ai, d=m.dir(0), midfielder=m.players[6];
    midfielder.x=-9*d;
    ai.update();
    assert.equal(ai.mentality,3);
    const awayPlan=ai.input(m.players[16]);
    ai.update({tactic:'up'});
    assert.ok(ai.input(midfielder).x*d>0);
    assert.equal(ai.mentality,4);
    ai.update({mentality:1});
    ai.update({tactic:'down'});
    assert.equal(ai.mentality,1);
    assert.ok(ai.input(midfielder).x*d<0);
    ai.update({mentality:5});
    ai.update({tactic:'up'});
    assert.equal(ai.mentality,5);
    assert.equal(ai.input(m.players[16]),awayPlan);
    assert.equal(ai.skills[0].press,3);
  }
});

test('an attacking wide shape pushes the wingers toward the touchlines and can be reset',()=>{
  const m=fixture(), ai=m.ai;
  for(const id of [8,10]) m.players[id].z=26*Math.sign(m.players[id].baseZ);
  for(const wide of [true,false]) {
    ai.update({tactic:'left'});
    assert.equal(ai.wide,wide);
    for(const id of [8,10]) {
      const winger=m.players[id];
      assert.equal(ai.input(winger).z*winger.z>0,wide);
    }
  }
});

test('teammate contain releases immediately, while toggled team pressure persists until cancelled',()=>{
  const m=fixture(1,20), ai=m.ai;
  const first=m.players[8], second=m.players[10];
  Object.assign(m.players[m.selected],{x:0,z:1});
  Object.assign(first,{x:-2,z:6});
  Object.assign(second,{x:-7,z:-5});
  ai.update({press:true});
  assert.equal(ai.helper,first.id);
  assert.ok(ai.input(first).sprint);
  assert.equal(ai.press,false);
  m.selected=first.id;
  ai.update({press:true});
  assert.notEqual(ai.helper,m.selected);
  assert.ok(ai.input(m.players[ai.helper]).jockey);
  m.selected=9;
  ai.update();
  assert.equal(ai.helper,null);
  assert.equal(ai.input(second).sprint,false);
  ai.update({tactic:'right'});
  assert.ok(ai.press && ai.input(second).sprint);
  m.rules.restart('throw',1,0,34);
  ai.update();
  assert.ok(ai.press);
  assert.equal(ai.helper,null);
  ai.update({tactic:'right'});
  assert.equal(ai.press,false);
});

test('a short option follows the requested direction, checks back and stops on turnover',()=>{
  const m=fixture(), ai=m.ai, option=m.players[5];
  Object.assign(option,{x:15,z:0});
  Object.assign(m.players[6],{x:-6,z:0});
  Object.assign(m.players[8],{x:8,z:0,red:true});
  m.step({support:true,x:1});
  assert.equal(ai.shortOption,option.id);
  assert.ok(ai.input(option).x<0 && ai.input(option).sprint);
  for(let i=0;i<40;i++) m.step();
  assert.ok(option.x<12 && option.x>4);
  m.ball.owner=20;
  ai.update();
  assert.equal(ai.shortOption,null);
});

test('give-and-go sends the passer forward before the ball reaches its receiver',()=>{
  for(const half of [1,2]) {
    const m=fixture(half), d=m.dir(0), passer=m.players[9], receiver=m.players[5];
    Object.assign(receiver,{x:11*d,z:3});
    m.step({action:'short',oneTwo:true,target:receiver.id});
    m.step();
    assert.equal(m.runner,passer.id);
    assert.ok(m.ai.input(passer).sprint && passer.vx*d>0);
    for(let i=0;i<90 && m.ball.owner===null;i++) m.step();
    assert.equal(m.ball.owner,receiver.id);
    assert.ok(passer.x*d>2);
  }
});

test('remapped D-pad, short support and one-two reach the pitch on both layouts and schemes',()=>{
  for(const layout of ['wasd','arrows']) for(const scheme of ['classic','alternate']) {
    const m=fixture(), keys=new FL.Keymap(null);
    keys.select(layout,scheme);
    keys.assign('dUp','Digit8');
    const pad=new FL.Controls(keys);
    const tap=code=>{pad.press(code,m);pad.release(code,m);};
    tap('Digit8');
    m.step(pad.sample(m));
    assert.equal(m.ai.mentality,4);
    tap(keys.keys.r1);
    m.step(pad.sample(m));
    assert.notEqual(m.ai.shortOption,null);
    pad.press(keys.keys.l1,m);
    tap(keys.keys.cross);
    pad.release(keys.keys.l1,m);
    m.step(pad.sample(m));
    assert.equal(m.runner,9);
    assert.equal(m.ai.shortOption,null);
  }
});
