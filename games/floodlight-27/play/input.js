(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  const bindings = {
    KeyW:'up', ArrowUp:'up', KeyS:'down', ArrowDown:'down', KeyA:'left', ArrowLeft:'left',
    KeyD:'right', ArrowRight:'right', ShiftLeft:'sprint', ShiftRight:'sprint',
    KeyJ:'short', KeyI:'long', KeyL:'through', KeyO:'lob', KeyK:'shoot', KeyU:'chip',
    KeyH:'call', KeyQ:'switch', Space:'tackle', KeyX:'slide',
    KeyE:'skill', KeyR:'roll', KeyF:'feint'
  };
  const kicks = new Set(['short','long','through','lob','shoot','chip']);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  // Work in camera space until the last moment. Restart aim stays in world space
  // when switching cameras, so the same corner or penalty can be inspected.
  class Controls {
    constructor() {
      this.reset();
      this.restart = null;
    }
    reset() {
      this.buttons = new Map();
      this.stick = [0,0];
      this.pending = null;
      this.charge = null;
    }
    down(key, command) {
      if (this.buttons.has(key)) return;
      this.buttons.set(key,command);
      if (kicks.has(command)) this.charge = {key, action:command, power:.18};
      else if (['skill','feint','roll','switch','call','slide','tackle'].includes(command)) {
        this.pending = {action:command};
        this.charge = null;
      }
    }
    up(key, cancel=false) {
      this.buttons.delete(key);
      if (key === this.charge?.key) {
        if (!cancel) this.pending = this.charge;
        this.charge = null;
      }
    }
    prepare(m) {
      const r=m.restart;
      if (r === this.restart) return;
      this.restart=r;
      this.lift=.42;
      this.turn=0;
      if (!r) return;
      this.reset();
      const dir=m.dir(r.team);
      if (r.kind==='throw') this.origin=Math.atan2(-r.z,dir*10);
      else if (r.kind==='corner') this.origin=Math.atan2(-r.z,dir*44-r.x);
      else if (r.kind==='goalKick') this.origin=Math.atan2(-r.z,dir*34);
      else this.origin=Math.atan2(-r.z,52.5*dir-r.x);
    }
    aim() {
      const aiming=this.restart?.team===0 && !['drop','kickoff'].includes(this.restart.kind);
      const angle=this.origin+this.turn;
      return {aimX:aiming?Math.cos(angle):0, aimZ:aiming?Math.sin(angle):0,
        lift:this.lift ?? .42, power:this.charge?.power || 0};
    }
    sample(m,basis={x:0,z:-1}) {
      this.prepare(m);
      const active=new Set(this.buttons.values());
      let dx=Number(active.has('right'))-Number(active.has('left'))+this.stick[0];
      let dy=Number(active.has('up'))-Number(active.has('down'))-this.stick[1];
      const scale=Math.max(1,Math.hypot(dx,dy));
      dx/=scale; dy/=scale;
      const r=m.restart;
      if (r?.team===0 && r.kind!=='kickoff') {
        const rate=r.kind==='penalty'?.49:['free','indirect'].includes(r.kind)?.67:1.2;
        const limit=r.kind==='penalty'?.42:Math.PI;
        this.turn=clamp(this.turn+dx*rate/60,-limit,limit);
        this.lift=clamp(this.lift+dy/75,0,1);
      }
      if (this.charge) this.charge.power=Math.min(1,this.charge.power+1/46);
      const {action=null,power=.5}=this.pending||{};
      this.pending=null;
      const defending=r?.team===1 && r.kind==='penalty';
      return {
        ...this.aim(), action, power, sprint:active.has('sprint'),
        x:dy*basis.x-dx*basis.z,
        z:defending ? (dx||-dy)*m.dir(1) : dy*basis.z+dx*basis.x
      };
    }
  }
  Object.assign(F,{Controls,bindings});
})();
