'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/teams.js');
require('../play/rules.js');
require('../play/ai.js');
require('../play/match.js');

function game() {
  return new FL.Match({home:FL.teams[0], away:FL.teams[1], minutes:3});
}
function play() {
  const m = game();
  m.step({action:'short'});
  m.rules.touch(m.players[6]);
  Object.assign(m.ball,{owner:6,vx:0,vy:0,vz:0});
  return m;
}
function exit(m,x,z=0,y=.11) {
  m.prevBall = {...m.ball};
  Object.assign(m.ball,{x,z,y});
  return m.rules.out();
}

test('kickoff, penalty and free kick enforce formation, wall and distance in both directions',()=>{
  for (const team of [0,1]) {
    const m = game(), d = m.dir(team);
    const kickoff = m.rules.restart('kickoff',team);
    for (const p of m.players) {
      if (p.id === kickoff.taker) continue;
      assert.ok(p.x*m.dir(p.team) < 0);
      if (p.team !== team) assert.ok(Math.hypot(p.x,p.z) >= 9.15);
    }
    const r = m.rules.restart('penalty',team);
    assert.equal(r.x,41.5*d);
    for (const p of m.players) {
      if (p.id === r.taker) continue;
      if (p.role === 'GK' && p.team !== team) assert.equal(p.x,52.5*d);
      else {
        assert.ok(p.x*d < 36);
        assert.ok(Math.hypot(p.x-r.x,p.z) >= 9.15);
      }
    }
    m.rules.restart('free',team,d*30,3);
    const distances = m.players.filter(p=>p.team!==team).map(p=>Math.hypot(p.x-d*30,p.z-3));
    assert.ok(distances.every(v=>v>=9.15));
    assert.ok(distances.filter(v=>v<10).length >= 4);
  }
});

test('a free kick near the byline keeps defenders on the pitch and outside restricted areas',()=>{
  const m = game();
  for (const x of [-52,52]) {
    m.rules.restart('free',0,x,22);
    for (const p of m.players.filter(p=>p.team===1)) {
      assert.ok(Math.abs(p.x)<=52.5 && Math.abs(p.z)<=34);
      assert.ok(Math.hypot(p.x-x,p.z-22)>=9.15);
    }
  }
  for (const p of m.players) Object.assign(p,{x:-37,z:0});
  m.rules.restart('free',0,-38,0);
  for (const p of m.players.filter(p=>p.team===1)) {
    assert.ok(p.x>-36 || Math.abs(p.z)>20.16);
    assert.ok(Math.hypot(p.x+38,p.z)>=9.15);
  }
});

test('the whole ball must cross, with the height and width judged at line crossing',()=>{
  const m = play();
  assert.equal(exit(m,52.60),false);
  assert.equal(exit(m,52.9,4,3),true);
  assert.deepEqual(m.score,[1,0]);
  assert.equal(m.scorer,6);
  const stoppage = m.stoppage;
  m.advance();
  assert.equal(m.stoppage,stoppage);
  assert.equal(m.restart.team,1);
  const high = play();
  exit(high,52.62,0,2.4);
  assert.equal(high.restart.kind,'goalKick');
  const wide = play();
  exit(wide,52.62,3.6);
  assert.equal(wide.restart.kind,'goalKick');
});

test('swept exits use the first line crossed and the last touch, including keeper id zero',()=>{
  const m = play();
  Object.assign(m.ball,{x:-52.56,z:34.1,last:0});
  exit(m,-53,35);
  assert.equal(m.restart.kind,'throw');
  assert.equal(m.restart.team,1);
  assert.equal(m.restart.z,34);
  assert.equal(m.ball.y,1.96);
  assert.equal(m.ball.target,null);
  const other = play();
  Object.assign(other.ball,{x:-52.6,z:34,last:0});
  exit(other,-53,35);
  assert.equal(other.restart.kind,'corner');
  assert.equal(other.restart.team,1);
  assert.equal(other.stats[1].corners,1);
  const late = play();
  late.ball.z = 34.25;
  assert.ok(late.rules.foul(late.players[14],late.players[6]));
  assert.equal(late.restart.kind,'throw');
  assert.equal(late.stats[1].fouls,0);
});

