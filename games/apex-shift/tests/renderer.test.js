'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
for (const name of ['engine', 'tracks', 'sim', 'vehicles', 'world']) require('../play/src/' + name + '.js');
const {cars, tracks, Race} = Racer;
const filename = require.resolve('../play/src/renderer.js');
const script = new vm.Script(fs.readFileSync(filename, 'utf8'), {filename});

// Record what a frame sends to WebGL. The Chromium suite compiles the GLSL.
function scene() {
  const screen = {Racer: {...Racer}, devicePixelRatio: 2, innerWidth: 1920, innerHeight: 1080};
  script.runInNewContext(screen);
  const {Renderer} = screen.Racer;
  const draws = [], discarded = [];
  let bound, uniforms, writeDepth = true;
  const gl = {
    createProgram: () => ({}), createShader: () => ({}),
    shaderSource() {}, compileShader() {}, attachShader() {}, deleteShader() {}, linkProgram() {},
    getShaderParameter: () => true, getProgramParameter: () => true,
    getUniformLocation: (_, key) => key,
    enable() {}, disable() {}, depthFunc() {}, blendFuncSeparate() {}, clearColor() {}, clear() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {},
    createVertexArray: () => ({}), createBuffer: () => ({}),
    bindVertexArray(vao) { bound = vao; },
    bindBuffer(_, buffer) { bound.buffer = buffer; },
    bufferData(_, data) { bound.buffer.data = data; },
    deleteVertexArray(vao) { discarded.push(vao); },
    deleteBuffer(buffer) { discarded.push(buffer); },
    viewport() { draws.length = 0; },
    useProgram(program) { uniforms = program; },
    uniform1i(k, n) { uniforms[k] = n; },
    uniform2f(k, x, y) { uniforms[k] = [x, y]; },
    uniform2fv(k, a) { uniforms[k] = [...a]; },
    uniform3fv(k, a) { uniforms[k] = [...a]; },
    uniformMatrix3fv(k, _, a) { uniforms[k] = [...a]; },
    uniformMatrix4fv(k, _, a) { uniforms[k] = [...a]; },
    depthMask(enabled) { writeDepth = enabled; },
    drawArrays(_, start, count) {
      assert.equal(start, 0);
      assert.equal(count, bound ? bound.buffer.data.length / 10 : 3);
      draws.push({vao: bound, writeDepth, ...uniforms});
    }
  };
  const canvas = {getContext: () => gl, toDataURL: () => 'thumbnail'};
  return {screen, gl, canvas, draws, discarded, Renderer, renderer: new Renderer(canvas)};
}

test('graphics initialization reports missing WebGL and shader or program errors', () => {
  const {Renderer, canvas, gl} = scene();
  assert.throws(() => new Renderer({getContext: () => null}), /WebGL 2/);
  gl.getProgramParameter = () => false;
  gl.getProgramInfoLog = () => 'program link failed';
  assert.throws(() => new Renderer(canvas), /program link failed/);
  gl.getShaderParameter = () => false;
  gl.getShaderInfoLog = () => 'shader compile failed';
  assert.throws(() => new Renderer(canvas), /shader compile failed/);
});

test('vehicle upload tags only the rotating wheel vertices and preserves fixed calipers', () => {
  const {renderer} = scene();
  const mesh = Racer.buildCar(cars[0]);
  const {buffer, radius} = renderer.vehicle(cars[0]);
  assert.equal(radius, mesh.wheelRadius);
  assert.equal(buffer.data.length, mesh.count * 10);
  const moving = new Uint8Array(mesh.count);
  for (const [start, end] of mesh.spinning) moving.fill(1, start, end);
  for (let i = 0; i < mesh.count; i++) {
    const material = 10 * i + 9;
    assert.equal(buffer.data[material], mesh.data[material] + 10 * moving[i]);
  }
});

test('thumbnails omit the sky and reflection, then the garage reuses the car at bounded resolutions', () => {
  const {renderer, canvas, screen, draws} = scene();
  assert.equal(renderer.thumbnail(cars[0]), 'thumbnail');
  assert.deepEqual([canvas.width, canvas.height], [360, 162]);
  const car = draws.at(-1).vao;
  const shadow = renderer.shadow.vao;
  assert.equal(draws.length, 2);
  assert.equal(draws[0].vao, shadow);
  assert.notEqual(car, shadow);

  renderer.garage(cars[0]);
  assert.deepEqual([canvas.width, canvas.height], [2304, 1296]);
  assert.equal(draws.length, 4);
  assert.equal(draws[0].vao, null);
  assert.equal(draws[1].vao, car);
  assert.equal(draws[2].vao, shadow);
  assert.equal(draws[1].mirror, 1);
  assert.equal(draws[2].writeDepth, false);
  assert.equal(draws[3].writeDepth, true);
  assert.equal(draws[3].mirror, 0);
  assert.equal(draws[3].vao, car);
  const wide = draws[3];

  Object.assign(screen, {innerWidth: 390, innerHeight: 844});
  renderer.garage(cars[0], Math.PI / 2);
  assert.deepEqual([canvas.width, canvas.height], [693, 1500]);
  assert.notDeepEqual(draws[3].shift, wide.shift);
  assert.notDeepEqual(draws[3].model, wide.model);
});

test('circuit previews share the race mesh and release both GPU handles on a track change', () => {
  const {renderer, draws, discarded} = scene();
  renderer.preview(tracks[2]);
  const space = renderer.world;
  assert.equal(draws[0].mode, 2);
  assert.equal(draws[0].night, 1);
  renderer.race(new Race({track: tracks[2], car: cars[0], opponents: 0, laps: 1}));
  assert.equal(draws[1].vao, space.vao);
  assert.equal(discarded.length, 0);
  renderer.preview(tracks[0]);
  assert.equal(draws[0].mode, 0);
  assert.equal(draws[0].night, 0);
  assert.notEqual(draws[1].vao, space.vao);
  assert.equal(discarded.length, 2);
  assert.ok(discarded.includes(space.buffer) && discarded.includes(space.vao));
});

test('race cameras cull distant cars and finishers, and the nose view hides only the player', () => {
  const {renderer, draws, screen} = scene();
  const race = new Race({track: tracks[0], car: cars[0], opponents: 3, laps: 1});
  const [player, rival, distant, finished] = race.drivers;
  distant.s = race.track.length / 2;
  finished.finishTime = 29;
  Object.assign(player, {travel: 14, braking: true});
  renderer.race(race);
  const [sky, , , body, , other] = draws;
  assert.equal(draws.length, 6); // Sky, circuit and two car/shadow pairs.
  assert.equal(body.vao, renderer.vehicle(player.car).vao);
  assert.equal(other.vao, renderer.vehicle(rival.car).vao);
  assert.equal(body.braking, 1);
  assert.equal(other.braking, 0);
  const [angle, radius] = body.wheel;
  assert.ok(angle > 0 && angle < 2 * Math.PI);
  assert.ok(Math.abs(angle - (player.travel / radius) % (2 * Math.PI)) < 1e-9);
  assert.equal(other.wheel[0], 0);

  renderer.race(race, 1);
  assert.ok(draws[0].eye[1] > sky.eye[1] && draws[0].eye[2] > sky.eye[2]);
  Object.assign(screen, {innerWidth: 390, innerHeight: 844});
  renderer.race(race, 2);
  assert.ok(draws[0].scaleXY[1] > sky.scaleXY[1]);
  assert.ok(draws[0].eye[2] < -player.s);
  assert.equal(draws.length, 4);
  assert.equal(draws.at(-1).vao, other.vao);
});
