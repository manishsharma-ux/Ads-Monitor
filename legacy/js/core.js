/* ADS Monitor — shared helpers (namespace, formatting, storage) */
window.AD = window.AD || {};
(function (AD) {
  'use strict';

  AD.currency = '₹';

  AD.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  AD.isNum = function (v) { return typeof v === 'number' && isFinite(v); };

  AD.median = function (arr) {
    var a = arr.filter(AD.isNum).sort(function (x, y) { return x - y; });
    if (!a.length) return null;
    var m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };

  AD.minOf = function (arr) { return arr.reduce(function (m, v) { return v < m ? v : m; }, Infinity); };
  AD.maxOf = function (arr) { return arr.reduce(function (m, v) { return v > m ? v : m; }, -Infinity); };

  /* ---------- number formatting ---------- */
  function loc() { return AD.currency === '₹' ? 'en-IN' : 'en-US'; }

  var F = AD.fmt = {};

  F.money = function (v, opts) {
    if (!AD.isNum(v)) return '—';
    opts = opts || {};
    var c = AD.currency, a = Math.abs(v), sign = v < 0 ? '-' : '';
    if (opts.compact) {
      if (c === '₹') {
        if (a >= 1e7) return sign + c + (a / 1e7).toFixed(2) + ' Cr';
        if (a >= 1e5) return sign + c + (a / 1e5).toFixed(2) + ' L';
      } else if (a >= 1e6) {
        return sign + c + (a / 1e6).toFixed(2) + 'M';
      }
      if (a >= 1000) return sign + c + Math.round(a).toLocaleString(loc());
    }
    var dec = a < 10 || (c !== '₹' && a < 100) ? 2 : 0;
    return sign + c + a.toLocaleString(loc(), { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };

  F.pct = function (v, d) {
    if (!AD.isNum(v)) return '—';
    var p = v * 100;
    return p.toFixed(d != null ? d : (Math.abs(p) < 10 ? 2 : 1)) + '%';
  };

  F.x = function (v) {
    if (!AD.isNum(v)) return '—';
    return v.toFixed(Math.abs(v) >= 100 ? 0 : 2);
  };

  F.num = function (v) {
    if (!AD.isNum(v)) return '—';
    return Math.round(v).toLocaleString(loc());
  };

  F.mult = function (m) {
    if (!AD.isNum(m)) return '';
    if (m >= 1.995) return m.toFixed(1) + '× ROAS';
    return '+' + Math.round((m - 1) * 100) + '% ROAS';
  };

  F.date = function (d) {
    if (!(d instanceof Date) || isNaN(d)) return '—';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  F.month = function (d) {
    if (!(d instanceof Date) || isNaN(d)) return '—';
    return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  };

  F.metric = function (m, v) {
    var def = AD.METRICS && AD.METRICS[m];
    if (!def) return F.num(v);
    if (def.fmt === 'money') return F.money(v);
    if (def.fmt === 'pct') return F.pct(v);
    if (def.fmt === 'x') return F.x(v);
    if (def.fmt === 'dec') return AD.isNum(v) ? v.toFixed(2) : '—';
    return F.num(v);
  };

  /* ---------- browser storage (best effort; tool works without it) ---------- */
  AD.store = {
    get: function (k, d) {
      try { var v = localStorage.getItem('adsmon.' + k); return v == null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem('adsmon.' + k, JSON.stringify(v)); return true; }
      catch (e) { return false; }
    },
    del: function (k) { try { localStorage.removeItem('adsmon.' + k); } catch (e) { /* ignore */ } }
  };

  AD.hash = function (s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    return (h >>> 0).toString(36);
  };
})(window.AD);
