// Only the ball in the stoppage view advances here. The live match has
// already awarded the goal or restart and keeps its own ball.
(() => {
  'use strict';
  const F=globalThis.FL??={};
  const radius=.11, gravity=9.81;
  const {line,depth,roof,height,halfWidth}=F.goalNet=Object.freeze({
    line:52.5,depth:2.12,roof:1.43,height:2.48,halfWidth:3.71
  });
  const slope=(depth-roof)/height, length=Math.hypot(1,slope);

  // Continue the same roll resistance, curl and bounce as a live free ball.
  function advance(b,dt) {
    const speed=Math.hypot(b.vx,b.vz);
    const flying=b.y>radius || b.vy>0;
    b.x+=b.vx*dt;
    b.z+=b.vz*dt;
    b.travel+=speed*dt;
    const drag=Math.max(0,1-dt*(.1+(flying?0:2.6)/(speed||1)));
    const vx=b.vx;
    b.vx=drag*(vx-b.vz*b.curl*dt);
    b.vz=drag*(b.vz+vx*b.curl*dt);
    b.curl*=1-.82*dt;
    if(flying){
      b.y+=b.vy*dt-.5*gravity*dt*dt;
      b.vy-=gravity*dt;
      if(b.y<=radius){
        b.y=radius;
        b.vy=b.vy < -1.5 ? -.43*b.vy : 0;
        b.vx*=.86;
        b.vz*=.86;
      }
    }
  }

  // The boards wrap a 92 x 54 m rectangle with rounded corners. High shots
  // and shots through the gaps behind the goals reach the lower stand.
  function perimeter(b) {
    const x=Math.max(0,Math.abs(b.x)-46), z=Math.max(0,Math.abs(b.z)-27);
    const r=Math.hypot(x,z);
    if(r<12.2-radius)return;
    const board=r<12.2+radius && b.y<1.08+radius && Math.abs(b.z)>5.4;
    const incline=b.y>2.3?14.5/9.2:0, scale=Math.hypot(1,incline);
    const wall=board?12.2:15.5+(b.y-2.3)*incline;
    const overlap=(r-wall)/scale+radius;
    if(overlap<=0)return;
    const nx=Math.sign(b.x)*x/(r*scale), nz=Math.sign(b.z)*z/(r*scale), ny=-incline/scale;
    const speed=nx*b.vx+ny*b.vy+nz*b.vz;
    if(speed<=0)return;
    b.x-=nx*overlap;
    b.y-=ny*overlap;
    b.z-=nz*overlap;
    b.vx=.78*b.vx-1.16*nx*speed;
    b.vy=.78*b.vy-1.16*ny*speed;
    b.vz=.78*b.vz-1.16*nz*speed;
    b.curl*=.25;
  }

  class Aftermath {
    constructor(ball,goalSide=0) {
      this.ball=ball;
      this.goalSide=goalSide;
      this.net=null;
      ball.curl??=0;
      ball.travel??=0;
    }
    step(seconds) {
      // Resolve a hard shot in small steps even during a slow frame.
      if(seconds<=0 || !Number.isFinite(seconds))return;
      const steps=Math.ceil(seconds*240), dt=seconds/steps;
      for(let i=0;i<steps;i++){
        advance(this.ball,dt);
        if(!this.goalSide)perimeter(this.ball);
        if(this.net || Math.abs(this.ball.x)>=line)this.goal(dt);
      }
    }
    goal(dt) {
      const b=this.ball, side=this.goalSide||Math.sign(b.x);
      const x=side*b.x-line, z=Math.abs(b.z);
      // Use signed distances to the cords, including the inclined back.
      const back=(x-depth+slope*b.y)/length, flank=z-halfWidth, top=b.y-height;
      const outer=Math.max(back,flank,top);
      const sign=this.goalSide?1:-1;
      const stretch=radius+sign*outer;
      // A miss can catch the outside of the nearest panel. Inside the
      // goal a corner strike can load several panels at once.
      if(x>=0 && stretch>.0001 && (this.goalSide || outer>=0 || this.net?.free===0)){
        const hit=(gap,nx,ny,nz,edge)=>{
          const d=radius+sign*gap;
          if(d>.0001 && (this.goalSide || gap===outer)){
            this.catch(dt,d,nx*sign,ny*sign,nz*sign,edge,d===stretch);
          }
        };
        hit(back,side/length,slope/length,0,Math.min(b.y,-top,-flank));
        hit(flank,0,0,Math.sign(b.z),Math.min(b.y,-top,x,-back*length));
        hit(top,0,1,0,Math.min(x,roof-x,-flank));
      }else if(this.net){
        // Once the ball separates, let the empty net ring down.
        const n=this.net;
        n.free+=dt;
        n.motion[0]=-n.motion[2]*.075*Math.sin(31*n.free)*Math.exp(-6*n.free);
        n.motion[1]+=dt;
        if(n.free>.72)this.net=null;
      }
    }
    catch(dt,d,nx,ny,nz,edge,primary) {
      const b=this.ball;
      const speed=b.vx*nx+b.vy*ny+b.vz*nz;
      // A damped spring in the normal direction. The shorter free length
      // near a rigid frame makes the cords stiffer there. Tangential drag
      // lets a driven shot slide down the net instead of ricocheting away.
      const rate=21/Math.max(.33,Math.min(1,edge*1.65));
      const drag=18;
      const impulse=(rate*rate*d+(1.43*rate-drag)*speed)*dt;
      b.vx=b.vx*(1-drag*dt)-impulse*nx;
      b.vy=b.vy*(1-drag*dt)-impulse*ny;
      b.vz=b.vz*(1-drag*dt)-impulse*nz;
      if(b.y<=radius && b.vy<0)b.vy=0;
      b.curl*=1-drag*dt;

      // Project the contact back onto the undeformed mesh. The renderer
      // uses the measured stretch, elapsed time and incoming speed.
      if(!primary)return;
      if(!this.net || this.net.free){
        this.net={motion:[0,0,Math.min(1,Math.abs(speed)/24)],free:0};
      }
      const n=this.net;
      n.point=[b.x+(radius-d)*nx,b.y+(radius-d)*ny,b.z+(radius-d)*nz];
      n.axis=[nx,ny,nz];
      n.motion[0]=d;
      n.motion[1]+=dt;
    }
  }
  F.Aftermath=Aftermath;
})();
