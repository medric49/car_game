(() => {
  'use strict';
  const F=globalThis.FL??={};
  // The entire mix is generated locally. Two filtered crowd beds swell with play.
  class StadiumSound {
    constructor(){this.muted=false;}
    unlock(){
      if (this.ctx) { if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{}); return; }
      if (!globalThis.AudioContext) return;
      try {
        const ctx=this.ctx=new AudioContext();
        this.master=ctx.createGain();
        this.master.gain.value=this.muted?0:.48;
        this.master.connect(ctx.destination);
        const noise=this.noise=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
        const channel=noise.getChannelData(0);
        for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1;
        this.crowd=ctx.createGain();
        this.crowd.gain.value=0;this.crowd.connect(this.master);
        for(const hz of [490,1210]){
          const bed=this.wind(hz,this.crowd);
          bed.loop=true;bed.playbackRate.value=hz===490?.91:1.2;bed.start();
        }
      } catch {this.ctx=null;}
    }
    wind(hz,target){
      const c=this.ctx,source=c.createBufferSource(),filter=c.createBiquadFilter();
      source.buffer=this.noise;filter.type='bandpass';filter.frequency.value=hz;
      filter.Q.value=2.6;source.connect(filter);filter.connect(target);
      return source;
    }
    mute(){
      this.muted=!this.muted;
      if(this.ctx)this.master.gain.setTargetAtTime(this.muted?0:.48,this.ctx.currentTime,.04);
    }
    set(volume){
      if(!this.ctx)return;
      this.crowd.gain.setTargetAtTime(volume,this.ctx.currentTime,.21);
    }
    cue(kind){
      if(!this.ctx||this.muted)return;
      const c=this.ctx,t=c.currentTime;
      const envelope=(amp,duration)=>{
        const g=c.createGain();g.connect(this.master);
        g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(amp,t+.012);
        g.gain.exponentialRampToValueAtTime(.0001,t+duration);return g;
      };
      if(kind==='kick'){
        const hit=this.wind(980,envelope(.95,.15));hit.start();hit.stop(t+.16);
      }
      const whistle=kind==='whistle';
      const goal=kind==='goal';
      const tone=kind==='kick'?178:whistle?2850:goal?185:520;
      const duration=whistle?.65:goal?1.6:.16;
      for(const ratio of (whistle?[1,1.045]:goal?[1,1.5,2,2.5]:[1])){
        const osc=c.createOscillator();
        osc.type=whistle?'triangle':'sine';
        osc.frequency.setValueAtTime(tone*ratio,t);
        osc.frequency.exponentialRampToValueAtTime(tone*ratio*(kind==='kick'?.28:1.12),t+duration*.5);
        osc.connect(envelope(whistle?.075:kind==='kick'?.72:.13,duration));
        osc.start();osc.stop(t+duration);
      }
    }
  }
  F.StadiumSound=StadiumSound;
})();
