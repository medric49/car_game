// Open-play support. Start from the team's shape, then give nearby players
// different passing angles and let deeper runners attack the remaining space.
(() => {
  'use strict';
  const F=globalThis.FL??={};
  if(typeof module!=='undefined' && module.exports) require('./ratings.js');
  const {ability}=F;
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const manual=(m,p)=>p.team===0 && p.id===m.selected && (m.playerLock || m.time<m.manualUntil);
  // Number of players checking towards the ball and their preferred distance.
  const styles={
    balanced:{links:2,range:11},
    short:{links:3,range:8},
    slow:{links:2,range:10},
    fast:{links:1,range:13},
    counter:{links:1,range:14}
  };

  // Test both the corridor for a ground pass and room for the first touch.
  function room(p,q,opponents,lead=.22) {
    const dx=q.x-p.x, dz=q.z-p.z, lengthSq=dx*dx+dz*dz||1;
    let space=12, lane=8;
    for(const d of opponents) {
      const x=d.x+d.vx*lead, z=d.z+d.vz*lead;
      space=Math.min(space,Math.hypot(q.x-x,q.z-z));
      const f=((x-p.x)*dx+(z-p.z)*dz)/lengthSq;
      if(f>0 && f<1) lane=Math.min(lane,Math.hypot(x-p.x-f*dx,z-p.z-f*dz));
    }
    return {space,lane};
  }

  class Support {
    constructor() {
      this.targets=new Map();
      this.links=new Set();
      this.reserved=[];
      this.reset();
    }

    reset() {
      if(this.call) this.call.callForPass=0;
      this.call=this.owner=null;
      this.links.clear();
      this.targets.clear();
      this.nextCall=0;
    }

    // A gesture is just an invitation. It never changes player control or
    // replaces a requested run, a one-two or an explicit call for the ball.
    tick(m,owner) {
      if(this.owner && (this.owner!==owner || m.phase!=='play')) this.reset();
      const p=this.call;
      if(!p) return;
      const t=m.time-this.started;
      if(t>=.9 || p.red || m.caller!=null || m.runner===p.id || manual(m,p)) {
        p.callForPass=0;
        this.call=null;
      } else p.callForPass=clamp(Math.min(t/.16,(.9-t)/.22),0,1);
    }

    signal(m,players) {
      const {owner,d,line,rivals}=this;
      let best=null, score=-Infinity;
      for(const p of players) {
        // Only invite a pass the carrier could actually play now.
        const range=dist(owner,p), progress=d*(p.x-owner.x);
        if(range<4 || range>23 || progress< -12 || p.x*d>line-.3 ||
           m.time-this.since<.16+.5*(1-ability(p,'reactions')) ||
           p.cooldown>0 || p.duelTime>0 || p.action==='slide' || p.action==='fall') continue;
        const lead=clamp(range/20,.16,1.15);
        const target={x:p.x+lead*p.vx,z:p.z+lead*p.vz};
        const {space,lane}=room(owner,target,rivals);
        if(space<3 || lane<1.7 || Math.abs(target.z)>33 || d*target.x>51) continue;
        const value=Math.min(space,6)+Math.min(lane,4)+.13*progress
          - .27*Math.abs(range-this.style.range)+2*ability(p,'positioning')
          + ability(p,'ballControl') - (p===this.previous ? 2 : 0);
        if(this.call===p) return;
        if(value>score) { best=p; score=value; }
      }
      if(this.call) {
        this.call.callForPass=0;
        this.call=null;
      }
      if(best && m.time>=this.nextCall) {
        this.call=best;
        this.previous=best;
        this.started=m.time;
        this.nextCall=m.time+1.7;
      }
    }

    // Choose the supporting players first. Others can then avoid occupying
    // the same receiving spot or hiding behind them along the same pass.
    arrange(ai,owner,own,rivals,line) {
      const m=ai.m, d=m.dir(owner.team), build=ai.buildStyle(owner);
      const wide=owner.team===0 && ai.wide;
      const mentality=owner.team===0 ? ai.mentality : 3;
      if(this.owner!==owner || this.build!==build || this.wide!==wide || this.mentality!==mentality) {
        this.reset();
        this.since=m.time;
        // Break near-ties consistently throughout a possession. Reading the
        // seed here does not consume any of the match's kick or tackle rolls.
        this.seed=m.seed;
      }
      this.owner=owner;
      this.d=d;
      this.line=line;
      this.build=build;
      this.wide=wide;
      this.mentality=mentality;
      this.style=styles[build];
      this.rivals=rivals;
      this.time=m.time;
      this.reserved.length=0;
      this.pressure=rivals.some(q=>dist(q,owner)<4.5);
      this.moving=Math.hypot(owner.vx,owner.vz)>1;
      const options=[];
      this.fixed=[];
      for(const p of own) {
        if(p===owner || p.role==='GK' || p.id===m.runner || p.id===ai.shortOption ||
          p.id===m.caller || manual(m,p)) {
          this.fixed.push(p);
          this.targets.delete(p.id);
          continue;
        }
        const cover=p.role==='DF' && (Math.abs(p.baseZ)<18 || build==='counter');
        const stretch=p.role==='FW' && (build==='fast' || build==='counter' || p.slot===9);
        const cost=dist(p,owner)+(cover ? 30 : stretch ? 10 : p.role==='MF' ? -4 : 0)
          -3*ability(p,'vision') - (this.links.has(p.id) ? 3 : 0);
        options.push({p,cost,cover});
      }
      options.sort((a,b)=>a.cost-b.cost);
      this.links.clear();
      for(const {p,cover} of options) {
        if(this.links.size>=this.style.links+(this.pressure && this.style.links===1 ? 1 : 0)) break;
        if(!cover && !(p.role==='FW' && owner.x*d>30 && Math.abs(owner.z)>13)) this.links.add(p.id);
      }
      const ordered=options.map(o=>o.p);
      if(m.caller==null && m.time>=this.since+.2 && (this.call || m.time>=this.nextCall))
        this.signal(m,ordered);
      return ordered.concat(this.fixed);
    }

    choose(p,base,limit) {
      const {owner,d,rivals,time,build}=this;
      const link=this.links.has(p.id);
      const positioning=ability(p,'positioning'), vision=ability(p,'vision');
      const reading=link ? .6*vision+.4*positioning : .75*positioning+.25*vision;
      const reaction=ability(p,'reactions');
      const width=Math.sign(p.baseZ || p.z-owner.z || d);
      const wing=Math.abs(p.baseZ)>18;
      const box=p.role==='FW' && owner.x*d>30 && Math.abs(owner.z)>13;
      const behind=base.x*d<owner.x*d;
      const moving=this.moving;
      const range=this.style.range-(this.pressure ? 2 : 0);
      const old=this.targets.get(p.id);
      const radius=(2+5*reading)*(box ? .4 : p.role==='DF' ? .65 : 1);
      const lead=.15+.35*vision;
      const plain=room(owner,base,rivals,lead);
      const blocked=plain.space<5 || plain.lane<2.8 || dist(owner,base)<5 ||
        this.reserved.some(q=>dist(base,q)<5);
      const offer=link && !box && (moving || blocked || this.pressure);
      const near=dist(owner,p);
      const forward=p.role==='FW' && !wing && moving && !box;
      const leadRun=offer && !this.pressure && this.style.links>1 && !behind && p.slot!==6 &&
        !this.reserved.some(q=>q.link && d*(q.x-owner.x)>2);
      const preference=Math.imul(this.seed ^ (p.id+1)*7919,0x9e3779b1)/2147483648;
      let best, high=-Infinity;
      const consider=(x,z,bias=0,hold=false,clearance)=>{
        const spot={x:d*clamp(x*d,-48,limit),z:clamp(z,-31,31)};
        const gap=dist(owner,spot);
        if(gap<4 && best) return;
        const {space,lane}=clearance || room(owner,spot,rivals,lead);
        const open=Math.min(space,5)+Math.min(lane,3)*1.8;
        let score=open*(.6+.6*reading)+bias-.12*dist(p,spot)-.16*dist(base,spot);
        score+=preference*clamp((spot.z-base.z)*d/10,-.55,.55);
        if(offer) score-=.65*Math.abs(gap-range);
        if(leadRun) score-=.42*clamp(5-d*(spot.x-owner.x),0,9);
        if(forward && !offer && this.pressure && build!=='counter') score-=.45*Math.max(0,gap-14);
        if(gap<5) score-=12;
        for(const q of this.reserved) {
          score-=Math.max(0,6-dist(q,spot))*1.8;
          const dot=(q.x-owner.x)*(spot.x-owner.x)+(q.z-owner.z)*(spot.z-owner.z);
          const alignment=dot/(q.gap*gap||1);
          score-=Math.max(0,alignment-.94)*48;
        }
        if(score>high) {high=score;best={...spot,hold,link,gap};}
      };
      consider(base.x,base.z,0,false,plain);
      // A short commitment to a spot on the pitch lets the carrier move
      // past the receiver. Break it early if the defender closes that lane.
      if(offer && old && old.link && time<old.until && dist(owner,old)>5 && dist(owner,old)<range+4) {
        consider(old.x,old.z,2.5,true);
      }
      const dx=base.x-owner.x, dz=base.z-owner.z, len=Math.hypot(dx,dz)||1;
      // Step out of the marker's shadow to either side of the passing line.
      if(blocked) for(const sign of [1,-1]) {
        const step=sign*d*radius/len;
        consider(base.x-dz*step,base.z+dx*step,-.7);
        consider(base.x-dz*step*.55,base.z+dx*step*.55,-.4);
      }
      if(offer) {
        // Approach diagonally and stagger the two sides of the triangle.
        const back=p.slot===6 || behind;
        const ahead=back ? -.58 : .58;
        const push=clamp(owner.vx*d*.45,-2,3)+(this.mentality-3)*2;
        const side=Math.abs(owner.z)>20 || p.slot===6 && Math.abs(owner.z)>3 ? -Math.sign(owner.z) : width;
        const bias=moving || this.pressure ? 2 : 0;
        for(const progress of [ahead,back ? -.85 : -.38]) {
          const z=owner.z+side*range*Math.sqrt(1-progress*progress);
          consider(owner.x+d*(push+progress*range),z,bias-(progress===ahead?0:1));
        }
        if(near<range+6) consider(p.x,p.z,1.35);
        if(near>6 && near<20) {
          // Change the angle early, before the runner has reached the
          // nominal shape. Particularly useful when a marker shadows a jog.
          const step=radius*d/near;
          const dx=p.x-owner.x, dz=p.z-owner.z;
          for(const side of [-1,1]) consider(p.x-side*dz*step,p.z+side*dx*step,.45);
        }
        // Check back and out of the carrier's channel, including a diagonal
        // infield return option when the winger is tight to the touchline.
        for(const lateral of [-1,1]) {
          const side=lateral*d;
          consider(owner.x+d*push,owner.z+side*range,.8);
          consider(owner.x+d*(push+range*.8),owner.z+side*range*.55,1);
        }
      } else if(!box && !this.wide && p.role==='FW' && moving) {
        // A winger can cut in, and a striker can peel towards either channel.
        const pace=ability(p,'acceleration')+ability(p,'sprintSpeed');
        const depth=(build==='short' || build==='slow' ? 1 : 4)*reading;
        for(const side of wing ? [-width] : [d,-d]) {
          consider(base.x+d*depth,base.z+side*radius,reading+pace-.5);
          if(forward && build!=='counter' && (this.pressure || blocked)) {
            consider(owner.x+d*12,owner.z+side*7,1.4);
          }
        }
      }
      // When the ball comes inside, offer an overlap down the vacated flank.
      // The far fullback and both centre backs keep their defensive cover.
      const overlap=p.role==='DF' && wing && p.position!=='CB' && width*owner.z>9 &&
        moving && !this.pressure && owner.x*d> -20 && owner.x*d<31 && near<19 &&
        (build==='fast' || build==='balanced') && p.stamina>.42 && !p.exhausted;
      if(overlap) consider(owner.x+7*d,width*29,6+ability(p,'crossing'));
      best.until=best.hold ? old.until : time+.6+.6*reaction;
      // A runner who is still behind a quick carrier needs a short burst
      // to get goal-side, even in a patient build-up.
      const catchUp=(leadRun || forward) && owner.vx*d>3 && d*(p.x-owner.x)<3*positioning;
      best.check=dist(best,p)>5 && p.stamina>.26 && (offer && (this.pressure || near>14) ||
        d*(best.x-owner.x)>3 && (overlap || catchUp));
      this.targets.set(p.id,best);
      this.reserved.push(best);
      return best;
    }
  }
  Object.assign(F,{Support,passingRoom:room});
})();
