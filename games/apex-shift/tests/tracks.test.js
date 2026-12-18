'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../play/src/tracks.js');
const { tracks } = globalThis.Racer;

function near(a, b, tolerance, label) {
  if (!(Math.abs(a - b) <= tolerance)) {
    assert.fail(`${label} expected ${b} ± ${tolerance}, got ${a}`);
  }
}

test('20 indexed routes across five settings, each with its own layout', () => {
  const biomes = ['city', 'forest', 'space', 'desert', 'coast'];
  const layouts = new Set();
  assert.equal(tracks.length, 20);
  assert.equal(new Set(tracks.map(t => t.name)).size, tracks.length);
  for (const [i, t] of tracks.entries()) {
    assert.equal(t.id, i);
    assert.equal(t.biome, biomes[i % 5]);
    assert.ok(['Easy', 'Medium', 'Hard'].includes(t.difficulty));
    assert.ok(t.description.length > 10);
    assert.ok(t.length >= 1700 && t.length <= 4000);
    assert.ok(t.width >= 15 && t.width <= 21);
    // Equal fractional distances, independent of scale and reflection.
    const profile = Array.from({ length: 40 }, (_, j) =>
      Math.abs(t.sample(t.length * j / 40).curvature * t.length).toFixed(2));
    layouts.add(profile.join(','));
  }
  assert.equal(layouts.size, tracks.length);
});

test('flat, straight grid and continuous heading across every lap seam', () => {
  for (const t of tracks) {
    for (let s = -100; s <= 100; s += 5) {
      const p = t.sample(s);
      near(p.z, -s, 1e-8, t.name);
      for (const field of ['x', 'y', 'slope', 'curvature', 'heading']) {
        near(p[field], 0, 1e-8, t.name);
      }
    }
    const turn = t.sample(t.length).heading;
    near(Math.abs(turn), Math.PI * 2, 1e-8, t.name);
    for (const s of [-55, 0, 150, t.length * 0.6, t.length - 1]) {
      const base = t.sample(s);
      for (const lap of [-2, -1, 1, 5]) {
        const p = t.sample(s + lap * t.length);
        for (const field of ['x', 'y', 'z', 'slope', 'curvature']) {
          near(p[field], base[field], 1e-8, t.name);
        }
        near(p.heading, base.heading + lap * turn, 1e-8, t.name);
      }
    }
  }
});

test('arc length, heading, curvature and grade agree with the physical road', () => {
  for (const t of tracks) {
    let low = Infinity, high = -Infinity;
    for (let s = 0; s < t.length; s += 1) {
      const a = t.sample(s - 0.5), p = t.sample(s), b = t.sample(s + 0.5);
      near(b.x - a.x, Math.sin(p.heading), 0.0005, t.name);
      near(b.z - a.z, -Math.cos(p.heading), 0.0005, t.name);
      near(b.y - a.y, p.slope, 1e-6, t.name);
      near(b.heading - a.heading, p.curvature, 0.0001, t.name);
      assert.ok(Math.abs(p.curvature) < 1 / (t.difficulty === 'Easy' ? 90 : 38), t.name);
      assert.ok(Math.abs(p.slope) < 0.07, t.name);
      assert.ok(Math.abs(a.curvature - b.curvature) < 0.001, t.name);
      assert.ok(Math.abs(a.slope - b.slope) < 0.0005, t.name);
      const bounds = t.bounds;
      assert.ok(bounds.minX <= p.x && p.x <= bounds.maxX, t.name);
      assert.ok(bounds.minY <= p.y && p.y <= bounds.maxY, t.name);
      assert.ok(bounds.minZ <= p.z && p.z <= bounds.maxZ, t.name);
      low = Math.min(low, p.y);
      high = Math.max(high, p.y);
    }
    assert.ok(high - low > 5, t.name);
  }
});

test('nonadjacent road sections have clearance for both edges and barriers', () => {
  for (const t of tracks) {
    const n = Math.ceil(t.length / 8);
    const points = Array.from({ length: n }, (_, i) => t.sample(i * t.length / n));
    // Each road point is within 4 m of its nearest sample. Adding 8 m
    // accounts for both ends of each distance check, plus 4 m for rails.
    const clearance2 = (t.width + 8 + 4) ** 2;
    for (let i = 0; i < n; i++) {
      for (let j = i + 6; j < n && n - j + i >= 6; j++) {
        const dx = points[i].x - points[j].x;
        const dz = points[i].z - points[j].z;
        assert.ok(dx*dx + dz*dz > clearance2, t.name);
      }
    }
  }
});
