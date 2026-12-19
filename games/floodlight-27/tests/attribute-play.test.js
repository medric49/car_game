'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const file of ['teams','rules','ai','match','input']) require('../play/'+file+'.js');

// Keep the same players and overall ratings for both sides of each experiment.
// Start in open play with no other player near the ball or the line of the kick.
function drill(seed=42) {
  const [home,away] = FL.teams;
  const m = new FL.Match({home,away,minutes:3,seed});
  m.rules.kick(m.players[m.restart.taker],'short');
  m.rules.clear();
  for (const q of m.players) Object.assign(q,{x:-40*m.dir(q.team),z:4*q.slot-20});
  const p = m.players[9], rival = m.players[13];
  Object.assign(p,{x:0,z:0,angle:0});
  m.control(p);
  return {m,p,rival,b:m.ball};
}

function sprint(attributes,ticks,carry=false) {
  const {m,p} = drill();
  Object.assign(p.attributes,attributes);
  if (!carry) m.ball.owner = null;
  for (let i=0;i<ticks;i++) {
    m.time += 1/60;
    m.move(p,{x:1,sprint:true});
  }
  return {m,p};
}

test('acceleration wins the first steps, sprint speed sets top pace and agility governs turns',()=>{
  const slow = sprint({acceleration:0},6), fast = sprint({acceleration:100},6);
  assert.ok(fast.p.x>slow.p.x*1.4);
  assert.equal(sprint({acceleration:0},60).p.vx,sprint({acceleration:100},60).p.vx);
  assert.ok(sprint({sprintSpeed:100},60).p.vx>sprint({sprintSpeed:0},60).p.vx+1);
  for (const {m,p} of [slow,fast]) {
    p.attributes.agility = p===slow.p ? 0 : 100;
    p.vx = 5;
    m.move(p,{x:-1});
  }
  assert.ok(fast.p.angle>slow.p.angle && fast.p.vx<slow.p.vx);
});

test('the generated wingers outrun centre backs on average in a two-second sprint',()=>{
  const totals = {LW:0,RW:0,CB:0};
  for (const [index,home] of FL.teams.entries()) {
    const away = FL.teams[(index+1)%FL.teams.length];
    const m = new FL.Match({home,away,minutes:3,seed:42});
    const runners = m.players.filter(p=>!p.team && Object.hasOwn(totals,p.position));
    for (const p of runners) p.x = 0;
    for (let i=0;i<120;i++) {
      m.time += 1/60;
      for (const p of runners) m.move(p,{x:1,sprint:true});
    }
    for (const p of runners) totals[p.position] += p.x;
  }
  const centreBack = totals.CB/(2*FL.teams.length);
  for (const wing of ['LW','RW']) {
    assert.ok(totals[wing]/FL.teams.length>centreBack+.5);
  }
});

test('endurance conserves match fitness, extends a sprint and improves recovery',()=>{
  const low = sprint({stamina:0},180), high = sprint({stamina:100},180);
  assert.ok(high.p.stamina>low.p.stamina);
  assert.ok(high.p.sprintEnergy>low.p.sprintEnergy);
  const gain = ({m,p})=>{
    const initial = p.sprintEnergy;
    for (let i=0;i<60;i++) m.move(p,{});
    return p.sprintEnergy-initial;
  };
  assert.ok(gain(high)>gain(low));
  assert.equal(high.p.attributes.stamina,100);
});

test('better dribblers carry faster while taking closer touches at the same running speed',()=>{
  const low = sprint({dribbling:0},60,true), high = sprint({dribbling:100},60,true);
  assert.ok(high.p.vx>low.p.vx);
  function gap({m,p}) {
    Object.assign(p,{vx:6,travel:0});
    m.carry(p);
    return m.ball.x-p.x;
  }
  assert.ok(gap(high)<gap(low));
});

test('strength and aggression increase shoulder pressure, balance resists and recovers',()=>{
  function duel(strength,aggression,balance) {
    const {m,p,rival} = drill();
    Object.assign(rival,{x:0,z:.9});
    Object.assign(rival.attributes,{strength,aggression});
    Object.assign(p.attributes,{strength:50,balance});
    FL.Duels.jostle(m,p,{[rival.id]:{jostle:true}},1/60);
    return p;
  }
  const strong = duel(90,70,50);
  assert.ok(strong.balance<duel(10,70,50).balance);
  assert.ok(strong.balance<duel(90,10,50).balance);
  const steady = duel(90,70,100);
  assert.ok(steady.balance>strong.balance);
  for (const p of [steady,strong]) {
    Object.assign(p,{balance:.4,pressureTime:0});
    FL.Duels.tick(p,1/60);
  }
  assert.ok(steady.balance>strong.balance);
});

