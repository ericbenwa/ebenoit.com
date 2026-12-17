/* ebenoit.com, 2027 redesign */
(function () {
  'use strict';

  function track(name, params) {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  }

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Portrait easter egg: click and snow falls onto the photo from overhead until it's covered.
  // Hover (or drag on touch) to plow it aside. Click when fully covered to melt it away.
  var egg = document.querySelector('.egg');
  var canvas = egg && egg.querySelector('.snow');
  if (canvas && canvas.getContext) initSnow(egg, canvas);

  function initSnow(egg, canvas) {
    var S = 120;                 // portrait size, CSS px; one depth sample per px
    var COVER = 0.9;             // depth at which snow is opaque
    var MAX = 3;                 // deepest a drift can get
    var RADIUS = 13;             // brush size of the cursor

    var ctx = canvas.getContext('2d');
    var depth = new Float32Array(S * S);
    var grain = new Float32Array(S * S);          // fixed sparkle so the surface has texture
    for (var g = 0; g < grain.length; g++) grain[g] = (Math.random() - 0.5) * 10;

    var layer = document.createElement('canvas'); // the snow layer, 1 px per sample
    layer.width = S; layer.height = S;
    var lctx = layer.getContext('2d');
    var img = lctx.createImageData(S, S);

    var flake = document.createElement('canvas'); // soft, out-of-focus flake sprite
    flake.width = flake.height = 32;
    var fctx = flake.getContext('2d');
    var grad = fctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    fctx.fillStyle = grad;
    fctx.fillRect(0, 0, 32, 32);

    var flakes = [];
    var snowing = false, melting = false, started = 0, raf = 0, last = null, any = false;
    var prev = 0, owed = 0;      // frame timing, so it runs the same at 60 Hz and 120 Hz

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = S * dpr;
      canvas.height = S * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();

    function at(x, y) { return depth[y * S + x]; }

    // Add a soft round splat of snow where a flake lands.
    function splat(cx, cy, r, amount) {
      var x0 = Math.max(0, Math.floor(cx - r * 2)), x1 = Math.min(S - 1, Math.ceil(cx + r * 2));
      var y0 = Math.max(0, Math.floor(cy - r * 2)), y1 = Math.min(S - 1, Math.ceil(cy + r * 2));
      var k = 1 / (2 * r * r * 0.5);
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        var dx = x - cx, dy = y - cy;
        var i = y * S + x;
        depth[i] = Math.min(MAX, depth[i] + amount * Math.exp(-(dx * dx + dy * dy) * k));
      }
    }

    function covered() {
      for (var i = 0; i < depth.length; i++) if (depth[i] < COVER) return false;
      return true;
    }

    function spawn() {
      // land where the snow is thinnest of a few random spots, so it covers evenly
      var bx = 0, by = 0, best = Infinity;
      for (var t = 0; t < 5; t++) {
        var x = Math.random() * S, y = Math.random() * S;
        var d = at(Math.floor(x), Math.floor(y));
        if (d < best) { best = d; bx = x; by = y; }
      }
      flakes.push({
        tx: bx, ty: by,
        z: 1,                                    // 1 = close to the viewer, 0 = on the photo
        speed: 0.037 + Math.random() * 0.029,
        sway: Math.random() * Math.PI * 2,
        size: 1.6 + Math.random() * 1.6
      });
    }

    function render() {
      // Snow layer: opacity from depth, light from the upper left via the surface slope.
      var data = img.data;
      for (var y = 0; y < S; y++) {
        for (var x = 0; x < S; x++) {
          var i = y * S + x, d = depth[i], o = i * 4;
          if (d < 0.02) { data[o + 3] = 0; continue; }
          var sx = at(x > 0 ? x - 1 : x, y) - at(x < S - 1 ? x + 1 : x, y);
          var sy = at(x, y > 0 ? y - 1 : y) - at(x, y < S - 1 ? y + 1 : y);
          var lit = 236 + (sx + sy) * 26 + grain[i] + Math.min(d, 1.5) * 8;
          lit = lit > 255 ? 255 : lit < 196 ? 196 : lit;
          data[o] = lit - 6; data[o + 1] = lit - 3; data[o + 2] = Math.min(255, lit + 4);
          var a = d / COVER;
          data[o + 3] = (a >= 1 ? 1 : a * a * (3 - 2 * a)) * 255;
        }
      }
      lctx.putImageData(img, 0, 0);
      ctx.clearRect(0, 0, S, S);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(layer, 0, 0, S, S);

      // Falling flakes: big, soft and faint up close, small and crisp as they reach the photo.
      for (var f = 0; f < flakes.length; f++) {
        var p = flakes[f], z = p.z;
        var spread = 1 + z * 0.7;                 // perspective: near flakes sit farther from center
        var x = 60 + (p.tx - 60) * spread + Math.sin(p.sway) * 4 * z;
        var y = 60 + (p.ty - 60) * spread + Math.cos(p.sway * 0.7) * 3 * z;
        var r = p.size * (1 + z * 3.2);
        ctx.globalAlpha = 0.35 + (1 - z) * 0.6;
        ctx.drawImage(flake, x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      raf = 0;
      var dt = prev ? Math.min(now - prev, 50) / (1000 / 60) : 1;   // 1 = one 60 Hz frame
      prev = now;
      if (snowing) {
        var t = (now - started) / 1000;
        if (t < 2.45 && !covered()) {
          owed += (t < 0.29 ? 6.1 : 16.3) * dt;   // a light start, then it really comes down
          for (; owed >= 1; owed--) spawn();
        } else if (!flakes.length) snowing = false;
      }
      flakes = flakes.filter(function (p) {
        p.z -= p.speed * dt;
        p.sway += 0.05 * dt;
        if (p.z > 0) return true;
        splat(p.tx, p.ty, 2.2 + Math.random() * 2.6, 0.45 + Math.random() * 0.45);
        return false;
      });
      if (melting) {
        var left = false;
        for (var i = 0; i < depth.length; i++) {
          var d = depth[i] * Math.pow(0.9, dt) - 0.02 * dt;
          depth[i] = d > 0 ? d : 0;
          if (d > 0) left = true;
        }
        if (!left) melting = false;
      }
      any = false;
      for (var j = 0; j < depth.length; j += 7) if (depth[j] > 0.05) { any = true; break; }
      egg.classList.toggle('snowy', any || snowing);
      render();
      if (snowing || melting || flakes.length) wake(); else prev = 0;
    }

    function wake() { if (!raf) raf = requestAnimationFrame(frame); }

    // Plow snow out of a circle and heap it just ahead of the cursor, like brushing a windshield.
    function push(px, py, vx, vy) {
      var R = RADIUS, R2 = (R + 7) * (R + 7);
      var x0 = Math.max(0, Math.floor(px - R - 7)), x1 = Math.min(S - 1, Math.ceil(px + R + 7));
      var y0 = Math.max(0, Math.floor(py - R - 7)), y1 = Math.min(S - 1, Math.ceil(py + R + 7));
      var sp = Math.sqrt(vx * vx + vy * vy), mx = sp > 0.5 ? vx / sp : 0, my = sp > 0.5 ? vy / sp : 0;
      var removed = 0, x, y, dx, dy, dist, i;
      for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
        i = y * S + x;
        dx = x - px; dy = y - py;
        dist = Math.sqrt(dx * dx + dy * dy) + grain[i] * 0.3;   // ragged edge, not a clean circle
        if (dist >= R) continue;
        var w = dist < R - 3 ? 1 : (R - dist) / 3;
        var take = depth[i] * w * (0.86 + grain[i] * 0.012);   // leaves a thin dusting behind
        depth[i] -= take;
        removed += take;
      }
      if (removed < 0.01) return;
      var total = 0, weights = [];
      for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
        dx = x - px; dy = y - py;
        if (dx * dx + dy * dy > R2) continue;
        dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < R) continue;
        var ring = Math.exp(-Math.pow(dist - (R + 2.5), 2) / 4);
        var ahead = sp > 0.5 ? Math.max(0.08, (dx * mx + dy * my) / dist) : 1;
        var wgt = ring * ahead * ahead;
        if (wgt > 0.001) { weights.push(y * S + x, wgt); total += wgt; }
      }
      for (var q = 0; q < weights.length; q += 2) {
        i = weights[q];
        depth[i] = Math.min(MAX, depth[i] + removed * weights[q + 1] / total);
      }
      wake();
    }

    egg.addEventListener('click', function () {
      if (!snowing && covered()) { melting = true; wake(); return; }
      track('portrait_snow');
      melting = false;
      if (reduce) {
        for (var i = 0; i < depth.length; i++) depth[i] = Math.max(depth[i], 1 + Math.random() * 0.3);
        wake();
        return;
      }
      snowing = true;
      started = performance.now();
      owed = 0;
      wake();
    });

    egg.addEventListener('pointermove', function (e) {
      var r = egg.getBoundingClientRect();
      var px = (e.clientX - r.left) * (S / r.width);
      var py = (e.clientY - r.top) * (S / r.height);
      var vx = last ? px - last.x : 0, vy = last ? py - last.y : 0;
      last = { x: px, y: py };
      if (any || snowing) push(px, py, vx, vy);
    });
    egg.addEventListener('pointerleave', function () { last = null; });
    window.addEventListener('resize', function () { size(); render(); });
  }

  // "+" in the footer reveals organizations, books and patents.
  var plus = document.querySelector('.plus');
  var clients = document.getElementById('clients');
  var foot = document.getElementById('contact');
  var closing = false;

  var scrollBehavior = reduce ? 'auto' : 'smooth';

  if (plus && clients) {
    // Keep the button in sync if the browser opens the section itself (find in page).
    clients.addEventListener('toggle', function () {
      if (!closing) plus.setAttribute('aria-expanded', clients.open ? 'true' : 'false');
    });
    plus.addEventListener('click', function () {
      if (clients.open) {
        if (closing) return;
        closing = true;
        plus.setAttribute('aria-expanded', 'false');
        clients.classList.add('out');
        if (foot) foot.scrollIntoView({ behavior: scrollBehavior, block: 'end' });
        setTimeout(function () {
          clients.open = false;
          clients.classList.remove('out');
          closing = false;
        }, reduce ? 0 : 460);
        return;
      }
      clients.open = true;
      plus.setAttribute('aria-expanded', 'true');
      track('clients_open');
      setTimeout(function () {
        clients.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
      }, 80);
    });
  }

  // GA4 events for contact links (mailto clicks are not tracked automatically).
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-track]');
    if (a) track(a.getAttribute('data-track'), { link_url: a.href });
  });
})();
