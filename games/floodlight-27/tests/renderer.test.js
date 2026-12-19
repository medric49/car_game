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
  // Four grids per goal, split into quads at the knots so the net can flex.
  assert.equal(count-netStart,2*(2*14*18+54*18+54*10)*6);
  for(let i=0;i<count;i++){
    if((data[i*10+9]===6)!==(i>=netStart))assert.fail('net at wrong draw index '+i);
  }
  for(let i=netStart*10;i<count*10;i+=10){
    const [x,y,z,u,v,,cols,rows]=data.subarray(i,i+8);
    assert.ok(Math.abs(u*cols-Math.round(u*cols))<.00001);
    assert.ok(Math.abs(v*rows-Math.round(v*rows))<.00001);
    const {line,height,halfWidth,depth,roof}=FL.goalNet;
    const error=cols===14 ? Math.abs(z)-halfWidth : rows===10 ? y-height :
      Math.abs(x)-line-depth+(depth-roof)*y/height;
    assert.ok(Math.abs(error)<.00001);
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

test('a temporary keeper command frames both ends on a landscape screen',()=>{
  for(const mode of ['rush','move']) for(const [w,h] of [[1280,720],[844,390]]){
    const m=fixture(null,40,27);
    m.keeper={player:{x:-45,z:-3},mode};
    const view=FL.projection(FL.cameraFor(m,{camera:'close'},w/h),w,h);
    for(const point of [m.ball,m.keeper.player]){
      const [x,y]=view.screen(point.x,1,point.z);
      assert.ok(x>0 && x<w && y>0 && y<h);
    }
  }
});

// Record what would cross the WebGL boundary. Shader execution stays in Chromium.
function graphics(){
  const draws=[],deleted=[],noop=()=>{};
  const gl={
    STATIC_DRAW:1,DYNAMIC_DRAW:2,TRIANGLES:3,
    createProgram:()=>({}),createShader:()=>({}),createVertexArray:()=>({}),createBuffer:()=>({}),
    shaderSource:noop,compileShader:noop,attachShader:noop,deleteShader:noop,linkProgram:noop,
    getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:(_,key)=>key,
    enableVertexAttribArray:noop,vertexAttribPointer:noop,enable:noop,depthFunc:noop,blendFunc:noop,
    viewport:noop,clearColor:noop,clear:noop,useProgram:noop,bindBuffer:noop,
    uniform3fv:noop,uniformMatrix3fv:noop,uniform2fv:noop,uniform1f:noop,
    uniform1i(key,value){this[key]=value;},
    bindVertexArray(vao){this.vao=vao;},
    bufferData(target,data,usage){
      assert.equal(data.length%30,0);
      if(usage===this.DYNAMIC_DRAW) assert.ok(data.every(Number.isFinite));
      this.vao.count=data.length/10;
    },
    drawArrays(mode,first,count){
      assert.equal(mode,this.TRIANGLES);
      assert.ok(first>=0 && count>0 && first+count<=this.vao.count);
      draws.push({first,count,shadow:this.shadow});
    },
    deleteVertexArray:obj=>deleted.push(obj),deleteBuffer:obj=>deleted.push(obj),deleteProgram:obj=>deleted.push(obj)
  };
  return {gl,draws,deleted};
}
test('the renderer reports missing graphics support and shader failures at startup',()=>{
  assert.throws(()=>new FL.Renderer({getContext:()=>null}),/WebGL 2/);
  const {gl}=graphics(), canvas={getContext:()=>gl};
  gl.getProgramParameter=()=>false;
  gl.getProgramInfoLog=()=>'link failed';
  assert.throws(()=>new FL.Renderer(canvas),/link failed/);
  gl.getShaderParameter=()=>false;
  gl.getShaderInfoLog=()=>'compile failed';
  assert.throws(()=>new FL.Renderer(canvas),/compile failed/);
});

test('a goal drives the net at the contact point and the next match frame clears the effect',()=>{
  const {gl}=graphics(),uniforms={};
  gl.uniform3fv=(name,values)=>uniforms[name]=[...values];
  const renderer=new FL.Renderer({getContext:()=>gl});
  const ball={x:52.61,y:1.2,z:-1.5,vx:25,vy:0,vz:1};
  const shot=new FL.Aftermath(ball,1);
  shot.step(.1);
  const m={kits:[{primary:'#abcdef'},{primary:'#ffffff'}],time:.1};
  renderer.draw({...m,net:shot.net});
  assert.deepEqual(uniforms.netPoint,shot.net.point);
  assert.deepEqual(uniforms.netAxis,shot.net.axis);
  assert.deepEqual(uniforms.netMotion,shot.net.motion);
  renderer.draw(m);
  assert.deepEqual(uniforms.netMotion,[0,0,0]);
  renderer.dispose();
});

test('a frame draws the pitch, shadows, markers, players and nets in depth order',()=>{
  for(const file of ['teams','rules','ai','match','models']) require('../play/'+file+'.js');
  const {gl,draws,deleted}=graphics();
  const canvas={clientWidth:1280,clientHeight:720,getContext:kind=>kind==='webgl2'?gl:null};
  const renderer=new FL.Renderer(canvas);
  const m=new FL.Match({home:FL.teams[0],away:FL.teams[1]});
  const {netStart,count}=renderer.arena;
  assert.equal(renderer.screen(0,0,0),null);
  renderer.draw({kits:m.kits,time:0},{camera:'menu'});
  assert.deepEqual(draws.pop(),{first:0,count,shadow:0});
  m.rules.restart('free',0,30,2);
  const aim={camera:'close',aimX:1,aimZ:0,power:.5};
  renderer.draw(m,aim);
  const [pitch,shadow,markers,players,net]=draws;
  assert.equal(pitch.count,netStart);
  assert.deepEqual(net,{first:netStart,count:count-netStart,shadow:0});
  assert.deepEqual(shadow,{...players,shadow:1});
  assert.equal(markers.first,players.count);
  assert.equal(players.shadow,0);
  const [x,y]=renderer.screen(m.ball.x,m.ball.y,m.ball.z);
  assert.ok(x>0 && x<canvas.clientWidth && y>0 && y<canvas.clientHeight);
  draws.length=0;
  renderer.draw(m,{...aim,clean:true});
  const [,,cleanMarkers]=draws;
  assert.ok(cleanMarkers.count<markers.count,'clean view omits aim markers');
  m.rules.restart('corner',0,52.5,34);
  renderer.draw(m,{...aim,aimX:0,aimZ:-1});
  m.step({action:'long',aimX:0,aimZ:-1,power:.6});
  renderer.draw(m,aim);
  m.step();
  renderer.draw(m,aim);
  assert.equal(m.phase,'play');
  assert.ok(Math.abs(Math.hypot(renderer.basis.x,renderer.basis.z)-1)<1e-9);
  renderer.dispose();
  assert.equal(new Set(deleted).size,5);
});

test('a box rotates around its centre while keeping its height and six faces',()=>{
  const mesh=new FL.Mesh();
  mesh.box([2,5,7],[2,4,6],'#ffffff',0,Math.PI/2);
  assert.equal(mesh.count,6*2*3);
  const corners=new Set();
  for(let i=0;i<mesh.count*10;i+=10){
    const [x,y,z]=mesh.data.subarray(i,i+3);
    assert.deepEqual([Math.abs(x-2),Math.abs(y-5),Math.abs(z-7)],[3,2,1]);
    corners.add([x,y,z].join(','));
  }
  assert.equal(corners.size,8);
});

const screens=[[1280,720],[844,390],[390,844],[320,900]];
function inFrame(camera,w,h,margin=.05) {
  const view=FL.projection(camera,w,h);
  return (x,y,z)=>{
    const [u,v]=view.screen(x,y,z) || [-1,-1];
    assert.ok(u>w*margin && u<w*(1-margin) && v>h*margin && v<h*(1-margin),
      [w,h,x,y,z,u,v].join(' '));
  };
}

test('a run-up stays in the close shot from boots to head, with room to see the goal',()=>{
  for(const file of ['teams','rules','ai','match']) require('../play/'+file+'.js');
  const m=new FL.Match({home:FL.teams[0],away:FL.teams[1]});
  // Exercise the full approach along the direction set by the restart rules.
  const kicks=[['penalty',3.16,41.5,0],['corner',2.24,52,33.5],['goalKick',3.01,-47,7],
    ['free',2.44,24,5],['free',2.44,33,34],['indirect',1.5,47,8]];
  for(const team of [0,1])for(const side of [-1,1])for(const [kind,gap,x,z] of kicks) {
    const d=m.dir(team),r=m.rules.restart(kind,team,x*d,z*side);
    const {angle}=m.players[r.taker], dx=Math.cos(angle),dz=Math.sin(angle);
    for(const [w,h] of screens) {
      const inside=inFrame(FL.cameraFor(m,{camera:'close'},w/h),w,h,.08);
      inside(r.x,m.ball.y,r.z);
      for(const distance of [gap,gap/2,.76])for(const shoulder of [-.4,.4])for(const y of [0,2.1]) {
        inside(r.x-dx*distance-shoulder*dz,y,r.z-dz*distance+shoulder*dx);
      }
      if(kind==='penalty')for(const post of [-3.71,3.71])for(const y of [0,2.5])inside(52.5*d,y,post);
    }
  }
});

test('goal coverage holds the live mount and follows the ball into either side of the net',()=>{
  for(const [w,h] of screens)for(const d of [-1,1])for(const side of [-1,1]) {
    for(const camera of ['broadcast','wide','end','close'])for(const locked of [false,true]) {
      const m=fixture(null,52.62,side*3.5,d);
      m.ball.y=2.25;
      if(locked) {
        m.keeper={player:{x:50*d,z:-2*side},locked:true};
        m.dir=team=>team?d:-d;
      }
      const shot={camera:FL.cameraFor(m,{camera},w/h),origin:{...m.ball}};
      m.phase='goal';
      m.scene={kind:'goal',duration:2};
      let previous=shot.camera;
      for(let frame=0;frame<=120;frame++) {
        const t=m.scene.elapsed=frame/60;
        m.ball.x=d*(52.62+Math.min(t*18,1.85));
        m.ball.y=Math.max(.11,2.25-5*t*t);
        const next=FL.cameraFor(m,{camera},w/h,shot);
        assert.deepEqual(next.eye,shot.camera.eye);
        assert.ok(next.fov<=previous.fov+1e-8);
        const inside=inFrame(next,w,h,.02);
        inside(m.ball.x,m.ball.y,m.ball.z);
        if(w>h && frame===120)for(const post of [-3.71,3.71])for(const y of [0,2.5])inside(d*52.5,y,post);
        previous=next;
      }
      assert.ok(previous.fov<shot.camera.fov);
    }
  }
});

test('stoppages hold the contact or line crossing as the loose ball continues',()=>{
  for(const [w,h] of screens)for(const d of [-1,1])for(const camera of ['close','broadcast']) {
    for(const kind of ['free','penalty','indirect','throw','corner','goalKick','drop','halftime','fulltime']) {
      const foul=kind==='free'||kind==='penalty';
      const out=kind==='corner'||kind==='goalKick';
      const m=fixture(null,out?52.62:19,kind==='throw'?-34.12:8,d);
      const {x,y,z}=m.ball;
      m.players=[{x:x-d,z:z-1},{x:x+d,z:z+1}];
      const shot={camera:FL.cameraFor(m,{camera},w/h),origin:{...m.ball}};
      m.scene={kind,elapsed:0,duration:foul?1.25:.9,victim:foul?0:null,offender:foul?1:null};
      m.ball.x+=d*10;
      m.ball.z-=6;
      for(const progress of [0,.25,.5,.75,1]) {
        m.scene.elapsed=m.scene.duration*progress;
        const next=FL.cameraFor(m,{camera},w/h,shot);
        if(!progress)assert.deepEqual(next,shot.camera);
        const inside=inFrame(next,w,h);
        if(foul)for(const p of m.players)for(const height of [0,2])inside(p.x,height,p.z);
        else inside(x,y,z);
      }
    }
  }
});

test('a cinematic view inherits the smoothed strike shot, hides markers and releases on restart',()=>{
  for(const file of ['teams','rules','ai','match','models']) require('../play/'+file+'.js');
  const {gl,draws}=graphics(), w=390,h=844;
  const renderer=new FL.Renderer({clientWidth:w,clientHeight:h,getContext:()=>gl});
  const m=new FL.Match({home:FL.teams[0],away:FL.teams[1]});
  const r=m.rules.restart('penalty',0);
  const options={camera:'close',strike:{...r,y:.11}};
  m.phase='play';
  m.restart=null;
  Object.assign(m.ball,{x:50,y:1.4,z:2,vx:26});
  renderer.draw(m,options);
  m.time+=1/30;
  m.ball.x=51;
  renderer.draw(m,options);
  const live=renderer.previous;
  assert.notDeepEqual(live.target,FL.cameraFor(m,options,w/h).target);
  const markers=draws.at(-3).count;
  renderer.draw(m,{...options,hideIndicators:true});
  const clean=draws.at(-3).count;
  assert.ok(clean<markers);
  const scene={kind:'goal',duration:2,elapsed:0};
  const visual=Object.assign(Object.create(m),{phase:'goal',scene,ball:{...m.ball,x:52.62}});
  renderer.draw(visual,{camera:'broadcast'});
  assert.deepEqual(renderer.previous,live);
  assert.equal(draws.at(-3).count,clean);
  scene.elapsed=1;
  visual.ball.x=54;
  renderer.draw(visual,{camera:'broadcast'});
  assert.deepEqual(renderer.previous.eye,live.eye);
  assert.ok(renderer.previous.fov<live.fov);
  m.rules.restart('kickoff',1);
  renderer.draw(m,{camera:'broadcast'});
  assert.deepEqual(renderer.previous,FL.cameraFor(m,{camera:'broadcast'},w/h));
  renderer.dispose();
});
