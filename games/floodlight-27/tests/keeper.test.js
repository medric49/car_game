'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const file of ['teams','rules','ai','match']) require('../play/'+file+'.js');

// Put a live ball in the home half after kick-off. Each test uses the actual
// referee, AI, player movement and ball integrator at 60 physics ticks/s.
function fixture(half=1) {
  const [home,away] = FL.teams;
  const m = new FL.Match({home,away,minutes:3,seed:334});
  m.step({action:'short'});
  m.half = half;
  m.clock = half===1 ? 10 : 2701;
  m.resetFormation();
  m.rules.clear();
  Object.assign(m.ball,{x:-42*m.dir(0),z:3,y:.11,vx:0,vy:0,vz:0,owner:null,last:20,target:null});
  return m;
}
function repeat(m,ticks,input={}) {
  for (let i=0;i<ticks;i++) m.step(input);
}
function caught() {
  const m = fixture(), p = m.keeper.player;
  Object.assign(m.ball,{x:p.x+.26,y:.8,z:p.z,vx:-11});
  m.step();
  assert.equal(m.ball.owner,p.id);
  assert.ok(p.held);
  return m;
}

test('keeper lock, movement, automatic positioning and returning to an outfielder',()=>{
  for (const half of [1,2]) {
    const m = fixture(half), p = m.keeper.player;
    m.step({keeperToggle:true});
    assert.equal(m.selected,p.id);
    assert.equal(m.keeper.mode,'lock');
    repeat(m,40,{z:-1,sprint:true});
    assert.ok(p.z < -3);
    const oldZ=p.z;
    repeat(m,40,{keeperAuto:true});
    assert.ok(p.z > oldZ);
    m.step({action:'switch'});
    assert.ok(!m.keeper.locked);
    assert.notEqual(m.selected,p.id);
  }
});

test('secondary stick positioning, far post cover and rush do not take over the outfielder',()=>{
  const m = fixture(), p = m.keeper.player;
  repeat(m,20,{keeperMove:true,keeperZ:1});
  assert.ok(p.z>1);
  assert.equal(m.keeper.mode,'move');
  repeat(m,60,{keeperCover:true});
  assert.ok(p.z<0);
  const gap = Math.hypot(p.x-m.ball.x,p.z-m.ball.z);
  repeat(m,32,{keeperRush:true});
  assert.ok(Math.hypot(p.x-m.ball.x,p.z-m.ball.z)<gap-2);
  assert.equal(m.keeper.mode,'rush');
  assert.notEqual(m.selected,p.id);
  m.step();
  assert.equal(m.keeper.mode,'auto');
});

test('a rush can smother an exposed touch inside the area, never outside',()=>{
  for (const x of [-44,-33]) {
    const m=fixture(), p=m.keeper.player, attacker=m.players[20];
    Object.assign(p,{x,z:3,angle:0});
    Object.assign(attacker,{x:x+1.32,z:3,angle:Math.PI,cooldown:.3});
    Object.assign(m.ball,{x:x+.78,z:3,owner:attacker.id});
    m.step({keeperRush:true});
    assert.equal(p.held,x===-44);
    if (p.held) {
      assert.equal(p.action,'smother');
      assert.equal(m.ball.y,.4);
      repeat(m,49);
      assert.ok(p.held);
      assert.equal(m.ball.y,1.23);
    }
  }
});

test('keeper lock leaves a shot beyond standing reach for the player to save manually',()=>{
  for (const half of [1,2]) for (const locked of [false,true]) {
    const m=fixture(half), p=m.keeper.player;
    Object.assign(m.ball,{x:p.x+.4*m.dir(0),z:1.3,y:1,vx:-12*m.dir(0)});
    m.step({keeperToggle:locked});
    assert.equal(m.ball.last,locked ? 20 : p.id);
    assert.equal(p.action==='dive',!locked);
    assert.equal(m.ball.vx*m.dir(0)<0,locked);
  }
});

test('manual dive saves on the chosen side while diving away leaves an open net',()=>{
  for (const half of [1,2]) for (const side of [-1,1]) {
    const m=fixture(half), p=m.keeper.player;
    Object.assign(m.ball,{x:p.x+m.dir(0)*7.3,y:1.2,z:2.45,vx:-m.dir(0)*26,vy:1});
    m.step({keeperToggle:true,keeperDive:true,keeperZ:side});
    assert.equal(p.action,'dive');
    repeat(m,28,{keeperZ:-side});
    assert.equal(Math.sign(p.z),side);
    if (side>0) {
      assert.equal(m.ball.last,p.id);
      assert.ok(m.ball.vx*m.dir(0)>0);
      assert.equal(m.score[1],0);
    } else assert.equal(m.score[1],1);
  }
});

