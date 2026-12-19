// Floodlight 27. All measurements refer to the centre of the pitch and ball.
(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  const X = 52.5, Z = 34, R = .11, GOAL = 3.66, BAR = 2.44;
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  const side = n => n < 0 ? -1 : 1;
  const box = (x, z, direction) => -direction * x >= 36 && Math.abs(z) <= 20.16;
  const distance = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  const nearest = (list, x, z) => list.reduce((a,b) => distance(a,x,z) <= distance(b,x,z) ? a : b);
  const place = (p,x,z) => { p.x = x; p.z = z; };
  // Pick from the players still on the pitch. A tired specialist can yield
  // to a fresh substitute, and a sent-off specialist is never eligible.
  function specialist(field, kind, distanceToGoal) {
    let technique, supporting = 'curve';
    if (kind === 'penalty') {
      technique = 'penalties';
      supporting = 'composure';
    } else if (kind === 'corner') technique = 'crossing';
    else if (kind === 'free' && distanceToGoal<=35) technique = 'freeKicks';
    else return;
    const score = p => (.8*F.ability(p,technique)+.2*F.ability(p,supporting))*(.9+.1*p.stamina);
    return field.reduce((best,p) => score(p)>score(best) ? p : best);
  }

  // Only reposition a player who is inside a prohibited radius. Choose an
  // inward fallback along a touchline rather than placing anyone out of play.
  function exclude(p, x, z, radius) {
    if (distance(p, x, z) >= radius) return;
    const angle = Math.atan2(p.z - z, p.x - x);
    for (let i = 0; i <= 24; i++) {
      const a = angle + (i % 2 ? i + 1 : -i) * Math.PI / 24;
      const px = x + (radius + .1) * Math.cos(a), pz = z + (radius + .1) * Math.sin(a);
      if (Math.abs(px) < X && Math.abs(pz) < Z) return place(p, px, pz);
    }
  }

  function setPositions(m, r, taker) {
    const {kind, team, x, z} = r, d = m.dir(team), flank = side(z);
    const live = m.players.filter(p => !p.red && p !== taker);
    const allies = live.filter(p => p.team === team && p.role !== 'GK');
    const rivals = live.filter(p => p.team !== team && p.role !== 'GK');
    const ownKeeper = live.find(p => p.team === team && p.role === 'GK');
    const keeper = live.find(p => p.team !== team && p.role === 'GK');
    const angle = Math.atan2(-z, d * X - x);
    let facing = d > 0 ? 0 : Math.PI;
    for (const p of live) {
      place(p, clamp(p.x, -52.25, 52.25), clamp(p.z, -33.75, 33.75));
    }
    if (ownKeeper && (kind === 'penalty' || kind === 'corner')) place(ownKeeper,-d*49,0);
    if (kind === 'kickoff') {
      for (const p of live) {
        if (p.x * m.dir(p.team) > -.35) p.x = -.35 * m.dir(p.team);
        if (p.team !== team && distance(p,0,0) < 9.15) p.x = d * 9.4;
      }
      place(nearest(allies, 0, 0), -d * 4.6, d * 2.4);
      facing = Math.atan2(d * 2.4,-d * 4.6);
    } else if (kind === 'penalty') {
      // Both teams line up outside the box, arc and penalty mark.
      if (keeper) place(keeper, d * X, 0);
      for (const [group,shift] of [[allies, 0], [rivals, 1]]) {
        group.forEach((p,i) => {
          const lane = (i - 4.5) * 3.2 + shift * 1.4;
          const back = Math.sqrt(Math.max(0, 9.4 ** 2 - lane ** 2));
          place(p, d * Math.min(35.5, 41.45 - back) - d * shift * .35, lane);
        });
      }
    } else if (kind === 'corner') {
      facing = Math.atan2(-z, 42 * d - x);
      // Leave a short option and stagger runners across both posts.
      const attack = [[-4,0],[9,-19],[10,10],[21,20],[36,6],[43,-7],[46,4],[41,-2],[47,-2]];
      const defence = [[45,-9],[48,-4],[47,1],[47,6],[44,8],[41,-5],[41,2],[36,15],[29,-13],[10,0]];
      if (keeper) place(keeper, d * 50.9, flank * 1.5);
      const short = nearest(allies, x, z);
      place(short, d * 44, flank * 29);
      allies.filter(p => p !== short).forEach((p,i) => place(p, d * attack[i][0], flank * attack[i][1]));
      rivals.forEach((p,i) => place(p, d * defence[i][0], flank * defence[i][1]));
      for (const p of rivals) exclude(p, d * X, flank * Z, 10.15);
    } else if (kind === 'goalKick') {
      if (keeper) place(keeper,d*49,0);
      allies.forEach(p => {
        const row = p.slot <= 4 ? -34 : p.slot <= 7 ? -17 : 6;
        place(p, d * row, p.baseZ);
      });
      for (const p of rivals) if (d*p.x < -30) p.x = -d*(28 - p.slot);
    } else if (kind === 'throw') {
      facing = -flank * Math.PI / 2;
      const targets = allies.slice().sort((a,b) => distance(a,x,z) - distance(b,x,z));
      const sign = Math.abs(x) > 42 ? -side(x) : d;
      place(targets[0], x + sign * 5, flank * 27);
      place(targets[1], clamp(x - sign * 7, -50, 50), flank * 23);
      for (const p of live) exclude(p, x, z, p.team === team ? 1 : 2);
    } else if (kind === 'drop') {
      for (const p of live) exclude(p,x,z,4);
    } else {
      const defendingBox = box(x,z,d);
      const distanceToGoal = Math.hypot(d*X - x,z);
      facing = distanceToGoal < 38 ? angle : facing;
      if (keeper && distanceToGoal < 38) place(keeper, d * X, clamp(z * .1,-2,2));
      // Put blockers across the near-post line and leave the far side to the keeper.
      if (distanceToGoal > 11 && distanceToGoal < 35) {
        const wall = rivals.slice().sort((a,b) => distance(a,x,z) - distance(b,x,z)).slice(0,4);
        r.wall = wall.map(p => p.id);
        for (const [i,p] of wall.entries()) {
          const offset = (i - 1.5) * .72;
          place(p, clamp(x + 9.4 * Math.cos(angle) - offset * Math.sin(angle),-52.25,52.25),
            clamp(z + 9.4 * Math.sin(angle) + offset * Math.cos(angle),-33.75,33.75));
        }
        for (const p of allies) for (const w of wall) exclude(p,w.x,w.z,1.25);
      }
      for (const p of live) {
        if (p === keeper && Math.abs(p.x) === X) continue;
        exclude(p, x, z, p.team === team ? 1.6 : 9.15);
        if (defendingBox && p.team !== team && box(p.x,p.z,d)) p.x = d * Math.max(-35.5,d*x+9.25);
      }
    }
    for (const p of live) p.angle = Math.atan2(z - p.z,x - p.x);
    const gap = kind === 'throw' ? 0 : .76;
    place(taker, x - gap * Math.cos(facing), z - gap * Math.sin(facing));
    taker.angle = facing;
    m.selected = team === 0 ? taker.id :
      kind === 'penalty' && keeper ? keeper.id : nearest(rivals,x,z).id;
  }

  class Rules {
    constructor(m) {
      this.m = m;
      this.offside = new Set();
      this.started = false;
      this.lost = 0;
      this.substitutions = 0;
      m.abandoned = false;
      m.stoppage = 0;
      this.pending = [];
      this.clear();
    }
    clear() {
      this.offside.clear();
      this.advantage = null;
      this.direct = null;
      this.backPass = null;
      this.keeperTime = 0;
      this.penalty = null;
    }

    restart(kind, team, x = 0, z = 0, reason = '', incident) {
      const m = this.m;
      // The broadcast needs the last live positions before cards remove
      // players and the referee sets up the new formation.
      if (kind !== 'kickoff') this.onStop?.(kind,reason,incident);
      this.clear();
      const sanctions = this.cards();
      if (m.abandoned) return;
      if (kind === 'kickoff') {
        m.resetFormation();
        x = z = 0;
      }
      if (kind === 'drop' && Math.abs(x) >= 36 && Math.abs(z) <= 20.16) {
        team = m.dir(0) === side(x) ? 1 : 0;
      }
      const d = m.dir(team);
      x = clamp(x, -X, X);
      z = clamp(z, -Z, Z);
      switch (kind) {
        case 'throw': z = Z * side(z); break;
        case 'penalty': x = d * 41.5; z = 0; break;
        case 'goalKick': x = -d * 47; z = side(z) * 7; break;
        case 'corner':
          x = d * 52; z = side(z) * 33.5;
          m.stats[team].corners++;
          break;
        case 'indirect':
          if (d*x > 47 && Math.abs(z) <= 9.16) x = d * 47;
          break;
      }

      const taking = m.players.filter(p => p.team === team && !p.red);
      const field = taking.filter(p => p.role !== 'GK');
      let taker = specialist(field,kind,Math.hypot(d*X-x,z));
      if (kind === 'goalKick' || (kind === 'drop' && box(x,z,d))) taker = taking.find(p => p.role === 'GK');
      if (kind === 'kickoff') taker = field.find(p => p.slot === 9);
      if (!taker) taker = nearest(field,x,z);

      for (const p of m.players) {
        Object.assign(p,{vx:0,vz:0,cooldown:0,anim:0,skillTime:0,action:'',held:false,
          wallAt:null,wallFacing:null});
      }
      m.callUntil = 0;
      m.caller = null;
      m.runner = m.queued = m.penalty = null;
      m.runUntil = m.manualUntil = m.saveSide = 0;
      if (m.phase !== 'goal') m.stoppage++;
      m.phase = 'restart';
      m.restart = {kind,team,x,z,taker:taker.id,elapsed:0,countdown:null};
      const y = kind === 'throw' ? 1.96 : kind === 'drop' ? 1.2 : R;
      Object.assign(m.ball,{x,y,z,vx:0,vy:0,vz:0,curl:0,owner:null,last:null,target:null});
      setPositions(m,m.restart,taker);
      m.say([reason,sanctions].filter(Boolean).join(' · '), 2.5);
      return m.restart;
    }

    // A substitution can remove the taker or introduce a better one. Trade
    // places without resetting the user's aim, the timer or the stoppage.
    refreshTaker(team) {
      const m = this.m, r = m.restart;
      if (r?.team !== team) return;
      const field = m.players.filter(p => p.team===team && !p.red && p.role!=='GK');
      const next = specialist(field,r.kind,Math.hypot(m.dir(team)*X-r.x,r.z));
      if (!next || next.id===r.taker) return;
      const former = m.players[r.taker];
      for (const key of ['x','z','angle']) [former[key],next[key]] = [next[key],former[key]];
      r.taker = next.id;
      if (team===0) m.selected = next.id;
    }

    // The offside snapshot is taken at the pass, and enforced at involvement.
    line(team) {
      const m = this.m, d = m.dir(team);
      let last = -X, second = -X;
      for (const p of m.players) {
        if (p.red || p.team === team) continue;
        const x = d * p.x;
        if (x > last) { second = last; last = x; }
        else second = Math.max(second,x);
      }
      return d * Math.max(0, second, d * m.ball.x);
    }
    snapshot(p) {
      const m = this.m, line = this.line(p.team), d = m.dir(p.team);
      this.offside.clear();
      for (const q of m.players) {
        if (q.team === p.team && p !== q && !q.red && (q.x - line) * d > 1e-6) this.offside.add(q.id);
      }
    }
    flag(p) {
      const stats = this.m.stats[p.team];
      stats.offsides = (stats.offsides || 0) + 1;
      this.restart('indirect', 1-p.team,p.x,p.z,'Offside',{offender:p.id});
      return false;
    }

    kick(p, action) {
      const m = this.m, r = m.restart;
      if (p.red || (r && r.taker !== p.id) || (!r && m.phase !== 'play')) return false;
      if (this.offside.has(p.id)) return this.flag(p);
      if (r) {
        m.phase = 'play';
        m.restart = null;
        this.started = true;
        this.direct = {kind:r.kind,id:p.id,team:p.team,x:r.x,z:r.z};
        if (r.kind === 'penalty') this.penalty = {team:p.team, elapsed:0};
        if (r.kind === 'drop') {
          this.direct.id = null;
          m.ball.y = R;
          return false;
        }
      }
      if (action === 'shoot' || action === 'chip') this.advantage = null;
      if (!['corner','throw','goalKick'].includes(r?.kind)) this.snapshot(p);
      this.keeperTime = 0;
      this.backPass = action === 'header' ? null : p;
      m.ball.owner = null;
      m.ball.last = p.id;
      return true;
    }

    canHandle(p) {
      const {ball} = this.m;
      return p.role === 'GK' && this.backPass?.team !== p.team && box(ball.x,ball.z,this.m.dir(p.team));
    }
    touch(p, kind = 'control') {
      const m = this.m, b = m.ball;
      if (m.phase !== 'play' || p.red) return false;
      if (this.out()) return false;
      if (this.penalty && this.due() && (p.role !== 'GK' || p.team === this.penalty.team)) {
        this.endHalf();
        return false;
      }
      if (this.direct) {
        if (this.direct.id === null) {
          this.direct.id = p.id;
          this.direct.team = p.team;
        } else if (this.direct.id !== p.id) this.direct = null;
        else if (this.direct.kind !== 'drop') {
          this.restart('indirect', 1-p.team, p.x,p.z, 'Double touch',{offender:p.id});
          return false;
        }
      }
      if (this.offside.has(p.id)) return this.flag(p);
      if (kind === 'catch' && !this.canHandle(p)) {
        if (p.role === 'GK' && box(b.x,b.z,m.dir(p.team))) {
          this.restart('indirect',1-p.team,b.x,b.z,'Illegal handling',{offender:p.id});
        } else this.handball(p,true);
        return false;
      }
      if (!['save','deflect'].includes(kind)) {
        if (this.advantage && this.advantage.team !== p.team) {
          this.recall();
          return false;
        }
        // A challenge for a playable ball counts even if the defender gets a foot in first.
        for (const id of this.offside) {
          const q = m.players[id];
          if (p.team !== q.team && distance(q,b.x,b.z) < .9 && distance(q,p.x,p.z) < 1.25) return this.flag(q);
        }
        this.snapshot(p);
        this.penalty = null;
      }
      if (p.role !== 'GK' || this.backPass?.team !== p.team) this.backPass = null;
      this.keeperTime = 0;
      b.last = p.id;
      return true;
    }

    cards() {
      const m = this.m;
      const decisions = [];
      for (const {player,red} of this.pending) {
        if (player.red) continue;
        if (!red) player.yellow++;
        player.red = red || player.yellow >= 2;
        const stats = m.stats[player.team];
        if (!red) stats.yellow = (stats.yellow || 0) + 1;
        if (player.red) stats.red = (stats.red || 0) + 1;
        this.allow(player.red ? 30 : 15);
        decisions.push((red ? 'Red' : player.red ? 'Second yellow' : 'Yellow') + ' · ' + player.name);
        if (!player.red) continue;
        const remaining = m.players.filter(p => p.team === player.team && !p.red);
        if (remaining.length < 7) {
          m.abandoned = true;
          m.phase = 'fulltime';
          m.restart = null;
          m.say('Abandoned · Fewer than seven players', 10);
        } else if (player.role === 'GK') {
          // A remaining outfielder takes the gloves. The bench can still
          // replace that player with a specialist at this stoppage.
          const cover = remaining.find(p => p.role === 'DF') || remaining[0];
          player.slot = cover.slot;
          Object.assign(cover,{role:'GK',assignedPosition:'GK',slot:0,baseX:-49*m.dir(cover.team),baseZ:0});
          place(cover,cover.baseX,0);
        }
      }
      this.pending.length = 0;
      return decisions.join(' · ');
    }

    handball(p, deliberate = false) {
      const m = this.m, b = m.ball;
      if (m.phase !== 'play' || p.red) return false;
      if (this.out()) return true;
      if (p.role === 'GK' && box(b.x,b.z,m.dir(p.team))) return false;
      const penalty = box(b.x,b.z,m.dir(p.team));
      const t = (-m.dir(p.team)*X - b.x) / b.vx;
      const prevented = t > 0 && t < 1 && Math.abs(b.z + b.vz*t) < GOAL && b.y + b.vy*t - 4.905*t*t < BAR;
      if (prevented) this.pending.push({player:p,red:deliberate || !penalty});
      m.stats[p.team].fouls++;
      this.restart(penalty ? 'penalty' : 'free', 1-p.team,b.x,b.z, 'Handball',{offender:p.id});
      return true;
    }

    foul(offender,victim,severity = 0) {
      const m = this.m, {x,z,team} = victim;
      if (m.phase !== 'play' || offender.team === team || offender.red || victim.red) return false;
      if (this.out()) return true;
      const d = m.dir(team);
      const penalty = box(x,z,-d);
      const clearChance = d*x > 24 && Math.abs(z) < 14 && d*victim.vx > 1 &&
        m.ball.owner === victim.id && !m.players.some(q => !q.red && q !== offender && q.team !== team &&
          q.role !== 'GK' && d*(q.x-x) > 0 && Math.abs(q.z-z) < 12);
      const red = severity >= .87 || (clearChance && !penalty);
      const caution = severity >= .5 || clearChance;
      if (caution) this.pending.push({player:offender,red});
      m.stats[offender.team].fouls++;
      if (!penalty && !red && !(caution && offender.yellow) && m.ball.owner === victim.id &&
          victim.vx*d > 2 && x*d > -10 && !this.advantage) {
        this.advantage = {x,z,team,remaining:1.5};
        m.say('Advantage',1.5);
        return false;
      }
      this.restart(penalty ? 'penalty' : 'free',team,x,z,'Foul',
        {offender:offender.id,victim:victim.id,severity});
      return true;
    }
    recall() {
      const {team,x,z} = this.advantage;
      this.restart('free',team,x,z,'No advantage');
    }

    // Compare swept exit times, so a shot passing the corner in a single
    // simulation tick is judged on the line it actually crossed first.
    out() {
      const m = this.m, b = m.ball, prev = m.prevBall || b;
      const crossedX = Math.abs(b.x) > X + R, crossedZ = Math.abs(b.z) > Z + R;
      if (!crossedX && !crossedZ) return false;
      const dx = side(b.x), dz = side(b.z);
      const fraction = (a,b,limit) => a === b ? 1 : clamp((limit - a)/(b-a),0,1);
      const tx = crossedX ? fraction(prev.x,b.x,dx * (X+R)) : Infinity;
      const tz = crossedZ ? fraction(prev.z,b.z,dz * (Z+R)) : Infinity;
      const t = Math.min(tx,tz);
      const x = prev.x + (b.x-prev.x)*t;
      const z = prev.z + (b.z-prev.z)*t;
      const y = prev.y + (b.y-prev.y)*t;
      const attack = m.dir(0) === dx ? 0 : 1;
      const last = m.players[b.last];
      const goal = tx <= tz && Math.abs(z) <= GOAL-R && y <= BAR-R;
      if (this.advantage && (!goal || this.advantage.team !== attack)) {
        this.recall();
      } else if (!last) {
        this.restart('drop',this.direct?.team ?? 0,this.direct?.x ?? prev.x,this.direct?.z ?? prev.z,'Dropped ball');
      } else if (tz < tx) {
        this.restart('throw',1-last.team,x,b.z,'Throw-in');
      } else if (goal && (!this.direct || (this.direct.team === attack &&
          !['throw','indirect','drop'].includes(this.direct.kind)))) {
        this.onStop?.('goal');
        this.cards();
        if (m.abandoned) return true;
        this.clear();
        m.phase = 'goal';
        m.stoppage++;
        m.scoringTeam = attack;
        m.scorer = last.id;
        m.score[attack]++;
        this.allow(25);
        m.say((last.team === attack ? 'Goal' : 'Own goal') + ' · ' + last.name,4);
      } else if (last.team === attack) {
        this.restart('goalKick',1-attack,b.x,z,'Goal kick');
      } else {
        this.restart('corner',attack,b.x,z,'Corner');
      }
      return true;
    }

    due() {
      const m = this.m;
      return m.clock >= 2700*m.half + 60*m.added - 1e-7;
    }

    // The match compresses stoppages like celebrations and substitutions
    // into a short pause. Credit their estimated duration in match seconds.
    allow(seconds) {
      const m = this.m;
      if (!this.started || this.due()) return;
      this.lost += seconds;
      if (m.clock >= 2700*m.half - 30) m.added = Math.max(m.added,Math.round(this.lost/60));
    }

    endHalf() {
      const m = this.m;
      if (m.phase !== 'goal') this.onStop?.(m.half === 1 ? 'halftime' : 'fulltime');
      this.clear();
      this.cards();
      if (m.abandoned) return;
      m.phase = m.half === 1 ? 'halftime' : 'fulltime';
      m.restart = null;
      m.say(m.half === 1 ? 'Half-time' : 'Full-time');
    }

    advance() {
      const m = this.m;
      if (m.phase === 'goal') {
        if (this.due()) return this.endHalf();
        this.restart('kickoff',1 - m.scoringTeam);
      } else if (m.phase === 'halftime') {
        m.half = 2;
        m.clock = 2700;
        m.added = 0;
        this.started = false;
        this.lost = 0;
        for (const p of m.players) F.Fitness.halftime(p);
        this.restart('kickoff',1);
      }
    }

    step(dt = 1/60) {
      const m = this.m, b = m.ball, r = m.restart;
      if (m.phase !== 'play' && m.phase !== 'restart') return;
      const changes = m.subs[0] + m.subs[1];
      if (changes > this.substitutions && m.clock > (m.half-1)*2700) {
        this.allow((changes-this.substitutions)*20);
      }
      this.substitutions = changes;
      if (this.started) {
        const elapsed = dt * 90 / m.minutes;
        // Only count setup time beyond a routine restart.
        if (r && r.elapsed > 1.5 && r.elapsed <= 6) this.allow(elapsed);
        m.clock += elapsed;
        if (m.clock >= 2700*m.half - 30) m.added = Math.max(m.added,Math.round(this.lost/60));
      }
      if (r) {
        if (r.kind === 'drop') b.y = Math.max(R,1.2 - 4.905*r.elapsed**2);
        if (r.kind === 'throw' || r.kind === 'goalKick') {
          if (r.elapsed >= 7) {
            const remaining = Math.max(0,Math.ceil(12 - r.elapsed));
            if (remaining && r.countdown !== remaining) m.say('Restart · ' + remaining,1);
            r.countdown = remaining;
          }
          if (r.elapsed >= 12) {
            this.restart(r.kind === 'throw' ? 'throw' : 'corner', 1-r.team,r.x,r.z,'Time wasting');
          }
        }
      } else {
        if (this.advantage) {
          const a = this.advantage;
          a.remaining -= dt;
          if (a.remaining <= 0 || (b.x-a.x)*m.dir(a.team) >= 5) this.advantage = null;
          else if (b.owner !== null && m.players[b.owner].team !== a.team) this.recall();
        }
        if (m.phase === 'play') this.out();
        const owner = m.players[b.owner];
        if (owner?.held && m.phase === 'play') {
          const before = Math.ceil(8 - this.keeperTime);
          this.keeperTime += dt;
          const remaining = Math.ceil(8 - this.keeperTime);
          if (remaining !== before && remaining > 0 && remaining <= 5) m.say('Keeper · ' + remaining,1);
          if (this.keeperTime > 8 + 1e-7) this.restart('corner',1-owner.team,b.x,b.z,'Eight seconds');
        } else this.keeperTime = 0;
        if (this.penalty) {
          this.penalty.elapsed += dt;
          if (this.penalty.elapsed < .03 && m.dir(this.penalty.team) * b.vx < 0) {
            this.restart('indirect',1-this.penalty.team,41.5*m.dir(this.penalty.team),0,'Backward penalty');
          } else if (Math.hypot(b.vx,b.vy,b.vz) < .2 && b.y <= .12) this.penalty = null;
        }
      }
      if (m.phase !== 'goal' && this.due() && m.restart?.kind !== 'penalty' && !this.penalty) this.endHalf();
    }
  }

  F.Rules = Rules;
})();
