'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const file of ['teams','rules','ai','match']) require('../play/'+file+'.js');

function fixture({buildUp='balanced',half=1,seed=32,carrier=6}={}) {
  const [home,away]=FL.teams;
  const m=new FL.Match({home,away,styles:{buildUp},seed});
  m.phase='play';
  m.restart=null;
  m.rules.clear();
  m.half=half;
  m.resetFormation();
  const owner=m.players[carrier], d=m.dir(0);
  Object.assign(owner,{x:0,z:0,vx:d*5});
  for(const p of m.players.slice(12)) p.x=40*d;
  m.control(owner);
  return m;
}

// Freeze the opponents so that a change of lane can be attributed to the
// support player. The players use their real speed, turning and sprint costs.
function advance(m,ticks,carry=false) {
  for(let tick=0;tick<ticks;tick++) {
    m.time+=1/60;
    m.ai.update();
    for(const p of m.players.slice(1,11)) {
      if(p.id!==m.ball.owner) m.move(p,m.ai.input(p));
      else if(carry) {
        m.move(p,{x:m.dir(0)});
        m.carry(p);
      }
    }
    m.separate();
  }
}

test('a striker moves to the open shoulder of a screen, with more separation at higher skill',()=>{
  for(const half of [1,2]) for(const side of [-1,1]) {
    function separation(value) {
      const m=fixture({half}), p=m.players[9], d=m.dir(0);
      m.players[6].vx=0;
      Object.assign(p,{x:12*d,z:0});
      Object.assign(p.attributes,{positioning:value,vision:value});
      Object.assign(m.players[14],{x:9*d,z:0});
      Object.assign(m.players[13],{x:13*d,z:3*side*d});
      advance(m,75);
      assert.ok(p.x*d>12 && p.x*d<m.rules.line(0)*d);
      return -side*d*p.z;
    }
    const low=separation(20), high=separation(95);
    assert.ok(low>1 && high>low+1);
  }
});

test('a run can vary between matches but replays and rotated halves agree',()=>{
  function run(seed,half=1) {
    const m=fixture({seed,half}), p=m.players[9], d=m.dir(0);
    Object.assign(p,{x:12*d,z:0});
    Object.assign(m.players[14],{x:9*d,z:0});
    advance(m,45);
    assert.equal(m.seed,seed,'planning support must not consume pass or tackle rolls');
    return [p.x*d,p.z*d];
  }
  const sides=new Set();
  for(const seed of [1,2,3,4,5,6]) {
    const first=run(seed);
    assert.deepEqual(run(seed),first);
    assert.deepEqual(run(seed,2),first);
    sides.add(Math.sign(first[1]));
  }
  assert.deepEqual(sides,new Set([-1,1]));
});

test('short passing creates different angles on both sides of an advancing carrier',()=>{
  for(const half of [1,2]) {
    const m=fixture({buildUp:'short',half}), d=m.dir(0);
    for(const id of [5,7]) m.players[id].x=-3*d;
    const carrier=m.players[6];
    advance(m,135,true);
    assert.ok(carrier.x*d>10);
    const options=[m.players[5],m.players[7]];
    assert.ok(options[0].z*d< -3 && options[1].z*d>3);
    for(const p of options) {
      const x=p.x-carrier.x, z=p.z-carrier.z, range=Math.hypot(x,z);
      assert.ok(range>4 && range<15);
      assert.equal(m.receiver(carrier,{x,z,power:(range-5)/14},'short'),p);
    }
  }
});

test('a midfielder holds open space as the carrier advances, then moves away from a marker',()=>{
  for(const half of [1,2]) {
    const m=fixture({half}), d=m.dir(0);
    for(const id of [5,7]) m.players[id].x=3*d;
    m.ai.update();
    const {x,z}=m.ai.attack.targets.get(7);
    m.players[6].x=m.ball.x=d;
    decide(m,.21);
    const held=m.ai.attack.targets.get(7);
    assert.ok(Math.hypot(held.x-x,held.z-z)<.1);
    Object.assign(m.players[15],{x,z});
    decide(m,.42);
    const next=m.ai.attack.targets.get(7);
    assert.ok(Math.hypot(next.x-x,next.z-z)>4);
  }
});

test('pressure after a regain makes midfielders check back on both sides of a fast attack',()=>{
  for(const half of [1,2]) for(const buildUp of ['fast','counter']) {
    const m=fixture({buildUp,half}), d=m.dir(0);
    m.ball.owner=15;
    m.ai.update();
    m.ball.owner=6;
    for(const id of [5,7]) m.players[id].x=3*d;
    m.ai.update();
    assert.ok(m.ai.input(m.players[5]).x*d>0);
    Object.assign(m.players[14],{x:2*d,z:.5*d});
    decide(m,.25);
    const left=m.ai.input(m.players[5]), right=m.ai.input(m.players[7]);
    assert.ok(left.x*d<0 && left.z*d>0);
    assert.ok(right.x*d<0 && right.z*d<0);
  }
});

