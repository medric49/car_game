(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  if(typeof module!=='undefined' && module.exports) require('./aftermath.js');
  const tau = Math.PI * 2;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const mix = (a,b,t) => a + (b-a)*t;
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function unit(v) {
    const f = 1/(Math.hypot(...v) || 1);
    return [v[0]*f,v[1]*f,v[2]*f];
  }
  const palette = new Map();
  function rgb(c) {
    if (typeof c !== 'string') return c;
    if (!palette.has(c)) {
      const n = parseInt(c.slice(1),16);
      palette.set(c, [(n>>16)/255, ((n>>8)&255)/255, (n&255)/255]);
    }
    return palette.get(c);
  }

  // Packed position, normal (or panel UV and index), colour, material.
  class Mesh {
    constructor() {
      this.data = new Float32Array(40960);
      this.count = 0;
    }
    vertex(p,n,c,m) {
      let i = this.count++ * 10;
      if (i+10>this.data.length) {
        const bigger = new Float32Array(this.data.length * 2);
        bigger.set(this.data);
        this.data = bigger;
      }
      const d=this.data;
      d[i++]=p[0]; d[i++]=p[1]; d[i++]=p[2];
      d[i++]=n[0]; d[i++]=n[1]; d[i++]=n[2];
      d[i++]=c[0]; d[i++]=c[1]; d[i++]=c[2]; d[i]=m;
    }
    tri(a,b,c,color,m=0) {
      const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
      const u=c[0]-a[0], v=c[1]-a[1], w=c[2]-a[2];
      const nx=y*w-z*v, ny=z*u-x*w, nz=x*v-y*u;
      const length=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
      const n=[nx/length,ny/length,nz/length], col=rgb(color);
      this.vertex(a,n,col,m); this.vertex(b,n,col,m); this.vertex(c,n,col,m);
      return this;
    }
    quad(a,b,c,d,color,m=0) {
      this.tri(a,b,c,color,m); this.tri(a,c,d,color,m);
      return this;
    }
    panel(a,b,c,d,color,m,index=0) {
      const col=rgb(color);
      const u=[0,0,index], v=[1,0,index], w=[1,1,index], s=[0,1,index];
      this.vertex(a,u,col,m); this.vertex(b,v,col,m); this.vertex(c,w,col,m);
      this.vertex(a,u,col,m); this.vertex(c,w,col,m); this.vertex(d,s,col,m);
    }
    box(center,size,color,m=0,yaw=0) {
      const [x,y,z]=center, [w,h,l]=size.map(v=>v*.5);
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const p=(u,v,t)=>[x+c*u-s*t,y+v,z+s*u+c*t];
      const lower=[p(w,-h,l),p(w,-h,-l),p(-w,-h,-l),p(-w,-h,l)];
      const upper=lower.map(([x,y,z])=>[x,y+2*h,z]);
      this.quad(...lower,color,m).quad(...upper,color,m);
      for (let i=0;i<4;i++) {
        const j=(i+1)%4;
        this.quad(lower[i],lower[j],upper[j],upper[i],color,m);
      }
      return this;
    }
    cylinder(a,b,r,color,m=0,sides=10,r2=r) {
      const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0]));
      const v=cross(axis,u);
      const point=(p,r,t)=>p.map((x,k)=>x+r*(Math.cos(t)*u[k]+Math.sin(t)*v[k]));
      let p=point(a,r,0),q=point(b,r2,0);
      for(let i=1;i<=sides;i++){
        const t=i*tau/sides,n=point(a,r,t),e=point(b,r2,t);
        this.tri(a,p,n,color,m).tri(b,e,q,color,m).quad(n,p,q,e,color,m);
        p=n; q=e;
      }
      return this;
    }
  }

  const vertex = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec3 color;
  layout(location=3) in float material;
  uniform vec3 eye;
  uniform mat3 basis;
  uniform vec2 aperture;
  uniform vec3 netPoint,netAxis,netMotion;
  uniform bool shadow;
  out vec3 P,N,C;
  flat out int M;
  void main(){
    N=normal;
    C=color;
    M=int(material+.5);
    P=position;
    if(M==6 && netMotion.y>0.){
      // Stay attached to the frame. A short transverse wave travels away
      // from the pocket under the ball as the surrounding cords take load.
      vec2 edge=min(N.xy,1.-N.xy)*C.xy;
      float loose=clamp(min(edge.x,edge.y),0.,1.);
      float r=length(P-netPoint);
      float wave=r-8.*netMotion.y;
      float ripple=.085*netMotion.z*sin(6.*wave)*exp(-3.*wave*wave-.92*r);
      P+=netAxis*loose*(netMotion.x*exp(-2.2*r*r)+ripple*min(1.,2.*r));
    }
    if(M==9) {
      P=basis*vec3(position.xy*aperture,-1.);
      gl_Position=vec4(position.xy,1.,1.);
      return;
    }
    if(shadow){
      M=10;
      P.xz+=P.y*vec2(.53,.34);
      P.y=.012;
    }
    vec3 v=transpose(basis)*(P-eye);
    gl_Position=vec4(v.xy/aperture,-1.0008*v.z-.240096,-v.z);
  }`;
  const fragment = `#version 300 es
  precision highp float;
  precision highp int;
  in vec3 P,N,C;
  flat in int M;
  uniform vec3 eye,homeColor,awayColor;
  uniform float clockTime;
  out vec4 frag;
  float hash(vec2 p){
    vec3 r=fract(vec3(p.xyx)*vec3(.1271,.1031,.1112));
    r+=dot(r,r.zyx+19.19);
    return fract((r.x+r.y)*r.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  // The 12cm lines, spot, quadrant and penalty arc use ground coordinates.
  float markings(vec2 p){
    vec2 a=abs(p), side=a-vec2(52.44,33.94);
    float d=min(a.x,abs(max(side.x,side.y)));
    vec2 q=vec2(52.5-a.x,a.y);
    float penalty=max(q.x-16.44,q.y-20.10);
    float area=max(q.x-5.44,q.y-9.10);
    d=min(d,min(abs(penalty),abs(area)));
    float radius=length(a), r=length(q-vec2(11.,0.));
    d=min(d,abs(radius-9.15));
    d=min(d,min(r,radius)-.065);
    d=min(d,max(abs(r-9.15),16.44-q.x));
    d=min(d,abs(length(a-vec2(52.5,34.))-1.));
    return max(d,max(side.x,side.y));
  }
  vec3 grass(vec2 p){
    vec2 a=abs(p);
    float scale=length(fwidth(p))*.35;
    float stripe=smoothstep(-.075,.075,cos(p.x*.5984));
    float crossCut=smoothstep(-.05,.05,sin(p.y*.65));
    float wear=noise(p*.46);
    float pattern=noise(p*3.4)-.5;
    float textureGrain=hash(floor(p*vec2(55.,78.)))-.5;
    float variation=.96+.085*stripe+.029*crossCut+.032*pattern+.038*wear+
        textureGrain*mix(.047,.165,1.-smoothstep(.012,.07,scale));
    vec3 lawn=mix(vec3(.17,.426,.209),vec3(.31,.558,.229),.38+.20*noise(p*.15)+.2*stripe);
    vec3 c=lawn*variation;
    float boxWear=1.-smoothstep(0.,1.,length((a-vec2(51.,0.))/vec2(4.,5.)));
    c=mix(c,vec3(.56,.49,.28),boxWear*wear*.67);
    float outside=smoothstep(34.3,37.2,max(a.y,a.x-18.5));
    c*=1.-.26*outside;
    float footprint=max(scale,.006);
    float paint=1.-smoothstep(.06-footprint,.06+footprint,markings(p));
    c=mix(c,vec3(.944,.971,.867)+textureGrain*.054,paint*min(1.,.092/footprint));
    // Long shadows from crossbars and the four white uprights.
    vec2 goal=vec2(abs(p.x-1.29)-52.5,p.y-.84);
    float g=max(abs(goal.x),abs(goal.y)-3.66);
    vec2 base=vec2(p.x-sign(p.x)*52.5,p.y-sign(p.y)*3.66);
    vec2 light=vec2(1.29,.84);
    g=min(g,length(base-light*clamp(dot(base,light)/dot(light,light),0.,1.)));
    c*=.61+.39*smoothstep(.035,.12+scale,g);
    return c;
  }
  vec3 spectators(vec2 uv,float section) {
    vec2 seat=uv*C.xy;
    seat.x+=step(.5,fract(floor(seat.y)*.5))*.5;
    vec2 cell=floor(seat)+section*71.0;
    vec2 st=fract(seat)-.5;
    float choice=hash(cell);
    float seed=hash(cell.yx+36.);
    float wave=sin(5.*clockTime+seed*9.+section)*.08;
    // Fans, jerseys, arms and scarves in team colours.
    vec3 team= P.x<-15.?homeColor:(P.x>15.?awayColor:(P.z<0.?homeColor:awayColor));
    vec3 shirt=choice<.11?vec3(.8,.84,.91):(choice<.47?vec3(.17,.22,.31):team);
    vec3 c=vec3(.091,.121,.18);
    st.y+=wave*step(.5,seed);
    st.x+=wave*.6;
    if(abs(st.x)<.39-.15*smoothstep(-.12,.08,st.y)&&st.y<.04)c=shirt;
    if(length((st-vec2(0.,.154))*vec2(.77,1.))<.157){
      c=mix(vec3(.44,.25,.19),vec3(1.,.76,.55),seed);
      if(st.y>.21+seed*.062)c*=.22;
    }
    if(seed>.86 && abs(st.y-.38)<.065) c=choice>.45?vec3(.91,.93,.98):team;
    float aisle=min(uv.x,1.-uv.x);
    if(aisle<.032) c=vec3(.27,.31,.39)*(.8+.3*step(.84,fract(seat.y)));
    if(aisle<.004) c=vec3(.63,.73,.81);
    return c*(.57+.29*seed)*(.92-.4*uv.y);
  }
  void main(){
    if(M==9){
      vec3 d=normalize(P);
      vec2 cloud=d.xz/(.16+max(.0,d.y));
      float vapor=noise(cloud*3.)*.54+noise(cloud*9.)*.28+noise(cloud*18.)*.18;
      vec3 sky=mix(vec3(.99,.62,.43),vec3(.21,.32,.61),smoothstep(-.07,.27,d.y));
      sky=mix(sky,vec3(.031,.081,.2),smoothstep(.18,.72,d.y));
      sky+=vec3(.47,.31,.31)*smoothstep(.49,.81,vapor)*exp(-2.9*d.y);
      frag=vec4(sky,1.);
      return;
    }
    vec3 c=C;
    float alpha=1.;
    float distanceToEye=length(P-eye);
    if(M==4||M==10) {
      c=grass(P.xz);
      if(M==10)c*=vec3(.54,.59,.68);
    }else if(M==5){
      c=spectators(N.xy,N.z);
    }else if(M==6){
      // Fine goal cords soften at sub-pixel scale.
      vec2 uv=N.xy*C.xy;
      vec2 f=abs(fract(uv+.5)-.5);
      vec2 w=max(fwidth(uv)*.52,vec2(.005));
      vec2 bars=(1.-smoothstep(.015-w,.015+w,f))*min(vec2(1.),.038/w);
      c=vec3(.9,.94,1.);
      alpha=clamp(max(bars.x,bars.y),.025,.88);
    }else if(M==7) {
      vec2 grid=fract(N.xy*vec2(12.,3.));
      c=mix(vec3(.32,.43,.57),vec3(.985,1.,1.),step(.08,grid.x)*step(.09,grid.y));
    }else if(M==8){
      float radius=length((N.xy-.5)*vec2(1.,1.2));
      c=vec3(.76,.89,1.);
      alpha=.48*exp(-radius*6.5);
    }else if(M==11) {
      alpha=(1.-smoothstep(.18,.5,length(N.xy-.5)))*C.r;
      c=vec3(.014,.046,.045);
    }else if(M==12){
      c=C*(.94+.06*step(.37,fract(P.y*30.)));
    }else if(M!=3){
      vec3 v=normalize(eye-P),n=normalize(N);
      if(dot(n,v)<0.)n=-n;
      vec3 l=normalize(vec3(-.53,1.,-.34));
      float key=max(.0,dot(l,n));
      float rim=pow(1.-max(0.,dot(v,n)),3.);
      c=C*(vec3(.57,.63,.72)+.40*key+.16*(n.y+.35));
      c+=vec3(.17,.21,.25)*rim;
      if(M==1)c+=vec3(.09,.035,.01)*key;
      if(M==2)c+=vec3(.41)*pow(max(0.,dot(n,normalize(l+v))),24.);
    }
    c=mix(c,vec3(.40,.51,.68),smoothstep(22.,161.,distanceToEye)*.29);
    frag=vec4(c,alpha);
  }`;

  const white='#f1f6f9', steel='#a1b0c4', ink='#121d32', lime='#c4ff4b';
  const glyphs={
    A:'0e11111f111111', C:'0f10101010100f', D:'1e11111111111e', E:'1f10101e10101f',
    F:'1f10101e101010', G:'0f10101311110e', H:'1111111f111111', I:'0e04040404040e',
    K:'11121418141211', L:'1010101010101f', O:'0e11111111110e', P:'1e11111e101010',
    T:'1f040404040404', Y:'11110a04040404', 2:'1e01010e10101f', 7:'1f010204080808'
  };

  // Physical lettering on the perimeter LED panels, including the corners.
  function lettering(mesh,point,text,color,height=.58,width=.054) {
    const first=(1-width*(text.length-.16))*.5;
    for(let i=0;i<text.length;i++){
      if(text[i]===' ')continue;
      const glyph=glyphs[text[i]];
      for(let j=0;j<7;j++){
        const bits=parseInt(glyph.slice(j*2,j*2+2),16);
        for(let col=0;col<5;col++) {
          if(!(bits&(16>>col)))continue;
          const start=col;
          while(col<4&&(bits&(8>>col)))col++;
          const x=first+width*(i+start/6),x1=first+width*(i+(col+1)/6);
          const top=.5+height*(.5-j/7),bottom=top-height/7-.0006;
          mesh.quad(point(x,top),point(x1,top),point(x1,bottom),point(x,bottom),color,12);
        }
      }
    }
  }

  // One vertex per knot keeps the procedural cord texture attached as the
  // net flexes. Build these grids once with the rest of the static stadium.
  function netPanel(mesh,a,b,c,d,cords){
    const [cols,rows]=cords;
    function knot(i,j){
      const u=i/cols,v=j/rows;
      const p=a.map((x,k)=>mix(mix(x,b[k],u),mix(d[k],c[k],u),v));
      return [p,[u,v,0],cords,6];
    }
    let row=Array.from({length:cols+1},(_,i)=>knot(i,0));
    for(let j=1;j<=rows;j++){
      const next=row.map((_,i)=>knot(i,j));
      for(let i=0;i<cols;i++){
        mesh.vertex(...row[i]); mesh.vertex(...row[i+1]); mesh.vertex(...next[i+1]);
        mesh.vertex(...row[i]); mesh.vertex(...next[i+1]); mesh.vertex(...next[i]);
      }
      row=next;
    }
  }

  function stadium(){
    const mesh=new Mesh();
    // Tile the lawn to keep its near-plane clipping stable in low-angle shots.
    for(let x=-70;x<70;x+=2)for(let z=-50;z<50;z+=2){
      mesh.quad([x,0,z],[x+2,0,z],[x+2,0,z+2],[x,0,z+2],white,4);
    }
    mesh.tri([-1,-1,0],[3,-1,0],[-1,3,0],white,9);
    // Offset contours from a 92 by 54 metre rectangle form concentric tiers.
    const sections=[];
    for(let i=0;i<4;i++){
      const a=i*tau/4, x=i===0||i===3?46:-46,z=i<2?27:-27;
      for(let j=0;j<6;j++)sections.push([x,z,Math.cos(a+j*tau/24),Math.sin(a+j*tau/24)]);
      const n=i%2?6:10;
      for(let j=0;j<n;j++)sections.push([
        i%2?x:x*(1-2*j/n), i%2?z*(1-2*j/n):z, -Math.sin(a), Math.cos(a)
      ]);
    }
    for(let i=0;i<sections.length;i++){
      const a=sections[i],b=sections[(i+1)%sections.length];
      const curved=a[0]===b[0]&&a[1]===b[1];
      const at=(r,y,f)=>{
        const x=mix(a[0]+r*a[2],b[0]+r*b[2],f);
        const z=mix(a[1]+r*a[3],b[1]+r*b[3],f);
        return [x,y,z];
      };
      const span=(r,y,s,h,c,m=0)=>mesh.panel(at(r,y,0),at(r,y,1),at(s,h,1),at(s,h,0),c,m,i);
      const wall=(r,y,h,c,m=3)=>mesh.quad(at(r,y,0),at(r,y,1),at(r,h,1),at(r,h,0),c,m);
      const slope=(r,y,s,h,c,m=0)=>mesh.quad(at(r,y,0),at(r,y,1),at(s,h,1),at(s,h,0),c,m);
      const rail=(r,y,size,c)=>mesh.cylinder(at(r,y,0),at(r,y,1),size,c,0,5);

      // Two angled seating bowls separated by a band of private boxes.
      wall(15.5,0,2.3,'#1c2939');
      wall(15.42,1.88,2.14,'#344d6c');
      span(15.5,2.3,30,11.5,[curved?10:16,19,0],5);
      span(30.5,15.2,48.4,29,[curved?17:16,24,0],5);
      wall(30,11.5,15.2,ink);
      wall(29.97,11.5,11.9,'#324861');
      wall(29.97,12.1,13.75,'#405874');
      wall(29.94,13.48,13.7,'#fff1b6');
      wall(29.94,14,15.13,i%4===0?'#98d137':'#183e8b');
      wall(29.9,15.12,15.28,'#e9f3ff');
      slope(29.9,15.28,30.6,15.22,steel);
      for(let j=0;j<5;j++){
        mesh.cylinder(at(29.86,12,j*.2),at(29.86,13.9,j*.2),.05,ink,0,4);
      }
      rail(15.5,2.6,.05,steel);
      if(i%4===2){
        // Access tunnels in the lower stands.
        const portal=(y,s)=>at(15.32+y*1.575,2.35+y,s);
        mesh.quad(portal(.85,.29),portal(.85,.71),portal(3.5,.71),portal(3.5,.29),'#090f21',3);
        mesh.quad(portal(3.29,.34),portal(3.29,.66),portal(3.4,.66),portal(3.4,.34),'#fff0aa',3);
      }
      // Suspended roof, truss teeth and floodlight panels.
      wall(48.4,29,34.7,'#142038');
      slope(49,34.7,18,29.6,i%3?'#26334b':'#1e2a40');
      mesh.cylinder(at(48.3,28,0),at(48.3,34.7,0),.26,'#101725',0,6);
      mesh.cylinder(at(48.3,29,0),at(18,29.4,0),.16,'#4d627f',0,6);
      mesh.cylinder(at(48.3,34,0),at(18,29.4,0),.18,'#5b718e',0,6);
      for(let r=22;r<48;r+=6)rail(r,29.4+(r-18)*.11,.09,'#3a4f70');
      wall(18,28.55,29.65,'#0d182a');
      wall(17.94,29.32,29.62,'#9cb1cd');
      wall(17.94,28.53,28.73,'#61c3ce');
      if(i%2===1){
        span(18,27,18,28.55,white,7);
      }
      // Advertising hoardings are outside the touchlines and goal lines.
      if(!(Math.abs(at(12.2,0,.5)[0])>58&&Math.abs(at(12.2,0,.5)[2])<5)){
        const dark=i%4===0||i%4===1;
        const panel=dark?ink:(i%2?'#2a2b7b':lime);
        wall(12.2,0,1.03,panel,12);
        wall(12.18,1.03,1.08,'#28364a');
        if(!curved){
          lettering(mesh,(u,v)=>at(12.15,.04+v,u),i%2?'PLAYDECK':'FLOODLIGHT 27',dark?lime:(i%2?white:ink),.61,i%2?.077:.062);
        }else{
          lettering(mesh,(u,v)=>at(12.15,.04+v,u),'27',dark?lime:(i%2?white:ink),.63,.21);
        }
      }
    }
    // Posts, frame, nets. Inner faces are 7.32 m apart and 2.44 m high.
    const nets=[];
    const {line,depth,roof,height,halfWidth}=F.goalNet;
    for(const side of [-1,1]){
      const x=side*line,back=x+side*depth,top=x+side*roof;
      for(const z of [-halfWidth,halfWidth]){
        mesh.cylinder([x,0,z],[x,2.5,z],.054,white,0,12);
        mesh.cylinder([x,.03,z],[back,.03,z],.035,white);
        mesh.cylinder([back,.02,z],[top,height,z],.025,steel);
        mesh.cylinder([x,2.49,z],[top,2.49,z],.021,white);
        nets.push([[x,0,z],[back,0,z],[top,height,z],[x,height,z],[14,18,0]]);
      }
      mesh.cylinder([x,2.494,-3.76],[x,2.494,3.76],.054,white,0,12);
      mesh.cylinder([back,.034,-3.72],[back,.034,3.72],.03,white);
      nets.push([[back,0,-halfWidth],[back,0,halfWidth],[top,height,halfWidth],[top,height,-halfWidth],[54,18,0]]);
      nets.push([[top,height,-halfWidth],[top,height,halfWidth],[x,height,halfWidth],[x,height,-halfWidth],[54,10,0]]);
      for(const edge of [-1,1]){
        const z=34*edge;
        mesh.cylinder([x,0,z],[x,1.57,z],.021,'#ffe662');
        mesh.quad([x,1.57,z],[x+.46,1.55,z+.09],[x+.46,1.27,z+.09],[x,1.3,z],'#fb5539',3);
      }
    }
    for(let i=1;i<sections.length;i+=2) {
      const [ax,az,u,v]=sections[i],[bx,bz,s,t]=sections[(i+1)%sections.length];
      const p=(f,h)=>[mix(ax+u*17.6,bx+s*17.6,f),h,mix(az+v*17.6,bz+t*17.6,f)];
      mesh.panel(p(-.64,21.6),p(1.64,21.6),p(1.64,34),p(-.64,34),white,8);
    }
    // Back-of-goal cameras need to see the players and ball through the net.
    mesh.netStart=mesh.count;
    for(const panel of nets)netPanel(mesh,...panel);
    return mesh;
  }

  function liveCamera(m,options,aspect) {
    const mode=options.camera || 'broadcast';
    // Keep the chosen mount through the strike. Pan toward the ball instead of
    // jumping to the midfield camera the moment the taker makes contact.
    if(options.strike && (mode==='end'||mode==='close')) {
      const r=options.strike;
      const base=liveCamera({phase:'restart',restart:r,ball:r,dir:t=>m.dir(t)},{camera:mode},aspect);
      const distance=Math.hypot(m.ball.x-r.x,m.ball.z-r.z);
      const amount=clamp(distance/9,0,1);
      const ball=[m.ball.x,m.ball.y,m.ball.z];
      base.target=base.target.map((v,i)=>mix(v,ball[i],amount));
      return base;
    }
    const b=m.ball || {x:0,z:0,y:.11};
    const r=m.phase==='restart'?m.restart:null;
    const dir=m.dir ? m.dir(r?.team ?? 0) : 1;
    const t=options.time ?? m.time;
    const narrow=clamp((1.36-aspect)*1.14,0,1);
    let eye,target,fov;
    const x=clamp(b.x,-52.5,52.5), z=clamp(b.z,-34,34);
    const h=clamp(b.y*.38,.43,3.6);
    const g=m.keeper?.player;
    if(g && m.keeper.locked && !r && (m.phase==='play'||m.scene) && !m.penalty){
      // Keep both gloves in view even while a teammate carries the ball upfield.
      // Face up the pitch so left/right dives correspond to the screen.
      const base=mode==='wide'?24:mode==='end'?17:mode==='close'?9:13;
      const forward=dir*(x-g.x);
      const lead=clamp(forward*.35,0,6);
      fov=52+narrow*15;
      // Fit the keeper and a wide cross into the horizontal field of view.
      // Translate sideways instead of rotating the stick axes around the keeper.
      const span=Math.tan(fov*Math.PI/360)*aspect;
      const range=Math.max(base,Math.abs(z-g.z)/span*.53-forward*.3,-forward*2.4);
      const center=g.z+(z-g.z)*range/(2*range+forward*.72);
      eye=[g.x-dir*range,range*.67+2,center];
      target=[g.x+dir*lead,.55,center];
    }else if(g && !r && ['move','rush'].includes(m.keeper.mode) && mode!=='menu'){
      // Temporary commands need context at both ends, including the outfielder.
      const span=Math.hypot(x-g.x,z-g.z);
      const distance=Math.max(29,span*.73/Math.min(1,aspect));
      target=[(x+g.x)*.5,.4,(z+g.z)*.5];
      eye=[target[0],distance,target[2]+distance*.8];
      fov=50;
    }else if(mode==='menu'){
      eye=[-43+5*Math.sin(t*.092),9.2+3*Math.cos(.11*t),30];
      target=[10,4.8,-5+5*Math.cos(.092*t)];
      fov=51;
    }else if(mode==='close'||mode==='end'){
      const close=mode==='close';
      let dx=dir,dz=0;
      if(r) {
        if(r.kind==='corner'){dx=-dir*.32; dz=-Math.sign(z);}
        else if(r.kind==='throw'){dx=dir*.57; dz=-Math.sign(z);}
        else if(r.kind!=='kickoff'){
          // Match the approach in setPositions. Longer restarts face upfield.
          const range=Math.hypot(dir*52.5-x,z);
          if(range>0 && range<38) {dx=dir*52.5-x; dz=-z;}
        }
      }else if(close){
        dx=dir*Math.max(14,52.5-dir*x);
        dz=-z;
      }
      const n=Math.hypot(dx,dz); dx/=n; dz/=n;
      const penalty=r?.kind==='penalty';
      const deadBall=!!r && (r.kind==='free'||r.kind==='indirect'||penalty);
      // A low angle for shots and a higher, wider crossing view near the flags.
      // Film live play slightly over one shoulder so tackles and footwork
      // remain visible when the carrier is between the ball and camera.
      const live=close && !r;
      // Leave the run-up in shot, offset enough to see the ball past the taker.
      const behind=live ? 8.5+1.7*narrow : close ? (penalty?9.25:deadBall?10.2:11.8) : 24;
      let high=live ? 5.25+narrow : close ? (penalty?2.25:deadBall?3.05:7.7) : 17;
      const ahead=live ? 3.35 : close && deadBall ? 3.8 : 6;
      let offset=live ? 2.35-1.7*narrow : close&&deadBall?2.4-1.1*narrow:0;
      if(close && r?.kind==='goalKick')offset=-dir*Math.sign(z)*3.2;
      if(close && r?.kind==='corner') {
        // Look over the advertising boards at the taker's feet.
        high=9.3;
        offset=-dir*Math.sign(z)*5.1;
      }
      eye=[x-dx*behind-dz*offset,high+h*.5,z-dz*behind+dx*offset];
      target=[x+dx*ahead,h+.21,z+dz*ahead];
      fov=(live ? 48 : close ? (penalty?39:deadBall?43:51) : 45) + narrow*21;
      if(penalty && close)fov=Math.max(fov,Math.atan(.285/aspect)*360/Math.PI);
      // Stay above the boards when looking inward from very near a boundary.
      if(Math.abs(eye[0])>57 || Math.abs(eye[2])>39)eye[1]=Math.max(eye[1],behind*.66);
    }else{
      const wide=mode==='wide';
      const scale=(wide?1.36:1)*(1+.12*narrow);
      const side=clamp(x*.17,-7.5,7.5);
      const nearLine=clamp((Math.abs(z)-19)/15,0,1);
      const centerX=x*(1-(wide?.17:.115)*(1-.2*narrow));
      const centerZ=z-nearLine*Math.sign(z)*3.2;
      eye=[centerX-side,scale*(21+nearLine*3.1),centerZ+scale*24];
      target=[centerX,h,centerZ];
      fov=39+22*narrow;
    }
    return {eye,target,fov};
  }

  // Hold the last live mount, including the tracking lag of a fast shot.
  // A pan and optical zoom never move the camera through the net or the stands.
  function cameraFor(m,options,aspect,shot) {
    const camera=shot?.camera || liveCamera(m,options,aspect);
    const scene=m.scene;
    if(!scene || !scene.elapsed)return camera;
    const origin=shot?.origin || m.ball;
    const {eye,target,fov}=camera;
    const {kind,offender,victim,elapsed,duration}=scene;
    const goal=kind==='goal';
    const a=m.players?.[victim], b=m.players?.[offender];
    const contact=a || b;
    const aperture=Math.tan(fov*Math.PI/360);
    const range=Math.hypot(origin.x-eye[0],origin.y-eye[1],origin.z-eye[2]);
    // Keep the line crossing in view, even if the ball flies into the stands.
    let focus=[origin.x,Math.max(.72,origin.y*.8),origin.z];
    if(goal) {
      // Show the goalmouth. On a tight portrait shot favour the part of the
      // net where the ball landed instead of cutting the ball out of frame.
      const tight=clamp(1-range*aperture*aspect/5,.12,.85);
      focus=[52.85*Math.sign(origin.x),1.06,m.ball.z*tight];
    }else if(contact) {
      // Follow both players. Ease back to the ball's original position for
      // a recalled advantage that leaves the challenge behind the camera.
      const other=b || contact;
      const x=mix(contact.x,other.x,.44), z=mix(contact.z,other.z,.44);
      const weight=clamp((10-Math.hypot(x-origin.x,z-origin.z))/6,0,1);
      focus=[mix(origin.x,x,weight),mix(focus[1],.81,weight),mix(origin.z,z,weight)];
    }
    // Interpolate directions at equal depth, so a distant goal viewed from
    // a locked keeper camera doesn't whip past the centre in the first frames.
    const axis=sub(target,eye), aim=sub(focus,eye);
    const depth=dot(axis,aim);
    const angle=Math.acos(clamp(depth/(Math.hypot(...axis)*Math.hypot(...aim)),-1,1));
    if(angle>Math.PI/3)return camera;
    const smooth=t=>t*t*(3-2*t);
    const t=Math.min(1,elapsed/clamp(2.2*angle,.54,duration));
    // Carry the pan into the net as the ball crosses, then ease to a stop.
    const pan=goal ? 1-(1-t)**2 : smooth(t);
    const zoom=smooth(clamp(elapsed/duration,0,1));
    const scale=dot(axis,axis)/depth;
    const center=target.map((v,i)=>mix(v,eye[i]+aim[i]*scale,pan));
    // Leave headroom for the crossbar or both players in a challenge. Limit
    // the zoom on short stoppages and on the already low, close angles.
    const size=goal ? Math.max(4.8,4.5/aspect) :
      contact ? Math.max(3.8,2.3/aspect) : Math.max(6,3.2/aspect);
    const factor=clamp(size/(range*aperture),goal?.42:contact?.53:.76,.94);
    return {eye,target:center,fov:Math.atan(aperture*factor**zoom)*360/Math.PI};
  }

  function projection(camera,w,h){
    const {eye,target,fov}=camera;
    const back=unit(sub(eye,target)),right=unit(cross([0,1,0],back)),up=cross(back,right);
    const aperture=Math.tan(fov*Math.PI/360);
    const span=aperture*w/h;
    function screen(x,y,z) {
      const v=sub([x,y,z],eye), d=-dot(v,back);
      if(d<.12)return null;
      return [w*.5*(1+dot(v,right)/(d*span)),h*.5*(1-dot(v,up)/(d*aperture))];
    }
    return {eye, right, up, back, matrix:[...right,...up,...back],aperture:[span,aperture],screen};
  }

  function ring(mesh,x,y,z,r,width,color,segments=28) {
    let a=[x+r,y,z],b=[x+r-width,y,z];
    for(let i=1;i<=segments;i++){
      const angle=i*tau/segments,dx=Math.cos(angle),dz=Math.sin(angle);
      const c=[x+r*dx,y,z+r*dz], d=[x+(r-width)*dx,y,z+(r-width)*dz];
      mesh.quad(a,c,d,b,color,3);
      a=c; b=d;
    }
  }
  function contact(mesh,x,z,r,strength) {
    mesh.panel([x-r,.022,z-r],[x+r,.022,z-r],[x+r,.022,z+r],[x-r,.022,z+r],[strength,0,0],11);
  }
  function indicators(mesh,m,v,options){
    if(!m.ball||m.scene||options.camera==='menu'||options.clean||options.hideIndicators)return;
    const b=m.ball,player=m.players[m.selected];
    if(player&&!player.red&&m.phase!=='goal'&&m.phase!=='fulltime'){
      ring(mesh,player.x,.034,player.z,.69,.057,lime);
      const s=clamp(Math.hypot(player.x-v.eye[0],player.z-v.eye[2])*.009,.15,.45);
      const tip=[player.x,2.12+.045*Math.sin(m.time*4),player.z];
      const point=(dx,dy)=>tip.map((p,k)=>p+s*(dx*v.right[k]+dy*v.up[k]));
      mesh.tri(point(-.87,1.14),point(.87,1.14),point(0,-.12),ink,3);
      mesh.tri(point(-.76,1.06),point(0,.005),point(.76,1.06),lime,3);
    }
    if(b.y>.76 && b.owner===null)ring(mesh,b.x,.034,b.z,.34,.05,white);
    const restart=m.phase==='restart'&&m.restart?.team===0?m.restart:null;
    const power=clamp(options.power||0,0,1);
    if(!restart && !(power>0&&b.owner===m.selected))return;
    const dx=options.aimX||0,dz=options.aimZ||0,n=Math.hypot(dx,dz);
    if(n<.001)return;
    const shot=restart && ['penalty','free','indirect'].includes(restart.kind);
    const length=shot?Math.min(30,Math.max(2,(52.5-m.dir(0)*b.x)/Math.max(.1,m.dir(0)*dx/n))):5+power*12;
    const dots=Math.ceil(length/.6);
    for(let i=1;i<=dots;i++){
      const f=i/dots,x=b.x+dx*length*f/n,z=b.z+dz*length*f/n;
      if(Math.abs(x)>52.8||Math.abs(z)>34)break;
      const y=shot?mix(b.y,.12+2.48*(options.lift??.45),f)+4*f*(1-f)*Math.min(2.8,length*length*.002):.05;
      if(shot){
        const p=(u,w)=>[x,y,z].map((c,j)=>c+v.up[j]*u+v.right[j]*w);
        const r=i===dots?.13:.043;
        mesh.quad(p(-r,0),p(0,r),p(r,0),p(0,-r),i/dots<=power?lime:white,3);
      }else ring(mesh,x,y,z,.079,.066,i/dots<=power?lime:white,7);
    }
  }

  function program(gl) {
    const result=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(result,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(result);
    if(!gl.getProgramParameter(result,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(result));
    return result;
  }

  function makeBuffer(gl,mesh){
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(let i=0;i<4;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12);
    }
    if(mesh)gl.bufferData(gl.ARRAY_BUFFER,mesh.data.subarray(0,mesh.count*10),gl.STATIC_DRAW);
    return {vao,buffer,count:mesh?.count||0,netStart:mesh?.netStart};
  }

  class Renderer {
    constructor(canvas) {
      const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
      if(!gl)throw new Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.');
      this.gl=gl;
      this.canvas=canvas;
      this.program=program(gl);
      this.loc={};
      for(const name of ['basis','eye','aperture','shadow','clockTime','homeColor','awayColor','netPoint','netAxis','netMotion']){
        this.loc[name]=gl.getUniformLocation(this.program,name);
      }
      this.arena=makeBuffer(gl,stadium());
      this.dynamic=makeBuffer(gl);
      this.mesh=new Mesh();
      this.basis={x:0,z:-1};
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    }
    screen(x,y,z) {
      return this.view?.screen(x,y,z) || null;
    }
    draw(m,options={}) {
      const {gl,canvas,loc,mesh}=this;
      const width=canvas.clientWidth||globalThis.innerWidth||1280;
      const height=canvas.clientHeight||globalThis.innerHeight||720;
      const ratio=Math.min(globalThis.devicePixelRatio||1,1.75,2200/width,1440/height);
      const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
      if(canvas.width!==w||canvas.height!==h){ canvas.width=w;canvas.height=h; }
      const aspect=width/height;
      if(!m.scene)this.shot=null;
      else if(this.shot?.scene!==m.scene) {
        const live=this.previousPhase==='play'||this.previousPhase==='restart';
        this.shot={scene:m.scene,origin:{...m.ball},
          camera:live ? this.previous : liveCamera(m,options,aspect)};
      }
      const camera=cameraFor(m,options,aspect,this.shot);
      // Smooth the tracking mount without interpolating across camera cuts.
      const dt=m.time-(this.previousTime||0);
      const mount=options.camera+(m.keeper?.locked?'Keeper':'');
      if(!m.scene && this.previous && this.previousMode===mount && this.previousPhase===m.phase &&
        this.match===m && dt>=0 && dt<.25 && m.phase==='play'){
        // Catch up before a fast shot leaves the frame on a portrait screen.
        const b=m.ball;
        const edge=clamp(Math.max(Math.abs(b.x)-44.5,Math.abs(b.z)-26)/8,0,1);
        const speed=Math.hypot(b.vx||0,b.vz||0);
        const rate=(options.camera==='close'?12:7)+edge*Math.max(0,speed-9)*1.6;
        const amount=1-Math.exp(-dt*rate);
        for(const key of ['eye','target'])for(let i=0;i<3;i++){
          camera[key][i]=mix(this.previous[key][i],camera[key][i],amount);
        }
      }
      this.previous=camera;
      this.match=m;
      this.previousTime=m.time;
      this.previousMode=mount;
      this.previousPhase=m.phase;
      const v=this.view=projection(camera,width,height);
      this.basis={x:v.right[2],z:-v.right[0]};
      gl.viewport(0,0,w,h);
      gl.clearColor(.09,.15,.31,1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.program);
      gl.uniform3fv(loc.eye,v.eye);
      gl.uniform3fv(loc.homeColor,rgb(m.kits[0].primary));
      gl.uniform3fv(loc.awayColor,rgb(m.kits[1].primary));
      gl.uniform3fv(loc.netMotion,m.net?.motion||[0,0,0]);
      if(m.net){
        gl.uniform3fv(loc.netPoint,m.net.point);
        gl.uniform3fv(loc.netAxis,m.net.axis);
      }
      gl.uniformMatrix3fv(loc.basis,false,v.matrix);
      gl.uniform2fv(loc.aperture,v.aperture);
      gl.uniform1f(loc.clockTime,options.time??m.time);
      gl.uniform1i(loc.shadow,0);
      gl.bindVertexArray(this.arena.vao);
      gl.drawArrays(gl.TRIANGLES,0,m.ball?this.arena.netStart:this.arena.count);
      if(!m.ball)return;
      mesh.count=0;
      for(const p of m.players){
        if(p.red)continue;
        const pixel=v.screen(p.x,1,p.z);
        if(!pixel||pixel[0]<-100||pixel[0]>width+100||pixel[1]<-110||pixel[1]>height+110)continue;
        const depth=Math.hypot(p.x-v.eye[0],v.eye[1]-1,p.z-v.eye[2]);
        F.drawPlayer(mesh,p,m.kits[p.team],m,depth<17?2:depth<41?1:0);
      }
      const b=m.ball;
      F.drawBall(mesh,b,m,options.camera==='close'?2:1);
      const figures=mesh.count;
      for(const p of m.players)if(!p.red)contact(mesh,p.x,p.z,.64,.55);
      contact(mesh,b.x,b.z,.23+b.y*.09,.62/(1+b.y));
      indicators(mesh,m,v,options);
      gl.bindVertexArray(this.dynamic.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.dynamic.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.data.subarray(0,mesh.count*10),gl.DYNAMIC_DRAW);
      gl.uniform1i(loc.shadow,1);
      gl.drawArrays(gl.TRIANGLES,0,figures);
      gl.uniform1i(loc.shadow,0);
      gl.drawArrays(gl.TRIANGLES,figures,mesh.count-figures);
      gl.drawArrays(gl.TRIANGLES,0,figures);
      gl.bindVertexArray(this.arena.vao);
      gl.drawArrays(gl.TRIANGLES,this.arena.netStart,this.arena.count-this.arena.netStart);
    }
    dispose(){
      const gl=this.gl;
      for(const {vao,buffer} of [this.dynamic,this.arena]){
        gl.deleteVertexArray(vao); gl.deleteBuffer(buffer);
      }
      gl.deleteProgram(this.program);
    }
  }

  Object.assign(F,{Renderer,Mesh,cameraFor,projection,stadium});
})();
