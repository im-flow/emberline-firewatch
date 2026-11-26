// Emberline Firewatch — staged screenshot scenes.
// One job: put the game in a fixed, readable state for ?shot=N captures.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});
  var C = EF.Config;

  // Each shot stages the aircraft, the fires and the light, then freezes the
  // simulation so the captured frame is stable. NOTE: setMission replaces the
  // aircraft and world objects, so capture them only after it runs.
  function applyShot(game, n) {
    if (n === 1 || n === 2) game.setMission(1, true);
    else if (n === 3) game.setMission(3, true);
    else if (n === 4) game.setMission(2, true);
    else return false;

    var ac = game.aircraft;
    var world = game.world;
    function face(x, z) {
      ac.heading = Math.atan2(z - ac.z, x - ac.x);
    }
    // Pre-seed smoke columns: the sim is frozen for the shot, so without this
    // the fires would have glow but no smoke.
    function seedSmoke() {
      for (var fi = 0; fi < world.fires.length; fi++) {
        var fr = world.fires[fi];
        if (fr.out) continue;
        for (var si = 0; si < 26; si++) {
          var age = (si / 26) * 4.5;
          world.particles.push({
            x: fr.x + (Math.random() - 0.5) * fr.radius * 0.8 + age * 2.2,
            y: fr.y + 6 + age * 11,
            z: fr.z + (Math.random() - 0.5) * fr.radius * 0.8 + age * 0.6,
            vx: 1.5, vy: 10, vz: 0.5,
            life: age, maxLife: 5 + Math.random() * 2,
            size: 6 + age * 3.2, kind: "smoke"
          });
        }
      }
    }

    if (n === 1) {
      // COVER: banking toward a burning ridge, marker ring and smoke ahead, HUD lit.
      // Close enough that the fire and its ring fill the frame, far enough to
      // show the valley behind it.
      ac.x = 40; ac.z = -60;
      ac.y = EF.World.terrainHeight(ac.x, ac.z) + 130;
      // Aim just left of the fire so its marker ring reads beside the aircraft,
      // not hidden behind it.
      ac.heading = Math.atan2(200 - ac.z, 300 - ac.x) - 0.16;
      ac.pitch = -0.04; ac.roll = 0.42; ac.speed = 58; ac.throttle = 0.72;
      ac.airborne = true; ac.landed = false;
      ac.fuel = 78; ac.water = 100;
    } else if (n === 2) {
      // Water drop over the fire line, tank half spent.
      var f = world.fires[0];
      ac.x = f.x - 260; ac.z = f.z - 160; ac.y = f.y + 150;
      face(f.x, f.z);
      ac.pitch = -0.10; ac.roll = 0.08; ac.speed = 52; ac.throttle = 0.6;
      ac.airborne = true; ac.landed = false;
      ac.fuel = 64; ac.water = 55;
      for (var i = 0; i < 14; i++) {
        world.drops.push({
          x: ac.x + i * 6, y: ac.y - 6 - i * 7, z: ac.z + i * 2,
          vy: -6 - i, groundY: f.y
        });
      }
    } else if (n === 3) {
      // Night approach: runway lights ahead, fires glowing on the ridge.
      var rw = C.runway;
      ac.x = rw.x - 950; ac.z = rw.z + 180; ac.y = rw.elevation + 130;
      face(rw.x, rw.z);
      ac.pitch = -0.08; ac.roll = -0.05; ac.speed = 48; ac.throttle = 0.42;
      ac.airborne = true; ac.landed = false;
      ac.fuel = 31; ac.water = 0;
    } else if (n === 4) {
      // Low supply pass over Cedar Ridge Lookout in afternoon light.
      var t = C.towers[0];
      var ty = EF.World.terrainHeight(t.x, t.z);
      ac.x = t.x - 420; ac.z = t.z - 120; ac.y = ty + 110;
      face(t.x, t.z);
      ac.pitch = -0.02; ac.roll = 0.12; ac.speed = 46; ac.throttle = 0.55;
      ac.airborne = true; ac.landed = false;
      ac.fuel = 71; ac.water = 0;
    }
    seedSmoke();
    game.shotMode = true;
    game.state = "flying";
    game.toasts = [];
    return true;
  }

  function shotFromUrl() {
    try {
      var q = new URLSearchParams(window.location.search);
      var n = parseInt(q.get("shot") || "", 10);
      return (n >= 1 && n <= 4) ? n : 0;
    } catch (e) {
      return 0;
    }
  }

  EF.Shots = { applyShot: applyShot, shotFromUrl: shotFromUrl };
})();
