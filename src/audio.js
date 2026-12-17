(() => {
  'use strict';

  // The score uses zero-based scale degrees. Each pattern spans sixteen 16th notes.
  const minor = [0, 2, 3, 5, 7, 8, 10];
  const scores = [
    {
      name: 'After Hours', biome: 'garage', bpm: 96, root: 38, scale: minor,
      chords: '05230526', tone: 'sine', swing: .17,
      hook: ['4..2..4.7....6..', '5...2..0...2..3.'],
      reply: ['7..9..7.4..2....', '5...4.3...1..2..'],
      bass: '0.....4.7..0..4.', kick: 'x.....x...x.....', snare: '....x.......x...'
    },
    {
      name: 'Voltage Run', biome: 'city', bpm: 128, root: 33, scale: minor,
      chords: '05630546', tone: 'sawtooth', swing: 0,
      hook: ['7..4..7.9.7..4..', '5..2..5.7..6..4.'],
      reply: ['2.4..7..6..4..2.', '7...5.7..8..6...'],
      bass: '0.7.0..40.7.0.4.', kick: 'x...x...x...x...', snare: '....x.......x...'
    },
    {
      name: 'Canopy Echo', biome: 'forest', bpm: 111, root: 40,
      scale: [0, 2, 3, 5, 7, 9, 10], chords: '03036303', tone: 'triangle', swing: .25,
      hook: ['0..2.4..6..4.2..', '3.5..7.....5..3.'],
      reply: ['4.2..0..3.2..0..', '1..3.5..3..1..6.'],
      bass: '0..4..7...0..4..', kick: 'x..x..x..x....x.', snare: '....x.......x..x'
    },
    {
      name: 'Zero Periapsis', biome: 'space', bpm: 146, root: 37,
      scale: [0, 2, 4, 6, 7, 9, 11], chords: '01450121', tone: 'sine', swing: 0,
      hook: ['7.......4...3...', '8.....7.....4...'],
      reply: ['6...4..1....4...', '5.....2...0.....'],
      bass: '0......70.....4.', kick: 'x......x..x...x.', snare: '........x.......'
    },
    {
      name: 'Dust Signal', biome: 'desert', bpm: 137, root: 35,
      scale: [0, 1, 3, 5, 7, 8, 10], chords: '01030160', tone: 'square', swing: .04,
      hook: ['0.1.0..4..2.1...', '5..3..1...3.1.0.'],
      reply: ['7..8.7..4..2..4.', '3..1..0.3.2.1...'],
      bass: '0.0..70.0.4..70.', kick: 'x..x..x.x..x.x..', snare: '....x.......x...'
    },
    {
      name: 'Tidal Light', biome: 'coast', bpm: 118, root: 36,
      scale: [0, 2, 4, 5, 7, 9, 11], chords: '03450314', tone: 'triangle', swing: .12,
      hook: ['2..4..7...4..2..', '3..5.7..5...4.3.'],
      reply: ['8..6.4..8..6..4.', '9..7..4..2.4..5.'],
      bass: '0..7..4.0..4..7.', kick: 'x...x...x..xx...', snare: '....x.......x...'
    }
  ];

  const songs = scores.map(({ name, biome, bpm }) => ({ name, biome, bpm }));
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const unit = n => Math.min(1, Math.max(0, Number(n) || 0));
  const pitch = (song, degree) => song.root + song.scale[degree % 7] + 12 * Math.floor(degree / 7);

  function gain(ctx, out, value) {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(out);
    return node;
  }

  function filter(ctx, out, type, frequency, resonance = .7) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = resonance;
    node.connect(out);
    return node;
  }

  // Every one-shot voice has a finite lifetime and a short attack to avoid clicks.
  function burst(src, out, t, length, volume, attack = .004) {
    const env = gain(src.context, out, 0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + attack);
    env.gain.exponentialRampToValueAtTime(.0001, t + length);
    src.connect(env);
    src.start(t);
    src.stop(t + length + .006);
  }

  function tone(out, t, type, from, length, volume, to = from, attack) {
    const osc = out.context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length * .65);
    burst(osc, out, t, length, volume, attack);
  }

  function hiss(out, noise, t, frequency, length, volume, type = 'highpass') {
    const src = out.context.createBufferSource();
    src.buffer = noise;
    burst(src, filter(out.context, out, type, frequency), t, length, volume);
  }

  function pan(ctx, out, amount) {
    if (!ctx.createStereoPanner) return out;
    const node = ctx.createStereoPanner();
    node.pan.value = amount;
    node.connect(out);
    return node;
  }

  function noteStep(song, { mix, left, right }, noise, step, t, tick) {
    const bar = Math.floor(step / 16);
    const part = Math.floor(bar / 8);
    const pos = step % 16;
    const chord = +song.chords[bar % 8];
    const chordHz = degree => hz(pitch(song, chord + degree));
    const breakdown = part === 2 && bar % 8 < 6;

    // A chord bed, thin enough to leave space for the engine.
    if (pos === 0) {
      for (const n of [0, 2, 4, 6]) {
        tone(n % 4 ? left : right, t, 'triangle', chordHz(n) * 2, tick * 24, .048, chordHz(n) * 2.011, .12);
      }
    }

    // A hook, a response, a sparse middle eight and a final alternating refrain.
    const answer = part === 1 || (part === 3 && bar % 4 > 1);
    const pattern = (answer ? song.reply : song.hook)[bar % 2];
    if (pattern[pos] !== '.' && (!breakdown || pos % 4 === 0)) {
      const f = hz(pitch(song, +pattern[pos]) + 24);
      const vol = { sine: .116, triangle: .132, square: .05, sawtooth: .072 }[song.tone];
      tone(mix, t, song.tone, f, tick * 6, vol);
      tone(right, t + tick * 3, 'sine', f * 1.003, tick * 4, .025);
    }
    if ((part !== 0 || song.biome === 'space') && pos % 2 === 1) {
      const n = [0, 4, 7, 2, 6, 4, 2, 7][pos >> 1];
      tone(left, t, 'sine', chordHz(n) * 4, tick * 2.7, .04);
    }
    if (song.bass[pos] !== '.' && (!breakdown || pos === 0)) {
      const f = chordHz(+song.bass[pos]);
      tone(mix, t, 'triangle', f, tick * 4, .18);
      tone(mix, t, 'sine', f, tick * 3, .105);
    }
    if (breakdown) return;
    if (song.kick[pos] === 'x') tone(mix, t, 'sine', 142, .32, .35, 41);
    const fill = bar % 8 === 7 && pos >= 13;
    if (song.snare[pos] === 'x' || fill) {
      tone(mix, t, 'triangle', 210, .13, .12, 116);
      hiss(mix, noise, t, 1450, .25, fill ? .11 : .19);
    }
    if (pos % 2 === 0 || (part === 3 && pos > 11)) {
      const accent = pos % 4 === 2;
      hiss(mix, noise, t, 4900, accent ? .12 : .06, accent ? .112 : .068);
    }
  }

  class Sound {
    constructor() {
      this.music = .62;
      this.sfx = .72;
      this.index = 0;
      this.paused = false;
      this.lastImpact = -1;
    }

    // Called from a user gesture. Silent operation remains possible without Web Audio.
    unlock() {
      if (this.paused) return;
      if (!this.ctx) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return;
        let ctx;
        try { ctx = new Context(); } catch { return; }
        this.ctx = ctx;
        const master = ctx.createDynamicsCompressor();
        master.threshold.value = -12;
        master.ratio.value = 4;
        master.connect(ctx.destination);
        this.musicBus = gain(ctx, master, this.music);
        this.effects = gain(ctx, master, this.sfx);
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        this.startSong();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      if (this.timer == null) {
        this.schedule();
        this.timer = setInterval(() => this.schedule(), 80);
      }
    }

    play(index) {
      if (!Number.isInteger(index) || !scores[index] || this.index === index) return;
      this.index = index;
      if (this.ctx) this.startSong();
    }

    startSong() {
      const now = this.ctx.currentTime;
      if (this.fader) this.fader.gain.setTargetAtTime(0, now, .017);
      this.fader = gain(this.ctx, this.musicBus, 1);
      const mix = filter(this.ctx, this.fader, 'lowpass', 5500);
      this.channels = { mix, left: pan(this.ctx, mix, -.44), right: pan(this.ctx, mix, .44) };
      this.step = 0;
      this.next = now + .025;
      this.schedule();
    }

    schedule() {
      if (this.paused) return;
      const now = this.ctx.currentTime;
      const song = scores[this.index];
      const tick = 15 / song.bpm;
      // Avoid replaying a backlog if the tab or renderer stalls.
      if (this.next < now) this.next = now + .02;
      while (this.next < now + .28) {
        const delay = this.step % 2 ? tick * song.swing : 0;
        if (this.music) noteStep(song, this.channels, this.noise, this.step, this.next + delay, tick);
        this.next += tick;
        this.step = (this.step + 1) % 512;
      }
    }

    setVolume(music, sfx) {
      this.music = unit(music);
      this.sfx = unit(sfx);
      if (!this.ctx) return;
      this.musicBus.gain.setTargetAtTime(this.music, this.ctx.currentTime, .015);
      this.effects.gain.setTargetAtTime(this.sfx, this.ctx.currentTime, .015);
    }

    startEngine() {
      const ctx = this.ctx;
      const output = gain(ctx, this.effects, 0);
      output.gain.setTargetAtTime(1, ctx.currentTime, .06);
      const motor = gain(ctx, filter(ctx, output, 'lowpass', 880), 0);
      const voices = ['sawtooth', 'triangle'].map(type => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.connect(motor);
        osc.start();
        return osc;
      });
      const road = ctx.createBufferSource();
      road.buffer = this.noise;
      road.loop = true;
      const wind = gain(ctx, output, 0);
      const skid = gain(ctx, output, 0);
      road.connect(filter(ctx, wind, 'bandpass', 430));
      road.connect(filter(ctx, skid, 'bandpass', 1720, 4));
      road.start();
      this.engine = { output, motor, voices, road, wind, skid };
    }

    drive(speedMps, maxSpeedMps, gas, sliding) {
      if (!this.ctx || this.paused) return;
      if (!this.engine) this.startEngine();
      const { motor, voices, wind, skid } = this.engine;
      const t = this.ctx.currentTime;
      const ratio = unit(speedMps / maxSpeedMps);
      const gear = 1 + Math.min(5, Math.floor(ratio * 6));
      const rpm = (ratio * 6 - gear + 1 + (gear - 1) * .72) / (1 + (gear - 1) * .72);
      const pitch = (35 + 88 * rpm + (gas ? 12 : 0)) * (1 + .012 * Math.sin(t * 21));
      voices[0].frequency.setTargetAtTime(pitch, t, .075);
      voices[1].frequency.setTargetAtTime(pitch * 2.013, t, .075);
      motor.gain.setTargetAtTime((gas ? .082 : .029) + .018 * ratio, t, .1);
      wind.gain.setTargetAtTime(.25 * ratio ** 2, t, .15);
      skid.gain.setTargetAtTime(sliding ? .5 * Math.sqrt(ratio) : 0, t, .045);
    }

    park() {
      if (!this.engine) return;
      const { output, voices, road } = this.engine;
      const now = this.ctx.currentTime;
      output.gain.setTargetAtTime(0, now, .023);
      for (const src of [...voices, road]) src.stop(now + .2);
      this.engine = null;
    }

    cue(name) {
      if (!this.ctx || this.paused || !this.sfx) return;
      const t = this.ctx.currentTime;
      const out = this.effects;
      switch (name) {
        case 'click': tone(out, t, 'sine', 800, .085, .16, 1320); break;
        case 'count': tone(out, t, 'triangle', 440, .29, .36); break;
        case 'go': tone(out, t, 'triangle', 880, .65, .44); break;
        case 'impact':
          if (t - this.lastImpact < .18) return;
          this.lastImpact = t;
          tone(out, t, 'sine', 146, .39, .48, 33);
          hiss(out, this.noise, t, 2600, .36, .51, 'lowpass');
          break;
        case 'finish':
          [0, 4, 7, 12, 16, 19].forEach((n, i) => {
            tone(out, t + i * .105, 'triangle', hz(60 + n), .82, .28);
          });
          break;
      }
    }

    suspend(paused) {
      this.paused = paused;
      if (!this.ctx) return;
      if (!paused) return this.unlock();
      clearInterval(this.timer);
      this.timer = null;
      this.ctx.suspend().catch(() => {});
    }
  }

  globalThis.Racer = Object.assign(globalThis.Racer || {}, { Sound, songs });
})();
