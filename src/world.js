/* APEX SHIFT • static geometry for the road, track furniture and scenery. */
(() => {
  'use strict';

  // Zenith, horizon, haze, sun, key light, skylight, night, local racing colour.
  const palettes = [
    ['367ac9','ffc39d','ecb8a6','ffe1a5','ffdab5','d5e7ff',0,'ff562e'],
    ['398ec8','f6ecc4','b8d0bf','fff1be','fff4d5','cbebff',0,'ff7225'],
    ['050821','202a68','364085','c2e9ff','bee4ff','ced9ff',1,'54eaff'],
    ['278cca','ffdcac','e9b990','fff2bd','ffebce','eedcff',0,'e34123'],
    ['1988d9','c1f8fa','8bd8e8','fffbc9','fffae4','c7ebff',0,'ff5b28'],
    ['0b0832','41368d','3e3e83','ff6dff','8597ff','99adff',1,'22f4ff'],
    ['518fbd','ffdf99','eac49c','fff4b8','ffe0a5','e8e4ff',0,'cf4728'],
    ['110929','47245d','653179','fbafff','feb4ff','d5c6ff',1,'d881ff'],
    ['3e92da','ffe8b0','ebcb91','fff4ad','ffe2b5','ffe3d0',0,'137e87'],
    ['405771','cbdbe4','8eaabe','fff8cf','dae9ff','d9ebff',0,'ff7621'],
    ['051c29','0b5866','13616d','c3ffde','8cffdb','86d2d8',1,'63ffc7'],
    ['4078af','e9f6ff','bad3ee','fffcda','eef8ff','c6ddff',0,'1c69d1'],
    ['1b071c','822d46','853643','ffd46f','ffbc8d','f5ceea',1,'ff6332'],
    ['6561ab','ffaf96','e79985','ffeeab','ffbd8a','ffe4f5',0,'17cedb'],
    ['267cdd','9afaff','97e5e1','fff8cd','ffefcb','c3eeff',0,'df3069'],
    ['1a0a49','7c3081','622d77','ffa9e1','efa2ff','c6abff',1,'ff5acf'],
    ['101936','39556e','324d64','cae6ff','91bdff','9cb6db',1,'a1fc63'],
    ['00131c','154953','1b5561','9bfffb','8bfff1','b5e1ff',1,'32ffbb'],
    ['333161','ff9965','d67c62','ffe8a2','ffb67d','ffd1cd',0,'ffc146'],
    ['5856a5','ffbf96','efb6a8','ffed98','ffd6a5','e7e3ff',0,'fd5027']
  ];
  function themeFor(track) {
    const [top,horizon,fog,sun,light,ambient,night,accent] = palettes[track.id];
    return {
      top:'#'+top, horizon:'#'+horizon, fog:'#'+fog, sun:'#'+sun,
      light:'#'+light, ambient:'#'+ambient, night:!!night, accent:'#'+accent
    };
  }

  function generator(seed) {
    let state = seed;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  const tau = 2 * Math.PI;
  const sides = [-1, 1];
  const {sin, cos, abs, floor, max, hypot} = Math;
  function frame(sample) {
    return {...sample, c:cos(sample.heading), s:sin(sample.heading)};
  }
  // Local coordinates: positive lateral is right, positive forward follows the road.
  function at(p, lateral, up, forward = 0) {
    return [p.x + p.c*lateral + p.s*forward, p.y + up, p.z + p.s*lateral - p.c*forward];
  }
  function shift([x,y,z], dx,dy,dz) { return [x+dx,y+dy,z+dz]; }
  const asphalt = 6, glow = 3, facade = 8;

  function buildWorld(track) {
    const mesh = new globalThis.Racer.Mesh();
    const theme = themeFor(track);
    const {night,accent} = theme;
    const {length,width,biome,id} = track;
    const space = biome === 'space', forest = biome === 'forest';
    const city = biome === 'city', coast = biome === 'coast';
    const desert = biome === 'desert', ocean = coast || id === 0;
    const variant = floor(id/5);
    const random = generator(888 + id*887);
    const between = (a,b) => a + (b-a)*random();
    const pick = values => values[floor(random()*values.length)];
    const radius = width/2;
    const count = 6*Math.ceil(length/21), step = length/count;
    const station = distance => frame(track.sample(distance));
    const road = Array.from({length:count}, (_,i) => station(i*step));
    const {minX,maxX,minZ,maxZ,minY} = track.bounds;
    const sea = minY - 5;
    const metal = night ? '#37415a' : '#596377';
    const ink = '#171d2a', white = '#f9faf3';
    const rail = space ? '#192344' : night ? '#252c43' : '#9ea5b2';
    const box = (p, u,h,f,size,color,material=0) =>
      mesh.box(at(p,u,h,f),size,color,material,p.heading);

    // A shared cross-section prevents cracks at the seam and keeps paint flush
    // with the surface on hills. Inner dashes terminate at the chequered line.
    function ribbon() {
      const roadColor = space ? '#343c58' : night ? '#333848' : '#4c505c';
      const outerLine = night ? accent : '#fffcdf';
      const dash = space ? '#99cdff' : '#eee8d9';
      const stripeMat = night ? glow : 0;
      const shoulder = space ? '#2c3859' : '#656d77';
      for (let i=0; i<count; i++) {
        const a=road[i], b=road[(i+1)%count];
        function strip(x,y,u,v,color,mat=0) {
          const p=at(a,x,y), q=at(a,u,v), r=at(b,u,v), s=at(b,x,y);
          if (mat!==asphalt && color!==dash) return mesh.quad(p,q,r,s,color,mat);
          // Keep foreground faces short when the camera crosses a road station.
          const mid=(p,q)=>p.map((v,j)=>(v+q[j])*.5);
          const l=mid(p,s), h=mid(q,r);
          mesh.quad(p,q,h,l,color,mat);
          mesh.quad(l,h,r,s,color,mat);
        }
        // The dark roadbed catches small clipping seams at low camera angles.
        strip(-radius,-.035,radius,-.035,roadColor);
        strip(-radius/3,0,radius/3,0,roadColor,asphalt);
        for (const sign of sides) {
          const edge = sign*radius;
          const dashed = i%3===1;
          strip(edge/3,0,edge/3+sign*.14,0,dashed ? dash : roadColor,dashed ? 0 : asphalt);
          strip(edge/3+sign*.14,0,edge-sign*1.14,0,roadColor,asphalt);
          strip(edge-sign*1.14,0,edge-sign*.95,0,outerLine,stripeMat);
          const paint = i%2 ? (space ? '#4c5b85' : white) : accent;
          strip(edge-sign*.95,0,edge-sign*.22,.045,paint,space && i%2===0 ? glow : 0);
          strip(edge-sign*.22,.045,edge,.045,ink);
          strip(edge,.045,edge,.74,rail);
          strip(edge,.74,edge,.90,night ? accent : metal,stripeMat);
          strip(edge,.9,edge+sign*.5,.9,night ? metal : '#ced3da');
          strip(edge+sign*.5,.9,edge+sign*.5,-.02,rail);
          strip(edge+sign*.5,-.02,edge+sign*2.8,-.02,shoulder);
          if (space || ocean) {
            strip(edge+sign*2.8,-.02,edge+sign*2.1,-1.25,metal);
            strip(edge+sign*2.1,-1.25,edge+sign*2.1,-1.50,space ? accent : rail,stripeMat);
          } else {
            strip(edge+sign*2.8,-.02,edge+sign*2.8,-6,metal);
          }
        }
        if (space || ocean) strip(-radius-2.1,-1.5,radius+2.1,-1.5,ink);
        if (ocean && i%10===0) {
          box(a,0,-1.75,0,[width+2,1.2,2.8],rail);
          for (const sign of sides)
            box(a,sign*radius*.7,(sea-a.y)/2-1,0,[2.3,a.y-sea,2.2],rail);
        }
      }
    }

    // Paint the grid directly in route coordinates. Only the finish line uses
    // multiple rows; each spans a fraction of the local interpolation interval.
    function startLine() {
      const cells = 32, dx=(width-2.3)/cells;
      for (let i=0; i<4; ++i) {
        const a=station(i*dx), b=station((i+1)*dx);
        for (let j=0; j<cells; ++j) {
          const x=(j-cells/2)*dx;
          mesh.quad(at(a,x,.026), at(a,x+dx,.026), at(b,x+dx,.026), at(b,x,.026),
            (i+j)%2 ? white : '#131824');
        }
      }
      for (let i=0; i<12; i++) {
        const x = i%2 ? 2.35 : -2.35;
        const p = station(-5-floor(i/2)*8-(i%2)*1.5+2.57);
        function mark(a,b,c,d) {
          const pt=(u,f) => at(p,x+u,.035+p.slope*f,f);
          mesh.quad(pt(a,c),pt(b,c),pt(b,d),pt(a,d),'#f7f5dc');
        }
        mark(-1.35,1.35,0,.16);
        for (const s of sides) mark(s*1.35,s*1.20,-1.12,0);
      }
      const p=road[0];
      for (const side of sides) {
        box(p,side*(radius+1.12),4.1,0,[1.35,8.2,1.75],ink);
        box(p,side*(radius+1.12),3.6,-.9,[.23,6.2,.11],accent,glow);
        box(p,side*(radius+1.12),1.1,0,[2.1,2.2,2.4],metal);
      }
      box(p,0,7.95,0,[width+4,2.8,1.7],ink);
      box(p,0,6.55,-.82,[width+4,.14,.12],accent,glow);
      box(p,0,9.36,0,[width+4,.12,1.9],metal);
      const font = {
        A:[14,17,17,31,17,17,17], P:[30,17,17,30,16,16,16], E:[31,16,16,30,16,16,31],
        X:[17,17,10,4,10,17,17], S:[15,16,16,14,1,1,30], H:[17,17,17,31,17,17,17],
        I:[31,4,4,4,4,4,31], F:[31,16,16,30,16,16,16], T:[31,4,4,4,4,4,4]
      };
      [...'APEX SHIFT'].forEach((letter,index) => {
        if (!font[letter]) return;
        font[letter].forEach((row,v) => {
          for (let u=0; u<5; u++) if (row & (16>>u)) {
            const pixel=(x,y) => at(p,(x-29.5+index*6+(3.5-y)*.22)*.212,8.79-y*.236,-.88);
            mesh.quad(pixel(u,v),pixel(u+1,v),pixel(u+1,v+1),pixel(u,v+1),index<4 ? white : accent,glow);
          }
        });
      });
      for (const side of sides) for (let i=0;i<3;i++) {
        const x = side*(radius+1.4-i*.81);
        mesh.quad(at(p,x-.6,6.63,-.89),at(p,x-.08,6.63,-.89),
          at(p,x+.69,9.33,-.89),at(p,x+.17,9.33,-.89),accent,glow);
      }
    }

    function turnSign(p, turn) {
      const x=-turn*(radius+1.73);
      box(p,x,1.95,0,[.2,2.55,.18],metal);
      box(p,x,2.42,0,[3.10,1.85,.14],ink);
      const edge=(u,h)=>at(p,x+u*turn,2.42+h,-.08);
      for (const k of [-1.22,.03]) for (const sign of sides) {
        mesh.quad(edge(k,.71*sign),edge(k+.62,.71*sign),edge(k+1.22,0),
          edge(k+.60,0),night ? accent : '#ffc637',glow);
      }
    }

    function lamp(p, sign) {
      const x=sign*(radius+1.84);
      const bottom = at(p,x,0), elbow=at(p,x,6.8), top=at(p,x-sign*1.6,8.1);
      mesh.cylinder(bottom,elbow,.105,metal,0,5);
      mesh.cylinder(elbow,top,.105,metal,0,5);
      box(p,x-sign*2.55,8.1,0,[2.12,.24,.43],ink);
      box(p,x-sign*2.55,7.965,0,[1.93,.09,.38],night ? accent : '#fff7db',glow);
    }

    function markers() {
      for (let i=3; i<count-5; i+=4) {
        const p=road[i];
        const curve = (p.curvature + road[i+2].curvature)*.5;
        const turn = Math.sign(curve);
        if (abs(curve) > .0053) turnSign(p,turn);
        if ((i-3)%12===0 && !space && (!forest && !desert || night)) {
          const side=i%24<12 ? 1 : -1;
          if (abs(curve)<.0053 || side===turn) lamp(p,side);
        }
        if (i%12 !== 3) continue;
        for (const s of sides) {
          const x=s*(radius+.19);
          box(p,x,1,0,[.32,.37,.25],ink);
          box(p,x,1.035,-.14,[.24,.17,.04],night ? white : accent,glow);
        }
      }
      // A short row of pennants frames the starting grid. The alternating
      // colours help judge speed before the first bend.
      for (let i=-4; i<=4; ++i) {
        if (!i) continue;
        const p=station(i*13);
        for (const s of sides) {
          const x=s*(radius+.85), banner=i%2 ? accent : ink;
          const corner=(u,h,f=0)=>at(p,x+s*u,h,u*.27+f);
          box(p,x,3.2,0,[.115,6.4,.115],metal);
          mesh.quad(corner(0,2.8),corner(1.38,2.06),corner(1.38,6.03),corner(0,6.4),banner);
          for (let k=0; k<3; ++k) {
            const h=3.79+.55*k;
            mesh.quad(corner(.18,h,-.025),corner(1.2,h-.37,-.025),
              corner(1.2,h-.08,-.025),corner(.18,h+.29,-.025),i%2 ? white : accent,glow);
          }
        }
      }
    }

    // Decorations must clear the whole loop, including adjacent hairpins. At a
    // 7 m sampling interval a 1.5 m buffer covers the error at the road edge.
    function clear(x,z,r) {
      const d=(radius+r+1.5)**2;
      for (let i=0; i<count; i+=2) {
        const p=road[i];
        if ((p.x-x)**2 + (p.z-z)**2 < d) return false;
      }
      return true;
    }

    function land() {
      const dx=21, x0=minX-242, z0=minZ-242;
      const nx=Math.ceil((maxX+242-x0)/dx), nz=Math.ceil((maxZ+242-z0)/dx);
      const colors = forest ?
        [['#64964d','#5d874a','#75a251'],['#b7883f','#a87836','#c8a15f'],
         ['#cddfec','#d9e7f3','#d1e2f3'],['#215149','#28453b','#254349']][variant] :
        [['#d87e4c','#e08657','#c86a42'],['#e3b66a','#edbf72','#e0af5e'],
         ['#e7947f','#e59176','#efad87'],['#bb5a34','#cf6737','#c5783f']][variant];
      const grid=[];
      for (let i=0; i<=nx; i++) {
        grid[i]=[];
        for (let j=0; j<=nz; j++) {
          const x=x0+dx*i, z=z0+dx*j;
          let d=Infinity, y=0;
          for (let k=0; k<count; k+=2) {
            const p=road[k], d2=(x-p.x)**2+(z-p.z)**2;
            if (d2<d) { d=d2; y=p.y; }
          }
          const rise=max(0,Math.sqrt(d)-radius-dx*1.45);
          const hills=sin(.022*x+.031*z)+sin(.045*z)+cos(.027*x-.024*z);
          const scale = id===8 ? .69+.23*hills : .42+.12*hills+random()*.27;
          grid[i][j]=[x,y-2.75+rise*scale,z];
          if (i && j) {
            const a=grid[i-1][j-1], b=grid[i][j-1], c=grid[i-1][j], d=grid[i][j];
            mesh.tri(a,b,c,pick(colors));
            mesh.tri(b,c,d,pick(colors));
          }
        }
      }
      // Barycentric sampling puts tree roots and rock bases on the triangles.
      return (x,z) => {
        const u=(x-x0)/dx, v=(z-z0)/dx, i=floor(u), j=floor(v);
        const a=grid[i][j][1], b=grid[i+1][j][1], c=grid[i][j+1][1], d=grid[i+1][j+1][1];
        const f=u-i, g=v-j;
        return f+g<1 ? a+(b-a)*f+(c-a)*g : d+(b-d)*(1-g)+(c-d)*(1-f);
      };
    }

    // A shared irregular polygon and an elevation profile form strata, snow
    // caps, broken asteroids and tropical islands with a waterline.
    function crag(x,y,z,r,h,profile,cap,n=7) {
      const phi=random()*tau;
      const rim=Array.from({length:n}, (_,i) => {
        const t=phi+tau*i/n, distance=r*between(.74,1);
        return [cos(t)*distance, random()*.1, sin(t)*distance];
      });
      let prev;
      for (const [level,scale,color] of profile) {
        const next=rim.map(([u,w,v])=>[x+u*scale,y+h*level*(1-w),z+v*scale]);
        if (prev) for (let j=0; j<n; j++) {
          const k=(j+1)%n;
          mesh.quad(prev[j],next[j],next[k],prev[k],color);
        }
        prev=next;
      }
      for (let j=0;j<n;j++) mesh.tri(prev[j],prev[(j+1)%n],[x,y+h,z],cap);
    }

    function mountains() {
      const cold=id===11 || id===9, rock=desert ? '#a75040' : coast ? '#596c86' : '#435a66';
      const top=cold ? '#f3ffff' : desert ? '#e08452' : '#6e8191';
      for (let i=0; i<112; i++) {
        const p=station(i*length/112);
        const [x,,z]=at(p,pick(sides)*between(138,305),0);
        const r=between(63,148);
        if (!clear(x,z,r*.93)) continue;
        crag(x,sea-26,z,r,between(84,193),[[0,1],[.67,.46,rock],[.77,.29,top]],top);
      }
    }

    function forestGrove(height) {
      const bark=id===11 ? '#433e4b' : '#5e4939';
      const foliage=[
        ['#23664b','#205b43','#348257','#438338'],
        ['#d25020','#ee7719','#e8a322','#b84122','#ecbd23'],
        ['#205060','#235056','#326378'],
        ['#256e63','#266957','#205460']
      ][variant];
      const tips=['#629c43','#ffb225','#ecf6ff','#397f7b'];
      function tree(x,y,z,h,near) {
        const trunk=h*.027, r=h*between(.135,.225);
        const color=pick(foliage);
        mesh.box([x,y+h*.25-.45,z],[2*trunk,h*.55+1,2*trunk],bark);
        // Split the crown into two staggered tiers. Distant trees have a
        // single silhouette. Autumn trees have a broader, rounded canopy.
        if (id===6) {
          crag(x,y+h*.29,z,r*1.43,h*.72,[[0,.34],[.45,1,color],[.78,.76,color]],pick(foliage),5);
        } else {
          const cone=(up,peak,width,col,phase) => {
            let last=[x+cos(phase)*width,y+up*h,z+sin(phase)*width];
            for (let k=1; k<=6; k++) {
              const t=phase+tau*k/6;
              const next=[x+cos(t)*width,y+up*h,z+sin(t)*width];
              mesh.tri(last,next,[x,y+h*peak,z],col);
              last=next;
            }
          };
          cone(.25,near ? .86 : 1,r,id===11 && !near ? '#b2d0df' : color,0);
          if (near) cone(.49,1,r*.77,random()<.28 && id!==11 ? color : tips[variant],.47);
        }
      }
      for (let i=0; i<1600; i++) {
        const p=road[floor(random()*count)];
        const d=i<970 ? between(4,32) : between(33,126);
        const [x,,z]=at(p,pick(sides)*(radius+d),0);
        const h=between(9,24)*(i<970 ? 1 : 1.36);
        if (clear(x,z,h*.25)) tree(x,height(x,z),z,h,i<970);
      }
      for (let i=0; i<113; i++) {
        const p=station(random()*length);
        const [x,,z]=at(p,pick(sides)*(radius+between(5,22)),0);
        const r=between(1.35,5.4);
        if (!clear(x,z,r)) continue;
        const rock=id===16 ? '#576e86' : '#7c807f';
        crag(x,height(x,z)-.62,z,r,r,[[0,1],[.68,.64,rock]],id===11 ? white : '#9ea7a7',5);
      }
      if (night) {
        for (let i=0;i<count;i+=7) {
          for (const s of sides) {
            box(road[i],s*(radius+1.2),1.8,0,[.3,3.7,.3],ink);
            box(road[i],s*(radius+1.2),3.54,0,[.36,.45,.36],accent,glow);
          }
        }
      }
    }

    function badlands(height) {
      const wall=['#b95432','#c88636','#a4595b','#a64835'][variant];
      const strata=['#ffd084','#fee38a','#f2cbaa','#ffad52'][variant];
      const upper=['#d87641','#d49345','#cc6c58','#da6332'][variant];
      const profile=[[0,1],[.32,.72,wall],[.57,.70,upper],[.61,.68,strata],[.90,.63,wall],[.96,.71,upper]];
      for (let i=0;i<275;i++) {
        const p=station(random()*length);
        const r=between(5,44), side=pick(sides);
        const [x,,z]=at(p,side*(radius+r+between(8,96)),0);
        if (!clear(x,z,r)) continue;
        const y=height(x,z);
        if (id===8) {
          if (i%5===0) {
            const h=r*1.9;
            const a=[x-r,y-16,z-r], b=[x+r,y-16,z-r], c=[x+r,y-16,z+r], d=[x-r,y-16,z+r];
            const t=[x,y+h,z];
            mesh.tri(a,b,t,upper); mesh.tri(b,c,t,strata);
            mesh.tri(c,d,t,'#e1ae59'); mesh.tri(d,a,t,wall);
          }
        } else {
          const h=r*between(.98,2.5);
          crag(x,y-14,z,r,h+14,profile,strata,8);
        }
      }
      for (let i=0;i<240;i++) {
        const p=station(random()*length);
        const r=between(2,8), side=pick(sides);
        const [x,,z]=at(p,side*(radius+r+between(1,19)),0);
        if (!clear(x,z,r)) continue;
        const y=height(x,z);
        if (id===13 && i%2===0) {
          // Balanced stones.
          crag(x,y-1,z,r*.7,r*1.9,[[0,1],[.86,.3,wall]],strata);
          crag(x,y-1+r*1.68,z,r,r,[[0,.24],[.54,1,upper],[.86,.74,wall]],strata);
        } else if (id!==8 && i%3===0) {
          const h=between(4,7);
          const green='#40604c';
          mesh.cylinder([x,y-1,z],[x,y+h,z],.36,green,0,6);
          for (const sign of sides) {
            const arm=y+(sign===1 ? .44 : .63)*h;
            mesh.box([x+sign*.6,arm,z],[1.22,.44,.43],green);
            mesh.box([x+sign*1.08,arm+.71,z],[.46,1.85,.45],green);
          }
        } else {
          crag(x,y-1,z,r,r*.88,[[0,1],[.78,.55,upper]],strata,5);
        }
      }

      // Scorpion Pass cuts directly through natural stone bridges.
      if (id===18) for (let s=132; s<length; s+=420) {
        const p=station(s);
        for (const side of sides) {
          const [x,y,z]=at(p,side*(radius+12),0);
          crag(x,y-7,z,11,28,profile,strata);
        }
        const pt=(u,h,f)=>at(p,u*(radius+12),h,f);
        for (let i=-4;i<4;i++) {
          const a=i/4, b=(i+1)/4;
          const low=t=>13+4*cos(t*1.57), high=t=>21+1.4*cos(t*1.57);
          for (const f of [-5,5]) {
            mesh.quad(pt(a,low(a),f),pt(a,high(a),f),pt(b,high(b),f),pt(b,low(b),f),wall);
          }
          mesh.quad(pt(a,low(a),-5),pt(a,low(a),5),pt(b,low(b),5),pt(b,low(b),-5),upper);
          mesh.quad(pt(a,high(a),-5),pt(a,high(a),5),pt(b,high(b),5),pt(b,high(b),-5),strata);
        }
      }
    }

    function water() {
      const x0=minX-1000, z0=minZ-1000, x1=maxX+1000, z1=maxZ+1000;
      const blue=id===0 ? '#246397' : ['#079ac0','#255370','#05bea8','#197996'][variant];
      // Short edges avoid precision loss when water straddles the near clip plane.
      const tile = 96;
      for (let x=x0;x<x1;x+=tile) for (let z=z0;z<z1;z+=tile) {
        mesh.quad([x,sea,z],[x+tile,sea,z],[x+tile,sea,z+tile],[x,sea,z+tile],blue,7);
      }
    }

    function palm([x,y,z], h) {
      const bend=between(-1.5,1.5), trunk='#94664b', crown=[x+bend,y+h,z];
      mesh.cylinder([x,y,z],[x+bend*.33,y+h*.62,z],.34,trunk,0,5,.24);
      mesh.cylinder([x+bend*.33,y+h*.62,z],crown,.24,trunk,0,5,.19);
      for (let k=0;k<9;k++) {
        const t=k*tau/9, l=h*between(.27,.43), lift=between(.13,.49);
        const pt=(d,w,v)=>shift(crown,l*(cos(t)*d-sin(t)*w),v*l,l*(sin(t)*d+cos(t)*w));
        const a=pt(.52,.15,lift), b=pt(.52,-.15,lift), c=pt(.55,0,lift+.1), e=pt(1,0,lift-.53);
        mesh.quad(crown,a,c,b,'#2c7848');
        mesh.tri(a,c,e,'#4d9148');
        mesh.tri(c,b,e,'#1e643a');
      }
    }

    function yacht(x,z) {
      const h=between(9,25), yaw=between(0,tau);
      const c=cos(yaw), s=sin(yaw), atSea=(u,v)=>[x+h*u*c,sea+v*h,z+h*u*s];
      mesh.box(atSea(0,0),[.79*h,.19*h,.26*h],white,0,yaw);
      mesh.box(atSea(0,.52),[.18,h,.18],metal,0,yaw);
      mesh.tri(atSea(0,.16),atSea(0,1),atSea(-.37,.16),white);
      mesh.tri(atSea(.035,.16),atSea(.035,.87),atSea(.36,.16),pick([accent,white,'#ffb459']));
    }

    function windmill(x,z) {
      const h=between(57,92), y=sea+h;
      mesh.cylinder([x,sea-2,z],[x,y,z],2.23,white,0,8,1.3);
      mesh.box([x,y,z],[3.8,3.8,6.5],white);
      const a=random()*tau;
      for (let i=0;i<3;i++) {
        const t=a+i*tau/3;
        const pt=(u,v)=>[x+cos(t)*u-sin(t)*v,y+sin(t)*u+cos(t)*v,z+3.35];
        mesh.quad(pt(0,-.46),pt(0,.46),pt(h*.18,1.56),pt(h*.18,-1.56),metal);
        mesh.tri(pt(h*.18,1.56),pt(h*.18,-1.56),pt(h*.49,-.7),white);
      }
    }

    function lighthouse(x,y,z) {
      const base=h=>[x,y+h,z];
      for (let i=0; i<5; i++)
        mesh.cylinder(base(i*6),base(i*6+6),4.5-i*.35,i%2 ? '#e64336' : white,0,10,4.15-i*.35);
      mesh.cylinder(base(30),base(31),4.2,ink,0,12);
      mesh.cylinder(base(31),base(36),2.62,'#ffe5a7',glow,12);
      mesh.cylinder(base(36),base(39),3.47,'#dd4233',0,12,0);
      for (let i=0;i<8;i++)
        mesh.box([x+cos(i*tau/8)*2.63,y+33.5,z+sin(i*tau/8)*2.63],[.25,5,.26],ink);
    }

    function suspensionBridge() {
      const paint=id===9 ? '#db5532' : '#fff4d7';
      for (const s of [97,207]) {
        const p=station(s);
        for (const side of sides) {
          const x=side*(radius+2.2);
          box(p,x,15,0,[2.43,34,3.9],paint);
          box(p,x,32,0,[2.81,.62,4.2],accent,glow);
          box(p,x,sea/2-1,0,[4.3,-sea+3,6.2],metal);
        }
        for (const h of [18,28]) box(p,0,h,0,[width+5,2.3,3.1],paint);
      }
      for (const sign of sides) {
        const x=sign*(radius+2.19);
        let prev;
        for (let i=-7;i<=21;i++) {
          const p=station(97+110*i/14);
          const h=2+28*((i-7)/7)**2;
          const top=at(p,x,i<0 || i>14 ? 2+28*(1-(i<0 ? -i : i-14)/7) : h);
          if (prev) mesh.cylinder(prev,top,.22,metal,0,5);
          if (i!==0 && i!==14) mesh.cylinder(top,at(p,x,0),.087,metal,0,4);
          prev=top;
        }
      }
    }

    function seaside() {
      const cliff=id===9 || id===19;
      if (id===4 || id===9) suspensionBridge();
      const rock=id===19 ? '#a96849' : '#505568';
      const sand=cliff ? rock : '#ffdf9d', grass=id===9 ? '#547160' : '#68a750';
      const inland = variant%2 ? -1 : 1;
      for (let i=0;i<175;i++) {
        const p=station((i*length/175+90)%length);
        const side=i%3 ? inland : -inland;
        const r=between(18,58);
        const d=i%3 ? between(6,64) : between(90,170);
        const [x,,z]=at(p,side*(radius+r+d),0);
        if (!clear(x,z,r)) continue;
        const h=cliff ? between(21,99) : between(5,17);
        crag(x,sea-3,z,r,h,[[0,1],[.63,.76,sand],[.91,.64,cliff ? rock : grass]],grass,9);
        if(i%19===0) lighthouse(x,sea+h-5,z);
        else if (!cliff) {
          palm([x,sea+h-6,z],between(13,25));
          palm([x+r*.25,sea+h-7,z],between(11,18));
        }
      }

      for (let i=0;i<61;i++) {
        const p=station((i*length/61+58)%length);
        const [x,,z]=at(p,-inland*between(48,191),0);
        if (id===9) {
          if (clear(x,z,47)) windmill(x,z);
        } else if (clear(x,z,14)) yacht(x,z);
      }
      if (!cliff) {
        for (let i=6;i<count-5;i+=9) {
          const p=road[i];
          if (sin(i*.033)<-.27) continue;
          for (const sign of sides) {
            const x=sign*(radius+2.02);
            box(p,x,.21,0,[1.5,.48,1.5],white);
            palm(at(p,x,.44),between(7.6,13.2));
          }
        }
      }
    }

    function downtown() {
      const walls = night ? ['#19254a','#344261','#29264e','#272b40','#414377'] :
        ['#405582','#526d91','#66778f','#7e7da1','#69598a','#304265'];
      const trim = [['#ff8241','#ff5641','#ffe2b2'],['#43e5ff','#ff438d','#496dff'],
        ['#35efc2','#ffcc6d','#b6eb8a'],['#ac62ff','#ff549f','#ffcd6e']][variant];
      const occupied=[];
      function tower(x,z,w,d,h,yaw) {
        const r=hypot(w,d)*.5, body=pick(walls), neon=pick(trim), top=sea+h;
        if (!clear(x,z,r+2)) return;
        // Prevent nearby buildings from obscuring each other's detailing.
        for (const b of occupied) if ((b.x-x)**2+(b.z-z)**2 < (.81*(b.r+r))**2) return;
        occupied.push({x,z,r});
        const shape = (y,a,b,c,color,m=0) => mesh.box([x,y,z],[a,b,c],color,m,yaw);
        shape(sea+.8,w+3,2.3,d+3,metal);
        shape(sea+h/2,w,h,d,body,facade);
        shape(top+.38,w+.5,.76,d+.5,ink);
        shape(top-1.02,w+.3,.46,d+.3,neon,glow);
        if (id===10 && random()<.46) {
          for (let i=0;i<4;i++) {
            const k=.86-i*.17;
            shape(top+3+i*5,w*k,5,d*k,body,facade);
            shape(top+5.5+i*5,w*(k+.13),.79,d*(k+.13),neon,glow);
          }
        } else {
          shape(top+h*.035,w*.72,h*.07,d*.72,body,facade);
          if (random()<.48) {
            shape(top+h*.125,.56,h*.18,.56,metal);
            shape(top+h*.218,.83,.83,.83,'#ff394a',glow);
          }
        }
        if (random()<.62) for (const sign of sides) {
          const a=sign*w*.47, b=d*.5+.11;
          mesh.box([x+a*cos(yaw)-b*sin(yaw),sea+h*.55,z+a*sin(yaw)+b*cos(yaw)],
            [.48,h*.75,.26],neon,glow,yaw);
        }
      }
      for (let i=0;i<count;i+=10) {
        const p=road[i];
        for (const s of sides) {
          const offshore=id===0 && s<0;
          if (offshore && random()<.74) continue;
          const [x,,z]=at(p,s*(radius+(offshore ? between(92,214) : between(23,48))),0);
          tower(x,z,between(15,29),between(14,28),between(27,87),p.heading);
        }
      }
      for (let i=0;i<670;i++) {
        const p=station(random()*length);
        const s=pick(sides);
        const d=id===0 && s<0 ? between(214,365) : between(76,246);
        const [x,,z]=at(p,s*d,0);
        tower(x,z,between(23,47),between(19,54),between(47,166),0);
      }
      if (id===0) {
        for (let i=5;i<count-4;i+=9) {
          const p=road[i], x=radius+1.93;
          box(p,x,.27,0,[1.5,.55,1.5],white);
          palm(at(p,x,.54),between(9,15));
          const [u,,v]=at(p,-between(37,83),0);
          yacht(u,v);
        }
        // Harbour observation tower with a glowing panoramic deck.
        const deck=h=>[-65,sea+h,-174];
        mesh.cylinder(deck(0),deck(85),4.5,metal,0,9,2.1);
        mesh.cylinder(deck(85),deck(91),4,ink,0,20,14);
        mesh.cylinder(deck(91),deck(98),14,'#6684ae',2,20,13);
        mesh.cylinder(deck(98),deck(99),13,accent,glow,20,12.5);
        mesh.cylinder(deck(99),deck(112),12.5,white,0,20,1.2);
        mesh.cylinder(deck(112),deck(143),1.2,metal,0,8,.3);
      } else {
        const x0=minX-800,x1=maxX+800,z0=minZ-800,z1=maxZ+800;
        mesh.quad([x0,sea,z0],[x1,sea,z0],[x1,sea,z1],[x0,sea,z1],ink);
        // Reflective, illuminated skywalks across the boulevard.
        for (let d=97;d<length;d+=id===15 ? 135 : 289) {
          const p=station(d);
          for (const s of sides) {
            box(p,s*(radius+5),2,0,[2.35,32,3.4],metal);
            box(p,s*(radius+5),5,-1.75,[.42,14,.15],accent,glow);
          }
          box(p,0,15,0,[width+13,4.7,4.15],ink);
          for (const y of [12.7,17.3]) box(p,0,y,0,[width+14,.33,4.61],accent,glow);
          for (let i=-8;i<=8;i++) box(p,i*1.56,15,-2.12,[1.36,3.42,.13],'#657a9b',2);
        }
      }
    }

    function orbit() {
      const rock=['#414878','#744f85','#94403f','#246575'][variant];
      function ring(p,r,slant) {
        const n=id===17 ? 8 : 28;
        const pt=(i,dr,f) => {
          const t=tau*i/n, x=(r+dr)*cos(t);
          return at(p,x,3+(r+dr)*sin(t),f+slant*x);
        };
        for (let i=0;i<n;i++) {
          const j=i+1;
          mesh.quad(pt(i,0,-1),pt(j,0,-1),pt(j,2,-1),pt(i,2,-1),i%4 ? metal : white);
          mesh.quad(pt(i,0,1),pt(j,0,1),pt(j,2,1),pt(i,2,1),ink);
          mesh.quad(pt(i,2,1),pt(j,2,1),pt(j,2,-1),pt(i,2,-1),metal);
          mesh.quad(pt(i,0,1),pt(j,0,1),pt(j,0,-1),pt(i,0,-1),accent,glow);
          mesh.quad(pt(i,.26,-1.06),pt(j,.26,-1.06),pt(j,.61,-1.06),pt(i,.61,-1.06),accent,glow);
        }
      }
      for (let s=69; s<length-65;s+=id===17 ? 92 : 171) {
        ring(station(s),radius+4,id===7 ? .47 : 0);
        if (id===7) ring(station(s+19),radius+5,-.47);
      }
      for (let i=0;i<count;i+=7) {
        const p=road[i];
        for (const side of sides) {
          const x=side*(radius+1.25);
          box(p,x,0,0,[.75,5.4,.82],metal);
          box(p,x,2.11,0,[.82,.91,.92],accent,glow);
        }
      }
      for (let i=0;i<426;i++) {
        const p=station(random()*length);
        const [x,y,z]=at(p,pick(sides)*between(35,286),between(-95,125));
        const r=between(3,26);
        if (!clear(x,z,r)) continue;
        const h=r*between(1.29,2.2);
        crag(x,y,z,r,h,[[0,.38],[.37,1,ink],[.48,.92,id===12 ? '#fc5937' : metal],[.76,.66,rock]],rock,6);
      }
      // Relay satellites have paired photovoltaic wings and a radio mast.
      for (let i=0;i<27;i++) {
        const p=station(i*length/27);
        const u=pick(sides)*between(62,179), h=between(28,63);
        box(p,u,h,0,[6.4,10,7],white);
        box(p,u,h+8,0,[.61,8,.61],metal);
        box(p,u,h+12,0,[1.23,1.23,1.23],accent,glow);
        box(p,u,h,0,[42,1.25,1.25],metal);
        for (const side of sides) for (let j=0;j<4;j++) {
          const x=u+side*(7+j*4.56);
          box(p,x,h,0,[4.26,8.2,.43],'#464a92',2);
          box(p,x,h+4.1,0,[4.26,.37,.54],accent,glow);
        }
      }
    }

    ribbon();
    startLine();
    markers();
    if (ocean) water();
    if (city) downtown();
    if (forest || desert || coast) mountains();
    if (forest) forestGrove(land());
    if (desert) badlands(land());
    if (coast) seaside();
    if (space) orbit();
    return mesh;
  }

  globalThis.Racer = Object.assign(globalThis.Racer || {}, {buildWorld, themeFor});
})();
