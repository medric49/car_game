'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../play/reactions.js');
require('../play/models.js');

function view(kind,...players){
  return {
    players:players.map((p,id)=>({id,team:0,role:'MF',x:0,z:0,vx:0,vz:0,angle:0,
      number:id+1,anim:0,action:'',travel:0,...p})),
    scene:{kind,elapsed:0,duration:kind==='goal' ? 2 : 1.25,offender:null,victim:null},
    kits:[{primary:'#f61929'},{primary:'#381539'}],
    ball:Object.freeze({x:52.78,y:.7,z:2,last:0}),time:1,
    phase:kind==='goal' ? 'goal' : 'play'
  };
}
function advance(m,until){
  while(m.scene.elapsed<until-1e-9){
    const dt=Math.min(1/60,until-m.scene.elapsed);
    m.scene.elapsed+=dt;
    m.time+=dt;
    FL.react(m,dt);
  }
}

// Sample actual mesh bounds on the outgoing copy. Physical time, ball and
// match state remain owned by the caller.
function height(m,p){
  let low=Infinity, high=-Infinity;
  function vertex([x,y,z]){
    assert.ok(Number.isFinite(x+y+z));
    low=Math.min(low,y);
    high=Math.max(high,y);
  }
  FL.drawPlayer({
    tri(a,b,c){vertex(a);vertex(b);vertex(c);},
    quad(a,b,c,d){vertex(a);vertex(b);vertex(c);vertex(d);}
  },p,{primary:'#f61929',secondary:'#fbfaf5',shorts:'#efeff8'},m);
  assert.ok(low>-.035,'players stay above the turf');
  return high;
}

test('a slide reaches the moving carrier before the stumble, fall and appeal',()=>{
  const m=view('penalty',{team:1,action:'slide',duration:.75,anim:.75},{x:3,vz:4,angle:Math.PI/2});
  const [offender,victim]=m.players;
  Object.assign(m.scene,{offender:0,victim:1,severity:.8});
  FL.react(m,0);
  const {contact}=m.scene;
  assert.ok(contact>.15 && contact<.4);
  assert.equal(offender.x,0);
  advance(m,contact-.01);
  assert.equal(victim.action,'');
  assert.ok(!victim.duelTime);
  advance(m,contact);
  assert.ok(offender.x>1.9 && offender.z>0);
  assert.ok(Math.abs(Math.hypot(offender.x-victim.x,offender.z-victim.z)-1)<.01);
  assert.equal(victim.duelPose,'stumble');
  assert.ok(height(m,offender)<1.1);
  advance(m,contact+.16);
  assert.equal(victim.action,'fall');
  assert.ok(victim.x>3.4);
  advance(m,1.17);
  assert.ok(height(m,victim)<.6);
  assert.equal(offender.action,'');
  assert.equal(offender.reaction,'appeal');
});

test('a close head-on slide keeps both bodies on their own side of contact',()=>{
  const m=view('free',{team:1,action:'slide',duration:.75,anim:.75},{x:.9,vx:-7,angle:Math.PI});
  Object.assign(m.scene,{offender:0,victim:1});
  FL.react(m,0);
  advance(m,m.scene.contact+.001);
  const [tackler,carrier]=m.players;
  assert.ok(tackler.x>=0 && carrier.x-tackler.x>.75);
  assert.equal(carrier.duelPose,'stumble');
  assert.ok(carrier.vx>0);
});

test('standing fouls let a clipped player regain their feet unless badly hit',()=>{
  for(const severity of [.2,.7]){
    const m=view('free',{x:1.7,angle:Math.PI},{action:'tackle',duration:.4,anim:.4,team:1});
    Object.assign(m.scene,{offender:1,victim:0,severity});
    advance(m,.24);
    assert.equal(m.players[0].duelPose,'stumble');
    assert.ok(m.players[1].x>.6);
    advance(m,.94);
    const victim=m.players[0];
    assert.equal(victim.duelTime,0);
    assert.equal(victim.action,severity<.5 ? '' : 'fall');
    assert.equal(height(m,victim)>1.6,severity<.5);
  }
});

