'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/ai.js');

// Small, deterministic situations that are independent of physics and referee decisions.
function situation(level=3) {
  const players = Array.from({length:22}, (_, id) => {
    const team = id<11 ? 0 : 1, slot = id%11, dir = team ? -1 : 1;
    const x = dir*[-49,-25,-25,-25,-25,-10,-10,-10,-3,-3,-3][slot];
    const z = dir*[0,-24,-8,8,24,-16,0,16,-20,0,20][slot];
    return {id,team,slot,x,z,rating:78,angle:team?Math.PI:0,baseX:x,baseZ:z,vx:0,vz:0,stamina:1,cooldown:0,
      role:slot===0?'GK':slot<5?'DF':slot<8?'MF':'FW'};
  });
  const m = {
    players, phase:'play', time:0, level, selected:9, score:[0,0], clock:0,
    rng:()=>.94, dir:side=>side ? -1 : 1, rules:{line:side=>side ? -40 : 40},
    ball:{owner:20,last:20,x:3,z:0,y:.11,vx:0,vy:0,vz:0,target:null}
  };
  m.ai = new FL.AI(m);
  return m;
}

test('each higher level reacts sooner and aims a close finish more precisely',()=>{
  let delay=Infinity, error=Infinity;
  for(let level=1;level<=5;level++){
    const m=situation(level), striker=m.players[20];
    m.ball.x=striker.x=-42;
    let command;
    for(let tick=0;tick<60;tick++){
      m.time=tick/60;
      m.ai.update();
      command=m.ai.input(striker);
      if(command.action) break;
    }
    assert.equal(command.action,'shoot');
    assert.ok(m.time<delay);
    delay=m.time;
    const target=striker.z+command.aimZ*(-52.5-striker.x)/command.aimX;
    const miss=Math.abs(target-2.95);
    assert.ok(miss<error);
    error=miss;
    assert.ok(command.power>0 && command.power<=1 && command.lift>=0 && command.lift<=1);
    m.time+=1/60;
    m.ai.update();
    assert.equal(m.ai.input(striker).action,null,'do not repeat a one-shot command');
  }
});

test('an advanced striker can chip a rushing keeper but shoots when the keeper stays back',()=>{
  for (const level of [3,5]) for (const rush of [false,true]) {
    const m=situation(level), striker=m.players[20], keeper=m.players[0];
    m.ball.x=striker.x=-43;
    keeper.x=rush ? -45 : -51;
    m.ai.update();
    m.time=.3;
    m.ai.update();
    const cmd=m.ai.input(striker);
    assert.equal(cmd.action,level===5 && rush ? 'chip' : 'shoot');
    assert.ok(cmd.aimX<0);
  }
});

test('AI restarts wait for the taker and respect indirect delivery',()=>{
  const m=situation();
  m.phase='restart';
  for(const [kind,x,z] of [['kickoff',0,0],['throw',1,34],['free',-31,0],['penalty',-41.5,0],
    ['corner',-52.5,34],['indirect',-42,3],['goalKick',46,2],['drop',0,3]]) {
    const p=m.players[kind==='goalKick'?11:20];
    Object.assign(p,{x,z});
    m.restart={team:1,kind,x,z,taker:p.id,elapsed:0};
    assert.equal(m.ai.input(p).action,null);
    m.restart.elapsed=2;
    const cmd=m.ai.input(p);
    assert.equal(m.ai.input(m.players[13]).action,null);
    if(kind==='penalty' || kind==='free') assert.equal(cmd.action,'shoot');
    else assert.ok(['long','short'].includes(cmd.action));
    assert.ok(Math.abs(Math.hypot(cmd.aimX,cmd.aimZ)-1)<1e-8);
    if(cmd.target!=null) assert.equal(m.players[cmd.target].team,1);
  }
});

test('home teammate responds to calls and runners sprint up to the offside line',()=>{
  const m=situation();
  m.ball.owner=6;
  m.caller=m.selected;
  m.callUntil=1.5;
  m.runner=8;
  m.runUntil=2;
  m.ai.update();
  const run=m.ai.input(m.players[8]);
  assert.ok(run.sprint && run.x>0);
  m.time=.3;
  m.players[8].x=41;
  m.ai.update();
  assert.ok(m.ai.input(m.players[8]).x<0);
  assert.equal(m.ai.input(m.players[6]).target,m.selected);
});

