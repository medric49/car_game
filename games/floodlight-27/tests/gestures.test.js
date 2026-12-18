'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/gestures.js');

// Stick directions in world space when facing +X. A period means neutral.
const keys = {F:[1,0], R:[0,1], B:[-1,0], L:[0,-1], '.':[0,0]};
function play(sequence, angle=0, sprint=false) {
  const stick=new FL.Gestures();
  const player={id:7,angle,side:1};
  const result=[];
  for (const d of [...sequence,...Array(15).fill('.')]) {
    const [a,b]=keys[d] || d;
    const x=a*Math.cos(angle)-b*Math.sin(angle);
    const z=a*Math.sin(angle)+b*Math.cos(angle);
    const move=stick.sample(player,{x,z,sprint});
    if (move) result.push(move);
  }
  return result;
}

test('tap, hold and sprint flick distinguish feint, roll and knock-on without repeats',()=>{
  assert.equal(play('LLL')[0].action,'feint');
  assert.equal(play('R'.repeat(11))[0].action,'feint');
  assert.deepEqual(play('L'.repeat(12)),[{action:'roll',skillX:0,skillZ:-1,skillSide:-1}]);
  assert.deepEqual(play('R'.repeat(90),0,true),[{action:'knock',skillX:0,skillZ:1,skillSide:1}]);
  assert.deepEqual(play('FRRRRRRRRRRRRRRRRRR........L').map(m=>m.action),['skill','feint']);
});
test('the same gestures work on either foot, both ends and oblique runs',()=>{
  for (const angle of [0,Math.PI,Math.PI/4,-Math.PI/2,14.7]) {
    for (const [first,last,side] of [['R','L',-1],['L','R',1]]) {
      for (const [seq,action] of [['F'+last,'skill'],[first+'B'+last,'elastico'],['B'+first+'F'+last,'roulette']]) {
        for (const path of [seq,seq.split('').join('...')]) {
          const result=play(path,angle);
          assert.equal(result.length,1);
          const [move]=result;
          assert.equal(move.action,action);
          assert.equal(move.skillSide,side);
          assert.ok(Math.abs(move.skillX + side*Math.sin(angle))<1e-9);
          assert.ok(Math.abs(move.skillZ - side*Math.cos(angle))<1e-9);
        }
      }
    }
  }
});
test('overlapping key presses and analog traces do not duplicate intermediate strokes',()=>{
  const arc=['B',[-1,-1],'L',[1,-1],'F',[1,1],'R'];
  assert.deepEqual(play(arc).map(m=>m.action),['roulette']);
  const smooth=Array.from({length:17},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)]);
  assert.deepEqual(play(smooth).map(m=>m.action),['skill']);
  assert.deepEqual(play([[.2,.1],[0,-.1],[.1,-.3]]),[]);
  const [knock]=play([[1,-1]],0,true);
  assert.ok(Math.abs(Math.hypot(knock.skillX,knock.skillZ)-1)<1e-9);
});
test('a second forward flick converts heel into rainbow without firing both',()=>{
  for (const [path,action] of [['FB','heel'],['B..FFFF','heel'],['BF........F','rainbow'],['B..FF..FF','rainbow']]) {
    assert.deepEqual(play(path).map(m=>m.action),[action]);
  }
  assert.deepEqual(play('BFFFFFFFFFFFFFFFFFFFFF').map(m=>m.action),['heel']);
});
test('a turning carrier keeps the original reference while a reset or switch clears history',()=>{
  const g=new FL.Gestures(), p={id:2,angle:0};
  assert.equal(g.sample(p,{z:1}),null);
  p.angle=Math.PI;
  assert.equal(g.sample(p,{x:-1}),null);
  assert.equal(g.sample(p,{z:-1}).action,'elastico');
  g.reset();
  g.sample(p,{x:1});
  g.reset();
  g.sample(p,{x:-1});
  for (let i=0;i<6;i++) assert.equal(g.sample(p),null);
  assert.equal(g.sample(p).action,'skill');
  g.sample(p,{x:1});
  const q={id:8,angle:0};
  g.sample(q,{x:1});
  for (let i=0;i<6;i++) g.sample(q);
  assert.equal(g.sample(q).action,'skill');
  assert.deepEqual(play('BL.........'),[]);
});

test('each gesture executes for the actual pass recipient after kick-off',()=>{
  for (const file of ['teams','rules','ai','match']) require('../play/'+file+'.js');
  const paths={skill:'FR',feint:'L',roll:'L'.repeat(12),roulette:'BLFR',elastico:'RBL',
    heel:'BF',rainbow:'BF.F',knock:'F'};
  for (const [action,sequence] of Object.entries(paths)) {
    const m=new FL.Match({home:FL.teams[0],away:FL.teams[1],seed:42});
    m.step({action:'short',power:.35});
    for (let i=0;i<100 && m.ball.owner===null;i++) m.step();
    assert.equal(m.ball.owner,m.selected);
    const owner=m.players[m.selected];
    const [move]=play(sequence,owner.angle,action==='knock');
    m.step(move);
    assert.equal(owner.action,action);
    assert.ok(owner.skillTime>0);
  }
});
