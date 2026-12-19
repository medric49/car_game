'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/teams.js');
require('../play/rules.js');
require('../play/ai.js');
require('../play/match.js');

function fixture(level=3, kind='country') {
  const [home,away] = FL.teams.filter(t => t.kind === kind);
  return new FL.Match({home,away,minutes:3,level,seed:123});
}
function possession() {
  const m = fixture();
  m.step({action:'short',power:.35});
  const recipient = m.ball.target;
  assert.equal(m.selected,recipient);
  assert.ok(Math.hypot(m.players[recipient].x,m.players[recipient].z) < 6);
  for (let i=0;i<60 && m.ball.owner===null;i++) m.step({x:1,sprint:true});
  assert.equal(m.phase,'play');
  assert.equal(m.ball.owner,recipient);
  assert.equal(m.selected,recipient);
  return m;
}

test('ground, aerial and through passes differ in both trajectory and lead', () => {
  function pass(action) {
    const m = possession(), q = m.players[10];
    Object.assign(q,{x:13,z:15,vx:0,vz:0});
    m.step({action,power:.5,target:q.id});
    assert.equal(m.selected,q.id);
    assert.equal(m.ball.owner,null);
    assert.equal(m.ball.target,q.id);
    assert.equal(m.stats[0].passes,2);
    return m.ball;
  }
  const short = pass('short'), through = pass('through');
  const long = pass('long'), lob = pass('lob');
  assert.equal(short.vy,0);
  assert.equal(through.vy,0);
  assert.ok(long.vy>4 && lob.vy>long.vy);
  assert.ok(through.vx/through.vz > short.vx/short.vz);
  assert.ok(lob.vx/lob.vz > long.vx/long.vz);
});

test('call sends a runner on the ball and requests a pass off the ball', () => {
  const m = possession();
  m.step({action:'call',x:1});
  assert.equal(m.players[m.runner].team,0);
  assert.notEqual(m.runner,m.selected);
  assert.ok(m.runUntil>m.time);
  m.step({action:'switch'});
  const caller = m.selected;
  assert.notEqual(caller,m.ball.owner);
  m.step({action:'call'});
  assert.equal(m.caller,caller);
  for (let i=0;i<90 && m.ball.owner!==caller;i++) m.step();
  assert.equal(m.ball.owner,caller);
  assert.equal(m.selected,caller);
  assert.equal(m.caller,null);
});

test('stepover, roll and feint move the ball carrier through distinct paths', () => {
  function move(action) {
    const m = possession(), p = m.players[m.selected];
    const {x,z} = p;
    p.angle=0;
    m.step({action,z:1});
    for (let i=0;i<20;i++) m.step();
    assert.equal(p.action,action);
    assert.equal(m.ball.owner,p.id);
    assert.ok(p.stamina<1 && p.travel>0 && m.ball.travel>0);
    return {x:p.x-x,z:p.z-z};
  }
  const step = move('skill'), roll = move('roll'), feint = move('feint');
  assert.ok(roll.z>step.z && roll.z>feint.z);
  assert.ok(step.x>feint.x && feint.x>roll.x);
});

test('chips clear a keeper and descend below the bar, unlike driven shots', () => {
  function peakHeight(action) {
    const m = possession();
    Object.assign(m.ball,{x:35,z:0});
    m.kick(m.players[m.selected],{action,power:.5,lift:.45});
    let peak = 0;
    for (let i=0;i<200 && m.ball.x<52.61;i++) {
      Object.assign(m.prevBall,m.ball);
      m.freeBall();
      peak=Math.max(peak,m.ball.y);
    }
    assert.ok(m.ball.x>52.61 && m.ball.y<2.33 && m.ball.vy<0);
    assert.equal(m.stats[0].shots,1);
    return peak;
  }
  assert.ok(peakHeight('chip')>3);
  assert.ok(peakHeight('shoot')<2);
});

