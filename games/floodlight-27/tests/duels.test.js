'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const file of ['teams','rules','ai','match','input']) require('../play/'+file+'.js');

// Leave the two midfielders in a clear channel. Use the normal integrator,
// contact solver and referee with a fixed movement plan for the ball carrier.
function drill(angle=0,side=1) {
  const [home,away]=FL.teams;
  const m=new FL.Match({home,away,seed:123});
  m.step({action:'short'});
  m.rules.clear();
  const carrier=m.players[17], defender=m.players[6], cpu={};
  for (const q of m.players) Object.assign(q,{x:-36*m.dir(q.team),z:q.slot*4-20,vx:0,vz:0});
  Object.assign(carrier,{x:0,z:0,angle,rating:80});
  Object.assign(defender,{x:side*.86*Math.sin(angle),z:-side*.86*Math.cos(angle),angle,rating:80});
  m.control(carrier);
  m.carry(carrier);
  m.selected=defender.id;
  m.ai.update=()=>{};
  m.ai.input=p=>p===carrier ? cpu : {};
  return {m,carrier,defender,cpu};
}
const press={jostle:true,jockey:true};
function run(m,n,input={}) {
  for (let i=0;i<n;i++) m.step(input);
}

test('a defender cannot poke or slide through the carrier from directly behind',()=>{
  for (const angle of [0,Math.PI/2,Math.PI,-1.1]) for (const action of ['tackle','slide']) {
    for (const hard of [true,false]) {
      const {m,carrier,defender}=drill(angle);
      Object.assign(defender,{x:-.9*Math.cos(angle),z:-.9*Math.sin(angle)});
      run(m,70,press);
      assert.equal(carrier.balance,1);
      // Clean timing and a winning roll cannot override the obstruction.
      const rolls=[.999,.001];
      m.rng=()=>rolls.shift();
      m.challenge(defender,{action,hard});
      assert.equal(m.ball.owner,carrier.id);
      assert.equal(defender.action,action);
      assert.ok(defender.cooldown>0);
    }
  }
});

test('front tackles still win a visible ball and a late rear slide can be penalised',()=>{
  for (const action of ['tackle','slide']) {
    const {m,carrier,defender}=drill();
    Object.assign(defender,{x:1.35,z:0});
    m.rng=()=>.5;
    m.challenge(defender,{action});
    assert.equal(m.ball.owner,action==='slide'?null:defender.id);
    assert.equal(m.ball.last,defender.id);
    assert.equal(carrier.duelPose,'stumble');
  }
  const {m,defender}=drill();
  Object.assign(defender,{x:-1,z:0});
  m.rng=()=>0;
  m.challenge(defender,{action:'slide'});
  assert.equal(m.stats[0].fouls,1);
  assert.equal(m.restart.kind,'free');
});

test('a clean tackle on an exposed ball stops a skill move and the carrier recovers from the fall',()=>{
  for (const angle of [0,Math.PI]) {
    const {m,carrier,defender}=drill(angle);
    Object.assign(defender,{x:1.35*Math.cos(angle),z:0});
    m.trick(carrier,{action:'roll'});
    m.carry(carrier);
    m.rng=()=>.5;
    m.challenge(defender,{action:'tackle'});
    assert.equal(m.ball.owner,defender.id);
    assert.equal(carrier.skillTime,0);
    assert.equal(carrier.action,'fall');
    assert.equal(m.stats[0].fouls,0);
    run(m,30);
    assert.equal(carrier.action,'');
    assert.equal(carrier.duelPose,'');
    assert.equal(m.ball.owner,defender.id);
  }
});

test('a missed slide commits the defender to a decelerating run before steering returns',()=>{
  for (const angle of [0,Math.PI/2]) {
    const {m,defender,carrier}=drill(angle);
    const x=Math.cos(angle), z=Math.sin(angle);
    Object.assign(defender,{x:-6*x,z:-6*z});
    m.step({action:'slide'});
    const reverse={x:-x,z:-z,sprint:true};
    const forwardSpeed=()=>defender.vx*x+defender.vz*z;
    run(m,10,reverse);
    const peak=forwardSpeed();
    run(m,25,reverse);
    assert.equal(defender.action,'slide');
    assert.ok(peak>forwardSpeed() && forwardSpeed()>0);
    assert.ok(!defender.sprinting);
    assert.equal(m.ball.owner,carrier.id);
    run(m,20,reverse);
    assert.ok(forwardSpeed()<0 && defender.sprinting);
    assert.ok(defender.cooldown>0,'steering returns before the next challenge is allowed');
  }
});

test('a tackle must reach the ball itself and cannot challenge a goalkeeper holding it',()=>{
  const {m,carrier,defender}=drill();
  Object.assign(defender,{x:0,z:1.74});
  assert.ok(Math.hypot(defender.x-m.ball.x,defender.z-m.ball.z)>1.78);
  m.rng=()=>.4;
  m.challenge(defender,{action:'tackle'});
  assert.equal(m.ball.owner,carrier.id);
  Object.assign(carrier,{role:'GK',held:true});
  Object.assign(defender,{x:1,z:0,cooldown:0});
  m.challenge(defender,{action:'slide'});
  assert.equal(defender.cooldown,0);
  assert.equal(m.ball.owner,carrier.id);
});

