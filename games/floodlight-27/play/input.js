(() => {
  'use strict';
  const F=globalThis.FL??={};
  if (typeof module!=='undefined' && module.exports) {
    require('./keymap.js');
    require('./gestures.js');
  }
  const kicks=new Set(['short','long','through','lob','shoot','chip']);
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  function world(dx,dy,basis) {
    const scale=Math.max(1,Math.hypot(dx,dy));
    return {x:(dy*basis.x-dx*basis.z)/scale,z:(dy*basis.z+dx*basis.x)/scale};
  }
  function situation(m) {
    const owner=m.players?.[m.ball?.owner], keeper=m.keeper?.player;
    const defending=m.restart?m.restart.team===1:
      (owner || m.players?.[m.ball?.target] || m.players?.[m.ball?.last])?.team===1;
    const inHands=!!(owner?.held && owner===keeper);
    const locked=!!m.keeper?.locked && !m.restart;
    const keeping=locked && owner!==keeper;
    const offBall=owner && owner.team===0 && owner.id!==m.selected && !keeping && !inHands;
    return {defending,inHands,keeper,keeping,locked,offBall};
  }

  class Controls {
    constructor(map=new F.Keymap()) {
      this.map=map;
      this.gestures=new F.Gestures();
      this.restart=null;
      this.reset();
    }
    reset() {
      this.buttons=new Map();
      this.keys=new Map();
      this.stick=[0,0];
      this.pending=this.charge=null;
      this.events={};
      this.pulse=new Set();
      this.lastRush=-1;
      this.centerUntil=0;
      this.movingR=false;
      this.player=null;
      this.gestures.reset();
    }
    // Semantic controls are also used by the touch overlay.
    down(key,command,options={}) {
      if(this.buttons.has(key)) return;
      this.buttons.set(key,command);
      if(kicks.has(command)) this.charge={key,action:command,power:.18,...options};
      else if(!['up','down','left','right','sprint','l2'].includes(command)) {
        this.pending={action:command,...options};
        this.charge=null;
      }
    }
    up(key,cancel=false) {
      this.buttons.delete(key);
      if(key===this.charge?.key){
        if(!cancel) this.pending=this.charge;
        this.charge=null;
      }
    }
    held(id) { return this.keys.has(id); }
    use(...ids) {
      for(const id of ids) if(this.held(id)) this.keys.get(id).used=true;
    }
    press(code,m) {
      const id=this.map.button(code);
      if(!id || this.held(id)) return;
      this.prepare(m);
      const {defending,inHands,keeping,offBall,locked}=situation(m);
      const record={code,time:m.time,used:false,defending,keeping,locked,keeperBall:m.keeper?.mode==='ball'};
      this.keys.set(id,record);
      this.pulse.add(id);
      if(id.startsWith('plan')) this.events.mentality=Number(id.at(-1));
      if(/^d[A-Z]/.test(id)) this.events.tactic=id.slice(1).toLowerCase();
      if(id==='r2' && (this.held('r1') || this.held('l1') || this.held('slow'))) this.events.boost=true;
      if(id==='slow' || id==='power' && this.held('slow')){
        this.cancelKick();
        this.events.cancel=true;
      }
      if(id==='l3' || id==='r3') {
        if(this.held('l3') && this.held('r3')){
          this.use('l3','r3','l1');
          this.events.playerLock=true;
        } else if(id==='l3') this.use('l1');
        return;
      }
      if(id==='lock') { this.events.playerLock=true; return; }
      if(id==='flick' && !defending && !inHands) this.down(code,'flick');
      if(id==='l1' && defending && !keeping && !m.restart) {
        this.down(code,'switch');record.used=true;
      }
      if(!['cross','circle','square','triangle'].includes(id)) return;
      this.use('l1','r1','r3');
      const l1=this.held('l1'),r1=this.held('r1'),l2=this.held('l2');
      const shot=id===this.map.shoot, high=id===this.map.lob;
      if(m.restart?.team===1) return;
      if(inHands){
        this.down(code,id==='triangle'?'drop':id==='cross'?'short':'long',{driven:r1});
        return;
      }
      if(keeping || defending){
        if(id==='triangle'){
          if(m.time-this.lastRush<.34) this.centerUntil=m.time+1.65;
          else this.centerUntil=0;
          this.lastRush=m.time;
          record.rush=true;
        } else if(keeping) {
          if(shot) this.events.keeperPunch=true;
          if(high || id==='cross') this.events.keeperCatch=true;
        } else if(shot || high) {
          this.down(code,shot?'tackle':'slide',{hard:r1});
        }
        return;
      }
      if(offBall && !m.restart && !locked){
        this.down(code,'call');
        return;
      }
      const previous=this.charge || this.pending;
      if(id==='cross' && ['shoot','chip','long'].includes(previous?.action) && !m.restart){
        this.cancelKick();this.down(code,'fake');return;
      }
      const powerShot=shot && (this.held('power') || l1 && r1);
      const command=shot ? (l1 && !powerShot?'chip':'shoot') : high?'long':
        id==='cross'?'short':l1 && !r1?'lob':'through';
      this.down(code,command,{
        powerShot, finesse:shot && r1 && !powerShot, flair:l2, oneTwo:id==='cross' && l1,
        high:high && l1, driven:r1 && !shot, precision:r1 && id==='triangle'
      });
    }
    cancelKick() {
      this.charge=null;
      if(kicks.has(this.pending?.action)) this.pending=null;
    }
    release(code,m,cancel=false) {
      const id=this.map.button(code), record=this.keys.get(id);
      this.up(code,cancel);
      if(!record) return;
      this.keys.delete(id);
      if(cancel || !m || record.used) return;
      const duration=m.time-record.time;
      if(id==='l3') this.events.keeperToggle=true;
      if(id==='r3' && !record.defending && !record.keeping && duration<.25 && !m.restart)
        this.pending={action:'flick'};
      if(duration>.28 || m.restart || record.defending || record.keeping || record.locked || record.keeperBall) return;
      if(id==='l1') this.pending={action:'call'};
      if(id==='r1') this.events.support=true;
    }
    // Set-piece aim stays in world space through camera changes.
    prepare(m) {
      const r=m.restart;
      if(r===this.restart) return;
      this.restart=r;
      this.lift=.42;
      this.turn=0;
      if(!r) return;
      this.reset();
      const dir=m.dir(r.team);
      if(r.kind==='throw') this.origin=Math.atan2(-r.z,dir*10);
      else if(r.kind==='corner') this.origin=Math.atan2(-r.z,dir*44-r.x);
      else if(r.kind==='goalKick') this.origin=Math.atan2(-r.z,dir*34);
      else this.origin=Math.atan2(-r.z,52.5*dir-r.x);
    }
    aim() {
      const aiming=this.restart?.team===0 && !['drop','kickoff'].includes(this.restart.kind);
      const angle=this.origin+this.turn;
      return {aimX:aiming?Math.cos(angle):0,aimZ:aiming?Math.sin(angle):0,
        lift:this.lift??.42,power:this.charge?.power || 0};
    }
    sample(m,basis={x:0,z:-1}) {
      this.prepare(m);
      const r=m.restart, {defending,keeping,inHands,locked}=situation(m);
      const active=new Set(this.buttons.values());
      const on=id=>this.held(id) || this.pulse.has(id) || active.has(id);
      const axis=(a,b)=>Number(on(a))-Number(on(b));
      let dx=axis('right','left')+this.stick[0],dy=axis('up','down')-this.stick[1];
      let rx=axis('rRight','rLeft'),ry=axis('rUp','rDown');
      // The modifier lets one set of directions drive both sticks. An explicit
      // right-stick input takes precedence so the two sticks can move independently.
      if((on('skill') || on('knock')) && !(rx||ry)) {
        rx=dx;ry=dy;dx=dy=0;
      }
      const left=world(dx,dy,basis),right=world(rx,ry,basis);
      const movingR=!!(rx||ry);
      const strike=r?.team===1 && r.kind==='penalty';
      if(r?.team===0 && r.kind!=='kickoff'){
        const rate=r.kind==='penalty'?.49:['free','indirect'].includes(r.kind)?.67:1.2;
        const limit=r.kind==='penalty'?.42:Math.PI;
        this.turn=clamp(this.turn+dx*rate/60,-limit,limit);
        this.lift=clamp(this.lift+dy/75,0,1);
      }
      // R3 is also a first-touch flick in attack. Don't pull the camera to our goal
      // while the user is still tapping it or pressing both sticks for player lock.
      const r3=this.keys.get('r3');
      const manual=!!r3 && !r3.used && !this.held('l3') &&
        (defending || locked || m.time-r3.time>=.25);
      const steer=manual && (movingR || dx || dy);
      const goalie=manual && !movingR ? left : right;
      if(this.charge) this.charge.power=Math.min(1,this.charge.power+1/46);
      const sprint=on('r2') || active.has('sprint') || defending && on('slow');
      const command={
        ...this.aim(),...left,...this.events,...this.pending,
        action:this.pending?.action??null,power:this.pending?.power??.5,charging:!!this.charge,
        sprint,controlled:on('r1') || on('slow'),strafe:on('l1') && !defending,
        shield:on('l2') && !defending,jockey:defending && (on('l2') || on('slow')),
        jostle:!!defending && on('l2') && !locked && !r,
        contain:defending && on('cross'),press:defending && on('r1') && !locked,
        disguise:on('power') || on('l1') && on('r1'),
        keeperToggle:!!this.events.keeperToggle,
        keeperAuto:locked && on('l1'),keeperMove:!!steer,keeperX:goalie.x,keeperZ:goalie.z,
        keeperRush:!!this.keys.get('triangle')?.rush,
        keeperCover:this.centerUntil>m.time?'center':manual && !steer,
        keeperCatch:!!this.events.keeperCatch || !inHands && on('r1') &&
          (defending || keeping || m.keeper?.mode==='ball'),
        keeperDive:!manual && (keeping || strike) && movingR && !this.movingR
      };
      if(strike) {
        command.z=(dx || -dy)*m.dir(1);
        command.keeperZ=(rx || dx || -dy)*m.dir(1);
      }
      if(steer && !locked){command.x=command.z=0;}
      const player=m.players?.[m.selected];
      const dribbling=player && player.team===0 && player.role!=='GK' && m.ball.owner===player.id &&
        !r && !manual && !m.playerLock && !locked;
      if(!dribbling || this.player!==player) this.gestures.reset();
      this.player=player;
      if(dribbling){
        const move=this.gestures.sample(player,{...right,sprint:sprint || on('knock'),
          controlled:command.controlled,shield:command.shield,strafe:command.strafe});
        if(move && !command.action && !this.charge) Object.assign(command,move);
      } else if(!r && !manual && !locked && !inHands && movingR && !this.movingR && !command.action){
        command.action='switch';
        Object.assign(command,right);
      }
      this.movingR=movingR;
      if(on('power') && on('slow') || on('l1') && on('r1') && on('l2') && on('r2')){
        command.cancel=true;command.action=null;this.cancelKick();
      }
      this.pending=null;
      this.events={};
      this.pulse.clear();
      return command;
    }
  }
  F.Controls=Controls;
})();