test('fast shots hit either upright or the crossbar without a phantom central post', () => {
  for (const [z,y,message] of [[3.72,1,'Off the post!'],[-3.72,1,'Off the post!'],[0,2.5,'Crossbar!'],[0,1,null]]) {
    const m = possession();
    Object.assign(m.ball,{owner:null,target:null,x:52.14,z,y,vx:33,vy:0,vz:0});
    m.step();
    if (message) {
      assert.equal(m.notice,message);
      assert.ok(m.ball.vx<0);
      assert.deepEqual(m.score,[0,0]);
    } else {
      assert.deepEqual(m.score,[1,0]);
      assert.equal(m.phase,'goal');
    }
  }
});

test('keeper catches and distributes without user input', () => {
  const m = possession();
  const keeper = m.players[0];
  Object.assign(m.ball,{owner:null,last:20,x:keeper.x+.3,z:keeper.z,y:.82,vx:-10,vy:0,vz:0});
  m.step();
  assert.equal(m.ball.owner,keeper.id);
  assert.ok(keeper.held);
  assert.notEqual(m.selected,keeper.id);
  for (let i=0;i<180 && m.ball.owner===keeper.id;i++) m.step();
  assert.equal(m.phase,'play');
  assert.equal(m.ball.owner,null);
  assert.equal(m.ball.last,keeper.id);
  assert.ok(!keeper.held);
});

test('a stretched save can deflect the ball beyond the upright for a corner', () => {
  const m = possession(), keeper = m.players[0];
  Object.assign(keeper,{x:-50,z:0});
  Object.assign(m.ball,{x:-49.83,y:1,z:1.54,vx:-28,vy:0,vz:0,last:20,target:null,owner:null});
  m.rng=()=>.1;
  m.step();
  assert.equal(keeper.action,'dive');
  assert.equal(m.ball.last,keeper.id);
  for (let i=0;i<90 && m.phase==='play';i++) m.step();
  assert.equal(m.restart?.kind,'corner');
  assert.equal(m.restart.team,1);
  assert.equal(m.stats[1].corners,1);
});

test('aerial duels give each player only one header during the striking animation', () => {
  const m = possession();
  Object.assign(m.players[1],{x:-17,z:7,vx:0,vz:0});
  Object.assign(m.players[12],{x:-16.15,z:7,vx:0,vz:0});
  Object.assign(m.ball,{x:-16.61,z:7,y:1.87,vx:0,vy:-1,vz:0,last:5,owner:null});
  m.step();
  assert.equal(m.players[1].action,'head');
  assert.equal(m.rules.backPass,null);
  for (let i=0;i<14;i++) m.step();
  assert.equal(m.stats[0].passes,2);
  assert.equal(m.stats[1].passes,1);
});

test('a pass released during a feint is buffered and played once', () => {
  const m = possession();
  m.step({action:'feint',z:1});
  m.step({action:'short',target:9});
  assert.equal(m.stats[0].passes,1);
  for (let i=0;i<18;i++) m.step();
  assert.equal(m.stats[0].passes,2);
  assert.equal(m.ball.target,9);
  assert.equal(m.queued,null);
});

test('a queued first-time shot fires on a short pass but expires before a long lob lands', () => {
  for (const action of ['short','lob']) {
    const m = fixture();
    m.step({action,power:.35});
    const receiver = m.ball.target;
    m.step({action:'shoot'});
    assert.equal(m.queued.id,receiver);
    assert.equal(m.stats[0].shots,0);
    // Test the receiver's first contact. A high lob can now be headed on
    // immediately, in which case waiting for possession skips the reception.
    for (let i=0;i<150 && m.ball.last!==receiver;i++) m.step();
    assert.equal(m.ball.last,receiver);
    assert.equal(m.queued,null);
    assert.equal(m.stats[0].shots,action==='short' ? 1 : 0);
    if (action==='lob' && m.players[receiver].action==='head') {
      assert.equal(m.stats[0].passes,2);
      assert.equal(m.ball.owner,null);
    } else assert.equal(m.ball.owner,action==='short' ? null : receiver);
  }
});

test('an unaimed corner finds a runner in the box from either flank after changing ends', () => {
  for (const half of [1,2]) for (const side of [-1,1]) {
    const m = fixture();
    m.half = half;
    const r = m.rules.restart('corner',0,0,side*34);
    const taker = m.players[r.taker];
    // A teammate beside the taker must not be selected as the long option.
    Object.assign(m.players[2],{x:taker.x,z:taker.z});
    m.step({action:'long'});
    const target = m.players[m.ball.target];
    assert.equal(target.team,0);
    assert.ok(target.x*m.dir(0)>36 && Math.abs(target.z)<10);
    assert.ok(m.ball.vy>0 && m.ball.vz*side<0);
  }
});

