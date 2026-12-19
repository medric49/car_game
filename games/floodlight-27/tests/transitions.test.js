'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
for(const file of ['teams','rules','ai','match','transitions']) require('../play/'+file+'.js');

function game(half=1) {
  const [home,away]=FL.teams;
  const m=new FL.Match({home,away});
  m.step({action:'short'});
  m.half=half;
  m.clock=half===1?100:2800;
  m.resetFormation();
  m.rules.clear();
  m.rules.onStop=(...args)=>{m.clip=new FL.Stoppage(m,...args);};
  return m;
}

function finish(m,clip=m.clip) {
  // No clocks, cards, flight, rolls or possession should advance while
  // looking at a different moment in the same play.
  const state=()=>JSON.stringify([m.phase,m.time,m.clock,m.score,m.stats,m.seed,m.restart,m.players,m.ball]);
  const before=state();
  let ticks=0;
  while(!clip.step(1/60)) assert.ok(++ticks<200);
  assert.equal(state(),before);
  return clip.view;
}

test('a goal or own goal continues into either net and awards exactly one kick-off',()=>{
  for(const half of [1,2]) for(const last of [9,14]) {
    const m=game(half), d=m.dir(0);
    Object.assign(m.prevBall,{x:52.4*d,z:2,y:1.2});
    Object.assign(m.ball,{x:52.7*d,z:2,y:1.2,vx:22*d,vz:0,last});
    assert.ok(m.rules.out());
    assert.equal(m.clip.view.scorer,last);
    assert.equal(m.clip.view.scoringTeam,0);
    assert.equal(m.clip.whistle,Infinity);
    const v=finish(m);
    assert.deepEqual(m.score,[1,0]);
    assert.ok(v.ball.x*d>53 && v.ball.y<.15);
    assert.equal(v.players[last].reaction,last===9?'cheer':'disbelief');
    m.advance();
    assert.equal(m.restart.kind,'kickoff');
    assert.equal(m.restart.team,1);
    assert.equal(m.stoppage,2);
  }
});

test('dead ball flight continues from the exit even when the restart is at another spot',()=>{
  for(const [kind,x,z,last,vx,vz] of [
    ['throw',-8,34.2,9,0,7],['corner',52.7,9,13,6,0],['goalKick',52.65,-5,10,7,0],
    ['drop',17,-34.2,null,0,-5]
  ]) {
    const m=game();
    Object.assign(m.prevBall,{x:x-.04*vx,y:.15,z:z-.04*vz});
    Object.assign(m.ball,{x,y:.15,z,last,vx,vz,vy:1});
    m.rules.out();
    assert.equal(m.restart.kind,kind);
    assert.equal(m.clip.view.scene.kind,kind);
    const b=m.clip.view.ball;
    assert.equal(b.x,x);
    assert.equal(b.z,z);
    finish(m);
    assert.ok(Math.hypot(b.x-x,b.z-z)>2);
    assert.equal(m.clip.opacity,0);
  }
});

test('an indirect kick into the net still shows the impact without celebrating',()=>{
  const m=game();
  const r=m.rules.restart('indirect',0,30,4);
  m.rules.kick(m.players[r.taker],'short');
  Object.assign(m.prevBall,{x:52.3,y:.8,z:-1});
  Object.assign(m.ball,{x:52.8,y:.8,z:-1,vx:28,vz:0});
  m.rules.out();
  for(let i=0;i<7;i++) m.clip.step(1/60);
  assert.ok(m.clip.view.net);
  assert.equal(m.clip.view.scene.kind,'goalKick');
  assert.equal(m.clip.view.phase,'play');
  assert.deepEqual(m.score,[0,0]);
});

test('a real slide lands before the ball spills and a dismissed player stays in shot until the cut',()=>{
  for(const half of [1,2]) for(const x of [17,39]) {
    const m=game(half), d=m.dir(0);
    const p=m.players[9], q=m.players[14];
    Object.assign(p,{x:d*x,z:6,angle:d===1?0:Math.PI,vx:0});
    Object.assign(q,{x:d*(x-2),z:6});
    m.control(p);
    m.carry(p);
    const rolls=[0,.99];
    m.rng=()=>rolls.shift();
    m.challenge(q,{action:'slide',hard:true});
    const clip=m.clip, v=clip.view;
    assert.equal(m.restart.kind,x===17?'free':'penalty');
    assert.equal(m.stats[1].red,1);
    assert.ok(q.red && !v.players[14].red);
    assert.equal(v.players[14].action,'slide');
    assert.equal(v.scene.victim,9);
    assert.equal(v.scene.offender,14);
    assert.ok(clip.whistle>.1 && clip.whistle<.4);
    while(v.scene.elapsed<clip.whistle) {
      assert.equal(v.ball.owner,9);
      clip.step(1/60);
    }
    assert.equal(v.ball.owner,null);
    assert.ok(v.ball.vy>0);
    assert.equal(v.players[9].duelPose,'stumble');
    for(let i=0;i<12;i++) clip.step(1/60);
    assert.equal(v.players[9].action,'fall');
    finish(m);
    assert.equal(m.stats[1].fouls,1);
  }
});

