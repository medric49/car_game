(() => {
  'use strict';
  const {Mesh, modelMatrix, cameraBasis} = Racer;
  const header = `#version 300 es
    precision highp float;
    precision highp int;
    uniform vec3 eye, skyTop, horizon, fog, sun, light, ambient;
    uniform mat3 basis;
    uniform vec2 scaleXY, shift;
    uniform int mode;
    uniform bool night;
  `;
  const skyVertex = header + `
    out vec3 ray;
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      ray = basis * vec3((p - shift) * scaleXY, -1.);
      gl_Position = vec4(p, 1., 1.);
    }
  `;
  const common = `
    out vec4 frag;
    float hash(vec2 p) {
      vec3 a = fract(p.xyx * vec3(.1031,.103,.0973));
      a += dot(a, a.yzx + 33.33);
      return fract((a.x + a.y) * a.z);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float cloud(vec2 p) {
      return .51*noise(p)+.26*noise(p*2.1)+.15*noise(p*4.3)+.08*noise(p*9.5);
    }
    vec3 sky(vec3 r) {
      return mix(horizon,skyTop,smoothstep(-.03,.56,r.y));
    }
    float band(float d,float w) {return 1.-smoothstep(w,w+.003,abs(d));}
  `;
  const skyFragment = header + common + `
    in vec3 ray;
    // City across the water. Several layers of individually lit facades,
    // with a low marine haze in front of each more distant layer.
    vec3 skyline(vec2 uv, float seed, vec3 base, vec3 behind) {
      float col = floor(uv.x), x = fract(uv.x)-.5;
      float h = hash(vec2(col,seed));
      float height = .48 + 4.*h*h + .38*cos(col*3.);
      float side = abs(x)+step(height-.25,uv.y)*.08;
      float edge = max(side-.43,uv.y-height);
      if(h>.8) edge=min(edge,max(abs(x)-.023,uv.y-height-.64));
      if(edge>.003) return behind;
      vec2 win = uv*vec2(11.,16.);
      float on = hash(floor(win)+seed);
      vec3 wall = base*(.78+h*.34) + vec3(.22,.11,.08)*step(.22,x);
      wall += step(.32,fract(win.x))*step(.48,fract(win.y))*smoothstep(.63,.98,on)*
              mix(vec3(.36,.49,.73),vec3(1.,.6,.28),step(.58,h));
      wall += vec3(.98,.24,.05)*band(uv.y-height+.34,.018)*step(.68,h);
      return mix(wall,behind,smoothstep(-.012,.004,edge));
    }
    vec3 terrace(vec3 r) {
      vec2 uv=vec2(dot(r,basis[0]),r.y+.080);
      float h=uv.y, x=uv.x;
      vec3 c=mix(vec3(1.,.59,.34),vec3(.86,.46,.47),smoothstep(0.,.13,h));
      c=mix(c,vec3(.19,.27,.49),smoothstep(.05,.32,h));
      c=mix(c,vec3(.04,.075,.16),smoothstep(.24,.53,h));
      float dist=length(uv-vec2(.17,.098));
      c+=vec3(.62,.32,.12)*exp(-dist*9.);
      c+=vec3(.65,.68,.58)*(1.-smoothstep(.042,.043,dist));
      float vapor=cloud(uv*vec2(8.,45.)+2.);
      c=mix(c, vec3(.29,.23,.37)+vec3(.53,.21,.1)*(1.-smoothstep(.08,.24,h)),
          smoothstep(.47,.77,vapor)*.72);
      float hills=cloud(vec2(x*12.,4.))*.134;
      c=mix(c,vec3(.55,.32,.39),1.-smoothstep(hills,hills+.002,h));
      c=skyline(uv*42.+vec2(3.,.7),4.,vec3(.43,.29,.39),c);
      c=skyline(uv*27.+vec2(7.,.4),2.,vec3(.22,.19,.29),c);
      c=skyline(uv*18.+vec2(.1,1.55),1.,vec3(.099,.112,.19),c);
      c+=vec3(.58,.2,.063)*exp(-dist*9.);
      // Guard rail at the end of the deck.
      if(h<-.018) c=vec3(.095,.11,.16);
      if(h<-.009 && h>-.014) c=vec3(.07,.074,.13);
      if(h<-.008 && abs(fract(x*11.)-.5)<.021) c=vec3(.08,.09,.14);
      c+=vec3(1.,.26,.067)*(.64*band(h+.019,.0008)+.22*exp(-abs(h+.019)*140.));
      if(h<-.042) {
        vec3 p=eye-eye.y/r.y*r;
        float n=noise(p.xz*36.)*.035+noise(p.xz*3.)*.04;
        vec2 tile=abs(fract(p.xz*.34+.5)-.5);
        c=mix(vec3(.044,.06,.095),vec3(.34,.27,.34),exp(6.*(h+.042)));
        c+=vec3(.98,.42,.17)*exp(-abs(x-.17)*14.)*exp(10.*(h+.042));
        c+=n + (hash(gl_FragCoord.xy)-.5)*.044;
        c*=.66+.34*smoothstep(0.,.004,min(tile.x,tile.y));
        float stripe=abs(length(p.xz)-3.45);
        c=mix(c,vec3(.68,.71,.84),.46*band(stripe,.018));
        c+=vec3(1.,.26,.04)*(.89*band(stripe-.13,.035)+.19*exp(-stripe*5.));
      }
      return c;
    }
    void main() {
      vec3 d=normalize(ray);
      if(mode==1) { frag=vec4(terrace(d),1.); return; }
      vec3 c=sky(d);
      vec3 toSun=normalize(vec3(.43,.27,-1.));
      float s=distance(d,toSun);
      if(night) {
        vec2 grid=d.xy*690.+d.z*vec2(38.,74.);
        float star=hash(floor(grid));
        c+=smoothstep(.995,1.,star)*(1.-smoothstep(.08,.45,length(fract(grid)-.5)));
      }
      if(mode==2) {
        c+=cloud(d.xy*12.+d.z)*horizon*.35;
        vec2 q=vec2(dot(d,normalize(vec3(1.,0.,.43))),d.y-.31);
        float radius=length(q);
        if(d.z<0.) {
          c+=sun*.31*exp(-abs(radius-.203)*59.);
          if(radius<.202) {
            vec3 n=vec3(q/.202,sqrt(max(0.,1.-pow(radius/.202,2.))));
            float lit=clamp(dot(n,vec3(-.8,.36,.22)),0.,1.);
            c=mix(skyTop*.8,sun,lit*(.58+.43*cloud(q*vec2(16.,88.))));
            c+=sun*pow(radius/.202,10.)*.34;
          }
        }
      } else {
        c+=sun*(.32*exp(-s*4.)+.57*exp(-s*18.)+1.-smoothstep(.045,.048,s));
        vec2 uv=d.xz/max(.05,d.y+.06);
        float vapor=cloud(uv*vec2(.94,2.3));
        c=mix(c,horizon*.68+sun*.35, smoothstep(.52,.77,vapor)*.63*smoothstep(0.,.16,d.y));
      }
      frag=vec4(c,1.);
    }
  `;

  const vertex = header + `
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 color;
    layout(location=3) in float material;
    uniform mat4 model;
    uniform vec2 wheel;
    uniform bool mirror;
    out vec3 P,N,C,local;
    flat out int M;
    void main() {
      local=pos;
      vec3 axis=normal;
      M=int(material+.5);
      if(M>=10) {
        M-=10;
        vec2 hub=vec2(wheel.y,pos.z<0.?-1.35:1.37);
        float c=cos(wheel.x),s=sin(wheel.x);
        mat2 turn=mat2(c,-s,s,c);
        local.yz=turn*(pos.yz-hub)+hub;
        axis.yz=turn*normal.yz;
      }
      P=(model*vec4(local,1.)).xyz;
      N=mat3(model)*axis;
      C=color;
      vec3 p=P;
      if(mirror) p.y=-p.y;
      vec3 v=transpose(basis)*(p-eye);
      // Perspective depth, near = 40 cm and far = 1.25 km.
      gl_Position=vec4(v.xy/scaleXY-shift*v.z,-1.00064*v.z-.800256,-v.z);
    }
  `;
  const fragment = header + common + `
    in vec3 P,N,C,local;
    flat in int M;
    uniform bool mirror,braking;
    void main() {
      vec3 v=normalize(eye-P);
      vec3 n=normalize(N);
      if(dot(n,v)<0.) n=-n;
      vec3 l=normalize(vec3(.45,.82,-.35));
      float diffuse=clamp(dot(n,l),0.,1.);
      float rim=pow(1.-clamp(dot(v,n),0.,1.),3.);
      vec3 r=reflect(-v,n);
      vec3 c=C*(.65*ambient+.56*light*diffuse+.085*skyTop*(n.y+.5));
      float alpha=1.;
      if (M==9) {
        vec2 q=abs(local.xz)/vec2(1.14,2.47);
        float edge=length(max(q-.70,vec2(0.)));
        c=vec3(.009,.011,.021);
        alpha=(1.-smoothstep(.12,.62,edge))*.93;
      } else if(M==1 || M==2 || M==5) {
        vec3 env=mix(vec3(.042,.052,.075),sky(r),smoothstep(-.07,.12,r.y));
        float strip=band(r.y-.59-r.x*.2,.022)+band(r.y-.68-r.x*.2,.008);
        env+=vec3(.81,.89,1.)*strip*.74;
        env+=vec3(1.,.51,.21)*band(r.y-.045,.016)*.53;
        env+=vec3(.75,.83,1.)*smoothstep(.94,.99,abs(r.x))*.31;
        float spot=pow(max(dot(r,l),0.),35.);
        if(M==1) {
          c=C*(.51+.45*diffuse+.23*n.y+.15*max(0.,-n.x));
          c*=vec3(1.,.94,.93)*(.58+.42*ambient);
          c+=env*(.10+.32*rim+.17*max(r.y,0.))+.7*spot+.10*strip;
          c+=C*.15*band(r.y-.2,.09);
        }
        if(M==2) c=C*.54+env*(.23+.52*rim)+vec3(.015,.026,.05)+spot*.37;
        if(M==5) c=C*.41+env*.67+spot;
      } else if (M==3) {
        c=C*1.18;
        if(local.z>2. && C.r>.9 && C.g<.2) c=braking?vec3(1.,.4,.22):C*.82;
      }
      else if(M==4) c+=rim*.036;
      else if(M==6) {
        float grain=hash(floor(P.xz*70.))-.5;
        c+=grain*.052+noise(P.xz*3.)*.027;
        c+=.11*rim*horizon;
      } else if(M==7) {
        c=mix(c,sky(r),rim*.59);
        c+=sun*pow(noise(P.xz*vec2(.65,4.)),8.)*.4;
      } else if(M==8 && abs(n.y)<.3) {
        vec2 uv=vec2(dot(P.xz,vec2(-n.z,n.x))*.47,P.y*.30);
        vec2 w=fract(uv);
        float lit=hash(floor(uv));
        if(w.x>.16 && w.y>.25) {
          c=mix(c,sky(r),.17+.18*lit);
          if(lit>(night?.62:.88)) c+=vec3(.96,.67,.39)*lit*(night?.71:.32);
        }
      }
      if(mirror) { c=mix(c,vec3(.19,.16,.23),.19); alpha=.32*exp(-P.y*1.87); }
      else if(mode!=1) c=mix(c,fog,smoothstep(65.,560.,length(P-eye)));
      frag=vec4(c,alpha);
    }
  `;

  function program(gl,vs,fs) {
    const result=gl.createProgram();
    for(const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(result,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(result);
    if(!gl.getProgramParameter(result,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(result));
    const u={program:result};
    for(const key of ['eye','basis','scaleXY','shift','skyTop','horizon','fog','sun','light',
      'ambient','mode','night','model','mirror','wheel','braking']) u[key]=gl.getUniformLocation(result,key);
    return u;
  }

  const studio={
    top:'#98bcf8',horizon:'#ffbb88',fog:'#b2b4bf',sun:'#fff4da',light:'#fff4ef',
    ambient:'#e7efff',night:false
  };
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const identity=modelMatrix([0,0,0]);
  const point=(p,dx,dy)=>[p.x+Math.cos(p.heading)*dx,p.y+dy,p.z+Math.sin(p.heading)*dx];

  class Renderer {
    constructor(canvas) {
      const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:true});
      if(!gl) throw Error('WebGL 2 is unavailable. Enable hardware acceleration in a current browser.');
      this.gl=gl;
      this.canvas=canvas;
      this.sky=program(gl,skyVertex,skyFragment);
      this.objects=program(gl,vertex,fragment);
      this.vehicles=[];
      this.shadow=this.upload(new Mesh().quad([-1.65,.035,-3.5],[-1.65,.035,3.5],
        [1.65,.035,3.5],[1.65,.035,-3.5],'#000000',9));
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    }
    upload(mesh) {
      const gl=this.gl, vao=gl.createVertexArray(), buffer=gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      const data=mesh.data.subarray(0,mesh.count*10);
      // Attribute values 10–15 are wheel-local variants of body materials 0–5.
      for(const [start,end] of mesh.spinning||[]) {
        for(let j=start*10+9;j<end*10;j+=10)data[j]+=10;
      }
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      for(let i=0;i<4;i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12);
      }
      gl.bindVertexArray(null);
      return {vao,buffer,count:mesh.count,radius:mesh.wheelRadius};
    }
    vehicle(car) {
      return this.vehicles[car.id] ||= this.upload(Racer.buildCar(car));
    }
    load(track) {
      if(track===this.track) return;
      const gl=this.gl;
      if(this.world) {
        gl.deleteBuffer(this.world.buffer);
        gl.deleteVertexArray(this.world.vao);
      }
      this.world=this.upload(Racer.buildWorld(track));
      this.track=track;
      this.palette=Racer.themeFor(track);
    }
    resize() {
      const el=this.canvas;
      const ratio=Math.min(devicePixelRatio,1.8,2304/innerWidth,1500/innerHeight);
      const w=Math.max(1,Math.round(innerWidth*ratio)),h=Math.max(1,Math.round(innerHeight*ratio));
      if(el.width!==w||el.height!==h) { el.width=w; el.height=h; }
      return w/h;
    }
    begin(eye,target,fov,shift,palette,mode,transparent=false) {
      const gl=this.gl, w=this.canvas.width, h=this.canvas.height;
      const basis=cameraBasis(eye,target);
      const t=Math.tan(fov*Math.PI/360);
      gl.viewport(0,0,w,h);
      gl.disable(gl.BLEND);
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      for(const u of [this.sky,this.objects]) {
        if(transparent && u===this.sky) continue;
        gl.useProgram(u.program);
        gl.uniform3fv(u.eye,eye);
        gl.uniform2f(u.scaleXY,t*w/h,t);
        gl.uniform2fv(u.shift,shift);
        gl.uniformMatrix3fv(u.basis,false,basis);
        gl.uniform1i(u.mode,mode);
        gl.uniform1i(u.night,Number(palette.night));
        gl.uniform3fv(u.skyTop,rgb(palette.top));
        for(const k of ['horizon','fog','sun','light','ambient']) gl.uniform3fv(u[k],rgb(palette[k]));
        if(u===this.sky) {
          gl.bindVertexArray(null);
          gl.drawArrays(gl.TRIANGLES,0,3);
        }
      }
    }
    draw(obj,matrix=identity) {
      const gl=this.gl;
      gl.uniformMatrix4fv(this.objects.model,false,matrix);
      gl.bindVertexArray(obj.vao);
      gl.drawArrays(gl.TRIANGLES,0,obj.count);
    }
    car(car,matrix=identity,reflect=false,driver=null) {
      const gl=this.gl;
      const vehicle=this.vehicle(car);
      gl.uniform2f(this.objects.wheel,((driver?.travel||0)/vehicle.radius)%(2*Math.PI),vehicle.radius);
      gl.uniform1i(this.objects.braking,driver?.braking?1:0);
      gl.enable(gl.BLEND);
      if(reflect) {
        gl.uniform1i(this.objects.mirror,1);
        this.draw(vehicle,matrix);
        gl.uniform1i(this.objects.mirror,0);
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      gl.depthMask(false);
      this.draw(this.shadow,matrix);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      this.draw(vehicle,matrix);
    }
    thumbnail(car) {
      this.canvas.width=360;
      this.canvas.height=162;
      this.begin([-8.5,2.6,-4.5],[0,.68,0],15,[0,0],studio,1,true);
      this.car(car);
      return this.canvas.toDataURL();
    }
    garage(car,angle=0) {
      const aspect=this.resize(), portrait=(innerWidth<=720 && innerHeight>570) || aspect<1.11;
      const width=portrait?Math.max(6.2,aspect*7):Math.max(8.27,aspect*4.25);
      const field=2*Math.atan(width/(aspect*17.6))*180/Math.PI;
      this.begin([-6.8,1.68,-5.58],[0,.68,0],field,portrait?[.04,.20]:[.323,.105],studio,1);
      this.car(car,modelMatrix([0,0,0],angle),true);
    }
    preview(track) {
      this.resize();
      this.load(track);
      const p=track.sample(17);
      this.begin(point(p,-5,3.7),point(track.sample(60),3,1),55,[.28,.05],this.palette,
        track.biome==='space'?2:0);
      this.gl.uniform1i(this.objects.braking,0);
      this.draw(this.world);
    }
    race(race,view=0) {
      const aspect=this.resize();
      const {track,player:p}=race;
      this.load(track);
      const road=track.sample(p.s);
      const speed=p.speed/100;
      const camera=[[8.2,3.18,11],[10.6,5.35,14],[1.3,1.34,23]][view];
      const back=view===2?-1.3:camera[0]+speed*.85;
      const follow=track.sample(p.s-back);
      const ahead=track.sample(p.s+camera[2]+speed*4);
      const shake=p.impact*Math.sin(race.time*84)*.14;
      const eye=point(follow,p.offset*.97+shake,camera[1]+shake);
      const target=point(ahead,p.offset*.82+(view===2?p.yaw*7:0),view===2?1.08:.64);
      this.begin(eye,target,(aspect<1?76:60)+speed*11,[0,view===2?.01:.015],this.palette,
        track.biome==='space'?2:0);
      this.gl.uniform1i(this.objects.braking,0);
      this.draw(this.world);
      for(const d of race.drivers) {
        if(d!==p && d.finishTime!==null || d===p && view===2) continue;
        const s=d===p?road:track.sample(d.s);
        if(Math.hypot(s.x-eye[0],s.z-eye[2])>425) continue;
        const pos=point(s,d.offset,.022);
        const matrix=modelMatrix(pos,s.heading+d.yaw,Math.atan(s.slope),-d.steer*.025);
        this.car(d.car,matrix,false,d);
      }
    }
  }
  Racer.Renderer=Renderer;
})();