test('the penalty keeper commits to the user-selected side on release', () => {
  for (const z of [-1,0,1]) {
    const m = fixture();
    m.rules.restart('penalty',1);
    const p = m.players[m.selected];
    assert.equal(p.role,'GK');
    for (let i=0;i<150 && m.restart;i++) m.step({z});
    assert.equal(m.penalty.saveSide,z);
    for (let i=0;i<8;i++) m.step({z:-z});
    assert.equal(Math.sign(p.z),z);
  }
});

test('cluster substitutions within three stoppages, with free half-time changes and match limits', () => {
  for (const [kind,limit] of [['club',6],['country',8]]) {
    const m = fixture(3,kind);
    const replacement = m.bench[0][0];
    assert.equal(m.substitute(0,12,0),false);
    assert.equal(m.substitute(0,1,-1),false);
    assert.equal(m.substitute(0,1,0),true);
    assert.equal(m.players[1].name,replacement.name);
    assert.equal(m.players[1].role,'DF');
    assert.equal(m.players[1].stamina,1);
    assert.ok(!m.bench[0].includes(replacement));
    assert.ok(m.substitute(0,2,0));
    assert.equal(m.windows[0],1);
    m.step({action:'short'});
    assert.equal(m.substitute(0,3,0),false);
    for (const id of [3,4]) {
      m.rules.restart('throw',0,0,34);
      assert.equal(m.substitute(0,id,0),true);
    }
    m.rules.restart('corner',0);
    assert.equal(m.canSub(0),false);
    assert.equal(m.canSub(1),true);
    m.rules.endHalf();
    for (let id=5;id<=limit;id++) assert.ok(m.substitute(0,id,0));
    assert.equal(m.windows[0],3);
    assert.equal(m.subs[0],limit);
    assert.equal(m.canSub(0),false);
  }
});

test('all five AI levels play through both halves and repeat deterministically', () => {
  function run(level) {
    const m = fixture(level);
    for (let i=0;i<15000 && m.phase!=='fulltime';i++) {
      if (m.phase==='goal' || m.phase==='halftime') m.advance();
      const p = m.players[m.selected];
      const action = m.restart ? 'short' : m.ball.owner===p.id ?
        (m.dir(0)*p.x>31 ? 'shoot' : null) : (i%16===0 ? 'tackle' : null);
      m.step({x:m.dir(0),sprint:true,action});
      if (i%60===0) {
        assert.ok(Number.isFinite(m.ball.x+m.ball.z+m.ball.y) && m.ball.y>=.11);
        assert.ok(m.players.every(q=>Number.isFinite(q.x+q.z+q.angle) && q.stamina>=0 && q.stamina<=1));
      }
    }
    assert.equal(m.phase,'fulltime');
    assert.equal(m.half,2);
    assert.equal(m.dir(0),-1);
    assert.ok(m.clock>=5400 && m.stats.every(s=>s.passes && s.possession>0));
    return {score:m.score,stats:m.stats,seed:m.seed};
  }
  for (let level=1;level<=5;level++) {
    const result = run(level);
    if (level===3) assert.deepEqual(result,run(level));
  }
});

test('the AI rests tired players by role at second-half stoppages and preserves referee notices',()=>{
  const m=fixture();
  m.rules.endHalf();
  m.advance();
  const tired=m.players[12];
  tired.stamina=.1;
  const name=tired.name, role=tired.role;
  m.step();
  assert.equal(m.subs[1],0);
  m.clock=60*60;
  m.rules.restart('free',0,24,1,'Foul');
  m.step();
  assert.equal(m.notice,'Foul');
  assert.equal(m.windows[1],1);
  assert.equal(m.subs[1],1);
  assert.notEqual(tired.name,name);
  assert.equal(tired.role,role);
  assert.equal(tired.stamina,1);
  m.players[13].stamina=.15;
  m.rules.restart('free',0,36,1);
  m.step();
  assert.equal(m.windows[1],1);
  assert.equal(m.subs[1],1);
});
