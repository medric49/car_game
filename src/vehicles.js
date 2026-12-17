// Hand-built in metres. Front is -Z. Every panel is mirrored about x = 0.
(() => {
  'use strict';

  const PAINT = 1, GLASS = 2, LIGHT = 3, RUBBER = 4, METAL = 5;
  const black = '#10131b', carbon = '#1c2029', seam = '#080911';
  const glass = '#111e30', silver = '#c4d1db', gunmetal = '#485362';
  const led = '#e0fbff', red = '#ff1428';
  const wheels = [-1.35, 1.37];
  const mix = (a, b, t) => a + (b - a) * t;
  const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const limit = v => Math.min(1, Math.max(0, v));

  // Stations are [longitudinal distance, half width, bonnet/deck, wing crown].
  const body = [
    [-2.30, .949, .540, .610],
    [-2.06, .982, .575, .707],
    [-1.80, 1.010, .616, .819],
    [-1.58, 1.029, .646, .862],
    [-1.35, 1.034, .675, .873],
    [-1.10, 1.011, .702, .844],
    [ -.90, .983, .711, .786],
    [ -.61, .963, .712, .752],
    [ -.22, .943, .727, .748],
    [  .32, .951, .732, .778],
    [  .69, .981, .756, .826],
    [  .94, 1.023, .796, .871],
    [ 1.21, 1.056, .831, .902],
    [ 1.37, 1.061, .843, .910],
    [ 1.63, 1.048, .841, .893],
    [ 1.86, 1.022, .821, .861],
    [ 2.10, .997, .813, .828],
    [ 2.26, .971, .829, .836],
  ];
  // Glasshouse control points map nose, A pillar, roof, C pillar and tail.
  // The two body offsets independently set the bonnet and boot heights.
  const designs = [
    //    cowl   roof from/to    end    peak  width  nose  tail  spokes wing
    [   -1.03, -.29,  .44,  1.32, 1.205, .640, .00, .00,  5, 1 ],
    [    -.80, -.19,  .65,  1.38, 1.355, .675, .13, .03,  6, 2 ],
    [   -1.19, -.41,  .25,  1.20, 1.139, .564,-.03, .00,  7, 0 ],
    [   -1.06, -.30,  .35,  1.24, 1.168, .603, .01, .03,  5, 3 ],
    [    -.65, -.08,  .62,  1.54, 1.303, .708, .20, .07,  5, 1 ],
    [   -1.12, -.21,  .56,  1.43, 1.179, .665,-.02, .00,  4, 2 ],
    [    -.82, -.36, 1.40,  1.88, 1.656, .757, .31, .17,  6, 0 ],
    [   -1.12, -.47,  .19,  1.35, 1.098, .457,-.04, .01,  8, 3 ],
  ];

  function sample(table, s) {
    let i = 1;
    while (i < table.length - 1 && table[i][0] < s) i++;
    const a = table[i - 1], b = table[i];
    return lerp(a, b, limit((s - a[0]) / (b[0] - a[0])));
  }

  function buildCar({id, color}) {
    const mesh = new globalThis.Racer.Mesh();
    const [cowl, roofStart, roofEnd, tail, peak, topWidth, nose, boot, spokes, wing] = designs[id];
    const tuner = id === 1, hyper = id === 2, track = id === 3, muscle = id === 4;
    const retro = id === 5, rally = id === 6, proto = id === 7;
    const boxy = muscle || rally || retro;
    const accent = hyper || proto ? '#ff4422' : track ? '#b9ff14' : color;
    const rimColor = rally ? '#edecec' : tuner ? '#d6a24c' : retro ? '#c8ced6' : '#7c8b9d';
    const ride = rally ? .233 : .143;
    const radius = rally ? .398 : .365;
    // Wheel vertex ranges let the renderer animate rims while calipers stay put.
    mesh.wheelRadius = radius;
    mesh.spinning = [];
    const arch = radius + .041;
    const curve = boxy ? .115 : .238;
    const cabinColor = hyper || proto || track ? black : color;
    const quad = (...args) => mesh.quad(...args);
    const tri = (...args) => mesh.tri(...args);
    const box = (...args) => mesh.box(...args);
    const cylinder = (...args) => mesh.cylinder(...args);
    function join(a, b, col, mat = 0) {
      for (let i = 1; i < a.length; i++) quad(a[i-1], a[i], b[i], b[i-1], col, mat);
    }

    // Use a single shoulder and deck contour for bodywork and the fitted trim.
    function section(z) {
      const [,w,h,y] = sample(body, z);
      const dz = mix(nose, boot, limit((z + 1.7) / 3.15));
      const height = h + dz;
      const shoulder = Math.max(y + dz * (dz < 0 ? .35 : .74), height + .017);
      return [w, height, shoulder];
    }
    function sweep(z, u) {
      return z + (curve * limit((-z-1.8)/.5) - .135 * limit((z-1.85)/.41)) * u**2;
    }
    function profile(z) {
      const [,h,sh] = section(z);
      return [[0,h],[.38,h-.009],[.586,h-.026],[.738,sh-.016],
        [.827,sh],[.918,sh-.014],[.978,sh-.045],[1,sh-.087]];
    }
    const columns = profile(0).map(p => p[0]);
    const deck = (u,z,lift=0) =>
      [section(z)[0]*u, sample(profile(z),u)[1] + lift, sweep(z,u)];
    function sideWidth(z,y) {
      const [w,,sh] = section(z);
      if (y >= radius) return w - .026 * limit((sh-.087-y)/(sh-.087-radius));
      return w - .026 - .015 * (radius-y)/(radius-ride);
    }
    const flank = (z,y,out=0) => [sideWidth(z,y)+out, y, sweep(z,1)];
    function endPoint(z,u,y,out=0) {
      const [w] = section(z);
      const width = y<radius ? sideWidth(z,y) :
        mix(sideWidth(z,radius),w,limit((y-radius)/(deck(u,z)[1]-radius)));
      return [width*u, y, sweep(z,u) + Math.sign(z)*out];
    }

    // A mildly flared tyre has bevels on the tread and a recessed wheel face.
    function wheel(sign, z) {
      const first = mesh.count;
      const x = section(z)[0] - .007;
      const point = (depth,r,a) =>
        [sign * (x + depth), radius+r*Math.sin(a), z+r*Math.cos(a)];
      const tyreFace = rally ? .247 : .274;
      const n = 28;
      const rings = [[-.295,tyreFace],[-.295,radius-.029],[-.267,radius],
        [-.037,radius],[-.013,radius-.014],[0,radius-.045],[0,tyreFace],
        [.003,tyreFace-.008],[-.014,tyreFace-.021],[-.064,tyreFace-.021]];
      const band = [black, carbon, black, carbon, '#282b31', '#21232a', rimColor, gunmetal, black];
      for (let j=0; j<n; j++) {
        const a = j*Math.PI*2/n, b = (j+1)*Math.PI*2/n;
        for (let i=1; i<rings.length; i++) {
          const from = rings[i-1], to = rings[i];
          quad(point(...from,a),point(...from,b),point(...to,b),point(...to,a),
            band[i-1],i <= 6 ? RUBBER : METAL);
        }
        tri(point(-.065,0,0),point(-.065,tyreFace-.019,a),point(-.065,tyreFace-.019,b),black);
        tri(point(-.057,0,0),point(-.057,tyreFace-.051,a),point(-.057,tyreFace-.051,b),'#51535b',METAL);
      }
      mesh.spinning.push([first,mesh.count]);
      box([sign*(x-.042),radius,z+.159],[.026,.214,.069],track || retro ? accent : red,PAINT);
      const firstSpoke = mesh.count;
      for (let j=0; j<spokes; j++) {
        const a = j * Math.PI*2/spokes;
        for (const branch of [-1,1]) {
          const c = a+branch*(rally || muscle ? .051 : .142);
          const w = retro ? .12 : rally || muscle ? .078 : .055;
          const base = point(-.017,.06,a), root = point(-.021,.06,a+branch*.34);
          const tip = point(-.007,tyreFace-.01,c-branch*w);
          const rim = point(-.007,tyreFace-.01,c+branch*w);
          const elbow = point(.007,.134,a+branch*.097);
          tri(base,root,elbow,rimColor,METAL);
          tri(elbow,root,rim,rimColor,METAL);
          tri(elbow,rim,tip,rimColor,METAL);
          tri(base,elbow,tip,gunmetal,METAL);
          quad(base,tip,point(-.042,tyreFace-.01,c-branch*w),point(-.044,.054,a),carbon);
        }
      }
      for (const [r,d,col] of [[.083,-.015,gunmetal],[.058,-.009,black],[.026,-.006,accent]]) {
        cylinder(point(-.039,0,0),point(d,0,0),r,col,METAL,12);
      }
      for (let i=0;i<5;i++) {
        const a=i*Math.PI*.4;
        tri(point(-.007,.038,a-.16),point(-.007,.038,a+.16),point(-.007,.050,a),silver,METAL);
      }
      mesh.spinning.push([firstSpoke,mesh.count]);
    }

    // The sill, wheel arches and upper body share longitudinal stations.
    // This leaves real openings around the tyres rather than flat decals.
    const stations = body.map(([z]) => z).filter(z => wheels.every(w => Math.abs(z-w)>arch));
    const wheelSections = new Map();
    for (const hub of wheels) {
      for (let j=0;j<=16;j++) {
        const t = j*Math.PI/16;
        const z = hub-arch*Math.cos(t);
        wheelSections.set(z, radius+arch*Math.sin(t));
        stations.push(z);
      }
    }
    stations.sort((a,b) => a-b);
    for (const sign of [-1,1]) {
      // Keep all trim in positive-X local coordinates until emission.
      const mirror = ([x,y,z]) => [sign*x,y,z];
      const strip = (a,b,col,mat=0) => join(a.map(mirror),b.map(mirror),col,mat);
      const panel = (points,col,mat=0) => {
        const v = points.map(mirror);
        if (v.length===3) tri(...v,col,mat);
        else quad(...v,col,mat);
      };
      const rod = (a,b,r,col,mat=0,n=6) => cylinder(mirror(a),mirror(b),r,col,mat,n);
      const block = (p,d,col,mat=0) => box(mirror(p),d,col,mat);
      for (const hub of wheels) wheel(sign,hub);
      function bodySlice(z) {
        const under = wheelSections.get(z) ?? radius;
        const [w,,h] = section(z);
        const edge = [sideWidth(z,under),under,sweep(z,1)];
        const skirt = flank(z,ride);
        return {
          cap:columns.map(u=>deck(u,z)),
          top:[w,h-.087,sweep(z,1)],
          edge,
          rolled:[edge[0]-.068,under-.007,edge[2]],
          cavity:[.65,Math.min(under-.007,section(z)[1]-.06),edge[2]],
          skirt,
          apron:[skirt[0]+.043,ride-.004,skirt[2]],
          lip:[skirt[0]+.048,ride-.051,skirt[2]],
        };
      }
      let last = bodySlice(stations[0]);
      for (let i=1;i<stations.length;i++) {
        const z = stations[i], prev = stations[i-1];
        const current = bodySlice(z);
        const open = wheelSections.has(z) && wheelSections.has(prev);
        strip(last.cap,current.cap,color,PAINT);
        strip([last.top,last.edge],[current.top,current.edge],color,PAINT);
        if (open) {
          strip([last.edge,last.rolled],[current.edge,current.rolled],rally ? carbon : color,PAINT);
          strip([last.rolled,last.cavity],[current.rolled,current.cavity],seam);
          strip([last.cavity,[.65,ride,last.edge[2]]],
            [current.cavity,[.65,ride,current.edge[2]]],seam);
          if (rally || track) {
            const offset = ([x,y,z],d) => [x+.012,y+d,z];
            strip([offset(last.edge,0),offset(last.edge,.026)],
                  [offset(current.edge,0),offset(current.edge,.026)],black,RUBBER);
          }
        } else {
          strip([last.edge,last.skirt],[current.edge,current.skirt],color,PAINT);
          strip([last.skirt,last.apron,last.lip],[current.skirt,current.apron,current.lip],carbon);
          strip([last.lip,[.59,ride-.051,last.lip[2]]],
                [current.lip,[.59,ride-.051,current.lip[2]]],black);
          for (const [s,p] of [[last,prev],[current,z]]) {
            if (wheelSections.has(p)) {
              strip([s.edge,s.skirt],[s.cavity,[.65,ride,s.edge[2]]],black);
            }
          }
        }
        last=current;
      }

      // Loft the bumpers. Surface-relative ribbons follow the actual curvature,
      // keeping each grille surround and LED blade attached around corners.
      for (const z of [-2.30,2.26]) {
        const front = z < 0;
        const at = (u,y,d=0) => endPoint(z,u,y,d);
        const line = (u,y0,y1,d) => [at(u,y0,d),at(u,y1,d)];
        function ribbon(a,b,col,mat,d=0,back=false) {
          const step=Math.max(1,Math.ceil((b[0]-a[0])/.076));
          let prev=line(...a,d*.5);
          const inset=([x,y,z])=>[x,y,z-Math.sign(z)*d*.61];
          if (back) strip(prev,prev.map(inset),black);
          for (let j=1;j<=step;j++) {
            const p=line(...lerp(a,b,j/step),d*.5);
            strip(prev,p,col,mat);
            if (back) {
              for (const k of [0,1]) strip([prev[k],p[k]],[inset(prev[k]),inset(p[k])],carbon);
            }
            prev=p;
          }
          if (back) strip(prev,prev.map(inset),black);
        }
        const levels = u => {
          const top = deck(u,z);
          const lower = sideWidth(z,ride)*u;
          const foot = [lower,ride,sweep(z,u)];
          const rim = [lower+u*.043,ride-.004,sweep(z,u)+Math.sign(z)*.066*(1-u**8)];
          const bottom = [rim[0]+u*.005,ride-.051,rim[2]];
          return [top,[sideWidth(z,radius)*u,radius,sweep(z,u)],foot,rim,bottom];
        };
        for (let j=1;j<columns.length;j++) {
          const a=levels(columns[j-1]), b=levels(columns[j]);
          strip(a.slice(0,3),b.slice(0,3),color,PAINT);
          strip(a.slice(2),b.slice(2),carbon);
        }
        if (front) {
          const height = section(z)[1];
          const face = height-.018;
          const intake = ride+.022;
          const end = boxy ? .49 : .428;
          const depth = boxy ? .362 + nose*.51 : .356 + nose*.22;
          ribbon([0,intake,depth],[end,intake+.008,depth-.042],seam,0,.034,true);
          ribbon([end,intake+.008,depth-.042],[end+.072,intake+.015,intake+.036],black,0,.034);
          for (let n=1;n<=3;n++) {
            const y = mix(intake,depth-.049,n/4);
            ribbon([0,y,y+.009],[end,y-.012,y-.003],carbon,METAL,.04);
          }
          ribbon([end+.055,intake+.083,depth+.007],[.916,intake+.009,depth+.027],black,0,.056,true);
          ribbon([end+.073,intake+.097,depth-.013],[.881,intake+.028,depth+.009],seam,0,.06);
          for (const u of [.676,.758,.84]) {
            ribbon([u-.054,intake+.087,intake+.098],[u,depth-.031,depth-.018],gunmetal,METAL,.071);
          }
          ribbon([.55,intake+.008,intake+.019],[.904,intake+.006,intake+.021],black,0,.058);
          // Sharp smoked headlamp lens, with a separate amber side marker.
          if (retro || muscle || rally) {
            ribbon([0,face-.106,face+.002],[.907,face-.115,face-.01],black,0,.055,true);
            const count = muscle ? 2 : 3;
            for (let i=0;i<count;i++) {
              const u=.564+i*.104;
              if (muscle) {
                const p=at(u,face-.055,.024);
                rod(p,[p[0],p[1],p[2]-.024],.042,led,LIGHT,16);
                rod([p[0],p[1],p[2]-.025],[p[0],p[1],p[2]-.03],.028,black,0,16);
              } else ribbon([u,face-.088,face-.025],[u+.08,face-.087,face-.026],led,LIGHT,.064);
            }
            ribbon([.19,face-.084,face-.067],[.476,face-.084,face-.067],gunmetal,METAL,.066);
          } else {
            const inner = hyper ? .54 : proto ? .64 : .394;
            ribbon([inner,face-.118,face-.092],[.91,face-.075,face+.031],black,GLASS,.049,true);
            ribbon([inner+.052,face-.104,face-.092],[.887,face-.011,face+.013],led,LIGHT,.061);
            ribbon([inner+.192,face-.093,face-.083],[.856,face-.056,face-.037],'#aff1ff',LIGHT,.06);
            ribbon([.858,face-.066,face-.048],[.92,face-.04,face+.02],'#ff9c36',LIGHT,.06);
          }
          panel([at(0,face-.029,.011),at(.065,face-.024,.011),at(0,face-.075,.011)],black);
          panel([at(0,face-.04,.015),at(.04,face-.038,.015),at(0,face-.06,.015)],silver,METAL);
        } else {
          const top = deck(0,z)[1]-.076;
          ribbon([0,top-.177,top],[.923,top-.205,top+.012],seam,0,.047,true);
          ribbon([0,top-.109,top-.056],[.846,top-.14,top-.023],carbon,0,.054);
          if (tuner || muscle) {
            for (const u of [.52,.64,.76]) {
              ribbon([u,top-.145,top-.035],[u+.087,top-.134,top-.035],red,LIGHT,.064);
            }
          } else if (rally || retro) {
            for(const y of [top-.049,top-.093,top-.137]) {
              ribbon([.476,y,y+.021],[.876,y,y+.021],red,LIGHT,.064);
            }
          } else if (proto || hyper) {
            ribbon([.132,top-.151,top-.118],[.874,top-.043,top-.019],red,LIGHT,.064);
            ribbon([.86,top-.151,top-.041],[.883,top-.146,top-.021],red,LIGHT,.064);
          } else {
            ribbon([.028,top-.056,top-.037],[.851,top-.038,top-.006],red,LIGHT,.062);
            ribbon([.60,top-.132,top-.112],[.851,top-.068,top-.023],red,LIGHT,.063);
          }
          // Undertray and exhaust rings frame the diffuser blades.
          const base=ride+.015;
          ribbon([0,base,base+.216],[.805,base,base+.166],carbon,0,.049,true);
          ribbon([.805,base,base+.166],[.951,base,base+.039],black,0,.053,true);
          for(const u of [.14,.31,.46]) {
            block(at(u,base+.017,.062),[.021,.132,.142],black);
          }
          const exhaust = track || proto ? .119 : .674;
          const pipe=at(exhaust,base+.112,.005);
          const mouth=pipe.slice();
          mouth[2]+=.094;
          rod(pipe,mouth,.077,gunmetal,METAL,14);
          rod(mouth,[mouth[0],mouth[1],mouth[2]+.005],.059,seam,0,14);
          block(at(.432,base+.265,.005),[.128,.018,.032],red,LIGHT);
          // A recessed rear badge with a double chevron.
          const y=base+.283;
          ribbon([0,y-.055,y+.055],[.202,y-.055,y+.055],black,0,.022,true);
          for(const dy of [-.04,-.007]) {
            ribbon([0,y+dy,y+dy+.013],[.132,y+dy+.028,y+dy+.046],silver,METAL,.033);
          }
        }
      }
      // Swept glasshouse. A central ridge and two intermediate control lines
      // give the windshield a shallow curve across the car.
      const baseWidth = proto ? .659 : .818;
      const frames = [];
      function frame(z, h, width, part, curvature=.05) {
        const lower=deck(baseWidth,z);
        const outer=[width,h-curvature,z];
        const seal=lerp(outer,lower,.92);
        const inside=[width-.043,h-curvature+.021,z-.013];
        const surface=[[0,h,z-.064],[.54*width,h-.006,z-.05],
          [.82*width,h-.012,z-.032],inside];
        frames.push({surface,inside,outer,lower,seal,part});
      }
      const frontHeight=section(cowl)[1]-.018;
      const rearHeight=section(tail)[1]-.021;
      const windWidth=proto ? .575 : .76;
      const backWidth=proto ? .61 : .75;
      frame(cowl,frontHeight,windWidth,'glass');
      frame(mix(cowl,roofStart,.43),mix(frontHeight,peak,.56),mix(windWidth,topWidth,.36),'glass');
      frame(roofStart-.058,peak-.069,topWidth+.021,'glass');
      frame(roofStart,peak-.034,topWidth,'glass');
      frame(roofStart+.105,peak-.004,topWidth-.008,'roof');
      frame(mix(roofStart,roofEnd,.53),peak,topWidth-.008,'roof');
      frame(roofEnd-.097,peak-.013,topWidth,'roof');
      frame(roofEnd,peak-.039,topWidth+.009,'roof');
      frame(roofEnd+.068,peak-.071,topWidth+.023,'glass');
      frame(mix(roofEnd,tail,.70),mix(peak,rearHeight,.59),mix(topWidth,backWidth,.66),'glass');
      frame(tail,rearHeight,backWidth,'glass');
      let previous;
      for (let i=0;i<frames.length;i++) {
        const f=frames[i];
        if (i>0) {
          const sky=f.part==='glass';
          strip(previous.surface,f.surface,sky ? glass : cabinColor,sky ? GLASS : PAINT);
          strip([previous.inside,previous.outer],[f.inside,f.outer],cabinColor,PAINT);
          const pillar=i===1 || i>=9;
          strip([previous.outer,previous.seal],[f.outer,f.seal],pillar ? color : glass,pillar? PAINT:GLASS);
          strip([previous.seal,previous.lower],[f.seal,f.lower],color,PAINT);
          if (i>1 && i<9) {
            rod(previous.seal,f.seal,.009,black);
            rod(previous.outer,f.outer,.011,black);
          }
        }
        previous=f;
      }
      const post=frames[6];
      rod(post.outer,post.seal,.018,black);
      if (rally || tuner) rod(frames[4].outer,frames[4].seal,.019,black);
      if (rally) {
        rod([.588,peak+.016,roofStart+.085],[.588,peak+.01,roofEnd-.136],.032,carbon);
        for(const z of [roofStart+.275,roofEnd-.28]) block([.32,peak+.026,z],[.64,.04,.094],black);
      }

      // Painted mirror shell, narrow pedestal, recessed cool silver mirror.
      const mirrorZ=mix(cowl,roofStart,.57);
      const mirrorY=section(mirrorZ)[2]+.116;
      const shoulder=deck(baseWidth,mirrorZ);
      rod([shoulder[0]-.025,shoulder[1],mirrorZ],[1.008,mirrorY-.023,mirrorZ-.049],.028,carbon);
      const ring=(z,w,h)=>[[-.96,-.53],[-.54,.62],[.46,1],[1,.35],[.91,-.66],[-.96,-.53]]
        .map(([a,b])=>[1.026+a*w,mirrorY+b*h,mirrorZ+z]);
      const lens=ring(.032,.112,.047);
      const noseRing=ring(-.109,.057,.023);
      const rim=ring(.053,.107,.044);
      strip(noseRing,lens,color,PAINT);
      strip(lens,rim,black);
      for (const [points,col,mat] of [[rim,'#96abc3',METAL],[noseRing,color,PAINT]]) {
        for(let i=1;i<4;i++) panel([points[0],points[i],points[i+1]],col,mat);
      }

      // Side sculpture follows the door waist. A crease catches the light
      // above the recessed intake on the mid-engine chassis.
      const door=(z,f,out=.016)=> flank(z,mix(ride,section(z)[2]-.087,f),out);
      const doorPath=(a,b,r,col=seam)=>rod(door(...a),door(...b),r,col);
      const handle=door(.32,.802,.017);
      block(handle,[.018,.031,.169],black);
      block([handle[0]+.011,handle[1]+.005,handle[2]],[.008,.011,.124],gunmetal,METAL);
      const seamLine=[[cowl+.29,.995],[-.727,.53],[-.586,.138],[.303,.104],[.587,.561],[.539,.992]];
      for (let j=1;j<seamLine.length;j++) doorPath(seamLine[j-1],seamLine[j],.004);
      if (!(rally || tuner || muscle)) {
        const start=hyper ? .01 : track ? -.39 : -.54;
        panel([door(start,.19),door(.90,.913),door(.81,.138)],carbon);
        panel([door(start+.28,.234,.025),door(.827,.79,.035),door(.759,.186,.034)],seam);
        panel([door(start-.03,.163,.018),door(.78,.18,.046),door(.815,.092,.016)],color,PAINT);
        panel([door(start,.19,.034),door(.904,.925,.049),door(.856,.834,.046)],color,PAINT);
        for (const z of [.483,.59,.693]) {
          doorPath([z,.21,.054],[z+.076,z*.893,.062],.013,gunmetal);
        }
        if (proto || track) doorPath([start,.166,.046],[.808,.149,.046],.011,accent);
      } else {
        for (const z of [-.853,-.776,-.699]) doorPath([z,.38],[z+.049,.716],.022,black);
        if (rally) block([.946,.24,0],[.113,.083,1.854],carbon);
      }
      for (const [z1,z2] of [[-.90,-.26],[-.26,.28],[.28,.87]]) {
        strip([door(z1,.013,.042),door(z1,.078,.035)],
              [door(z2,.013,.042),door(z2,.078,.035)],accent,PAINT);
      }

      // Bonnet shut lines, twin heat extractors and model-specific liveries.
      for (let i=1;i<stations.length;i++) {
        const z0=stations[i-1],z1=stations[i];
        const bonnet=z1<=cowl+.045;
        const trunk=z0>=tail;
        if (bonnet || trunk) {
          rod(deck(.587,z0,.003),deck(.587,z1,.003),.0045,carbon);
          if (track || muscle || proto) {
            const paint=proto ? '#ededed' : black;
            strip([deck(.027,z0,.005),deck(.169,z0,.005)],
              [deck(.027,z1,.005),deck(.169,z1,.005)],paint,PAINT);
          }
          if (bonnet && z0>=-1.824 && z1<=-1.099 && !rally && !retro) {
            const vent=(z,d)=>deck(.54-(z+1.8)*.224-d,z,.009);
            strip([vent(z0,0),deck(.577,z0,.009)],[vent(z1,0),deck(.577,z1,.009)],black);
            if (i%2===0) rod(vent(z0,0),deck(.568,z0,.014),.009,gunmetal,METAL);
          }
        }
      }
      if (retro || proto || track || id===0) {
        for(let i=0;i<6;i++) {
          const z=1.47+i*.093;
          strip([deck(0,z,.012),deck(.518,z,.013)],[deck(0,z+.048,.008),deck(.518,z+.048,.009)],carbon);
        }
      }
      if (wing>0) {
        const y=.858+boot+[0,.088,.232,.365][wing];
        const span=[0,.873,.945,1.029][wing];
        const x=wing===1?.65:.491;
        const root=deck(x,2.024);
        const post=[[x,root[1]-.014,1.929],[x,root[1]-.014,2.101],[x,y,2.216],[x,y,2.092]];
        const other=post.map(([a,b,c])=>[a+.034,b,c]);
        panel(post,black);
        panel(other,black);
        strip(post,other,carbon);
        const blade=wing===1?color:carbon;
        block([span*.5,y,2.129],[span,.046,.22],blade,PAINT);
        block([span*.5,y+.025,2.233],[span,.025,.043],black);
        if (wing>=2) block([span,y+.018,2.129],[.028,.155,.29],black);
      }
    }
    if (proto) {
      tri([0,1.085,.15],[0,.816,1.99],[0,1.21,1.851],black,PAINT);
      tri([0,1.09,.14],[0,1.218,1.85],[0,1.179,1.858],accent,PAINT);
    }
    if (muscle) {
      box([0,.888,-1.232],[.487,.111,.674],black);
      box([0,.945,-1.232],[.49,.021,.689],color,PAINT);
    }
    box([0,ride-.008,0],[1.354,.08,4.332],black);
    return mesh;
  }
  globalThis.Racer = Object.assign(globalThis.Racer || {}, {buildCar});
})();