test('scorer peels away after the kick, teammates follow and a beaten keeper finishes diving',()=>{
  const m=view('goal',{x:43,z:1,action:'kick',duration:.4,anim:.26},
    {x:32,z:-5},{team:1,role:'GK',x:51,action:'dive',duration:.7,anim:.63,side:1});
  m.scorer=m.scoringTeam=0;
  const [scorer,mate,keeper]=m.players;
  FL.react(m,0);
  assert.ok(height(m,scorer)<1.95);
  advance(m,.18);
  assert.ok(!scorer.reactionWeight);
  advance(m,.42);
  assert.ok(scorer.reactionWeight>0 && scorer.reactionWeight<1);
  assert.equal(keeper.action,'dive');
  assert.ok(!keeper.reaction);
  advance(m,1.25);
  assert.equal(keeper.reaction,'dejected');
  assert.equal(scorer.reaction,'cheer');
  assert.ok(scorer.x>45 && scorer.z>4);
  assert.ok(height(m,scorer)>1.9);
  assert.equal(mate.reaction,'cheer');
  assert.ok(mate.x>35 && mate.z>-5);
});

test('the own-goal scorer holds their head and the other side celebrates',()=>{
  const m=view('goal',{team:1,x:50,z:-2},{x:40});
  m.scorer=m.scoringTeam=0;
  advance(m,.85);
  const [defender,forward]=m.players;
  assert.equal(defender.reaction,'disbelief');
  assert.equal(forward.reaction,'cheer');
  assert.equal(forward.travel,0);
  assert.ok(height(m,defender)<2);
});

test('handball and offside have distinct reactions and bystanders appeal',()=>{
  for(const [reason,kind,reaction] of [['Handball','free','recoil'],['Offside','indirect','appeal']]){
    const m=view(kind,{},{x:4,team:1},{x:15,team:1});
    Object.assign(m.scene,{reason,offender:0});
    advance(m,.7);
    assert.equal(m.scene.contact,undefined);
    assert.equal(m.players[0].reaction,reaction);
    assert.equal(m.players[1].reaction,'signal');
    assert.ok(!m.players[2].reaction);
    assert.ok(height(m,m.players[1])>height(m,m.players[0]));
  }
});

test('chasers brake over a few steps and stop playing obsolete actions at the whistle',()=>{
  for(const kind of ['corner','throw','goalKick','drop','halftime','fulltime']){
    const m=view(kind,{vx:7,action:'head',duration:.6,anim:.23},{red:true,vx:5});
    m.score=[1,0];
    const [p,absent]=m.players;
    advance(m,.1);
    assert.ok(p.vx>5 && p.vx<7);
    assert.equal(p.action,'head');
    advance(m,.9);
    assert.ok(p.vx<.4 && p.x>1 && p.x<4);
    assert.equal(p.action,'');
    assert.equal(p.travel,p.x);
    assert.equal(absent.travel,0);
    if(kind==='halftime') assert.equal(p.reaction,'rest');
    if(kind==='fulltime') assert.equal(p.reaction,'cheer');
    if(kind==='goalKick') assert.equal(p.reaction,'dejected');
  }
});

test('the scorer bends a celebration run around a nearby defender on either side',()=>{
  for(const side of [-1,1]) {
    const v=view('goal',{x:48,z:2},{x:48+.15*side,z:4,team:1});
    v.scorer=v.scoringTeam=0;
    const [runner,defender]=v.players;
    for(let i=1;i<=120;i++) {
      advance(v,i/60);
      assert.ok(Math.hypot(runner.x-defender.x,runner.z-defender.z)>.9);
      if(i===56) assert.ok((runner.x-48)*side< -1);
    }
    assert.ok(runner.z>defender.z+3);
  }
});