test('a punch clears a low cross that can otherwise be caught',()=>{
  for (const punch of [true,false]) {
    const m=fixture(), p=m.keeper.player;
    Object.assign(m.ball,{x:p.x+.75,y:1.48,z:p.z+.3,vx:-3,vz:-9});
    m.step({keeperToggle:true,keeperPunch:punch,keeperCatch:!punch});
    assert.equal(p.held,!punch);
    assert.equal(m.ball.last,p.id);
    if (punch) assert.ok(m.ball.vx>10 && m.ball.vy>0);
  }
});

test('a pre-kick right-stick flick commits the penalty dive even after release',()=>{
  for(const side of [-1,1]){
    const m=fixture();
    m.rules.restart('penalty',1);
    m.step({keeperZ:side,keeperDive:true});
    for(let i=0;m.restart && i<120;i++)m.step();
    assert.equal(m.penalty.saveSide,side);
    repeat(m,8,{keeperZ:-side});
    assert.equal(m.keeper.player.action,'dive');
    assert.equal(Math.sign(m.keeper.player.z),side);
  }
});

test('held ball distribution uses real throws and punts, driven variants travel faster',()=>{
  const kick=(action,driven=false)=>{
    const m=caught(), p=m.keeper.player;
    Object.assign(m.players[2],{x:p.x+12,z:p.z+2});
    m.step({action,target:2,power:.6,driven});
    assert.equal(m.ball.owner,null);
    assert.equal(m.ball.last,p.id);
    assert.ok(!p.held);
    assert.equal(m.stats[0].shots,0);
    return {pose:p.action,speed:Math.hypot(m.ball.vx,m.ball.vz),height:m.ball.y};
  };
  assert.equal(kick('short').pose,'bowl');
  assert.equal(kick('through').pose,'hurl');
  assert.ok(kick('through').height>1.4);
  assert.equal(kick('shoot').pose,'punt');
  assert.equal(kick('long').pose,'punt');
  for (const action of ['short','long']) assert.ok(kick(action,true).speed>kick(action).speed);
});

test('a held charge postpones automatic distribution, and a keeper lock survives a punt',()=>{
  const m=caught(), p=m.keeper.player;
  repeat(m,165,{charging:true});
  assert.equal(m.ball.owner,p.id);
  m.step({keeperToggle:true,action:'long',power:1});
  assert.equal(m.ball.last,p.id);
  assert.equal(m.selected,p.id);
  assert.equal(m.keeper.mode,'lock');
  assert.ok(m.ball.vy>4);
});

test('cannot re-handle after dropping the ball, receiving a back-pass, or leaving the area',()=>{
  const m=caught(), p=m.keeper.player;
  m.step({action:'drop'});
  assert.ok(!p.held);
  assert.equal(m.ball.owner,p.id);
  assert.equal(m.ball.y,.11);
  m.step({keeperCatch:true});
  assert.ok(!p.held);
  m.rules.backPass=m.players[2];
  m.step({keeperCatch:true});
  assert.ok(!p.held);
  m.rules.backPass=null;
  m.ball.x=p.x=-30;
  m.step({keeperCatch:true});
  assert.ok(!p.held);
  m.ball.x=p.x=-45;
  m.step({keeperCatch:true});
  assert.ok(p.held);
});

test('a manually controlled keeper remains subject to the eight-second rule',()=>{
  const m=caught();
  m.step({keeperToggle:true});
  repeat(m,483);
  assert.equal(m.restart?.kind,'corner');
  assert.equal(m.restart.team,1);
  assert.equal(m.keeper.mode,'auto');
});

require('../play/input.js');

function keyboard(m,layout='wasd',scheme='classic') {
  const keys=new FL.Keymap(null);
  keys.select(layout,scheme);
  const controls=new FL.Controls(keys);
  const press=id=>controls.press(keys.keys[id],m);
  const release=id=>controls.release(keys.keys[id],m);
  function tick(count=1,basis={x:0,z:-1}){
    for(let i=0;i<count;i++)m.step(controls.sample(m,basis));
  }
  function tap(id){press(id);release(id);tick();}
  return {keys,controls,tick,press,release,tap};
}