test('a receiver runs to meet a moving ball and ignores dismissed players',()=>{
  const m=situation();
  Object.assign(m.ball,{x:0,z:0,owner:null,target:20,vx:-14,vy:5,y:1});
  m.players[20].x=-5;
  m.players[19].red=true;
  m.ai.update();
  const run=m.ai.input(m.players[20]);
  assert.ok(run.sprint && run.x<0);
  assert.equal(m.ai.input(m.players[19]).action,null);
  for(const p of m.players) {
    const move=m.ai.input(p);
    assert.ok(Math.hypot(move.x,move.z)<=1+1e-8);
  }
});

test('keepers sweep loose balls and never distribute to offside or dismissed receivers',()=>{
  const m=situation();
  Object.assign(m.ball,{x:43,z:1,owner:null,vx:3,vz:1});
  m.ai.update();
  const keeper=m.players[11];
  const run=m.ai.input(keeper);
  assert.ok(run.x<0 && run.sprint);
  m.ball.owner=keeper.id;
  m.ball.x=keeper.x;
  keeper.held=true;
  for(const p of m.players.slice(12)) p.red=true;
  Object.assign(m.players[14],{x:-46,z:0,red:false});
  Object.assign(m.players[15],{x:24,z:8,red:false});
  m.ai.update();
  m.time=1.2;
  m.ai.update();
  const distribution=m.ai.input(keeper);
  assert.equal(distribution.target,15);
  assert.equal(distribution.action,'long');
});

test('the nearest defender challenges while another covers and teammates track runners',()=>{
  const m=situation(5);
  const carrier=m.players[9];
  carrier.x=0;
  Object.assign(m.ball,{owner:9,x:0,z:0});
  Object.assign(m.players[20],{x:1.4,z:0});
  Object.assign(m.players[17],{x:7,z:4});
  Object.assign(m.players[8],{x:24,z:-6});
  m.ai.update();
  assert.equal(m.ai.input(m.players[20]).action,'tackle');
  const support=m.ai.input(m.players[17]);
  assert.equal(support.action,null);
  assert.ok(support.x<0 && support.z<0);
  const marker=m.ai.input(m.players[14]);
  assert.ok(marker.x>0 && marker.z>0);
  carrier.held=true;
  m.time+=.2;
  m.ai.update();
  assert.equal(m.ai.input(m.players[20]).action,null);
});

test('a midfield playmaker weights a through ball to a runner and lofts it over a screen',()=>{
  for(const blocked of [false,true]){
    const m=situation(5);
    const passer=m.players[17], runner=m.players[20];
    for(const p of m.players) p.red=![0,4,11,17,20].includes(p.id);
    Object.assign(m.players[4],{x:-8,z:blocked?0:9});
    Object.assign(passer,{x:0,z:0});
    Object.assign(runner,{x:-22,z:0,vx:-5});
    Object.assign(m.ball,{owner:17,last:17,x:0});
    m.ai.update();
    m.time=2;
    m.ai.update();
    const cmd=m.ai.input(passer);
    assert.equal(cmd.target,runner.id);
    assert.equal(cmd.action,blocked?'lob':'through');
  }
});

test('a tightly marked carrier can attempt a skill when there is no teammate in range',()=>{
  for(const [roll,expected] of [[.01,'skill'],[.5,'roll'],[.96,'feint']]){
    const m=situation(5);
    for(const p of m.players) p.red=![0,4,11,20].includes(p.id);
    const draws=[.1,roll];
    m.rng=()=>draws.shift() ?? .5;
    Object.assign(m.players[4],{x:0,z:1});
    m.ai.update();
    m.time=.15;
    m.ai.update();
    const cmd=m.ai.input(m.players[20]);
    assert.equal(cmd.action,expected);
    assert.ok(cmd.z<0);
  }
});

test('keepers close down a central breakaway in either half',()=>{
  for(const dir of [-1,1]){
    const m=situation(5), keeper=m.players[11], striker=m.players[9];
    m.dir=side=>side ? dir : -dir;
    Object.assign(keeper,{x:-50*dir,z:0});
    Object.assign(striker,{x:-44*dir,z:1});
    Object.assign(m.ball,{x:striker.x,z:striker.z,owner:striker.id});
    m.ai.update();
    const rush=m.ai.input(keeper);
    assert.ok(rush.x*dir>0 && rush.z>0 && rush.sprint);
    striker.x=m.ball.x=-49*dir;
    m.time=.2;
    m.ai.update();
    assert.equal(m.ai.input(keeper).action,'tackle');
  }
});