test('an unmarked fullback overlaps a winger cutting in, with cover and energy to spare',()=>{
  function run(buildUp,half,stamina=1) {
    const m=fixture({buildUp,half,carrier:10}), d=m.dir(0);
    if(buildUp==='counter') {
      m.ball.owner=15;
      m.ai.update();
      m.ball.owner=10;
    }
    Object.assign(m.players[10],{x:10*d,z:17*d});
    Object.assign(m.ball,{x:10*d,z:17*d});
    const p=m.players[4];
    Object.assign(p,{x:3*d,z:24*d,stamina});
    m.ai.update();
    const command=m.ai.input(p);
    assert.ok(m.ai.attack.targets.get(2).x*d<0 && m.ai.attack.targets.get(3).x*d<0);
    return command.sprint && command.x*d>0 && command.z*d>0;
  }
  for(const half of [1,2]) {
    assert.ok(run('balanced',half) && run('fast',half));
    assert.ok(!run('slow',half) && !run('counter',half));
    assert.ok(!run('balanced',half,.25));
  }
});

// Keep just one teammate within calling distance, without forcing a pass.
function outlet() {
  const m=fixture(), p=m.players[7];
  for(const q of m.players.slice(0,11)) if(q.id!==6 && q!==p) q.x=-32;
  Object.assign(p,{x:7,z:6});
  m.ai.update();
  return {m,p};
}
function decide(m,time,input) {
  m.time=time;
  m.ai.update(input);
}

test('an open player signals, receives a directional pass and gives control to the user',()=>{
  const {m,p}=outlet();
  decide(m,.4);
  decide(m,.48);
  assert.ok(p.callForPass>0 && p.callForPass<1);
  decide(m,.6);
  assert.equal(p.callForPass,1);
  assert.equal(m.caller,null);
  assert.equal(m.runner,null);
  assert.equal(m.selected,6);
  assert.equal(m.ball.owner,6);
  m.step({action:'short',x:7,z:6,power:.36});
  assert.equal(m.ball.target,p.id);
  assert.equal(p.callForPass,0);
  for(let i=0;i<100 && m.ball.owner===null;i++) m.step();
  assert.equal(m.ball.owner,p.id);
  assert.equal(m.selected,p.id);
  assert.equal(p.callForPass,0);
});

test('signals are brief and faster reactions help a teammate spot the opening sooner',()=>{
  const quick=outlet(),slow=outlet();
  quick.p.attributes.reactions=100;
  slow.p.attributes.reactions=0;
  for(const {m} of [quick,slow]) {
    decide(m,.3);
    decide(m,.5);
  }
  assert.equal(quick.p.callForPass,1);
  assert.equal(slow.p.callForPass,0);
  decide(quick.m,1.1);
  assert.ok(quick.p.callForPass>0 && quick.p.callForPass<1);
  decide(quick.m,1.3);
  assert.equal(quick.p.callForPass,0);
});

test('no invitation through a defender, and a closing lane or loss of possession ends it',()=>{
  const blocked=outlet();
  Object.assign(blocked.m.players[15],{x:3.5,z:3});
  for(const t of [.4,.6,.8]) decide(blocked.m,t);
  assert.equal(blocked.p.callForPass,0);
  for(const close of [
    m=>Object.assign(m.players[15],{x:3.5,z:3}),
    (m,p)=>{p.x=43;},
    (m,p)=>{p.red=true;},
    m=>{m.ball.owner=15;},
    m=>m.rules.restart('throw',0),
    (m,p)=>{m.runner=p.id; m.runUntil=3;},
    (m,p)=>{m.selected=p.id; m.manualUntil=3;},
    (m,p)=>{m.selected=p.id; m.playerLock=true;}
  ]) {
    const {m,p}=outlet();
    decide(m,.4);
    decide(m,.6);
    assert.equal(p.callForPass,1);
    close(m,p);
    decide(m,.8);
    assert.equal(p.callForPass,0);
  }
});

test('manually requested support takes priority and a change of style replans the other runs',()=>{
  const {m,p}=outlet();
  decide(m,.4);
  decide(m,.6);
  decide(m,.8,{support:true,x:7,z:6});
  assert.equal(m.ai.shortOption,p.id);
  assert.equal(p.callForPass,0);
  const short=m.ai.input(p);
  assert.ok(short.x<0 && short.z<0 && short.sprint);
  m.setStyles({buildUp:'fast'});
  m.ai.update();
  assert.equal(m.ai.shortOption,p.id);
  assert.equal(m.ai.attack.build,'fast');
});
