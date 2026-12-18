'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const file of ['teams','rules','ai','match']) require('../play/'+file+'.js');

function fixture() {
  const [home,away] = FL.teams;
  const m = new FL.Match({home,away,seed:123});
  m.step({action:'short'});
  // Reserve the middle third for an isolated drill. Stop only the team's
  // planning, keeping the real clocks, collisions and referee active.
  m.ai.update = () => {};
  m.ai.input = () => ({});
  for (const q of m.players) Object.assign(q,{x:-40*m.dir(q.team),z:q.slot*4-20,vx:0,vz:0});
  const p=m.players[6], q=m.players[12];
  Object.assign(p,{x:0,z:0,angle:0});
  m.ball.x=.5; m.ball.z=0;
  m.control(p);
  m.selected=p.id;
  m.manualUntil=0;
  return {m,p,q,b:m.ball};
}
function run(m,input,ticks) {
  for (let i=0;i<ticks;i++) m.step(input);
}

test('dribbling modes change acceleration, touch distance, top speed and stamina',()=>{
  function measure(mode) {
    const {m,p,b}=fixture();
    run(m,{...mode,x:1},17);
    return {speed:p.vx,gap:b.x-p.x,stamina:p.stamina};
  }
  const jog=measure({}), sprint=measure({sprint:true}), close=measure({controlled:true});
  const burst=measure({controlled:true,sprint:true,boost:true});
  assert.ok(sprint.speed>close.speed && close.speed>jog.speed);
  assert.ok(close.gap<sprint.gap && close.gap<jog.gap);
  assert.ok(sprint.stamina<close.stamina && close.stamina<jog.stamina);
  assert.ok(burst.speed>sprint.speed && burst.stamina<sprint.stamina);
  const {m,p}=fixture();
  run(m,{x:1,sprint:true,boost:true},40);
  assert.ok(p.vx<sprint.speed+.8 && p.stamina>.95,'boost expires and cannot be spammed');
  run(m,{z:1,strafe:true},20);
  assert.ok(p.vz>2 && p.vz<jog.speed && Math.abs(p.angle)<.1);
});

test('contain brakes outside the ball, jockey backpedals facing play, shield puts the body between players',()=>{
  const {m,p,q,b}=fixture();
  Object.assign(q,{x:5,z:0,angle:Math.PI});
  Object.assign(b,{owner:q.id,x:4.5});
  run(m,{contain:true},65);
  assert.ok(q.x-p.x>1.35 && q.x-p.x<1.8);
  run(m,{x:-1,jockey:true},15);
  assert.ok(p.vx<-3 && Math.abs(p.angle)<.1);
  m.control(p);
  run(m,{shield:true},18);
  assert.ok(p.shield && Math.abs(p.angle)>3 && b.x<p.x && q.x>p.x);
});

test('a hard challenge reaches farther, knocks the ball loose and has a longer recovery',()=>{
  function tackle(hard) {
    const {m,p,q,b}=fixture();
    Object.assign(q,{x:2,z:0,angle:Math.PI});
    m.rng=()=>.6;
    m.challenge(q,{action:'tackle',hard});
    return {carrier:b.owner===p.id,speed:Math.hypot(b.vx,b.vz),cooldown:q.cooldown};
  }
  const standing=tackle(false),hard=tackle(true);
  assert.ok(standing.carrier && !hard.carrier && hard.speed>10);
  assert.ok(hard.cooldown>standing.cooldown);
});

test('elastico, heel flick, roulette and fake shots each take distinct first and second touches',()=>{
  for (const side of [-1,1]) {
    const {m,p,b}=fixture();
    m.step({action:'elastico',skillSide:side});
    run(m,{},12);
    assert.ok(b.z*side<-.4);
    run(m,{},16);
    assert.ok(b.z*side>.4);
    assert.equal(b.owner,p.id);

    const spin=fixture();
    spin.m.step({action:'roulette',skillSide:side});
    run(spin.m,{},20);
    assert.ok(Math.abs(spin.p.angle*side-Math.PI)<.2);
    run(spin.m,{},20);
    assert.ok(spin.p.z*side>1.4 && spin.p.angle*side>6.2);
    assert.equal(spin.b.owner,spin.p.id);

    const heel=fixture();
    heel.m.step({action:'heel'});
    run(heel.m,{},7);
    assert.ok(heel.b.x-heel.p.x<.13);
    run(heel.m,{},12);
    assert.ok(heel.b.x-heel.p.x>.55 && heel.p.vx>7);

    const fake=fixture();
    fake.m.step({action:'fake',skillSide:side});
    run(fake.m,{},26);
    assert.equal(fake.m.stats[0].shots,0);
    assert.ok(fake.p.z*side>.7 && fake.b.owner===fake.p.id);
  }
});

test('push, flick and rainbow release a live ball with different heights and are recoverable',()=>{
  function measure(action) {
    const {m,p,b}=fixture();
    m.ai=new FL.AI(m); // Include normal pursuit and interception of free balls.
    m.step({action});
    let peak=b.y, gap=0, frames=0;
    for (let i=0;i<120;i++) {
      m.step({x:1,sprint:true});
      gap=Math.max(gap,Math.abs(b.x-p.x));
      peak=Math.max(peak,b.y);
      if (b.owner===null) frames++;
      else if (frames) break;
    }
    assert.ok(frames>15);
    assert.equal(b.owner,p.id);
    assert.equal(m.stats[0].passes,1); // The initial kick-off is the only pass.
    return {peak,gap};
  }
  const knock=measure('knock'), flick=measure('flick'), rainbow=measure('rainbow');
  assert.ok(knock.gap>1.25 && knock.peak<.25);
  assert.ok(flick.peak>1 && flick.peak<1.5);
  assert.ok(rainbow.peak>2);
});

