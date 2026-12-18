'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
require('../play/src/engine.js');
require('../play/src/tracks.js');
require('../play/src/world.js');

const {tracks, buildWorld, themeFor} = globalThis.Racer;

test('every circuit has a complete, distinct lighting and paint palette', () => {
  const palettes = new Set();
  for (const track of tracks) {
    const palette = themeFor(track);
    for (const key of ['top','horizon','fog','sun','light','ambient','accent'])
      assert.match(palette[key], /^#[0-9a-f]{6}$/i, track.name);
    assert.equal(typeof palette.night, 'boolean');
    if (track.biome === 'space') assert.ok(palette.night);
    palettes.add(JSON.stringify(palette));
  }
  assert.equal(palettes.size, tracks.length);
});

test('scenery generation repeats exactly when revisiting a course', () => {
  function digest(track) {
    const {data, count} = buildWorld(track);
    return createHash('sha256').update(data.subarray(0,count*10)).digest('hex');
  }
  const first = digest(tracks[0]);
  assert.notEqual(digest(tracks[5]), first);
  assert.equal(digest(tracks[0]), first);
});

// Bin reference samples every two metres, then project each candidate vertex
// onto the nearby tangents. Allow 6 cm for the local chord approximation.
function clearance(track) {
  const cells = new Map();
  const key = (x,z) => Math.floor(x/16)*10000 + Math.floor(z/16);
  for (let s=0; s<track.length; s+=2) {
    const p=track.sample(s);
    p.sin=Math.sin(p.heading);
    p.cos=Math.cos(p.heading);
    for (const x of [-16,0,16]) for (const z of [-16,0,16]) {
      const cell=key(p.x+x,p.z+z);
      if (!cells.has(cell)) cells.set(cell,[]);
      cells.get(cell).push(p);
    }
  }
  return (x,y,z) => {
    if (y<track.bounds.minY || y>track.bounds.maxY+4) return;
    const nearby=cells.get(key(x,z));
    if (!nearby) return;
    for (const p of nearby) {
      const dx=x-p.x, dz=z-p.z, along=dx*p.sin-dz*p.cos;
      if (Math.abs(along)>1.25) continue;
      const lateral=dx*p.cos+dz*p.sin;
      if (Math.abs(lateral)>track.width/2-.06) continue;
      const h=y-p.y-p.slope*along;
      if (h>.11 && h<4) assert.fail(track.name+' obstructed at '+[x,y,z]);
    }
  };
}

test('all route meshes fit the triangle budget, have valid faces and leave the driving lane clear', () => {
  for (const track of tracks) {
    const {count,data}=buildWorld(track);
    const check=clearance(track);
    assert.equal(count%3,0);
    assert.ok(count/3<=145000,track.name);
    const materials=new Uint32Array(9);
    for (let i=0; i<count*10; i+=10) {
      const x=data[i], y=data[i+1], z=data[i+2], material=data[i+9];
      if (!Number.isFinite(x+y+z+data[i+6]+data[i+7]+data[i+8]))
        assert.fail('Invalid coordinate or colour on '+track.name);
      if (!Number.isInteger(material) || material<0 || material>=materials.length)
        assert.fail('Unknown material on '+track.name);
      materials[material]++;
      const n2=data[i+3]**2+data[i+4]**2+data[i+5]**2;
      if (!(Math.abs(n2-1)<1e-5)) assert.fail('Invalid normal on '+track.name);
      check(x,y,z);
    }
    assert.ok(materials[6]>track.length,'Missing asphalt on '+track.name);
    assert.ok(materials[3]>0,'Missing luminous signs on '+track.name);
    assert.equal(materials[8]>0, track.biome==='city');
    assert.equal(materials[7]>0, track.biome==='coast' || track.id===0);
  }
});
