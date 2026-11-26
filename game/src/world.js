// Emberline Firewatch — the world: terrain, forest, lake, airstrip, fires.
// One job: everything that exists on the ground, and how fire moves through it.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});
  var C = EF.Config;
  var R = EF.Random;

  // Terrain height in metres at world (x, z).
  function terrainHeight(x, z) {
    var half = C.worldSize / 2;
    // Bowl the edges up into enclosing ridges so the world reads as a valley.
    var edge = Math.max(Math.abs(x), Math.abs(z)) / half; // 0 centre .. 1 edge
    var rim = Math.pow(Math.max(0, edge - 0.62) / 0.38, 2) * 260;
    var h = 62
      + 52 * Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.0013 + 0.4)
      + 34 * Math.sin(x * 0.0038 + 0.6) * Math.sin(z * 0.0029 + 2.1)
      + 46 * (R.valueNoise(x, z, 520, C.seed) - 0.5) * 2
      + 18 * (R.valueNoise(x, z, 170, C.seed + 7) - 0.5) * 2
      + rim;
    // Lake basin: carve a dip below the waterline.
    var dl = R.dist2(x, z, C.lake.x, C.lake.z);
    var lr = C.lake.r;
    if (dl < lr * lr * 1.7) {
      var t = Math.sqrt(dl) / (lr * 1.3);
      h = R.lerp(-10, h, R.clamp(t * t, 0, 1));
    }
    // Runway mesa: flatten a rectangular pad along the strip, with an apron.
    var du = Math.abs(x - C.runway.x) - C.runway.length / 2;
    var dv = Math.abs(z - C.runway.z) - C.runway.width / 2;
    var dd = Math.max(du, dv);
    if (dd < 150) {
      var rt = R.clamp(dd / 150, 0, 1);
      h = R.lerp(C.runway.elevation, h, rt * rt);
    }
    // No stray ponds: only the lake basin may dip below the waterline.
    var dl2 = R.dist2(x, z, C.lake.x, C.lake.z);
    if (dl2 > (C.lake.r * 1.3) * (C.lake.r * 1.3)) h = Math.max(h, 12);
    return h;
  }

  function buildTrees() {
    var rng = R.mulberry32(C.seed + 31);
    var trees = [];
    var tries = 0;
    while (trees.length < C.treeCount && tries < C.treeCount * 6) {
      tries++;
      var x = (rng() * 2 - 1) * (C.worldSize / 2 - 60);
      var z = (rng() * 2 - 1) * (C.worldSize / 2 - 60);
      var h = terrainHeight(x, z);
      if (h < C.waterLevel + 2) continue;                    // not in the lake
      if (R.dist2(x, z, C.runway.x, C.runway.z) < 360 * 360) continue; // not on the strip
      if (R.dist2(x, z, C.lake.x, C.lake.z) < (C.lake.r + 40) * (C.lake.r + 40)) continue;
      // Pines cluster on slopes, thin out on the highest rock.
      var density = 1 - R.clamp((h - 170) / 120, 0, 0.85);
      if (rng() > density) continue;
      trees.push({
        x: x, z: z, h: h,
        size: 9 + rng() * 9,
        shade: 0.75 + rng() * 0.45
      });
    }
    return trees;
  }

  function makeFire(spot, intensity) {
    return {
      id: spot.id, x: spot.x, z: spot.z,
      intensity: intensity, radius: 26 + intensity * 30,
      smoke: 0, spreadTimer: 3 + Math.random() * 3,
      out: false, y: terrainHeight(spot.x, spot.z)
    };
  }

  function buildWorld() {
    return {
      trees: buildTrees(),
      fires: [],
      particles: [],   // {x,y,z,vx,vy,vz,life,maxLife,size,kind}
      crates: [],      // dropped supply crates, for the tower mission
      drops: [],       // falling water blobs, visual only
      time: 0,
      spawnFire: function (spotId, intensity) {
        var spot = null;
        for (var i = 0; i < C.fireSpots.length; i++) {
          if (C.fireSpots[i].id === spotId) spot = C.fireSpots[i];
        }
        if (!spot) return null;
        var f = makeFire(spot, intensity);
        this.fires.push(f);
        return f;
      },
      // Fire behaviour: intensity creeps up, smoke rises, hot fires seed new ones.
      update: function (dt, onNewFire) {
        this.time += dt;
        for (var i = 0; i < this.fires.length; i++) {
          var f = this.fires[i];
          if (f.out) continue;
          f.intensity = Math.min(1, f.intensity + dt * 0.008);
          f.radius = 26 + f.intensity * 30;
          f.smoke += dt;
          if (f.smoke > 0.12) {
            f.smoke = 0;
            this.particles.push({
              x: f.x + (Math.random() - 0.5) * f.radius,
              y: f.y + 4,
              z: f.z + (Math.random() - 0.5) * f.radius,
              vx: 1.5 + Math.random() * 2, vy: 9 + Math.random() * 6,
              vz: 0.5 + Math.random(), life: 0, maxLife: 4 + Math.random() * 3,
              size: 6 + Math.random() * 8, kind: "smoke"
            });
          }
          f.spreadTimer -= dt;
          if (f.spreadTimer <= 0) {
            f.spreadTimer = 4 + Math.random() * 4;
            if (f.intensity > 0.62 && this.fires.length < 8) {
              var a = Math.random() * Math.PI * 2;
              var d = 90 + Math.random() * 60;
              var nx = R.clamp(f.x + Math.cos(a) * d, -1700, 1700);
              var nz = R.clamp(f.z + Math.sin(a) * d, -1700, 1700);
              if (terrainHeight(nx, nz) > C.waterLevel + 2 &&
                  R.dist2(nx, nz, C.runway.x, C.runway.z) > 380 * 380) {
                var nf = makeFire({ id: "S" + (this.fires.length + 1), x: nx, z: nz }, 0.3);
                this.fires.push(nf);
                if (onNewFire) onNewFire(nf);
              }
            }
          }
        }
        // Particles: rise, drift with the wind, fade.
        for (var j = this.particles.length - 1; j >= 0; j--) {
          var p = this.particles[j];
          p.life += dt;
          if (p.life >= p.maxLife) { this.particles.splice(j, 1); continue; }
          p.x += (p.vx + C.wind.x * 0.4) * dt;
          p.y += p.vy * dt;
          p.z += (p.vz + C.wind.z * 0.4) * dt;
          p.size += dt * 3.2;
        }
        for (var k = this.drops.length - 1; k >= 0; k--) {
          var w = this.drops[k];
          w.vy -= 22 * dt;
          w.y += w.vy * dt;
          if (w.y <= w.groundY) this.drops.splice(k, 1);
        }
        if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
      }
    };
  }

  EF.World = {
    terrainHeight: terrainHeight,
    buildWorld: buildWorld
  };
})();
