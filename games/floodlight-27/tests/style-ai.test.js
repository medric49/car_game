'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
for(const file of ['teams','rules','ai','match']) require('../play/'+file+'.js');

// Use the same state, flipped at half-time, for every tactical comparison.
function fixture(half,owner,styles) {
  const m=new FL.Match({home:FL.teams[0],away:FL.teams[1],styles,minutes:3,seed:25});
  m.phase='play';
  m.restart=null;
  m.rules.clear();
  m.half=half;
  m.resetFormation();
  for(const p of m.players.slice(12)) p.x=40*m.dir(0);
  Object.assign(m.players[owner],{x:0,z:0});
  Object.assign(m.ball,{owner,last:owner,x:0,z:0});
  return m;
}

// Freeze the carrier and the opposition. Run real movement, endurance and
// positioning for five seconds so we can compare the resulting team shapes.
function shape(half,buildUp,defence) {
  const m=fixture(half,defence ? 20 : 6,{buildUp,defence}),d=m.dir(0);
  if(!defence) {
    m.players[9].x=6*d;
    m.ball.owner=14;
    m.ai.update();
    m.ball.owner=6;
  }
  for(let i=0;i<300;i++) {
    m.time+=1/60;
    m.ai.update();
    for(const p of m.players.slice(1,11)) if(p.id!==m.ball.owner) m.move(p,m.ai.input(p));
  }
  return m.players.map(({x,z,sprintEnergy})=>({x:x*d,z:z*d,sprintEnergy}));
}

test('build-up choices change passing triangles, runner depth, overlap and energy cost',()=>{
  for(const half of [1,2]) {
    const base=shape(half,'balanced'), short=shape(half,'short'), slow=shape(half,'slow');
    const fast=shape(half,'fast'), counter=shape(half,'counter');
    for(const id of [5,7]) {
      assert.ok(Math.abs(short[id].z)<Math.abs(base[id].z)-4);
      assert.ok(base[id].x<fast[id].x);
    }
    assert.ok(slow[5].x>0 && slow[7].x<0,'one midfielder offers a return pass behind the carrier');
    assert.ok(slow[5].x+slow[7].x<base[5].x+base[7].x);
    for(const id of [1,4]) {
      assert.ok(fast[id].x>0 && counter[id].x<base[id].x);
      assert.ok(fast[id].sprintEnergy<slow[id].sprintEnergy);
    }
    for(const id of [8,9,10]) {
      assert.ok(slow[id].x<base[id].x && base[id].x<fast[id].x && fast[id].x<counter[id].x);
      assert.ok(counter[id].x<40,'start runs onside');
    }
  }
});

test('a counter starts on a regain, survives a pass and expires without retriggering',()=>{
  const m=fixture(1,6,{buildUp:'counter'}),fw=m.players[9];
  fw.x=26;
  const direction=()=>{m.ai.update();return m.ai.input(fw).x;};
  assert.ok(direction()<0);
  m.ball.owner=14;
  m.ai.update();
  m.ball.owner=6;
  assert.ok(direction()>0);
  m.time=4;
  m.ball.owner=null;
  m.ball.target=7;
  m.ai.update();
  m.ball.owner=7;
  m.ball.target=null;
  assert.ok(direction()>0);
  m.time=6.5;
  assert.ok(direction()<0);
  m.ball.owner=14;
  m.ai.update();
  m.ball.owner=6;
  assert.ok(direction()>0);
  m.rules.restart('throw',0,0,34);
  m.ai.update();
  assert.equal(m.ai.breakUntil,0);
});

test('an AI-controlled teammate chooses a pass and release time to suit the build-up',()=>{
  for(const half of [1,2]) {
    const release={};
    for(const buildUp of Object.keys(FL.styles.buildUp)) {
      const m=fixture(half,6,{buildUp}),d=m.dir(0);
      // Two free teammates, one short outlet and one long run.
      for(const p of m.players) p.red=![0,6,8,9,11,14].includes(p.id);
      Object.assign(m.players[8],{x:6*d,z:5*d});
      Object.assign(m.players[9],{x:27*d,z:0,vx:5*d});
      m.rng=()=>.5;
      m.ball.owner=14;
      m.ai.update();
      m.ball.owner=6;
      for(let i=0;i<20;i++) {
        m.time=i*.2;
        m.ai.update();
        const cmd=m.ai.input(m.players[6]);
        if(!cmd.action) continue;
        const close=buildUp==='short' || buildUp==='slow';
        assert.equal(cmd.target,close ? 8 : 9);
        assert.equal(cmd.action,close ? 'short' : 'lob');
        release[buildUp]=m.time;
        break;
      }
    }
    assert.ok(release.counter<release.fast && release.fast<release.balanced);
    assert.ok(release.short<release.balanced && release.balanced<release.slow);
  }
});

test('a high line steps up, a low block stays narrow and brings the wings back',()=>{
  for(const half of [1,2]) {
    const high=shape(half,null,'high'), deep=shape(half,null,'deep'), base=shape(half,null,'balanced');
    for(const id of [1,2,3,4]) {
      assert.ok(high[id].x>base[id].x+6 && deep[id].x<base[id].x-6);
      assert.ok(Math.abs(deep[id].z)<Math.abs(base[id].z));
    }
    for(const id of [8,10]) assert.ok(deep[id].x<base[id].x-8);
  }
});

