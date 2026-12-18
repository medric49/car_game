'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../play/src/audio.js');

const { Sound, songs } = globalThis.Racer;

// Exercise the real scheduler against a virtual clock. Audio parameters reject
// invalid frequencies and timing just as a browser would.
function parameter() {
  return {
    value: 0,
    setValueAtTime(value, time) {
      assert.ok(Number.isFinite(value) && time >= 0);
      this.value = value;
    },
    setTargetAtTime(value, time, constant) {
      assert.ok(constant > 0);
      this.setValueAtTime(value, time);
    },
    linearRampToValueAtTime(value, time) { this.setValueAtTime(value, time); },
    exponentialRampToValueAtTime(value, time) {
      assert.ok(value > 0 && this.value > 0);
      this.setValueAtTime(value, time);
    }
  };
}

class AudioClock {
  sampleRate = 48000;
  currentTime = 0;
  state = 'suspended';
  sources = [];
  node() { return { context: this, connect() {} }; }
  source() {
    const result = {
      ...this.node(),
      start(time = 0) { this.begin = time; },
      stop(time) { assert.ok(time > this.begin); this.end = time; }
    };
    this.sources.push(result);
    return result;
  }
  createBuffer(_, length) { return { getChannelData: () => new Float32Array(length) }; }
  createGain() { return { ...this.node(), gain: parameter() }; }
  createOscillator() { return Object.assign(this.source(), { frequency: parameter() }); }
  createBufferSource() { return this.source(); }
  createStereoPanner() { return { ...this.node(), pan: parameter() }; }
  createBiquadFilter() { return { ...this.node(), frequency: parameter(), Q: parameter() }; }
  createDynamicsCompressor() { return { ...this.node(), threshold: parameter(), ratio: parameter() }; }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
}

function setup(t) {
  const oldContext = globalThis.AudioContext;
  globalThis.AudioContext = AudioClock;
  const sound = new Sound();
  t.after(() => {
    sound.suspend(true);
    if (oldContext) globalThis.AudioContext = oldContext;
    else delete globalThis.AudioContext;
  });
  return sound;
}

test('the garage and five biomes each have their own theme', () => {
  assert.deepEqual(songs.map(s => s.biome), ['garage', 'city', 'forest', 'space', 'desert', 'coast']);
  assert.equal(new Set(songs.map(s => s.name)).size, 6);
  assert.ok(songs.every(s => s.bpm > 80 && s.bpm < 160));
});

test('audio waits for a gesture and retains track and mixer settings', t => {
  const sound = setup(t);
  sound.play(3);
  sound.play(-1);
  sound.setVolume(1.4, -.2);
  sound.drive(20, 70, true, false);
  sound.park();
  sound.cue('go');
  sound.suspend(true);
  sound.suspend(false);
  assert.equal(sound.ctx, undefined);
  sound.unlock();
  const ctx = sound.ctx;
  sound.unlock();
  assert.equal(sound.ctx, ctx);
  assert.equal(sound.index, 3);
  assert.equal(sound.musicBus.gain.value, 1);
  assert.equal(sound.effects.gain.value, 0);
  sound.setVolume(.15, .81);
  assert.equal(sound.musicBus.gain.value, .15);
  assert.equal(sound.effects.gain.value, .81);
  sound.suspend(true);
  assert.equal(ctx.state, 'suspended');
  assert.equal(sound.timer, null);
  sound.suspend(false);
  assert.equal(ctx.state, 'running');
});

test('audio retries blocked playback on the next gesture without duplicating the scheduler', async t => {
  const sound = setup(t);
  const timers = new Set();
  t.mock.method(globalThis, 'setInterval', fn => { timers.add(fn); return fn; });
  t.mock.method(globalThis, 'clearInterval', fn => timers.delete(fn));
  let blocked = true;
  globalThis.AudioContext = class extends AudioClock {
    createStereoPanner = undefined;
    async resume() {
      if (blocked) throw Error('Playback blocked');
      await super.resume();
    }
    async suspend() { throw Error('Already suspended'); }
  };
  sound.unlock();
  assert.equal(sound.ctx.state, 'suspended');
  assert.equal(sound.channels.left, sound.channels.mix);
  blocked = false;
  sound.unlock();
  await Promise.resolve();
  assert.equal(sound.ctx.state, 'running');
  assert.equal(timers.size, 1);
  const previous = sound.step;
  sound.ctx.currentTime += .2;
  for (const tick of timers) tick();
  assert.ok(sound.step > previous);
  sound.suspend(true);
  sound.unlock();
  assert.equal(timers.size, 0);
});

test('all 32 bars of each score loop with scheduled, finite voices', t => {
  const sound = setup(t);
  sound.unlock();
  const ctx = sound.ctx;
  for (const [i, song] of songs.entries()) {
    sound.play(i);
    const start = ctx.currentTime;
    const span = 32 * 4 * 60 / song.bpm;
    for (let seconds = .08; seconds < span + .24; seconds += .08) {
      ctx.currentTime = start + seconds;
      sound.schedule();
    }
    assert.ok(ctx.sources.length > 600, song.name);
    assert.ok(ctx.sources.some(src => src.begin >= start + span), song.name);
    assert.ok(ctx.sources.every(src => src.end > src.begin), song.name);
    assert.ok(sound.step < 8, song.name);
    ctx.sources.length = 0;
  }
});

test('engine reuses sources, changes pitch with speed and stops independently', t => {
  const sound = setup(t);
  sound.unlock();
  const ctx = sound.ctx;
  sound.drive(0, 90, false, false);
  const { voices, skid, road } = sound.engine;
  const base = voices[0].frequency.value;
  const initial = ctx.sources.length;
  for (let i = 0; i < 120; i++) sound.drive(i, 90, true, i > 100);
  assert.equal(ctx.sources.length, initial);
  assert.ok(voices[0].frequency.value > base);
  assert.ok(skid.gain.value > 0);
  sound.park();
  sound.park();
  assert.ok([...voices, road].every(src => src.end > ctx.currentTime));
  assert.equal(ctx.state, 'running');
  assert.equal(sound.musicBus.gain.value, sound.music);
});

test('race cues include a rate-limited collision and respect mute', t => {
  const sound = setup(t);
  sound.unlock();
  const ctx = sound.ctx;
  for (const cue of ['click', 'count', 'go', 'finish', 'impact']) {
    const before = ctx.sources.length;
    sound.cue(cue);
    assert.ok(ctx.sources.length > before);
  }
  const count = ctx.sources.length;
  sound.cue('impact');
  assert.equal(ctx.sources.length, count);
  sound.setVolume(0, 0);
  sound.cue('finish');
  ctx.currentTime += 90;
  sound.schedule();
  assert.equal(ctx.sources.length, count);
  sound.setVolume(1, 1);
  ctx.currentTime += 90;
  sound.schedule();
  assert.ok(ctx.sources.length > count && ctx.sources.length < count + 24);
});
