'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
for (const file of ['teams','rules','ai','match','input']) require('../play/'+file+'.js');

const sprint={x:1,sprint:true};
function match(minutes=5) {
  const [home,away]=FL.teams;
  return new FL.Match({home,away,minutes,seed:518});
}
function run(m,p,frames,command=sprint) {
  for (let i=0;i<frames;i++) {
    m.time+=1/60;
    m.move(p,command);
  }
}

test('all 22 players have independent match stamina and sprint reserves',()=>{
  const m=match();
  for (const p of m.players) {
    assert.equal(p.stamina,1);
    assert.equal(p.sprintEnergy,1);
    assert.ok(!p.sprinting && !p.exhausted);
    run(m,p,60);
    assert.ok(p.sprinting && !p.exhausted);
    assert.ok(p.sprintEnergy>.8 && p.sprintEnergy<.85);
    assert.ok(p.stamina<1 && p.stamina>.99);
  }
  const before=m.players[1].sprintEnergy;
  run(m,m.players[0],60,{});
  assert.ok(m.players[0].sprintEnergy>before);
  assert.equal(m.players[1].sprintEnergy,before);
});

test('spending the last fraction of a sprint tick costs less stamina than a full tick and more than a jog',()=>{
  const m=match(),full=m.players[9],partial={...full,sprintEnergy:.0001},jogger={...full};
  run(m,full,1);
  run(m,partial,1);
  run(m,jogger,1,{x:1});
  assert.equal(partial.sprintEnergy,0);
  assert.ok(partial.exhausted);
  assert.ok(full.stamina<partial.stamina);
  assert.ok(partial.stamina<jogger.stamina);
});

test('repeated sprints leave a larger stamina deficit than jogging after full reserve recovery',()=>{
  const m=match(),runner=m.players[9],jogger={...runner};
  let deficit=0;
  for (let i=0;i<3;i++) {
    run(m,runner,120);
    run(m,jogger,120,{x:1});
    assert.ok(runner.sprintEnergy<1);
    run(m,runner,180,{});
    run(m,jogger,180,{});
    assert.equal(runner.sprintEnergy,1);
    assert.ok(jogger.stamina-runner.stamina>deficit);
    deficit=jogger.stamina-runner.stamina;
  }
});

test('holding sprint with an empty reserve costs only jogging stamina',()=>{
  const m=match(),runner=m.players[9];
  run(m,runner,420);
  assert.ok(runner.exhausted);
  const jogger={...runner};
  run(m,runner,60);
  run(m,jogger,60,{x:1});
  assert.equal(runner.sprintEnergy,0);
  assert.equal(runner.stamina,jogger.stamina);
});

test('a sustained keyboard sprint tapers to a jog, without pulsing back to sprint',()=>{
  const m=match(),p=m.players[9],controls=new FL.Controls();
  m.step({action:'short'});
  controls.press('KeyD',m);
  controls.press('KeyP',m);
  let frames=0;
  while (!p.exhausted && frames<420) {
    run(m,p,1,controls.sample(m));
    frames++;
  }
  assert.ok(frames>=300 && frames<=420);
  assert.ok(p.exhausted && !p.sprinting);
  assert.equal(p.sprintEnergy,0);
  const top=p.vx;
  run(m,p,20,controls.sample(m));
  const midway=p.vx;
  run(m,p,30,controls.sample(m));
  assert.ok(top>midway+.5 && midway>p.vx+.5 && p.vx<top*.74);
  for (let i=0;i<240;i++) {
    const old=p.vx;
    run(m,p,1,controls.sample(m));
    assert.ok(p.vx<=old && !p.sprinting && p.sprintEnergy===0);
  }
  controls.release('KeyP',m);
  run(m,p,60,controls.sample(m));
  assert.ok(p.exhausted && p.sprintEnergy>0);
  run(m,p,90,controls.sample(m));
  assert.ok(!p.exhausted && p.sprintEnergy>.32);
  controls.press('KeyP',m);
  run(m,p,20,controls.sample(m));
  assert.ok(p.sprinting && p.vx>midway);
});

