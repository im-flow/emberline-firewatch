// Emberline Firewatch — flight model and sortie rules.
// One job: how the aircraft moves, and what the ground, lake and runway do to it.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});
  var C = EF.Config;
  var R = EF.Random;

  function makeAircraft() {
    var rw = C.runway;
    return {
      x: rw.x - rw.length / 2 + 30, y: rw.elevation + 2, z: rw.z,
      heading: 0,            // 0 = east, grows clockwise seen from above
      pitch: 0, roll: 0,
      speed: 0, throttle: 0,
      fuel: 100, water: 0, damage: 0,
      airborne: false, crashed: false, landed: true,
      vspeed: 0, scooping: false, dropping: false,
      groundSpeed: 0
    };
  }

  // Wind right now, with slow gusts.
  function windAt(t) {
    var g = Math.sin(t / C.wind.gustPeriod * Math.PI * 2) * C.wind.gustAmp;
    return { x: C.wind.x + g, z: C.wind.z + g * 0.4 };
  }

  // One simulation step. input: {pitchUp,pitchDown,rollLeft,rollRight,throttleUp,
  // throttleDown,drop}. events: callbacks the game wires to toasts/score.
  function stepAircraft(ac, input, world, dt, events) {
    if (ac.crashed) return;
    var A = C.aircraft;

    // Throttle.
    if (input.throttleUp) ac.throttle = Math.min(1, ac.throttle + dt * 0.7);
    if (input.throttleDown) ac.throttle = Math.max(0, ac.throttle - dt * 0.7);

    // Pitch and roll ease toward the pilot's command, then settle level.
    var pitchTarget = 0, rollTarget = 0;
    if (ac.airborne) {
      if (input.pitchUp) pitchTarget = 0.34;
      if (input.pitchDown) pitchTarget = -0.30;
      if (input.rollLeft) rollTarget = A.maxBank;
      if (input.rollRight) rollTarget = -A.maxBank;
    }
    ac.pitch += (pitchTarget - ac.pitch) * Math.min(1, dt * 2.4);
    ac.roll += (rollTarget - ac.roll) * Math.min(1, dt * 2.0);

    // Speed chases the throttle, bled by drag and by climbing.
    var target = ac.throttle * A.maxSpeed;
    var drag = A.drag * (ac.speed / A.maxSpeed) * (ac.speed / A.maxSpeed) * 12;
    var climbCost = ac.airborne ? Math.sin(ac.pitch) * 26 : 0;
    var accel = R.clamp(target - ac.speed, -6 * dt, 11 * dt);
    ac.speed += accel - (drag + climbCost) * dt * 0.2;
    if (ac.speed < 0) ac.speed = 0;

    // Turn: bank rolls the heading. Discipline matters — a hard bank at low
    // speed bleeds speed and drops the nose.
    if (ac.airborne) {
      ac.heading += -ac.roll * ac.speed * A.turnFactor * dt;
      if (Math.abs(ac.roll) > 0.7 && ac.speed < 40) ac.speed -= 6 * dt;
    }

    // Stall: below stall speed the nose drops and the controls go mushy.
    var stalled = ac.airborne && ac.speed < A.stallSpeed;
    if (stalled) {
      ac.pitch += (-0.30 - ac.pitch) * Math.min(1, dt * 1.5);
      if (events.onStall) events.onStall();
    }

    // Wind pushes the ground track.
    var w = windAt(world.time);
    var fx = Math.cos(ac.heading), fz = Math.sin(ac.heading);
    var climb = ac.airborne ? Math.sin(ac.pitch) * ac.speed : 0;
    ac.vspeed = climb - (stalled ? 6 : 0);
    var move = ac.airborne ? ac.speed * Math.cos(ac.pitch) : ac.speed;
    ac.x += (fx * move + w.x * 0.35) * dt;
    ac.z += (fz * move + w.z * 0.35) * dt;
    ac.y += ac.vspeed * dt;
    if (ac.airborne && ac.scooping) ac.speed -= 8 * dt; // scoop drag

    // Stay inside the valley.
    var half = C.worldSize / 2 - 40;
    ac.x = R.clamp(ac.x, -half, half);
    ac.z = R.clamp(ac.z, -half, half);

    // Fuel.
    if (ac.throttle > 0.02) {
      ac.fuel -= A.fuelBurn * (0.35 + ac.throttle * 0.65) * dt;
      if (ac.fuel <= 0) {
        ac.fuel = 0;
        ac.throttle = 0;
        if (events.onFuelOut) events.onFuelOut();
      }
    }

    var ground = EF.World.terrainHeight(ac.x, ac.z);
    var agl = ac.y - ground;

    // Takeoff: fast enough on the strip, or fast enough anywhere flat.
    if (!ac.airborne && ac.speed > 34 && agl < 6) {
      ac.airborne = true;
      ac.landed = false;
      if (events.onTakeoff) events.onTakeoff();
    }

    // Lake scoop: low, in the speed window, over water.
    ac.scooping = false;
    var lake = C.lake;
    if (ac.airborne && ac.water < 100 &&
        R.dist2(ac.x, ac.z, lake.x, lake.z) < lake.r * lake.r &&
        ac.y < C.waterLevel + 13 && ac.speed > 34 && ac.speed < 66) {
      ac.scooping = true;
      ac.water = Math.min(100, ac.water + A.scoopRate * dt);
      if (ac.water >= 100 && events.onTankFull) events.onTankFull();
      for (var s = 0; s < 2; s++) {
        world.particles.push({
          x: ac.x - fx * 8 + (Math.random() - 0.5) * 6, y: C.waterLevel + 1,
          z: ac.z - fz * 8 + (Math.random() - 0.5) * 6,
          vx: -fx * 6, vy: 4 + Math.random() * 5, vz: -fz * 6,
          life: 0, maxLife: 0.9, size: 3 + Math.random() * 3, kind: "spray"
        });
      }
    }

    // Water drop: SPACE, only while airborne with water aboard.
    ac.dropping = false;
    if (input.drop && ac.airborne && ac.water > 0) {
      ac.dropping = true;
      ac.water = Math.max(0, ac.water - A.dropRate * dt);
      world.drops.push({
        x: ac.x, y: ac.y - 2, z: ac.z, vy: -4, groundY: ground
      });
      if (events.onDrop) events.onDrop(ac.x, ac.z);
    }

    // Ground contact.
    if (ac.airborne && agl <= 1.5) {
      var onRunway = isOnRunway(ac.x, ac.z);
      var soft = ac.vspeed > -6 && Math.abs(ac.roll) < 0.35 && ac.speed < 62;
      if (onRunway && soft) {
        ac.airborne = false; ac.landed = true; ac.y = C.runway.elevation + 2;
        ac.pitch = 0; ac.roll = 0;
        if (events.onLand) events.onLand();
      } else if (onRunway && ac.vspeed <= -6) {
        // Hard landing on the strip: damage, bounce back up.
        ac.damage += A.damagePerHardLanding;
        ac.y = ground + 14; ac.vspeed = 0; ac.pitch = 0.1;
        if (events.onHardLanding) events.onHardLanding(ac.damage);
        if (ac.damage >= 100) { ac.crashed = true; if (events.onCrash) events.onCrash("hard landing"); }
      } else if (ground <= C.waterLevel + 1.5) {
        ac.crashed = true; // ditched in the lake
        if (events.onCrash) events.onCrash("ditching in the lake");
      } else {
        ac.crashed = true; // terrain strike
        if (events.onCrash) events.onCrash("terrain strike");
      }
    }
    if (!ac.airborne && !ac.landed) { ac.landed = true; }
    // Rolling on the ground: with power on she accelerates down the strip;
    // with power off she rolls out and stops.
    if (!ac.airborne) {
      if (ac.throttle < 0.15) ac.speed = Math.max(0, ac.speed - 9 * dt);
      else ac.speed = Math.max(0, ac.speed - 1.2 * dt);
      ac.y = EF.World.terrainHeight(ac.x, ac.z) + 2;
    }
  }

  function isOnRunway(x, z) {
    var rw = C.runway;
    var dx = Math.abs(x - rw.x), dz = Math.abs(z - rw.z);
    return dx < rw.length / 2 && dz < rw.width / 2 + 6;
  }

  // Water that lands on a fire knocks its intensity down. Returns fires hit.
  function applyDrop(world, x, z) {
    var hit = [];
    for (var i = 0; i < world.fires.length; i++) {
      var f = world.fires[i];
      if (f.out) continue;
      var d2 = R.dist2(x, z, f.x, f.z);
      var r = f.radius + 55;
      if (d2 < r * r) {
        f.intensity -= 0.42;
        if (f.intensity <= 0) { f.intensity = 0; f.out = true; }
        hit.push(f);
      }
    }
    return hit;
  }

  EF.Physics = {
    makeAircraft: makeAircraft,
    stepAircraft: stepAircraft,
    isOnRunway: isOnRunway,
    applyDrop: applyDrop,
    windAt: windAt
  };
})();
