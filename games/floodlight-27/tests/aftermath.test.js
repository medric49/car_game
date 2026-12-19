'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../play/aftermath.js');

function shot(side,changes={}) {
  return new FL.Aftermath({x:52.61*side,y:1.1,z:0,vx:24*side,vy:0,vz:0,...changes},side);
}

function settled(effect) {
  const b=effect.ball;
  effect.step(3);
  assert.equal(b.y,.11);
  assert.equal(Math.hypot(b.vx,b.vy,b.vz),0);
  assert.equal(effect.net,null);
  const {x,y,z,travel}=b;
  effect.step(.5);
  assert.deepEqual([b.x,b.y,b.z,b.travel],[x,y,z,travel]);
  if(effect.goalSide){
    assert.ok(b.x*effect.goalSide>52.5 && Math.abs(b.x)<54.51);
    assert.ok(Math.abs(b.z)<=3.601);
  }
}

test('a driven goal stretches the sloping back, releases the ball and recoils at both ends',()=>{
  for(const side of [-1,1]){
    const effect=shot(side,{z:1.25}), b=effect.ball;
    effect.step(.035);
    assert.equal(effect.net,null);
    assert.ok(b.x*side>53 && b.travel>.8);
    effect.step(.08);
    const {point:[x,y,z],axis,motion}=effect.net;
    assert.ok(Math.abs(x*side-(54.62-.69*y/2.48))<1e-8);
    assert.equal(z,1.25);
    assert.ok(axis[0]*side>.95 && axis[1]>0);
    assert.ok(motion[0]>.3 && motion[0]<.8);
    assert.ok(Math.abs(x)+.3<Math.abs(b.x));
    effect.step(.205);
    assert.ok(b.vx*side<0);
    assert.ok(effect.net.motion[0]<0,'empty cords spring back');
    settled(effect);
  }
});

test('angled and rising strikes hit the side and roof where the ball touches',()=>{
  for(const side of [-1,1]){
    const angled=shot(side,{z:side*2.8,vx:side*8,vz:side*21});
    angled.step(.075);
    assert.equal(angled.net.axis[2],side);
    assert.equal(angled.net.point[2],side*3.71);
    assert.ok(angled.ball.z*side>3.71);
    settled(angled);
    const rising=shot(side,{y:2.2,vy:9,vx:side*15});
    rising.step(.045);
    assert.equal(rising.net.axis[1],1);
    assert.equal(rising.net.point[1],2.48);
    assert.ok(rising.ball.y>2.48);
    settled(rising);
  }
});

test('hard corners and grass-level strikes settle even across a slow frame',()=>{
  for(const changes of [
    {vx:30,vy:3,vz:12,y:1.6,z:3.1},
    {vx:35,vy:4,vz:-14,y:2.21,z:-2.8},
    {vx:42,y:.11},
    {vx:3.5,y:.11}
  ]){
    const slow=shot(1,changes), fast=shot(1,changes);
    slow.step(.25);
    for(let i=0;i<15;i++)fast.step(1/60);
    assert.deepEqual(slow.ball,fast.ball);
    assert.deepEqual(slow.net,fast.net);
    settled(slow);
  }
});

test('a shot wide of the post can brush the outside, while a clean miss keeps going',()=>{
  const b={x:52.61,y:1,z:4.15,vx:9,vy:-1,vz:-6};
  const brush=new FL.Aftermath(b,0);
  brush.step(.09);
  assert.equal(brush.net.axis[2],-1);
  assert.equal(brush.net.point[2],3.71);
  settled(brush);
  assert.ok(b.z>3.71);
  const miss=new FL.Aftermath({x:-52.61,y:3,z:0,vx:-20,vy:2,vz:0},0);
  miss.step(.25);
  assert.ok(miss.ball.x < -57 && miss.ball.y>3);
  assert.equal(miss.net,null);
});

test('loose balls keep their spin, lose height on each bounce and roll to rest',()=>{
  const b={x:9,y:.5,z:-7,vx:5,vy:0,vz:0,curl:.4,travel:12};
  const loose=new FL.Aftermath(b,0);
  loose.step(.15);
  assert.ok(b.x>9 && b.z>-7 && b.curl>0 && b.curl<.4);
  assert.ok(b.travel>12 && b.vx<5 && b.vy<0);
  loose.step(.16);
  assert.ok(b.vy>0 && b.vy<1.5 && b.y>=.11);
  settled(loose);
});

test('balls run out to the touchline, end and rounded corner boards and rebound',()=>{
  for(const [x,z,vx,vz] of [[0,-34.11,0,-15],[52.61,10,15,0],[-52.61,34.11,-10,10]]){
    const b={x,y:.11,z,vx,vy:0,vz};
    const out=new FL.Aftermath(b,0);
    out.step(.45);
    assert.ok(b.vx*vx+b.vz*vz<0);
    assert.ok(Math.hypot(b.vx,b.vz)<7);
    assert.equal(out.net,null);
    settled(out);
  }
});
