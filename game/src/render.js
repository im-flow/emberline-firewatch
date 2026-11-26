// Emberline Firewatch — chase-view renderer.
// One job: turn the world and the aircraft into one picture per frame.
(function () {
  "use strict";
  var EF = window.EF || (window.EF = {});
  var C = EF.Config;
  var R = EF.Random;

  function hexToRgb(hex) {
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16)
    ];
  }
  function mixRgb(a, b, t) {
    return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * t) + "," +
      Math.round(a[1] + (b[1] - a[1]) * t) + "," +
      Math.round(a[2] + (b[2] - a[2]) * t) + ")";
  }

  // Project a world point into screen space. Returns null behind the camera.
  function makeProjector(W, H, cam) {
    var focal = H * 0.95;
    var horizonY = H * 0.44;
    return function (x, y, z) {
      var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      var cz = dx * cam.fx + dz * cam.fz;           // forward depth
      if (cz < 6) return null;
      var cx = -dx * cam.fz + dz * cam.fx;         // right
      var cy = dy;                                  // up (camera is level-ish)
      var s = focal / cz;
      return { x: W / 2 + cx * s, y: horizonY - cy * s, s: s, d: cz };
    };
  }

  function drawSky(ctx, W, H, sky, ac) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky.top);
    g.addColorStop(0.45, sky.mid);
    g.addColorStop(0.62, sky.bot);
    g.addColorStop(1, sky.fog);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sun / moon.
    var sx = W * sky.sunX, sy = H * sky.sunY;
    var sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
    sg.addColorStop(0, sky.sun);
    sg.addColorStop(0.25, sky.sun);
    sg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 95, sy - 95, 190, 190);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 16, 0, Math.PI * 2); ctx.fill();
  }

  function drawRidges(ctx, W, H, cam, sky) {
    // Two distant silhouette layers, sampled from the height function.
    // Kept low and hazy so they read as far mountains, not walls.
    for (var layer = 0; layer < 2; layer++) {
      var dist = layer === 0 ? 1500 : 2100;
      var base = H * (0.44 + layer * 0.015);
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var sx = 0; sx <= W; sx += 24) {
        var t = (sx / W - 0.5) * 2.4; // angle across the view
        var wx = cam.x + Math.cos(cam.heading + t) * dist;
        var wz = cam.z + Math.sin(cam.heading + t) * dist;
        var h = EF.World.terrainHeight(wx, wz);
        var y = base - (h - cam.y) * (H * 0.00045) / (1 + layer * 0.5);
        ctx.lineTo(sx, Math.min(H, y));
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? mixRgb(hexToRgb(sky.fog), [70, 95, 125], 0.18)
                                  : mixRgb(hexToRgb(sky.fog), [90, 110, 140], 0.28);
      ctx.fill();
    }
  }

  function terrainColor(h, slope, fogMix, sky) {
    var c;
    if (h < C.waterLevel + 1) c = [38, 110, 150];            // lake water
    else if (h < 90) c = [86, 132, 74];                      // valley grass
    else if (h < 150) c = [62, 108, 66];                     // pine slopes
    else if (h < 210) c = [74, 96, 70];                      // high forest
    else c = [122, 118, 112];                                // rock
    var shade = 1 - Math.min(0.35, slope * 0.5);
    c = [c[0] * shade, c[1] * shade, c[2] * shade];
    var fog = hexToRgb(sky.fog);
    return mixRgb(c, fog, fogMix);
  }

  function drawTerrain(ctx, W, H, cam, sky, project) {
    var fogRgb = hexToRgb(sky.fog);
    var rows = 15, cols = 15;
    var step = 85;
    // Grid in camera space: forward 70..1150m, across +-520m.
    var pts = [];
    for (var r = 0; r < rows; r++) {
      var fwd = 70 + r * (C.viewDistance - 70) / (rows - 1);
      var halfW = 130 + fwd * 0.42;
      var row = [];
      for (var col = 0; col < cols; col++) {
        var side = -halfW + (col / (cols - 1)) * halfW * 2;
        var wx = cam.x + cam.fx * fwd - cam.fz * side;
        var wz = cam.z + cam.fz * fwd + cam.fx * side;
        var wy = EF.World.terrainHeight(wx, wz);
        row.push({ p: project(wx, wy, wz), h: wy, fwd: fwd });
      }
      pts.push(row);
    }
    // Painter's order: far rows first.
    for (var ri = rows - 1; ri > 0; ri--) {
      for (var ci = 0; ci < cols - 1; ci++) {
        var a = pts[ri][ci], b = pts[ri][ci + 1];
        var c2 = pts[ri - 1][ci + 1], d = pts[ri - 1][ci];
        if (!a.p || !b.p || !c2.p || !d.p) continue;
        var slope = Math.abs(a.h - d.h) / step;
        var fogMix = R.clamp((a.fwd - 250) / 900, 0, 0.75);
        ctx.fillStyle = terrainColor((a.h + b.h + c2.h + d.h) / 4, slope, fogMix, sky);
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
        ctx.lineTo(c2.p.x, c2.p.y); ctx.lineTo(d.p.x, d.p.y);
        ctx.closePath(); ctx.fill();
      }
    }
    // Lake surface sheen where the mesh dips under water.
    var lp = project(C.lake.x, C.waterLevel, C.lake.z);
    if (lp && lp.d < C.viewDistance) {
      ctx.fillStyle = "rgba(70,140,190,0.55)";
      ctx.beginPath();
      ctx.ellipse(lp.x, lp.y, C.lake.r * lp.s * 0.9, C.lake.r * lp.s * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRunway(ctx, project, sky, night) {
    var rw = C.runway;
    var half = rw.length / 2, w2 = rw.width / 2;
    function corner(dx, dz) { return project(rw.x + dx, rw.elevation + 0.6, rw.z + dz); }
    var p1 = corner(-half, -w2), p2 = corner(half, -w2);
    var p3 = corner(half, w2), p4 = corner(-half, w2);
    if (!p1 || !p2 || !p3 || !p4) return;
    ctx.fillStyle = night ? "#3a3f4a" : "#5a5f6a";
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath(); ctx.fill();
    // Centreline dashes.
    ctx.strokeStyle = night ? "#ffd76a" : "#e8e8e8";
    ctx.lineWidth = Math.max(1, p1.s * 0.4);
    for (var d = -half + 20; d < half - 20; d += 40) {
      var a = project(rw.x + d, rw.elevation + 0.8, rw.z);
      var b = project(rw.x + d + 18, rw.elevation + 0.8, rw.z);
      if (!a || !b) continue;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // Edge lights: white on one side, amber on the other, glowing at night.
    for (var e = -half; e <= half; e += 45) {
      for (var side = -1; side <= 1; side += 2) {
        var lp = project(rw.x + e, rw.elevation + 1.5, rw.z + side * (w2 + 2));
        if (!lp) continue;
        var r = Math.max(1.5, lp.s * 1.1);
        if (night) {
          var g = ctx.createRadialGradient(lp.x, lp.y, 0, lp.x, lp.y, r * 4);
          g.addColorStop(0, "rgba(255,214,106,0.9)");
          g.addColorStop(1, "rgba(255,214,106,0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lp.x, lp.y, r * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = night ? "#ffd76a" : "#f2f2f2";
        ctx.beginPath(); ctx.arc(lp.x, lp.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Threshold bars.
    ctx.fillStyle = "#ffffff";
    var t1 = project(rw.x - half + 8, rw.elevation + 0.8, rw.z - 6);
    var t2 = project(rw.x - half + 8, rw.elevation + 0.8, rw.z + 6);
    if (t1 && t2) {
      ctx.fillRect(Math.min(t1.x, t2.x) - 4, Math.min(t1.y, t2.y) - 2,
        Math.abs(t2.x - t1.x) + 8, 4);
    }
  }

  function drawTowers(ctx, project, world, night) {
    for (var i = 0; i < C.towers.length; i++) {
      var t = C.towers[i];
      var base = EF.World.terrainHeight(t.x, t.z);
      var top = project(t.x, base + 26, t.z);
      var foot = project(t.x, base, t.z);
      if (!top || !foot) continue;
      ctx.strokeStyle = "#4a3524";
      ctx.lineWidth = Math.max(1.5, top.s * 1.4);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.fillStyle = night ? "#ffd76a" : "#7a5a34";
      var w = Math.max(6, top.s * 9);
      ctx.fillRect(top.x - w / 2, top.y - w * 0.55, w, w * 0.55);
      if (night) {
        var g = ctx.createRadialGradient(top.x, top.y, 0, top.x, top.y, w * 2);
        g.addColorStop(0, "rgba(255,214,106,0.8)");
        g.addColorStop(1, "rgba(255,214,106,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(top.x, top.y, w * 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawTrees(ctx, project, world, cam) {
    var list = [];
    for (var i = 0; i < world.trees.length; i++) {
      var t = world.trees[i];
      var dx = t.x - cam.x, dz = t.z - cam.z;
      var fwd = dx * cam.fx + dz * cam.fz;
      if (fwd < 20 || fwd > 850) continue;
      var side = Math.abs(-dx * cam.fz + dz * cam.fx);
      if (side > fwd * 0.75 + 60) continue;
      list.push({ t: t, d: fwd });
    }
    list.sort(function (a, b) { return b.d - a.d; });
    for (var j = 0; j < list.length; j++) {
      var tr = list[j].t;
      var p = project(tr.x, tr.h, tr.z);
      if (!p) continue;
      var hPx = tr.size * p.s * 1.6;
      if (hPx < 2) continue;
      var g = Math.round(70 * tr.shade), b = Math.round(58 * tr.shade);
      ctx.fillStyle = "rgb(34," + g + "," + b + ")";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - hPx);
      ctx.lineTo(p.x - hPx * 0.42, p.y);
      ctx.lineTo(p.x + hPx * 0.42, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(60,40,24,0.9)";
      ctx.fillRect(p.x - 1, p.y - 1, 2, Math.max(2, hPx * 0.12));
    }
  }

  function drawFires(ctx, project, world, night, time) {
    for (var i = 0; i < world.fires.length; i++) {
      var f = world.fires[i];
      if (f.out) continue;
      var p = project(f.x, f.y + 6, f.z);
      if (!p) continue;
      var r = Math.max(6, f.radius * p.s * 0.55);
      // Glow.
      var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.6);
      g.addColorStop(0, "rgba(255,120,20,0.55)");
      g.addColorStop(0.4, "rgba(255,80,10,0.25)");
      g.addColorStop(1, "rgba(255,80,10,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
      // Flame tongues: three licks, not one big triangle.
      var flick = Math.sin(time * 9 + i * 2.3) * 0.2;
      var tongues = [
        { w: 0.55, h: 1.05, color: "#ff7a1a", dx: -0.3 },
        { w: 0.45, h: 1.35, color: "#ff9a2e", dx: 0.15 },
        { w: 0.28, h: 0.9, color: "#ffd23e", dx: 0.05 }
      ];
      for (var tg = 0; tg < tongues.length; tg++) {
        var T = tongues[tg];
        var cxp = p.x + T.dx * r;
        ctx.fillStyle = T.color;
        ctx.beginPath();
        ctx.moveTo(cxp - T.w * r, p.y);
        ctx.quadraticCurveTo(cxp - T.w * r * 0.4, p.y - T.h * r * (1 + flick), cxp, p.y - T.h * r * (1.15 + flick));
        ctx.quadraticCurveTo(cxp + T.w * r * 0.4, p.y - T.h * r * (1 + flick), cxp + T.w * r, p.y);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawParticles(ctx, project, world) {
    for (var i = 0; i < world.particles.length; i++) {
      var p = world.particles[i];
      var sp = project(p.x, p.y, p.z);
      if (!sp) continue;
      var a = 1 - p.life / p.maxLife;
      var r = Math.max(1.5, p.size * sp.s * 0.55);
      if (p.kind === "smoke") {
        ctx.fillStyle = "rgba(70,70,78," + (a * 0.55).toFixed(2) + ")";
      } else {
        ctx.fillStyle = "rgba(190,220,240," + (a * 0.8).toFixed(2) + ")";
      }
      ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2); ctx.fill();
    }
    for (var j = 0; j < world.drops.length; j++) {
      var w = world.drops[j];
      var wp = project(w.x, w.y, w.z);
      if (!wp) continue;
      ctx.strokeStyle = "rgba(120,190,240,0.9)";
      ctx.lineWidth = Math.max(2, wp.s * 2.2);
      ctx.beginPath();
      ctx.moveTo(wp.x, wp.y - 14); ctx.lineTo(wp.x, wp.y + 6); ctx.stroke();
    }
  }

  function drawRings(ctx, project, objectives, time) {
    for (var i = 0; i < objectives.length; i++) {
      var o = objectives[i];
      if (o.done || !o.pos) continue;
      var pulse = 0.65 + Math.sin(time * 3 + i) * 0.3;
      ctx.strokeStyle = "rgba(80,255,140," + pulse.toFixed(2) + ")";
      ctx.lineWidth = 3;
      ctx.beginPath();
      var first = null;
      for (var k = 0; k <= 28; k++) {
        var a = k / 28 * Math.PI * 2;
        var p = project(o.pos.x + Math.cos(a) * 26, o.pos.y, o.pos.z + Math.sin(a) * 26);
        if (!p) continue;
        if (!first) { ctx.moveTo(p.x, p.y); first = p; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath(); ctx.stroke();
      // Centre beacon.
      var c = project(o.pos.x, o.pos.y, o.pos.z);
      if (c) {
        ctx.fillStyle = "rgba(80,255,140," + pulse.toFixed(2) + ")";
        ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawAircraft(ctx, W, H, ac, time) {
    var cx = W / 2, cy = H * 0.66;
    var scale = Math.min(W, H) / 620;
    ctx.save();
    ctx.translate(cx, cy + ac.pitch * 60 * scale);
    ctx.rotate(-ac.roll * 0.85);
    ctx.scale(scale, scale);
    // Shadow on the ground is drawn by the caller; here is the machine itself.
    // Wings.
    ctx.fillStyle = "#c33d2e";
    ctx.beginPath();
    ctx.moveTo(-150, 6); ctx.lineTo(-30, -6); ctx.lineTo(-24, 10); ctx.lineTo(-150, 18);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(150, 6); ctx.lineTo(30, -6); ctx.lineTo(24, 10); ctx.lineTo(150, 18);
    ctx.closePath(); ctx.fill();
    // Tailplane.
    ctx.fillStyle = "#8f2a20";
    ctx.beginPath();
    ctx.moveTo(-52, -34); ctx.lineTo(-14, -40); ctx.lineTo(-12, -30); ctx.lineTo(-52, -26);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(52, -34); ctx.lineTo(14, -40); ctx.lineTo(12, -30); ctx.lineTo(52, -26);
    ctx.closePath(); ctx.fill();
    // Fuselage.
    var fg = ctx.createLinearGradient(0, -46, 0, 14);
    fg.addColorStop(0, "#f4f6f8"); fg.addColorStop(0.55, "#dfe6ea"); fg.addColorStop(1, "#9aa7ad");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(0, -16, 26, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Belly water tank bulge.
    ctx.fillStyle = "#7fb3d9";
    ctx.beginPath(); ctx.ellipse(0, 6, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
    // Canopy.
    ctx.fillStyle = "#274b63";
    ctx.beginPath(); ctx.ellipse(0, -30, 13, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath(); ctx.ellipse(-4, -33, 5, 4, -0.4, 0, Math.PI * 2); ctx.fill();
    // Fin + stripe.
    ctx.fillStyle = "#c33d2e";
    ctx.beginPath();
    ctx.moveTo(0, -48); ctx.lineTo(10, -26); ctx.lineTo(-10, -26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f4f6f8";
    ctx.fillRect(-26, -8, 52, 5);
    // Propeller blur.
    var prop = 0.35 + Math.abs(Math.sin(time * 22)) * 0.2;
    ctx.strokeStyle = "rgba(40,40,40," + prop.toFixed(2) + ")";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, -16, 6, 34, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#2c2c2c";
    ctx.beginPath(); ctx.arc(0, -16, 4, 0, Math.PI * 2); ctx.fill();
    // Nav lights.
    ctx.fillStyle = "#ff4040";
    ctx.beginPath(); ctx.arc(-150, 12, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#40ff70";
    ctx.beginPath(); ctx.arc(150, 12, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawShadow(ctx, project, ac) {
    var gy = EF.World.terrainHeight(ac.x, ac.z);
    var p = project(ac.x, gy + 1, ac.z);
    if (!p) return;
    var r = Math.max(4, 7 * p.s);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Full frame. cam: {x,y,z,fx,fz,heading}. objectives carry .pos for rings.
  function renderFrame(ctx, W, H, game) {
    var ac = game.aircraft;
    var sky = C.skies[game.mission.timeOfDay];
    var night = game.mission.timeOfDay === "night";
    // Chase camera: behind and above the aircraft, looking along its heading.
    var back = 46, up = 13;
    var cam = {
      x: ac.x - Math.cos(ac.heading) * back,
      y: ac.y + up,
      z: ac.z - Math.sin(ac.heading) * back,
      fx: Math.cos(ac.heading), fz: Math.sin(ac.heading),
      heading: ac.heading
    };
    // Keep the camera out of the hillside.
    var camGround = EF.World.terrainHeight(cam.x, cam.z);
    if (cam.y < camGround + 6) cam.y = camGround + 6;
    var project = makeProjector(W, H, cam);

    drawSky(ctx, W, H, sky, ac);
    drawRidges(ctx, W, H, cam, sky);
    drawTerrain(ctx, W, H, cam, sky, project);
    drawRunway(ctx, project, sky, night);
    drawTowers(ctx, project, game.world, night);
    drawTrees(ctx, project, game.world, cam);
    drawFires(ctx, project, game.world, night, game.world.time);
    drawParticles(ctx, project, game.world);
    drawRings(ctx, project, game.objectives, game.world.time);
    drawShadow(ctx, project, ac);
    drawAircraft(ctx, W, H, ac, game.world.time);
  }

  EF.Render = {
    renderFrame: renderFrame,
    hexToRgb: hexToRgb,
    mixRgb: mixRgb
  };
})();
