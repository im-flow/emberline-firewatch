// Emberline Firewatch — deterministic randomness.
// One job: seeded RNG and smooth value noise, so the world is identical every run.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});

  // mulberry32: small fast seeded PRNG.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Integer hash of two grid coords -> [0,1). Stable across runs and machines.
  function hash2(ix, iz, seed) {
    var h = (ix * 374761393 + iz * 668265263 + seed * 974634211) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  function smooth(t) { return t * t * (3 - 2 * t); }

  // Smooth value noise at one frequency over the world plane.
  function valueNoise(x, z, cell, seed) {
    var gx = x / cell, gz = z / cell;
    var ix = Math.floor(gx), iz = Math.floor(gz);
    var fx = smooth(gx - ix), fz = smooth(gz - iz);
    var a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    var c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist2(ax, az, bx, bz) {
    var dx = ax - bx, dz = az - bz;
    return dx * dx + dz * dz;
  }

  EF.Random = {
    mulberry32: mulberry32,
    hash2: hash2,
    valueNoise: valueNoise,
    clamp: clamp,
    lerp: lerp,
    dist2: dist2
  };
})();
