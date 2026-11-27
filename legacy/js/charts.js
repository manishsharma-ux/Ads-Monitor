/* ADS Monitor — small hand-made SVG charts + tooltip (no chart library needed) */
(function (AD) {
  'use strict';
  var esc = AD.esc, F = AD.fmt;
  AD.charts = {};

  /* ---------- tooltip ---------- */
  var tipEl = null;
  function tip() { return tipEl || (tipEl = document.getElementById('tip')); }
  AD.tip = {
    show: function (html, ev) {
      var t = tip(); if (!t) return;
      t.innerHTML = html; t.hidden = false;
      AD.tip.move(ev);
    },
    move: function (ev) {
      var t = tip(); if (!t || t.hidden) return;
      var pad = 14, w = t.offsetWidth, h = t.offsetHeight;
      var x = ev.clientX + pad, y = ev.clientY + pad;
      if (x + w > window.innerWidth - 8) x = ev.clientX - w - pad;
      if (y + h > window.innerHeight - 8) y = ev.clientY - h - pad;
      t.style.left = Math.max(8, x) + 'px'; t.style.top = Math.max(8, y) + 'px';
    },
    hide: function () { var t = tip(); if (t) t.hidden = true; }
  };

  function logTicks(min, max) {
    var t = [];
    for (var e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
      [1, 2, 5].forEach(function (m) { var v = m * Math.pow(10, e); if (v >= min && v <= max) t.push(v); });
    }
    return t;
  }
  function niceLinear(max, count) {
    if (!(max > 0)) return [0];
    var raw = max / (count || 4), mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var step = [1, 2, 2.5, 5, 10].map(function (s) { return s * mag; }).filter(function (s) { return s >= raw; })[0];
    var out = []; for (var v = 0; v <= max + 1e-9; v += step) out.push(v);
    return out;
  }
  function shortMoney(v) {
    var c = AD.currency, a = Math.abs(v);
    if (c === '₹') {
      if (a >= 1e7) return c + +(v / 1e7).toFixed(1) + 'Cr';
      if (a >= 1e5) return c + +(v / 1e5).toFixed(1) + 'L';
    } else if (a >= 1e6) return c + +(v / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return c + +(v / 1e3).toFixed(1) + 'k';
    return c + Math.round(v);
  }
  AD.shortMoney = shortMoney;

  /* ---------- scatter: spend (x, log) vs ROAS (y, log) ---------- */
  AD.charts.scatter = function (el, pts, o) {
    if (!el) return;
    var W = Math.max(300, el.clientWidth || 600), H = o.height || 360;
    var M = { l: 46, r: 14, t: 14, b: 44 };
    var xs = pts.map(function (p) { return p.x; }).filter(function (v) { return v > 0; });
    var ys = pts.map(function (p) { return p.y; }).filter(function (v) { return v > 0; }).concat([o.target, o.be].filter(Boolean));
    if (!xs.length) { el.innerHTML = '<p class="muted">No spend data to plot.</p>'; return; }
    var x0 = AD.minOf(xs) / 1.5, x1 = AD.maxOf(xs) * 1.5, y0 = AD.minOf(ys) / 1.6, y1 = AD.maxOf(ys) * 1.5;
    var lx0 = Math.log(x0), lx1 = Math.log(x1), ly0 = Math.log(y0), ly1 = Math.log(y1);
    var sx = function (v) { return M.l + (Math.log(v) - lx0) / (lx1 - lx0) * (W - M.l - M.r); };
    var sy = function (v) { return H - M.b - (Math.log(Math.max(v, y0)) - ly0) / (ly1 - ly0) * (H - M.t - M.b); };
    var maxR = AD.maxOf(pts.map(function (p) { return p.r || 0; }).concat([1]));
    var rad = function (r) { return 5 + Math.sqrt((r || 0) / maxR) * 9; };

    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" role="img" aria-label="Spend vs ROAS for each product">';
    // grid + y ticks
    logTicks(y0, y1).forEach(function (t) {
      var y = sy(t);
      s += '<line class="grid" x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + y + '" y2="' + y + '"/>';
      s += '<text class="tick" x="' + (M.l - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + t + '</text>';
    });
    logTicks(x0, x1).forEach(function (t) {
      var x = sx(t);
      s += '<line class="grid" x1="' + x + '" x2="' + x + '" y1="' + M.t + '" y2="' + (H - M.b) + '"/>';
      s += '<text class="tick" x="' + x + '" y="' + (H - M.b + 16) + '" text-anchor="middle">' + esc(shortMoney(t)) + '</text>';
    });
    s += '<line class="axis" x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + (H - M.b) + '" y2="' + (H - M.b) + '"/>';
    s += '<text class="ax-title" x="' + ((W + M.l) / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Amount spent (log scale) →</text>';
    s += '<text class="ax-title" transform="translate(12,' + ((H - M.b + M.t) / 2) + ') rotate(-90)" text-anchor="middle">ROAS (log scale) →</text>';
    // reference lines
    [{ v: o.target, c: 'ref-target', l: 'Target ' + F.x(o.target) }, { v: o.be, c: 'ref-be', l: 'Break-even ' + F.x(o.be) }].forEach(function (r) {
      if (!(r.v > 0)) return;
      var y = sy(r.v);
      s += '<line class="ref ' + r.c + '" x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + y + '" y2="' + y + '"/>';
      s += '<text class="ref-label" x="' + (W - M.r - 4) + '" y="' + (y - 5) + '" text-anchor="end">' + esc(r.l) + '</text>';
    });
    // points, big first so small ones stay on top
    var order = pts.map(function (p, i) { return i; }).filter(function (i) { return pts[i].x > 0; })
      .sort(function (a, b) { return (pts[b].r || 0) - (pts[a].r || 0); });
    order.forEach(function (i) {
      var p = pts[i];
      s += '<circle class="pt ' + p.cls + (p.y > 0 ? '' : ' zero') + '" data-i="' + i + '" cx="' + sx(p.x).toFixed(1) + '" cy="' + sy(p.y || y0).toFixed(1) + '" r="' + rad(p.r).toFixed(1) + '"/>';
    });
    s += '</svg>';
    el.innerHTML = s;

    el.onmousemove = function (ev) {
      var c = ev.target.closest && ev.target.closest('circle.pt');
      if (!c) { AD.tip.hide(); return; }
      AD.tip.show(pts[+c.getAttribute('data-i')].html, ev);
    };
    el.onmouseleave = function () { AD.tip.hide(); };
    el.onclick = function (ev) {
      var c = ev.target.closest && ev.target.closest('circle.pt');
      if (c && o.onClick) { AD.tip.hide(); o.onClick(pts[+c.getAttribute('data-i')]); }
    };
  };

  /* ---------- line chart for daily trends (one measure per chart) ---------- */
  AD.charts.line = function (el, pts, o) {
    if (!el) return;
    pts = pts.filter(function (p) { return AD.isNum(p.y); });
    if (pts.length < 2) { el.innerHTML = '<p class="muted">Not enough days to draw a trend.</p>'; return; }
    var W = Math.max(260, el.clientWidth || 400), H = o.height || 180;
    var M = { l: 46, r: 12, t: 12, b: 26 };
    var t0 = pts[0].x.getTime(), t1 = pts[pts.length - 1].x.getTime();
    var ymax = AD.maxOf(pts.map(function (p) { return p.y; }).concat((o.refs || []).map(function (r) { return r.y; }))) * 1.12 || 1;
    var ticks = niceLinear(ymax, 3); ymax = Math.max(ymax, ticks[ticks.length - 1]);
    var sx = function (t) { return M.l + (t - t0) / ((t1 - t0) || 1) * (W - M.l - M.r); };
    var sy = function (v) { return H - M.b - v / ymax * (H - M.t - M.b); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" role="img" aria-label="' + esc(o.label || 'trend') + '">';
    ticks.forEach(function (t) {
      s += '<line class="grid" x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + sy(t) + '" y2="' + sy(t) + '"/>';
      s += '<text class="tick" x="' + (M.l - 6) + '" y="' + (sy(t) + 4) + '" text-anchor="end">' + esc(o.fmtAxis ? o.fmtAxis(t) : t) + '</text>';
    });
    s += '<line class="axis" x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + (H - M.b) + '" y2="' + (H - M.b) + '"/>';
    [pts[0], pts[pts.length - 1]].forEach(function (p, i) {
      s += '<text class="tick" x="' + sx(p.x.getTime()) + '" y="' + (H - 8) + '" text-anchor="' + (i ? 'end' : 'start') + '">' + esc(p.x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })) + '</text>';
    });
    (o.refs || []).forEach(function (r) {
      s += '<line class="ref ' + (r.cls || 'ref-target') + '" x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + sy(r.y) + '" y2="' + sy(r.y) + '"/>';
      s += '<text class="ref-label" x="' + (W - M.r - 2) + '" y="' + (sy(r.y) - 4) + '" text-anchor="end">' + esc(r.label) + '</text>';
    });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + sx(p.x.getTime()).toFixed(1) + ',' + sy(p.y).toFixed(1); }).join('');
    s += '<path class="line" d="' + d + '"/>';
    s += '<line class="xhair" x1="0" x2="0" y1="' + M.t + '" y2="' + (H - M.b) + '" visibility="hidden"/>';
    s += '<circle class="hover-dot" r="4" cx="0" cy="0" visibility="hidden"/>';
    s += '<rect class="hit" x="' + M.l + '" y="' + M.t + '" width="' + (W - M.l - M.r) + '" height="' + (H - M.t - M.b) + '"/>';
    s += '</svg>';
    el.innerHTML = s;
    var svg = el.querySelector('svg'), xh = svg.querySelector('.xhair'), dot = svg.querySelector('.hover-dot');
    svg.querySelector('.hit').addEventListener('mousemove', function (ev) {
      var rect = svg.getBoundingClientRect(), mx = (ev.clientX - rect.left) * (W / rect.width);
      var best = pts[0], bd = Infinity;
      pts.forEach(function (p) { var dd = Math.abs(sx(p.x.getTime()) - mx); if (dd < bd) { bd = dd; best = p; } });
      var X = sx(best.x.getTime()), Y = sy(best.y);
      xh.setAttribute('x1', X); xh.setAttribute('x2', X); xh.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', X); dot.setAttribute('cy', Y); dot.setAttribute('visibility', 'visible');
      AD.tip.show('<b>' + esc(F.date(best.x)) + '</b><br>' + esc(o.label) + ': ' + esc(o.fmt(best.y)), ev);
    });
    svg.querySelector('.hit').addEventListener('mouseleave', function () {
      xh.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); AD.tip.hide();
    });
  };
})(window.AD);
