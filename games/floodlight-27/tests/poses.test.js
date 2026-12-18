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
