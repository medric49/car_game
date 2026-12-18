(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  const dt = 1 / 60, radius = .11, gravity = 9.81, drag = .10;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const unit = v => clamp(v, 0, 1);
  const length = Math.hypot;
  const distance = (p, q) => length(p.x - q.x, p.z - q.z);
  const insideBox = (p, dir) => -dir * p.x >= 36 && Math.abs(p.z) <= 20.16;
  const kicks = new Set(['short','long','through','lob','shoot','chip']);
  const tricks = new Set(['skill','roll','feint']);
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
  function player(member, team, slot) {
    return {
      ...member, id:team*11+slot, team, slot, stamina:1, yellow:0, red:false,
      action:'', anim:0, duration:0, travel:0, held:false, side:1, cooldown:0, skillTime:0
    };
  }

  class Match {
    constructor({home, away, level=3, minutes=5, seed=123}) {
      this.teams = [home, away];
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
      this.phase = 'restart';
      this.restart = null;
      this.resetFormation();
      this.rules = new F.Rules(this);
      this.rules.restart('kickoff', 0, 0, 0);
      this.ai = new F.AI(this);
    }
    dir(team) { return team === this.half-1 ? 1 : -1; }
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
      // A replacement assumes the position on the pitch, including the goalkeeper's duties.
      const oldName = p.name, role = p.role;
      Object.assign(p, replacement, {role, yellow:0, stamina:1, travel:0, cooldown:0, action:'', anim:0});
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
      const b = this.ball, r = this.restart, dir = this.dir(p.team);
      const penalty = r?.kind === 'penalty', throwing = r?.kind === 'throw';
      let kind = input.action;
      if (penalty && kind !== 'chip') kind = 'shoot';
      if (throwing && (kind === 'shoot' || kind === 'chip')) kind = 'long';
      const shot = kind === 'shoot' || kind === 'chip';
      const power = unit(input.power ?? .5);
      const lift = unit(input.lift ?? .45);
      const assisted = !input.aimX && !input.aimZ;
      let [ax,az] = aim(input, p.angle);
      let speed, vertical, target = null, curl = 0;
      if (shot) {
        const dx = Math.max(.8, 52.5-dir*b.x);
        const side = Math.sign(input.z || -b.z || (this.rng()-.5));
        // Movement-only shots aim for a side of the goal. A deliberate set-piece
        // direction is always honoured, including wide and high attempts.
        if (assisted) {
          const goalZ = side * (input.z ? 2.85 : 1.5);
          [ax,az] = normal(dir*dx,goalZ-b.z,p.angle);
        }
        const distanceToLine = dx / Math.max(.35, dir*ax);
        // A chip arrives on the descent. Solve for the launch speed including
        // drag, then solve the vertical arc to the chosen height on the line.
        speed = kind === 'chip' ? clamp(distanceToLine / (1.62-.43*power),5,22)
          : (17+16*power) * (header ? .72 : 1);
        const flight = Math.min(1.9,-Math.log(Math.max(.1,1-drag*distanceToLine/speed))/drag);
        const height = .12 + lift*2.48;
        vertical = (height-b.y) / Math.max(.13,flight) + .5*gravity*flight;
        vertical = clamp(vertical,-6,13.5);
        curl = r?.kind === 'free' ? clamp(-az*.6,-.21,.21) : 0;
      } else {
        const high = kind === 'long' || kind === 'lob' || throwing;
        const deep = kind === 'through' || kind === 'lob';
        target = this.receiver(p,input,kind);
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
        if (high) {
          const h = Math.min(9, .8 + range*(kind === 'lob' ? .16 : .1)) * (.67+.72*lift);
          vertical = Math.sqrt(2*gravity*h);
          const flight = (vertical + Math.sqrt(vertical**2 + 2*gravity*(b.y-radius))) / gravity;
          speed = clamp(range*drag/(1-Math.exp(-drag*flight))*(.88+.19*power), 4, throwing ? 21 : 30);
        } else {
          speed = clamp(Math.sqrt(2*2.6*range + (4+8*power)**2)+range*.15,7,26);
          vertical = header ? -1 : 0;
        }
      }
      if (this.rules.kick(p,header ? 'header' : kind) === false) return;
      this.stats[p.team][shot ? 'shots' : 'passes']++;
      const error = (this.rng()-.5) * (1.1-p.rating/100) * (shot ? .14 : .07) * (1.5-.5*p.stamina);
      const angle = Math.atan2(az,ax)+error;
      Object.assign(b,{owner:null,last:p.id,vx:Math.cos(angle)*speed,vz:Math.sin(angle)*speed,
        vy:vertical,curl,target:target?.id ?? null});
      this.releasedAt = this.time;
      this.penalty = penalty ? {team:p.team, saveSide:this.saveSide || 0} : null;
      p.angle = angle;
      p.held = false;
      p.skillTime = 0;
      p.cooldown = .27;
      action(p,throwing ? 'throw' : header ? 'head' : 'kick',throwing || header ? .6 : .4);
      if (p.team === 0 && target && target.role !== 'GK') {
        this.selected = target.id;
        this.manualUntil = this.time + .55;
      }
      if (p.team === 1) this.manualUntil = 0;
      if (p.team === 0) this.caller = null;
      this.queued = null;
    }

    trick(p, input) {
      const side = Math.sign((input.z || 0)*Math.cos(p.angle) - (input.x || 0)*Math.sin(p.angle));
      p.side = side || -p.side;
      p.skillAngle = p.angle;
      const name = input.action;
      p.skillTime = name === 'roll' ? .55 : name === 'skill' ? .5 : .45;
      action(p,name,p.skillTime);
      p.cooldown = .26;
      p.stamina = Math.max(0,p.stamina-.023);
    }
    move(p, input) {
      const b = this.ball, dribbling = b.owner === p.id;
      let x = input.x || 0, z = input.z || 0;
      const magnitude = Math.max(1,length(x,z));
      x /= magnitude;
      z /= magnitude;
      const sprint = input.sprint && p.stamina > .045 && !p.held;
      let speed = (sprint ? 8.4 : 5.8) * (.78+.25*p.rating/100) * (.79+.21*p.stamina);
      if (dribbling) speed *= p.held ? .57 : .9;
      const running = sprint && length(x,z) > .4;
      p.stamina = unit(p.stamina + dt*(running ? -.013 : .004));
      const sliding = p.action === 'slide' && p.anim > 0;
      if (sliding) {
        x = Math.cos(p.angle);
        z = Math.sin(p.angle);
        speed = 9 * p.anim/p.duration;
      } else if (p.action === 'fall' || p.action === 'dive') {
        speed = 0;
      } else if (dribbling && p.skillTime > 0) {
        const phase = 1 - p.skillTime/p.duration;
        const a = p.skillAngle;
        let forward = 4, lateral = 0;
        if (p.action === 'roll') { forward = 1; lateral = 4.6; }
        if (p.action === 'skill') { forward = 5; lateral = phase < .36 ? -2 : 4; }
        if (p.action === 'feint') { forward = phase < .34 ? -.7 : 7.3; lateral = phase < .34 ? .4 : 2.3; }
        lateral *= p.side;
        speed = length(forward,lateral);
        x = (forward*Math.cos(a)-lateral*Math.sin(a))/speed;
        z = (forward*Math.sin(a)+lateral*Math.cos(a))/speed;
      }
      const dx = speed*x-p.vx, dz = speed*z-p.vz;
      const response = sliding || p.skillTime > 0 ? 53 : 27;
      const ratio = Math.min(1, response*dt/(length(dx,dz) || 1));
      p.vx += dx*ratio;
      p.vz += dz*ratio;
      if (!sliding && p.skillTime <= 0 && !['kick','throw','head','dive','fall'].includes(p.action)) {
        const facing = length(x,z) > .08 ? Math.atan2(z,x)
          : dribbling ? p.angle : Math.atan2(b.z-p.z,b.x-p.x);
        const delta = facing-p.angle;
        p.angle += clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.21,.21);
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
      if (p.team === 0 && p.role !== 'GK' &&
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
      if (!owner || owner.team === p.team || owner.held || p.cooldown > 0) return;
      const slide = cmd.action === 'slide';
      const gap = distance(p,owner);
      const [dx,dz] = normal(owner.x-p.x,owner.z-p.z,p.angle);
      const behind = dx*Math.cos(owner.angle) + dz*Math.sin(owner.angle);
      const reach = slide ? 3.05 : 1.78;
      p.angle = Math.atan2(dz,dx);
      p.cooldown = slide ? 1.18 : .6;
      action(p,slide ? 'slide' : 'tackle',slide ? .75 : .4);
      if (gap > reach) return;
      const hidden = owner.skillTime > .04;
      const skill = (p.rating-owner.rating)*.004;
      const risk = (slide ? .27 : .065) + Math.max(0,behind)*(slide ? .44 : .18) + (hidden ? .13 : 0);
      const late = this.rng() < risk;
      if (late) {
        const severity = clamp((slide ? .31 : .05)+Math.max(0,behind)*.34+this.rng()*(slide ? .4 : .28),0,1);
        const stopped = this.rules.foul(p,owner,severity);
        if (!stopped && severity > .36) action(p,'fall',.5);
        return;
      }
      if (this.rng() > clamp((slide ? .90 : .87) - .19*behind - (hidden ? .58 : 0) + skill,.08,.98)) return;
      if (slide) {
        if (this.rules.touch(p,'deflect') === false) return;
        Object.assign(b,{owner:null,last:p.id,target:null,vx:dx*8,vz:dz*8,vy:1.3});
        this.releasedAt = this.time;
      } else {
        p.cooldown = .22;
        this.control(p);
        if (b.owner === p.id) {
          owner.cooldown = .36;
          owner.skillTime = 0;
          if (hidden) action(owner,'fall',.43);
        }
      }
    }

    carry(p) {
      const b = this.ball;
      const speed = length(p.vx,p.vz);
      const foot = p.held ? .35 : .53 + speed*.032 + Math.sin(p.travel*3.5)*speed*.013;
      const offset = p.skillTime > 0 ? .25*p.side*Math.sin(Math.PI*p.skillTime/p.duration) : 0;
      const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
      b.x = p.x + foot*cos - offset*sin;
      b.z = p.z + foot*sin + offset*cos;
      b.y = p.held ? 1.23 : radius;
      b.vx = p.vx;
      b.vz = p.vz;
      b.vy = 0;
      b.travel += speed*dt;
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

    keeperContact(p) {
      const b = this.ball;
      if (!this.rules.canHandle(p) || !insideBox(b,this.dir(p.team)) ||
          b.y > 2.66 || p.action === 'dive' || p.action === 'fall') return false;
      const dir = this.dir(p.team);
      const incoming = -dir*b.vx > 6;
      let reach = incoming ? 1.5 + p.rating*.005 : 1.05;
      if (incoming && b.y > 1.88) reach -= (b.y-1.88)*.6;
      const delta = b.z-p.z;
      if (this.penalty && this.penalty.team !== p.team) {
        // The keeper commits to a side at the moment the penalty is struck.
        if (delta*this.penalty.saveSide > 0) reach = 2.3;
        else reach = .65;
      }
      const range = distance(p,b);
      if (range > reach || (incoming && (b.x-p.x)*dir > .74)) return false;
      const hard = length(b.vx,b.vz) > 22;
      const parry = incoming && (range > 1.12 || b.y>2 || (hard && this.rng() < .51));
      if (parry) {
        if (this.rules.touch(p,'save') === false) return true;
        // A fingertip save can carry on past the near post. A square block
        // rebounds into the box where either side may reach the second ball.
        const lineDistance = 52.61 - Math.abs(b.x);
        const fingertip = hard && lineDistance > .35 && Math.abs(delta) > .78 && this.rng() < .36;
        const side = Math.sign((fingertip ? b.z : delta) || 1);
        const lateral = 6 + 5*this.rng();
        const forward = fingertip ?
          -Math.min(8,lineDistance*lateral/Math.max(.75,4.85-Math.abs(b.z))) : 3+5*this.rng();
        p.angle = dir === 1 ? 0 : Math.PI;
        p.side = dir*side;
        action(p,'dive',.7);
        p.cooldown = .7;
        Object.assign(b,{owner:null,last:p.id,target:null,vx:dir*forward,
          vz:side*lateral,vy:2+3*this.rng(),curl:0});
        this.penalty = null;
        this.releasedAt = this.time;
        this.say('Saved!',1.35);
      } else {
        this.control(p,true);
        if (incoming && this.phase === 'play') this.say('Keeper gathers',1.3);
      }
      return true;
    }
    contacts(inputs) {
      const b = this.ball;
      if (Math.abs(b.x)>52.61 || Math.abs(b.z)>34.11 || b.y>2.66) return;
      const speed = length(b.vx,b.vz);
      let winner, best = Infinity;
      for (const p of this.players) {
        if (p.red || Math.abs(p.x-b.x)>2.4 || Math.abs(p.z-b.z)>2.4) continue;
        if (p.id === b.last && this.time-this.releasedAt<.25) continue;
        if ((p.action === 'head' || p.action === 'kick') && p.cooldown>0) continue;
        if (p.role === 'GK' && this.keeperContact(p)) return;
        if (p.action === 'dive' || p.action === 'fall' || p.action === 'slide') continue;
        const reach = b.y > 1.25 ? .72 : speed > 19 ? .64 : .93;
        const d = distance(p,b);
        if (d <= reach && d < best && b.y <= 2.04) { best = d; winner = p; }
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
      } else if (!targeted && (speed > 19 || b.y > 1.35)) {
        if (b.y>.93 && b.y<1.53 && best>.44 && p.role!=='GK' && this.rng()<.13) {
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
        if (this.phase === 'play' && b.owner === p.id && kicks.has(queue?.action) && !p.cooldown) this.kick(p,queue);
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
        p.cooldown = Math.max(0,p.cooldown-dt);
        p.skillTime = Math.max(0,p.skillTime-dt);
        p.anim = Math.max(0,p.anim-dt);
        if (!p.anim) p.action = '';
      }
    }
    setPiece(input) {
      const r = this.restart, p = this.players[r.taker];
      r.elapsed += dt;
      this.ball.target = this.runner = this.caller = this.queued = this.penalty = null;
      this.manualUntil = 0;
      this.offBall = false;
      const command = r.team === 0 ? input : this.ai.input(p);
      if (r.kind === 'penalty') {
        if (r.team === 1) this.saveSide = Math.sign(input.z || 0);
        else if (kicks.has(command?.action)) {
          const expected = Math.sign((command.aimZ || command.z || 0) || this.rng()-.5);
          this.saveSide = this.rng() < .25+.075*this.level ? expected : -expected;
        }
      }
      if (r.kind === 'drop') {
        if (r.elapsed >= .65) this.rules.kick(p,'drop');
      } else if (kicks.has(command?.action)) this.kick(p,command);
    }

    play(input) {
      this.autoSelect();
      if (input.action === 'switch') this.switchPlayer(input);
      if (input.action === 'call') this.call(input);
      const b = this.ball, selected = this.selected;
      const user = this.players[selected];
      if (kicks.has(input.action) && (b.owner === null || b.owner === selected && user.cooldown > 0)) {
        this.queued = {id:selected,until:this.time+.46,input:{...input}};
      }
      const inputs = [];
      for (const p of this.players) {
        if (p.red) continue;
        const manual = p.id === selected && p.role !== 'GK';
        let cmd = manual ? input : this.ai.input(p);
        if (manual && b.owner === null && b.target === p.id) {
          // Guide the receiver into the pass while the stick steers their run.
          const assist = this.ai.input(p);
          const weight = cmd.x || cmd.z ? .76 : 1;
          cmd = {...cmd, x:assist.x*weight+(cmd.x||0)*(1-weight),
            z:assist.z*weight+(cmd.z||0)*(1-weight), sprint:assist.sprint || cmd.sprint};
        }
        if (this.penalty && p.role === 'GK' && this.penalty.team !== p.team) {
          cmd = {x:0,z:this.penalty.saveSide,sprint:true};
        }
        inputs[p.id] = cmd;
        this.move(p,cmd);
      }
      this.separate();
      const owner = this.players[b.owner];
      if (owner) {
        this.stats[owner.team].possession += dt;
        const cmd = this.queued?.id === owner.id && owner.id === selected ? this.queued.input : inputs[owner.id];
        if (!owner.cooldown) {
          if (kicks.has(cmd.action)) this.kick(owner,cmd);
          else if (!owner.held && tricks.has(cmd.action) && !owner.skillTime) this.trick(owner,cmd);
        }
        if (this.phase !== 'play') return;
        if (owner.id === b.owner) {
          this.carry(owner);
          for (const p of this.players) {
            if (p.red || p.team === owner.team) continue;
            const cmd = inputs[p.id];
            if (cmd.action === 'slide' || cmd.action === 'tackle') this.challenge(p,cmd);
            if (this.phase !== 'play' || b.owner !== owner.id) break;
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
      const was = this.phase, b = this.ball;
      this.prevBall.x=b.x;
      this.prevBall.y=b.y;
      this.prevBall.z=b.z;
      this.ai.update(input);
      if (was === 'restart') this.setPiece(input);
      else this.play(input);
      this.rules.step(dt);
    }
  }
  F.Match = Match;
})();