test('recovery respects effort and does not restore long-term endurance',()=>{
  const m=match(),[standing,jogging,shielding]=m.players;
  for(const p of [standing,jogging,shielding]) {
    p.attributes.stamina=75; // Same endurance, different effort during recovery.
    run(m,p,375);
  }
  const before=standing.stamina;
  run(m,standing,120,{sprint:true});
  run(m,jogging,120,{x:1});
  m.ball.owner=shielding.id;
  run(m,shielding,120,{...sprint,shield:true});
  assert.ok(standing.sprintEnergy>jogging.sprintEnergy && jogging.sprintEnergy>0);
  assert.ok(shielding.sprintEnergy>0 && !shielding.sprinting);
  assert.equal(standing.stamina,before);
  assert.ok(jogging.stamina<before);
  run(m,standing,600,{});
  assert.equal(standing.sprintEnergy,1);
  assert.ok(!standing.sprinting && !standing.exhausted);
});

test('endurance scales with match length while the reserve drains in real seconds',()=>{
  const samples=[3,5,10].map(minutes=>{
    const m=match(minutes),[a,b]=m.players;
    a.attributes.stamina=b.attributes.stamina=75;
    run(m,a,minutes*30*60,{x:1});
    run(m,b,180);
    // Three seconds of sprinting costs 1.44 points of running effort plus
    // about half a point for the half-bar spent, scaled to a five-minute game.
    const sprintCost=(1-b.stamina)*100*minutes/5;
    assert.ok(sprintCost>1.9 && sprintCost<2);
    return [a.stamina,b.sprintEnergy];
  });
  for(const [stamina,energy] of samples) {
    assert.ok(Math.abs(stamina-.88)<1e-9);
    assert.ok(Math.abs(energy-.5)<.01);
  }
});

test('a burst adds the cost of its extra reserve once, even if boost stays pressed',()=>{
  const m=match(),runner=m.players[9];
  runner.attributes.stamina=75;
  const ordinary={...runner};
  m.ball.owner=runner.id;
  run(m,ordinary,30);
  run(m,runner,30,{...sprint,boost:true});
  const extraEnergy=ordinary.sprintEnergy-runner.sprintEnergy;
  assert.ok(extraEnergy>=.13 && extraEnergy<.14);
  // The existing burst costs 1.4 points, plus one point per full bar spent.
  const extraCost=(ordinary.stamina-runner.stamina)*100;
  assert.ok(Math.abs(extraCost-1.4-extraEnergy)<1e-9);
});

test('sprinting on the last of the match stamina cannot take either bar below zero',()=>{
  const m=match(3),p=m.players[9];
  p.stamina=.00001;
  run(m,p,360);
  assert.equal(p.stamina,0);
  assert.equal(p.sprintEnergy,0);
  run(m,p,300,{});
  assert.equal(p.stamina,0);
  assert.ok(p.sprintEnergy>0 && p.sprintEnergy<=1);
});

test('low endurance limits repeat sprints even with a full reserve',()=>{
  const m=match(),fresh=m.players[9],tired=m.players[20];
  tired.attributes={...fresh.attributes};
  tired.stamina=.1;
  run(m,fresh,270);
  run(m,tired,270);
  assert.ok(fresh.sprinting && !fresh.exhausted);
  assert.ok(tired.exhausted && tired.vx<fresh.vx);
  run(m,fresh,120);
  run(m,fresh,120,{});
  run(m,tired,120,{});
  assert.ok(tired.sprintEnergy<fresh.sprintEnergy);
});

test('exhausted dribblers cannot chain speed bursts until after recovery',()=>{
  const m=match(),p=m.players[9],command={...sprint,boost:true};
  m.ball.owner=p.id;
  run(m,p,1,command);
  assert.ok(p.boostUntil>m.time && p.sprintEnergy<.9);
  run(m,p,360,command);
  assert.ok(p.exhausted && p.boostUntil<=m.time);
  run(m,p,60,command);
  assert.ok(!p.sprinting && p.sprintEnergy===0 && p.boostUntil<=m.time);
  run(m,p,240,{});
  run(m,p,1,command);
  assert.ok(p.sprinting && p.boostUntil>m.time);
});

test('dead balls recharge the reserve, half-time restores some endurance and subs enter fresh',()=>{
  const m=match(),p=m.players[3];
  p.stamina=.5;
  run(m,p,380);
  const before=p.stamina;
  for (let i=0;i<60;i++) m.step();
  assert.ok(p.sprintEnergy>0 && p.sprintEnergy<1);
  assert.equal(p.stamina,before);
  m.rules.endHalf();
  m.advance();
  assert.ok(p.stamina>before && p.stamina<1);
  assert.equal(p.sprintEnergy,1);
  run(m,p,380);
  assert.ok(p.exhausted);
  assert.ok(m.substitute(0,p.id,1));
  assert.equal(p.stamina,1);
  assert.equal(p.sprintEnergy,1);
  assert.ok(!p.exhausted && !p.sprinting);
});
