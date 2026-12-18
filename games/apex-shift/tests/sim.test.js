"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
require("../play/src/tracks.js");
require("../play/src/sim.js");
const {Race, cars, tracks} = globalThis.Racer;

const dt = 1 / 120;
const straight = {length: 4000, width: 18, sample: () => ({slope: 0, curvature: 0})};
const race = (options = {}) => new Race({car: cars[0], track: straight, opponents: 0, laps: 1, ...options});

function advance(r, seconds, input = {gas: true}) {
  for (let i = 0; i < seconds * 120 && !r.finished; i++) r.step(dt, input);
  return r.player;
}

test("the grid accepts solo through eleven independent opponents", () => {
  for (let opponents = 0; opponents <= 11; opponents++) {
    const r = race({opponents});
    assert.equal(r.drivers.length, opponents + 1);
    assert.equal(new Set(r.drivers.map(d => d.name)).size, opponents + 1);
    assert.equal(r.drivers[0], r.player);
    assert.ok(r.standings.every((d, i, all) => d.s < 0 && (!i || d.s < all[i - 1].s)));
  }
  for (const opponents of [-1, 12, 1.5]) assert.throws(() => race({opponents}), RangeError);
  for (const laps of [0, 6, 2.1]) assert.throws(() => race({laps}), RangeError);
});

test("every car has a unique identity and reaches its advertised speed on a flat straight", () => {
  assert.equal(cars.length, 8);
  assert.equal(new Set(cars.map(c => c.name)).size, cars.length);
  for (const [id, car] of cars.entries()) {
    assert.equal(car.id, id);
    assert.ok(car.mass > 0);
    for (const key of ["accel", "grip", "brake", "stability"]) {
      assert.ok(Number.isInteger(car[key]) && car[key] > 0 && car[key] <= 100);
    }
    const p = advance(race({car}), 23);
    assert.ok(Math.abs(p.speed * 3.6 - car.speed) < 1e-6);
  }
});

test("independent tuning changes acceleration, braking, grip and stability", () => {
  const tuned = changes => race({car: {...cars[0], ...changes}});
  assert.ok(advance(tuned({accel: 95}), 2).speed > advance(tuned({accel: 50}), 2).speed);
  const afterBraking = brake => {
    const r = tuned({brake});
    r.player.speed = 45;
    return advance(r, 1, {brake: true}).speed;
  };
  assert.ok(afterBraking(95) < afterBraking(50));
  const drift = changes => {
    const r = race({car: {...cars[0], ...changes}, track: {...straight, sample: () => ({curvature: 0.009, slope: 0})}});
    r.player.speed = 65;
    return advance(r, 0.6, {}).offset;
  };
  assert.ok(drift({grip: 95}) > drift({grip: 50}));
  assert.ok(drift({stability: 95}) > drift({stability: 50}));
});

test("the handbrake initiates a controlled slide and barriers absorb speed", () => {
  const r = race();
  r.player.speed = 50;
  advance(r, 0.4, {steer: 1, handbrake: true});
  assert.ok(r.player.skid > 0.9 && r.player.yaw > 0 && r.player.speed < 50);
  for (let i = 0; i < 300 && !r.player.impact; i++) r.step(dt, {steer: 1, gas: true});
  assert.ok(r.player.impact > 0 && r.player.speed < 40);
  assert.ok(r.player.offset <= straight.width / 2 - 1.1);
  const {s, lap} = r.player;
  const time = r.time;
  r.resetPlayer();
  assert.deepEqual([r.player.s, r.player.lap, r.time], [s, lap, time]);
  assert.deepEqual([r.player.offset, r.player.speed, r.player.impact, r.player.yaw], [0, 0, 0, 0]);
});

test("rear impacts transfer momentum across the lap seam and respect vehicle mass", () => {
  function afterImpact(mass) {
    const r = race({car: {...cars[0], mass}, opponents: 1, laps: 2});
    const [rear, front] = r.drivers;
    Object.assign(rear, {s: straight.length - 3, speed: 40, offset: 0});
    Object.assign(front, {s: 1.5, speed: 10, offset: 0});
    r.step(dt);
    assert.ok(rear.impact > 0 && front.impact > 0);
    assert.ok(rear.speed < 40 && front.speed > 10);
    return rear.speed;
  }
  assert.ok(afterImpact(2100) > afterImpact(1000));
});

test("side contact separates a lighter rival farther without reversing progress", () => {
  const r = race({car: cars[6], opponents: 1});
  const [heavy, light] = r.drivers;
  assert.ok(heavy.car.mass > light.car.mass);
  Object.assign(heavy, {s: 200, speed: 30, offset: -1, lateral: 3});
  Object.assign(light, {s: 200, speed: 30, offset: 1, lateral: -3});
  r.step(dt);
  assert.ok(heavy.s > 200 && light.s > 200);
  assert.ok(heavy.impact > 0 && light.impact > 0);
  assert.ok(light.offset - heavy.offset >= 2.15 - 1e-9);
  assert.ok(light.offset - 1 > -1 - heavy.offset);
  assert.ok(heavy.lateral < light.lateral);
});

