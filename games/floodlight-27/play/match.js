// Player conditioning and contact physics run on the same 60 Hz clock as the match.
(() => {
  'use strict';
  const F=globalThis.FL??={};
  if (typeof module!=='undefined' && module.exports) require('./ratings.js');

  // Sprint reserves use real seconds. Endurance uses the fraction of a match
  // played, so the same work rate costs the same in a 3- or 10-minute game.
  const resumeEnergy=.32, recoveryDelay=.38, slowdown=.72;
  // A full reserve adds three seconds of work, or one extra stamina point
  // at 75 endurance in a five-minute match.
  const reserveCost=3;

  function reset(p) {
    p.stamina=p.sprintEnergy=1;
    p.sprinting=p.exhausted=false;
    p.sprintDelay=p.sprintFade=p.boostUntil=p.nextBoost=0;
    return p;
  }

  function halftime(p) {
    const stamina=p.stamina;
    reset(p);
    p.stamina=Math.min(1,stamina+.12);
  }

  function rest(p,seconds,effort=0) {
    p.sprinting=false;
    p.sprintFade=p.boostUntil=0;
    const recover=Math.max(0,seconds-p.sprintDelay);
    p.sprintDelay=Math.max(0,p.sprintDelay-seconds);
    const rate=(.32-.13*effort)*(.65+.35*p.stamina)*(.76+.32*F.ability(p,'stamina'));
    p.sprintEnergy=Math.min(1,p.sprintEnergy+recover*rate);
    if (p.sprintEnergy>=resumeEnergy) p.exhausted=false;
  }

  // Returns how much of the extra sprint pace remains this frame. A player
  // who runs out coasts to a jog. Holding sprint cannot cycle the reserve.
  function run(p,m,input,effort,dt) {
    // Endurance is a fixed skill. The two live meters are fractions left in
    // this match. At 75 endurance a fresh sprint lasts about six seconds.
    const endurance=F.ability(p,'stamina');
    const energyBefore=p.sprintEnergy;
    let sprintTime=0;
    const wantsSprint=input.sprint && effort>.4 && !p.shield && !p.strafe && !p.held;
    if (!wantsSprint) {
      rest(p,dt,effort);
    } else if (p.exhausted) {
      p.sprintFade=Math.max(0,p.sprintFade-dt/slowdown);
    } else {
      if (input.boost && p.role!=='GK' && m.ball.owner===p.id &&
          p.stamina>.12 && p.sprintEnergy>.2 && m.time>=p.nextBoost) {
        p.boostUntil=m.time+.31;
        p.nextBoost=m.time+1.25;
        p.sprintEnergy-=.13;
        p.stamina-=.014*5/m.minutes;
      }
      p.sprinting=true;
      p.sprintDelay=recoveryDelay;
      const duration=(4.2+1.8*p.stamina)*(.85+.2*endurance);
      sprintTime=Math.min(dt,p.sprintEnergy*duration);
      p.sprintEnergy=Math.max(0,p.sprintEnergy-dt/duration);
      if (p.sprintEnergy===0) {
        p.exhausted=true;
        p.sprinting=false;
        p.sprintFade=1;
        p.boostUntil=0;
      }
    }
    // Charge only energy actually spent, including bursts and the last
    // partial step. Recharging the reserve never refunds match stamina.
    const spent=Math.max(0,energyBefore-p.sprintEnergy);
    const movement=effort*(p.controlled ? .69 : .24)*(dt-sprintTime);
    const work=movement+1.44*sprintTime+reserveCost*spent;
    p.stamina=Math.max(0,p.stamina-work*(1.45-.6*endurance)/(60*m.minutes));
    return p.sprinting ? 1 : p.sprintFade;
  }

  F.Fitness={reset,halftime,rest,run};
})();

(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const poseDuration = .45;

  function fresh() {
    return {balance:1, duelPose:'', duelTime:0, duelSide:1, pressureTime:0};
  }
  function tick(p,dt,stopped) {
    if (stopped) {
      if (p.duelTime || p.balance<1 || p.pressureTime) Object.assign(p,fresh());
      return;
    }
    p.duelTime = Math.max(0,p.duelTime-dt);
    if (!p.duelTime) p.duelPose = '';
    p.pressureTime = Math.max(0,p.pressureTime-dt);
    if (!p.pressureTime) p.balance = Math.min(1,p.balance+dt*(.5+.4*F.ability(p,'balance')));
  }
  function speed(p) {
    return 1-(1-p.balance)*.19-(p.duelPose==='stumble' ? .3*p.duelTime/poseDuration : 0);
  }
  function pose(p,kind,dx,dz,heading=p.angle) {
    p.duelPose = kind;
    p.duelTime = poseDuration;
    p.duelSide = dz*Math.cos(heading)-dx*Math.sin(heading)<0 ? -1 : 1;
  }
  function stumble(owner,p) {
    pose(owner,'stumble',owner.x-p.x,owner.z-p.z);
    owner.cooldown = Math.max(owner.cooldown,.36);
    owner.skillTime = 0;
  }

  // The ball may be within boot range even when a standing player is between
  // it and the challenger. Test the actual path to the ball, including tricks
  // that carry it to one side. A straight attempt through the body can foul,
  // but cannot win possession.
  function blocked(p,owner,ball,reach,maxHeight=.75) {
    const dx=ball.x-p.x, dz=ball.z-p.z, length=Math.hypot(dx,dz);
    if (length>reach || ball.y>maxHeight) return true;
    const x=owner.x-p.x, z=owner.z-p.z, along=dx*x+dz*z;
    const width=owner.shield ? .4 : .29;
    return along>0 && along<length*length && Math.abs(dx*z-dz*x)<width*length;
  }

  function jostle(m,owner,inputs,dt) {
    if (owner.held || owner.role==='GK' || owner.skillTime>0 || owner.duelPose==='stumble') return;
    const fx=Math.cos(owner.angle), fz=Math.sin(owner.angle);
    // Only the strongest contact counts. Two pressing defenders must not
    // drain balance twice as fast, or override each other's contact direction.
    let rival, nx, nz, strength=0;
    for (const p of m.players) {
      const cmd=inputs[p.id];
      if (!cmd?.jostle || p.team===owner.team || p.red || p.role==='GK' ||
          p.cooldown>0 || cmd.action==='tackle' || cmd.action==='slide') continue;
      const dx=owner.x-p.x, dz=owner.z-p.z, gap=Math.hypot(dx,dz);
      if (gap>1.2 || !gap) continue;
      const x=dx/gap, z=dz/gap, behind=x*fx+z*fz;
      // Meet the hip or shoulder. A player chasing directly behind has to
      // move alongside first. Approaching head-on is a tackle opportunity.
      const closing=x*(p.vx-owner.vx)+z*(p.vz-owner.vz);
      if (Math.abs(behind)>.72 || closing < -2) continue;
      const leverage=(1-.55*Math.abs(behind))*clamp((1.28-gap)/.32,0,1);
      const muscle=F.ability(p,'strength')-F.ability(owner,'strength');
      const pressure=F.ability(p,'aggression')-F.ability(owner,'balance');
      const power=leverage*clamp(1+muscle*.46+pressure*.29+
        (p.stamina-owner.stamina)*.2+(p.sprintEnergy-owner.sprintEnergy)*.12,.55,1.45);
      if (power>strength) {
        rival=p;
        nx=x;
        nz=z;
        strength=power;
      }
    }
    if (!rival) return;
    // Rotate out of the square-on jockey posture as the shoulders meet,
    // without snapping the feet or redirecting the player's running input.
    const delta=owner.angle-rival.angle;
    rival.angle+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.43,.43);
    if (!owner.duelTime || owner.duelPose!=='brace') {
      pose(rival,'jostle',nx,nz,owner.angle);
      pose(owner,'brace',-nx,-nz);
      const push=strength*(owner.shield ? .35 : 1.4);
      owner.vx+=nx*push;
      owner.vz+=nz*push;
      rival.vx-=nx*push*.5;
      rival.vz-=nz*push*.5;
    }
    owner.pressureTime=.24;
    owner.balance=Math.max(0,owner.balance-strength*dt*(owner.shield ? .22 : .96));
    if (owner.balance>0 || !m.rules.kick(owner,'touch')) return;

    // A heavy touch exposes a real moving ball. Neither player receives an
    // automatic turnover; the first one to reach it can take possession.
    stumble(owner,rival);
    const pace=Math.max(2.8,(owner.vx*fx+owner.vz*fz)*.8+1.8);
    Object.assign(m.ball,{target:null,vx:fx*pace-nx*.9,vz:fz*pace-nz*.9,vy:.45,curl:0});
    m.releasedAt=m.time;
    if (m.queued?.id===owner.id) m.queued=null;
  }
  F.Duels={poseDuration,fresh,tick,speed,jostle,stumble,blocked,pose};
})();

