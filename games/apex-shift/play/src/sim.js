(() => {
  "use strict";

  // Speed in km/h, four ratings out of 100 and a separate mass in kg for impacts.
  const cars = [
    ["Vanta GT", "Supercar",  "#ff570d", 312, 83, 81, 78, 79, 1390],
    ["Kairo RS", "Tuner",     "#167dff", 276, 94, 86, 80, 88, 1260],
    ["Aether X", "Hypercar",  "#f3f6ff", 368, 90, 57, 66, 40, 1440],
    ["Pico R",   "Track",     "#baff1a", 258, 98, 99, 96, 71,  980],
    ["Brutus V8","Muscle",    "#f52139", 324, 86, 58, 60, 54, 1720],
    ["Vector 77","Wedge",     "#9e57ff", 340, 69, 69, 77, 58, 1360],
    ["Atlas 4X", "Rally SUV", "#ffb314", 238, 57, 92, 87, 99, 2210],
    ["Ion LM",   "Prototype", "#43f4fb", 352, 75, 84, 94, 51, 1110],
  ].map(([name, kind, color, speed, accel, grip, brake, stability, mass], id) =>
    Object.freeze({id, name, kind, color, speed, accel, grip, brake, stability, mass}));
  Object.freeze(cars);

  const rivals = ["Kai", "Zara", "Hugo", "Mina", "Leo", "Nico", "Ari", "Isla", "Noa", "Remy", "Sol"];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const unit = v => clamp(v, 0, 1);
  const traction = car => 12 + 0.34 * car.grip;  // lateral m/s² at full grip
  const brakes = car => 7 + 0.19 * car.brake;
  const bodyWidth = 2.15;
  const bodyLength = 4.65;

  function driver(car, name, grid) {
    return {
      name, car, grid, s: -5 - Math.floor(grid / 2) * 8 - (grid % 2) * 1.5,
      offset: grid % 2 ? 2.35 : -2.35, speed: 0, yaw: 0, lateral: 0, steer: 0,
      travel: 0, braking: false, impact: 0, skid: 0, wallTimer: 0, lap: 1, lapTimes: [], lastSplit: 0, finishTime: null,
    };
  }

  // Precompute corner speeds and propagate braking distances backwards. The second
  // pass carries the limit at the start line around to the end of the previous lap.
  function plan(track, d, index, playerCar) {
    const count = Math.ceil(track.length / 5);
    const spacing = track.length / count;
    const skill = ((index * 7 + 2) % 11) / 10;
    // Set the pace class once at the grid. Opponents never react to player rank.
    const paceCap = Math.min(d.car.speed, playerCar.speed * 1.06);
    const top = paceCap / 3.6 * (0.80 + 0.11 * skill);
    const cornering = traction(d.car) * (0.61 + 0.19 * skill);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const k = Math.abs(track.sample(i * spacing).curvature);
      speeds[i] = Math.min(top, Math.sqrt(cornering / Math.max(k, 0.00001)));
    }
    for (let i = count * 2 - 1; i >= 0; i--) {
      const next = speeds[(i + 1) % count];
      speeds[i % count] = Math.min(speeds[i % count], Math.sqrt(next * next + 1.55 * brakes(d.car) * spacing));
    }
    return {speeds, spacing, skill, lane: d.offset, thinkAt: 0};
  }

  // Signed shortest road distance accounts for lapping and the start/finish seam.
  function gap(from, to, length) {
    const delta = to.s - from.s;
    return delta - Math.round(delta / length) * length;
  }

  function driveAI(d, race, k) {
    const {track, drivers, time} = race;
    const ai = d.plan;
    const n = ai.speeds.length;
    const next = Math.floor((d.s + d.speed * 0.18) / ai.spacing);
    let target = ai.speeds[(next % n + n) % n];
    if (time >= ai.thinkAt) {
      // Prefer the inside of upcoming bends, but give up the racing line to pass.
      const ahead = track.sample(d.s + 12 + d.speed * 0.65).curvature;
      const inside = clamp(ahead * 260, -3.4, 3.4) + (d.grid % 2 ? 0.95 : -0.95);
      const outer = Math.min(5.3, track.width / 2 - 2.5);
      let best = Infinity;
      for (const lane of [-outer, -outer / 2, 0, outer / 2, outer]) {
        let cost = Math.abs(lane - inside) + 0.75 * Math.abs(lane - ai.lane);
        for (const other of drivers) {
          if (other === d || other.finishTime !== null) continue;
          const dist = gap(d, other, track.length);
          if (dist < -6 || dist > 26) continue;
          const occupied = unit((3.2 - Math.abs(lane - other.offset)) / 1.5);
          cost += occupied * (12 - Math.abs(dist) * 0.32);
        }
        if (cost < best) { best = cost; ai.lane = lane; }
      }
      ai.thinkAt = time + 0.27 + ai.skill * 0.08;
    }
    for (const other of drivers) {
      if (other === d || other.finishTime !== null || Math.abs(d.offset - other.offset) > 2.1) continue;
      const dist = gap(d, other, track.length);
      if (dist > 0 && dist < 16) target = Math.min(target, other.speed + Math.max(1, dist - 6));
    }
    return {
      gas: unit((target + 0.8 - d.speed) / 2) * (0.77 + ai.skill * 0.23),
      brake: unit((d.speed - target) / 1.4),
      steer: clamp((ai.lane - d.offset) * 0.19 - d.lateral * 0.043 + k * d.speed ** 2 * 0.01, -1, 1),
    };
  }

  // Track coordinates keep vehicles attached to the road.
  // In the rotating road frame the tyres must first cancel v² * curvature.
  function move(d, road, input, dt) {
    const car = d.car;
    const top = car.speed / 3.6;
    const ratio = d.speed / top;
    const hand = input.handbrake ? 1 : 0;
    const brake = Number(input.brake || 0);
    d.braking = !!(brake || hand);
    const gas = brake || hand ? 0 : Number(input.gas || 0);
    const engine = (4 + 0.128 * car.accel) * (1 - 0.61 * ratio ** 1.8);
    const drag = 0.8 + 1.35 * ratio ** 2 + 1.4 * d.skid + 9.81 * road.slope;
    d.speed = clamp(d.speed + (gas * engine - brake * brakes(car) - hand * 13 - drag) * dt, 0, top);

    const steer = clamp(input.steer || 0, -1, 1);
    d.steer += (steer - d.steer) * dt * (6 + 0.085 * car.grip);
    const demand = road.curvature * d.speed ** 2;
    const limit = traction(car) * (1 - hand * 0.23);
    const stability = car.stability / 100;
    const assist = 1 - (0.93 - 0.5 * stability) * (0.32 + 0.68 * unit(Math.abs(demand) / limit));
    const response = (2.7 + 3.8 * stability) * (1 - 0.45 * hand);
    // Ease away after a hit so momentary contact doesn't pin a car to the wall.
    const rebound = -Math.sign(d.offset) * d.wallTimer * 15;
    // A blocked nose under power can still swing sideways to pass a stopped car.
    const turnSpeed = Math.max(d.speed, gas * 4);
    const desired = rebound + d.steer * Math.min(turnSpeed * 0.48, 9 + car.grip * 0.047) * (1 + hand * 0.35);
    const force = clamp(demand * assist + response * (desired - d.lateral), -limit, limit);
    const sideLimit = Math.min(19, turnSpeed * 0.56);
    d.lateral = clamp(d.lateral + (force - demand) * dt, -sideLimit, sideLimit);
    d.offset += d.lateral * dt;
    const drift = unit(d.speed / 12) * (hand * 0.39 + 0.07);
    const yaw = Math.atan2(d.lateral, Math.max(8, d.speed)) + d.steer * drift;
    d.yaw += (yaw - d.yaw) * 11 * dt;
    const slip = Math.max(0, Math.abs(demand) / limit - 0.85);
    d.skid = unit(d.speed / 13) * unit(hand + slip * 2 + Math.abs(d.lateral) * 0.014);
    d.impact = Math.max(0, d.impact - dt * 2.7);
    d.wallTimer = Math.max(0, d.wallTimer - dt);

    const forward = Math.sqrt(Math.max(0, d.speed ** 2 - d.lateral ** 2));
    d.travel += d.speed * dt;
    d.s += forward * dt / clamp(1 - road.curvature * d.offset, 0.8, 1.2);
  }

  function barrier(d, edge) {
    if (Math.abs(d.offset) <= edge) return;
    const side = Math.sign(d.offset);
    d.offset = side * edge;
    if (d.wallTimer === 0) {
      const strength = unit(0.14 + Math.abs(d.lateral) / 17 + d.speed / 240);
      d.speed *= 1 - strength * (0.76 - d.car.stability * 0.002);
      d.impact = Math.max(d.impact, strength);
      d.wallTimer = 0.38;
    }
    d.lateral = -side * Math.min(9, Math.abs(d.lateral) * 0.26 + 4);
    d.steer *= 0.25;
  }

  function contact(a, b, length) {
    const ds = gap(a, b, length);
    const dx = b.offset - a.offset;
    const along = bodyLength - Math.abs(ds);
    const across = bodyWidth - Math.abs(dx);
    if (along <= 0 || across <= 0) return;
    const share = b.car.mass / (a.car.mass + b.car.mass);
    const rearEnd = along < across;
    const sign = Math.sign(rearEnd ? ds : dx) || 1;
    const axis = rearEnd ? "speed" : "lateral";
    const closing = Math.max(0, (a[axis] - b[axis]) * sign);
    const impulse = sign * closing * 1.15;
    a[axis] -= impulse * share;
    b[axis] += impulse * (1 - share);
    if (rearEnd) {
      // Never push a leader across the finish line by positional correction.
      const rear = ds > 0 ? a : b;
      rear.s -= along;
    } else {
      a.offset -= sign * across * share;
      b.offset += sign * across * (1 - share);
    }
    for (const d of [a, b]) {
      d.speed = clamp(d.speed, 0, d.car.speed / 3.6);
      d.impact = Math.max(d.impact, unit(closing / 23));
    }
  }

  function byPosition(a, b) {
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime || a.grid - b.grid;
    if (a.finishTime !== null) return -1;
    if (b.finishTime !== null) return 1;
    return b.s - a.s || a.grid - b.grid;
  }

  class Race {
    constructor({track, car, opponents, laps}) {
      if (!Number.isInteger(opponents) || opponents < 0 || opponents > rivals.length)
        throw new RangeError("Choose 0 to 11 opponents");
      if (!Number.isInteger(laps) || laps < 1 || laps > 5) throw new RangeError("Choose 1 to 5 laps");
      this.track = track;
      this.laps = laps;
      this.finished = false;
      this.time = 0;
      const slot = Math.ceil(opponents / 2);
      this.player = driver(car, "YOU", slot);
      this.drivers = [this.player];
      for (let i = 0; i < opponents; i++) {
        const rival = driver(cars[(car.id + i + 1) % cars.length], rivals[i], i < slot ? i : i + 1);
        rival.plan = plan(track, rival, i, car);
        this.drivers.push(rival);
      }
      this.standings = this.drivers.slice().sort(byPosition);
    }

    resetPlayer() {
      if (this.finished) return;
      const p = this.player;
      const lanes = [0, -2.5, 2.5, -5, 5];
      p.offset = lanes.find(x => this.drivers.every(d =>
        d === p || d.finishTime !== null || Math.abs(gap(p, d, this.track.length)) > 6 ||
        Math.abs(d.offset - x) > bodyWidth)) ?? 0;
      p.braking = false;
      p.speed = p.lateral = p.yaw = p.steer = p.skid = p.impact = p.wallTimer = 0;
    }

    step(dt, input = {}) {
      if (this.finished) return;
      const {track, drivers} = this;
      for (const d of drivers) {
        if (d.finishTime !== null) continue;
        const road = track.sample(d.s);
        d.previousS = d.s;
        move(d, road, d === this.player ? input : driveAI(d, this, road.curvature), dt);
      }
      for (let i = 0; i < drivers.length; i++) {
        const d = drivers[i];
        if (d.finishTime !== null) continue;
        for (let j = i + 1; j < drivers.length; j++) {
          if (drivers[j].finishTime === null) contact(d, drivers[j], track.length);
        }
        barrier(d, track.width / 2 - 1.1);
        const line = (d.lapTimes.length + 1) * track.length;
        if (d.s >= line) {
          const fraction = unit((line - d.previousS) / (d.s - d.previousS));
          const split = this.time + dt * fraction;
          d.lapTimes.push(split - d.lastSplit);
          d.lastSplit = split;
          if (d.lap === this.laps) d.finishTime = split;
          else d.lap++;
        }
      }
      this.finished = this.player.finishTime !== null;
      this.time = this.player.finishTime ?? (this.time + dt);
      this.standings.sort(byPosition);
    }
  }

  globalThis.Racer = Object.assign(globalThis.Racer || {}, {cars, Race});
})();