test('direct goals respect throw-in, indirect and own-goal restrictions',()=>{
  for (const [kind,sign,result] of [['throw',1,'goalKick'],['indirect',1,'goalKick'],
    ['corner',1,'goal'],['free',1,'goal'],['free',-1,'corner'],['goalKick',-1,'corner']]) {
    const m = game(), r = m.rules.restart(kind,0,5,5);
    assert.ok(m.rules.kick(m.players[r.taker],'shoot'));
    Object.assign(m.ball,{x:sign*52,z:0,y:.2});
    exit(m,sign*53);
    assert.equal(m.restart?.kind || m.phase,result,kind);
  }
  const m = play();
  exit(m,-53);
  assert.deepEqual(m.score,[0,1]);
  assert.match(m.notice,/Own goal/);
});

test('offside is assessed at the pass and persists through deflections or a save',()=>{
  const m = play(), attacker = m.players[10];
  assert.equal(m.rules.line(0),33);
  attacker.x = 37;
  m.rules.kick(m.players[6],'through');
  attacker.x = 23;
  assert.ok(m.rules.touch(m.players[12],'deflect'));
  assert.ok(m.rules.touch(m.players[11],'save'));
  assert.equal(m.rules.touch(attacker),false);
  assert.equal(m.restart.kind,'indirect');
  assert.equal(m.restart.x,23);
  assert.equal(m.stats[0].offsides,1);
  assert.match(m.notice,/Offside/);
});

test('level at the pass, behind the ball, or a deliberate play by an opponent restores eligibility',()=>{
  for (const [x,ballX,intervention] of [[33,0,false],[36,40,false],[40,0,true]]) {
    const m = play(), attacker = m.players[10];
    attacker.x = x;
    m.ball.x = ballX;
    m.rules.kick(m.players[6],'long');
    if (intervention) m.rules.touch(m.players[13]);
    attacker.x = 46;
    assert.ok(m.rules.touch(attacker));
  }
});

test('no offside directly from throw, corner or goal kick, but no second touch by taker',()=>{
  for (const kind of ['throw','corner','goalKick']) {
    const m = game();
    const r = m.rules.restart(kind,0,-8,34);
    const runner = m.players.find(p=>!p.team && p.id!==r.taker && p.role==='FW');
    runner.x = 51;
    m.rules.kick(m.players[r.taker],'long');
    assert.ok(m.rules.touch(runner));
  }
  const m = game(), taker = m.players[m.restart.taker];
  m.rules.kick(taker,'short');
  assert.equal(m.rules.touch(taker),false);
  assert.equal(m.restart.kind,'indirect');
  assert.match(m.notice,/Double touch/);
});

test('only the assigned thrower can start play and shooting becomes a throw in the aimed direction',()=>{
  const m = game(), r = m.rules.restart('throw',0,0,34);
  const other = m.players.find(p=>p.team===0 && p.id!==r.taker);
  m.kick(other,{action:'short'});
  assert.equal(m.restart,r);
  assert.equal(m.ball.last,null);
  assert.equal(m.stats[0].passes,0);
  // Aim up the line, away from both short options.
  m.step({action:'shoot',aimX:1,aimZ:-.1});
  assert.equal(m.phase,'play');
  assert.equal(m.players[r.taker].action,'throw');
  assert.equal(m.ball.last,r.taker);
  assert.equal(m.stats[0].shots,0);
  assert.equal(m.stats[0].passes,1);
  assert.equal(m.ball.target,null);
  assert.ok(m.ball.vx>0 && m.ball.vz<0 && m.ball.vy>0);
});

test('a goalkeeper can gather a header, but handling a deliberate kick incurs an indirect kick',()=>{
  const m = play(), keeper = m.players[0];
  m.ball.x = -49;
  m.rules.kick(m.players[4],'header');
  assert.ok(m.rules.canHandle(keeper));
  m.rules.kick(m.players[4],'short');
  assert.equal(m.rules.canHandle(keeper),false);
  assert.ok(m.rules.touch(keeper,'control'));
  assert.equal(m.rules.canHandle(keeper),false);
  assert.equal(m.rules.touch(keeper,'catch'),false);
  assert.equal(m.restart.kind,'indirect');
  assert.equal(m.restart.x,-47);
});