test('remapped keeper commands reach the match under all four keyboard and controller combinations',()=>{
  for (const layout of ['wasd','arrows']) for (const scheme of ['classic','alternate']) {
    const m=fixture(), p=m.keeper.player;
    const {keys,controls,tick,press,release,tap}=keyboard(m,layout,scheme);
    assert.ok(keys.assign('l3','Numpad7'));
    controls.press('Numpad7',m);
    controls.release('Numpad7',m);
    tick();
    assert.equal(m.selected,p.id);
    assert.ok(m.keeper.locked);
    press('down');press('r2');
    tick(20);
    assert.ok(p.z>1.3);
    release('down');release('r2');
    press('rUp');
    tick(2);
    assert.equal(p.action,'dive');
    assert.equal(p.side,-1);
    tick(60);
    assert.notEqual(p.action,'dive','holding a stick should not repeat a dive');
    release('rUp');
    tap('l3');
    assert.ok(!m.keeper.locked);
    assert.notEqual(m.selected,p.id);
  }
});

test('keeper attack buttons in both presets play a driven distribution or drop the ball',()=>{
  for (const scheme of ['classic','alternate']) for (const id of ['cross','circle','square','triangle']) {
    const m=caught(), p=m.keeper.player, {press,release,tick}=keyboard(m,'wasd',scheme);
    press('r1');press(id);
    tick(8);
    release(id);release('r1');
    tick();
    assert.ok(!p.held);
    if (id==='triangle') {
      assert.equal(m.ball.owner,p.id);
      assert.equal(m.ball.y,.11);
    } else {
      assert.equal(m.ball.last,p.id);
      assert.equal(m.ball.owner,null);
      assert.equal(m.stats[0].shots,0);
      if (id==='cross') assert.ok(['bowl','hurl'].includes(p.action));
      else assert.equal(p.action,'punt');
    }
  }
});

test('keeper defensive face buttons follow the chosen scheme',()=>{
  for (const scheme of ['classic','alternate']) for (const punch of [true,false]) {
    const m=fixture(), p=m.keeper.player, {tap}=keyboard(m,'arrows',scheme);
    tap('l3');
    Object.assign(m.ball,{x:p.x+.65,y:.76,z:p.z+.3,vx:-5});
    tap(punch===(scheme==='classic')?'circle':'square');
    if (punch) {
      assert.ok(p.punch);
      assert.ok(!p.held);
      assert.equal(m.ball.last,p.id);
    } else assert.ok(p.held);
  }
});

test('R3 and the secondary stick reposition the keeper without stealing the starting defender',()=>{
  const m=fixture(), p=m.keeper.player, {press,release,tick}=keyboard(m);
  press('r3');press('rLeft');
  tick(22,{x:1,z:0});
  assert.equal(m.keeper.mode,'move');
  assert.ok(p.z < -1);
  assert.notEqual(m.selected,p.id);
  assert.notEqual(p.action,'dive');
  release('r3');release('rLeft');
  tick();
  press('triangle');
  tick(10);
  assert.equal(m.keeper.mode,'rush');
  release('triangle');tick();press('triangle');tick();
  assert.equal(m.keeper.mode,'move','double press calls the keeper to the middle');
});

test('R1 can pick up a legally controlled ball but cannot undo dropping the ball',()=>{
  const m=fixture(), p=m.keeper.player, {tap}=keyboard(m);
  m.ball.x=p.x+.3;
  m.ball.z=p.z;
  m.control(p);
  tap('r1');
  assert.equal(m.ball.owner,p.id);
  assert.ok(p.held);
  tap('triangle');tap('r1');
  assert.ok(!p.held);
  assert.equal(m.ball.owner,p.id);
});

test('keeper jockey maintains orientation and trades speed for fine positioning',()=>{
  const speed=jockey=>{
    const m=fixture(), p=m.keeper.player;
    m.step({keeperToggle:true});
    repeat(m,25,{z:-1,jockey});
    assert.ok(Math.abs(p.angle-Math.atan2(m.ball.z-p.z,m.ball.x-p.x))<.05);
    return Math.abs(p.vz);
  };
  assert.ok(speed(true)<speed(false));
});

test('open-play dives respect diagonal stick vectors from rotated camera angles',()=>{
  const m=fixture(), p=m.keeper.player;
  const {x,z}=p;
  m.step({keeperToggle:true,keeperX:.8,keeperZ:-.6,keeperDive:true});
  repeat(m,14,{keeperX:-.8,keeperZ:.6});
  assert.ok(p.x>x+.9 && p.z<z-.65);
  assert.ok(Math.abs((p.z-z)/(p.x-x)+.75)<.001);
});

test('keeper lock follows an emergency goalkeeper after a red card',()=>{
  const m=fixture(), dismissed=m.keeper.player;
  m.step({keeperToggle:true});
  m.rules.pending.push({player:dismissed,red:true});
  m.rules.restart('penalty',1);
  const standIn=m.keeper.player;
  assert.ok(dismissed.red);
  assert.notEqual(standIn.id,dismissed.id);
  assert.equal(m.selected,standIn.id);
  repeat(m,80,{keeperZ:-1});
  assert.ok(m.keeper.locked);
  assert.equal(m.selected,standIn.id);
  assert.equal(standIn.action,'dive');
  assert.ok(standIn.z<0);
});

