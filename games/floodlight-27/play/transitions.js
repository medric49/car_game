// The referee resolves each incident once. Only these copies move while
// the broadcast finishes the action or shows a taker approaching the ball.
(() => {
  'use strict';
  const F=globalThis.FL??={};
  if(typeof module!=='undefined' && module.exports) {
    require('./aftermath.js');
    require('./reactions.js');
  }

  const ease=x=>x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
  const mix=(a,b,t)=>a+(b-a)*t;
  function copy(m) {
    const view=Object.create(m);
    view.players=m.players.map(p=>({...p}));
    view.ball={...m.ball};
    view.selected=m.selected;
    view.time=m.time;
    view.keeper={locked:m.keeper.locked,mode:m.keeper.mode,player:view.players[m.keeper.player.id]};
    return view;
  }

  class Stoppage {
    constructor(m,kind,reason='',incident) {
      const view=this.view=copy(m), b=view.ball;
      const goal=kind==='goal';
      const duration=goal ? 2.05 : incident?.victim!=null ? 1.3 : reason==='Handball' ? 1.1 : .88;
      const scene=view.scene={kind,reason,elapsed:0,duration,offender:null,victim:null,severity:0,...incident};
      view.phase=goal?'goal':'play';
      view.caller=view.runner=view.restart=null;
      const side=Math.sign(b.x);
      if(goal) {
        view.scorer=b.last;
        view.scoringTeam=m.dir(0)===side?0:1;
      }
      // A direct throw or indirect kick can still hit the net without scoring.
      const inside=Math.abs(b.x)>=52.61 && Math.abs(b.z)<=3.55 && b.y<=2.33;
      this.flight=new F.Aftermath(b,goal || inside ? side : 0);
      this.owner=view.players[b.owner];
      b.target=null;
      if(reason==='Handball') {
        // Glance off the outside of the arm, losing most of the pace.
        const p=view.players[scene.offender];
        const angle=Math.atan2(b.z-p.z,b.x-p.x);
        const x=Math.cos(angle), z=Math.sin(angle), along=Math.min(0,b.vx*x+b.vz*z);
        b.vx=.42*(b.vx-1.6*along*x);
        b.vz=.42*(b.vz-1.6*along*z);
        b.vy=Math.max(.4,-b.vy*.22);
      }
      F.react(view,0);
      this.whistle=goal ? Infinity : scene.contact || 0;
      this.opacity=1;
    }

    step(dt) {
      const v=this.view, s=v.scene, b=v.ball, p=this.owner;
      // Slow the first few metres of a finish or a late challenge just
      // enough to read the contact at ordinary display refresh rates.
      const pace=s.kind==='goal' ? .48+.52*ease((s.elapsed-.14)/.32) :
        s.victim!=null ? .72+.28*ease((s.elapsed-.28)/.32) : 1;
      dt*=pace;
      s.elapsed+=dt;
      v.time+=dt;
      F.react(v,dt);
      if(p?.held || p && s.elapsed<s.contact) {
        const reach=p.held ? .35 : .55;
        b.x=p.x+reach*Math.cos(p.angle);
        b.z=p.z+reach*Math.sin(p.angle);
        if(p.held) b.y=1.23;
      } else {
        if(b.owner!=null && s.victim!=null) {
          const tackler=v.players[s.offender];
          const impulse=1.8+2*s.severity;
          b.vx+=impulse*Math.cos(tackler.angle);
          b.vz+=impulse*Math.sin(tackler.angle);
          b.vy=.8+1.3*s.severity;
        }
        b.owner=null;
        this.flight.step(dt);
        v.net=this.flight.net;
      }
      if(v.phase!=='goal' && v.scene.kind!=='halftime' && v.scene.kind!=='fulltime') {
        this.opacity=1-ease((s.elapsed-s.duration+.15)/.15);
      }
      return s.elapsed>=s.duration-1e-8;
    }
  }

  // Metres behind the planted foot and time from committing to contact.
  const approaches={
    kickoff:[.14,.22],indirect:[.74,.39],free:[1.68,.54],penalty:[2.4,.67],
    corner:[1.48,.51],goalKick:[2.25,.62],throw:[0,.43],drop:[0,0]
  };
  class SetPiece {
    constructor(m) {
      const v=this.view=copy(m), r=v.restart=m.restart;
      v.phase='restart';
      this.fade=m.time>0;
      this.taker=r.taker;
      this.elapsed=0;
      [this.distance,this.duration]=approaches[r.kind];
      this.ready(m);
    }

    ready(m,aim) {
      const v=this.view, r=v.restart, p=v.players[this.taker];
      v.time=m.time;
      v.selected=m.selected;
      Object.assign(v.ball,m.ball);
      // Finish the last step into the wall or the box after the cut.
      for(const q of v.players) {
        Object.assign(q,m.players[q.id]);
        if(q===p || q.role==='GK' || q.red || r.kind==='kickoff' || r.kind==='drop') continue;
        const span=.3+.035*(q.id%5), left=Math.max(0,1-r.elapsed/span);
        q.vx=2*left*Math.cos(q.angle);
        q.vz=2*left*Math.sin(q.angle);
        q.x-=q.vx*span*left*.5;
        q.z-=q.vz*span*left*.5;
        q.travel-=span*left*left;
      }
      if(aim?.aimX || aim?.aimZ) p.angle=Math.atan2(aim.aimZ,aim.aimX);
      if(this.distance) {
        p.x=r.x-(this.distance+.76)*Math.cos(p.angle);
        p.z=r.z-(this.distance+.76)*Math.sin(p.angle);
      }
      if(r.kind==='throw') {
        // Lift from the chest as the thrower reaches the line.
        const lift=ease(r.elapsed/.36)*Math.PI/2;
        p.windup=.01;
        this.throwBall(.38*Math.cos(lift),1.22+.74*Math.sin(lift));
      }
      return v;
    }

    throwBall(forward,y) {
      const v=this.view, p=v.players[this.taker];
      v.ball.x=p.x+forward*Math.cos(p.angle);
      v.ball.z=p.z+forward*Math.sin(p.angle);
      v.ball.y=y;
    }

    release(m) {
      const v=this.view, p=v.players[this.taker];
      this.end=m.players[this.taker];
      this.start={...p};
      this.turn=Math.atan2(Math.sin(this.end.angle-p.angle),Math.cos(this.end.angle-p.angle));
      v.delivery=true;
      this.lift=ease(v.restart.elapsed/.36);
      this.opacity=1;
    }

    step(dt) {
      const v=this.view, p=v.players[this.taker], a=this.start, b=this.end;
      this.elapsed+=dt;
      v.time+=dt;
      const left=this.duration-this.elapsed, t=ease(this.elapsed/this.duration);
      p.angle=a.angle+this.turn*t;
      if(v.restart.kind==='throw') {
        const lift=mix(this.lift,1,ease(t*2))*Math.PI/2;
        const pull=Math.sin(Math.PI*t)*this.lift+Math.sin(Math.PI*Math.max(0,t*2-1))*(1-this.lift);
        this.throwBall(.38*Math.cos(lift)-.28*pull,1.22+.74*Math.sin(lift)-.09*pull);
      } else {
        const swing=Math.min(.13,this.duration*.4);
        p.windup=ease(1-(left-swing)/Math.min(.22,this.duration-swing));
        p.swing=ease(1-left/swing);
        const x=p.x,z=p.z;
        const gap=.76+this.distance*(1-t);
        p.x=v.ball.x-gap*Math.cos(p.angle);
        p.z=v.ball.z-gap*Math.sin(p.angle);
        p.vx=(p.x-x)/dt;
        p.vz=(p.z-z)/dt;
        p.travel+=Math.hypot(p.x-x,p.z-z);
      }
      return left<=1e-8;
    }
  }
  Object.assign(F,{Stoppage,SetPiece});
})();