test('eight seconds of keeper possession and delayed restarts are penalised',()=>{
  const m = play();
  m.ball.owner = m.ball.last = 0;
  m.ball.x = -45;
  m.players[0].held = true;
  m.rules.step(8);
  assert.equal(m.phase,'play');
  m.rules.step();
  assert.equal(m.restart.kind,'corner');
  assert.equal(m.restart.team,1);
  for (const [kind,outcome] of [['goalKick','corner'],['throw','throw']]) {
    const r = m.rules.restart(kind,0);
    r.elapsed = 7;
    m.rules.step();
    assert.equal(r.countdown,5);
    r.elapsed = 12;
    m.rules.step();
    assert.equal(m.restart.kind,outcome);
    assert.equal(m.restart.team,1);
  }
});

test('a lost advantage restores the free kick, a realised advantage defers the caution',()=>{
  for (const lost of [true,false]) {
    const m = play(), offender = m.players[14], runner = m.players[6];
    Object.assign(runner,{vx:4,x:6,z:-2});
    assert.equal(m.rules.foul(offender,runner,.65),false);
    assert.equal(offender.yellow,0);
    if (lost) {
      assert.equal(m.rules.touch(offender),false);
      assert.equal(m.restart.x,6);
      assert.equal(m.restart.kind,'free');
    } else {
      m.ball.x = 13;
      m.rules.step();
      exit(m,17,35);
      assert.equal(m.restart.kind,'throw');
    }
    assert.equal(offender.yellow,1);
    assert.equal(m.stats[1].fouls,1);
  }
});

test('cancel or a touchline exit recalls advantage at the foul spot, with one delayed caution',()=>{
  for (const cancel of [true,false]) {
    const m = play(), runner = m.players[6], offender = m.players[14];
    Object.assign(runner,{x:6,z:31,vx:4});
    m.carry(runner);
    m.rules.foul(offender,runner,.65);
    assert.ok(m.rules.advantage);
    assert.equal(offender.yellow,0);
    if (!cancel) Object.assign(m.ball,{owner:null,z:34.05,vz:8});
    m.step({cancel});
    assert.equal(m.restart.kind,'free');
    assert.equal(m.restart.team,0);
    assert.equal(m.restart.x,6);
    assert.equal(m.restart.z,31);
    assert.equal(m.rules.advantage,null);
    assert.equal(offender.yellow,1);
    assert.equal(m.stats[1].fouls,1);
    assert.equal(m.stats[1].yellow,1);
  }
});

test('second caution sends off and a team below seven cannot continue',()=>{
  const m = play(), offender = m.players[13];
  m.rules.foul(offender,m.players[6],.6);
  assert.equal(offender.yellow,1);
  for (const id of [13,14,15,16,17]) {
    m.step({action:'short'});
    m.rules.foul(m.players[id],m.players[6],id===13 ? .6 : .95);
    assert.ok(m.players[id].red);
  }
  assert.equal(m.abandoned,true);
  assert.equal(m.phase,'fulltime');
  assert.equal(m.stats[1].red,5);
});

test('denying a clear chance with a challenge is red outside, yellow with a penalty inside',()=>{
  for (const x of [35,36]) {
    const m = play(), runner = m.players[6], offender = m.players[14];
    Object.assign(runner,{x,z:0,vx:4});
    assert.ok(m.rules.foul(offender,runner,.2));
    assert.equal(offender.red,x===35);
    assert.equal(offender.yellow,Number(x===36));
    assert.equal(m.restart.kind,x===35 ? 'free' : 'penalty');
  }
});

test('deliberate goal-saving handball and keeper outside the area',()=>{
  const m = play();
  Object.assign(m.ball,{x:44,z:0,y:1.1,vx:23});
  assert.ok(m.rules.handball(m.players[13],true));
  assert.equal(m.restart.kind,'penalty');
  assert.ok(m.players[13].red);
  const n = play();
  Object.assign(n.ball,{x:-35,z:0,y:1,vx:-30});
  assert.ok(n.rules.handball(n.players[0],true));
  assert.equal(n.restart.kind,'free');
  assert.ok(n.players[0].red);
  assert.ok(n.players.some(p=>p.team===0 && !p.red && p.role==='GK'));
});

test('dropped ball in a penalty area goes to the keeper and needs two players for a goal',()=>{
  const m = play(), r = m.rules.restart('drop',0,40,1);
  assert.equal(r.taker,11);
  for (let tick=0;tick<40;tick++) m.step({});
  assert.equal(m.phase,'play');
  assert.equal(m.ball.y,.11);
  m.rules.touch(m.players[11]);
  m.rules.kick(m.players[11],'long');
  exit(m,-53);
  assert.equal(m.restart.kind,'goalKick');
  assert.equal(m.restart.team,0);
});

