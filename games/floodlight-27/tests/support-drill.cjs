'use strict';
// To compare tactics across checkouts, use the same drill for both runs.
// node games/floodlight-27/tests/support-drill.cjs [path-to-repository]
const path = require('node:path');
const root = path.resolve(process.argv[2] || path.join(__dirname,'../../..'));
for (const file of ['teams','rules','ai','match']) require(path.join(root,'games/floodlight-27/play',file+'.js'));
const {teams,Match,styles} = globalThis.FL;
const fixtures = [['LEM','PAR'],['ARS','INT'],['CAN','FRA'],['ENG','AUS']];
// Starting points and team advance in metres, relative to the attacking direction.
const routes = [
  {id:6,x:-19,z:3,steer:.3,advance:2,sprint:true},
  {id:7,x:-10,z:15,steer:-.55,advance:5,sprint:false},
  {id:8,x:0,z:-27,steer:.15,advance:7,sprint:true},
  {id:10,x:8,z:26,steer:-.15,advance:14,sprint:false}
];
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const speed = p => Math.hypot(p.vx,p.vz);
const within15 = Math.cos(15*Math.PI/180);
const marked = (m,p,radius) => m.players.some(q=>q.team===1 && distance(p,q)<radius);

function start(home,away,buildUp,half,{id,x,z,advance}) {
  const m = new Match({home,away,level:3,styles:{buildUp}});
  m.phase='play';
  m.restart=null;
  m.half=half;
  m.clock=(half-1)*2700;
  m.resetFormation();
  const d=m.dir(0), carrier=m.players[id];
  for (const p of m.players) if (p.role!=='GK') p.x+=d*(advance-(p.team ? 9 : 0));
  Object.assign(carrier,{x:d*x,z:d*z});
  // A real change of possession activates the counter style in both halves.
  m.ball.owner=20;
  m.ai.update();
  m.control(carrier);
  m.carry(carrier);
  return m;
}

// Each trial starts from the same pitch state and leaves the carry untouched.
// Aim and charge a ground pass as a player would. Never force a target ID.
function probe(m,receiver,seed) {
  const [home,away]=m.teams;
  const trial=new Match({home,away,level:m.level,styles:m.styles,seed});
  Object.assign(trial,{phase:'play',restart:null,half:m.half,clock:m.clock,time:m.time,
    players:m.players.map(p=>({...p})),ball:{...m.ball},selected:m.selected});
  // Carry over active runs and the counter timer without copying the entire
  // squad catalogue or pointing the trial's AI back to the original match.
  Object.assign(trial.ai,structuredClone({...m.ai,m:null}),{m:trial});
  const p=trial.players[trial.ball.owner], range=distance(p,receiver);
  const power=Math.min(1,Math.max(.18,(range-5)/14));
  trial.kick(p,{action:'short',x:(receiver.x-p.x)/range,z:(receiver.z-p.z)/range,power});
  const b=trial.ball;
  if (b.target!==receiver.id) return 'other';
  // The normal AI and contact solver decide who gets there first. An
  // interception or a deflection disqualifies the lane, even if recovered.
  for (let tick=0;tick<120;tick++) {
    trial.step();
    if (trial.phase!=='play') return 'other';
    if (trial.players[b.last]?.team===1) return 'blocked';
    if (b.owner===receiver.id) {
      const q=trial.players[b.owner];
      if (marked(trial,q,1.8)) return 'marked';
      return (q.x-m.ball.x)*m.dir(0)>2 ? 'forward' : 'open';
    }
    if (b.last!==p.id || b.owner!==null) return 'other';
  }
  return 'other';
}

function measure(m,seed,stats) {
  const carrier=m.players[m.ball.owner], line=m.rules.line(0), d=m.dir(0);
  const support=m.players.filter(p=>!p.team && p.role!=='GK' && p!==carrier);
  let outlets=0;
  for (const p of support) {
    const range=distance(carrier,p);
    if (range<=22 && speed(p)>2 && speed(carrier)>2) {
      stats.moving++;
      if (p.vx*carrier.vx+p.vz*carrier.vz>=within15*speed(p)*speed(carrier)) stats.aligned++;
    }
    // Count each nearby pair moving in nearly the same direction once.
    for (const q of support) {
      if (q.id>=p.id || distance(p,q)>=4) continue;
      const a=speed(p), b=speed(q);
      if (a>2 && b>2 && p.vx*q.vx+p.vz*q.vz>.8*a*b) stats.parallel++;
    }
    if (d*(p.x-line)>1e-6) { stats.offside++; continue; }
    if (range<3 || range>19) continue;
    const result=probe(m,p,Math.imul(seed+p.id,0x9e3779b1));
    stats.trials++;
    stats[result]++;
    if (result==='forward' || result==='open') outlets++;
  }
  stats.samples++;
  if (!outlets) stats.stranded++;
  if (marked(m,carrier,3)) {
    stats.pressed++;
    if (!outlets) stats.trapped++;
  }
}

function benchmark(buildUp) {
  const s={samples:0,pressed:0,trapped:0,stranded:0,trials:0,blocked:0,marked:0,other:0,
    open:0,forward:0,offside:0,parallel:0,moving:0,aligned:0};
  for (const [i,codes] of fixtures.entries()) for (const half of [1,2]) {
    const [home,away]=codes.map(code=>teams.find(t=>t.code===code));
    for (const route of routes) for (const press of [true,false]) {
      const m=start(home,away,buildUp,half,route), d=m.dir(0);
      const carrier=m.players[m.ball.owner], command={x:d,z:route.steer*d,sprint:route.sprint};
      for (let tick=1;tick<=300;tick++) {
        // Repeat each carry against AI pressure and a stationary defensive
        // block. Withhold tackles until release to keep the samples paired.
        m.time+=1/60;
        m.ai.update(command);
        for (const p of m.players) {
          const input = p===carrier ? command : !press && p.team ? {} : m.ai.input(p);
          m.move(p,input);
        }
        m.separate();
        m.carry(carrier);
        if (tick%60===0) measure(m,i*10000+carrier.id*500+tick,s);
      }
    }
  }
  const mean = n=>Number((n/s.samples).toFixed(2));
  const percent = (n,total)=>total ? Number((100*n/total).toFixed(1)) : null;
  return {buildUp,samples:s.samples,trials:s.trials,outlets:mean(s.forward+s.open),forward:mean(s.forward),
    'none %':percent(s.stranded,s.samples),'pressed %':percent(s.pressed,s.samples),
    'none when pressed %':percent(s.trapped,s.pressed),'blocked %':percent(s.blocked,s.trials),
    'marked %':percent(s.marked,s.trials),offside:mean(s.offside),parallel:mean(s.parallel),
    'aligned %':percent(s.aligned,s.moving)};
}
console.log('Outlets are 3–19 m passes received with 1.8 m of space. Forward gains exceed 2 m.');
console.log('Pressure means a rival within 3 m. Blocked and marked rates use all onside pass trials.');
console.log('Aligned measures runners within 22 m moving within 15° of the carrier. Parallel counts close pairs per snapshot.');
console.table(Object.keys(styles.buildUp).map(benchmark));