(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  if (typeof module!=='undefined' && module.exports) require('./keeper.js');
  const styles={
    buildUp:{balanced:'Balanced',short:'Short passing',counter:'Counter',fast:'Fast build-up',slow:'Slow build-up'},
    defence:{balanced:'Balanced',high:'High line',deep:'Deep / conservative shape',role:'Role-driven coverage'}
  };
  function teamStyles(selection) {
    return Object.fromEntries(Object.entries(styles).map(([phase,options])=>
      [phase, typeof selection?.[phase]==='string' && Object.hasOwn(options,selection[phase]) ?
        selection[phase] : 'balanced']));
  }
  const dt = 1 / 60, radius = .11, gravity = 9.81, drag = .10;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const unit = v => clamp(v, 0, 1);
  const length = Math.hypot;
  const distance = (p, q) => length(p.x - q.x, p.z - q.z);
  const kicks = new Set(['short','long','through','lob','shoot','chip']);
  // The first number is the duration in seconds. Each keyframe is
  // [fraction of move, metres forward, metres across] in the player's frame.
  // A negative side mirrors the entire sequence onto the other foot.
  const techniques = {
    skill:    [.50, [0,.46,0], [.4,.44,.025], [.72,.58,.31], [1,.55,0]],
    roll:     [.55, [0,.36,-.2], [.72,.36,.27], [1,.52,.09]],
    feint:    [.45, [0,.44,-.08], [.7,.54,.2], [1,.55,0]],
    roulette: [.68, [0,.40,0], [.45,.17,.12], [.82,.50,-.05], [1,.55,0]],
    elastico: [.54, [0,.40,.08], [.35,.35,.36], [.6,.43,-.34], [1,.55,-.08]],
    heel:     [.48, [0,.45,0], [.26,.1,.04], [.6,.6,0], [1,.55,0]],
    fake:     [.48, [0,.4,.07], [.57,.46,.28], [1,.55,0]],
    disguise: [.36, [0,.35,.03], [.4,.22,.42], [.76,.48,.19], [1,.55,0]],
    // These moves release a live ball at the last frame.
    rainbow:  [.76, [0,.34,0], [.28,-.23,.06]],
    flick:    [.38, [0,.38,.04], [.22,.32,.06]],
    knock:    [.34, [0,.54,.09]]
  };
  const tricks = new Set(Object.keys(techniques));
  function smooth(t) {
    const u=unit(t);
    return u*u*(3-2*u);
  }
  // Integrate the decaying spin used by freeBall(). Start the tangent
  // off target so the bending flight still finishes at the aim point.
  function bendOffset(curl,flight) {
    const decay=.82*flight;
    return -curl*(1+Math.expm1(-decay)/decay)/.82;
  }
  function touchOffset(frames, phase) {
    for (let i=2; i<frames.length; i++) {
      const [end,x,z] = frames[i];
      if (phase>end) continue;
      const [start,px,pz] = frames[i-1];
      const f = smooth((phase-start)/(end-start));
      return [px+f*(x-px), pz+f*(z-pz)];
    }
    return null;
  }
  const formation = [
    [-49,0],[-30,-23],[-33,-8],[-33,8],[-30,23],
    [-14,-16],[-19,0],[-14,16],[-6,-22],[-2,0],[-6,22]
  ];
  function action(p, name, duration) {
    p.action = name;
    p.duration = p.anim = duration;
  }
  function normal(x, z, fallback) {
    const n = length(x, z);
    return n > .001 ? [x/n, z/n] : [Math.cos(fallback), Math.sin(fallback)];
  }
  function aim(input, angle) {
    if (input.aimX || input.aimZ) return normal(input.aimX || 0, input.aimZ || 0, angle);
    return normal(input.x || 0, input.z || 0, angle);
  }
  // Angular spread in radians. Pressure increases error, especially for a
  // player with low composure. Roll once at contact, never in mid-flight.
  function spread(m,p,accuracy,base,pressure) {
    if (!m.restart) {
      for (const q of m.players) {
        if (q.red || q.team===p.team) continue;
        pressure = Math.max(pressure,1-distance(q,m.ball)/4);
      }
    }
    const nerves = pressure*(1-F.ability(p,'composure'));
    return base*(.1+1.08*(1-accuracy)+.8*nerves)*(1.5-.5*p.stamina);
  }
  function player(member, team, slot) {
    return F.Fitness.reset({
      ...member, attributes:{...member.attributes}, assignedPosition:member.position, callForPass:0,
      ...F.Duels.fresh(), id:team*11+slot, team, slot, yellow:0, red:false,
      action:'', anim:0, duration:0, travel:0, held:false, side:1, cooldown:0, skillTime:0
    });
  }

  class Match {
    constructor({home, away, level=3, minutes=5, seed=123, styles}) {
      this.teams = [home, away];
      this.styles = teamStyles(styles);
      this.kits = F.kits(home, away);
      this.level = clamp(Math.round(level), 1, 5);
      this.minutes = minutes;
      this.seed = seed >>> 0;
      this.bench = this.teams.map(team => team.squad.slice(11));
      this.players = this.teams.flatMap((team,i) => team.squad.slice(0,11).map((member,j) => player(member,i,j)));
      this.subLimit = home.kind === 'country' && away.kind === 'country' ? 8 : 6;
      this.subs = [0,0];
      this.windows = [0,0];
      this.usedWindow = [null,null];
      this.score = [0,0];
      this.stats = this.teams.map(() => ({shots:0, passes:0, fouls:0, corners:0, possession:0}));
      this.ball = {x:0,y:radius,z:0,vx:0,vy:0,vz:0,curl:0,travel:0,owner:null,last:null,target:null};
      this.prevBall = {x:0,y:radius,z:0};
      this.selected = 9;
      this.half = 1;
      this.time = this.clock = this.added = 0;
      this.notice = '';
      this.noticeUntil = this.callUntil = this.runUntil = this.manualUntil = 0;
      this.runner = this.caller = this.queued = null;
      this.playerLock = false;
      this.phase = 'restart';
      this.restart = null;
      this.resetFormation();
      this.rules = new F.Rules(this);
      this.rules.restart('kickoff', 0, 0, 0);
      this.ai = new F.AI(this);
      this.keeper = new F.Keeper(this);
    }
    dir(team) { return team === this.half-1 ? 1 : -1; }
    setStyles(next) {
      this.styles=teamStyles({...this.styles,...next});
      this.ai.next[0]=0;
    }
    rng() {
      this.seed = (Math.imul(this.seed,1664525) + 1013904223) >>> 0;
      return this.seed / 4294967296;
    }
    say(text, seconds=2) {
      this.notice = text;
      this.noticeUntil = this.time + seconds;
    }
    resetFormation() {
      for (const p of this.players) {
        const dir = this.dir(p.team);
        p.baseX = p.x = formation[p.slot][0] * dir;
        p.baseZ = p.z = formation[p.slot][1] * dir;
        p.angle = dir > 0 ? 0 : Math.PI;
        p.vx = p.vz = 0;
      }
    }
    advance() {
      if (this.phase === 'goal' || this.phase === 'halftime') this.rules.advance();
    }
    canSub(team) {
      if (!['restart','halftime','goal'].includes(this.phase) || !this.bench[team]?.length) return false;
      return this.subs[team] < this.subLimit &&
        (this.phase === 'halftime' || this.windows[team] < 3 || this.usedWindow[team] === this.stoppage);
    }
    substitute(team, id, benchIndex) {
      const p = this.players[id];
      if (!this.canSub(team) || !p || p.red || p.team !== team || !Number.isInteger(benchIndex)) return false;
      const replacement = this.bench[team][benchIndex];
      if (!replacement) return false;
      if (this.phase !== 'halftime' && this.usedWindow[team] !== this.stoppage) {
        this.usedWindow[team] = this.stoppage;
        this.windows[team]++;
      }
      this.subs[team]++;
      this.bench[team].splice(benchIndex, 1);
      // Natural position and ability belong to the incoming player. Keep the
      // slot, assigned position and duties, even when replacing a keeper.
      const oldName = p.name, role = p.role;
      Object.assign(p, replacement, {attributes:{...replacement.attributes}}, F.Duels.fresh(),
        {role, yellow:0, travel:0, cooldown:0, skillTime:0, action:'', anim:0, callForPass:0});
      F.Fitness.reset(p);
      this.rules.refreshTaker(team);
      // A CPU change must not hide the referee's explanation of the stoppage.
      if (!team || !this.notice) this.say(replacement.name + ' on for ' + oldName);
      return true;
    }

    // Rank teammates by bearing and range, then lead the receiver rather than
    // steering a ball already in flight. A defender can still intercept it.
    receiver(p, input, kind) {
      const explicit = this.players[input.target];
      if (explicit && explicit !== p && !explicit.red && explicit.team === p.team) return explicit;
      const dir = this.dir(p.team);
      const through = kind === 'through' || kind === 'lob';
      const long = kind === 'long' || kind === 'lob';
      let [ax,az] = aim(input, p.angle);
      const directional = !!(input.aimX || input.aimZ || input.x || input.z);
      if (!directional && this.restart?.kind === 'corner') [ax,az] = normal(42*dir-p.x,-p.z,p.angle);
      const range = (long ? 22 : 5) + (input.power ?? .5)*(long ? 30 : 14);
      let best = null, cost = Infinity;
      for (const q of this.players) {
        if (q.team !== p.team || q === p || q.red) continue;
        const dx = q.x-p.x, dz = q.z-p.z, d = length(dx,dz);
        if (d < .5) continue;
        const alignment = (dx*ax+dz*az)/d;
        const value = this.restart?.kind === 'kickoff' && kind === 'short' ? d :
          (1-alignment)*(directional ? 28 : 9) + Math.abs(d-range)*.6
          + (q.role === 'GK' ? 9 : 0) - (through ? .25*dx*dir : 0) - (q.id === this.runner ? 8 : 0);
        if (value < cost) { cost = value; best = q; }
      }
      return best;
    }

    kick(p, input, header=false) {
      const distribution = p.held && p.role==='GK';
      if (distribution && ['shoot','chip'].includes(input.action)) input = {...input,action:'long'};
      const b = this.ball, r = this.restart, dir = this.dir(p.team);
      const penalty = r?.kind === 'penalty', throwing = r?.kind === 'throw';
      let kind = input.action;
      if (penalty && kind !== 'chip') kind = 'shoot';
      if (throwing && (kind === 'shoot' || kind === 'chip')) kind = 'long';
      const shot = kind === 'shoot' || kind === 'chip';
      const canStyle = !header && !throwing && !penalty && !p.held && kind !== 'chip';
      const powerShot = canStyle && shot && input.powerShot;
      const finesse = canStyle && shot && !powerShot && input.finesse;
      const flair = canStyle && input.flair && !powerShot && !finesse;
      const loft = canStyle && kind === 'long' && input.high;
      const precision = canStyle && input.precision && (kind === 'through' || kind === 'lob');
      const driven = canStyle && !shot && !precision && input.driven;
      const clear = canStyle && input.clear && !r;
      p.kickStyle = powerShot ? 'power' : finesse ? 'finesse' : clear ? 'clear' :
        flair ? 'flair' : driven ? 'driven' : precision ? 'precision' : loft ? 'high' : kind;
      const power = unit(input.power ?? .5);
      const lift = unit(input.lift ?? .45);
      const assisted = !input.aimX && !input.aimZ;
      let [ax,az] = aim(input, p.angle);
      let speed, vertical, target = null, curl = 0, correction = 0;
      let accuracy, pressure = 0;
      const bend = .4+.8*F.ability(p,'curve');
      if (clear) {
        // Get the ball away from danger. A clearance needn't have a receiver.
        [ax,az] = normal(dir*Math.max(.37,dir*(input.x || 0)),input.z || 0,p.angle);
        speed = 19 + 7*power;
        vertical = 8 + 5*power;
        accuracy = F.ability(p,'longPassing');
      } else if (shot) {
        const dx = Math.max(.8, 52.5-dir*b.x);
        const range = length(dx,b.z);
        const far = unit((range-15)/10);
        // Blend the two shooting skills across the edge of the box, with
        // special techniques replacing open-play finishing when applicable.
        accuracy = penalty ? F.ability(p,'penalties') :
          r?.kind==='free' ? F.ability(p,'freeKicks') :
          b.y>.35 ? F.ability(p,'volleys') :
          (1-far)*F.ability(p,'finishing')+far*F.ability(p,'longShots');
        pressure = penalty ? 1 : .6*unit((20-range)/12);
        const side = Math.sign(input.z || -b.z || (this.rng()-.5));
        // Movement-only shots aim for a side of the goal. A deliberate set-piece
        // direction is always honoured, including wide and high attempts.
        if (assisted) {
          const goalZ = side * (finesse ? 3.05 : input.z ? 2.85 : 1.5);
          [ax,az] = normal(dir*dx,goalZ-b.z,p.angle);
        }
        const distanceToLine = dx / Math.max(.35, dir*ax);
        // A chip arrives on the descent. Solve for the launch speed including
        // drag, then solve the vertical arc to the chosen height on the line.
        speed = kind === 'chip' ? clamp(distanceToLine / (1.62-.43*power),5,22)
          : powerShot ? 22+17*power : finesse ? 16+11*power
          : (17+16*power) * (header ? .72 : 1);
        if (kind!=='chip' && !header) speed *= .79+.28*F.ability(p,'shotPower');
        const flight = Math.min(1.9,-Math.log(Math.max(.1,1-drag*distanceToLine/speed))/drag);
        const height = .12 + lift*2.48 + (!r && finesse ? .38 : 0);
        vertical = (height-b.y) / Math.max(.13,flight) + .5*gravity*flight;
        vertical = clamp(vertical,-6,13.5);
        // Spin is relative to the attacking direction, so changing ends
        // rotates the complete trajectory, including its bend.
        if (finesse || flair) curl = Math.sign(az || side)*dir*(finesse ? .54 : -.38)*bend;
        else if (r?.kind==='free') curl = clamp(-az*dir*.6,-.21,.21)*bend;
        if (curl) correction = bendOffset(curl,flight);
      } else {
        const high = kind === 'long' || kind === 'lob' || throwing;
        const deep = kind === 'through' || kind === 'lob';
        target = precision ? null : this.receiver(p,input,kind);
        let range = (high ? 18 : 7) + (high ? 33 : 13)*power;
        if (throwing) range = kind === 'long' ? 14+power*13 : 5+power*11;
        const freeAim = r && !assisted && !Number.isInteger(input.target) && r.kind !== 'kickoff';
        if (target) {
          const lead = clamp(distance(b,target)/20,.16,1.15);
          const run = deep ? (kind === 'lob' ? 9 : 6) + 6*power : 0;
          const dx = clamp(target.x+lead*target.vx+dir*run,-51.7,51.7)-b.x;
          const dz = clamp(target.z+lead*target.vz+(deep ? az*3 : 0),-33.6,33.6)-b.z;
          const d = Math.max(.1,length(dx,dz));
          if (!freeAim || (ax*dx+az*dz)/d > .92) {
            ax = dx/d;
            az = dz/d;
            range = clamp(d,2,throwing ? 28 : high ? 58 : 35);
          } else target = null;
        }
        const cross = r?.kind==='corner' || high && !throwing && !r && Math.abs(b.z)>12 && b.x*dir>20;
        const punt = p.role==='GK' && (r?.kind==='goalKick' || high && !throwing);
        const longPass = high && !throwing || range>22;
        const technique = punt ? 'kicking' : cross ? 'crossing' : longPass ? 'longPassing' : 'shortPassing';
        accuracy = F.ability(p,technique);
        if (deep) accuracy = .65*accuracy+.35*F.ability(p,'vision');
        if (high) {
          const h = Math.min(9, .8 + range*(kind === 'lob' ? .16 : .1)) * (.67+.72*lift)
            * (driven ? .48 : loft ? 1.56 : 1);
          vertical = Math.sqrt(2*gravity*h);
          const flight = (vertical + Math.sqrt(vertical**2 + 2*gravity*(b.y-radius))) / gravity;
          speed = clamp(range*drag/(1-Math.exp(-drag*flight))*(.88+.19*power), 4, throwing ? 21 : driven ? 34 : 30);
          if (punt && !distribution) speed *= .79+.28*F.ability(p,'kicking');
          if (flair) {
            curl = -.32 * Math.sign(az || p.side) * dir * bend;
            correction = bendOffset(curl,flight);
          }
        } else {
          speed = clamp(Math.sqrt(2*2.6*range + (4+8*power)**2)+range*.15,7,26);
          if (driven) speed = Math.min(30, speed*1.32);
          // A flair pass lifts the ball just over a planted boot.
          vertical = header ? -1 : flair ? Math.min(3,range*.2) : 0;
        }
      }
      if (header) accuracy = F.ability(p,'heading');
      const scatter = powerShot ? .31 : finesse ? .075 : precision ? .01 : shot ? .14 : .07;
      const deviation = spread(this,p,accuracy,scatter,pressure);
      if (this.rules.kick(p,header ? 'header' : kind) === false) return;
      if (!clear) this.stats[p.team][shot ? 'shots' : 'passes']++;
      const error = (this.rng()-.5)*deviation;
      const angle = Math.atan2(az,ax)+correction+error;
      Object.assign(b,{owner:null,last:p.id,vx:Math.cos(angle)*speed,vz:Math.sin(angle)*speed,
        vy:vertical,curl,target:target?.id ?? null});
      this.releasedAt = this.time;
      if(r?.wall && shot){
        // Time the pose to the crossing of the 9.4 m wall. Keep the landing
        // independent of possession and deflections at the point of impact.
        const arrival=-Math.log1p(-drag*9.4/speed)/drag;
        const height=b.y+(vertical-.5*gravity*arrival)*arrival;
        const facing=Math.atan2(-r.z,dir*52.5-r.x);
        if(height>.9 && Math.cos(angle+.5*curl*arrival-facing)>.98){
          for(const id of r.wall){
            const defender=this.players[id];
            defender.wallAt=this.time+arrival;
            defender.wallFacing=defender.angle;
          }
        }
      }
      this.penalty = penalty ? {team:p.team, saveSide:this.saveSide || 0} : null;
      p.angle = angle;
      // Plant behind the actual delivery, including short corners and
      // sideways passes. The mark and the shot vector stay fixed.
      if (r && !throwing) {
        p.x = b.x - .76*Math.cos(angle);
        p.z = b.z - .76*Math.sin(angle);
      }
      p.held = false;
      p.skillTime = 0;
      p.cooldown = .27;
      action(p,throwing ? 'throw' : header ? 'head' : 'kick',throwing || header ? .6 : .4);
      if (distribution) this.keeper.release(p,input);
      if (p.team === 0 && target && target.role !== 'GK' && !this.keeper.locked && !this.playerLock) {
        this.selected = target.id;
        this.manualUntil = this.time + .55;
        if (input.oneTwo && kind === 'short' && !r && p.role !== 'GK') {
          this.runner = p.id;
          this.runUntil = this.time + 3.6;
          this.ai.shortOption = null;
        }
      }
      if (p.team === 1) this.manualUntil = 0;
      if (p.team === 0) this.caller = null;
      this.queued = null;
    }

    trick(p, input) {
      const name = input.action;
      const x = input.skillX ?? input.x ?? 0, z = input.skillZ ?? input.z ?? 0;
      const side = Math.sign(input.skillSide || z*Math.cos(p.angle) - x*Math.sin(p.angle));
      p.side = (side || -p.side)*(name === 'elastico' ? -1 : 1);
      if (name === 'knock' && length(x,z)>.1) p.angle = Math.atan2(z,x);
      p.exitAngle = (name === 'disguise' || name === 'fake') && length(x,z)>.2 ? Math.atan2(z,x) : null;
      p.skillAngle = p.angle;
      p.skillReleased = false;
      p.skillTime = techniques[name][0];
      action(p,name,p.skillTime);
      p.cooldown = name === 'rainbow' ? .31 : name === 'disguise' ? .16 : .26;
      p.stamina = Math.max(0,p.stamina-.014*5/this.minutes);
    }
    skillMove(p) {
      // Route in the frame of the initial touch, independently of body yaw.
      const phase = 1 - p.skillTime/p.duration;
      const a = p.skillAngle;
      let forward = 4, lateral = 0;
      switch (p.action) {
        case 'roll': forward=1; lateral=4.6; break;
        case 'skill': forward=5; lateral=phase<.36 ? -2 : 4; break;
        case 'feint': forward=phase<.34 ? -.7 : 7.3; lateral=phase<.34 ? .4 : 2.3; break;
        case 'fake':
          if (phase<.35) return [.3*Math.cos(a),.3*Math.sin(a)];
          if (p.exitAngle===null) { forward=4.6; lateral=4.7; break; }
          // The fake shot and first touch can both exit in the stick direction.
          // fall through
        case 'disguise': {
          // Let the ball go across the body before turning the shoulders.
          const delta=p.exitAngle-a;
          p.angle=a+Math.atan2(Math.sin(delta),Math.cos(delta))*smooth((phase-.4)/.6);
          return [6.2*Math.cos(p.exitAngle),6.2*Math.sin(p.exitAngle)];
        }
        case 'roulette':
          p.angle=a+p.side*2*Math.PI*smooth((phase-.08)/.82);
          forward=phase<.32 ? 1 : 4.6;
          lateral=3.9*Math.sin(Math.PI*phase);
          break;
        case 'elastico': forward=phase<.42 ? 2.5 : 5.4; lateral=phase<.36 ? 3.2 : -5.1; break;
        case 'heel': forward=phase<.28 ? .6 : 7.9; break;
        case 'rainbow': forward=phase<.28 ? 1.4 : 5.5; break;
        case 'knock': forward=8.8; break;
        case 'flick': forward=1.5; break;
      }
      lateral *= p.side;
      return [forward*Math.cos(a)-lateral*Math.sin(a),forward*Math.sin(a)+lateral*Math.cos(a)];
    }
    move(p, input) {
      const b = this.ball, dribbling = b.owner === p.id;
      let x = input.x || 0, z = input.z || 0;
      const outfield = p.role !== 'GK';
      const carrier = this.players[b.owner];
      const defending = outfield && carrier && carrier.team !== p.team;
      const contain = defending && input.contain;
      if (contain) {
        // Approach the goal side of the ball. Brake just outside tackle range
        // and let the stick bias coverage toward a passing lane.
        const dx = carrier.x-p.x-1.45*this.dir(p.team);
        const dz = carrier.z-p.z;
        x = dx*.83+x*.52;
        z = dz*.83+z*.52;
      }
      const magnitude = Math.max(1,length(x,z));
      x /= magnitude;
      z /= magnitude;
      p.shield = !!(dribbling && outfield && input.shield);
      p.jockey = !!(outfield && !dribbling && (contain || input.jockey));
      p.strafe = !!(dribbling && outfield && !p.shield && !input.sprint && input.strafe);
      p.controlled = !!(dribbling && outfield && !p.shield && !input.sprint && !p.strafe && input.controlled);
      const sliding = p.action === 'slide' && p.anim > 0;
      const grounded = p.action === 'fall' || p.action === 'dive' || p.action === 'smother';
      const effort = sliding || grounded ? 0 : length(x,z);
      const sprint = F.Fitness.run(p,this,input,effort,dt);
      const burst = p.sprinting && dribbling && this.time<p.boostUntil;
      const pace = p.shield ? 2.9 : p.strafe ? 3.85 : p.jockey ? 4.6+2.6*sprint :
        burst ? 10.15 : p.controlled ? 6.9 : 5.8+2.6*sprint;
      // Separate the first steps from top speed. The pace gap between two
      // players grows on a sprint and shrinks to a small difference at a jog.
      const topSpeed = F.ability(p,'sprintSpeed');
      const agility = F.ability(p,'agility');
      let speed = pace * (1+(topSpeed-.75)*(.08+.24*sprint)) * (.79+.21*p.stamina);
      if (dribbling) speed *= p.held ? .57 : .77+.17*F.ability(p,'dribbling');
      speed *= F.Duels.speed(p);
      if (sliding) {
        x = Math.cos(p.angle);
        z = Math.sin(p.angle);
        speed = 9 * p.anim/p.duration;
      } else if (grounded) {
        speed = 0;
      } else if (p.skillTime > 0 && (dribbling || b.last===p.id && b.target===p.id)) {
        [x,z] = this.skillMove(p);
        speed = 1;
      }
      const dx = speed*x-p.vx, dz = speed*z-p.vz;
      // Braking is quicker than a full-speed change of direction. Close
      // control trades top speed for a tighter turning radius.
      const braking = length(x,z)<.08;
      const response = sliding || p.skillTime > 0 || burst ? 53 : !outfield ? 27 :
        p.controlled || p.jockey || p.strafe ? 38 : braking ? 34 :
        sprint && length(p.vx,p.vz)>5.7 ? 19 : 27;
      const turning = p.vx*x+p.vz*z < 0;
      const mobility = sliding || grounded || p.skillTime>0 ? 1 :
        turning || braking ? .7+.4*agility : .64+.48*F.ability(p,'acceleration');
      const ratio = Math.min(1, response*mobility*dt/(length(dx,dz) || 1));
      p.vx += dx*ratio;
      p.vz += dz*ratio;
      if (!sliding && p.skillTime <= 0 && !['kick','throw','head','dive','fall','smother'].includes(p.action)) {
        let facing = length(x,z) > .08 ? Math.atan2(z,x)
          : dribbling ? p.angle : Math.atan2(b.z-p.z,b.x-p.x);
        // Open up to receive when settling into a pocket. A runner at full
        // speed still faces the direction of travel.
        if (p.callForPass>0 && !dribbling && length(p.vx,p.vz)<2.5) {
          facing = Math.atan2(b.z-p.z,b.x-p.x);
        }
        if (p.jockey) facing = Math.atan2(b.z-p.z,b.x-p.x);
        if (p.strafe) facing = Math.atan2(-p.z,52.5*this.dir(p.team)-p.x);
        if (input.disguise && b.owner===null && outfield) facing = this.dir(p.team)>0 ? 0 : Math.PI;
        if (p.shield) {
          let nearest=3.8;
          for (const rival of this.players) {
            if (rival.team===p.team || rival.red) continue;
            const gap=distance(p,rival);
            if (gap<nearest) {
              facing=Math.atan2(p.z-rival.z,p.x-rival.x);
              nearest=gap;
            }
          }
        }
        const delta = facing-p.angle;
        const turn = (p.controlled || p.jockey || p.shield ? .31 : outfield && p.sprinting ? .16 : .21)
          * (.64+.48*agility);
        p.angle += clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-turn,turn);
      }
      p.x += p.vx*dt;
      p.z += p.vz*dt;
      p.travel += length(p.vx,p.vz)*dt;
    }
    separate() {
      // Symmetric separation allows shoulders to meet while limiting overlap.
      for (let i=0;i<this.players.length;i++) {
        const a = this.players[i];
        if (a.red) continue;
        for (let j=i+1;j<this.players.length;j++) {
          const b = this.players[j];
          if (b.red) continue;
          const dx = a.x-b.x, dz = a.z-b.z;
          const d2 = dx*dx+dz*dz;
          if (d2 >= .64) continue;
          const d = Math.sqrt(d2);
          const factor = (.8-d)*.5/(d || 1);
          a.x += d ? factor*dx : .4;
          a.z += factor*dz;
          b.x -= d ? factor*dx : .4;
          b.z -= factor*dz;
        }
        a.x = clamp(a.x,-52.46,52.46);
        a.z = clamp(a.z,-33.96,33.96);
        if (a.held) {
          a.x = clamp(a.x*this.dir(a.team),-52,-36.5)*this.dir(a.team);
          a.z = clamp(a.z,-19.65,19.65);
        }
      }
    }

    control(p, hands=false) {
      if (this.rules.touch(p,hands ? 'catch' : 'control') === false) return;
      const b = this.ball;
      Object.assign(b,{last:p.id, owner:p.id, target:null, curl:0, vx:0,vy:0,vz:0});
      this.penalty = null;
      p.held = hands;
      if (hands) action(p,'hold',9);
      if (p.team===1 || p.role==='GK') this.playerLock=false;
      if (p.team === 0 && p.role !== 'GK' && !this.keeper.locked && !this.playerLock &&
          (this.caller === p.id || this.caller === null && !(this.manualUntil > this.time && this.offBall))) {
        this.selected = p.id;
      }
      if (this.caller === p.id || p.team === 1) this.caller = null;
      if (p.team === 1 || this.runner === p.id) this.runner = null;
      this.controlSince = this.time;
    }

    challenge(p, cmd) {
      const b = this.ball;
      const owner = this.players[b.owner];
      if (!owner || p.red || owner.team === p.team || owner.held || p.cooldown > 0) return;
      const slide = cmd.action === 'slide';
      const gap = distance(p,owner);
      const [dx,dz] = normal(owner.x-p.x,owner.z-p.z,p.angle);
      const behind = dx*Math.cos(owner.angle) + dz*Math.sin(owner.angle);
      const reach = (slide ? 3.05 : 1.78) + (cmd.hard ? .46 : 0);
      p.angle = Math.atan2(dz,dx);
      p.duelPose = '';
      p.duelTime = 0;
      p.cooldown = (slide ? 1.18 : .6) + (cmd.hard ? .27 : 0);
      action(p,slide ? 'slide' : 'tackle',slide ? .75 : .4);
      if (gap > reach) return;
      const hidden = owner.skillTime > .04 || (owner.shield && behind>-.3);
      const technique = F.ability(p,slide?'slidingTackle':'standingTackle');
      const protection = F.ability(owner,owner.shield?'strength':'dribbling');
      const skill = (technique-protection)*.43 + (p.stamina-owner.stamina)*.10;
      const risk = (slide ? .27 : .065) + Math.max(0,behind)*(slide ? .44 : .18) +
        (hidden ? .13 : 0) + (cmd.hard ? .15 : 0) - (p.jockey && !slide ? .03 : 0)
        + (.75-technique)*(slide ? .24 : .12);
      const late = this.rng() < risk;
      if (late) {
        const severity = unit((slide ? .31 : .05)+Math.max(0,behind)*.34+
          this.rng()*(slide ? .4 : .28)+(cmd.hard ? .17 : 0));
        const stopped = this.rules.foul(p,owner,severity);
        if (!stopped) {
          // Keep the carrier on their feet and in control during advantage.
          F.Duels.pose(owner,'brace',-dx,-dz);
          if (severity > .36 && !slide) action(p,'fall',.5);
        }
        return;
      }
      if (F.Duels.blocked(p,owner,b,reach)) return;
      const success = (slide ? .77 : .61) - .34*behind - (hidden ? .42 : 0) +
        skill + (cmd.hard ? .15 : 0) + .65*(1-owner.balance);
      if (this.rng() > clamp(success,.08,.98)) return;
      if (slide || cmd.hard) {
        if (this.rules.touch(p,'deflect') === false) return;
        F.Duels.stumble(owner,p);
        const force = cmd.hard ? 13 : 8;
        Object.assign(b,{owner:null,last:p.id,target:null,vx:dx*force,vz:dz*force,vy:1.3,curl:0});
        this.releasedAt = this.time;
      } else {
        p.cooldown = .22;
        this.control(p);
        if (b.owner === p.id) {
          F.Duels.stumble(owner,p);
          if (hidden) action(owner,'fall',.43);
        }
      }
    }

    carry(p) {
      if (p.action==='smother') return this.keeper.carry(p);
      const b = this.ball;
      const speed = length(p.vx,p.vz);
      const close = p.shield || p.controlled || p.strafe;
      const stride = Math.sin(p.travel*3.5);
      let foot = p.held ? .35 : close ? .4 + (.012+.007*stride)*speed : .48 + (.035+.016*stride)*speed;
      if (!p.held) foot += (.75-F.ability(p,'dribbling'))*.026*speed;
      let offset = p.held ? 0 : .09*Math.sin(p.travel*1.75);
      const frames = p.skillTime>0 && !p.skillReleased && techniques[p.action];
      let release = false;
      if (frames) {
        const phase = 1-p.skillTime/p.duration;
        const touch = touchOffset(frames,phase);
        if (touch) [foot,offset] = touch;
        else {
          [,foot,offset] = frames.at(-1);
          release = true;
        }
        offset *= p.side;
      }
      const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
      b.x = p.x + foot*cos - offset*sin;
      b.z = p.z + foot*sin + offset*cos;
      b.y = p.held ? 1.23 : radius;
      b.vx = p.vx;
      b.vz = p.vz;
      b.vy = 0;
      b.travel += speed*dt;
      // A lifted or pushed touch is a loose ball. It can be challenged,
      // volleyed, go out of play or run away before the carrier catches it.
      if (release && this.rules.kick(p,'touch')) {
        p.skillReleased=true;
        const rainbow=p.action==='rainbow', knock=p.action==='knock';
        const pace=rainbow ? 6.3 : knock ? 10+speed*.14 : 2.15;
        Object.assign(b,{owner:null,last:p.id,target:p.id,vx:pace*cos,vz:pace*sin,
          vy:rainbow ? 6.65 : knock ? .68 : 4.85,curl:0});
        this.releasedAt=this.time;
      }
    }

    // Sweep the ball against the three cylindrical parts of each goal frame.
    // Testing just the final position misses hard strikes between physics ticks.
    woodwork() {
      const b = this.ball, prev = this.prevBall;
      if (Math.abs(b.x)<51.6 || Math.abs(b.z)>4.6 || b.y>3.4) return;
      const gx = Math.sign(b.x)*52.5;
      const hit = (axis,centre) => {
        const dx = b.x-prev.x, dy = b[axis]-prev[axis];
        const x = prev.x-gx, y = prev[axis]-centre;
        const speed2 = dx*dx+dy*dy, dot = x*dx+y*dy;
        const disc = dot*dot - speed2*(x*x+y*y-(radius+.06)**2);
        if (disc < 0 || dot >= 0 || !speed2) return false;
        const fraction = (-dot-Math.sqrt(disc))/speed2;
        if (fraction > 1 || fraction < 0) return false;
        const nx = (x+fraction*dx)/(radius+.06), ny = (y+fraction*dy)/(radius+.06);
        const vel = axis === 'y' ? 'vy' : 'vz';
        const bounce = 1.73*(nx*b.vx+ny*b[vel]);
        b.vx -= nx*bounce;
        b[vel] -= ny*bounce;
        b.x = prev.x+dx*fraction + .002*nx;
        b[axis] = prev[axis]+dy*fraction + .002*ny;
        b.target = null;
        this.penalty = null;
        this.say(axis === 'y' ? 'Crossbar!' : 'Off the post!',1.2);
        return true;
      };
      if (b.y<2.62 && hit('z',b.z<0 ? -3.72 : 3.72)) return;
      if (Math.abs(b.z)<3.83) hit('y',2.5);
    }
    freeBall() {
      const b = this.ball;
      const speed = length(b.vx,b.vz);
      b.x += b.vx*dt;
      b.z += b.vz*dt;
      b.travel += speed*dt;
      const airborne = b.y > radius || b.vy > 0;
      const decel = Math.max(0,1-dt*(drag+(airborne ? 0 : 2.6)/(speed || 1)));
      const vx = b.vx;
      b.vx = decel*(b.vx-b.vz*b.curl*dt);
      b.vz = decel*(b.vz+vx*b.curl*dt);
      b.curl *= 1-.82*dt;
      if (airborne) {
        b.y += b.vy*dt-gravity*dt*dt*.5;
        b.vy -= gravity*dt;
        if (b.y <= radius) {
          b.y = radius;
          b.vy = b.vy < -1.5 ? -.43*b.vy : 0;
          b.vx *= .86;
          b.vz *= .86;
        }
      }
      this.woodwork();
    }

    contacts(inputs) {
      const b = this.ball;
      if (Math.abs(b.x)>52.61 || Math.abs(b.z)>34.11 || b.y>2.66) return;
      const speed = length(b.vx,b.vz);
      let winner, best = Infinity;
      for (const p of this.players) {
        if (p.red || Math.abs(p.x-b.x)>2.4 || Math.abs(p.z-b.z)>2.4) continue;
        if (p.id === b.last && this.time-this.releasedAt<.25) continue;
        // Never trap your own flick on the way up, or auto-head a rainbow.
        if (p.id===b.last && p.id===b.target && (b.y>1.28 || b.vy>0)) continue;
        if ((p.action === 'head' || p.action === 'kick') && p.cooldown>0) continue;
        if (p.role === 'GK' && this.keeper.contact(p)) return;
        if (p.action === 'dive' || p.action === 'fall' || p.action === 'slide') continue;
        // A defender reads the lane, a receiver cushions the delivery. Only
        // players actually close enough can contest it, even at rating 100.
        const intercept = this.players[b.last]?.team!==p.team;
        const read = F.ability(p,intercept?'interceptions':'ballControl');
        const reaction = F.ability(p,'reactions');
        const reach = (b.y > 1.25 ? .72 : speed > 19 ? .64 : .93)
          + .24*(read-.75) + .12*(reaction-.75);
        const d = distance(p,b);
        if (d > reach || b.y > 1.68+.52*F.ability(p,'jumping')) continue;
        const contest = d-.09*reaction-.08*read;
        if (contest < best) { best = contest; winner = p; }
      }
      if (!winner) return;
      const p = winner, cmd = inputs[p.id];
      const targeted = p.id === b.target;
      const queue = this.queued?.id === p.id && this.queued.until > this.time ? this.queued.input : cmd;
      if (b.y > 1.35 && b.vy < 1) {
        if (this.rules.touch(p,'header') === false) return;
        const header = kicks.has(queue?.action) ? queue :
          {action:p.x*this.dir(p.team)>34 ? 'shoot' : 'short',power:.54};
        this.kick(p,header,true);
      } else if (speed > (targeted ? 19 : 13)+8*F.ability(p,'ballControl') || !targeted && b.y > 1.35) {
        if (b.y>.93 && b.y<1.53 && distance(p,b)>.44 && p.role!=='GK' && this.rng()<.13) {
          this.rules.handball(p,false);
          return;
        }
        if (this.rules.touch(p,'deflect') === false) return;
        const [nx,nz] = normal(b.x-p.x,b.z-p.z,p.angle);
        const dot = Math.min(0,nx*b.vx+nz*b.vz);
        b.vx = .49*(b.vx-1.7*dot*nx);
        b.vz = .49*(b.vz-1.7*dot*nz);
        b.vy = Math.abs(b.vy)*.4;
        b.target = null;
        b.last = p.id;
        this.penalty = null;
        this.releasedAt = this.time;
      } else {
        this.control(p);
        if (this.phase !== 'play' || b.owner !== p.id || p.cooldown) return;
        if (kicks.has(queue?.action)) this.kick(p,queue);
        else if (cmd?.disguise && p.role!=='GK' && length(cmd.receiveX,cmd.receiveZ)>.2) {
          this.trick(p,{action:'disguise',skillX:cmd.receiveX,skillZ:cmd.receiveZ});
        }
      }
    }

    switchPlayer(input) {
      const current = this.players[this.selected], b = this.ball;
      const [x,z] = aim(input,current.angle);
      const directional = input.x || input.z;
      let best = Infinity, next = null;
      for (const p of this.players) {
        if (p.team || p.role === 'GK' || p.red || p === current) continue;
        const dx = p.x-current.x, dz = p.z-current.z;
        const alignment = (dx*x+dz*z)/Math.max(.01,length(dx,dz));
        const rank = distance(p,b) + (directional ? 24*(1-alignment) : 0);
        if (rank < best) { next = p; best = rank; }
      }
      if (next) {
        this.selected = next.id;
        this.manualUntil = this.time + 4;
        this.offBall = true;
        this.caller = null;
      }
    }
    autoSelect() {
      const p = this.players[this.selected], b = this.ball;
      if (this.playerLock && !p.red && p.role!=='GK') return;
      this.playerLock=false;
      if (!p.red && this.time < this.manualUntil) return;
      this.offBall = false;
      const owner = this.players[b.owner];
      if (owner?.team === 0 && owner.role !== 'GK') { this.selected = b.owner; return; }
      if (b.target !== null && this.players[b.target]?.team === 0 && this.players[b.target].role !== 'GK') {
        this.selected = b.target;
        return;
      }
      let next = p, best = p.red || p.role === 'GK' ? Infinity : distance(p,b)-6;
      for (const q of this.players) {
        if (q.team || q.role === 'GK' || q.red) continue;
        const d = distance(q,b);
        if (d<best) { best=d; next=q; }
      }
      this.selected = next.id;
    }
    call(input) {
      const p = this.players[this.selected], owner = this.players[this.ball.owner];
      if (owner === p) {
        const runner = this.receiver(p,input,'through');
        if (!runner) return;
        this.runner = runner.id;
        this.runUntil = this.time+3.6;
        this.say(runner.name + ' making a run',1.4);
      } else {
        this.caller = p.id;
        this.callUntil = this.manualUntil = this.time + 3;
        this.offBall = true;
        this.say('Calling for the ball',1.2);
      }
    }
    expiry() {
      if (this.time >= this.noticeUntil) this.notice = '';
      if (this.time >= this.callUntil) this.caller = null;
      if (this.time >= this.runUntil) this.runner = null;
      if (this.queued && this.time >= this.queued.until) this.queued = null;
      for (const p of this.players) {
        F.Duels.tick(p,dt,!!this.restart);
        if (this.restart) F.Fitness.rest(p,dt);
        p.cooldown = Math.max(0,p.cooldown-dt);
        p.skillTime = Math.max(0,p.skillTime-dt);
        p.anim = Math.max(0,p.anim-dt);
        if (!p.anim) p.action = '';
      }
    }
    setPiece(input) {
      this.playerLock=false;
      this.keeper.update(input);
      const r = this.restart, p = this.players[r.taker];
      r.elapsed += dt;
      this.ball.target = this.runner = this.caller = this.queued = this.penalty = null;
      this.manualUntil = 0;
      this.offBall = false;
      const command = r.team === 0 ? input : this.ai.input(p);
      if (r.kind === 'penalty' && r.team === 0 && kicks.has(command?.action)) {
        const expected = Math.sign((command.aimZ || command.z || 0) || this.rng()-.5);
        this.saveSide = this.rng() < .25+.075*this.level ? expected : -expected;
      }
      if (r.kind === 'drop') {
        if (r.elapsed >= .65) this.rules.kick(p,'drop');
      } else if (kicks.has(command?.action)) this.kick(p,command);
    }

    play(input) {
      if (input.cancel && this.rules.advantage?.team===0) {
        this.rules.recall();
        return;
      }
      if (input.keeperToggle || this.keeper.locked) this.playerLock=false;
      else if (input.playerLock && this.players[this.selected].role!=='GK') {
        this.playerLock=!this.playerLock;
        this.manualUntil=0;
        this.caller=this.queued=null;
        this.say(this.playerLock?'Player locked · Flick R to switch':'Player lock off',1.2);
      }
      this.autoSelect();
      this.keeper.update(input);
      if (input.action === 'switch') this.switchPlayer(input);
      if (input.action === 'call') this.call(input);
      const b = this.ball, selected = this.selected;
      const user = this.players[selected];
      if (input.cancel || input.action === 'fake') this.queued = null;
      if (input.cancel && user.id===b.owner && user.skillTime>0 && !user.skillReleased) {
        user.action = '';
        user.anim = user.skillTime = user.cooldown = 0;
      }
      if (kicks.has(input.action) && (b.owner === null || b.owner === selected && user.cooldown > 0)) {
        this.queued = {id:selected,until:this.time+.46,input:{...input}};
      } else if (tricks.has(input.action) && b.owner===user.id && user.skillTime>0 &&
          user.skillTime<.17 && !user.skillReleased) {
        // A stick gesture completed just before the previous one finishes
        // chains into the next move. Never bank a whole sequence in advance.
        this.queued = {id:selected,until:this.time+.2,input:{...input}};
      }
      const inputs = [];
      for (const p of this.players) {
        if (p.red) continue;
        const manual = p.id === selected && p.role !== 'GK';
        // Hold the defensive line through takeoff and landing. Otherwise
        // the regular marking plan pulls the wall apart in mid-air.
        const blocking=p.wallAt!=null && this.time<p.wallAt+.21 && b.owner===null;
        let cmd = manual ? input : blocking ? {x:0,z:0} : this.ai.input(p);
        if (manual && b.owner===null && cmd.disguise) {
          // Retain the requested exit before the receiver assist steers onto the pass.
          cmd={...cmd, receiveX:cmd.x || 0, receiveZ:cmd.z || 0};
        }
        if (manual && b.owner === null && b.target === p.id) {
          // Guide the receiver into the pass while the stick steers their run.
          const assist = this.ai.input(p);
          const weight = cmd.x || cmd.z ? .76 : 1;
          cmd = {...cmd, x:assist.x*weight+(cmd.x||0)*(1-weight),
            z:assist.z*weight+(cmd.z||0)*(1-weight), sprint:assist.sprint || cmd.sprint};
        }
        const homeKeeper = p.team===0 && p.role==='GK';
        if (homeKeeper) cmd = this.keeper.command(p,input,cmd);
        else if (this.penalty && p.role === 'GK' && this.penalty.team !== p.team) {
          cmd = this.keeper.defendPenalty(p);
        }
        inputs[p.id] = cmd;
        this.move(p,cmd);
        if (p.role==='GK') this.keeper.afterMove(p,input);
      }
      this.separate();
      const owner = this.players[b.owner];
      if (owner) {
        this.stats[owner.team].possession += dt;
        const cmd = this.queued?.id === owner.id && owner.id === selected ? this.queued.input : inputs[owner.id];
        if (!owner.cooldown) {
          if (kicks.has(cmd.action)) this.kick(owner,cmd);
          else if (!owner.held && tricks.has(cmd.action) && !owner.skillTime) {
            this.trick(owner,cmd);
            if (this.queued?.id===owner.id) this.queued = null;
          }
        }
        if (this.phase !== 'play') return;
        if (owner.id === b.owner) {
          this.carry(owner);
          if (b.owner !== null && this.keeper.collect(owner)) return;
          if (b.owner !== null) F.Duels.jostle(this,owner,inputs,dt);
          for (const p of this.players) {
            if (this.phase !== 'play' || b.owner !== owner.id) break;
            if (p.red || p.team === owner.team) continue;
            const cmd = inputs[p.id];
            if (cmd.action === 'slide' || cmd.action === 'tackle') this.challenge(p,cmd);
          }
        }
      }
      if (this.phase !== 'play') return;
      if (b.owner === null) {
        this.freeBall();
        this.contacts(inputs);
      }
    }
    step(input={}) {
      if (this.phase !== 'play' && this.phase !== 'restart') return;
      this.time += dt;
      this.expiry();
      const was = this.phase, b = this.ball, owner = b.owner;
      this.prevBall.x=b.x;
      this.prevBall.y=b.y;
      this.prevBall.z=b.z;
      this.ai.update(input);
      if (was === 'restart') this.setPiece(input);
      else this.play(input);
      this.rules.step(dt);
      // Retire the old invitation before rendering a kick or a turnover.
      if (owner!==null && (b.owner!==owner || this.phase!=='play')) this.ai.attack.reset();
    }
  }
  Object.assign(F,{Match,styles,teamStyles});
})();
