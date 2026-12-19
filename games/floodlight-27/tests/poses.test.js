'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
for (const file of ['teams','rules','ai','match','models']) require('../play/'+file+'.js');

const kit = {primary:'#e92335',secondary:'#fbfaf5',shorts:'#efeff8'};
const scene = {time:2,kits:[kit,{primary:'#154ec0'}],ball:{x:3,z:0},phase:'play'};
const player = {id:4,team:0,role:'FW',number:18,x:0,z:0,angle:0,vx:0,vz:0,
  travel:0,anim:.5,duration:1,side:1};

// Sample the same articulated vertices sent to WebGL. Boots and gloves use
// distinct materials and can be checked directly against the simulation ball.
function pose(p,match=scene){
  const points=[], boots=[], gloves=[];
  function capture(vertices,color,material){
    points.push(...vertices);
    if(material===2) boots.push(...vertices);
    if(material===1 && color==='#fbfaf6') gloves.push(...vertices);
  }
  const mesh={
    tri(a,b,c,color,material){ capture([a,b,c],color,material); },
    quad(a,b,c,d,color,material){ capture([a,b,c,d],color,material); }
  };
  FL.drawPlayer(mesh,{...player,...p},kit,match,1);
  assert.ok(points.every(([x,y,z])=>Number.isFinite(x+y+z) && y>=-.03 && y<3));
  return {boots,gloves,points};
}
function nearest(points,ball){
  return Math.min(...points.map(([x,y,z])=>Math.hypot(x-ball.x,y-ball.y,z-ball.z)));
}

test('skill footwork meets the live ball on either side without clipping through its centre',()=>{
  const skills=['skill','roll','feint','roulette','rainbow','elastico','heel','knock','fake','flick','disguise'];
  for(const side of [-1,1]) for(const action of skills){
    const m=new FL.Match({home:FL.teams[0],away:FL.teams[1]});
    m.step({action:'short'});
    const p=m.players[9];
    Object.assign(p,{x:4,z:-8,angle:1.2,vx:0,vz:0});
    m.ball.owner=p.id;
    m.trick(p,{action,skillSide:side});
    let closest=Infinity;
    for(let i=0;i<20;i++){
      p.skillTime=p.anim=(1-i/20)*p.duration;
      m.skillMove(p);
      m.carry(p);
      closest=Math.min(closest,nearest(pose(p,m).boots,m.ball));
      if(m.ball.owner===null) break;
    }
    assert.ok(closest>.062 && closest<.17,action+' distance '+closest);
  }
});

test('different shot styles and a defensive shuffle have distinct follow-throughs',()=>{
  const kicks=['shoot','power','finesse','driven','flair','chip','clear','high','precision'];
  const signatures=kicks.map(kickStyle=>{
    const {boots}=pose({action:'kick',kickStyle,anim:.7});
    return Math.max(...boots.map(v=>v[1])).toFixed(4);
  });
  assert.equal(new Set(signatures).size,kicks.length);
  const run={vz:5,travel:1};
  const width=p=>Math.max(...pose(p).boots.map(v=>Math.abs(v[2])));
  assert.ok(width({...run,jockey:true})>width(run));
});

test('gloves reach low and high shots, including forward dives and punched clearances',()=>{
  for(const side of [-1,0,1]) for(const diveHeight of [.16,1.1,2.38]) {
    for(const punch of [true,false]){
      const {gloves}=pose({role:'GK',action:'dive',side,punch,diveHeight});
      const error=Math.min(...gloves.map(v=>Math.abs(v[1]-diveHeight)));
      assert.ok(error<.15,'glove height error '+error);
      if(!punch) assert.ok(gloves.some(([x,,z])=>(side ? z*side : x)>.78));
    }
  }
});

test('the keeper holds a smothered ball through recovery and makes contact on distribution',()=>{
  for(const anim of [1,.7,.5,.35,.2,.1]){
    const rise=Math.max(0,1-anim*2);
    const {gloves}=pose({role:'GK',action:'smother',held:true,anim});
    const ball={x:.8-.45*rise,y:.4+.83*rise,z:0};
    for(const side of [-1,1]) assert.ok(nearest(gloves.filter(p=>p[2]*side>0),ball)<.15);
  }
  for(const [action,x,y] of [['bowl',.55,.4],['hurl',.4,1.8],['punt',.6,.65]]){
    const {boots,gloves}=pose({role:'GK',action,anim:1});
    assert.ok(nearest(action==='punt'?boots:gloves,{x,y,z:0})<.14,action);
  }
});