// Keep the same overall, opposition, tactics and RNG. Change one skill at a time.
test('vision reveals a run beyond the shorter passing options',()=>{
  for(const vision of [40,95]) {
    const m=situation(), passer=m.players[17], runner=m.players[20];
    for(const p of m.players) p.red=![0,11,17,20].includes(p.id);
    Object.assign(passer,{x:0,attributes:{vision}});
    Object.assign(runner,{x:-27,vx:-5});
    Object.assign(m.ball,{owner:17,last:17,x:0});
    m.ai.update();
    m.time=2;
    m.ai.update();
    const cmd=m.ai.input(passer);
    if(vision===95) {
      assert.equal(cmd.target,runner.id);
      assert.equal(cmd.action,'lob');
    } else assert.equal(cmd.target,undefined);
  }
});

test('positioning lets a runner stay closer to the last defender without running offside',()=>{
  const m=situation(), striker=m.players[20];
  m.players[17].x=-29;
  Object.assign(m.ball,{owner:17,last:17,x:-29});
  for(const positioning of [25,95]) {
    striker.attributes={positioning};
    striker.x=-39;
    m.time++;
    m.ai.update();
    assert.equal(m.ai.input(striker).x<0,positioning===95);
    striker.x=-40;
    m.time++;
    m.ai.update();
    assert.ok(m.ai.input(striker).x>0);
  }
});

test('reactions affect first-time decisions while long shots affect shooting distance',()=>{
  function attempt(attributes,x,time) {
    const m=situation(), p=m.players[20];
    for(const q of m.players) q.red=![0,11,20].includes(q.id);
    p.attributes=attributes;
    p.x=m.ball.x=x;
    m.ai.update();
    m.time=time;
    m.ai.update();
    return m.ai.input(p).action;
  }
  assert.equal(attempt({reactions:95},-42,.2),'shoot');
  assert.notEqual(attempt({reactions:30},-42,.2),'shoot');
  assert.equal(attempt({reactions:30},-42,.3),'shoot');
  assert.equal(attempt({longShots:95},-34,2),'shoot');
  assert.notEqual(attempt({longShots:30},-34,2),'shoot');
});

test('a more aware centre-back tracks a runner before they enter the passing lane',()=>{
  for(const defensiveAwareness of [25,95]) {
    const m=situation(), marker=m.players[13];
    for(const p of m.players) p.red=![0,8,9,11,13,20].includes(p.id);
    Object.assign(marker,{x:16,z:6.2,attributes:{defensiveAwareness}});
    Object.assign(m.players[8],{x:16,z:19,vz:2});
    m.players[9].x=0;
    Object.assign(m.ball,{owner:9,last:9,x:0});
    m.ai.update();
    assert.equal(m.ai.input(marker).z>.5,defensiveAwareness===95);
  }
});

test('the better interceptor steps forward to a loose pass and the other defender covers',()=>{
  for(const first of [13,14]) {
    const m=situation();
    for(const p of m.players) p.red=![0,9,11,13,14].includes(p.id);
    for(const id of [13,14]) {
      Object.assign(m.players[id],{x:8,z:id===13 ? 4 : -4,attributes:{interceptions:id===first ? 95 : 35}});
    }
    Object.assign(m.ball,{x:0,vx:9,last:9,owner:null});
    m.ai.update();
    for(const id of [13,14]) assert.equal(m.ai.input(m.players[id]).x<0,id===first);
  }
});

test('aggression changes willingness to tackle without overriding protection of a held ball',()=>{
  for(const aggression of [25,95]) {
    const m=situation(), defender=m.players[20], owner=m.players[9];
    m.rng=()=>.7;
    Object.assign(defender,{x:1.4,attributes:{aggression}});
    owner.x=0;
    Object.assign(m.ball,{owner:9,last:9,x:0});
    m.ai.update();
    assert.equal(m.ai.input(defender).action==='tackle',aggression===95);
    owner.held=true;
    m.time=1;
    m.ai.update();
    assert.equal(m.ai.input(defender).action,null);
  }
});

test('the keeper chooses a distribution distance they can reach from hand or a goal kick',()=>{
  for(const kicking of [35,95]) {
    const m=situation(), keeper=m.players[11];
    for(const p of m.players) p.red=![0,11,13,17].includes(p.id);
    keeper.attributes={kicking};
    keeper.held=true;
    Object.assign(m.players[13],{x:keeper.x-20,z:0});
    Object.assign(m.players[17],{x:keeper.x-48,z:0});
    Object.assign(m.ball,{owner:11,last:11,x:keeper.x});
    m.ai.update();
    m.time=1.2;
    m.ai.update();
    assert.equal(m.ai.input(keeper).target,kicking===95 ? 17 : 13);
    keeper.held=false;
    m.players[17].x=keeper.x-33;
    m.phase='restart';
    m.restart={team:1,kind:'goalKick',taker:keeper.id,elapsed:2};
    assert.equal(m.ai.input(keeper).target,kicking===95 ? 17 : 13);
  }
});
