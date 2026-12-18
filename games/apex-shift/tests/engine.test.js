'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/src/engine.js');
const {Mesh, modelMatrix, cameraBasis} = Racer;

test('primitive buffers grow without losing vertex attributes or winding', () => {
  const mesh = new Mesh().tri([1,0,0],[0,1,0],[0,0,1],'#ff0080',3);
  for(let i=0;i<200;i++) mesh.box([0,0,0],[1,1,1],'#abcdee',1,i);
  assert.equal(mesh.count,3+36*200);
  assert.deepEqual([...mesh.data.slice(0,3)],[1,0,0]);
  assert.ok(Math.abs(mesh.data[3]-Math.sqrt(1/3))<1e-6);
  assert.equal(mesh.data[6],1);
  assert.equal(mesh.data[7],0);
  assert.equal(mesh.data[9],3);
  assert.ok(Math.abs(mesh.data[8]-128/255)<1e-6);
});
test('car pose follows positive steering and elevation with orthogonal axes', () => {
  const m=modelMatrix([3,8,7],Math.PI/2,.25,-.04);
  assert.deepEqual(m.slice(-4),[3,8,7,1]);
  assert.ok(-m[8]>.96 && -m[9]>.24);
  const axes=[m.slice(0,3),m.slice(4,7),m.slice(8,11)];
  for (const a of axes) for (const b of axes) {
    const dot=a.reduce((s,v,i)=>s+v*b[i],0);
    assert.ok(Math.abs(dot-(a===b?1:0))<1e-9);
  }
  assert.deepEqual(cameraBasis([0,0,3],[0,0,0]), [1,0,0,0,1,0,0,0,1]);
});