test('interceptions extend reach, jumping wins aerial balls and control cushions driven passes',()=>{
  function receive(attributes,ball) {
    const {m,p,b,rival} = drill();
    Object.assign(p.attributes,{reactions:75,...attributes});
    Object.assign(b,{owner:null,x:.3,last:rival.id,...ball});
    m.contacts([]);
    return {b,p};
  }
  assert.equal(receive({interceptions:0},{x:.83}).b.owner,null);
  assert.equal(receive({interceptions:100},{x:.83}).b.owner,9);
  assert.equal(receive({interceptions:100},{x:1.3}).b.owner,null);
  assert.equal(receive({jumping:0},{y:2.05}).b.last,13);
  assert.equal(receive({jumping:100},{y:2.05}).p.action,'head');
  const rebound = receive({ballControl:0},{vx:-17}).b;
  assert.ok(rebound.owner===null && rebound.vx>0);
  assert.equal(receive({ballControl:100},{vx:-17}).b.owner,9);
});

test('reactions decide a contested first touch independent of player iteration order',()=>{
  for (const quick of [9,13]) {
    const {m,p,b,rival} = drill();
    Object.assign(rival,{x:1,z:0});
    Object.assign(b,{owner:null,last:5,x:.5});
    for (const q of [p,rival]) {
      Object.assign(q.attributes,{reactions:q.id===quick ? 95 : 40,interceptions:75,ballControl:75});
    }
    m.contacts([]);
    assert.equal(b.owner,quick);
  }
});

function strike(attributes,{action='shoot',x=42,y=.11,z=0,restart,header,pressure,finesse}={}) {
  const {m,p,b,rival} = drill();
  Object.assign(p,{x,z});
  Object.assign(b,{x,y,z});
  if (pressure) Object.assign(rival,{x:x-1,z});
  if (restart) m.rules.restart(restart,0,x,z);
  const taker = restart ? m.players[m.restart.taker] : p;
  Object.assign(taker.attributes,attributes);
  const receiver = m.players[taker.id===8 ? 7 : 8];
  Object.assign(receiver,{x:b.x+9,z:b.z});
  m.rng = ()=>.9;
  m.kick(taker,{action,aimX:1,power:.65,target:receiver.id,finesse},header);
  assert.equal(b.last,taker.id);
  return {angle:Math.abs(Math.atan2(b.vz,b.vx)),speed:Math.hypot(b.vx,b.vz),spin:Math.abs(b.curl)};
}

function checkTechnique(skill,options) {
  const good = strike({[skill]:100},options), poor = strike({[skill]:0},options);
  assert.ok(good.angle<poor.angle,skill+' should narrow the miss');
}

test('shooting uses the right skill for the range, height and type of contact',()=>{
  checkTechnique('finishing');
  checkTechnique('longShots',{x:20});
  checkTechnique('volleys',{y:.85});
  checkTechnique('heading',{y:1.8,header:true});
  checkTechnique('penalties',{restart:'penalty'});
  checkTechnique('freeKicks',{x:25,restart:'free'});
  assert.deepEqual(strike({longShots:0}),strike({longShots:100}));
  assert.deepEqual(strike({finishing:0},{x:20}),strike({finishing:100},{x:20}));
  assert.ok(strike({shotPower:100}).speed>strike({shotPower:0}).speed);
  assert.ok(strike({curve:100},{finesse:true}).spin>strike({curve:0},{finesse:true}).spin);
});

test('composure helps under pressure and close to goal, with no bonus in open midfield',()=>{
  checkTechnique('composure');
  checkTechnique('composure',{x:10,pressure:true});
  assert.deepEqual(strike({composure:0},{x:10}),strike({composure:100},{x:10}));
});

test('passes distinguish short deliveries, through balls, long passes, crosses and keeper kicks',()=>{
  checkTechnique('shortPassing',{action:'short',x:0});
  checkTechnique('vision',{action:'through',x:0});
  checkTechnique('longPassing',{action:'long',x:0});
  checkTechnique('crossing',{action:'long',x:31,z:20});
  const goalKick = {action:'long',restart:'goalKick'};
  checkTechnique('kicking',goalKick);
  assert.ok(strike({kicking:100},goalKick).speed>strike({kicking:0},goalKick).speed);
});

// Spread the seeds across the 32-bit range. Adjacent seeds make nearly
// identical first draws in the match RNG. Compare the same trials in pairs.
function trials(experiment) {
  const results = [];
  for (let i=1;i<=160;i++) results.push(experiment(drill(Math.imul(i,0x9e3779b1))));
  return results;
}

function flight(m) {
  for (let i=0;i<180;i++) {
    Object.assign(m.prevBall,m.ball);
    m.freeBall();
    if (m.rules.out()) break;
  }
  return m.score[0];
}

test('finishing improves the odds of finding the far corner without guaranteeing a goal',()=>{
  function attempts(finishing) {
    return trials(({m,p,b})=>{
      p.x = b.x = 38;
      p.attributes.finishing = finishing;
      m.kick(p,{action:'shoot',aimX:1,aimZ:.227,power:.65});
      return flight(m);
    });
  }
  const better = attempts(90), worse = attempts(35);
  assert.deepEqual(attempts(90),better);
  const scored = list => list.filter(Boolean).length;
  assert.ok(scored(worse)>0 && scored(better)<better.length);
  assert.ok(scored(better)>scored(worse)+20,[scored(better),scored(worse)]);
});

