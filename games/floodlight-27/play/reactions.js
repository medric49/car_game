// Follow through on a whistle using only the outgoing presentation copy.
(() => {
  'use strict';
  const F=globalThis.FL??={};
  const {min,max,abs,hypot,sin,cos,atan2}=Math;
  const clamp=(x,a,b)=>min(b,max(a,x));
  const gap=(p,q)=>hypot(p.x-q.x,p.z-q.z);
  const coast=(rate,dt)=>rate ? -Math.expm1(-rate*dt)/rate : dt;

  // Tackles are judged at the start of the action. Meet the moving carrier
  // with the extended boot before releasing the ball and unbalancing them.
  function challenge(scene,tackler,carrier){
    const slide=tackler.action==='slide';
    const reach=slide ? 1 : .86;
    const distance=gap(tackler,carrier);
    const closing=max(0,distance-reach);
    const delay=slide ? .15+.08*closing : .1+.08*closing;
    scene.contact=delay;
    // On a head-on collision the carrier checks their stride earlier.
    // Neither player should slide backwards to manufacture a boot gap.
    const closingSpeed=((tackler.x-carrier.x)*carrier.vx+(tackler.z-carrier.z)*carrier.vz)/(distance||1);
    const brake=max(6,closingSpeed/max(.08,closing));
    const drift=coast(brake,delay);
    const x=carrier.x+carrier.vx*drift, z=carrier.z+carrier.vz*drift;
    const angle=atan2(z-tackler.z,x-tackler.x);
    const extension=min(reach,hypot(x-tackler.x,z-tackler.z));
    scene.lunge={x:x-extension*cos(angle),z:z-extension*sin(angle),angle,brake,
      fall:slide || scene.severity>=.5};
  }

  function impact(scene,tackler,carrier){
    const {angle,fall}=scene.lunge;
    const dx=cos(angle), dz=sin(angle);
    const side=sin(angle-carrier.angle)<0 ? -1 : 1;
    carrier.duelPose='stumble';
    carrier.duelTime=F.Duels?.poseDuration??.45;
    carrier.duelSide=side;
    carrier.anim=carrier.skillTime=0;
    carrier.action='';
    // Send the hips away from the point of contact, with some of the
    // original momentum retained. A harder hit carries through the stumble.
    const impulse=fall ? 4.8 : 2.7;
    carrier.vx+=dx*impulse;
    carrier.vz+=dz*impulse;
    tackler.vx=dx*1.2;
    tackler.vz=dz*1.2;
  }

  function advance(p,dt,vx,vz,rate){
    // Exact integral of a velocity approaching its target exponentially.
    const progress=coast(rate,dt);
    const dx=vx*dt+(p.vx-vx)*progress, dz=vz*dt+(p.vz-vz)*progress;
    p.vx+=(vx-p.vx)*rate*progress;
    p.vz+=(vz-p.vz)*rate*progress;
    // Keep a run past the line clear of the posts, net and boards.
    const limit=abs(p.z)<4.1 ? 52.5 : 55;
    const x=clamp(p.x+dx,-limit,limit), z=clamp(p.z+dz,-36,36);
    p.travel=(p.travel||0)+hypot(x-p.x,z-p.z);
    p.x=x;
    p.z=z;
  }

  function followThrough(view,dt,t,offender,victim){
    const {scene,players,ball}=view;
    const {kind,lunge,contact}=scene;
    const scorer=players[view.scorer];
    const incident=victim||offender||ball;
    for(const p of players){
      if(p.red) continue;
      p.anim=max(0,(p.anim||0)-dt);
      if(!p.anim) p.action='';
      p.duelTime=max(0,(p.duelTime||0)-dt);
      if(!p.duelTime) p.duelPose='';
      p.callForPass=max(0,(p.callForPass||0)-dt*6);
      if(t>.12) p.shield=p.jockey=p.strafe=p.controlled=p.sprinting=false;
      if(lunge && p===offender && t<=contact){
        const remaining=contact-t+dt;
        p.vx=(lunge.x-p.x)/remaining;
        p.vz=(lunge.z-p.z)/remaining;
        p.angle=lunge.angle;
        advance(p,dt,p.vx,p.vz,0);
        continue;
      }
      if(lunge && p===victim && lunge.fall && t>contact+.075 && p.action!=='fall'){
        p.action='fall';
        p.anim=p.duration=max(1.3,1.35*(scene.duration-contact));
      }
      const delay=.12+(p.id%5)*.035;
      let vx=0, vz=0, rate=t<delay ? 1.1 : 4.5;
      let look=incident===p ? ball : incident, reaction='';
      if(lunge && (p===offender || p===victim)){
        rate=p===offender ? 6 : t<=contact ? lunge.brake : 3.8;
        look=p===offender ? victim : offender;
        if(t>contact+.28 && p.action!=='fall') reaction='appeal';
      } else if(kind==='goal' && t>delay){
        if(p.team===view.scoringTeam){
          reaction='cheer';
          // Peel away towards the corner. Teammates follow the scorer,
          // never the unlucky defender who put an own goal in the net.
          if(scorer===p){
            const flank=scene.flank??=Math.sign(p.z||ball.z||1);
            vx=clamp(Math.sign(ball.x)*48-p.x,-3.6,3.6);
            vz=flank*4.7;
          } else if(scorer?.team===p.team && p.role!=='GK'){
            look=scorer;
            const d=gap(p,scorer);
            const speed=clamp((d-1.7)*1.7,0,5.8);
            vx=(scorer.x-p.x)*speed/(d||1);
            vz=(scorer.z-p.z)*speed/(d||1);
          }
        } else {
          reaction=scorer===p ? 'disbelief' : 'dejected';
        }
      } else if(t>delay){
        if(scene.reason==='Handball' && offender===p) reaction='recoil';
        else if(scene.reason==='Offside' && offender===p) reaction='appeal';
        else if(kind==='halftime' || kind==='fulltime'){
          reaction=kind==='fulltime' && view.score?.[p.team]>view.score?.[1-p.team] ? 'cheer' : 'rest';
        } else if(offender && p.team!==offender.team && gap(p,incident)<10) reaction='signal';
        else if(kind==='goalKick' && p.id===ball.last) reaction='dejected';
      }
      // Finish saves, headers and follow-throughs before changing posture.
      if(!p.anim && !p.duelTime && !p.held && reaction){
        p.reaction=reaction;
        p.reactionWeight=min(1,(p.reactionWeight||0)+dt*3.1);
      }
      const locked=p.anim>0 || p.duelTime>0;
      if(locked) vx=vz=0;
      // Bend a celebratory run around the players still in its path.
      if(vx || vz) for(const q of players){
        if(q===p || q.red) continue;
        const d=gap(q,p);
        if(!d || d>2.5) continue;
        const nx=(q.x-p.x)/d, nz=(q.z-p.z)/d;
        const turn=max(0,vx*nx+vz*nz)*clamp((2.5-d)/1.3,0,1);
        const side=vx*nz>vz*nx ? 1 : -1;
        vx+=turn*(side*nz-nx);
        vz-=turn*(side*nx+nz);
      }
      advance(p,dt,vx,vz,rate);
      if(!locked && t>delay){
        const moving=hypot(p.vx,p.vz)>1;
        const angle=moving ? atan2(p.vz,p.vx) : atan2(look.z-p.z,look.x-p.x);
        const turn=angle-p.angle;
        p.angle+=clamp(atan2(sin(turn),cos(turn)),-dt*5,dt*5);
      }
    }
  }

  F.react=(view,dt)=>{
    const {scene,players}=view;
    const offender=players[scene.offender], victim=players[scene.victim];
    if(offender && victim && !scene.lunge) challenge(scene,offender,victim);
    if(!dt) return;
    const {elapsed,contact}=scene;
    if(scene.lunge && !scene.lunge.hit && elapsed>=contact){
      const before=clamp(contact-(elapsed-dt),0,dt);
      if(before) followThrough(view,before,contact,offender,victim);
      impact(scene,offender,victim);
      scene.lunge.hit=true;
      dt-=before;
    }
    if(dt>0) followThrough(view,dt,elapsed,offender,victim);
  };
})();
