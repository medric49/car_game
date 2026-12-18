(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  // Directions are relative to the carrier at the first stroke. Keep that
  // frame fixed through the gesture, even when the player is also steering.
  const moves = {
    FL:'skill', FR:'skill', FB:'heel', BFF:'rainbow',
    LBR:'elastico', RBL:'elastico', BLFR:'roulette', BRFL:'roulette'
  };
  const prefixes = new Set(['F','B','L','R','LB','RB','BL','BR','BLF','BRF','BF']);
  const single = {F:'skill',B:'feint',L:'feint',R:'feint',BF:'heel'};

  class Gestures {
    constructor() { this.reset(); }
    reset() {
      this.path = '';
      this.age = this.held = this.gap = 0;
      this.waitForRelease = false;
    }
    finish(action) {
      const last = this.path.at(-1);
      const skillSide = last==='L' ? -1 : last==='R' ? 1 : this.side;
      const held = !this.gap;
      this.reset();
      this.waitForRelease = held;
      return action ? {action,skillX:this.x,skillZ:this.z,skillSide} : null;
    }
    sample(player, {x=0,z=0,sprint=false}={}) {
      if (!player || (this.path && this.playerId!==player.id)) this.reset();
      if (!player) return null;
      const magnitude = Math.hypot(x,z);
      if (magnitude < .35) {
        this.waitForRelease = false;
        if (!this.path) return null;
        // A brief neutral interval lets keyboard taps compose like stick arcs.
        // Give the extra forward tap of a rainbow a slightly longer window.
        if (++this.gap >= (this.path==='BF' ? 10 : 7)) return this.finish(single[this.path]);
        return null;
      }
      if (this.waitForRelease) return null;
      if (!this.path) {
        this.playerId = player.id;
        this.heading = player.angle;
        this.side = player.side===1 ? -1 : 1;
      }
      this.x = x/magnitude;
      this.z = z/magnitude;
      const angle = Math.atan2(z,x)-this.heading;
      const previous = this.path.at(-1);
      let dir = 'FRBL'[Math.floor(angle*2/Math.PI+.500001)&3];
      // Hysteresis lets adjacent keys overlap without counting the intermediate
      // diagonal twice, and filters analog jitter near the 45-degree boundary.
      if (previous && !this.gap && Math.cos(angle-'FRBL'.indexOf(previous)*Math.PI/2)>.6) dir=previous;
      if (dir!==previous || (this.gap && this.path==='BF' && dir==='F')) {
        this.path += dir;
        this.held = 0;
      }
      this.age += this.gap+1;
      this.gap = 0;
      this.held++;
      if (this.age===1 && sprint) return this.finish('knock');
      if (this.age>45) return this.finish(null);
      if (moves[this.path]) return this.finish(moves[this.path]);
      if (!prefixes.has(this.path)) return this.finish(null);
      if (this.held>=12) {
        if (this.path==='R' || this.path==='L') return this.finish('roll');
        return this.finish(single[this.path]);
      }
      return null;
    }
  }
  F.Gestures = Gestures;
})();
