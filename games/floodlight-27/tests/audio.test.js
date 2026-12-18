'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../play/audio.js');

// Record scheduling without speakers or an audio clock.
function parameter(){
  return {
    setTargetAtTime(value,time){this.target=[value,time];},
    setValueAtTime(value,time){this.initial=[value,time];},
    linearRampToValueAtTime(value){this.peak=value;},
    exponentialRampToValueAtTime(value,time){this.end=[value,time];}
  };
}
class AudioContext {
  currentTime=3;
  sampleRate=8000;
  started=[];
  resume(){this.state='running';return Promise.resolve();}
  createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length)};}
  createGain(){return {gain:parameter(),connect(){}};}
  createBiquadFilter(){return {frequency:{},Q:{},connect(){}};}
  source(){
    const {started}=this;
    return {
      connect(node){this.output=node;},
      start(){started.push(this);},
      stop(time){this.stopTime=time;}
    };
  }
  createBufferSource(){return {...this.source(),playbackRate:{}};}
  createOscillator(){return {...this.source(),frequency:parameter()};}
}

function useDevice(t,device){
  const original=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  t.after(()=>{
    if(original) Object.defineProperty(globalThis,'AudioContext',original);
    else delete globalThis.AudioContext;
  });
  globalThis.AudioContext=device;
}

test('sound is optional and unlocking recovers from an unavailable device',async t=>{
  useDevice(t,undefined);
  const sound=new FL.StadiumSound();
  sound.unlock();
  sound.cue('kick');
  sound.set(.4);
  sound.mute();
  globalThis.AudioContext=class {constructor(){throw new Error('disabled');}};
  sound.unlock();
  assert.ok(!sound.ctx);
  globalThis.AudioContext=AudioContext;
  sound.unlock();
  const {ctx}=sound;
  assert.equal(sound.master.gain.value,0);
  assert.equal(ctx.started.length,2);
  assert.ok(ctx.started.every(node=>node.loop && node.buffer===sound.noise));
  ctx.state='suspended';
  ctx.resume=()=>Promise.reject(new Error('blocked until a user gesture'));
  sound.unlock();
  await Promise.resolve();
  assert.equal(ctx.state,'suspended');
  delete ctx.resume;
  sound.unlock();
  sound.cue('goal');
  assert.equal(ctx.state,'running');
  assert.equal(ctx.started.length,2);
  sound.mute();
  assert.ok(sound.master.gain.target[0]>0);
  sound.set(.36);
  assert.deepEqual(sound.crowd.gain.target,[.36,ctx.currentTime]);
  sound.mute();
  assert.deepEqual(sound.master.gain.target,[0,ctx.currentTime]);
});

test('a kick, whistle and goal schedule distinct notes which decay and stop',t=>{
  useDevice(t,AudioContext);
  const sound=new FL.StadiumSound();
  sound.unlock();
  const {ctx}=sound;
  for(const [cue,tones] of [['kick',1],['whistle',2],['goal',4]]){
    const offset=ctx.started.length;
    sound.cue(cue);
    const sources=ctx.started.slice(offset);
    assert.ok(sources.every(s=>s.stopTime>ctx.currentTime && s.stopTime<=ctx.currentTime+2));
    const notes=sources.filter(s=>s.frequency);
    assert.equal(notes.length,tones);
    for(const note of notes){
      const {gain}=note.output;
      assert.ok(gain.peak>gain.initial[0] && gain.end[0]<gain.peak);
      assert.equal(gain.end[1],note.stopTime);
      const [start,time]=note.frequency.initial;
      assert.equal(time,ctx.currentTime);
      assert.equal(note.frequency.end[0]<start,cue==='kick');
    }
  }
});
