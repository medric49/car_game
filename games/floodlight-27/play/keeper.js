(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  if (typeof module!=='undefined' && module.exports) require('./ratings.js');
  const {ability} = F;
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  const still = {x:0,z:0};
  function move(p,x,z,sprint) {
    // Ease into a covering position early enough to brake from a full sprint.
    const d = Math.max(2.1,Math.hypot(x-p.x,z-p.z));
    return {x:(x-p.x)/d,z:(z-p.z)/d,sprint};
  }
  function pose(p,name,seconds) {
    p.action = name;
    p.duration = p.anim = seconds;
  }

  // The home keeper can be commanded independently of the selected outfielder.
  // A lock gives the keeper the main stick until the user releases it.
  class Keeper {
    constructor(match) {
      this.m = match;
      this.locked = false;
      this.override = 'auto';
      this.dive = null;
      this.punchUntil = this.grabUntil = 0;
      this.penaltySide = 0;
    }
    get player() {
      // After a dismissal a surviving outfielder can take the gloves.
      return this.m.players.find(p=>p.team===0 && !p.red && p.role==='GK');
    }
    get mode() {
      const m = this.m;
      if (m.restart) {
        if (m.restart.kind==='penalty' && m.restart.team===1) return 'penalty';
        return 'auto';
      }
      if (m.ball.owner===this.player?.id) return 'ball';
      if (m.penalty?.team===1) return 'penalty';
      return this.locked ? 'lock' : this.override;
    }
    update(input) {
      const m = this.m;
      if (input.keeperToggle || (input.action==='switch' && this.locked)) {
        this.locked = !this.locked;
        m.manualUntil = 0;
        m.offBall = false;
        m.caller = m.queued = null;
        m.say(this.locked?'Goalkeeper control':'Outfield control',1.1);
      }
      if (m.restart) {
        this.dive = null;
        this.override = 'auto';
        this.punchUntil = this.grabUntil = 0;
        if (!m.restart.elapsed) this.penaltySide = 0;
        if (this.mode==='penalty') {
          // A flick may be over before the shot. Keep the last choice until contact.
          if (input.keeperDive || input.keeperZ) this.penaltySide = Math.sign(input.keeperZ || 0);
          m.saveSide = this.penaltySide || Math.sign(input.z || 0);
        }
        return;
      }
      const p = this.player;
      this.override = input.keeperMove || input.keeperCover ? 'move' : input.keeperRush ? 'rush' : 'auto';
      if (this.locked || m.ball.owner===p.id || m.penalty?.team===1) {
        m.selected = p.id;
        m.manualUntil = 0;
      }
      if (p.action!=='dive') this.dive = null;
      if (input.keeperPunch) this.punchUntil = m.time+.33;
      if (input.keeperCatch) this.grabUntil = m.time+.33;
    }

    command(p,input,automatic) {
      const m = this.m, b = m.ball, d = m.dir(0);
      if (b.owner===p.id) {
        if (p.action==='smother') return still;
        if (p.held && input.action==='drop') {
          p.held = false;
          p.anim = 0;
          p.action = '';
          // Released from the hands. It must touch someone else before another pickup.
          m.rules.backPass = p;
          m.rules.keeperTime = 0;
          m.queued = null;
          m.say('Ball at feet',1);
          return still;
        }
        if (!p.held && input.keeperCatch) {
          if (m.rules.canHandle(p)) {
            m.control(p,true);
            return still;
          }
          m.say('Play with feet',1);
        }
        // Let the player take a distribution or move with the ball first.
        // A keeper left unattended still plays the ball out automatically.
        if (this.locked || input.action || input.charging || input.x || input.z ||
            m.time-m.controlSince < 2.1) return input;
        return automatic;
      }
      if (p.action==='dive' || p.action==='smother') return still;
      if (m.penalty?.team===1) return this.defendPenalty(p);
      if (!p.cooldown && input.keeperDive) {
        this.dive = this.launch(p,input.keeperX || 0,input.keeperZ || 0);
        return still;
      }
      if (input.keeperAuto) return automatic;
      if (input.keeperMove && (input.keeperX || input.keeperZ)) {
        return {x:input.keeperX||0,z:input.keeperZ||0,sprint:input.sprint};
      }
      if (input.keeperCover || input.keeperMove) {
        const post = input.keeperCover==='center' ? 0 : -Math.sign(b.z)*2.7;
        return move(p,-d*51.1,post,true);
      }
      if (input.keeperRush) {
        const lead = clamp(distance(p,b)/18,0,.45);
        const cmd = move(p,b.x+b.vx*lead,b.z+b.vz*lead,true);
        if (m.players[b.owner]?.team===1 && distance(p,b)<1.4 && !m.rules.canHandle(p)) cmd.action='tackle';
        return cmd;
      }
      if (!this.locked) return automatic;
      if (input.jockey) {
        const pace = input.sprint ? .78 : .62;
        return {...input,x:(input.x||0)*pace,z:(input.z||0)*pace};
      }
      return input;
    }

    launch(p,x,z) {
      const m=this.m, b=m.ball;
      const heading=x || z ? Math.atan2(z,x) : Math.atan2(b.z-p.z,b.x-p.x);
      p.side=Math.abs(z)>=Math.abs(x) ? Math.sign(z)*m.dir(p.team) : 0;
      p.angle=heading-p.side*Math.PI/2;
      p.punch=p.team===0 && this.punchUntil>m.time;
      p.diveHeight=1.1;
      pose(p,'dive',.68);
      p.cooldown=.86;
      p.vx=p.vz=0;
      return {x:Math.cos(heading),z:Math.sin(heading)};
    }

    // Both keepers commit once, even if they guessed the wrong corner.
    defendPenalty(p) {
      const penalty=this.m.penalty;
      if (!p.cooldown && penalty.saveSide && !penalty.committed) {
        penalty.committed=true;
        const dive=this.launch(p,0,penalty.saveSide);
        if (p.team===0) this.dive=dive;
        else penalty.dive=dive;
      }
      return still;
    }

    // Keep a shuffling goalkeeper facing the attack. A committed dive cannot
    // be redirected by a later stick flick, and its reach fades on landing.
    afterMove(p,input) {
      const m = this.m;
      const dive=p.team===0 ? this.dive : m.penalty?.dive;
      if (dive && p.action==='dive') {
        const t = p.duration-p.anim;
        const step = Math.max(0,1-t/.4)*(5.3+3.6*ability(p,'diving'))/60;
        p.x += dive.x*step;
        p.z += dive.z*step;
      } else if (p.team===0 && p.action!=='smother' && p.action!=='dive' && m.ball.owner!==p.id &&
          (this.override==='move' || this.locked && (!input.sprint || input.jockey))) {
        p.angle = Math.atan2(m.ball.z-p.z,m.ball.x-p.x);
      }
    }

    // A one-on-one smother takes the ball only when the keeper can legally
    // handle it and the attacker has exposed it outside a protected touch.
    collect(owner) {
      const m = this.m, p = this.player;
      if (owner.team!==1 || owner.held || owner.skillTime>0 || p.cooldown ||
          (this.override!=='rush' && this.grabUntil<m.time) ||
          F.Duels.blocked(p,owner,m.ball,1.25,1.4) || !m.rules.canHandle(p)) return false;
      p.angle = Math.atan2(m.ball.z-p.z,m.ball.x-p.x);
      m.control(p,true);
      if (m.ball.owner===p.id) {
        pose(p,'smother',.74);
        p.cooldown = .74;
        p.vx = p.vz = 0;
        m.queued = null;
        m.say('Keeper claims it',1.2);
        this.carry(p);
      }
      return true;
    }
    carry(p) {
      const b = this.m.ball;
      const rise = clamp(1-2*p.anim/p.duration,0,1);
      const reach = .8-.45*rise;
      b.x = p.x+reach*Math.cos(p.angle);
      b.z = p.z+reach*Math.sin(p.angle);
      b.y = .4+.83*rise;
      b.vx = b.vy = b.vz = 0;
    }

    // Match.kick chooses a receiver and computes the pass. Change the release
    // point and flight here to match a bowl, overarm throw or drop kick.
    release(p,input) {
      const m = this.m, b = m.ball;
      const power = clamp(input.power??.5,0,1);
      const punt = input.action==='long' || input.action==='lob';
      const target = m.players[b.target];
      const range = target ? distance(target,p) : 8+power*14;
      const high = !punt && (input.action==='through' || range>20);
      const reach = punt ? .6 : high ? .4 : .55;
      const x = Math.cos(p.angle), z = Math.sin(p.angle);
      b.x = p.x+x*reach;
      b.z = p.z+z*reach;
      b.y = punt ? .65 : high ? 1.8 : .4;
      pose(p,punt?'punt':high?'hurl':'bowl',punt?.64:.54);
      if (punt) {
        // Match.kick has solved the arc and aim. A weaker kick travels less
        // far in that time, even if the keeper picked the right receiver.
        const pace = (.76+.32*ability(p,'kicking'))*(input.driven ? 1.24 : 1);
        b.vx *= pace;
        b.vz *= pace;
        if (input.driven) b.vy *= .68;
      } else {
        const speed = clamp((high ? 12 : 7)+power*6+range*.22,8,19)*(input.driven?1.28:1);
        b.vx = x*speed;
        b.vz = z*speed;
        const time = Math.min(1.85,-Math.log(Math.max(.1,1-.1*range/speed))/.1);
        b.vy = high ? clamp(4.905*time-1.69/Math.max(.15,time),0,8) : -.6;
      }
      if (this.locked && p.team===0) m.selected = p.id;
    }

    contact(p) {
      const m = this.m, b = m.ball;
      const dive=p.team===0 ? this.dive : m.penalty?.dive;
      const committed = dive && p.action==='dive';
      if (!m.rules.canHandle(p) || b.y>2.66 || p.action==='fall' ||
          (p.action==='dive' && !committed)) return false;
      const dir = m.dir(p.team);
      const incoming = -dir*b.vx>6;
      const diving = ability(p,'diving'), handling = ability(p,'handling');
      let reach = incoming ? 1.25+.84*diving : 1.05;
      const punch = p.team===0 && this.punchUntil>m.time;
      const grab = p.team===0 && this.grabUntil>m.time;
      const delta = b.z-p.z;
      if (committed) {
        const toward = dive.x*(b.x-p.x)+dive.z*delta;
        const t = p.duration-p.anim;
        reach = toward<-.18 ? .4 : .68+(.57+.6*diving)*clamp(Math.min(t/.14,(.55-t)/.16),0,1);
      } else if (m.penalty && m.penalty.team!==p.team) {
        reach = delta*m.penalty.saveSide>0 ? 1.8+.6*diving : .65;
      } else if (punch || grab) reach = punch ? 1.85 : 1.4;
      else if (p.team===0 && this.locked && incoming) reach = .83;
      else if (incoming && m.time-m.releasedAt<.3) {
        // A close strike gives little time to get both hands across. After
        // 300 ms the keeper has had time to set and can use their full reach.
        reach -= (1-ability(p,'reflexes'))*.55*(1-(m.time-m.releasedAt)/.3);
      }
      if (incoming && b.y>1.88) reach -= (b.y-1.88)*.6;
      const range = distance(p,b);
      if (range>reach || (incoming && (b.x-p.x)*dir>.74)) return false;
      // Even a good catcher may spill a driven strike. A deliberate grab
      // helps secure it but cannot extend the arms beyond their reach.
      const speed = Math.hypot(b.vx,b.vz), hard = speed>22;
      const spill = clamp((grab ? .2 : .5)+(speed-25)*.025+(.75-handling)*.8,.04,.98);
      const parry = punch || committed && (hard || range>1) ||
        incoming && (range>.82+.4*handling || b.y>2 || hard && m.rng()<spill);
      if (!parry) {
        m.control(p,true);
        if (incoming && m.phase==='play') m.say('Keeper gathers',1.3);
        return true;
      }
      if (m.rules.touch(p,'save')===false) return true;
      const lineDistance = 52.61-Math.abs(b.x);
      const fingertip = !punch && hard && lineDistance>.35 && Math.abs(delta)>.78 && m.rng()<.36;
      const side = Math.sign((fingertip ? b.z : delta) || 1);
      const lateral = 6+5*m.rng();
      const forward = punch ? 14 : fingertip ?
        -Math.min(8,lineDistance*lateral/Math.max(.75,4.85-Math.abs(b.z))) : 3+5*m.rng();
      p.diveHeight = b.y;
      p.punch = punch;
      if (!committed) {
        p.angle = dir===1 ? 0 : Math.PI;
        p.side = dir*side;
        pose(p,'dive',.7);
        p.cooldown = .7;
      }
      Object.assign(b,{owner:null,last:p.id,target:null,vx:dir*forward,
        vz:side*lateral,vy:2+3*m.rng(),curl:0});
      m.penalty = null;
      m.releasedAt = m.time;
      m.say(punch?'Punched clear':'Saved!',1.35);
      return true;
    }
  }
  F.Keeper = Keeper;
})();
