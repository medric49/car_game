// Original articulated figures. Coordinates in the rig are forward, up, right.
(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  const {sin, cos, max, min, sqrt, PI} = Math;
  const TAU = PI * 2;
  const sat = a => min(1, max(0, a));
  const ease = t => { t = sat(t); return t*t*(3-2*t); };
  const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const scale = (v,k) => [v[0]*k, v[1]*k, v[2]*k];
  const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
  const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = a => scale(a, 1 / (sqrt(dot(a,a)) || 1));
  const up = [0,1,0], forward = [1,0,0];
  const palette=new Map();
  function rgb(color) {
    if(typeof color!=='string') return color;
    if(!palette.has(color)) {
      const n=parseInt(color.slice(1),16);
      palette.set(color,[(n>>16)/255,((n>>8)&255)/255,(n&255)/255]);
    }
    return palette.get(color);
  }
  const tint = (color,f) => scale(rgb(color), f);
  const white = '#fbfaf6', dark = '#121726';
  const ink = color => dot(rgb(color),[.25,.65,.1]) < .54 ? white : dark;

  // Contrast against both outfield shirts, including custom team packs.
  const keeperChoices = ['#edfc36','#20efac','#ff6524','#ae63ff','#11c2fd','#fc3d97'];
  function keeperKit(m, team) {
    const shirts = m.kits.map(k => rgb(k.primary));
    const score = color => min(...shirts.map(s => {
      const delta = sub(rgb(color),s);
      return dot(delta,delta);
    }));
    const primary = keeperChoices.slice().sort((a,b)=>score(b)-score(a))[team];
    return {primary, secondary:ink(primary), shorts:primary};
  }

  // Solve a 2-link limb with a pole vector for the direction of the bend.
  function hinge(a, b, pole, length) {
    const v = sub(b,a), axis = unit(v);
    const bend = unit(sub(pole,scale(axis,dot(pole,axis))));
    return add(mix(a,b,.5), scale(bend,sqrt(max(0,length*length - dot(v,v)/4))));
  }

  // Generate each profile as a stack of elliptical rings. A band takes its
  // material from the ring at its start. Reuse shared edge vertices.
  const circles = new Map();
  function circle(n) {
    if (!circles.has(n)) circles.set(n,Array.from({length:n},(_,i)=>{
      const t = (i+.5)*TAU/n;
      return [cos(t),sin(t)];
    }));
    return circles.get(n);
  }

  // A shared normal around each ring keeps skin and fabric rounded in the
  // floodlights, even on the six-sided meshes used in the broadcast view.
  // The longitudinal tangent spans adjacent rings, so an elbow or calf can
  // change diameter without acquiring a hard edge. Caps stay flat.
  function normals(points,lower,upper) {
    const n=points.length, out=new Array(n);
    for(let i=0;i<n;i++){
      const a=lower[i], b=upper[i], l=points[(i+n-1)%n], r=points[(i+1)%n];
      const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
      const u=r[0]-l[0], v=r[1]-l[1], w=r[2]-l[2];
      const nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u;
      const inv=1/(sqrt(nx*nx+ny*ny+nz*nz)||1);
      out[i]=[nx*inv,ny*inv,nz*inv];
    }
    return out;
  }
  function profile(mesh, frame, n, rings, caps=true) {
    const shape = circle(n);
    const ring = r => shape.map(([x,z])=>frame((r[5]||0)+x*r[1],r[0],z*r[2]));
    let a=ring(rings[0]), b=ring(rings[1]);
    const smooth=mesh.vertex && n>=6;
    let na=smooth && normals(a,a,b);
    function cap(points, [,,,color,mat]) {
      for(let j=2;j<n;j++) mesh.tri(points[0],points[j-1],points[j],color,mat);
    }
    if(caps) cap(a,rings[0]);
    for(let j=1;j<rings.length;j++){
      const next=j+1<rings.length ? ring(rings[j+1]) : b;
      const [,,,color,mat]=rings[j-1];
      const nb=smooth && normals(b,a,next), col=smooth && rgb(color);
      for(let i=0;i<n;i++){
        const k = (i+1)%n;
        if(smooth) {
          mesh.vertex(a[i],na[i],col,mat);
          mesh.vertex(b[i],nb[i],col,mat);
          mesh.vertex(b[k],nb[k],col,mat);
          mesh.vertex(a[i],na[i],col,mat);
          mesh.vertex(b[k],nb[k],col,mat);
          mesh.vertex(a[k],na[k],col,mat);
        } else mesh.quad(a[i],b[i],b[k],a[k],color,mat);
      }
      a=b; b=next; na=nb;
    }
    if(caps) cap(a,rings[rings.length-2]);
  }

  function limb(mesh, world, a,b,n,rings) {
    const axis = sub(b,a), dir = unit(axis);
    const z = unit(cross(Math.abs(dir[0])>.91 ? up : forward,dir));
    const x = cross(dir,z);
    profile(mesh, (u,v,w)=>world(
      a[0]+u*x[0]+v*axis[0]+w*z[0],
      a[1]+u*x[1]+v*axis[1]+w*z[1],
      a[2]+u*x[2]+v*axis[2]+w*z[2]
    ),n,rings);
  }

  // Geometric shirt digits follow the back of the fabric on the rotating trunk.
  const digits = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
  const bars = {
    a:[0,0,4,1],b:[3,0,4,4],c:[3,3,4,7],d:[0,6,4,7],
    e:[0,3,1,7],f:[0,0,1,4],g:[0,3,4,4]
  };
  function number(mesh, chest, value, color) {
    const str = String(value);
    const pixel = .024;
    const point = (u,v) => chest(-.143 + v*.0018+.095*Math.abs(u),.438-v*pixel,u);
    for(let i=0;i<str.length;i++){
      const start = (5*i-(str.length*5-1)*.5)*pixel;
      for(const key of digits[str[i]] || ''){
        const [x,y,w,h] = bars[key], l=start+x*pixel,r=start+w*pixel;
        mesh.quad(point(l,y),point(r,y),point(r,h),point(l,h),color,0);
      }
    }
  }

  function head(mesh, world, origin, turn, nod, skin, hair, style, detail) {
    const c=cos(turn),s=sin(turn),a=cos(nod),b=sin(nod);
    const face=(x,y,z)=>world(origin[0]+(x*a+y*b)*c-z*s,
      origin[1]+y*a-x*b,origin[2]+z*c+(x*a+y*b)*s);
    const n=[6,8,12][detail];
    const jaw=detail && style%4===0 ? mix(rgb(skin),rgb(hair),.52) : tint(skin,.95);
    profile(mesh,face,n,[
      [-.113,.056,.05,jaw,1,.034],[-.065,.09,.077,skin,1,.014],
      [-.01,.11,.09,skin,1],[.075,.098,.085,skin,1,-.006],[.119,.05,.046]
    ]);
    const top=[.126,.146,.136,.144,.159,.122][style];
    const volume=[1,1.12,1,1.06,1.2,1][style];
    const fringe=style===3 ? .031 : -.012;
    const fade=style===1 || style===5;
    // Forehead stays open, with a lower edge at the nape of the neck.
    profile(mesh,(x,y,z)=>face(x,y+min(0,y-.092)*(-x*6.2),z),n,[
      [fade ? .036 : .018,.111,.094,fade?mix(rgb(hair),rgb(skin),.28):hair,1,-.006],
      [.079,.105*volume,.086*volume,hair,1,-.005],
      [top-.016,.072*volume,.065*volume,hair,1,fringe*.75],
      [top,.036,.031,hair,1,fringe]
    ]);
    if(detail && style===2){
      profile(mesh,(x,y,z)=>face(x-.111,y,z),6,[
        [.035,.026,.026,hair,1],[.081,.048,.046,hair,1],[.12,.031,.028]
      ]);
    }
    if(detail<2) return;
    const lip=tint(skin,.61),brow=tint(hair,.78);
    const patch=(x,y,z,w,h,color)=>mesh.quad(
      face(x,y,z-w),face(x,y,z+w),face(x,y-h,z+w),face(x,y-h,z-w),color,1);
    for(const i of [-1,1]){
      profile(mesh,(x,y,z)=>face(x-.012,y,z+i*.089),5,[
        [-.048,.009,.006,skin,1],[-.018,.02,.016,skin,1],[.006,.012,.009]
      ]);
      // Taper the brow at the temple and set the iris within the eyelids.
      mesh.quad(face(.107,.015,.014*i),face(.094,.019,.051*i),
        face(.094,.014,.054*i),face(.107,.006,.014*i),brow,1);
      patch(.104,-.001,.036*i,.012,.006,'#dfd4c2');
      patch(.105,.001,.036*i,.005,.009,dark);
      if(style%4===0) mesh.quad(face(.014,.023,.092*i),face(.036,-.028,.089*i),
        face(.071,-.076,.064*i),face(.003,-.068,.084*i),jaw,1);
      if(style===1||style===4){
        profile(mesh,(x,y,z)=>face(x-.017,y,z+i*.039),6,[
          [.105,.082,.048,hair,1],[top-.003,.06,.04,hair,1],[top+.012,.041,.02]
        ]);
      }
    }
    patch(.104,-.065,0,.019,.005,lip);
    patch(.103,-.07,0,.014,.004,tint(skin,.86));
    const tip=face(.126,-.037,0);
    mesh.tri(face(.101,.01,0),tip,face(.103,-.042,.016),skin,1);
    mesh.tri(face(.101,.01,0),tip,face(.103,-.042,-.016),skin,1);
    mesh.tri(face(.103,-.042,-.016),tip,face(.103,-.042,.016),lip,1);
  }

  function boot(mesh, world, ankle, angle, yaw, color, detail) {
    const c=cos(angle),s=sin(angle), a=cos(yaw),b=sin(yaw);
    const sole=(x,y,z)=>world(ankle[0]+(x*c-y*s)*a-z*b,
      ankle[1]+y*c+x*s,ankle[2]+(x*c-y*s)*b+z*a);
    const rings=[
      [-.094,.146,.055,dark,2,.064],[-.075,.153,.061,color,2,.064],
      [-.026,.148,.058,color,2,.065],[.024,.076,.051,color,2,.006]
    ];
    if(!detail) rings.splice(1,1);
    profile(mesh,sole,[4,6,10][detail],rings);
    if(detail===2){
      for(const i of [-1,1]){
        mesh.quad(sole(.01,-.043,.059*i),sole(.122,-.052,.059*i),
          sole(.086,-.036,.059*i),sole(.049,-.027,.06*i),white,2);
        for(const x of [-.034,.117,.156]){
          profile(mesh,(u,v,w)=>sole(x+u,v,w+i*.028),4,[
            [-.106,.008,.008,dark,2],[-.09,.013,.013]
          ]);
        }
      }
      for(let k=0;k<3;k++){
        const x=.062+k*.016,y=.019-.36*x;
        mesh.quad(sole(x,y,-.021),sole(x,y,.021),sole(x+.006,y-.002,.021),sole(x+.006,y-.002,-.021),dark,2);
      }
    }
  }

  // Ankle targets in the rotating player's frame. Each key is [phase,
  // forward, height above grass, lateral, toe pitch, yaw]. Mirror across
  // the sagittal plane for left-footed moves. Timing follows Match.carry.
  const moves = {
    skill: {dip:.10, lean:.09, twist:-.38, bank:.24, feet:[
      [.12,.21,.17,-.08,.11,-.12], [.4,.36,.36,.03,-.15,.25],
      [.62,.25,.17,.32,.08,.45], [.83,.32,.13,.17,.05,-.16]
    ]},
    roll: {dip:.075, lean:.08, twist:.26, bank:-.15, feet:[
      [.16,.25,.32,-.18,-.015,-.41], [.45,.24,.32,.02,-.03,-.3],
      [.72,.23,.32,.29,-.04,-.14], [.88,.18,.17,.35,.04,.06]
    ]},
    feint: {dip:.08, lean:.16, twist:.45, bank:-.32, feet:[
      [.16,-.06,.15,.13,0,.04], [.36,-.22,.31,.18,-.46,.22],
      [.54,.12,.19,.24,.16,.21], [.77,.29,.12,.31,.02,.22]
    ]},
    roulette: {dip:.12, lean:.12, twist:-.55, bank:.23, feet:[
      [.12,.28,.32,0,-.04,-.37], [.37,.09,.32,.12,0,.08],
      [.58,-.14,.17,.22,.09,.45], [.79,.06,.13,.27,.04,.23]
    ], support:[
      [.26,-.21,.12,-.14,.04,-.2], [.49,.14,.22,-.18,-.11,.4],
      [.69,.24,.33,-.02,-.03,.31], [.86,.27,.13,-.12,0,.12]
    ]},
    rainbow: {dip:.09, lean:.34, twist:.29, bank:-.14, feet:[
      [.10,.12,.28,.05,-.12,-.13], [.28,-.25,.18,.16,-.38,.05],
      [.47,-.53,.56,.075,-1.06,-.05], [.76,-.28,.51,.14,-.65,.21]
    ], support:[
      [.11,-.13,.13,-.11,0,.15], [.28,-.27,.14,-.08,-.07,-.05],
      [.53,.17,.14,-.21,.06,.04], [.81,.23,.13,-.15,.01,.06]
    ]},
    heel: {dip:.08, lean:-.08, twist:.37, bank:.19, feet:[
      [.13,.25,.32,.02,-.06,-.16], [.26,.27,.15,.05,.06,.12],
      [.58,.33,.24,.21,.05,.31], [.8,.24,.12,.18,0,.16]
    ], support:[
      [.14,-.23,.13,-.13,0,.28], [.34,-.12,.13,-.06,.07,.31],
      [.56,.18,.19,.04,-.13,.19], [.79,.23,.12,-.11,.06,.12]
    ]},
    elastico: {dip:.12, lean:.13, twist:-.44, bank:.38, feet:[
      [.11,.23,.13,-.04,.05,.09], [.35,.25,.16,.24,.17,.04],
      [.46,.3,.16,.33,.11,-.35], [.63,.25,.14,-.14,.17,-.42],
      [.79,.13,.12,-.04,.08,-.26]
    ]},
    knock: {dip:.085, lean:.18, twist:-.32, bank:.09, feet:[
      [0,.30,.12,.10,.03,.06], [.31,.46,.24,.15,-.08,.21],
      [.7,.10,.16,.19,-.1,.26]
    ]},
    fake: {dip:.09, lean:-.09, twist:-.6, bank:.18, feet:[
      [.17,-.31,.42,.17,-.76,.06], [.41,.02,.21,.23,-.19,-.06],
      [.57,.33,.18,.18,.18,-.29], [.79,.21,.12,.28,.02,.32]
    ]},
    disguise: {dip:.11, lean:.08, twist:-.56, bank:-.32, feet:[
      [.09,.19,.12,-.05,.04,.06], [.4,.09,.15,.31,.11,.62],
      [.61,.04,.12,.35,0,.72], [.81,.24,.21,.2,-.11,.22]
    ]},
    flick: {dip:.105, lean:-.21, twist:.21, bank:-.09, feet:[
      [.12,.12,.11,.04,.03,-.08], [.22,.19,.12,.055,.16,-.13],
      [.54,.47,.46,.11,.66,.09], [.79,.23,.19,.19,.21,.07]
    ]}
  };
  function sampleFoot(keys, phase) {
    let k=0;
    while(k<keys.length && keys[k][0]<phase) k++;
    if(!k || k===keys.length) return keys[k ? k-1 : 0];
    const a=keys[k-1], b=keys[k], t=ease((phase-a[0])/(b[0]-a[0]));
    return a.map((v,j)=>v+(b[j]-v)*t);
  }

  // The collision ball is authoritative. Keep the rotating boot outside
  // it using a heel-to-toe capsule, then solve the knee to the new ankle.
  function avoidBall(ankle,pitch,yaw,ball,size) {
    const axis=[cos(pitch)*cos(yaw),sin(pitch),cos(pitch)*sin(yaw)];
    const delta=sub(ankle,ball);
    delta[1]-=.045;
    const along=max(-.02,min(.16,-dot(delta,axis)));
    const separation=add(delta,scale(axis,along));
    const distance=sqrt(dot(separation,separation));
    const gap=.11/size+.053-distance;
    if(gap>0 && distance>.0001) {
      for(let j=0;j<3;j++) ankle[j]+=separation[j]*gap/distance;
    }
  }

  function drawPlayer(mesh,p,kit,m,detail=1){
    if(p.red) return;
    const keeper=p.role==='GK';
    if(keeper) kit=keeperKit(m,p.team);
    const {primary:shirt,secondary:trim,shorts}=kit;
    const {skin='#a06745',hair='#281c18'}=p;
    const t=m.time || 0;
    const identity=(p.name?.charCodeAt(0)||0)*11+p.id*13+(p.number||0)*7;
    const size=(keeper?1.015:.972)+(identity%9)*.008;
    const n=[4,6,9][detail],close=detail===2;
    const phase=p.anim>0 ? sat(1-p.anim/(p.duration||.5)) : 1;
    const wave=sin(PI*phase);
    const pose=(action,strength=wave)=>p.action===action && p.anim>0 ? strength : 0;
    // A kick starts at ball contact and finishes with a high follow-through.
    const punt=p.action==='punt', striking=punt || p.action==='kick';
    const restart=m.phase==='restart' && m.restart;
    const waiting=restart?.kind==='throw' && restart.taker===p.id;
    const gripping=waiting && p.windup>0;
    // A set piece plants the support foot and loads the other leg. Its
    // forward swing ends on exactly the first frame of a normal kick.
    const windup=waiting ? 0 : sat(p.windup??0);
    const swingThrough=windup*sat(p.swing??0), backswing=windup-swingThrough;
    const contact=striking ? max(0,1-phase*3.4)**2 : swingThrough;
    const kick=striking ? sin(PI*phase**.55) : 0;
    // The boot goes in early, the weight follows, then the trailing leg
    // catches up. A short hold at full extension separates a tackle from a kick.
    const poke=pose('tackle',ease(phase/.25)*ease((1-phase)/.52));
    const finesse=p.kickStyle==='finesse' ? kick : p.kickStyle==='precision' ? .65*kick : 0;
    const power=p.kickStyle==='power' ? kick : 0;
    const drive=p.kickStyle==='driven' ? kick : 0;
    const scoop=p.kickStyle==='chip' ? kick : p.kickStyle==='high' ? .63*kick : 0;
    const clearance=p.kickStyle==='clear' ? kick : 0;
    const flair=p.kickStyle==='flair' ? kick : 0;
    const move=p.anim>0 && moves[p.action];
    const active=move ? (p.action==='knock'?1:ease(phase/.14))*ease((1-phase)/.21) : 0;
    const pivotTurn=move ? active*sin(TAU*phase) : 0;
    const live=m.phase==='play';
    const shield=Number(live && !!p.shield)*(1-active), jockey=Number(live && !!p.jockey);
    const strafe=Number(live && !!p.strafe);
    const slide=pose('slide',sat(wave*1.65)), fall=pose('fall',sat(wave*1.3));
    const save=pose('dive',sat(wave*1.2));
    const punch=p.punch ? save : 0;
    const plunge=p.side===0 ? save-punch : 0;
    const dive=save-punch-plunge;
    const high=save ? sat(((p.diveHeight??1.1)-.16)/2.3) : 0;
    const smother=pose('smother',ease(2*(1-phase)));
    const bowl=pose('bowl',ease(1-phase)), hurl=pose('hurl',ease(1-phase));
    const jump=pose('head');
    // Absorb takeoff and landing at the knees. A headed block stays in
    // the same jump even if the ball has already deflected away.
    const block=p.action==='head' && p.anim>0 && p.wallAt!=null &&
      Math.abs(t-p.wallAt-(p.duration-p.anim))<.24;
    const offset=(live || m.phase==='goal') && p.wallAt!=null && (!p.anim || block) && !p.duelTime ? t-p.wallAt : 1;
    const wall=restart?.wall?.includes(p.id) ? 1 : ease((.39-offset)/.15);
    const hop=max(0,.27-4.905*offset*offset);
    const bend=.08*max(0,1-((Math.abs(offset)-.305)/.07)**2);
    const throwing=waiting?1:pose('throw',1-phase);
    const caught=keeper && p.held;
    const reaction=type=>p.reaction===type ? ease(p.reactionWeight) : 0;
    const cheer=m.scene ? reaction('cheer') : Number(m.phase==='goal' && p.team===m.scoringTeam);
    const scorer=cheer && m.phase==='goal' && p.id===m.scorer;
    const appeal=reaction('appeal'), disbelief=reaction('disbelief'), recoil=reaction('recoil');
    const dejected=reaction('dejected'), rest=reaction('rest');
    const sign=p.side===-1?-1:1;
    // Contact direction is independent of the dominant foot. For a stumble
    // it points away from the impact, for a challenge it faces the opponent.
    const side=p.duelSide===-1 ? -1 : 1;
    const duelling=live && !keeper && p.duelTime>0;
    const request=m.scene ? max(reaction('signal'),p.callForPass||0) :
      m.caller===p.id || m.runner===p.id ? 1 : sat(p.callForPass??0);
    const calling=live && !keeper && !duelling && !shield && !jockey &&
      !(p.anim>0 && p.action) && m.ball?.owner!==p.id ? request : 0;
    const impact=duelling ? sat(1-p.duelTime/(F.Duels?.poseDuration??.45)) : 0;
    const load=duelling ? ease(impact/.24)*ease((1-impact)/.65)*
      (1-max(fall,slide,active,poke,kick,contact,jump)) : 0;
    const jostle=p.duelPose==='jostle' ? load : 0;
    const brace=p.duelPose==='brace' ? load : 0;
    const stumble=p.duelPose==='stumble' ? load : 0;
    const struggle=jostle+brace+stumble;
    const speed=Math.hypot(p.vx,p.vz);
    const moving=sat(speed/1.9)*(1-slide)*(1-fall)*(1-save)*(1-throwing)*(1-smother)*
      (1-ease((.30-Math.abs(offset))/.07))*
      (1-.92*max(windup,contact,kick,active,poke,bowl,hurl));
    const running=sat((speed-1.8)/6)*moving;
    const exertion=live && !keeper ? 1-max(active,poke,kick,contact,slide,fall,save,jump,struggle) : 0;
    // The final sprint strides taper with the simulation's coasting speed.
    // Resting posture eases upright again as the reserve recharges.
    const coast=p.sprintFade??0;
    const reserve=p.sprintEnergy??(p.exhausted ? 0 : 1);
    const fatigue=exertion*max(.47*ease(1-(p.stamina??1)/.38),
      ease(1-reserve/.32)*(p.exhausted ? 1-.65*coast : .35));
    const sprint=(p.sprinting ? 1 : coast)*running*exertion*(1-fatigue);
    const recovering=max(fatigue,rest)*(1-moving)*(1-shield)*(1-jockey);
    const unstable=exertion*ease(1-(p.balance??1)/.72);
    const cycle=TAU*((p.travel||0)/4.1+t*.53)+p.id*2.4;
    const breath=sin(t*3.4+p.id*1.7);
    const sway=moving*sin(cycle)*(1-.78*struggle);
    const bounce=-moving*cos(cycle*2)*(.014+.025*running+.012*sprint)*(1-.45*fatigue);
    const crouch=keeper&&!caught&&!cheer&&m.phase!=='goal' ? .102*(1-max(hurl,bowl,contact)) :
      max(.097*jockey,.089*shield,.05*strafe,live && p.controlled ? .035 : 0)*(1-.73*struggle);
    const ground=.918-crouch+bounce-.056*running-(move ? move.dip*active : 0)-bend
      -.112*contact-.075*backswing-.173*bowl-.135*poke-.075*jostle-.082*brace
      -.137*stumble-.045*fatigue-.07*recovering-.034*unstable;
    const tilt=-1.47*fall-1.025*smother-(1.53-.67*high)*plunge;
    const bank=sign*((1.56-.69*high)*dive+.24*punch);
    const turn=(p.wallFacing??p.angle)-p.angle;
    const facing=wall ? p.angle+wall*Math.atan2(sin(turn),cos(turn)) : p.angle;
    const c=cos(facing),s=sin(facing);
    // While facing the ball, keep shuffling and back-pedalling feet aligned
    // with actual ground travel rather than the direction of the chest.
    const shuffle=speed>.01 && (keeper || jockey || strafe || shield);
    const along=shuffle ? (p.vx*c+p.vz*s)/speed : 1;
    const across=shuffle ? (p.vz*c-p.vx*s)/speed : 0;
    const cb=cos(bank),sb=sin(bank),ct=cos(tilt),st=sin(tilt);
    // As the player leaves their feet, rotate the planted foot about the
    // turf instead of blending the height linearly through the grass.
    const hipY=(ground+breath*.004)*cb*ct+(block ? 0 : .36*jump)+hop+(scorer ? cheer*.09*max(0,breath) : 0)
      -slide*(ground-.185)-.184*st*(1-smother)+.12*sin(4.55*fall)
      +.245*Math.abs(sb)+(.107+high*.745)*(dive+plunge)*wave+.18*high*plunge*wave
      +punch*(high*1.1-.46)*wave;
    function world(x,y,z){
      const dx=x*ct-y*st, v=x*st+y*ct, dz=v*sb+z*cb;
      return [p.x+size*(dx*c-dz*s),size*(hipY+v*cb-z*sb),p.z+size*(dx*s+dz*c)];
    }

    // Torso banks into turns. Shoulders rotate against the advancing hip.
    const idle=(1-moving)*(1-throwing)*(1-save)*(1-fall)*(1-slide)*(1-active);
    const lean=.055+.25*running*along+crouch*1.8*(1-save)-.86*slide-.21*kick
      +.15*jump+.49*bowl-.1*hurl+.22*drive-.13*scoop+.36*flair+(move ? move.lean*active : 0)
      +.107*sprint+.12*fatigue+recovering*(.43+.055*breath)+.085*unstable
      +.18*poke+.1*jostle-.1*brace+.45*stumble+.15*dejected+.12*recoil+.1*backswing;
    const twist=.22*sway-.43*kick-.39*finesse-.26*power+.06*idle*sin(identity)
      +sign*(.56*shield*(1-struggle)+(move ? move.twist*pivotTurn : 0))-.35*hurl+.98*flair
      +.087*sprint*sway+.49*poke+side*(-.26*jostle-.56*brace+.52*stumble)+.44*backswing;
    const leanSide=.035*sway+.14*kick+.16*running*across+.032*idle*breath
      +sign*(.13*shield*(1-struggle)+(move ? move.bank*pivotTurn : 0))-.23*poke
      +side*(.38*jostle+.32*brace+.42*stumble+.09*unstable)-.16*backswing;
    const tx=cos(lean),ty=sin(lean),rx=cos(twist),rz=sin(twist);
    const rollCos=cos(leanSide),rollSin=sin(leanSide);
    const build=.94+(identity%7)*.02;
    function spine(x,y,z){
      const h=x*rx-z*rz, lateral=x*rz+z*rx, height=y*tx-h*ty;
      return [h*tx+y*ty,height*rollCos-lateral*rollSin,height*rollSin+lateral*rollCos];
    }
    const chest=(x,y,z)=>world(...spine(x,y,z*build));
    const body=[
      [-.085,.123,.176,shorts,0],
      [.025,.124,.18,tint(shirt,.8),0],
      [.056,.127,.182,shirt,0],
      [.127,.113,.159,shirt,0],
      [.267,.127,.189,shirt,0],
      [.427,.143,.211,shirt,0],
      [.518,.115,.217,shirt,0],
      [.562,.094,.109,trim,0],
      [.581,.076,.088]
    ];
    if(!detail){body.splice(2,3);body[1][3]=shirt;body.pop();}
    profile(mesh,chest,[6,8,12][detail],body);
    if(detail) number(mesh,chest,p.number,ink(shirt));
    // The contrasting shoulder tapes and shaded side panels help the eye
    // track torso rotation even when the camera is too far to see a face.
    const panelColor=mix(tint(shirt,.72),rgb(trim),.18);
    for(const i of [-1,1]){
      mesh.quad(chest(-.066,.554,.146*i),chest(.066,.554,.146*i),
        chest(.064,.529,.206*i),chest(-.064,.529,.206*i),trim);
      if(!detail) continue;
      const edge=(x,y,z)=>chest(x,y,i*z*(close ? .97 : .93));
      mesh.quad(edge(-.027,.056,.183),edge(.025,.056,.183),
        edge(.016,.127,.161),edge(-.043,.127,.161),panelColor);
      mesh.quad(edge(-.043,.127,.161),edge(.016,.127,.161),
        edge(.015,.39,.213),edge(-.049,.39,.213),panelColor);
      if(close) mesh.quad(edge(-.043,.127,.162),edge(-.035,.127,.162),
        edge(-.041,.39,.214),edge(-.049,.39,.214),trim);
    }
    if(close){
      const badge=(y,z)=>chest(.143+.089*(y-.427)-.39*(Math.abs(z)-.046),y,z);
      mesh.quad(badge(.441,-.072),badge(.441,-.126),badge(.402,-.126),badge(.402,-.072),trim);
      mesh.tri(badge(.402,-.072),badge(.402,-.126),badge(.383,-.099),trim);
      mesh.tri(badge(.424,.072),badge(.435,.117),badge(.4,.117),trim);
      mesh.tri(chest(.102,.563,-.052),chest(.102,.563,.052),chest(.125,.506,0),trim);
    }
    const neck=spine(.034,.663,0);
    limb(mesh,world,spine(.001,.535,0),neck,n,[[0,.067,.073,skin,1],[1,.059,.066]]);
    const pivot=spine(.042,.738,0);
    pivot[0]+=.051*jump-.091*plunge;
    pivot[1]-=.035*fatigue+.014*recovering*(1+breath);
    // Tuck the head away from the point of contact rather than leading with it.
    pivot[2]-=side*(.117*jostle+.096*brace);
    const look=m.ball?Math.atan2(m.ball.z-p.z,m.ball.x-p.x)-facing:0;
    const nod=.28*fatigue+.27*stumble+.19*jostle+.14*shield+.096*sprint-.28*jump
      +.44*dejected+.21*disbelief+.18*recoil-.15*cheer+.4*hop;
    head(mesh,world,pivot,.4*sin(look)+twist*.45,nod,skin,hair,identity%6,detail);

    const shoeColor=['#ff733d',dark,'#eff5ef','#b6f34a','#15c7fc','#f8e555'][identity%6];
    const carrying=m.ball?.owner===p.id && !caught && !move && !striking;
    let localBall;
    if((carrying || move && (m.ball?.owner===p.id || m.ball?.target===p.id)) && m.ball.y<.5) {
      const dx=m.ball.x-p.x, dz=m.ball.z-p.z;
      localBall=[(dx*c+dz*s)/size,m.ball.y/size-hipY,(dz*c-dx*s)/size];
    }
    const floor=.106-ground-breath*.004;
    for(const i of [-1,1]){
      const swing=i*sway, lift=max(0,i*cos(cycle)+.48*running)*moving/(1+.48*running);
      const hip=[swing*.043+i*.063*contact,0,i*.094];
      const kickFoot=i===1;
      const reachKick=.685*kick+.465*contact*(1-kick)+.088*power+.055*finesse-.16*scoop;
      const extent=kickFoot ? reachKick+.58*poke : -.13*kick-.18*poke;
      const groundLift=(.155+.31*running+.068*sprint)*lift**1.48*(1-.48*fatigue);
      const stride=swing*(.25+.14*running+.058*sprint)*(1-.24*fatigue);
      const stance=.155+crouch-.065*moving+.082*Math.abs(across)+.046*unstable;
      let ankle=[.04+i*.05+stride*along+extent-.092*lift-.23*bowl*i,
        floor+groundLift+(kickFoot ? .47*kick+.057*poke+.17*power-.19*drive+.18*clearance : 0),
        i*stance+stride*across*.56-(kickFoot ? .23*finesse+.24*flair : 0)];
      let pitch=-(.79+.21*sprint-.26*fatigue)*lift+.89*slide-1.25*fall+1.025*smother;
      let yaw=i*(.035+.2*jockey+.15*shield)-.31*swing*across;
      if(kickFoot){
        yaw+=.72*finesse+.18*power-.64*flair+.36*poke;
        pitch+=.19*kick+.43*scoop+.09*clearance+.21*poke;
        if(backswing){
          ankle[0]-=.74*backswing;
          ankle[1]+=.45*backswing*backswing;
          pitch-=1.18*backswing;
        }
        if(!punt) ankle[2]-=.035*contact;
        if(punt) ankle=mix(ankle,[.39+.32*kick,(.6+.24*kick)/size-ground,.07],max(contact,kick));
      }
      if(carrying && localBall && swing>0){
        // Meet the trailing hemisphere with the leading boot on every
        // stride. Faster sprints let the ball run beyond the toe.
        const toe=min(.49,max(.06,localBall[0]-.285));
        const lateral=min(.22,max(-.22,localBall[2]));
        const touch=swing**4;
        ankle=mix(ankle,[toe,floor+.023,lateral+.048*i],touch);
        pitch+=(.11-pitch)*touch;
      }
      if(move){
        const keys=i===sign ? move.feet : move.support;
        if(keys) {
          const [,x,y,z,angle,turn]=sampleFoot(keys,phase);
          ankle=mix(ankle,[x/size,y/size-ground,z*sign/size],active);
          pitch+=(angle-pitch)*active;
          yaw+=(sign*turn-yaw)*active;
        } else {
          // Keep the off foot planted outside the path of the ball.
          ankle=mix(ankle,[-.12,floor,i*.235],active);
        }
      }
      if(struggle){
        const near=i===side;
        if(jostle) ankle=mix(ankle,near ? [.27,floor,.18*i] : [-.32,floor,.26*i],jostle);
        if(brace) ankle=mix(ankle,near ? [-.21,floor,.22*i] : [.28,floor,.3*i],brace);
        if(stumble) {
          // A late recovery step follows the tipping torso.
          const step=ease((impact-.12)/.55);
          const reach=near ? [-.14+.54*step,floor+.19*sin(PI*step),(.19+.22*step)*i] :
            [.09-.27*step,floor,.16*i];
          ankle=mix(ankle,reach,stumble);
        }
        pitch*=1-struggle;
        yaw+=i*.22*struggle;
      }
      if(localBall) avoidBall(ankle,pitch,yaw,localBall,size);
      const toeDown=.106*cos(pitch)+(pitch<0 ? -.21 : .08)*sin(pitch);
      ankle[1]=max(floor+max(0,toeDown-.106),ankle[1]);
      if(slide) ankle=mix(ankle,kickFoot?[.838,-.052,.085]:[.36,-.05,-.31],slide);
      if(fall) ankle=mix(ankle,[-.118,-.842,.194*i],fall);
      if(dive) ankle=mix(ankle,[-.145,-.771,.124*i],dive);
      if(plunge) ankle=mix(ankle,[-.135,-.781,.166*i],plunge);
      if(punch) ankle=mix(ankle,[-.08,.106-ground+max(0,.46-1.1*high),.142*i],punch);
      if(smother) ankle=mix(ankle,[-.043,-.745,.21*i],smother);
      const ray=sub(ankle,hip);
      const reach=sqrt(dot(ray,ray));
      if(reach>.865) for(let j=0;j<3;j++) ankle[j]=hip[j]+ray[j]*.865/reach;
      const knee=hinge(hip,ankle,[1,0,i*(.074+.24*jockey+.13*shield)+yaw*.52],.436);
      limb(mesh,world,hip,knee,n,[
        [-.09,.103,.102,shorts,0],[.55,.108,.094,trim,0],[.608,.107,.09,skin,1],
        [.62,.085,.077,skin,1],[1.1,.065,.06]
      ]);
      const calf=[
        [-.065,.064,.058,skin,1],[.14,.064,.054,shirt,0],
        [.21,.068,.058,trim,0],[.264,.069,.059,shirt,0],
        [.43,.068,.057,shirt,0],[.83,.044,.04,shirt,0],[1.05,.043,.04]
      ];
      if(!detail) calf.splice(2,3);
      limb(mesh,world,knee,ankle,n,calf);
      boot(mesh,world,ankle,pitch,yaw,shoeColor,detail);

      // Swing arms opposite the legs, with a bent elbow and relaxed wrist.
      const shoulder=spine(0,.474,i*.208*build);
      const spread=.062+.14*kick+.135*crouch*8+.09*slide+.136*active+.042*power;
      const upper=-.173-(.74+.24*sprint-.24*fatigue)*swing+.245*kick*i+.095*idle*i*sin(identity+breath)
        -.39*sign*i*pivotTurn+.29*jockey;
      const lower=upper+.36+.94*running+.21*moving+.21*sprint-.44*fatigue*moving;
      const elbow=add(shoulder,[.297*sin(upper),-.297*cos(upper),i*spread]);
      const wrist=add(elbow,[.249*sin(lower),-.249*cos(lower),i*(crouch-.018)]);
      let end=wrist;
      if(recovering) end=mix(end,[.23,-.144,.158*i],recovering);
      if(backswing) end=mix(end,add(shoulder,i===1 ? [-.32,-.21,.38] : [.35,.01,-.45]),backswing);
      if(calling && i===(identity%2 ? -1 : 1)){
        // Sweep the wrist outside the shoulder on the way up and down. Keep
        // the hand clear of the head and let the opposite arm pump normally.
        const raised=add(shoulder,[-.25,.49,i*(.2+.035*sin(t*8+identity))]);
        end=mix(end,raised,calling);
        end[2]+=i*.23*sin(PI*calling);
      }
      if(shield) end=mix(end,add(shoulder,i===-sign?[-.29,-.09,.45*i]:[.26,-.215,.22*i]),shield);
      if(poke) end=mix(end,add(shoulder,i===1 ? [-.31,-.17,.34] : [.16,-.08,-.49]),poke);
      if(struggle) {
        const near=i===side;
        // Fold the inside arm to lead with the shoulder. The carrier braces
        // backwards, then reaches wide to regain balance after a heavy hit.
        const reach=jostle ? (near ? [.26,-.26,-.1*i] : [-.32,-.16,.34*i]) :
          brace ? (near ? [-.3,-.16,.145*i] : [.27,-.09,.38*i]) :
          (near ? [.34,.016,.39*i] : [-.18,.29,.41*i]);
        end=mix(end,add(shoulder,reach),struggle);
      }
      if(caught){
        // Undo the keeper's forward rotation so the gloves stay on the
        // ball as the keeper gets back up from a low smother.
        const reach=smother ? sat(2*(1-phase)) : 0;
        const x=(.29+.45*reach)/size, y=(1.23-.83*reach)/size-hipY;
        end=[x*ct+y*st,y*ct-x*st,i*.158];
      }
      if(bowl) end=mix(end,i===1 ? [.4+.31*wave,.49/size-ground+.47*wave,.1] :
        [-.03,.38,-.58],bowl);
      if(hurl) end=mix(end,i===1 ? [.36+.31*wave,1.69/size-ground-.44*wave,.073] :
        [-.06,.27,-.62],hurl);
      if(throwing) end=mix(wrist,[.33*(1-throwing),1.96/size-hipY,i*.104],throwing);
      if(gripping){
        // Grip opposite sides of the moving ball throughout the overhead arc.
        const dx=m.ball.x-p.x, dz=m.ball.z-p.z;
        end=[(dx*c+dz*s)/size-.04,m.ball.y/size-hipY-.05,(dz*c-dx*s)/size+i*.146];
      }
      if(cheer){
        const raised=add(shoulder,[.11,(scorer ? .455 : .125)+.068*breath,i*(scorer ? .325 : .534)]);
        end=mix(end,raised,cheer);
        end[2]+=i*.18*sin(PI*cheer);
      }
      if(appeal) end=mix(end,add(shoulder,[.34,.01+.065*breath,i*.44]),appeal);
      if(recoil) end=mix(end,add(shoulder,[.22,-.19,-i*.12]),recoil);
      if(wall) end=mix(end,i===1 && identity%2===0 ? [.226,.448,-.057] : [.172,.014,i*.045],wall);
      if(disbelief){
        end=mix(end,add(pivot,[.005,.08,i*.156]),disbelief);
        end[2]+=i*.31*sin(PI*disbelief);
      }
      if(dive) {
        // The leading glove reaches the post while the other covers the
        // rebound. A high shot changes launch angle and arm elevation.
        const lead=i===sign;
        end=mix(end,[.13,lead ? 1.015 : .87,i*.096+sign*(.153-high*.25)],dive);
      }
      if(plunge) end=mix(end,[.12,1.01,.14*i],plunge);
      if(punch) end=mix(end,[.43,-.09+high*.97,.122*i+.17*sign],punch);
      if(fall) end=mix(end,[.114,.66,i*.364],fall);
      if(slide) end=mix(end,i===1?[-.677,.009,.304]:[-.074,.53,-.583],slide);
      const pole=hurl && i===1 ? [-.6,.33,.96] : [-1+1.27*wall,-.25-.55*wall,i*(.52+.36*wall)];
      const joint=hinge(shoulder,end,pole,.302);
      const sleeve=keeper?shirt:skin, armMat=keeper?0:1;
      const cuff=p.slot===6 && i===-1 ? '#fcd544' : trim;
      limb(mesh,world,shoulder,joint,n,[
        [-.19,.068,.068,shirt,0],[.14,.089,.082,shirt,0],
        [.496,.075,.071,cuff,0],[.626,.074,.069,sleeve,armMat],[1.09,.05,.043]
      ]);
      const tape=keeper || identity%4===0 && i===1;
      limb(mesh,world,joint,end,n,[
        [-.057,.045,.043,sleeve,armMat],[.245,.05,.048,sleeve,armMat],
        [.813,.035,.032,tape?white:sleeve,armMat],[1.02,.033,.032]
      ]);
      const palm=gripping ? add(end,[.08,.075,-i*.01]) : add(end,scale(unit(sub(end,joint)),keeper ? .155 : .115));
      const hand=keeper ? white : skin, width=keeper ? .069 : .044;
      limb(mesh,world,end,palm,detail?6:4,[
        [-.11,.033,.035,hand,1],[.49,width,width*.78,hand,1],[1,width*.79,width*.56]
      ]);
      if(close) {
        const thumb=add(mix(end,palm,.58),[.037,.012,-i*width*.83]);
        limb(mesh,world,mix(end,palm,.24),thumb,5,[
          [0,.019,.017,hand,1],[1,.014,.013]
        ]);
      }
    }
  }

  // Truncating every edge of an icosahedron gives the twelve pentagons and
  // twenty hexagons of a stitched ball. Project the panels back onto a sphere.
  function ballPanels() {
    const phi=(1+sqrt(5))/2, vertices=[], panels=[];
    for(const i of [-1,1]) for(const j of [-phi,phi])
      vertices.push([0,i,j],[i,j,0],[j,0,i]);
    const linked = (a,b) => Math.abs(dot(a,b)-phi)<.0001;
    const edge = (a,b) => unit(mix(a,b,1/3));
    vertices.forEach((a,i)=>{
      const u=unit(cross(a,up)),v=unit(cross(a,u));
      const angle=p=>Math.atan2(dot(p,v),dot(p,u));
      const around=vertices.filter(p=>linked(a,p)).sort((x,y)=>angle(x)-angle(y));
      panels.push({center:unit(a),points:around.map(p=>edge(a,p)),color:'#16233b'});
      for(let j=0;j<5;j++){
        const b=around[j],c=around[(j+1)%5];
        if(i<vertices.indexOf(b) && i<vertices.indexOf(c)) panels.push({
          center:unit(add(a,add(b,c))),
          points:[edge(a,b),edge(b,a),edge(b,c),edge(c,b),edge(c,a),edge(a,c)],
          color:'#ffffff'
        });
      }
    });
    return panels;
  }
  const panels = ballPanels();
  function drawBall(mesh,b,m,detail=1) {
    const angle=(b.travel||0)/.11;
    const c=cos(angle),s=sin(angle),yaw=Math.atan2(b.vz||0,b.vx||0);
    const a=cos(yaw),d=sin(yaw);
    function point([x,y,z]) {
      const dx=x*c+y*s;
      return [b.x+.11*(dx*a-z*d), b.y+.11*(y*c-x*s), b.z+.11*(dx*d+z*a)];
    }
    for(const {center,points,color} of panels){
      const mid=point(center);
      const seam=detail===2?points.map(p=>point(unit(mix(p,center,.049)))):null;
      let prev=point(points[points.length-1]);
      for(let i=0;i<points.length;i++){
        const q=point(points[i]);
        if(seam){
          const prevInner=seam[(i+seam.length-1)%seam.length];
          mesh.quad(prev,q,seam[i],prevInner,'#7e8793',2);
          mesh.tri(mid,prevInner,seam[i],color,2);
        } else mesh.tri(mid,prev,q,color,2);
        prev=q;
      }
    }
  }

  Object.assign(F,{drawPlayer,drawBall,keeperKit});
})();
