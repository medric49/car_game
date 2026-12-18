// Original articulated figures. Coordinates in the rig are forward, up, right.
(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  const {sin, cos, max, min, sqrt, PI} = Math;
  const TAU = PI * 2;
  const sat = a => min(1, max(0, a));
  const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const scale = (v,k) => [v[0]*k, v[1]*k, v[2]*k];
  const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
  const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = a => scale(a, 1 / (sqrt(dot(a,a)) || 1));
  const up = [0,1,0], forward = [1,0,0];
  const rgb = color => [1,3,5].map(i => parseInt(color.slice(i,i+2),16)/255);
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

  function profile(mesh, frame, n, rings, caps=true) {
    const shape = circle(n);
    const ring = r => shape.map(([x,z])=>frame((r[5]||0)+x*r[1],r[0],z*r[2]));
    let a = ring(rings[0]);
    function cap(points, [,,,color,mat]) {
      for(let j=2;j<n;j++) mesh.tri(points[0],points[j-1],points[j],color,mat);
    }
    if(caps) cap(a,rings[0]);
    for(let j=1;j<rings.length;j++){
      const b = ring(rings[j]), [,,,color,mat] = rings[j-1];
      for(let i=0;i<n;i++){
        const k = (i+1)%n;
        mesh.quad(a[i],b[i],b[k],a[k],color,mat);
      }
      a = b;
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

  function head(mesh, world, origin, turn, skin, hair, style, detail) {
    const c=cos(turn),s=sin(turn);
    const face=(x,y,z)=>world(origin[0]+x*c-z*s,origin[1]+y,origin[2]+z*c+x*s);
    const n=[6,8,12][detail];
    const jaw=detail===2 && style%4===0 ? mix(rgb(skin),rgb(hair),.46) : skin;
    profile(mesh,face,n,[
      [-.113,.057,.055,jaw,1,.024],[-.07,.092,.079,skin,1,.014],
      [.004,.108,.091,skin,1],[.083,.096,.081,skin,1,-.006],[.119,.05,.046]
    ]);
    const top=[.126,.146,.136,.144,.159,.122][style];
    const volume=[1,1.12,1,1.06,1.2,1][style];
    const fringe=style===3 ? .023 : -.012;
    // Forehead stays open, with a lower edge at the nape of the neck.
    profile(mesh,(x,y,z)=>face(x,y+min(0,y-.092)*(-x*6.2),z),n,[
      [.018,.111,.094,hair,1,-.006],
      [.079,.105*volume,.086*volume,hair,1,-.005],
      [top-.016,.072*volume,.065*volume,hair,1,fringe*.75],
      [top,.036,.031,hair,1,fringe]
    ]);
    if(detail<2) return;
    const lip=tint(skin,.62);
    const patch=(x,y,z,w,h,color)=>mesh.quad(
      face(x,y,z-w),face(x,y,z+w),face(x,y-h,z+w),face(x,y-h,z-w),color,1);
    for(const i of [-1,1]){
      profile(mesh,(x,y,z)=>face(x-.012,y,z+i*.089),5,[
        [-.048,.009,.006,skin,1],[-.018,.02,.016,skin,1],[.006,.012,.009]
      ]);
      patch(.104,.014,.038*i,.019,.007,hair);
      patch(.105,-.001,.037*i,.011,.006,dark);
      if(style===1||style===4){
        profile(mesh,(x,y,z)=>face(x-.017,y,z+i*.039),6,[
          [.105,.082,.048,hair,1],[top-.003,.06,.04,hair,1],[top+.012,.041,.02]
        ]);
      }
    }
    patch(.101,-.066,0,.019,.004,lip);
    const tip=face(.126,-.037,0);
    mesh.tri(face(.101,.01,0),tip,face(.103,-.042,.016),skin,1);
    mesh.tri(face(.101,.01,0),tip,face(.103,-.042,-.016),skin,1);
    mesh.tri(face(.103,-.042,-.016),tip,face(.103,-.042,.016),lip,1);
  }

  function boot(mesh, world, ankle, angle, color, detail) {
    const c=cos(angle),s=sin(angle);
    const sole=(x,y,z)=>world(ankle[0]+x*c-y*s,ankle[1]+y*c+x*s,ankle[2]+z);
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
    const contact=pose('kick',max(0,1-phase*3.4)**2);
    const kick=pose('kick',sin(PI*phase**.55)), poke=pose('tackle');
    const trick=pose('skill'),roll=pose('roll'),fake=pose('feint');
    const slide=pose('slide',sat(wave*1.65)), fall=pose('fall',sat(wave*1.3));
    const dive=pose('dive',sat(wave*1.2));
    const jump=pose('head');
    const restart=m.phase==='restart' && m.restart;
    const waiting=restart?.kind==='throw' && restart.taker===p.id;
    const wall=(restart?.kind==='free' || restart?.kind==='indirect') && !keeper &&
      restart.team!==p.team && Math.hypot(p.x-restart.x,p.z-restart.z)<9.6;
    const calling=m.phase==='play' && (m.caller===p.id || m.runner===p.id);
    const throwing=waiting?1:pose('throw',1-phase);
    const caught=keeper && p.held;
    const cheer=m.phase==='goal' && p.team===m.scoringTeam;
    const scorer=cheer && p.id===m.scorer;
    const sign=p.side===-1?-1:1;
    const speed=Math.hypot(p.vx,p.vz);
    const moving=sat(speed/1.9)*(1-slide)*(1-fall)*(1-dive)*(1-throwing)*
      (1-.92*max(contact,kick,trick,roll,fake,poke));
    const running=sat((speed-1.8)/6)*moving;
    const cycle=TAU*((p.travel||0)/4.1+t*.53)+p.id*2.4;
    const breath=sin(t*3.4+p.id*1.7);
    const sway=moving*sin(cycle);
    const bounce=-moving*cos(cycle*2)*(.014+.025*running);
    const crouch=keeper&&!caught&&!cheer&&m.phase!=='goal' ? .102 : 0;
    const ground=.918-crouch+bounce-.056*running-.095*trick-.054*fake-.112*contact;
    const tilt=-1.47*fall, bank=sign*1.47*dive;
    const c=cos(p.angle),s=sin(p.angle);
    const cb=cos(bank),sb=sin(bank),ct=cos(tilt),st=sin(tilt);
    // As the player leaves their feet, rotate the planted foot about the
    // turf instead of blending the height linearly through the grass.
    const hipY=(ground+breath*.004)*cb*ct+.36*jump+(scorer ? .09*max(0,breath) : 0)
      -slide*(ground-.185)-.184*st+.12*sin(4.55*fall)+.25*Math.abs(sb)+.34*dive*(1-phase);
    function world(x,y,z){
      const dx=x*ct-y*st, v=x*st+y*ct, dz=v*sb+z*cb;
      return [p.x+size*(dx*c-dz*s),size*(hipY+v*cb-z*sb),p.z+size*(dx*s+dz*c)];
    }

    // Torso banks into turns. Shoulders rotate against the advancing hip.
    const idle=(1-moving)*(1-throwing)*(1-dive)*(1-fall)*(1-slide);
    const lean=.055+.25*running+crouch*1.8*(1-dive)-.86*slide-.21*kick+.15*jump+.13*fake;
    const twist=.22*sway-.43*kick+.42*fake-.19*trick+.06*idle*sin(identity);
    const leanSide=.035*sway+.14*kick+sign*(.17*trick-.11*roll)+.032*idle*breath;
    const tx=cos(lean),ty=sin(lean),rx=cos(twist),rz=sin(twist);
    function spine(x,y,z){
      const h=x*rx-z*rz;
      return [h*tx+y*ty, y*tx-h*ty, x*rz+z*rx+leanSide*y];
    }
    const chest=(x,y,z)=>world(...spine(x,y,z));
    const body=[
      [-.085,.123,.176,shorts,0],
      [.025,.122,.18,shirt,0],
      [.108,.114,.161,shirt,0],
      [.267,.127,.189,shirt,0],
      [.427,.143,.211,shirt,0],
      [.523,.107,.215,shirt,0],
      [.57,.082,.104,trim,0],
      [.581,.076,.098]
    ];
    if(!detail){body.splice(2,2);body.pop();}
    profile(mesh,chest,[6,8,12][detail],body);
    if(detail) number(mesh,chest,p.number,ink(shirt));
    if(close){
      const badge=(y,z)=>chest(.129,y,z);
      mesh.quad(badge(.429,-.075),badge(.429,-.115),badge(.393,-.115),badge(.393,-.075),trim);
      mesh.tri(badge(.393,-.075),badge(.393,-.115),badge(.378,-.095),trim);
      for(const i of [-1,1]){
        mesh.quad(chest(-.069,.554,.156*i),chest(.067,.554,.156*i),
          chest(.063,.53,.219*i),chest(-.065,.53,.219*i),trim);
      }
    }
    const neck=spine(.034,.663,0);
    limb(mesh,world,spine(.001,.535,0),neck,n,[[0,.067,.073,skin,1],[1,.059,.066]]);
    const pivot=spine(.042,.738,0);
    pivot[0]+=.051*jump;
    const look=m.ball?Math.atan2(m.ball.z-p.z,m.ball.x-p.x)-p.angle:0;
    head(mesh,world,pivot,.4*sin(look)+twist*.45,skin,hair,identity%6,detail);

    const shoeColor=['#ff733d',dark,'#eff5ef','#b6f34a','#15c7fc','#f8e555'][identity%6];
    for(const i of [-1,1]){
      const swing=i*sway, lift=max(0,i*cos(cycle)+.48*running)*moving/(1+.48*running);
      const hip=[swing*.043+i*.063*contact,0,i*.094];
      const kickFoot=i===((trick||roll||fake)?sign:1);
      const reachKick=.685*kick+.465*contact*(1-kick);
      const extent=kickFoot ? reachKick+.51*poke+.32*trick+.31*roll-.23*fake : -.13*kick;
      const groundLift=(.155+.31*running)*lift**1.48;
      const outside=kickFoot ? .21*trick*cos(PI*phase)+.25*roll*cos(PI*phase) : 0;
      let ankle=[.04+i*.05+swing*(.25+.14*running)+extent-.092*lift,
        .106-ground-breath*.004+groundLift+(kickFoot ? .47*kick+.12*poke+.17*trick+.14*roll+.165*fake : 0),
        i*(.155+crouch-.065*moving+outside)];
      ankle[1]=max(.106-ground-breath*.004,ankle[1]);
      if(slide) ankle=mix(ankle,kickFoot?[.838,-.052,.085]:[.36,-.05,-.31],slide);
      if(fall) ankle=mix(ankle,[-.118,-.842,.194*i],fall);
      if(dive) ankle=mix(ankle,[-.145,-.771,.124*i],dive);
      const ray=sub(ankle,hip);
      const reach=sqrt(dot(ray,ray));
      if(reach>.865) for(let j=0;j<3;j++) ankle[j]=hip[j]+ray[j]*.865/reach;
      const knee=hinge(hip,ankle,[1,0,i*.074],.436);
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
      boot(mesh,world,ankle,-.79*lift+.19*kick+.89*slide-1.25*fall,shoeColor,detail);

      // Swing arms opposite the legs, with a bent elbow and relaxed wrist.
      const shoulder=spine(0,.474,i*.208);
      const spread=.062+.14*kick+.135*crouch*8+.09*slide+.094*trick;
      const upper=-.173-.74*swing+.245*kick*i+.095*idle*i*sin(identity+breath);
      const lower=upper+.36+.94*running+.21*moving;
      const elbow=add(shoulder,[.297*sin(upper),-.297*cos(upper),i*spread]);
      const wrist=add(elbow,[.249*sin(lower),-.249*cos(lower),i*(crouch-.018)]);
      let end=wrist;
      if(wall) end=i===1 && identity%2===0 ? [.192,.385,-.057] : [.172,.014,i*.045];
      if(calling && i===1) end=add(shoulder,[.075,.493,.226+.115*sin(t*11)]);
      if(caught) end=[.35,.316,i*.107];
      if(throwing) end=mix(wrist,[.33*(1-throwing),1.96/size-hipY,i*.104],throwing);
      if(cheer) end=add(shoulder,[.11,(scorer ? .455 : .125)+.068*breath,i*(scorer ? .325 : .534)]);
      if(dive) end=mix(end,add(shoulder,[.086,.52,-.158*sign]),dive);
      if(fall) end=mix(end,[.114,.66,i*.364],fall);
      if(slide) end=mix(end,i===1?[-.677,.009,.304]:[-.074,.53,-.583],slide);
      const joint=hinge(shoulder,end,[-1,-.25,i*.52],.302);
      const sleeve=keeper?shirt:skin, armMat=keeper?0:1;
      limb(mesh,world,shoulder,joint,n,[
        [-.19,.068,.068,shirt,0],[.14,.089,.082,shirt,0],
        [.496,.075,.071,trim,0],[.604,.074,.069,sleeve,armMat],[1.09,.05,.043]
      ]);
      const tape=keeper || identity%4===0 && i===1;
      limb(mesh,world,joint,end,n,[
        [-.057,.045,.043,sleeve,armMat],[.245,.05,.048,sleeve,armMat],
        [.813,.035,.032,tape?white:sleeve,armMat],[1.02,.033,.032]
      ]);
      const palm=add(end,scale(unit(sub(end,joint)),keeper ? .155 : .115));
      const hand=keeper ? white : skin, width=keeper ? .069 : .044;
      limb(mesh,world,end,palm,detail?6:4,[
        [-.11,.033,.035,hand,1],[.49,width,width*.78,hand,1],[1,width*.79,width*.56]
      ]);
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
