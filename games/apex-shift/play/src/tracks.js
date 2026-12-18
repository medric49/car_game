// APEX SHIFT circuits. All distances are metres unless otherwise specified.
(() => {
  'use strict';

  // After the grid, plot anchors as [right, forward] in units of 10 m.
  // Negative coordinates put the first corner on the driver's left.
  // The final array sculpts the hills at equal intervals along the lap.
  const plans = [
    ['Solstice Bay', 'city', 'Easy', 21,
      'Sweep along the waterfront beneath a sunset skyline.',
      [[19, 49], [45, 43], [58, 15], [49, -12], [46, -35], [17, -49]],
      [4, 6, 2, -3, -2]],
    ['Mosslight Run', 'forest', 'Easy', 20,
      'Follow a ribbon of sunlit tarmac through the trees.',
      [[-15, 51], [-44, 55], [-54, 35], [-40, 13], [-48, -9], [-65, -30], [-48, -50], [-18, -48]],
      [8, 14, 3, -6, -8, 2]],
    ['Lunar Halo', 'space', 'Easy', 21,
      'Trace a wide orbit around the blue moon.',
      [[22, 54], [59, 48], [76, 19], [68, -11], [51, -39], [25, -55]],
      [6, 10, 5, -7, -6]],
    ['Copper Mesa', 'desert', 'Easy', 19,
      'Brake for the far end of a red rock horseshoe.',
      [[-18, 51], [-42, 36], [-63, 26], [-87, 19], [-87, -9], [-59, -16], [-32, -16], [-18, -43]],
      [11, 16, 8, -4, -8, -2]],
    ['Pelican Cove', 'coast', 'Easy', 20,
      'Climb above the bay and carve back down to the shore.',
      [[14, 55], [43, 52], [46, 25], [29, 10], [43, -11], [50, -34], [25, -53]],
      [7, 13, 14, 4, -3, -5]],

    ['Neon Switch', 'city', 'Medium', 18,
      'Link downtown bends under electric blue lights.',
      [[-16, 46], [-30, 32], [-33, 11], [-57, 9], [-70, -10], [-64, -38], [-41, -42], [-26, -24], [-14, -46]],
      [5, -4, -6, 3, 7, 2]],
    ['Amber Canopy', 'forest', 'Medium', 18,
      'Wind through an autumn forest on a rolling ridge.',
      [[16, 60], [44, 59], [48, 37], [69, 26], [88, 41], [98, 13], [78, -3], [51, -8], [45, -31], [24, -59]],
      [13, 19, 7, -5, 1, 12, 2, -9]],
    ['Helix Gate', 'space', 'Medium', 19,
      'Thread the twin loops of a violet orbital circuit.',
      [[-13, 52], [-37, 59], [-65, 44], [-61, 19], [-33, 7], [-38, -10], [-65, -24], [-68, -48], [-43, -62], [-17, -54]],
      [9, 18, 4, -10, -16, -6, 8, 11]],
    ['Saffron Dunes', 'desert', 'Medium', 18,
      'Crest a golden rise before a winding run home.',
      [[18, 54], [43, 41], [51, 17], [75, 6], [96, -11], [93, -39], [66, -44], [47, -21], [27, -24], [23, -50]],
      [8, 19, 10, 15, 6, -9, -13, 2]],
    ['Stormglass', 'coast', 'Medium', 17,
      'Carry speed along the headland above dark water.',
      [[-10, 58], [-34, 67], [-52, 51], [-46, 27], [-65, 11], [-48, -6], [-26, -11], [-39, -31], [-38, -57], [-12, -61]],
      [10, 18, 11, -3, -12, -9, 5, 13]],

    ['Jade District', 'city', 'Medium', 17,
      'Take the long way around the city’s green-lit blocks.',
      [[21, 45], [48, 45], [54, 22], [41, 5], [62, -3], [88, -3], [94, -26], [78, -49], [47, -48], [39, -26], [19, -34]],
      [4, 8, 0, -6, -2, 4, -5, -4]],
    ['Frostpine', 'forest', 'Medium', 18,
      'Descend through icy pines into a long valley turn.',
      [[-15, 48], [-41, 47], [-63, 68], [-85, 61], [-96, 36], [-80, 12], [-55, 18], [-34, 5], [-42, -19], [-56, -43], [-35, -62], [-10, -57]],
      [13, 22, 14, 2, -12, -20, -11, 4, 10]],
    ['Ember Orbit', 'space', 'Hard', 17,
      'Dive into a tight gravity well bathed in red light.',
      [[12, 61], [39, 62], [41, 40], [21, 20], [43, 6], [64, 22], [85, 6], [79, -17], [50, -18], [28, -22], [39, -47], [16, -64]],
      [9, 19, 4, -12, -20, -10, 6, 15, 0]],
    ['Mirage Basin', 'desert', 'Medium', 18,
      'Skirt a sunbaked basin through two sweeping esses.',
      [[-22, 60], [-51, 64], [-62, 43], [-45, 22], [-65, 4], [-93, 4], [-95, -23], [-70, -41], [-40, -32], [-29, -52], [-12, -61]],
      [5, 15, 9, -6, -19, -11, 1, -8, -5]],
    ['Coral Keys', 'coast', 'Hard', 16,
      'Skim a tropical shoreline on a chain of tight bends.',
      [[17, 44], [35, 28], [52, 47], [73, 51], [86, 31], [70, 10], [40, 9], [43, -12], [73, -13], [81, -38], [59, -50], [39, -31], [20, -52]],
      [8, 13, 4, -8, -6, 9, 16, 3, -7]],

    ['Violet Mile', 'city', 'Hard', 16,
      'Charge down the boulevard into a maze of corners.',
      [[0, 63], [-20, 73], [-43, 69], [-41, 46], [-21, 38], [-32, 17], [-60, 15], [-77, -6], [-73, -33], [-53, -38], [-45, -14], [-23, -15], [-24, -41], [-8, -54]],
      [6, 2, -7, -9, 2, 10, 5, -4, 2, 7]],
    ['Shadow Vale', 'forest', 'Hard', 15,
      'Hunt for late apexes in the shadows of the valley.',
      [[14, 54], [27, 45], [31, 23], [52, 29], [65, 54], [89, 44], [90, 18], [66, 8], [57, -15], [78, -34], [58, -52], [41, -59], [32, -34], [16, -30]],
      [12, 25, 14, 1, -14, -21, -8, 9, 14, 5]],
    ['Event Horizon', 'space', 'Hard', 16,
      'Ride a plunging spiral at the edge of the void.',
      [[-15, 51], [-38, 55], [-62, 46], [-77, 23], [-68, 2], [-49, 9], [-52, 28], [-32, 37], [-19, 21], [-29, -1], [-51, -15], [-55, -36], [-40, -54], [-18, -52]],
      [14, 22, 12, -4, -19, -25, -14, 2, 15, 10]],
    ['Scorpion Pass', 'desert', 'Hard', 15,
      'Climb a jagged ridge and tackle the hooked return.',
      [[9, 55], [32, 53], [45, 31], [70, 48], [89, 35], [79, 16], [51, 12], [43, -9], [63, -28], [85, -17], [86, -45], [66, -58], [41, -52], [19, -34]],
      [13, 28, 19, 4, -11, 1, 9, -6, -16, -10]],
    ['Sunbreak Cliffs', 'coast', 'Hard', 16,
      'Race the sunrise through cliffside switchbacks.',
      [[-10, 54], [-33, 54], [-58, 51], [-69, 33], [-51, 23], [-27, 33], [-18, 14], [-35, 1], [-62, 4], [-82, -10], [-79, -30], [-54, -39], [-37, -20], [-27, -41], [-12, -54]],
      [12, 17, 4, -10, -15, 1, 18, 24, 9, -6, -10]]
  ];

  // Periodic, uniform cubic B-splines give continuous curvature at every
  // join. Evaluate the polynomial, its velocity and its acceleration.
  function spline(values) {
    return values.map((a, i) => {
      const b = values[(i + 1) % values.length];
      const c = values[(i + 2) % values.length];
      const d = values[(i + 3) % values.length];
      return [(-a + 3*b - 3*c + d) / 6, (a - 2*b + c) / 2, (c - a) / 2, (a + 4*b + c) / 6];
    });
  }
  const pos = ([a,b,c,d], t) => ((a*t + b)*t + c)*t + d;
  const vel = ([a,b,c], t) => (3*a*t + 2*b)*t + c;
  const acc = ([a,b], t) => 6*a*t + 2*b;
  const tau = 2 * Math.PI;
  const steps = 256;

  function buildTrack([name, biome, difficulty, width, description, route, hills], id) {
    const plan = [[0, -36], [0, -12], [0, 12], [0, 36], ...route];
    const right = spline(plan.map(p => 10 * p[0]));
    const north = spline(plan.map(p => 10 * p[1]));
    const terrain = spline([0, 0, 0, 0, ...hills]);
    const count = plan.length * steps;
    const distances = new Float64Array(count + 1);
    const bearings = new Float64Array(count + 1);
    const bounds = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };

    // Approximate arc length only once. The inversion below locates a
    // polynomial segment and evaluates its exact derivatives at runtime.
    let lastX = 0, lastZ = 0, lastAngle = 0;
    for (let i = 0; i <= count; i++) {
      const t = i / steps + 0.5;
      const k = Math.floor(t) % plan.length, f = t % 1;
      const x = pos(right[k], f), z = -pos(north[k], f);
      const angle = Math.atan2(vel(right[k], f), vel(north[k], f));
      const h = i * terrain.length / count + 0.5;
      const y = pos(terrain[Math.floor(h) % terrain.length], h % 1);
      bounds.minX = Math.min(x, bounds.minX);
      bounds.minY = Math.min(y, bounds.minY);
      bounds.minZ = Math.min(z, bounds.minZ);
      bounds.maxX = Math.max(x, bounds.maxX);
      bounds.maxY = Math.max(y, bounds.maxY);
      bounds.maxZ = Math.max(z, bounds.maxZ);
      if (i > 0) distances[i] = distances[i - 1] + Math.hypot(x - lastX, z - lastZ);
      bearings[i] = angle + tau * Math.round((lastAngle - angle) / tau);
      lastX = x;
      lastZ = z;
      lastAngle = bearings[i];
    }
    // Pad the bounds by a centimetre to include extrema between samples.
    for (const key of Object.keys(bounds)) {
      bounds[key] += key.startsWith('max') ? 0.01 : -0.01;
    }
    const length = distances[count];
    const heightRate = terrain.length / length;

    function sample(s) {
      const laps = Math.floor(s / length);
      const local = s - laps * length;
      let low = 0, high = count;
      while (high - low > 1) {
        const middle = (high + low) >> 1;
        if (distances[middle] <= local) low = middle;
        else high = middle;
      }
      const offset = (local - distances[low]) / (distances[high] - distances[low]);
      const t = (low + offset) / steps + 0.5;
      const k = Math.floor(t) % plan.length, f = t % 1;
      const rx = right[k], nz = north[k];
      const dx = vel(rx, f), dn = vel(nz, f);
      const angle = Math.atan2(dx, dn);
      const h = local * heightRate + 0.5;
      const up = terrain[Math.floor(h) % terrain.length];
      return {
        x: pos(rx, f), y: pos(up, h % 1), z: -pos(nz, f),
        heading: angle + tau * Math.round((bearings[low] - angle) / tau) + laps * bearings[count],
        curvature: (dn * acc(rx, f) - dx * acc(nz, f)) / Math.pow(dx*dx + dn*dn, 1.5),
        slope: vel(up, h % 1) * heightRate
      };
    }
    return { id, name, biome, description, difficulty, width, length, bounds, sample };
  }

  globalThis.Racer = Object.assign(globalThis.Racer || {}, { tracks: plans.map(buildTrack) });
})();