test('advantage stays live and its recall shows the current play without repeating the tackle',()=>{
  const m=game(), p=m.players[6], q=m.players[13];
  Object.assign(p,{x:6,vx:4,z:0,angle:0});
  Object.assign(q,{x:5,z:0});
  m.control(p);
  m.carry(p);
  m.rng=()=>0;
  m.challenge(q,{action:'slide'});
  assert.equal(m.clip,undefined);
  assert.equal(m.phase,'play');
  assert.equal(p.duelPose,'brace');
  p.x+=2;
  m.carry(p);
  m.step({cancel:true});
  assert.equal(m.restart.x,6);
  assert.ok(m.clip.view.ball.x>8);
  assert.equal(m.clip.view.scene.reason,'No advantage');
  assert.equal(m.clip.view.scene.victim,null);
  finish(m);
  assert.equal(q.yellow,1);
});

test('handball deflects from the arm and an offside receiver reacts at the involvement spot',()=>{
  const m=game(), q=m.players[14];
  Object.assign(q,{x:23,z:3});
  Object.assign(m.ball,{x:22.5,z:3,y:1.3,vx:17,vz:0});
  m.rules.handball(q);
  assert.equal(m.clip.view.scene.offender,q.id);
  assert.ok(m.clip.view.ball.vx<0);
  assert.equal(finish(m).players[14].reaction,'recoil');
  const n=game();
  n.rules.offside.add(9);
  assert.equal(n.rules.touch(n.players[9]),false);
  assert.equal(n.clip.view.scene.offender,9);
  assert.equal(finish(n).players[9].reaction,'appeal');
  assert.equal(n.restart.kind,'indirect');
});

test('the keeper retains the ball on screen during an eight-second decision',()=>{
  const m=game(), p=m.players[0];
  Object.assign(m.ball,{x:p.x,z:p.z});
  m.control(p,true);
  m.carry(p);
  m.rules.keeperTime=8;
  m.rules.step();
  assert.equal(m.restart.kind,'corner');
  const v=finish(m);
  assert.equal(v.ball.owner,0);
  assert.ok(v.players[0].held && v.ball.y>1);
});

test('every set-piece approach meets the mark on release in both directions',()=>{
  for(const half of [1,2]) for(const kind of ['kickoff','penalty','corner','free','indirect','goalKick','throw','drop']) {
    const m=game(half), d=m.dir(0);
    const r=m.rules.restart(kind,0,25*d,12);
    const setup=new FL.SetPiece(m), v=setup.view, p=v.players[r.taker];
    if(kind==='drop') {
      assert.equal(setup.duration,0);
      for(let i=0;i<20;i++) m.step();
      setup.ready(m);
      assert.ok(v.ball.y<1 && v.ball.y>.11);
      continue;
    }
    const throwIn=kind==='throw', action=kind==='penalty'?'shoot':'short';
    if(throwIn) assert.equal(v.ball.y,1.22);
    r.elapsed=.5;
    const aim={aimX:d,aimZ:-.15};
    setup.ready(m,aim);
    if(throwIn) assert.equal(v.ball.y,1.96);
    else assert.ok(Math.hypot(v.ball.x-p.x,v.ball.z-p.z)>.8);
    m.step({action,...aim});
    assert.equal(m.phase,'play');
    setup.release(m);
    for(let i=0;i<Math.floor(setup.duration*30);i++) setup.step(1/60);
    if(throwIn) assert.ok(Math.hypot(v.ball.x-r.x,v.ball.z-r.z)>.2);
    else assert.ok(p.travel>0);
    finish(m,setup);
    assert.ok(Math.hypot(p.x-m.players[p.id].x,p.z-m.players[p.id].z)<1e-7);
    assert.ok(Math.hypot(v.ball.x-r.x,v.ball.z-r.z)<1e-7);
    if(throwIn) assert.equal(v.ball.y,1.96);
    else assert.equal(p.swing,1);
  }
});

test('a wall holds together through a deflected shot and breaks after landing',()=>{
  for(const half of [1,2]) {
    const m=game(half), d=m.dir(0);
    const r=m.rules.restart('free',0,28*d,6);
    const line=r.wall.map(id=>({...m.players[id]}));
    const moved=p=>Math.hypot(m.players[p.id].x-p.x,m.players[p.id].z-p.z);
    m.step({action:'shoot',aimX:24.5*d,aimZ:-6,power:.72,lift:.69});
    for(let tick=0;tick<30;tick++) {
      m.step();
      assert.ok(line.every(p=>moved(p)<.2));
    }
    assert.ok(r.wall.includes(m.ball.last));
    for(let tick=0;tick<16;tick++) m.step();
    assert.ok(line.some(p=>moved(p)>.45));
  }
});
