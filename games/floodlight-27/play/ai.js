// Both sides use the same physical controls. Difficulty changes decisions, not the laws of motion.
(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  // Seconds between decisions, pressure depth, anticipation and passing vision,
  // unpressured shot error (metres at 18 m), attacking flair and willingness to contest.
  const levels = [
    {delay: .35, press: 1, lead: .08, vision: 19, error: 3.40, pace: .22, contest: .45},
    {delay: .25, press: 2, lead: .16, vision: 24, error: 2.20, pace: .42, contest: .62},
    {delay: .19, press: 3, lead: .24, vision: 29, error: 1.45, pace: .56, contest: .74},
    {delay: .12, press: 4, lead: .36, vision: 35, error: .94, pace: .81, contest: .89},
    {delay: .065, press: 5, lead: .46, vision: 43, error: .58, pace: 1, contest: .98}
  ];
  const still = Object.freeze({x: 0, z: 0, sprint: false, action: null});
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const dist = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
  function direction(x,z) {
    const length = Math.hypot(x,z) || 1;
    return {x:x/length, z:z/length};
  }
  function move(p,x,z,sprint=false) {
    const dx=x-p.x, dz=z-p.z, speed=Math.max(1.05,Math.hypot(dx,dz));
    return {x:dx/speed, z:dz/speed, sprint:sprint && speed>1.5, action:null};
  }
  function kick(p,x,z,action,power,lift,target) {
    const aim=direction(x-p.x,z-p.z);
    return {x:0,z:0,aimX:aim.x,aimZ:aim.z,action,power,lift,target};
  }
  function pass(p,q,action) {
    return kick(p,q.x,q.z,action,clamp(dist(p,q)/45+.24,.35,.92),.5,q.id);
  }

  // Project the first playable positions of a loose ball, then find where a running
  // player can meet it. An airborne pass should draw runners toward its landing.
  function flight(b) {
    const speed=Math.hypot(b.vx,b.vz);
    const land=b.y>.13 || b.vy>0 ? (b.vy+Math.sqrt(b.vy*b.vy+19.62*Math.max(0,b.y-.11)))/9.81 : 0;
    const samples=[];
    for(let t=0;t<=Math.max(1.6,land+.25);t+=.1) {
      if(t<land && b.y+b.vy*t-4.905*t*t>1.7) continue;
      const drag=2.6+.1*speed, ground=Math.min(Math.max(0,t-land),speed/drag);
      const air=(1-Math.exp(-.1*Math.min(t,land)))*10;
      const factor=air+ground-.5*drag*ground*ground/(speed||1);
      samples.push({t,x:clamp(b.x+b.vx*factor,-52.25,52.25),z:clamp(b.z+b.vz*factor,-33.8,33.8)});
    }
    return samples;
  }
  function meet(p,path) {
    for(const point of path) {
      const dx=point.x-p.x, dz=point.z-p.z;
      if(dx*dx+dz*dz < (point.t*7.4+.55)**2) return point;
    }
    return path.at(-1);
  }

  // Low passes require an open corridor. A high pass mainly needs a safe landing.
  function room(p,q,opponents) {
    const dx=q.x-p.x, dz=q.z-p.z, lengthSq=dx*dx+dz*dz||1;
    let space=12, lane=8;
    for(const d of opponents) {
      const x=d.x+d.vx*.22, z=d.z+d.vz*.22;
      space=Math.min(space,Math.hypot(q.x-x,q.z-z));
      const f=((x-p.x)*dx+(z-p.z)*dz)/lengthSq;
      if(f>0 && f<1) lane=Math.min(lane,Math.hypot(x-p.x-f*dx,z-p.z-f*dz));
    }
    return {space,lane};
  }

  class AI {
    constructor(match) {
      this.m=match;
      this.skills=[levels[2],levels[match.level-1] || levels[2]];
      this.plans=[];
      this.next=[0,0];
      this.lastOwner=null;
      this.ownerSince=0;
      this.lastPhase='';
    }

    update() {
      const m=this.m,b=m.ball;
      if(m.phase!=='play') {
        if (m.phase==='restart' && m.half===2 && m.restart.elapsed===0) this.useBench();
        this.lastPhase=m.phase;
        this.lastOwner=null;
        return;
      }
      const changed=this.lastOwner!==b.owner || this.lastPhase!==m.phase;
      if(changed) {
        this.lastOwner=b.owner;
        this.ownerSince=m.time;
        this.lastPhase=m.phase;
      }
      const owner=m.players[b.owner], last=m.players[b.last];
      const team=owner?.team ?? last?.team;
      // Consume one-shot commands. Movement persists until the next decision.
      for(const p of m.players) if(this.plans[p.id]?.action) {
        this.plans[p.id]={...this.plans[p.id],action:null};
      }
      if(!changed && this.next.every(t=>m.time+1e-8<t)) return;
      const path=owner ? null : flight(b);
      const sides=[[],[]];
      for(const p of m.players) if(!p.red) sides[p.team].push(p);
      for(let side=0;side<2;side++) {
        const skill=this.skills[side];
        if(!changed && m.time+1e-8<this.next[side]) continue;
        this.next[side]=m.time+skill.delay;
        this.plan(side,sides[side],sides[1-side],owner,path,team===side);
      }
    }

    // The visiting coach can make two like-for-like changes at a stoppage.
    // Leave a window for the closing minutes and keep carded players' history.
    useBench() {
      const m=this.m;
      const budget=m.clock<55*60 ? 0 : m.clock<68*60 ? 1 : m.clock<78*60 ? 2 : 3;
      if (!m.canSub(1) || m.windows[1]>=budget) return;
      const urgency=p=>(1-p.stamina)*25 + p.yellow*5;
      const candidates=m.players.filter(p=>p.team===1 && !p.red && p.role!=='GK' &&
        (p.stamina<.74 || p.yellow) && p.id!==m.restart.taker)
        .sort((a,b)=>urgency(b)-urgency(a));
      let changes=0;
      for (const p of candidates) {
        if (changes===2 || !m.canSub(1)) break;
        const bench=m.bench[1];
        const best=bench.reduce((i,q,j)=>q.role===p.role && (i<0 || q.rating>bench[i].rating) ? j : i,-1);
        if (best<0 || p.rating-urgency(p)>bench[best].rating) continue;
        if (m.substitute(1,p.id,best)) changes++;
      }
    }

    input(p) {
      const {phase,restart:r}=this.m;
      if(p.red) return still;
      if(phase==='restart') {
        if(!r || p.id!==r.taker || r.team!==1 || r.elapsed<.86+this.skills[1].delay) return still;
        return this.restart(p,r);
      }
      return this.plans[p.id] || still;
    }

    plan(side,own,rivals,owner,path,attacking) {
      const m=this.m,b=m.ball,d=m.dir(side),skill=this.skills[side];
      const line=d*m.rules.line(side);
      const points=[],rank=[];
      const receiver=m.players[b.target];
      for(const p of own) {
        if(p===owner) continue;
        const point=path ? meet(p,path) : {
          x:owner.x+owner.vx*skill.lead, z:owner.z+owner.vz*skill.lead
        };
        points[p.id]=point;
        if(p.role==='GK') continue;
        const score=dist(p,point)
          - (path && p===receiver ? 4 : 0)
          + (path && p.id===b.last && dist(p,b)>1 ? 5 : 0)
          + (owner && p.role==='DF' && b.x*d>-15 ? 4 : 0);
        rank.push({p,score});
      }
      rank.sort((a,b)=>a.score-b.score);
      const primary=rank[0]?.p;
      const backup=rank[1]?.p;
      const urgent=side===1 && m.clock>4500 && m.score[1]<m.score[0];
      const pressTwo=skill.press>=4 || urgent || side===0 && primary?.id===m.selected;
      const marked=new Set();
      for(const p of own) {
        let command;
        if(p===owner) command=this.carry(p,own,rivals,skill,line);
        else if(p.role==='GK') command=this.keeper(p,points[p.id],skill,path,owner);
        else if(path && (p===primary || p===receiver)) {
          const spot=points[p.id];
          command=move(p,spot.x,spot.z,skill.press>=2 || p===receiver);
        } else if(owner && !attacking && (p===primary || (p===backup && pressTwo && rank[1].score<12))) {
          command=this.press(p,owner,skill,p===primary);
        } else if(attacking) {
          command=this.support(p,own,skill,line,urgent);
        } else {
          command=this.cover(p,rivals,owner,marked,skill);
        }
        this.plans[p.id]=command;
      }
    }

    support(p,own,skill,line,urgent) {
      const m=this.m,b=m.ball,d=m.dir(p.team),bx=b.x*d,wing=Math.abs(p.baseZ)>18;
      const run=m.runner===p.id && m.runUntil>m.time;
      let x,z;
      if(p.role==='DF') {
        x=clamp(.72*bx-18,-43,17)+(wing ? 8 : 0);
        z=p.baseZ*1.05+b.z*.16;
      } else if(p.role==='MF') {
        x=clamp(bx*.85+(p.slot===6?-9:3),-34,39);
        z=p.baseZ+b.z*.26;
      } else {
        x=Math.max(1, bx+(wing?13:19));
        z=p.baseZ*clamp((47-bx)/26,.32,1.1)+b.z*.12;
        if(bx>30 && Math.abs(b.z)>13) {
          // Occupy different depths for the near post, cutback and back post.
          x=wing ? 40 + (b.z*p.baseZ>0 ? -4 : 3) : 45;
          z=wing ? Math.sign(p.baseZ)*8 : Math.sign(b.z)*2;
        }
      }
      if(urgent) x+=6;
      if(run) x=51;
      for(const q of own) {
        if(q===p || Math.abs(q.x-d*x)>6 || Math.abs(q.z-z)>6) continue;
        z+=Math.sign(z-q.z || p.id-q.id)*(6-Math.abs(q.z-z))*.55;
      }
      // Remain available until the pass is made. Once kicked, meet() takes over.
      x=Math.min(x,line-.85);
      const sprint=run || (p.role==='FW' && x-p.x*d>5 && skill.press>=2) || p.x*d>line;
      return move(p,d*clamp(x,-48,48),clamp(z,-31,31),sprint && p.stamina>.18);
    }

    cover(p,rivals,owner,marked,skill) {
      const m=this.m,d=m.dir(p.team),b=m.ball,bx=d*b.x;
      // Retreat centrally as a unit, keeping two banks of cover behind a press.
      const back=clamp(.68*bx-19+skill.press,-46,-4);
      const mid=clamp(.77*bx-5,-38,14);
      let x=p.role==='DF'?back:p.role==='MF'?mid:mid+15;
      let z=clamp(.77*p.baseZ+.34*b.z,-29,29);
      if(p.role!=='FW') {
        let threat=null, nearest=11+skill.press;
        for(const a of rivals) {
          if(a===owner || a.role==='GK' || marked.has(a.id) || d*a.x>x+10) continue;
          const cost=Math.abs(a.z-z)+.62*Math.abs(a.x*d-x);
          if(cost<nearest) { nearest=cost; threat=a; }
        }
        if(threat) {
          marked.add(threat.id);
          x=Math.min(x,threat.x*d-1.6);
          z+=(threat.z+threat.vz*skill.lead-z)*(.45+skill.press*.09);
        }
      }
      const sprint=p.x*d>x+5 && (bx<-10 || skill.press>=4);
      return move(p,d*clamp(x,-50,42),z,sprint);
    }

    keeper(p,spot,skill,path,owner) {
      const m=this.m,d=m.dir(p.team),b=m.ball;
      const range=52.5+d*b.x;
      if(owner && owner.team!==p.team && range<6+skill.press && Math.abs(owner.z)<6) {
        // Narrow the angle on a breakaway. Hands are reserved for a loose ball.
        const rush=move(p,owner.x,owner.z,true);
        if(dist(p,owner)<1.6 && !p.cooldown && !owner.skillTime && m.rng()<skill.contest)
          rush.action='tackle';
        return rush;
      }
      // A keeper needs a moment to read a strike before committing to a side.
      const shot=path && b.vx*d<-12 && range<30;
      if(shot && m.time-this.ownerSince+.0001<skill.delay) return still;
      if(path && d*spot.x<-37 && Math.abs(spot.z)<17 &&
         (dist(p,spot)<8 || b.target===p.id)) return move(p,spot.x,spot.z,true);
      const depth=clamp(range*.14,1.1,5.7);
      const x=d*(-52.5+depth);
      let z=b.z*depth/Math.max(2,range);
      if(b.vx*d<-6 && range<25) {
        const t=clamp((x-b.x)/b.vx,0,skill.lead+.1);
        z=b.z+b.vz*t;
      }
      return move(p,x,clamp(z,-3.1,3.1),range<19);
    }

    press(p,owner,skill,first) {
      const m=this.m, distTo=dist(p,owner), d=m.dir(p.team);
      const behind=(owner.x-p.x)*Math.cos(owner.angle)+(owner.z-p.z)*Math.sin(owner.angle);
      const chasing=behind>.45;
      const t=clamp((distTo+(chasing ? .5 : -1.2))/8,0,skill.lead);
      const x=owner.x+owner.vx*t, z=owner.z+owner.vz*t;
      // The covering player blocks a return lane rather than chasing the same hip.
      if(!first && distTo>2.4) return move(p,x-d*3,z*.71,skill.press>=4);
      const sprint=skill.press>=3 || (skill.press===2 && d*p.x<-8) || distTo>13;
      const command=move(p,x,z,sprint && p.stamina>.12);
      if(p.cooldown>0 || owner.held) return command;
      const front=behind<0;
      const outside=d*p.x>-35 || Math.abs(p.z)>21;
      if(owner.skillTime>.1 && skill.press>=3) return command;
      if(distTo<=1.66 && (!chasing || distTo<1.0)
         && m.rng()<skill.contest) command.action='tackle';
      else if(front && outside && !p.yellow && distTo>1.85 && distTo<2.88 &&
        m.rng()<skill.contest*.035) command.action='slide';
      return command;
    }

    shoot(p,rivals,skill,penalty=false) {
      const m=this.m,d=m.dir(p.team),g=52.5*d;
      const keeper=rivals.find(q=>q.role==='GK');
      const side=penalty || Math.abs(keeper?.z||0)<.35 ? (m.rng()<.5?-1:1) : -Math.sign(keeper.z);
      const origin=m.restart || m.ball;
      const range=Math.hypot(g-origin.x,origin.z);
      const hurried=rivals.some(q=>q!==keeper && dist(q,origin)<2.8);
      const error=(skill.error+(hurried ? .52 : 0))*clamp(range/18,.64,1.6);
      const target=side*(2.45+skill.pace*.5)+(2*m.rng()-1)*error;
      const chip=!penalty && keeper && 52.5-d*keeper.x>6 && range>8 && range<12 && skill.press>=4;
      return kick(origin,g,target,chip?'chip':'shoot',clamp(.53+range*.012+skill.pace*.12,.6,.98),
        chip ? .05 : penalty ? .18+.63*m.rng() : .22+.56*m.rng());
    }

    carry(p,own,rivals,skill,line) {
      const m=this.m,d=m.dir(p.team),x=d*p.x,held=m.time-this.ownerSince;
      const goal=Math.hypot(52.5-x,p.z), wide=Math.abs(p.z)>13 && x>29;
      let near=16,blocker=null;
      for(const q of rivals) {
        const distance=dist(p,q);
        if(distance<near) { near=distance; blocker=q; }
      }
      const facing=blocker && d*(blocker.x-p.x)>-.4;
      const urgent=near<(facing?3.9:2.3);
      const ready=held>=skill.delay && !(p.cooldown>0);
      const caller=m.players[m.caller];
      if(ready && p.team===0 && caller && caller!==p && !caller.red && m.callUntil>m.time)
        return pass(p,caller,dist(p,caller)>24?'long':'short');
      if(ready && !wide && goal<13+skill.press*1.65 && Math.abs(p.z)<(53-x)*1.35+2 &&
          (urgent || goal<12.5 || held>1.4)) return this.shoot(p,rivals,skill);

      const keeper=p.role==='GK';
      const canPass=keeper ? held>.85 : held>1.4+skill.delay || urgent || wide;
      if(ready && canPass) {
        let best=null, value=-Infinity;
        for(const q of own) {
          if(q===p || q.role==='GK' || d*q.x>line-.08) continue;
          const length=dist(p,q), progress=d*q.x-x;
          if(length<4 || length>(keeper?52:skill.vision) || progress<(urgent?-18:-8)) continue;
          const {space,lane}=room(p,q,rivals);
          const cross=wide && d*q.x>34 && Math.abs(q.z)<11;
          const high=length>24 || cross || (lane<1.6 && length>11);
          const through=q.role==='FW' && progress>4 && d*q.x<31 && d*q.vx>2.5 && space>3.5;
          const action=high ? (through?'lob':'long') : (through?'through':'short');
          const merit=progress*.54+Math.min(space,8)*1.38-length*.29
            - (high?5.6:Math.max(0,2.2-lane)*7) - Math.max(0,4-space)*3
            + (Math.abs(p.z)-Math.abs(q.z))*.19 + (through?3:0) + (cross?11:0)
            + (m.rng()-.5)*skill.error*2.5;
          if(merit>value) { value=merit; best=pass(p,q,action); }
        }
        if(best && (keeper || value>(urgent ? .5 : wide ? 3 : 16-Math.min(held,4)))) return best;
        if(keeper && held>1.7) return kick(p,p.x+d*32,0,'long',.95,.6);
      }

      // Carry into a free channel, bending the run away from the nearest marker.
      const draw=clamp((x+18)/50,.16,1);
      let z=-p.z*draw, forward=Math.max(1,47-x);
      if(facing && near<7) {
        const sign=Math.abs(p.z)>25 ? -Math.sign(p.z) : Math.sign(p.z-blocker.z || p.baseZ || 1);
        z+=sign*forward*(7-near)*.28;
      }
      const motion=direction(d*forward,z);
      motion.sprint=skill.press>=2 && near>2.1 && p.stamina>.18;
      if(ready && near<3.6 && facing && !keeper && m.rng()<skill.pace*.7) {
        motion.action=['skill','roll','feint'][Math.floor(3*m.rng())];
      }
      return motion;
    }

    restart(p,r) {
      const m=this.m,d=m.dir(p.team),skill=this.skills[p.team];
      const rivals=m.players.filter(q=>q.team!==p.team && !q.red);
      const range=Math.hypot(52.5-d*p.x,p.z);
      if(r.kind==='penalty' || (r.kind==='free' && range<22+skill.press*1.6 && Math.abs(r.z)<18))
        return this.shoot(p,rivals,skill,r.kind==='penalty');
      const line=m.rules.line(p.team)*d;
      const exempt=['goalKick','corner','throw'].includes(r.kind);
      let best, score=-Infinity;
      for(const q of m.players) {
        if(q===p || q.red || q.team!==p.team || q.role==='GK' || (!exempt && q.x*d>line)) continue;
        const length=dist(p,q),progress=d*(q.x-p.x);
        if(length<1.5 || (r.kind==='throw' && length>23)) continue;
        const {space,lane}=room(p,q,rivals);
        let merit=space+.7*lane-.42*length+.31*progress;
        if(r.kind==='corner') merit=.6*space-Math.hypot(43-d*q.x,q.z);
        if(r.kind==='goalKick') merit=space-Math.abs(29-length)*.65+.22*progress;
        if(r.kind==='kickoff') merit=-length+space*.3;
        if(merit>score) {
          score=merit;
          best=pass(p,q,r.kind==='corner'||length>21?'long':'short');
        }
      }
      return best || kick(p,p.x+d*6,p.z*.66,'short',.45,.3);
    }
  }
  F.AI=AI;
})();