test("recovery avoids occupied lanes across the lap seam and ignores finished cars", () => {
  const r = race({opponents: 2, laps: 2});
  const [p, middle, left] = r.drivers;
  Object.assign(p, {s: straight.length - 1, offset: -6, speed: 30});
  Object.assign(middle, {s: 1, offset: 0});
  Object.assign(left, {s: 2, offset: -2.5});
  r.resetPlayer();
  assert.equal(p.offset, 2.5);
  assert.equal(p.s, straight.length - 1);
  assert.equal(p.speed, 0);
  Object.assign(middle, {s: 2 * straight.length, finishTime: 100});
  r.resetPlayer();
  assert.equal(p.offset, 0);
});

test("crossing the starting grid does not award a lap and the clock stops at the line", () => {
  const r = race({track: {...straight, length: 360}, laps: 5});
  const p = advance(r, 1.5);
  assert.ok(p.s > 0);
  assert.deepEqual(p.lapTimes, []);
  advance(r, 60);
  assert.ok(r.finished);
  assert.equal(p.lap, 5);
  assert.equal(p.lapTimes.length, 5);
  assert.ok(p.lapTimes.every(t => t > 0));
  assert.equal(p.finishTime, r.time);
  assert.ok(Math.abs(p.lapTimes.reduce((a, b) => a + b) - r.time) < 1e-8);
  const state = JSON.stringify(r);
  r.step(dt);
  r.resetPlayer();
  assert.equal(JSON.stringify(r), state);
});

test("finish order uses fractional crossing times even within a single step", () => {
  const r = race({opponents: 1});
  const [p, rival] = r.drivers;
  Object.assign(p, {s: straight.length - 0.09, speed: 20});
  Object.assign(rival, {s: straight.length - 0.32, speed: 60});
  r.step(dt);
  assert.ok(p.finishTime < rival.finishTime && rival.finishTime <= dt);
  assert.equal(r.standings[0], p);
});

test("a repeatable full race rewards steering and speed control on the opening circuit", () => {
  function run(assist) {
    const r = race({track: tracks[0], opponents: 5});
    const p = r.player;
    for (let i = 0; i < 120 * 90 && !r.finished; i++) {
      const k = r.track.sample(p.s).curvature;
      const steer = -p.offset * 0.21 - p.lateral * 0.035 + k * p.speed ** 2 * 0.006;
      const brake = Math.abs(r.track.sample(p.s + 45).curvature) * p.speed ** 2 > 36;
      r.step(dt, {gas: true, steer: assist ? steer : 0, brake: assist && brake});
    }
    assert.ok(r.finished);
    return {time: r.time, rank: r.standings.indexOf(p) + 1};
  }
  const controlled = run(true);
  assert.deepEqual(run(true), controlled);
  assert.ok(controlled.time < run(false).time);
});

test("every car can launch and finish a solo lap on every circuit", () => {
  for (const track of tracks) for (const car of cars) {
    const r = race({track, car});
    const p = advance(r, 120);
    const event = car.name + " on " + track.name;
    assert.ok(r.finished && r.time > 0 && r.time <= 120, event);
    assert.deepEqual(p.lapTimes, [r.time], event);
    assert.ok(p.s >= track.length && p.s - track.length <= car.speed / 3.6 * dt, event);
  }
});

test("all 220 rivals can pass a stopped player and finish across the twenty circuits", () => {
  for (const track of tracks) {
    const r = race({track, car: cars[track.id % cars.length], opponents: 11});
    for (let i = 0; i < 120 * 120 && r.standings[10].finishTime === null; i++) {
      r.step(dt, {brake: true});
    }
    assert.equal(r.standings.at(-1), r.player, track.name);
    assert.ok(!r.finished);
    for (const [i, d] of r.standings.slice(0, 11).entries()) {
      assert.ok(d.finishTime > 0 && d.finishTime <= 120, track.name + " " + d.name);
      if (i) assert.ok(d.finishTime >= r.standings[i - 1].finishTime);
      assert.ok(Math.abs(d.offset) <= track.width / 2 - 1.1);
    }
  }
});

test('wheel travel and brake lights reflect the current input and recovery',()=>{
  const race=new Racer.Race({track:Racer.tracks[0],car:Racer.cars[0],laps:1,opponents:0});
  for(let i=0;i<120;i++)race.step(1/120,{gas:true});
  const p=race.player;
  assert.ok(p.travel>4 && !p.braking);
  race.step(1/120,{brake:true});
  assert.equal(p.braking,true);
  const travel=p.travel;
  race.resetPlayer();
  assert.equal(p.braking,false);
  assert.equal(p.travel,travel);
  race.step(1/120,{handbrake:true});
  assert.equal(p.braking,true);
});
