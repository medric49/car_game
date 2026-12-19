'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/models.js');

const kit = {primary:'#055ce3',secondary:'#fbfaf5',shorts:'#efeff8'};
const match = {time:2,kits:[kit,{primary:'#f21323'}],ball:{x:3,z:0},phase:'play'};
const player = {id:4,team:0,role:'FW',number:18,x:0,z:0,angle:0,vx:0,vz:0,travel:0,
  skin:'#be7447',hair:'#351d19',anim:0,duration:.4,side:1};

// Exercise the same geometry stream as the renderer without a graphics context.
class Mesh {
  points = [];
  colors = new Set();
  tri(a,b,c,color){
    this.points.push(a,b,c);
    this.colors.add(color);
  }
  quad(a,b,c,d,color){
    this.tri(a,b,c,color);
    this.tri(a,c,d,color);
  }
  min(axis){ return Math.min(...this.points.map(v=>v[axis])); }
  max(axis){ return Math.max(...this.points.map(v=>v[axis])); }
}

function figure(overrides={},state=match,detail=1){
  const mesh=new Mesh();
  FL.drawPlayer(mesh,Object.freeze({...player,...overrides}),kit,state,detail);
  return mesh;
}

test('players stand on the pitch and scale geometry with viewing distance',()=>{
  for(const detail of [0,1,2]){
    const mesh=figure({},match,detail);
    assert.ok(mesh.points.length/3 < [550,1000,2000][detail]);
    assert.ok(Math.abs(mesh.min(1))<.02);
    assert.ok(mesh.max(1)>1.7 && mesh.max(1)<2);
    for(const color of [kit.primary,kit.shorts,kit.secondary,player.hair,player.skin]){
      assert.ok(mesh.colors.has(color));
    }
  }
  assert.equal(figure({red:true}).points.length,0);
});

test('a frozen simulation gives stable poses and stride advances with distance',()=>{
  const running={vx:7};
  const frame=figure(running).points;
  assert.deepEqual(frame,figure(running).points);
  assert.notDeepEqual(frame,figure({...running,travel:1}).points);
  const poses=new Set();
  for(const action of ['kick','head','throw','slide','tackle','fall','roll','skill','feint']){
    const mesh=figure({action,anim:action==='kick' ? .28 : .2});
    assert.ok(mesh.min(1)>-.025 && mesh.max(1)<2.4,action);
    poses.add(mesh.max(0));
    if(action==='kick') assert.ok(mesh.max(0)>.9);
    if(action==='head') assert.ok(mesh.min(1)>.3);
    if(action==='slide'||action==='fall') assert.ok(mesh.max(1)<1);
  }
  assert.equal(poses.size,9);
});

test('asking for a pass raises one hand above the head without changing the stride',()=>{
  for(const detail of [0,1,2]) for(const run of [{},{vx:7,travel:.7},{vx:8,sprinting:true,travel:2}]){
    const normal=figure(run,match,detail);
    const raised=figure({...run,callForPass:1},match,detail);
    const head=normal.max(1);
    assert.ok(raised.max(1)>head+.1);
    assert.equal(raised.points.length,normal.points.length);
    // At angle zero, only one side of the upper body may move.
    const side=Math.sign(raised.points.find(v=>v[1]>head)[2]);
    raised.points.forEach((v,k)=>{
      if(v[1]<.7 || side*v[2]<=0) assert.deepEqual(v,normal.points[k]);
    });
  }
});

test('the hand sweeps outwards and manual calls and runs always get the full gesture',()=>{
  const half=figure({callForPass:.5});
  const raised=figure({callForPass:1});
  const width=mesh=>mesh.max(2)-mesh.min(2);
  assert.ok(width(half)>width(raised) && width(half)>width(figure()));
  assert.deepEqual(half.points,figure({callForPass:.5}).points);
  for(const key of ['caller','runner']){
    assert.deepEqual(figure({callForPass:0},{...match,[key]:player.id}).points,raised.points);
  }
});

test('pass requests yield to possession, keeper duties, duels, actions and stoppages',()=>{
  const cases=[
    [{role:'GK'}],[{shield:true}],[{jockey:true}],[{duelTime:.3,duelPose:'jostle'}],
    [{action:'kick',anim:.2}],[{action:'slide',anim:.2}],[{action:'head',anim:.2}],
    [{},{ball:{...match.ball,owner:player.id}}],[{},{phase:'restart'}],[{},{phase:'goal',scoringTeam:0}]
  ];
  for(const [pose,state] of cases){
    const base={...match,...state};
    const requested=figure({...pose,callForPass:1},{...base,caller:player.id});
    assert.deepEqual(requested.points,figure(pose,base).points);
  }
});

test('keepers have distinct strips and dive toward the correct post',()=>{
  const strips=new Set(match.kits.map(k=>k.primary));
  for(const team of [0,1]){
    const {primary}=FL.keeperKit(match,team);
    assert.ok(figure({role:'GK',team}).colors.has(primary));
    strips.add(primary);
  }
  assert.equal(strips.size,4);
  const dive={role:'GK',action:'dive',anim:.2};
  assert.ok(figure({...dive,side:1}).max(2)>1.1);
  assert.ok(figure({...dive,side:-1}).min(2)<-1.1);
});

test('the thrower and goal scorer raise their hands above their head',()=>{
  const restart={kind:'throw',taker:player.id};
  assert.ok(figure({},{...match,phase:'restart',restart}).max(1)>1.96);
  const goal={...match,phase:'goal',scoringTeam:0,scorer:player.id};
  assert.ok(figure({},goal).max(1)>2);
  assert.ok(figure({team:1},goal).max(1)<2);
});

test('ball panels rotate while staying on the match ball collision sphere',()=>{
  const ball={x:32.14,y:1.2,z:-11,vx:3,vz:-4};
  const mesh=new Mesh(),rotated=new Mesh(),close=new Mesh();
  FL.drawBall(mesh,ball,match);
  FL.drawBall(rotated,{...ball,travel:1},match);
  FL.drawBall(close,ball,match,2);
  assert.equal(mesh.points.length/3,12*5+20*6);
  assert.notDeepEqual(mesh.points[0],rotated.points[0]);
  for(const [x,y,z] of [...close.points,...rotated.points]){
    assert.ok(Math.abs(Math.hypot(x-ball.x,y-ball.y,z-ball.z)-.11)<1e-9);
  }
});
