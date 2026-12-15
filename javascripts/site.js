/* ebenoit.com, 2027 redesign */
(function () {
  'use strict';

  function track(name, params) {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  }

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Portrait easter egg: click and snow piles up over the portrait.
  // Hover (or drag on touch) to push it away. Click when fully buried to shake it all off.
  var egg = document.querySelector('.egg');
  var canvas = egg && egg.querySelector('.snow');
  if (canvas && canvas.getContext) initSnow(egg, canvas);

  function initSnow(egg, canvas) {
    var S = 120;          // portrait size, CSS px
    var P = 48;           // canvas overhang on each side, so snow can fall in and fly out
    var CELL = 3;         // one snow grain
    var N = S / CELL;     // grains per row and column
    var RADIUS = 15;      // brush size of the cursor
    var W = S + P * 2;
    var SHADES = ['#FFFFFF', '#FFFFFF', '#F8F9FB', '#EEF1F5'];

    var ctx = canvas.getContext('2d');
    var grid = new Uint8Array(N * N);       // 0 empty, 1 to 4 a settled grain and its shade
    var jx = new Float32Array(N * N);
    var jy = new Float32Array(N * N);
    var count = 0;
    var flakes = [];                        // falling, will settle
    var loose = [];                         // pushed off, fly out and fade
    var snowing = false;
    var raf = 0;
    var last = null;                        // last pointer position, for push direction

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = W * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();

    function idx(x, y) { return y * N + x; }
    function filled(x, y) { return y >= N || x < 0 || x >= N || grid[idx(x, y)] > 0; }

    function settle(x, y) {
      var i = idx(x, y);
      if (grid[i]) return;
      grid[i] = 1 + Math.floor(Math.random() * SHADES.length);
      jx[i] = (Math.random() - 0.5) * 1.6;
      jy[i] = (Math.random() - 0.5) * 1.6;
      count++;
    }

    function topEmpty(x) {             // lowest empty cell in a column, or -1 if full
      for (var y = N - 1; y >= 0; y--) if (!grid[idx(x, y)]) return y;
      return -1;
    }

    function spawn() {
      var x;
      for (var t = 0; t < 6; t++) {    // prefer columns that still have room
        x = Math.floor(Math.random() * N);
        if (topEmpty(x) >= 0) break;
      }
      flakes.push({
        x: P + (x + 0.5) * CELL + (Math.random() - 0.5) * CELL,
        y: P - 8 - Math.random() * 40,
        vy: 2.2 + Math.random() * 2,
        sway: Math.random() * Math.PI * 2,
        r: 1.1 + Math.random() * 1.2
      });
    }

    function stepFlake(f) {
      f.sway += 0.08;
      var dx = Math.sin(f.sway) * 0.35;
      var steps = Math.ceil(f.vy / CELL);
      for (var s = 0; s < steps; s++) {
        f.y += f.vy / steps;
        f.x += dx / steps;
        var gx = Math.max(0, Math.min(N - 1, Math.floor((f.x - P) / CELL)));
        var gy = Math.floor((f.y - P) / CELL);
        if (gy < 0) continue;
        if (gy >= N) gy = N - 1;
        if (grid[idx(gx, gy)]) {                 // landed inside the pile: drop onto it
          var top = topEmpty(gx);
          if (top < 0) {
            // column full: roll to a neighbor with room, or melt away
            var nb = gx > 0 && topEmpty(gx - 1) >= 0 ? gx - 1 : (gx < N - 1 && topEmpty(gx + 1) >= 0 ? gx + 1 : -1);
            if (nb < 0) return false;
            gx = nb; top = topEmpty(gx);
          }
          settle(gx, top);
          return false;
        }
        if (filled(gx, gy + 1)) {                // resting on something: slide down a slope if it can
          var dir = Math.random() < 0.5 ? -1 : 1;
          if (gy + 1 < N && !filled(gx + dir, gy + 1)) { f.x += dir * CELL; continue; }
          if (gy + 1 < N && !filled(gx - dir, gy + 1)) { f.x -= dir * CELL; continue; }
          settle(gx, gy);
          return false;
        }
      }
      return true;
    }

    function push(px, py, vx, vy) {
      var r2 = RADIUS * RADIUS;
      var x0 = Math.max(0, Math.floor((px - P - RADIUS) / CELL));
      var x1 = Math.min(N - 1, Math.floor((px - P + RADIUS) / CELL));
      var y0 = Math.max(0, Math.floor((py - P - RADIUS) / CELL));
      var y1 = Math.min(N - 1, Math.floor((py - P + RADIUS) / CELL));
      var moved = false;
      for (var y = y0; y <= y1; y++) {
        for (var x = x0; x <= x1; x++) {
          var i = idx(x, y);
          if (!grid[i]) continue;
          var cx = P + (x + 0.5) * CELL, cy = P + (y + 0.5) * CELL;
          var dx = cx - px, dy = cy - py, d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          if (!reduce) {
            var d = Math.sqrt(d2) || 1, kick = 1.6 + Math.random() * 2.4;
            loose.push({
              x: cx, y: cy,
              vx: dx / d * kick + vx * 0.3 + (Math.random() - 0.5),
              vy: dy / d * kick + vy * 0.3 - Math.random() * 1.6,
              r: 1.2 + Math.random() * 1.3,
              life: 1
            });
          }
          grid[i] = 0;
          count--;
          moved = true;
        }
      }
      if (moved) wake();
    }

    function shakeOff() {
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var i = idx(x, y);
        if (!grid[i]) continue;
        if (!reduce && Math.random() < 0.6) {
          loose.push({
            x: P + (x + 0.5) * CELL, y: P + (y + 0.5) * CELL,
            vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 3,
            r: 1.2 + Math.random() * 1.3, life: 1
          });
        }
        grid[i] = 0;
      }
      count = 0;
      wake();
    }

    function draw() {
      ctx.clearRect(0, 0, W, W);

      // Settled snow, clipped to the rounded portrait frame
      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(P, P, S, S, 20); else ctx.rect(P, P, S, S);
      ctx.clip();
      if (count) {
        // soft shadow line under the snow's surface
        ctx.fillStyle = 'rgba(60,70,90,.18)';
        ctx.beginPath();
        for (var x = 0; x < N; x++) {
          var t = topEmpty(x) + 1;
          if (t < N && grid[idx(x, t)]) ctx.rect(P + x * CELL - 0.5, P + t * CELL + 1.5, CELL + 1, 3);
        }
        ctx.fill();
        for (var s = 1; s <= SHADES.length; s++) {
          ctx.fillStyle = SHADES[s - 1];
          ctx.beginPath();
          for (var i = 0; i < grid.length; i++) {
            if (grid[i] !== s) continue;
            var cx = P + (i % N + 0.5) * CELL + jx[i], cy = P + (Math.floor(i / N) + 0.5) * CELL + jy[i];
            ctx.moveTo(cx + CELL * 0.95, cy);
            ctx.arc(cx, cy, CELL * 0.95, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
      ctx.restore();

      // Falling and pushed flakes, unclipped
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      for (var f = 0; f < flakes.length; f++) {
        ctx.moveTo(flakes[f].x + flakes[f].r, flakes[f].y);
        ctx.arc(flakes[f].x, flakes[f].y, flakes[f].r, 0, Math.PI * 2);
      }
      ctx.fill();
      for (var l = 0; l < loose.length; l++) {
        var p = loose[l];
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function frame() {
      raf = 0;
      if (snowing) {
        if (count + flakes.length < N * N) for (var k = 0; k < 11; k++) spawn();
        else if (!flakes.length) snowing = false;
      }
      flakes = flakes.filter(stepFlake);
      if (snowing && count >= N * N && !flakes.length) snowing = false;
      loose = loose.filter(function (p) {
        p.vy += 0.22; p.vx *= 0.985;
        p.x += p.vx; p.y += p.vy;
        p.life -= 0.022;
        return p.life > 0 && p.y < W + 10 && p.x > -10 && p.x < W + 10;
      });
      egg.classList.toggle('snowy', count > 0);
      draw();
      if (snowing || flakes.length || loose.length) wake();
    }

    function wake() { if (!raf) raf = requestAnimationFrame(frame); }

    egg.addEventListener('click', function () {
      if (count >= N * N && !snowing) { shakeOff(); return; }
      track('portrait_snow');
      if (reduce) {
        for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) settle(x, y);
        wake();
        return;
      }
      snowing = true;
      wake();
    });

    egg.addEventListener('pointermove', function (e) {
      var r = egg.getBoundingClientRect();
      var px = (e.clientX - r.left) * (S / r.width) + P;
      var py = (e.clientY - r.top) * (S / r.height) + P;
      var vx = last ? px - last.x : 0, vy = last ? py - last.y : 0;
      last = { x: px, y: py };
      if (count) push(px, py, vx, vy);
    });
    egg.addEventListener('pointerleave', function () { last = null; });
    window.addEventListener('resize', function () { size(); draw(); });
  }

  // "+" in the footer reveals organizations, books and patents.
  var plus = document.querySelector('.plus');
  var clients = document.getElementById('clients');
  var foot = document.getElementById('contact');
  var closing = false;

  var scrollBehavior = reduce ? 'auto' : 'smooth';

  if (plus && clients) {
    plus.addEventListener('click', function () {
      var open = plus.getAttribute('aria-expanded') === 'true';
      if (open) {
        if (closing) return;
        closing = true;
        plus.setAttribute('aria-expanded', 'false');
        clients.classList.add('out');
        if (foot) foot.scrollIntoView({ behavior: scrollBehavior, block: 'end' });
        setTimeout(function () {
          clients.hidden = true;
          clients.classList.remove('out');
          closing = false;
        }, reduce ? 0 : 460);
        return;
      }
      clients.hidden = false;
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
