// Emberline Firewatch — instruments, minimap, messages and menus.
// One job: everything drawn on top of the picture that tells the pilot the state.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});
  var C = EF.Config;
  var R = EF.Random;

  function fmtHeading(h) {
    var d = ((h * 180 / Math.PI) % 360 + 360) % 360;
    return ("00" + Math.round(d)).slice(-3);
  }
  function knots(ms) { return Math.round(ms * 1.944); }
  function feet(m) { return Math.round(m * 3.281); }

  function bar(ctx, x, y, w, h, frac, color, label, text) {
    ctx.fillStyle = "rgba(10,16,24,0.55)";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * R.clamp(frac, 0, 1)), h - 4);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(label, x + 6, y + h / 2);
    if (text) {
      ctx.textAlign = "right";
      ctx.fillText(text, x + w - 6, y + h / 2);
    }
  }

  function drawCompass(ctx, W, ac) {
    var cx = W / 2, y = 26;
    var deg = ((ac.heading * 180 / Math.PI) % 360 + 360) % 360;
    ctx.fillStyle = "rgba(10,16,24,0.55)";
    ctx.fillRect(cx - 150, y - 16, 300, 32);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.strokeRect(cx - 150, y - 16, 300, 32);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var names = { 0: "E", 45: "NE", 90: "S", 135: "SW", 180: "W", 225: "NW", 270: "N", 315: "SE" };
    for (var off = -75; off <= 75; off += 15) {
      var d = (Math.round(deg) + off + 360) % 360;
      var x = cx + off * 2;
      var label = names[d] || (d % 30 === 0 ? String(d / 10) : null);
      if (label) ctx.fillText(label, x, y - 2);
      ctx.fillRect(x, y + 8, 1, off % 45 === 0 ? 6 : 3);
    }
    ctx.fillStyle = "#ffd76a";
    ctx.fillText(fmtHeading(ac.heading), cx, y + 22);
    ctx.fillStyle = "#ffd76a";
    ctx.beginPath();
    ctx.moveTo(cx - 6, y - 16); ctx.lineTo(cx + 6, y - 16); ctx.lineTo(cx, y - 8);
    ctx.closePath(); ctx.fill();
    ctx.textAlign = "left";
  }

  function drawInstruments(ctx, W, H, game) {
    var ac = game.aircraft;
    var ground = EF.World.terrainHeight(ac.x, ac.z);
    if (EF.Physics.isOnRunway(ac.x, ac.z)) ground = Math.max(ground, C.runway.elevation);
    var agl = Math.max(0, ac.y - ground);
    // Left cluster: speed / altitude / vertical speed.
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(10,16,24,0.55)";
    ctx.fillRect(14, 14, 168, 92);
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.strokeRect(14, 14, 168, 92);
    ctx.fillStyle = "#9fd8ff";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillText("AIRSPEED", 24, 34);
    ctx.fillText("ALTITUDE", 24, 62);
    ctx.fillText("CLIMB", 24, 90);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(knots(ac.speed) + " kt", 172, 38);
    ctx.fillText(feet(ac.y) + " ft", 172, 66);
    ctx.fillText((ac.vspeed >= 0 ? "+" : "") + feet(ac.vspeed) + " fpm", 172, 94);
    ctx.textAlign = "left";
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillStyle = "#cfe0ea";
    ctx.fillText("AGL " + feet(agl) + " ft", 24, 118 - 14);

    // Right cluster: throttle, fuel, water, damage.
    var rx = W - 214;
    bar(ctx, rx, 14, 200, 20, ac.throttle, "#4da6ff", "THR", Math.round(ac.throttle * 100) + "%");
    bar(ctx, rx, 40, 200, 20, ac.fuel / 100, ac.fuel < 20 ? "#ff5040" : "#ffb13d", "FUEL", Math.round(ac.fuel) + "%");
    bar(ctx, rx, 66, 200, 20, ac.water / 100, "#39b7e8", "WATER", Math.round(ac.water) + "%");
    bar(ctx, rx, 92, 200, 20, ac.damage / 100, "#ff5040", "DMG", Math.round(ac.damage) + "%");
    if (ac.scooping) {
      ctx.fillStyle = "#9fe8ff";
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.fillText("SCOOPING — hold her steady", rx, 128);
    }

    drawCompass(ctx, W, ac);

    // Objective panel, top-left under the instruments.
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(10,16,24,0.55)";
    ctx.fillRect(14, 122, 300, 30 + game.objectives.length * 20);
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.strokeRect(14, 122, 300, 30 + game.objectives.length * 20);
    ctx.fillStyle = "#ffd76a";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(game.mission.name.toUpperCase(), 24, 142);
    ctx.font = "12px system-ui, sans-serif";
    for (var i = 0; i < game.objectives.length; i++) {
      var o = game.objectives[i];
      ctx.fillStyle = o.done ? "#7dff9a" : "#fff";
      ctx.fillText((o.done ? "✓ " : "○ ") + o.text, 24, 164 + i * 20);
    }

    // Score, top-right under the gauges.
    ctx.textAlign = "right";
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.fillText("SCORE " + game.score, W - 14, 140);
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillStyle = "#cfe0ea";
    ctx.fillText("Sortie " + (game.missionIndex + 1) + " of " + C.missions.length +
      "  •  " + C.callsign, W - 14, 158);
    ctx.textAlign = "left";

    // Warnings, centre.
    var warnY = H * 0.30;
    ctx.textAlign = "center";
    ctx.font = "bold 22px system-ui, sans-serif";
    var blink = Math.sin(game.world.time * 10) > 0;
    if (game.warnStall && blink) {
      ctx.fillStyle = "#ff5040";
      ctx.fillText("⚠ STALL — NOSE DOWN, POWER UP", W / 2, warnY);
    } else if (game.warnTerrain && blink) {
      ctx.fillStyle = "#ffb13d";
      ctx.fillText("⚠ PULL UP — TERRAIN", W / 2, warnY);
    } else if (ac.fuel < 20 && blink) {
      ctx.fillStyle = "#ffb13d";
      ctx.fillText("⚠ LOW FUEL", W / 2, warnY);
    }
    ctx.textAlign = "left";

    // Toasts.
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    for (var t = 0; t < game.toasts.length; t++) {
      var toast = game.toasts[t];
      ctx.fillStyle = "rgba(10,16,24,0.6)";
      var tw = ctx.measureText(toast.text).width + 28;
      ctx.fillRect(W / 2 - tw / 2, H - 92 - t * 30, tw, 24);
      ctx.fillStyle = "#fff";
      ctx.fillText(toast.text, W / 2, H - 75 - t * 30);
    }
    ctx.textAlign = "left";
  }

  function drawMinimap(ctx, W, H, game) {
    var size = 148, x0 = W - size - 14, y0 = H - size - 14;
    var half = C.worldSize / 2;
    function mapX(x) { return x0 + (x + half) / C.worldSize * size; }
    function mapZ(z) { return y0 + (z + half) / C.worldSize * size; }
    ctx.fillStyle = "rgba(10,16,24,0.6)";
    ctx.fillRect(x0 - 4, y0 - 4, size + 8, size + 8);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.strokeRect(x0 - 4, y0 - 4, size + 8, size + 8);
    // Lake.
    ctx.fillStyle = "#3f7fb0";
    ctx.beginPath();
    ctx.arc(mapX(C.lake.x), mapZ(C.lake.z), C.lake.r / C.worldSize * size, 0, Math.PI * 2);
    ctx.fill();
    // Runway.
    ctx.strokeStyle = "#e8e8e8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mapX(C.runway.x - C.runway.length / 2), mapZ(C.runway.z));
    ctx.lineTo(mapX(C.runway.x + C.runway.length / 2), mapZ(C.runway.z));
    ctx.stroke();
    // Towers.
    ctx.fillStyle = "#ffd76a";
    for (var i = 0; i < C.towers.length; i++) {
      ctx.fillRect(mapX(C.towers[i].x) - 2, mapZ(C.towers[i].z) - 2, 4, 4);
    }
    // Fires.
    for (var j = 0; j < game.world.fires.length; j++) {
      var f = game.world.fires[j];
      if (f.out) continue;
      ctx.fillStyle = "#ff5040";
      ctx.beginPath();
      ctx.arc(mapX(f.x), mapZ(f.z), 3 + f.intensity * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Objective rings.
    ctx.strokeStyle = "#50ff8c";
    ctx.lineWidth = 1.5;
    for (var k = 0; k < game.objectives.length; k++) {
      var o = game.objectives[k];
      if (o.done || !o.pos) continue;
      ctx.beginPath();
      ctx.arc(mapX(o.pos.x), mapZ(o.pos.z), 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Aircraft.
    var ac = game.aircraft;
    ctx.save();
    ctx.translate(mapX(ac.x), mapZ(ac.z));
    ctx.rotate(ac.heading);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(7, 0); ctx.lineTo(-5, -4); ctx.lineTo(-5, 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawPanel(ctx, W, H, lines, buttons) {
    var pw = Math.min(620, W * 0.72), ph = 110 + lines.length * 26 + (buttons ? 64 : 0);
    var x0 = (W - pw) / 2, y0 = (H - ph) / 2;
    ctx.fillStyle = "rgba(8,14,22,0.88)";
    ctx.fillRect(x0, y0, pw, ph);
    ctx.strokeStyle = "#ffd76a";
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, y0, pw, ph);
    ctx.textAlign = "center";
    var y = y0 + 44;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      ctx.fillStyle = L.color || "#fff";
      ctx.font = (L.big ? "bold 26px" : L.head ? "bold 16px" : "14px") + " system-ui, sans-serif";
      ctx.fillText(L.text, W / 2, y);
      y += L.big ? 40 : L.head ? 28 : 24;
    }
    var rects = [];
    if (buttons) {
      var bw = 190, bh = 40, gap = 16;
      var total = buttons.length * bw + (buttons.length - 1) * gap;
      var bx = (W - total) / 2, by = y0 + ph - 56;
      for (var b = 0; b < buttons.length; b++) {
        ctx.fillStyle = "#c33d2e";
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = "#ffd76a";
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = "#fff";
        ctx.font = "bold 15px system-ui, sans-serif";
        ctx.fillText(buttons[b].label, bx + bw / 2, by + 25);
        rects.push({ x: bx, y: by, w: bw, h: bh, action: buttons[b].action });
        bx += bw + gap;
      }
    }
    ctx.textAlign = "left";
    return rects;
  }

  EF.Hud = {
    fmtHeading: fmtHeading,
    knots: knots,
    feet: feet,
    drawInstruments: drawInstruments,
    drawMinimap: drawMinimap,
    drawPanel: drawPanel
  };
})();