test('role coverage tracks a winger over a nearby defender and keeps a central screen',()=>{
  for(const half of [1,2]) {
    const m=fixture(half,20,{defence:'role'}),d=m.dir(0),fullback=m.players[1],pivot=m.players[6];
    Object.assign(fullback,{x:-16*d,z:-22*d});
    Object.assign(m.players[14],{x:-16*d,z:-16*d});
    Object.assign(m.players[21],{x:-16*d,z:-27*d});
    pivot.x=-8*d;
    m.ai.update();
    assert.ok(m.ai.input(fullback).z*d<0);
    assert.ok(m.ai.input(pivot).x*d<0);
    const rival=m.ai.input(m.players[14]);
    m.setStyles({defence:'balanced'});
    m.ai.update();
    assert.ok(m.ai.input(fullback).z*d>0);
    assert.ok(m.ai.input(pivot).x*d>0);
    assert.equal(m.ai.input(m.players[14]),rival);
  }
});

test('tired AI recovers instead of pinning sprint during a long chase',()=>{
  const m=fixture(1,9),chaser=m.players[20];
  chaser.x=6;
  chaser.exhausted=true;
  m.ai.update();
  assert.ok(!m.ai.input(chaser).sprint);
  chaser.exhausted=false;
  m.time=1;
  m.ai.update();
  assert.ok(m.ai.input(chaser).sprint);
});

test('a support runner recovers a useful reserve before resuming sprints',()=>{
  const m=fixture(1,6,{buildUp:'fast'}),wing=m.players[8];
  for(const [remaining,expected] of [[.19,false],[.25,false],[.6,true]]) {
    wing.sprintEnergy=remaining;
    m.time++;
    m.ai.update();
    assert.equal(m.ai.input(wing).sprint,expected);
  }
});

test('a trailing opponent comes alongside, jostles and then attempts the tackle',()=>{
  for(const half of [1,2]) {
    const m=fixture(half,9),chaser=m.players[20],owner=m.players[9];
    chaser.x=-m.dir(0);
    m.selected=owner.id;
    m.rng=()=>.42;
    let contact=false, tackle=false;
    for(let tick=0;tick<100 && m.ball.owner===owner.id;tick++) {
      m.step();
      if(chaser.duelPose==='jostle') {
        assert.ok(Math.abs(chaser.z-owner.z)>.45);
        contact=true;
      }
      if(m.ai.input(chaser).action==='tackle') {
        assert.ok(contact);
        assert.ok(owner.balance<.65);
        tackle=true;
        break;
      }
    }
    assert.ok(tackle);
  }
});

test('natural midfield roles change support and recovery on the assigned flank after changing ends',()=>{
  for(const half of [1,2]) for(const [id,wide] of [[5,'LM'],[7,'RM']]) {
    const m=fixture(half,6), p=m.players[id], d=m.dir(0);
    const side=Math.sign(p.baseZ);
    const skill=m.ai.skills[0];
    const support=position=>{
      Object.assign(p,{position,x:3*d,z:p.baseZ});
      return m.ai.support(p,[p],skill,40,false);
    };
    assert.ok(support('CAM').x*d>0);
    assert.ok(support('CDM').x*d<0);
    assert.ok(support(wide).z*side>0);
    assert.equal(support(wide==='LM'?'RM':'LM').z,0);
    Object.assign(p,{position:wide,x:-5*d,z:p.baseZ*.77});
    const cover=m.ai.cover(p,[],null,new Set(),skill);
    assert.ok(cover.z*side>0 && cover.x*d<0);
    // Moving to the central holding slot should not drag the screen to the wing.
    const pivot=m.players[6];
    pivot.position=wide;
    assert.equal(m.ai.support(pivot,[pivot],skill,40,false).z,0);
  }
});

test('the visiting coach replaces an exhausted player by assigned position and flank',()=>{
  for(const [slot,preferred,alternative] of [[1,'LB','CB'],[5,'LM','RM'],[7,'RM','LM'],[9,'ST','RW']]) {
    const m=fixture(2,6), p=m.players[11+slot];
    m.clock=3600;
    m.rules.restart('free',0,24,1);
    p.stamina=.1;
    // The departing centre-back has been filling in at left-back.
    if(slot===1) Object.assign(p,{position:'CB',assignedPosition:'LB'});
    const option=position=>m.bench[1].find(q=>q.position===position);
    const exact={...option(preferred),rating:p.rating-3};
    m.bench[1]=[{...option(alternative),rating:p.rating},exact];
    m.ai.update();
    assert.equal(m.subs[1],1);
    assert.equal(p.name,exact.name);
    assert.equal(p.slot,slot);
  }
});

test('central players filling wide slots stay on their flank but make more conservative runs',()=>{
  for(const half of [1,2]) {
    const m=fixture(half,6), d=m.dir(0);
    const support=p=>m.ai.support(p,[p],m.ai.skills[0],40,false);
    const fullback=m.players[1], winger=m.players[10];
    fullback.x=-12*d;
    assert.ok(support(fullback).x*d>0);
    fullback.position='CB';
    assert.ok(support(fullback).x*d<0);
    winger.z=22*d;
    assert.ok(support(winger).z*d>0);
    winger.position='ST';
    assert.ok(support(winger).z*d<0);
    winger.z=0;
    assert.ok(support(winger).z*d>0);
  }
});