test('an untouched drop going out is repeated at the original spot for the same team',()=>{
  const m = play();
  m.rules.restart('drop',1,8,31);
  for (let i=0;i<60 && m.restart;i++) m.step();
  assert.equal(m.phase,'play');
  assert.equal(m.ball.last,null);
  exit(m,9,35);
  assert.equal(m.restart.kind,'drop');
  assert.equal(m.restart.team,1);
  assert.equal(m.restart.x,8);
  assert.equal(m.restart.z,31);
});

test('clock starts at kickoff, recovers delays and reverses ends at the break',()=>{
  const m = game();
  m.step();
  assert.equal(m.clock,0);
  m.step({action:'short'});
  assert.equal(m.clock,.5);
  const r = m.rules.restart('free',0,12,6);
  r.elapsed = 2;
  m.rules.step(2);
  m.clock = 2699.5;
  m.rules.step();
  assert.equal(m.added,1);
  assert.equal(m.phase,'restart');
  m.clock = 2759.5;
  m.rules.step();
  assert.equal(m.phase,'halftime');
  m.advance();
  assert.equal(m.clock,2700);
  assert.equal(m.half,2);
  assert.equal(m.dir(0),-1);
  assert.equal(m.restart.team,1);
  m.rules.kick(m.players[m.restart.taker],'short');
  m.clock = 5399.5;
  m.rules.step();
  assert.equal(m.phase,'fulltime');
});

test('added time includes discipline, changes and celebrations, but excludes interval changes',()=>{
  const m = play();
  m.rules.foul(m.players[14],m.players[6],.54);
  assert.ok(m.substitute(1,12,1));
  m.step({action:'short'});
  exit(m,53);
  m.advance();
  m.clock = 2699.5;
  m.rules.step();
  assert.equal(m.added,1);
  m.clock = 2759.5;
  m.rules.step();
  assert.equal(m.phase,'halftime');
  assert.ok(m.substitute(1,13,1));
  assert.ok(m.substitute(1,14,1));
  m.advance();
  m.rules.kick(m.players[m.restart.taker],'short');
  m.rules.step();
  m.clock = 5399.5;
  m.rules.step();
  assert.equal(m.added,0);
  assert.equal(m.phase,'fulltime');
});

test('a penalty may finish after time expires, a backwards kick is penalised',()=>{
  const m = play();
  m.clock = 2699.5;
  const r = m.rules.restart('penalty',0);
  m.rules.step();
  assert.equal(m.phase,'restart');
  m.rules.kick(m.players[r.taker],'shoot');
  m.ball.vx = 26;
  m.rules.step();
  assert.equal(m.phase,'play');
  exit(m,53);
  assert.equal(m.phase,'goal');
  m.advance();
  assert.equal(m.phase,'halftime');
  const n = play();
  n.rules.restart('penalty',0);
  n.step({action:'shoot',aimX:-1});
  assert.equal(n.restart.kind,'indirect');
  assert.equal(n.restart.team,1);
});

test('a last-second penalty can score but outfielders cannot play a rebound after time expires',()=>{
  for (const half of [1,2]) for (const saved of [true,false]) {
    const m = play();
    m.half = half;
    m.clock = 2700*half-.5;
    m.rules.restart('penalty',0);
    // Control the keeper's guess and parry roll. Run the real strike and contact physics.
    m.rng = () => saved ? .4 : .9;
    m.step({action:'shoot',aimX:m.dir(0),aimZ:.24,power:.65,lift:.4});
    assert.ok(m.rules.due());
    assert.equal(m.phase,'play');
    assert.equal(m.penalty.saveSide,saved ? 1 : -1);
    for (let i=0;i<60 && m.phase==='play' && m.ball.last!==11;i++) m.step();
    if (saved) {
      assert.equal(m.ball.last,11);
      assert.equal(m.ball.owner,null);
      assert.ok(m.ball.vx*m.dir(0)<0);
      for (let i=0;i<120 && m.phase==='play';i++) m.step();
      assert.equal(m.ball.last,11,'no outfielder can play the rebound');
    } else {
      assert.equal(m.phase,'goal');
      m.advance();
    }
    assert.equal(m.phase,half===1 ? 'halftime' : 'fulltime');
    assert.deepEqual(m.score,saved ? [0,0] : [1,0]);
    assert.equal(m.stats[0].shots,1);
  }
});