test('neither a manual keeper rush nor a CPU keeper tackle reaches through a shielding player',()=>{
  for (const team of [0,1]) {
    const {m,carrier,defender}=drill();
    const keeper=m.players[11*team], runner=team===0?carrier:defender, d=m.dir(team);
    Object.assign(keeper,{x:-46*d,z:0});
    Object.assign(runner,{x:-45.18*d,z:0,angle:team===0?0:Math.PI,shield:true});
    m.ball.x=runner.x;
    m.ball.z=0;
    m.control(runner);
    m.carry(runner);
    assert.ok(Math.abs(m.ball.x-keeper.x)<1.25);
    if (team===0) {
      m.keeper.update({keeperRush:true});
      assert.equal(m.keeper.collect(runner),false);
      runner.angle=Math.PI;
      m.carry(runner);
      m.ball.y=1.2;
      assert.ok(m.keeper.collect(runner));
      assert.ok(keeper.held);
    } else {
      m.rng=()=>.55;
      const cmd=m.ai.keeper(keeper,m.ball,m.ai.skills[1],null,runner);
      assert.equal(cmd.action,'tackle');
      m.challenge(keeper,cmd);
      assert.equal(m.ball.owner,runner.id);
    }
  }
});

test('a defender matching a sprinting opponent can lean in even slightly ahead',()=>{
  const {m,carrier,defender,cpu}=drill();
  Object.assign(defender,{x:.38,vx:7});
  carrier.vx=7;
  Object.assign(cpu,{x:1,sprint:true});
  run(m,5,{...press,x:1,sprint:true});
  assert.ok(carrier.balance<.96);
  assert.equal(defender.duelPose,'jostle');
});

test('sustained side pressure develops gradually, slows the runner and forces a live touch',()=>{
  for (const side of [1,-1]) for (const angle of [0,Math.PI]) {
    const {m,carrier,defender,cpu}=drill(angle,side);
    cpu.x=.8*Math.cos(angle);
    const input={...press,x:cpu.x};
    run(m,14,input);
    const earlySpeed=Math.abs(carrier.vx);
    assert.ok(carrier.balance<1 && carrier.balance>.7);
    assert.equal(carrier.duelPose,'brace');
    assert.equal(defender.duelPose,'jostle');
    assert.equal(carrier.duelSide,-side);
    assert.equal(defender.duelSide,side);
    run(m,20,input);
    assert.ok(carrier.balance<.6 && Math.abs(carrier.vx)<earlySpeed);
    assert.equal(m.ball.owner,carrier.id);
    for (let i=0;i<60 && m.ball.owner===carrier.id;i++) m.step(input);
    assert.equal(carrier.duelPose,'stumble');
    assert.equal(carrier.duelSide,side);
    assert.equal(m.ball.owner,null);
    assert.equal(m.ball.last,carrier.id);
    assert.ok(m.ball.vx*cpu.x>0 && m.ball.y>.11);
    assert.equal(m.stats[1].passes,0);
  }
});

test('a heavy touch cancels a buffered pass before the carrier can recover',()=>{
  const {m,carrier:rival,defender:owner,cpu}=drill();
  m.control(owner);
  m.carry(owner);
  Object.assign(cpu,press);
  Object.assign(owner,{cooldown:.2,balance:.03});
  m.step({action:'short'});
  assert.equal(m.queued.id,owner.id);
  run(m,3);
  assert.equal(rival.duelPose,'jostle');
  assert.equal(owner.duelPose,'stumble');
  assert.equal(m.ball.owner,null);
  assert.equal(m.queued,null);
  assert.equal(m.stats[0].passes,1,'only the kick-off pass counted');
});

test('jostling with remapped L2 creates a tackle window, then L2 shields possession',()=>{
  for (const layout of ['wasd','arrows']) for (const scheme of ['classic','alternate']) {
    for (const pressure of [true,false]) {
      const {m,carrier,defender}=drill(), map=new FL.Keymap(null);
      map.select(layout,scheme);
      map.assign('l2','KeyB');
      const controls=new FL.Controls(map);
      if (pressure) controls.press('KeyB',m);
      for (let i=0;i<29;i++) m.step(controls.sample(m));
      assert.equal(m.ball.owner,carrier.id);
      m.rng=()=>.76;
      controls.press(map.keys[map.shoot],m);
      m.step(controls.sample(m));
      assert.equal(m.ball.owner,pressure ? defender.id : carrier.id);
      if (pressure) {
        m.step(controls.sample(m));
        assert.ok(defender.shield);
      }
    }
  }
});

test('turning to shield, breaking contact, and a stoppage restore balance',()=>{
  const {m,carrier,defender,cpu}=drill();
  cpu.shield=true;
  run(m,90,press);
  assert.equal(m.ball.owner,carrier.id);
  assert.equal(carrier.balance,1);
  assert.ok(m.ball.z>carrier.z && carrier.z>defender.z);
  const retreat=drill();
  run(retreat.m,30,press);
  assert.ok(retreat.carrier.balance<.6);
  run(retreat.m,72,{z:-1,...press});
  assert.equal(retreat.carrier.balance,1);
  assert.equal(retreat.carrier.duelPose,'');
  const stop=drill();
  run(stop.m,26,press);
  stop.m.rules.restart('free',0);
  stop.m.step();
  assert.equal(stop.carrier.balance,1);
  assert.equal(stop.carrier.duelTime,0);
  assert.equal(stop.defender.duelPose,'');
});

test('two defenders cannot stack contact damage and tired challengers have less leverage',()=>{
  function after(double,tired) {
    const {m,carrier,defender}=drill();
    const extra=m.players[7];
    if (double) {
      Object.assign(extra,{x:0,z:.86,angle:0,rating:80});
      m.ai.input=p=>p===extra?press:{};
    }
    if (tired) Object.assign(defender,{stamina:.15,sprintEnergy:0});
    run(m,26,press);
    return carrier.balance;
  }
  const alone=after(false,false);
  assert.equal(after(true,false),alone);
  assert.ok(after(false,true)>alone);
});
