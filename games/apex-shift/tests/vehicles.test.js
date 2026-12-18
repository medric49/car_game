'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../play/src/engine.js');
require('../play/src/sim.js');
require('../play/src/vehicles.js');
const {cars, buildCar, Mesh} = globalThis.Racer;
const models = cars.map(buildCar);

test('every roster entry produces a bounded, complete mesh for WebGL', () => {
  for (const [i, mesh] of models.entries()) {
    const {count, data} = mesh;
    const name = cars[i].name;
    assert.ok(mesh instanceof Mesh);
    assert.ok(count > 0 && count <= 12000 * 3, name);
    assert.equal(count % 3, 0);
    assert.ok(count * 10 <= data.length);
    assert.ok(data.subarray(0, count * 10).every(Number.isFinite), name);
    const materials = new Set();
    for (let j=0; j < count*10; j+=30) {
      const norm = Math.hypot(data[j+3], data[j+4], data[j+5]);
      assert.ok(Math.abs(norm-1)<1e-5, name + ' has a degenerate triangle');
      materials.add(data[j+9]);
    }
    assert.deepEqual(materials, new Set([0,1,2,3,4,5]), name);
  }
});

test('four tyres sit on the road, lights face the correct ends, and body dimensions fit the grid', () => {
  for (const [i, {count, data}] of models.entries()) {
    const name = cars[i].name;
    const tyres = new Set();
    const lamps = new Set();
    for (let j=0; j<count*10; j+=10) {
      const x=data[j], y=data[j+1], z=data[j+2], mat=data[j+9];
      assert.ok(Math.abs(x)<=1.2 && Math.abs(z)<=2.41 && y>=0 && y<=1.85, name);
      if (y<1e-5) {
        assert.equal(mat,4, name);
        assert.ok(Math.abs(x)>.6 && Math.abs(z)>1.2, name);
        tyres.add(Math.sign(x)*2 + Math.sign(z));
      }
      if (mat===3 && z<-2 && data[j+8]>.85) lamps.add(Math.sign(x));
      if (mat===3 && z>2 && data[j+6]>.88 && data[j+7]<.22) lamps.add(2*Math.sign(x));
    }
    assert.equal(tyres.size,4,name);
    assert.equal(lamps.size,4,name);
  }
});

test('cabins have distinct silhouettes and mesh generation is deterministic', () => {
  const roofs = models.map(({count,data})=>{
    let peak=0;
    for(let j=0;j<count*10;j+=10) {
      if(Math.abs(data[j+2])<.8 && Math.abs(data[j])<.1) peak=Math.max(peak,data[j+1]);
    }
    return peak.toFixed(3);
  });
  assert.equal(new Set(roofs).size, cars.length);
  const second = buildCar(cars[0]);
  assert.equal(second.count,models[0].count);
  assert.deepEqual(second.data,models[0].data);
});

test('animated wheel ranges stay on their axles and exclude fixed calipers',()=>{
  for (const mesh of models) {
    assert.equal(mesh.spinning.length,8);
    for(let i=0;i<8;i+=2){
      const [a,b]=mesh.spinning[i], [c,d]=mesh.spinning[i+1];
      assert.ok(a<b && b<c && c<d && d<=mesh.count);
      assert.equal(c-b,36);
      for(const [start,end] of [[a,b],[c,d]]){
        for(let j=start*10;j<end*10;j+=10){
          const z=mesh.data[j+2];
          const radius=Math.hypot(mesh.data[j+1]-mesh.wheelRadius,z-(z<0?-1.35:1.37));
          assert.ok(radius<=mesh.wheelRadius+.00001);
        }
      }
    }
  }
});
