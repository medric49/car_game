'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
for (const file of ['models','renderer','match']) require('../play/'+file+'.js');

const kit={primary:'#db173e',secondary:'#ffd78b',shorts:'#5b0f28'};
const scene={time:0,kits:[kit,{primary:'#1655eb'}],ball:{x:8,y:.11,z:0},phase:'play'};
const player={id:0,team:0,role:'MF',number:8,x:0,z:0,angle:0,vx:0,vz:0,travel:0,
  anim:0,duration:.4,side:1,skin:'#c78254',hair:'#261710',slot:6};
const mesh=new FL.Mesh();

// Inspect the actual vertex stream, including normals and material boundaries.
function render(state,detail=1){
  mesh.count=0;
  FL.drawPlayer(mesh,Object.freeze({...player,...state}),kit,scene,detail);
  const points=[],head=[],boots=[],shoulders=[];
  for(let k=0;k<mesh.count*10;k+=10){
    const d=mesh.data, y=d[k+1], r=d[k+6], material=d[k+9];
    const pt=[d[k],y,d[k+2]-(state.z||0)];
    points.push(pt);
    if(material===2) boots.push(pt);
    if(material===1 && Math.abs(r-0x26/255)<.001) head.push(pt);
    if(material===0 && Math.abs(r-0xdb/255)<.001 && y>1) shoulders.push(pt);
  }
  return {points,head,boots,shoulders};
}
const max=(points,axis,side=1)=>Math.max(...points.map(p=>p[axis]*side));
const height=points=>max(points,1);

test('opposing shoulders meet on the correct side while both heads stay apart',()=>{
  for(const side of [-1,1]) {
    const defender={...player,...FL.Duels.fresh(),team:1,rating:80,stamina:1,sprintEnergy:1};
    const owner={...defender,id:1,team:0,z:.8*side};
    FL.Duels.jostle({players:[defender,owner]},owner,[{jostle:true}],1/60);
    assert.equal(defender.duelPose,'jostle');
    assert.equal(owner.duelPose,'brace');
    for(const p of [owner,defender]) FL.Duels.tick(p,.17,false);
    const a=render(defender), b=render(owner);
    const gap=(first,second)=>.8-max(first,2,side)-max(second,2,-side);
    assert.ok(gap(a.shoulders,b.shoulders)<.08);
    assert.ok(gap(a.head,b.head)>.22);
    for(const pose of [a,b]) {
      for(const leg of [1,-1]) {
        const foot=pose.boots.filter(p=>p[2]*leg>.1);
        assert.ok(Math.abs(max(foot,1,-1))<.03);
      }
    }
  }
});
test('a stumble spreads the arms and steps toward the lost balance before recovery',()=>{
  for(const duelSide of [1,-1]) {
    const state={duelPose:'stumble',duelSide};
    const impact=render({...state,duelTime:.28});
    const step=render({...state,duelTime:.2});
    const recovery=render({...state,duelTime:.14});
    assert.ok(max(impact.points,2,duelSide)>.71);
    assert.ok(height(impact.head)<height(recovery.head)-.1);
    assert.ok(height(impact.boots)>height(recovery.boots)+.1);
    assert.ok(max(step.boots,0)>max(impact.boots,0)+.12);
    assert.deepEqual(render({...state,duelTime:0}).points,render({}).points);
  }
});
test('sprinting, exhaustion, shielding and a standing tackle change the silhouette',()=>{
  const standing=render({}), run=render({vx:8.2}), sprint=render({sprinting:true,vx:8.2});
  const exhausted={exhausted:true,sprintEnergy:0};
  assert.ok(height(sprint.boots)>height(run.boots)+.035);
  const lift=sprintFade=>height(render({...exhausted,vx:8.2,sprintFade}).boots);
  assert.ok(lift(0)<height(sprint.boots)-.2);
  assert.ok(lift(0)<lift(.5) && lift(.5)<lift(1));
  assert.ok(height(render(exhausted).head)<height(standing.head)-.2);
  assert.equal(height(render({...exhausted,sprintEnergy:.32}).head),height(standing.head));
  const shield=render({shield:true}), tackle=render({action:'tackle',anim:.26});
  assert.ok(max(shield.points,2,-1)>max(standing.points,2,-1)+.25);
  assert.ok(max(tackle.boots,0)>.75 && height(tackle.boots)<.28);
});
test('all detail levels retain finite unit normals and the original mesh budgets',()=>{
  for(const detail of [0,1,2]) for(const duelPose of ['jostle','brace','stumble']){
    for(const id of [0,1,2,3,4,5]) {
      const {points}=render({id,duelPose,duelTime:.27,vx:5,vz:2,angle:1.13,travel:.71},detail);
      assert.ok(mesh.count/3<[550,1000,2000][detail]);
      assert.ok(max(points,1,-1)<.025);
      for(let k=0;k<mesh.count*10;k+=10){
        const d=mesh.data;
        const length=Math.hypot(d[k+3],d[k+4],d[k+5]);
        assert.ok(Math.abs(length-1)<1e-5);
      }
    }
  }
});

