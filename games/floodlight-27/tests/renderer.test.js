'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/renderer.js');

function fixture(kind,x,z,dir=1) {
  return {
    time:0,
    phase:kind?'restart':'play',
    restart:kind?{kind,team:0}:null,
    ball:{x:x*dir,z,y:.11},
    dir:team=>team?-dir:dir
  };
}

test('static stadium vertices are finite and all goal net panels are drawn last',()=>{
  const {data,count,netStart}=FL.stadium();
  assert.equal(count%3,0);
  assert.ok(data.subarray(0,count*10).every(Number.isFinite));
  assert.equal(count-netStart,2*4*6); // Two goals with four quadrilaterals each.
  for(let i=0;i<count;i++){
    if((data[i*10+9]===6)!==(i>=netStart))assert.fail('net at wrong draw index '+i);
  }
});

test('broadcast projection follows pitch axes and correctly rejects points behind the camera',()=>{
  const camera=FL.cameraFor(fixture(null,0,0),{},16/9);
  const view=FL.projection(camera,1280,720);
  assert.deepEqual(view.screen(...camera.target),[640,360]);
  assert.ok(view.screen(8,0,0)[0]>640);
  assert.ok(view.screen(0,0,-8)[1]<360);
  assert.equal(view.screen(0,22,26),null);
});

test('all angles keep the ball framed across restarts, both halves and portrait screens',()=>{
  const spots=[
    ['kickoff',0,0],['free',28,7],['indirect',43,-10],['throw',28,34],
    ['corner',52.5,-34],['corner',52.5,34],['penalty',41.5,0],['goalKick',-48,-6]
  ];
  for(const [w,h] of [[1280,720],[390,844],[320,900]]){
    for(const dir of [1,-1])for(const spot of spots)for(const camera of ['broadcast','wide','end','close']){
      const m=fixture(...spot,dir);
      const view=FL.projection(FL.cameraFor(m,{camera},w/h),w,h);
      const {x,y,z}=m.ball;
      const [u,v]=view.screen(x,y,z);
      assert.ok(u>.05*w&&u<.95*w&&v>.05*h&&v<.95*h, [camera,w,dir,spot,u,v].join(' '));
      if(spot[0]==='penalty'&&camera==='close'){
        for(const post of [-3.71,3.71]){
          const [sx,sy]=view.screen(dir*52.5,2.49,post);
          assert.ok(sx>0&&sx<w&&sy>0&&sy<h);
        }
      }
    }
  }
});

test('behind-ball camera follows the restart team, even after a change of ends',()=>{
  for(const dir of [1,-1])for(const team of [0,1]){
    const m=fixture('kickoff',0,0,dir);
    m.restart.team=team;
    const {eye,target}=FL.cameraFor(m,{camera:'end'},16/9);
    assert.ok(eye[0]*m.dir(team)<0);
    assert.ok(target[0]*m.dir(team)>0);
  }
});

test('the set-piece camera stays behind the taker as the ball travels toward goal',()=>{
  for(const dir of [1,-1])for(const team of [0,1])for(const camera of ['close','end']){
    const m=fixture('penalty',team?-41.5:41.5,0,dir);
    m.restart.team=team;
    const start=FL.cameraFor(m,{camera},16/9);
    const strike={...m.restart,...m.ball};
    m.phase='play';
    m.restart=null;
    Object.assign(m.ball,{x:52*m.dir(team),y:2,z:3.1});
    const view=FL.cameraFor(m,{camera,strike},16/9);
    assert.deepEqual(view.eye,start.eye);
    const [x,y]=FL.projection(view,1280,720).screen(m.ball.x,m.ball.y,m.ball.z);
    assert.ok(Math.abs(x-640)<1 && Math.abs(y-360)<1);
  }
});
test('a locked keeper and a wide cross stay in frame at either end of the pitch',()=>{
  for(const [w,h] of [[1280,720],[390,844]]) for(const dir of [-1,1]) {
    for(const camera of ['broadcast','wide','end','close']) {
      for(const x of [-51,-43,-30,0,50]) for(const z of [-34,-12,0,8,34]) {
        const m=fixture(null,x,z,dir);
        const player={x:-50*dir,z:-2};
        m.keeper={player,locked:true};
        const view=FL.projection(FL.cameraFor(m,{camera},w/h),w,h);
        assert.ok(Math.abs(view.right[2]-dir)<1e-12);
        for(const point of [player,m.ball]) {
          const [u,v]=view.screen(point.x,point.y??0,point.z);
          assert.ok(u>0&&u<w&&v>0&&v<h,[camera,w,dir,x,z,u,v].join(' '));
        }
      }
    }
  }
});

test('the live close camera frames both players from boots to shoulders during a duel',()=>{
  for (const dir of [-1,1]) for (const [w,h] of [[1280,720],[390,844],[844,390]]) {
    for (const z of [0,-28,28]) {
      const m=fixture(null,12,z,dir);
      const view=FL.projection(FL.cameraFor(m,{camera:'close'},w/h),w,h);
      for (const offset of [-.9,0,.9]) {
        const [x,feet]=view.screen(11.55*dir,.02,z+offset);
        const [headX,head]=view.screen(11.55*dir,2.06,z+offset);
        assert.ok(x>.1*w && x<.9*w && headX>.1*w && headX<.9*w);
        assert.ok(feet<h*.9 && head>h*.1);
        assert.ok(feet-head>h*(w>h?.14:.08));
      }
    }
  }
});