test('a disguised first touch cuts across either foot before the shoulders turn',()=>{
  for (const z of [-1,1]) {
    const {m,p,b}=fixture();
    Object.assign(b,{x:-.5,vx:6,owner:null,last:8,target:p.id});
    m.step({disguise:true,z});
    assert.equal(p.action,'disguise');
    run(m,{},8);
    assert.ok(Math.abs(p.angle)<.1 && z*b.z>.7);
    run(m,{},12);
    assert.ok(z*p.angle>1.4 && z*p.z>1.5);
    assert.equal(b.owner,p.id);
  }
});

test('cancel interrupts an attached skill and removes a queued pass without reversing a loose touch',()=>{
  const {m,p,b}=fixture();
  m.step({action:'fake'});
  m.step({action:'short'});
  assert.equal(m.queued.id,p.id);
  m.step({cancel:true});
  assert.equal(m.queued,null);
  assert.equal(p.action,'');
  assert.equal(b.owner,p.id);
  m.step({action:'knock'});
  m.step({cancel:true});
  assert.equal(b.owner,null);
  assert.ok(b.vx>5);
});

test('finesse bends back to the chosen post, flair reverses the spin and a power shot travels faster',()=>{
  function shoot(style) {
    const {m,p,b}=fixture();
    b.x=p.x=30;
    m.kick(p,{action:'shoot',[style]:true,power:.6,z:1});
    const speed=Math.hypot(b.vx,b.vz), curl=b.curl;
    let middle;
    for (let tick=0;tick<150 && b.x<52.61;tick++) {
      Object.assign(m.prevBall,b);
      m.freeBall();
      if (middle===undefined && b.x>=41) middle=b.z;
    }
    assert.ok(b.x>52.61 && b.y<2.33 && b.z>2 && b.z<3.51);
    return {speed,curl,middle};
  }
  const normal=shoot('normal'), power=shoot('powerShot'), finesse=shoot('finesse'), flair=shoot('flair');
  assert.ok(power.speed>normal.speed && normal.speed>finesse.speed);
  assert.ok(finesse.curl*flair.curl<0 && normal.curl===0);
  assert.ok(finesse.middle<normal.middle && normal.middle<flair.middle);
});

test('driven and lofted crosses, precision through balls, flair passes and clearances',()=>{
  function pass(action,variant) {
    const {m,p,b}=fixture();
    const target=m.players[10];
    Object.assign(target,{x:19,z:6});
    m.kick(p,{action,target:target.id,[variant]:true,x:1,z:0,power:.6});
    return b;
  }
  const low=pass('long','driven'), normal=pass('long'), high=pass('long','high');
  assert.ok(low.vy<normal.vy && normal.vy<high.vy && low.vx>normal.vx);
  assert.ok(pass('short','driven').vx>pass('short').vx);
  assert.ok(pass('short','flair').vy>0);
  const precision=pass('through','precision'),clearance=pass('long','clear');
  assert.ok(Math.abs(precision.vz)<.1 && precision.target===null);
  assert.ok(clearance.vx>21 && clearance.vy>9 && clearance.target===null);
});


test('a late stick gesture chains once and a fake shot can cut back against the run',()=>{
  const {m,p,b}=fixture();
  m.step({action:'roll',skillSide:1});
  run(m,{},25);
  m.step({action:'fake',x:-1,z:0});
  assert.equal(m.queued.input.action,'fake');
  run(m,{},9);
  assert.equal(m.queued,null);
  assert.equal(p.action,'fake');
  run(m,{},26);
  assert.ok(p.vx<-4 && Math.cos(p.angle)<-.95);
  assert.equal(b.owner,p.id);
  run(m,{},28);
  assert.equal(p.action,'');
});

test('remapped right stick strokes and face-button modifiers reach the match on each scheme',()=>{
  require('../play/input.js');
  for (const layout of ['wasd','arrows']) for (const scheme of ['classic','alternate']) {
    for (const [strokes,expected] of [
      [['rLeft','rRight','rRight'],'rainbow'],
      [['rDown','rLeft','rUp'],'elastico'],
      [['rLeft','rDown','rRight','rUp'],'roulette'],
      [['rRight','rLeft'],'heel'],
      [['r2+rRight'],'knock'],
      [['shoot+cross'],'fake'],
      [['r1+shoot'],'finesse'],
      [['r1+l1+shoot'],'power'],
      [['l1+lob'],'high'],
      [['r1+triangle'],'precision']
    ]) {
      const {m,p}=fixture();
      const map=new FL.Keymap(null);
      map.select(layout,scheme);
      map.assign('rRight','KeyB');
      const controller=new FL.Controls(map);
      for (const stroke of strokes) {
        const keys=stroke.split('+').map(name=>map.keys[map[name] || name]);
        for (const key of keys) controller.press(key,m);
        m.step(controller.sample(m));
        for (const key of keys.reverse()) controller.release(key,m);
        m.step(controller.sample(m));
      }
      assert.equal(p.action==='kick' ? p.kickStyle : p.action,expected,
        [layout,scheme,strokes].join(' '));
    }
  }
});