// Keep the same keeper, overall rating and shot. Only vary the named attribute.
function save(attributes,offset,age=.5,speed=27) {
  const m=fixture(), p=m.keeper.player;
  p.attributes={...p.attributes,...attributes};
  m.rng=()=>.5;
  m.time=1;
  m.releasedAt=m.time-age;
  Object.assign(m.ball,{x:p.x,z:p.z+offset,y:1,vx:-speed});
  const touched=m.keeper.contact(p);
  return touched ? p.held?'caught':'parried' : 'missed';
}

test('diving affects both automatic reach and the ground covered in a committed manual dive',()=>{
  assert.equal(save({diving:30},1.75),'missed');
  assert.equal(save({diving:95},1.75),'parried');
  function dive(diving) {
    const m=fixture(), p=m.keeper.player;
    p.attributes={...p.attributes,diving};
    m.step({keeperToggle:true,keeperDive:true,keeperZ:1});
    repeat(m,12);
    return p.z;
  }
  assert.ok(dive(95)>dive(30)+.25);
});

test('handling decides whether a hard central shot sticks or spills loose',()=>{
  assert.equal(save({handling:35},.45),'parried');
  assert.equal(save({handling:95},.45),'caught');
  assert.equal(save({handling:95},.45,.5,34),'parried');
});

test('reflexes affect point-blank saves and when a keeper starts moving to a strike',()=>{
  assert.equal(save({diving:75,reflexes:30},1.65,.05),'missed');
  assert.equal(save({diving:75,reflexes:95},1.65,.05),'parried');
  assert.equal(save({diving:75,reflexes:30},1.65,.4),'parried');
  for(const reflexes of [30,95]) {
    const m=fixture(), p=m.keeper.player;
    p.attributes={...p.attributes,reflexes};
    Object.assign(m.ball,{x:-33,z:2,vx:-25});
    m.ai.update();
    m.time+=.17;
    m.ai.update();
    assert.equal(m.ai.input(p).z>0,reflexes===95);
    m.time+=.15;
    m.ai.update();
    assert.ok(m.ai.input(p).z>0);
  }
});

test('goalkeeper positioning narrows the angle before a shot from either end',()=>{
  for(const half of [1,2]) for(const gkPositioning of [30,95]) {
    const m=fixture(half), p=m.keeper.player, d=m.dir(0);
    Object.assign(p,{x:-50*d,z:0,attributes:{...p.attributes,gkPositioning}});
    Object.assign(m.players[20],{x:-32.5*d,z:12*d});
    Object.assign(m.ball,{owner:20,x:-32.5*d,z:12*d});
    m.ai.update();
    const cmd=m.ai.input(p);
    assert.ok(cmd.z*d>0,'cover the near post');
    assert.equal(cmd.x*d>0,gkPositioning===95);
  }
});

test('kicking adds range to a punt without powering up throws',()=>{
  function speed(kicking,action) {
    const m=caught(), p=m.keeper.player;
    p.attributes={...p.attributes,kicking};
    m.rng=()=>.5;
    Object.assign(m.players[2],{x:p.x+25,z:p.z});
    m.step({action,target:2,power:.7});
    return Math.hypot(m.ball.vx,m.ball.vz);
  }
  assert.ok(speed(95,'long')>speed(35,'long')*1.1);
  assert.equal(speed(95,'short'),speed(35,'short'));
});

test('a visiting penalty keeper dives once and stays committed on both correct and wrong guesses',()=>{
  for (const half of [1,2]) for (const correct of [false,true]) {
    const m=fixture(half), keeper=m.players[11], d=m.dir(0);
    m.rules.restart('penalty',0);
    m.rng=()=>correct?.4:.9;
    m.step({action:'shoot',aimX:d,aimZ:.24*d,power:.65,lift:.4});
    const direction=m.penalty.saveSide;
    assert.equal(direction,correct?d:-d);
    repeat(m,10);
    assert.equal(keeper.action,'dive');
    assert.ok(keeper.z*direction>.75);
    const before=keeper.anim;
    repeat(m,6);
    assert.ok(keeper.anim<before && keeper.z*direction>1.2);
    for(let i=0;i<20 && m.phase==='play' && m.ball.last!==keeper.id;i++) m.step();
    if(correct) assert.equal(m.ball.last,keeper.id);
    else assert.equal(m.phase,'goal');
    assert.equal(keeper.action,'dive');
  }
});
