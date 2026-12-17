// Small WebGL 2 renderer. Model space is right handed, with the nose along −Z.
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const scale = (a, s) => a.map(v => v * s);
  const cross = ([x,y,z], [u,v,w]) => [y*w-z*v, z*u-x*w, x*v-y*u];
  const unit = v => scale(v, 1 / (Math.hypot(...v) || 1));
  const dot = (a, b) => a.reduce((r,v,i) => r + v*b[i], 0);
  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  class Mesh {
    constructor() {
      this.data = new Float32Array(10240);
      this.count = 0;
    }
    tri(a,b,c,color,material=0) {
      const abx=b[0]-a[0], aby=b[1]-a[1], abz=b[2]-a[2];
      const acx=c[0]-a[0], acy=c[1]-a[1], acz=c[2]-a[2];
      let x=aby*acz-abz*acy, y=abz*acx-abx*acz, z=abx*acy-aby*acx;
      const inv=1/(Math.sqrt(x*x+y*y+z*z)||1);
      x*=inv; y*=inv; z*=inv;
      const n = parseInt(color.slice(1),16);
      const red = (n >> 16)/255, green=((n >> 8) & 255)/255, blue=(n & 255)/255;
      let i=this.count*10;
      if(i+30>this.data.length) {
        const old=this.data;
        this.data=new Float32Array(old.length*2);
        this.data.set(old);
      }
      const d=this.data;
      for (const p of [a,b,c]) {
        d[i++]=p[0]; d[i++]=p[1]; d[i++]=p[2];
        d[i++]=x; d[i++]=y; d[i++]=z;
        d[i++]=red; d[i++]=green; d[i++]=blue; d[i++]=material;
      }
      this.count+=3;
      return this;
    }
    quad(a,b,c,d,color,m=0) {
      this.tri(a,b,c,color,m);
      return this.tri(a,c,d,color,m);
    }
    box(center,size,color,m=0,yaw=0) {
      const [x,y,z]=center, [w,h,l]=size.map(v=>v/2);
      const s=Math.sin(yaw), c=Math.cos(yaw);
      const p=(u,v,t)=>[x+u*c-t*s,y+v,z+u*s+t*c];
      const a=p(-w,-h,-l), b=p(w,-h,-l), d=p(-w,-h,l), e=p(w,-h,l);
      const f=p(-w,h,-l), g=p(w,h,-l), j=p(-w,h,l), k=p(w,h,l);
      this.quad(a,b,e,d,color,m).quad(f,j,k,g,color,m);
      this.quad(a,f,g,b,color,m).quad(d,e,k,j,color,m);
      return this.quad(a,d,j,f,color,m).quad(b,g,k,e,color,m);
    }
    cylinder(a,b,r,color,m=0,sides=12,rEnd=r) {
      const axis=unit(sub(b,a));
      const u=unit(cross(axis, Math.abs(axis[1])<0.9?[0,1,0]:[1,0,0]));
      const v=cross(axis,u);
      let p=add(a,scale(u,r)), q=add(b,scale(u,rEnd));
      for(let i=1;i<=sides;i++){
        const t=i*TAU/sides, dir=add(scale(u,Math.cos(t)),scale(v,Math.sin(t)));
        const next=add(a,scale(dir,r)), end=add(b,scale(dir,rEnd));
        if(r) this.tri(a,next,p,color,m).tri(p,next,q,color,m);
        if(rEnd) this.tri(b,q,end,color,m).tri(q,next,end,color,m);
        p=next; q=end;
      }
      return this;
    }
  }

  // The third model column points back. Pitch follows road grade and roll leans into turns.
  function modelMatrix(position,yaw=0,pitch=0,roll=0) {
    const c=Math.cos(yaw),s=Math.sin(yaw), cp=Math.cos(pitch),sp=Math.sin(pitch);
    const x=[c,0,s], z=[-s*cp,-sp,c*cp], y=cross(z,x);
    const a=Math.cos(roll),b=Math.sin(roll);
    return [...add(scale(x,a),scale(y,b)),0,...sub(scale(y,a),scale(x,b)),0,...z,0,...position,1];
  }
  function cameraBasis(eye, target) {
    const z=unit(sub(eye,target)), x=unit(cross([0,1,0],z)), y=cross(z,x);
    return [...x,...y,...z];
  }
  globalThis.Racer=Object.assign(globalThis.Racer||{}, {Mesh,modelMatrix,cameraBasis});
})();