test('a set piece plants the standing foot and swings through into the live kick',()=>{
  const ball={x:.76,y:.11,z:0};
  const m={...scene,phase:'restart',restart:{kind:'free',taker:player.id},ball};
  let distance=Infinity;
  for(const swing of [0,.25,.5,.75,1]){
    const {boots}=pose({anim:0,windup:1,swing},m);
    const support=boots.filter(v=>v[2]<0), strike=boots.filter(v=>v[2]>0);
    assert.ok(Math.min(...support.map(v=>v[1]))<.03);
    if(!swing) assert.ok(strike.every(([x,y])=>x<-.5 && y>.25));
    const next=nearest(strike,ball);
    assert.ok(next<distance);
    distance=next;
  }
  assert.ok(distance>.075 && distance<.14);
  assert.deepEqual(pose({anim:0,windup:1,swing:1},m).points,
    pose({action:'kick',anim:1},{...scene,ball}).points);
});

test('a wall loads, jumps at the ball crossing and lands once even on a headed block',()=>{
  for(const [kind,team,power] of [['free',0,.42],['indirect',1,.85]]){
    const m=new FL.Match({home:FL.teams[0],away:FL.teams[1],seed:3});
    const dir=m.dir(team);
    const r=m.rules.restart(kind,team,dir*27,0);
    m.kick(m.players[r.taker],{action:'shoot',power,lift:.7,aimX:dir});
    const wall=m.players.filter(p=>p.wallAt!==null);
    assert.equal(wall.length,4);
    assert.ok(wall.every(p=>p.team!==team && p.role!=='GK'));
    // Measure the actual crossing using live ball physics without a deflection.
    while(Math.hypot(m.ball.x-r.x,m.ball.z-r.z)<9.4 && m.time<1){
      m.freeBall();
      m.time+=1/60;
    }
    const floor=(p,time)=>Math.min(...pose(p,{...m,time}).boots.map(v=>v[1]));
    const top=time=>Math.max(...pose(wall[0],{...m,time}).points.map(v=>v[1]));
    if(wall[0].wallAt>.32) assert.ok(top(wall[0].wallAt-.305)<top(0)-.05);
    for(const p of wall){
      assert.ok(Math.abs(m.time-p.wallAt)<1/60);
      assert.ok(floor(p,0)<.025 && floor(p,m.time)>.24);
      assert.ok(floor(p,m.time-.14)<floor(p,m.time)-.045);
    }
    m.rules.touch(wall[0],'deflect');
    assert.equal(m.rules.direct,null);
    const header={...wall[0],action:'head',duration:.6};
    assert.ok(floor({...header,anim:.6},m.time)>.24);
    assert.ok(floor({...header,anim:.3},m.time+.3)<.025);
    m.rules.restart('throw',team,25,34);
    assert.ok(wall.every(p=>p.wallAt===null));
  }
});

test('low strikes, ground passes and wide deliveries leave the wall on the turf',()=>{
  const m=new FL.Match({home:FL.teams[0],away:FL.teams[1],seed:3});
  for(const command of [
    {action:'shoot',power:1,powerShot:true,lift:0,aimX:1},
    {action:'short',aimX:1},{action:'long',aimZ:1},{action:'shoot',aimZ:1,lift:.8}
  ]){
    const r=m.rules.restart('free',0,27,0);
    m.kick(m.players[r.taker],command);
    assert.ok(m.players.every(p=>p.wallAt===null));
  }
});

test('both hands follow the throw-in ball from chest height to behind the head',()=>{
  for(const angle of [-1.2,1.7]) for(const [forward,y] of [[.38,1.22],[.36,1.6],[.31,1.84],[0,1.96],[-.28,1.96]]){
    const c=Math.cos(angle), s=Math.sin(angle);
    const ball={x:forward*c,y,z:forward*s};
    const m={...scene,phase:'restart',restart:{kind:'throw',taker:player.id},ball};
    const {points}=pose({angle,anim:0,windup:forward>0 ? .01 : 1},m);
    for(const side of [1,-1]){
      const surface=points.filter(([x,,z])=>side*(z*c-x*s)>.07);
      const distance=nearest(surface,ball);
      assert.ok(distance>.08 && distance<.13);
    }
  }
});

test('a running carrier meets the ball with the leading boot on either stride',()=>{
  const ball={owner:player.id,x:.57,y:.11,z:0};
  for(const side of [-1,1]){
    // Sweep a full stride instead of depending on a particular animation phase.
    const distances=[];
    for(let i=0;i<24;i++){
      const {boots}=pose({vx:5,travel:4.1*i/24},{...scene,ball});
      distances.push(nearest(boots.filter(v=>v[2]*side>0),ball));
    }
    assert.ok(Math.min(...distances)>.06 && Math.min(...distances)<.16);
    assert.ok(Math.max(...distances)>.35);
  }
});
