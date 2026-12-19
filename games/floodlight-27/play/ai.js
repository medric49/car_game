// Both sides use the same physical controls. Difficulty changes decisions, not the laws of motion.
(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  if(typeof module!=='undefined' && module.exports) require('./ratings.js');
  const {ability} = F;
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
  const mentalities = ['All out defence','Defensive','Balanced','Attacking','All out attack'];
  // AI carriers still look for a clear lane and honour explicit calls. These
  // preferences change when they release, which options they see and the risk
  // of playing long. Times are real seconds and ranges are metres.
  const passing = {
    balanced:{wait:1.4, range:0,   back:8,  forward:.54, distance:.29, threshold:16},
    short:   {wait:.38, range:-11, back:12, forward:.30, distance:.57, threshold:6},
    slow:    {wait:2.1, range:-4,  back:10, forward:.55, distance:.32, threshold:12},
    fast:    {wait:.44, range:6,   back:6,  forward:.78, distance:.28, threshold:13},
    counter: {wait:.12, range:14,  back:5,  forward:.96, distance:.29, threshold:12}
  };
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const dist = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
  // Slots keep their flank when the teams change ends. A wide midfielder can
  // cover the corresponding outside midfield slot without changing the 4-3-3.
  const sameFlank = (p,position) => p.slot===5 && position==='LM' || p.slot===7 && position==='RM';
  const reactionTime = (p,skill) => skill.delay*(1.45-.6*ability(p,'reactions'));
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
  function meet(p,path,defending) {
    const delay=(1-ability(p,'reactions'))*.18;
    const speed=5.9+2*ability(p,'sprintSpeed');
    const reach=defending && p.role!=='GK' ? .25+.4*ability(p,'interceptions') : .55;
    for(const point of path) {
      const dx=point.x-p.x, dz=point.z-p.z;
      if(dx*dx+dz*dz < (Math.max(0,point.t-delay)*speed+reach)**2) return point;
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
      this.mentality=3;
      this.wide=this.press=this.containing=false;
      this.helper=this.shortOption=null;
      this.shortUntil=0;
      this.possession=null;
      this.breakUntil=0;
      this.recovering=new Set();
      this.buildUp=this.defence='balanced';
    }

    // Change only the home side's next decision. A formation change must not
    // give the opponent an extra decision or reset the time on the ball.
    tactics(input) {
      const key=input.tactic;
      let message;
      if(key==='left') {
        this.wide=!this.wide;
        message=this.wide?'Wide shape':'Compact shape';
      } else if(key==='right') {
        this.press=!this.press;
        message=this.press?'Team press on':'Team press off';
      } else if(key==='up' || key==='down' || Number.isInteger(input.mentality)) {
        const step=key==='up'?1:key==='down'?-1:0;
        this.mentality=clamp(step?this.mentality+step:input.mentality,1,5);
        message=mentalities[this.mentality-1];
      } else return;
      this.m.say(message,1.5);
      this.next[0]=0;
    }

    callShort(owner,input) {
      const m=this.m, aim=direction(input.x || 0,input.z || 0);
      let best=Infinity, option=null;
      for(const p of m.players) {
        if(p.team!==0 || p===owner || p.role==='GK' || p.red || p.id===m.runner) continue;
        const distance=dist(p,owner);
        const alignment=((p.x-owner.x)*aim.x+(p.z-owner.z)*aim.z)/(distance||1);
        const score=distance-13*alignment;
        if(score<best) { best=score; option=p; }
      }
      if(!option) return;
      this.shortOption=option.id;
      this.shortUntil=m.time+3;
      m.say(option.name+' coming short',1.35);
      this.next[0]=0;
    }

    update(input={}) {
      const m=this.m,b=m.ball,owner=m.players[b.owner];
      const buildUp=m.styles?.buildUp || 'balanced', defence=m.styles?.defence || 'balanced';
      if(this.buildUp!==buildUp || this.defence!==defence) {
        this.buildUp=buildUp;
        this.defence=defence;
        this.next[0]=0;
      }
      if(input.tactic || input.mentality) this.tactics(input);
      if(m.phase!=='play') {
        if (m.phase==='restart' && m.half===2 && m.restart.elapsed===0) this.useBench();
        this.helper=this.shortOption=null;
        this.containing=false;
        this.lastPhase=m.phase;
        this.lastOwner=null;
        this.possession=null;
        this.breakUntil=0;
        return;
      }
      // Measure a counter from winning control, not from receiving every pass.
      // A loose touch or a deflection alone does not signal a new possession.
      if(owner && this.possession!==owner.team) {
        this.breakUntil=this.possession===1 && owner.team===0 ? m.time+6 : 0;
        this.possession=owner.team;
      }
      const changed=this.lastOwner!==b.owner || this.lastPhase!==m.phase;
      const contain=!!input.press && owner?.team===1 && !owner.held;
      if(contain!==this.containing || this.helper===m.selected) {
        this.containing=contain;
        this.helper=null;
        this.next[0]=0;
      }
      if(this.shortOption!=null && (changed || m.time>=this.shortUntil || m.runner===this.shortOption)) {
        this.shortOption=null;
        this.next[0]=0;
      }
      if(input.support && owner?.team===0 && owner.id===m.selected) this.callShort(owner,input);
      if(changed) {
        this.lastOwner=b.owner;
        this.ownerSince=m.time;
        this.lastPhase=m.phase;
      }
      const last=m.players[b.last];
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
        // Only the first touch uses the new carrier's reaction time. A long
        // possession still gives both teams their regular difficulty cadence.
        this.next[side]=m.time+(changed && owner?.team===side ? reactionTime(owner,skill) : skill.delay);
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
        const slot=p.assignedPosition ?? p.position;
        let best=-1, value=-Infinity;
        for(const [i,q] of bench.entries()) {
          if(q.role!==p.role) continue;
          const penalty=q.position===slot ? 0 : sameFlank(p,q.position) ? 2 : q.position==='CM' ? 4 : 9;
          if(q.rating-penalty>value) { best=i; value=q.rating-penalty; }
        }
        if(best<0 || p.rating-urgency(p)>value) continue;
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
      // Read the shot on the physics clock. Waiting for the next tactical
      // update here would round every keeper's reaction to the same delay.
      if(p.role==='GK') {
        const m=this.m,b=m.ball,d=m.dir(p.team);
        if(b.owner===null && b.vx*d<-12 && 52.5+d*b.x<30 && m.players[b.last]?.team!==p.team &&
            m.time-(m.releasedAt??this.ownerSince)<this.skills[p.team].delay*(1.75-ability(p,'reflexes'))) return still;
      }
      return this.plans[p.id] || still;
    }

    buildStyle(p) {
      if(p.team!==0) return 'balanced';
      if(this.buildUp==='counter' && this.m.time>=this.breakUntil) return 'balanced';
      return this.buildUp;
    }

    plan(side,own,rivals,owner,path,attacking) {
      const m=this.m,b=m.ball,d=m.dir(side),skill=this.skills[side];
      const defence=side===0 ? this.defence : 'balanced';
      const line=d*m.rules.line(side);
      const points=[],rank=[];
      const receiver=m.players[b.target];
      for(const p of own) {
        if(p===owner) continue;
        const point=path ? meet(p,path,!attacking) : {
          x:owner.x+owner.vx*skill.lead, z:owner.z+owner.vz*skill.lead
        };
        points[p.id]=point;
        if(p.role==='GK') continue;
        // The passer in a give-and-go should burst forward straight away,
        // even on the first tick when the ball is still at their feet.
        if(path && receiver && attacking && p.id===b.last && p.id===m.runner) continue;
        const score=dist(p,point)
          - (path && p===receiver ? 4 : 0)
          + (path && p.id===b.last && dist(p,b)>1 ? 5 : 0)
          - (!attacking ? 2*(ability(p,path?'interceptions':'aggression')-.75) : 0)
          + (owner && p.role==='DF' && b.x*d>-15 ? 4 : 0);
        rank.push({p,score});
      }
      rank.sort((a,b)=>a.score-b.score);
      const highPress=side===0 && (this.press || defence==='high') && owner && !attacking && !owner.held;
      const contain=side===0 && this.containing;
      const closers=highPress || contain ? rank.filter(({p})=>p.id!==m.selected) : rank;
      const primary=closers[0]?.p;
      const backup=closers[1]?.p;
      if(contain) this.helper=primary?.id ?? null;
      const urgent=side===1 && m.clock>4500 && m.score[1]<m.score[0];
      const lowBlock=defence==='deep' && !this.press && !contain && d*b.x>-28;
      const helpSelected=side===0 && primary?.id===m.selected && !lowBlock && defence!=='role';
      const pressTwo=highPress || skill.press>=4 || urgent || helpSelected;
      // A conservative block can still engage a close carrier but does not
      // drag the nearest midfielder upfield on a long chase.
      const engage=!lowBlock || d*b.x<0 || closers[0]?.score<8;
      const marked=new Set();
      for(const p of own) {
        let command;
        if(p===owner) command=this.carry(p,own,rivals,skill,line);
        else if(p.role==='GK') command=this.keeper(p,points[p.id],skill,path,owner);
        else if(path && (p===primary || p===receiver)) {
          const spot=points[p.id];
          command=move(p,spot.x,spot.z,skill.press>=2 || p===receiver);
        } else if(owner && !attacking && engage && (p===primary || (p===backup && pressTwo && closers[1].score<(highPress?24:12)))) {
          command=this.closeDown(p,owner,skill,p===primary,contain && p===primary);
        } else if(p.id===this.shortOption) {
          // Check back into a short passing lane without crowding the ball.
          const offset=direction(p.x-owner.x,p.z-owner.z);
          const x=Math.min(d*(owner.x+offset.x*5),line-.85);
          command=move(p,d*clamp(x,-50,50),clamp(owner.z+offset.z*5,-32,32),p.stamina>.12);
        } else if(attacking) {
          command=this.support(p,own,skill,line,urgent);
        } else {
          command=this.cover(p,rivals,owner,marked,skill);
        }
        // Build back a useful reserve instead of trying to sprint for one
        // stride every time the energy meter starts to refill.
        if(p.exhausted || p.sprintEnergy<.20) this.recovering.add(p.id);
        else if(p.sprintEnergy>=.58) this.recovering.delete(p.id);
        const urgentRun=path || p===primary || p===owner || p.role==='GK' || m.runner===p.id;
        if(command.sprint && (p.exhausted || !urgentRun && this.recovering.has(p.id))) command.sprint=false;
        this.plans[p.id]=command;
      }
    }

    support(p,own,skill,line,urgent) {
      const m=this.m,b=m.ball,d=m.dir(p.team),bx=b.x*d,wing=Math.abs(p.baseZ)>18;
      const run=m.runner===p.id && m.runUntil>m.time;
      const build=this.buildStyle(p);
      const positioning=ability(p,'positioning');
      let x,z;
      if(p.role==='DF') {
        x=clamp(.72*bx-18,-43,17);
        if(wing) x+=p.position==='CB'?4:8;
        z=p.baseZ*1.05+b.z*.16;
      } else if(p.role==='MF') {
        x=clamp(bx*.85+(p.slot===6?-9:3),-34,39);
        z=p.baseZ+b.z*.26;
      } else {
        x=Math.max(1,bx+(wing?13:19)+5*(positioning-.75));
        z=p.baseZ*clamp((47-bx)/26,.32,1.1)+b.z*.12;
        if(wing && p.position==='ST') z*=.8;
        if(bx>30 && Math.abs(b.z)>13) {
          // Occupy different depths for the near post, cutback and back post.
          x=wing ? 40 + (b.z*p.baseZ>0 ? -4 : 3) : 45;
          z=wing ? Math.sign(p.baseZ)*8 : Math.sign(b.z)*2;
        }
      }
      if(urgent) x+=6;
      if(p.team===0) {
        const nearSide=Math.abs(b.z)<2 ? p.slot===5 : b.z*p.baseZ>0;
        const box=p.role==='FW' && bx>30 && Math.abs(b.z)>13;
        // Preserve the near-post, far-post and cutback runs on a crossing
        // opportunity. Elsewhere each role has a distinct supporting depth.
        if(!box && build==='short') {
          if(p.role==='MF') {
            x=bx+(p.slot===6 ? -7 : 4);
            z=p.slot===6 ? b.z*.64 : b.z*.65+p.baseZ*.58;
          } else if(p.role==='DF') {
            x=wing ? bx-8 : bx-16;
            z=p.baseZ*.8+b.z*.34;
          } else {
            x=bx+(wing ? 8 : 13);
            z=p.baseZ*.7+b.z*.32;
          }
        } else if(!box && build==='slow') {
          // Leave a recycling option on each flank and a holding midfielder
          // behind the ball. Keep the front three close enough to receive.
          if(p.role==='DF') x-=wing ? 6 : 3;
          if(p.role==='MF') {
            x=bx+(p.slot===6 ? -9 : nearSide ? 5 : -2);
            z=p.baseZ*.75+b.z*.3;
          }
          if(p.role==='FW') {x=bx+(wing ? 9 : 15); z*=.85;}
        } else if(!box && build==='fast') {
          if(p.role==='DF') x+=wing ? 16 : 6;
          if(p.role==='MF') x+=p.slot===6 ? 5 : 12;
          if(p.role==='FW') {x+=9; z*=.8;}
        } else if(!box && build==='counter') {
          // Break with the front three and one supporting midfielder. Keep
          // the fullbacks back in case the first vertical pass is cut out.
          if(p.role==='FW') {x=bx+(wing ? 32 : 38); z*=.7;}
          if(p.role==='MF' && p.slot!==6 && nearSide) x=bx+14;
          if(p.role==='DF' && wing) x-=8;
        }
        x+=(this.mentality-3)*(p.role==='MF'?4:3);
        if(this.wide && Math.abs(p.baseZ)>12) z+=Math.sign(p.baseZ)*6;
      }
      // Players retain their assigned lane. Within it, a creator finds a
      // pocket inside, a holding midfielder sits deeper and a wide one overlaps.
      if(p.role==='MF' && p.slot!==6) {
        if(p.position==='CAM') {x+=1.5; z*=.85;}
        if(p.position==='CDM') {x-=3; z*=.9;}
        if(sameFlank(p,p.position)) z+=Math.sign(p.baseZ)*3;
      }
      if(run) x=51;
      for(const q of own) {
        if(q===p || Math.abs(q.x-d*x)>6 || Math.abs(q.z-z)>6) continue;
        z+=Math.sign(z-q.z || p.id-q.id)*(6-Math.abs(q.z-z))*.55;
      }
      // Remain available until the pass is made. Once kicked, meet() takes over.
      x=Math.min(x,line-.3-2.2*(1-positioning));
      const advance=build==='fast' || build==='counter' && p.role==='MF' && p.slot!==6 ||
        p.role==='FW' && skill.press>=2 && build!=='slow' && build!=='short';
      const sprint=run || advance && x-p.x*d>5 || p.x*d>line;
      return move(p,d*clamp(x,-48,48),clamp(z,-31,31),sprint && p.stamina>.18);
    }

    cover(p,rivals,owner,marked,skill) {
      const m=this.m,d=m.dir(p.team),b=m.ball,bx=d*b.x;
      const defence=p.team===0 ? this.defence : 'balanced';
      // Retreat centrally as a unit, keeping two banks of cover behind a press.
      const back=clamp(.68*bx-19+skill.press,-46,-4);
      const mid=clamp(.77*bx-5,-38,14);
      let x=p.role==='DF'?back:p.role==='MF'?mid:mid+15;
      let z=clamp(.77*p.baseZ+.34*b.z,-29,29);
      if(p.team===0) {
        if(defence==='high') {
          const line=clamp(.78*bx-6,-42,9);
          x=line+(p.role==='DF'?0:p.role==='MF'?10:22);
        } else if(defence==='deep') {
          const line=clamp(.53*bx-28,-47,-14);
          x=line+(p.role==='DF'?0:p.role==='MF'?9:p.slot===9?23:12);
          z=.62*p.baseZ+.27*b.z;
        } else if(defence==='role') {
          // The holding midfielder screens the central passing lane. The
          // wide forwards drop to challenge an overlapping fullback.
          if(p.slot===6) {
            x=back+6;
            z=b.z*.36;
          } else if(p.role==='FW' && p.slot!==9) x=mid+7;
        }
        x+=(this.mentality-3)*3+(this.press?4:0);
        if(this.wide) z=clamp(z+.18*p.baseZ,-31,31);
      }
      if(sameFlank(p,p.position)) {
        x-=2;
        z+=Math.sign(p.baseZ)*3;
      }
      const roles=defence==='role';
      if(roles ? p.slot!==6 && p.slot!==9 : p.role!=='FW') {
        const awareness=ability(p,'defensiveAwareness');
        let threat=null, nearest=(roles ? 22 : 11+skill.press)+6*(awareness-.75);
        const opposite=p.role==='DF' ? 'FW' : p.role==='FW' ? 'DF' : 'MF';
        for(const a of rivals) {
          if(a===owner || a.role==='GK' || marked.has(a.id) || d*a.x>x+10) continue;
          // Match the opposition's *current* channels so inverted wingers
          // pass from a fullback to a centre-back as they cut in.
          if(roles && (a.role!==opposite || p.role==='DF' &&
              (Math.abs(p.baseZ)>18)!==(Math.abs(a.z)>11))) continue;
          const cost=Math.abs(a.z-z)+.62*Math.abs(a.x*d-x);
          if(cost<nearest) { nearest=cost; threat=a; }
        }
        if(threat) {
          marked.add(threat.id);
          const lead=skill.lead*(.4+.8*awareness);
          if(roles) x=clamp((threat.x+threat.vx*lead)*d-1.3,x-12,x+7);
          else if(defence!=='high' || bx<-25) x=Math.min(x,threat.x*d-1.6);
          const tracking=(roles ? .92 : .45+skill.press*.09)+.3*(awareness-.75);
          z+=(threat.z+threat.vz*lead-z)*tracking;
        }
      }
      const sprint=p.x*d>x+5 && (bx<-10 || skill.press>=4 || defence==='deep' || roles) ||
        p.team===0 && (this.press || defence==='high') && p.stamina>.12 && Math.abs(p.x*d-x)>4;
      return move(p,d*clamp(x,-50,42),clamp(z,-32,32),sprint);
    }

    keeper(p,spot,skill,path,owner) {
      const m=this.m,d=m.dir(p.team),b=m.ball;
      const range=52.5+d*b.x;
      const positioning=ability(p,'gkPositioning');
      if(owner && owner.team!==p.team && range<4.5+2*positioning+skill.press && Math.abs(owner.z)<6) {
        // Narrow the angle on a breakaway. Hands are reserved for a loose ball.
        const rush=move(p,owner.x,owner.z,true);
        if(dist(p,owner)<1.6 && !p.cooldown && !owner.skillTime && m.rng()<skill.contest)
          rush.action='tackle';
        return rush;
      }
      if(path && d*spot.x<-37 && Math.abs(spot.z)<17 &&
         (dist(p,spot)<8 || b.target===p.id)) return move(p,spot.x,spot.z,true);
      // Step out along the line from the goal centre to the ball. A keeper
      // who reads angles poorly stays deeper and protects less of the near post.
      const depth=clamp(range*(.08+.08*positioning),1.1,5.7);
      const x=d*(-52.5+depth);
      let z=b.z*depth/Math.max(2,range);
      if(b.vx*d<-6 && range<25) {
        const t=clamp((x-b.x)/b.vx,0,skill.lead+.1*positioning);
        z=b.z+b.vz*t;
      }
      return move(p,x,clamp(z,-3.1,3.1),range<19);
    }

    closeDown(p,owner,skill,first,contain) {
      const m=this.m, distTo=dist(p,owner), d=m.dir(p.team);
      const fx=Math.cos(owner.angle), fz=Math.sin(owner.angle);
      const behind=(owner.x-p.x)*fx+(owner.z-p.z)*fz;
      const chasing=behind>.45;
      const t=clamp((distTo+(chasing ? .5 : -1.2))/8,0,skill.lead);
      const x=owner.x+owner.vx*t, z=owner.z+owner.vz*t;
      // The covering player blocks a return lane rather than chasing the same hip.
      if(!first && distTo>2.4) return move(p,x-d*3,z*.71,skill.press>=4 || p.team===0 && this.press);
      if(contain) {
        // Keep a teammate goal-side and close enough to block a pass. The
        // selected defender remains free to tackle or cover another runner.
        const cmd=move(p,x-d*1.15,z,distTo>3 && p.stamina>.12);
        cmd.jockey=distTo<=3;
        return cmd;
      }
      const sprint=skill.press>=3 || (skill.press===2 && d*p.x<-8) || distTo>13;
      const rear=behind/(distTo||1);
      if(!owner.held && distTo<3.3 && (rear>.72 || rear>-.55 && (owner.balance??1)>=.65)) {
        // Catch up on the nearest shoulder instead of reaching through the
        // player's back. Lead a moving hip to match speed through contact.
        const side=Math.sign((p.z-owner.z)*fx-(p.x-owner.x)*fz || p.baseZ || 1);
        const lead=clamp(skill.lead,.12,.22);
        const shoulder=move(p,owner.x+owner.vx*lead-fz*side*.82,
          owner.z+owner.vz*lead+fx*side*.82,sprint && p.stamina>.12);
        shoulder.jostle=distTo<1.65 && rear<=.72 && !p.cooldown;
        return shoulder;
      }
      const command=move(p,x,z,sprint && p.stamina>.12);
      if(p.cooldown>0 || owner.held) return command;
      const front=behind<0;
      const outside=d*p.x>-35 || Math.abs(p.z)>21;
      if(owner.skillTime>.1 && skill.press>=3) return command;
      const contest=Math.min(1,skill.contest*(.55+.6*ability(p,'aggression')));
      if(distTo<=1.66 && rear<=.72
         && m.rng()<contest) command.action='tackle';
      else if(front && outside && !p.yellow && distTo>1.85 && distTo<2.88 &&
        m.rng()<contest*.035) command.action='slide';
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
      const keeper=p.role==='GK', build=this.buildStyle(p), plan=passing[build];
      const urgent=near<(facing?3.9:2.3);
      const ready=held+1e-8>=reactionTime(p,skill) && !(p.cooldown>0);
      const caller=m.players[m.caller];
      if(ready && p.team===0 && caller && caller!==p && !caller.red && m.callUntil>m.time)
        return pass(p,caller,dist(p,caller)>24?'long':'short');
      const shotRange=13+skill.press*1.65+5*(ability(p,'longShots')-.75);
      if(ready && !wide && goal<shotRange && Math.abs(p.z)<(53-x)*1.35+2 &&
          (urgent || goal<12.5 || held>1.4)) return this.shoot(p,rivals,skill);

      const canPass=keeper ? held>.85 : held>plan.wait+skill.delay || urgent || wide;
      if(ready && canPass) {
        const vision=ability(p,'vision');
        const range=keeper ? 34+24*ability(p,'kicking') : Math.max(8,skill.vision+plan.range+16*(vision-.75));
        let best=null, value=-Infinity;
        for(const q of own) {
          if(q===p || q.role==='GK' || d*q.x>line-.08) continue;
          const length=dist(p,q), progress=d*q.x-x;
          if(length<4 || length>range || progress<(urgent?-18:-plan.back)) continue;
          const {space,lane}=room(p,q,rivals);
          const cross=wide && d*q.x>34 && Math.abs(q.z)<11;
          const high=length>24 || cross || (lane<1.6 && length>11);
          const through=q.role==='FW' && progress>4 && d*q.x<31 && d*q.vx>2.5 && space>3.5;
          const action=high ? (through?'lob':'long') : (through?'through':'short');
          const merit=progress*plan.forward+Math.min(space,8)*1.38-length*plan.distance
            - (high?5.6:Math.max(0,2.2-lane)*7) - Math.max(0,4-space)*3
            + (Math.abs(p.z)-Math.abs(q.z))*.19 + (through?4*vision:0) + (cross?11:0)
            + (m.rng()-.5)*skill.error*2.5;
          if(merit>value) { value=merit; best=pass(p,q,action); }
        }
        if(best && (keeper || value>(urgent ? .5 : wide ? 3 : plan.threshold-Math.min(held,4)))) return best;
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
      // A patient side can still break into an open channel in the attacking half.
      motion.sprint=(build!=='slow' || x>0) && skill.press>=2 && near>2.1 && p.stamina>.18;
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
        if(r.kind==='goalKick') merit=space-Math.abs(14+20*ability(p,'kicking')-length)*.65+.22*progress;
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