test('each tackle skill independently increases clean wins and reduces fouls over paired trials',()=>{
  function attempts(action,attributes) {
    const results = trials(({m,p,b,rival})=>{
      Object.assign(rival,{x:0,z:1});
      Object.assign(rival.attributes,attributes);
      p.attributes.dribbling = 70;
      b.x = .48;
      m.challenge(rival,{action});
      if (m.stats[1].fouls) return 'foul';
      return b.last===rival.id ? 'won' : 'miss';
    });
    return {wins:results.filter(r=>r==='won').length,fouls:results.filter(r=>r==='foul').length};
  }
  for (const [action,key,other] of [
    ['slide','slidingTackle','standingTackle'],['tackle','standingTackle','slidingTackle']
  ]) {
    const high = attempts(action,{[key]:95}), low = attempts(action,{[key]:20});
    assert.deepEqual(attempts(action,{[key]:95,[other]:0}),high);
    assert.ok(high.wins>low.wins+25 && high.wins<160 && high.fouls<low.fouls,action);
  }
});

test('corners, direct free kicks and penalties go to an available specialist in either half',()=>{
  for (const [kind,key] of [['corner','crossing'],['free','freeKicks'],['penalty','penalties']]) {
    const {m} = drill();
    for (const q of m.players) q.attributes[key] = q.id===2 ? 100 : q.id===3 ? 65 : 0;
    assert.equal(m.rules.restart(kind,0,28,10).taker,2);
    m.half = 2;
    m.players[2].red = true;
    assert.equal(m.rules.restart(kind,0,-28,-10).taker,3);
  }
});

test('changing a set-piece taker at a stoppage keeps the clock, lineup and award intact',()=>{
  for (const [kind,key] of [['corner','crossing'],['free','freeKicks'],['penalty','penalties']]) {
    const {m} = drill();
    for (const q of m.players) q.attributes[key] = q.id===2 ? 100 : q.id===3 ? 85 : 0;
    const r = m.rules.restart(kind,0,28,10);
    const place = p=>[p.x,p.z,p.angle];
    const before = m.players.map(place);
    const stoppage = m.stoppage;
    r.elapsed = 2;
    assert.equal(r.taker,2);
    assert.ok(m.substitute(0,2,0)); // Reserve keeper has low outfield technique.
    assert.equal(r.taker,3);
    assert.equal(m.selected,3);
    assert.equal(m.restart,r);
    assert.equal(r.elapsed,2);
    assert.equal(m.stoppage,stoppage);
    assert.equal(m.stats[0].corners,kind==='corner' ? 1 : 0);
    [before[2],before[3]] = [before[3],before[2]];
    assert.deepEqual(m.players.map(place),before);
  }
});

test('changing ends rotates a complete curling free kick without changing the result',()=>{
  function attempt(half) {
    const {m,b} = drill();
    m.half = half;
    const dir = m.dir(0);
    m.rules.restart('free',0,22*dir,14*dir);
    m.rng = ()=>.5;
    m.step({...new FL.Controls().sample(m),action:'shoot',power:.6,lift:.45});
    const spin = b.curl;
    const score = flight(m);
    return {score,spin,z:b.z*dir};
  }
  const first = attempt(1), second = attempt(2);
  assert.equal(first.score,1);
  assert.equal(first.score,second.score);
  assert.ok(first.spin!==0 && Math.abs(first.spin-second.spin)<1e-9);
  assert.ok(Math.abs(first.z-second.z)<1e-9);
});

test('substitutions preserve the job on the pitch and bring on fresh, individual skills',()=>{
  const {m} = drill();
  m.rules.restart('throw',0);
  const index = m.bench[0].findIndex(q=>q.position==='LM');
  const sub = m.bench[0][index], winger = m.players[8];
  winger.stamina = .4;
  assert.ok(m.substitute(0,winger.id,index));
  assert.equal(winger.position,'LM');
  assert.equal(winger.primaryPosition,'Midfielder');
  assert.equal(winger.assignedPosition,'LW');
  assert.equal(winger.role,'FW');
  assert.equal(winger.stamina,1);
  assert.deepEqual(winger.ratings,sub.ratings);
  assert.deepEqual(winger.attributes,sub.attributes);
  assert.notEqual(winger.attributes,sub.attributes);
});

test('an emergency keeper keeps outfield skills until replaced by the reserve keeper',()=>{
  const {m,b} = drill();
  Object.assign(b,{x:-35,y:1,vx:-30});
  m.rules.handball(m.players[0],true);
  const cover = m.players.find(q=>!q.team && !q.red && q.role==='GK');
  assert.equal(cover.primaryPosition,'Defender');
  assert.equal(cover.assignedPosition,'GK');
  const handling = cover.attributes.handling;
  assert.ok(m.substitute(0,cover.id,m.bench[0].findIndex(q=>q.position==='GK')));
  assert.equal(cover.position,'GK');
  assert.equal(cover.assignedPosition,'GK');
  assert.ok(cover.attributes.handling>handling+30);
});
