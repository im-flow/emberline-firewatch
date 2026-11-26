// Emberline Firewatch — game flow: states, missions, scoring, main loop.
// One job: run the game from title to campaign complete.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});
  var C = EF.Config;
  var R = EF.Random;

  function toast(game, text) {
    game.toasts.push({ text: text, ttl: 3.5 });
    if (game.toasts.length > 3) game.toasts.shift();
  }

  function objectivePos(game, def) {
    if (def.kind === "mark" || def.kind === "douse") {
      var f = null;
      for (var i = 0; i < game.world.fires.length; i++) {
        if (game.world.fires[i].id === def.fire) f = game.world.fires[i];
      }
      if (!f) return null;
      return { x: f.x, y: f.y + 55, z: f.z };
    }
    if (def.kind === "supply") {
      var t = null;
      for (var j = 0; j < C.towers.length; j++) {
        if (C.towers[j].id === def.tower) t = C.towers[j];
      }
      if (!t) return null;
      return { x: t.x, y: EF.World.terrainHeight(t.x, t.z) + 55, z: t.z };
    }
    return null; // land: no ring, the runway is the target
  }

  function createGame(canvas) {
    var ctx = canvas.getContext("2d");
    var input = EF.Input.makeInput();
    input.attachCanvas(canvas);

    var game = {
      canvas: canvas, ctx: ctx, input: input,
      state: "title",           // title | briefing | flying | paused | debrief | gameover | campaign
      missionIndex: 0,
      mission: C.missions[0],
      world: EF.World.buildWorld(),
      aircraft: EF.Physics.makeAircraft(),
      objectives: [],
      score: 0, missionScore: 0, missionTime: 0,
      toasts: [],
      buttons: [],
      shotMode: false,
      warnStall: false, warnTerrain: false,
      lastDropApply: 0, prevDrop: false,
      crashReason: "", debriefLines: []
    };

    game.setMission = function (index, forShot) {
      this.missionIndex = index;
      this.mission = C.missions[index];
      this.world = EF.World.buildWorld();
      this.aircraft = EF.Physics.makeAircraft();
      this.aircraft.fuel = this.mission.fuel;
      this.aircraft.water = this.mission.water;
      this.objectives = [];
      this.missionScore = 0;
      this.missionTime = 0;
      this.toasts = [];
      var fireIntensity = { m1: 0.35, m2: 0.8, m3: 0.4, m4: 0.85 };
      for (var i = 0; i < this.mission.objectives.length; i++) {
        var def = this.mission.objectives[i];
        var obj = { kind: def.kind, text: def.text, done: false, pos: null };
        if (def.fire) {
          var f = this.world.spawnFire(def.fire, fireIntensity[this.mission.id] || 0.6);
          obj.fire = f;
        }
        if (def.tower) obj.tower = def.tower;
        obj.pos = objectivePos(this, def);
        this.objectives.push(obj);
      }
      // A couple of background smokes so the valley always reads as fire country.
      if (this.mission.id === "m1") this.world.spawnFire("F5", 0.25);
      if (this.mission.id === "m3") this.world.spawnFire("F6", 0.3);
      if (!forShot) this.state = "briefing";
    };

    game.events = {
      onTakeoff: function () { toast(game, "Airborne — gear up, flaps up"); },
      onLand: function () {
        toast(game, "Down safe on " + C.runway.name);
        for (var i = 0; i < game.objectives.length; i++) {
          if (game.objectives[i].kind === "land" && !game.objectives[i].done) {
            game.objectives[i].done = true;
            game.missionScore += C.score.landBonus;
            toast(game, "Landing complete  +" + C.score.landBonus);
          }
        }
      },
      onHardLanding: function (dmg) {
        toast(game, "Hard landing! Damage " + Math.round(dmg) + "%");
      },
      onCrash: function (reason) {
        game.crashReason = reason;
        game.state = "gameover";
      },
      onFuelOut: function () { toast(game, "Fuel empty — glide her down"); },
      onTankFull: function () { toast(game, "Tank full — 100% water"); },
      onStall: function () {},
      onDrop: function (x, z) {
        // Throttle the effect: one application per 0.35 s of dropping.
        if (game.world.time - game.lastDropApply < 0.35) return;
        game.lastDropApply = game.world.time;
        var hit = EF.Physics.applyDrop(game.world, x, z);
        for (var i = 0; i < hit.length; i++) {
          if (hit[i].out) {
            toast(game, "Fire out!  +" + C.score.douseFire);
            game.missionScore += C.score.douseFire;
          }
        }
      }
    };

    game.checkObjectives = function () {
      var ac = this.aircraft;
      for (var i = 0; i < this.objectives.length; i++) {
        var o = this.objectives[i];
        if (o.done || !o.pos) continue;
        var dx = ac.x - o.pos.x, dy = ac.y - o.pos.y, dz = ac.z - o.pos.z;
        if (dx * dx + dy * dy + dz * dz < 32 * 32) {
          if (o.kind === "mark") {
            o.done = true;
            this.missionScore += C.score.markRing;
            toast(this, "Smoke marked  +" + C.score.markRing);
          }
        }
      }
      for (var j = 0; j < this.objectives.length; j++) {
        var d = this.objectives[j];
        if (d.kind === "douse" && d.fire && d.fire.out && !d.done) {
          d.done = true;
        }
      }
    };

    game.trySupplyDrop = function () {
      var ac = this.aircraft;
      for (var i = 0; i < this.objectives.length; i++) {
        var o = this.objectives[i];
        if (o.kind !== "supply" || o.done) continue;
        var t = null;
        for (var j = 0; j < C.towers.length; j++) {
          if (C.towers[j].id === o.tower) t = C.towers[j];
        }
        if (!t) continue;
        var dx = ac.x - t.x, dz = ac.z - t.z;
        var ty = EF.World.terrainHeight(t.x, t.z);
        var agl = ac.y - ty;
        if (dx * dx + dz * dz < 45 * 45 && agl < 130 && ac.speed < 58) {
          o.done = true;
          this.missionScore += C.score.supplyHit;
          toast(this, "Crate on the pad!  +" + C.score.supplyHit);
          return;
        }
      }
      toast(this, "Crate missed — come in slower and lower");
    };

    game.allDone = function () {
      for (var i = 0; i < this.objectives.length; i++) {
        if (!this.objectives[i].done) return false;
      }
      return true;
    };

    game.finishMission = function () {
      var timeBonus = Math.max(0, Math.round(300 - this.missionTime)) * C.score.timeBonusPerSecond;
      this.missionScore += timeBonus;
      this.score += this.missionScore;
      this.debriefLines = [
        { text: this.mission.name + " — COMPLETE", big: true, color: "#7dff9a" },
        { text: "Sortie score  " + this.missionScore + "  (time bonus +" + timeBonus + ")", head: true },
        { text: "Time " + Math.floor(this.missionTime / 60) + ":" + ("0" + Math.floor(this.missionTime % 60)).slice(-2) +
          "   •   Fuel left " + Math.round(this.aircraft.fuel) + "%   •   Damage " +
          Math.round(this.aircraft.damage) + "%" },
        { text: "Total score  " + this.score, head: true }
      ];
      this.state = this.missionIndex + 1 >= C.missions.length ? "campaign" : "debrief";
      if (this.state === "campaign") {
        this.debriefLines[0] = { text: "CAMPAIGN COMPLETE", big: true, color: "#ffd76a" };
        this.debriefLines.push({ text: "Every fire answered. The valley is yours, " + C.callsign + "." });
      }
    };

    function resize() {
      var w = window.innerWidth, h = window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
      }
    }

    function handleButtons() {
      if (!input.mouse.clicked) return;
      input.mouse.clicked = false;
      for (var i = 0; i < game.buttons.length; i++) {
        var b = game.buttons[i];
        if (input.mouse.x >= b.x && input.mouse.x <= b.x + b.w &&
            input.mouse.y >= b.y && input.mouse.y <= b.y + b.h) {
          if (b.action === "start") { game.setMission(game.missionIndex, false); game.state = "briefing"; }
          else if (b.action === "begin") { game.state = "flying"; }
          else if (b.action === "next") { game.setMission(game.missionIndex + 1, false); }
          else if (b.action === "retry") { game.setMission(game.missionIndex, false); }
          else if (b.action === "title") { game.missionIndex = 0; game.setMission(0, false); game.state = "title"; }
          else if (b.action === "resume") { game.state = "flying"; }
          else if (b.action === "restart") { game.setMission(game.missionIndex, false); }
          return;
        }
      }
    }

    function update(dt) {
      var pressed = input.consumePressed();
      handleButtons();
      if (game.state === "title") {
        game.world.update(dt * 0.5, null);
        if (pressed.confirm) { game.setMission(game.missionIndex, false); game.state = "briefing"; }
        return;
      }
      if (game.state === "briefing") {
        if (pressed.confirm) game.state = "flying";
        return;
      }
      if (game.state === "debrief" || game.state === "gameover" || game.state === "campaign") {
        if (pressed.confirm) {
          if (game.state === "debrief") game.setMission(game.missionIndex + 1, false);
          else if (game.state === "gameover") game.setMission(game.missionIndex, false);
          else { game.missionIndex = 0; game.setMission(0, false); game.state = "title"; }
        }
        return;
      }
      if (game.state === "paused") {
        if (pressed.pause || pressed.confirm) game.state = "flying";
        return;
      }
      // flying
      if (pressed.pause) { game.state = "paused"; return; }
      if (pressed.restart) { game.setMission(game.missionIndex, false); return; }

      var ac = game.aircraft;
      input.poll(ac.airborne);
      if (input.drop && !game.prevDrop && game.mission.id === "m3") game.trySupplyDrop();
      game.prevDrop = input.drop;

      EF.Physics.stepAircraft(ac, input, game.world, dt, game.events);
      game.world.update(dt, function () {
        toast(game, "The fire is spreading — new front!");
      });
      game.missionTime += dt;

      // Warnings.
      game.warnStall = ac.airborne && ac.speed < C.aircraft.stallSpeed;
      var aheadX = ac.x + Math.cos(ac.heading) * 150;
      var aheadZ = ac.z + Math.sin(ac.heading) * 150;
      var aheadH = EF.World.terrainHeight(aheadX, aheadZ);
      game.warnTerrain = ac.airborne && (ac.y - aheadH) < 42;

      // Toasts age out.
      for (var i = game.toasts.length - 1; i >= 0; i--) {
        game.toasts[i].ttl -= dt;
        if (game.toasts[i].ttl <= 0) game.toasts.splice(i, 1);
      }

      game.checkObjectives();
      if (game.state === "flying" && game.allDone()) game.finishMission();
    }

    function draw() {
      var W = canvas.width, H = canvas.height;
      EF.Render.renderFrame(ctx, W, H, game);
      game.buttons = [];
      if (game.state === "flying" || game.state === "paused") {
        EF.Hud.drawInstruments(ctx, W, H, game);
        EF.Hud.drawMinimap(ctx, W, H, game);
      }
      if (game.state === "title") {
        game.buttons = EF.Hud.drawPanel(ctx, W, H, [
          { text: C.title, big: true, color: "#ffd76a" },
          { text: "A wildfire airtanker over the Emberline valley — four sorties, one valley to save.", head: true },
          { text: "W / S — throttle (on the ground) and pitch (in the air)     A / D — bank and turn" },
          { text: "SPACE — drop water or supply crate     P — pause     R — restart sortie" },
          { text: "Scoop water with a low, steady pass over the lake. Land on the strip before the fuel runs out." }
        ], [{ label: "START CAMPAIGN", action: "start" }]);
      } else if (game.state === "briefing") {
        var lines = [
          { text: "SORTIE " + (game.missionIndex + 1) + " — " + game.mission.name, big: true, color: "#ffd76a" },
          { text: game.mission.brief },
          { text: "Fuel " + game.mission.fuel + "%   •   Water " + game.mission.water + "%", head: true }
        ];
        for (var i = 0; i < game.objectives.length; i++) {
          lines.push({ text: "○ " + game.objectives[i].text });
        }
        game.buttons = EF.Hud.drawPanel(ctx, W, H, lines,
          [{ label: "TAKE OFF", action: "begin" }]);
      } else if (game.state === "paused") {
        game.buttons = EF.Hud.drawPanel(ctx, W, H, [
          { text: "PAUSED", big: true, color: "#ffd76a" },
          { text: game.mission.name + "  •  Score " + game.score }
        ], [
          { label: "RESUME", action: "resume" },
          { label: "RESTART SORTIE", action: "restart" },
          { label: "TITLE", action: "title" }
        ]);
      } else if (game.state === "debrief" || game.state === "campaign") {
        game.buttons = EF.Hud.drawPanel(ctx, W, H, game.debriefLines,
          game.state === "campaign"
            ? [{ label: "FLY AGAIN", action: "title" }]
            : [{ label: "NEXT SORTIE", action: "next" }, { label: "REPLAY", action: "retry" }]);
      } else if (game.state === "gameover") {
        game.buttons = EF.Hud.drawPanel(ctx, W, H, [
          { text: "SORTIE LOST", big: true, color: "#ff5040" },
          { text: "Emberline 7 went down — " + game.crashReason + ".", head: true },
          { text: "The valley still needs you. Score kept: " + game.score }
        ], [
          { label: "RETRY SORTIE", action: "retry" },
          { label: "TITLE", action: "title" }
        ]);
      }
    }

    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      resize();
      if (!game.shotMode) update(dt);
      draw();
      requestAnimationFrame(frame);
    }

    game.boot = function () {
      game.setMission(0, true);
      game.state = "title";
      var shot = EF.Shots.shotFromUrl();
      if (shot) EF.Shots.applyShot(game, shot);
      requestAnimationFrame(frame);
    };
    return game;
  }

  window.addEventListener("DOMContentLoaded", function () {
    var canvas = document.getElementById("game");
    if (!canvas) return;
    var game = createGame(canvas);
    window.EF.game = game;
    game.boot();
  });

  EF.Game = { createGame: createGame };
})();
