/* ADS Monitor — UI: pages, tables, cards, events */
(function (AD) {
  'use strict';
  var F = AD.fmt, esc = AD.esc, isNum = AD.isNum, M = AD.METRICS;

  var VERDICTS = {
    relaunch: { label: 'Relaunch', icon: '↻', desc: 'Paused winner — turn it back on' },
    scale: { label: 'Scale', icon: '▲', desc: 'Winner — add budget' },
    fix: { label: 'Fix', icon: '!', desc: 'Fixable — work on the weak lever' },
    kill: { label: 'Stop', icon: '✕', desc: 'Losing money, no easy fix' },
    test: { label: 'Need data', icon: '…', desc: 'Too little spend to judge' }
  };
  var V_ORDER = ['relaunch', 'scale', 'fix', 'kill', 'test'];
  var STATUS = {
    strong: { icon: '▲', label: 'Strong' }, ok: { icon: '●', label: 'OK' },
    weak: { icon: '▼', label: 'Weak' }, critical: { icon: '▼▼', label: 'Very weak' }, na: { icon: '–', label: 'n/a' }
  };

  var DEFAULT_SETTINGS = { breakEven: 3, target: '', minSpend: 2000, decay: 0.25, country: 'IN', groupBy: 'product' };
  var S = AD.state = {
    table: null, fileName: '', isSample: false, mapping: null, norm: null, model: null,
    settings: Object.assign({}, DEFAULT_SETTINGS, AD.store.get('settings', {})),
    page: 'data', sel: null, filter: { verdict: '', q: '', sort: 'spend', dir: -1 }, mounts: [], error: ''
  };

  var $ = function (s, el) { return (el || document).querySelector(s); };

  /* ================= data ================= */
  function sigOf(headers) { return 'map:' + AD.hash(headers.map(function (h) { return h.toLowerCase(); }).join('|')); }

  function setTable(table, fileName, isSample, quiet) {
    S.table = table; S.fileName = fileName; S.isSample = !!isSample; S.error = '';
    var saved = AD.store.get(sigOf(table.headers), null);
    S.mapping = saved || AD.autoMap(table.headers);
    if (!quiet) {
      var ok = AD.store.set('table', { table: table, fileName: fileName, isSample: !!isSample });
      if (!ok) S.error = 'File is too big for the browser to remember — it works now, but you will need to drop it again next time.';
    }
    recompute();
  }

  function recompute() {
    S.model = null; S.norm = null;
    if (!S.table) return;
    S.norm = AD.normalize(S.table, S.mapping);
    AD.currency = S.norm.currency;
    if (S.norm.rows.length && !S.norm.missing.length) S.model = AD.analyze(S.norm.rows, S.settings);
  }

  function handleFile(file) {
    if (!file) return;
    AD.readFile(file).then(function (t) {
      if (!t.headers.length || !t.rows.length) throw new Error('No rows found in this file.');
      setTable(t, file.name, false);
      go(S.model ? 'overview' : 'data');
      toast(S.model ? 'Loaded ' + F.num(S.norm.rows.length) + ' rows' : 'Loaded — please check the column mapping');
    }).catch(function (e) { S.error = e.message || String(e); go('data'); render(); });
  }

  /* ================= routing ================= */
  function go(h) { if (location.hash.slice(1) === h) route(); else location.hash = h; }
  function route() {
    var h = decodeURIComponent(location.hash.slice(1));
    var parts = h.split('/');
    var page = parts[0] || (S.model ? 'overview' : 'data');
    if (['overview', 'doctor', 'dna', 'data'].indexOf(page) < 0) page = 'overview';
    if (!S.model) page = 'data';
    var changed = page !== S.page;
    S.page = page;
    if (parts.length > 1) S.sel = parts.slice(1).join('/');
    render();
    if (changed || page === 'doctor') window.scrollTo(0, 0);
  }

  /* ================= render ================= */
  function render() {
    document.querySelectorAll('[data-page]').forEach(function (t) {
      t.classList.toggle('on', t.getAttribute('data-page') === S.page);
      t.toggleAttribute('disabled', !S.model && t.getAttribute('data-page') !== 'data');
    });
    var src = $('#source');
    if (src) src.innerHTML = S.table ? esc(S.fileName) + (S.isSample ? ' <span class="pill">sample</span>' : '') : 'No data loaded';
    S.mounts = [];
    var fn = { overview: pageOverview, doctor: pageDoctor, dna: pageDNA, data: pageData }[S.page] || pageData;
    $('#view').innerHTML = fn();
    S.mounts.forEach(function (m) { m(); });
  }

  /* ---------- small pieces ---------- */
  function badge(v, small) {
    var x = VERDICTS[v];
    return '<span class="badge v-' + v + (small ? ' sm' : '') + '"><i aria-hidden="true">' + x.icon + '</i>' + x.label + '</span>';
  }
  function statusChip(s) {
    var x = STATUS[s] || STATUS.na;
    return '<span class="st st-' + s + '"><i aria-hidden="true">' + x.icon + '</i>' + x.label + '</span>';
  }
  function kpi(label, value, sub, cls) {
    return '<div class="kpi ' + (cls || '') + '"><div class="kpi-l">' + label + '</div><div class="kpi-v">' + value + '</div>' + (sub ? '<div class="kpi-s">' + sub + '</div>' : '') + '</div>';
  }
  function roasCls(r, ctx) { return !isNum(r) ? '' : r >= ctx.target ? 'r-good' : r >= ctx.be ? 'r-ok' : 'r-bad'; }
  function pname(p) { return esc(p.product); }
  function productTip(p) {
    return '<b>' + esc(p.product) + '</b>' + (p.sku ? ' <span class="muted">' + esc(p.sku) + '</span>' : '') +
      '<br>Spend ' + esc(F.money(p.spend)) + ' · ROAS <b>' + esc(F.x(p.roas)) + '</b>' +
      '<br>Orders ' + esc(F.num(p.purchases)) + ' · Cost/order ' + esc(F.money(p.cpp)) +
      '<br>' + VERDICTS[p.diag.verdict].label + ' — ' + esc(p.diag.headline);
  }

  /* ================= OVERVIEW ================= */
  function pageOverview() {
    var md = S.model, P = md.products, ctx = md.ctx, T = md.totals, f = S.filter;
    var counts = {}; V_ORDER.forEach(function (v) { counts[v] = 0; });
    P.forEach(function (p) { counts[p.diag.verdict]++; });

    S.mounts.push(function () {
      AD.charts.scatter($('#scatter'), P.filter(function (p) { return p.spend > 0; }).map(function (p) {
        return { x: p.spend, y: p.roas, r: p.purchases, cls: 'v-' + p.diag.verdict, key: p.key, html: productTip(p) };
      }), { target: ctx.target, be: ctx.be, onClick: function (pt) { go('doctor/' + encodeURIComponent(pt.key)); } });
    });

    var chips = V_ORDER.map(function (v) {
      return '<button class="chip v-' + v + (f.verdict === v ? ' on' : '') + '" data-action="filter" data-v="' + v + '"><i class="dot"></i>' + VERDICTS[v].label + ' <b>' + counts[v] + '</b></button>';
    }).join('');

    return '' +
      '<section class="kpis">' +
      kpi('Ad spend', F.money(T.spend, { compact: true }), F.num(P.length) + ' products · ' + F.num(md.rows.length) + ' rows') +
      kpi('Revenue', F.money(T.revenue, { compact: true }), 'Purchase conversion value') +
      kpi('ROAS', F.x(T.roas), 'Target ' + F.x(ctx.target) + ' · Break-even ' + F.x(ctx.be), roasCls(T.roas, ctx)) +
      kpi('Orders', F.num(T.purchases), 'Cost per order ' + F.money(T.cpp)) +
      kpi('Avg order value', F.money(T.aov), 'CPM ' + F.money(T.cpm) + ' · CTR ' + F.pct(T.ctr)) +
      '</section>' +
      '<section class="grid-2 ov">' +
      '<div class="card"><div class="card-h"><h3>Every product — spend vs ROAS</h3><p>Top-left = winners you under-funded. Bottom-right = money burners. Click a dot to open the product.</p></div>' +
      '<div class="chips">' + chips + '</div><div id="scatter" class="chart"></div></div>' +
      '<div class="card">' + priorities() + '</div>' +
      '</section>' +
      productTable(P, ctx);
  }

  function priorities() {
    var P = S.model.products, ctx = S.model.ctx;
    var win = ctx.dna.opportunities.slice(0, 4);
    var fixes = P.filter(function (p) { return p.diag.verdict === 'fix' && p.diag.whatIf.length; })
      .map(function (p) { return { p: p, gain: (p.diag.whatIf[0].roas - p.roas) * p.spend }; })
      .sort(function (a, b) { return b.gain - a.gain; }).slice(0, 4);
    var stops = P.filter(function (p) { return p.diag.verdict === 'kill'; }).sort(function (a, b) { return b.spend - a.spend; }).slice(0, 4);
    var link = function (p, body) { return '<li><a href="#doctor/' + encodeURIComponent(p.key) + '"><b>' + pname(p) + '</b><span>' + body + '</span></a></li>'; };
    var h = '<div class="card-h"><h3>What to do first</h3><p>Ranked by money at stake.</p></div>';
    h += '<div class="prio"><h4>' + badge('relaunch', true) + ' Sell more of your winners</h4>';
    h += win.length ? '<ul>' + win.map(function (p) {
      var hr = p.diag.scale.headroom;
      return link(p, 'ROAS ' + F.x(p.roas) + ' on only ' + F.money(p.spend, { compact: true }) + (hr ? ' → est. +' + F.money(hr.extraRev, { compact: true }) + ' revenue if scaled' : ''));
    }).join('') + '</ul>' : '<p class="muted">No product beats the target ROAS yet.</p>';
    h += '</div><div class="prio"><h4>' + badge('fix', true) + ' Quick fixes</h4>';
    h += fixes.length ? '<ul>' + fixes.map(function (x) {
      var w = x.p.diag.whatIf[0];
      return link(x.p, 'Fix ' + M[w.lever].label + ' → ROAS ' + F.x(x.p.roas) + ' to ' + F.x(w.roas));
    }).join('') + '</ul>' : '<p class="muted">Nothing in the "fix" bucket.</p>';
    h += '</div><div class="prio"><h4>' + badge('kill', true) + ' Stop / don\'t relaunch</h4>';
    h += stops.length ? '<ul>' + stops.map(function (p) {
      return link(p, 'ROAS ' + F.x(p.roas) + ' after ' + F.money(p.spend, { compact: true }) + ' spend · ' + esc(p.diag.headline));
    }).join('') + '</ul>' : '<p class="muted">No clear money burners.</p>';
    return h + '</div>';
  }

  var COLS = [
    { k: 'product', label: 'Product', txt: true },
    { k: 'verdict', label: 'Verdict', txt: true },
    { k: 'spend', label: 'Spend' }, { k: 'roas', label: 'ROAS' }, { k: 'purchases', label: 'Orders' },
    { k: 'cpp', label: 'Cost / order' }, { k: 'aov', label: 'AOV' }, { k: 'cpm', label: 'CPM', st: 1 },
    { k: 'hook', label: 'Hook', st: 1 }, { k: 'hold', label: 'Hold', st: 1 }, { k: 'ctr', label: 'CTR', st: 1 },
    { k: 'cvr', label: 'Conv.', st: 1 }, { k: 'insight', label: 'Main reason', txt: true }
  ];

  function productTable(P, ctx) {
    var f = S.filter, q = f.q.toLowerCase();
    var list = P.filter(function (p) {
      return (!f.verdict || p.diag.verdict === f.verdict) &&
        (!q || (p.product + ' ' + (p.sku || '') + ' ' + p.buyers.join(' ')).toLowerCase().indexOf(q) >= 0);
    });
    var val = function (p, k) {
      if (k === 'product') return p.product.toLowerCase();
      if (k === 'verdict') return V_ORDER.indexOf(p.diag.verdict);
      if (k === 'insight') return p.diag.headline;
      return isNum(p[k]) ? p[k] : -Infinity;
    };
    list.sort(function (a, b) { var x = val(a, f.sort), y = val(b, f.sort); return (x > y ? 1 : x < y ? -1 : 0) * f.dir; });
    var cols = COLS.filter(function (c) { return !((c.k === 'hook' && !ctx.has.hook) || (c.k === 'hold' && !ctx.has.hold)); });
    var head = cols.map(function (c) {
      var on = f.sort === c.k;
      return '<th class="' + (c.txt ? 'txt' : 'num') + (on ? ' sorted' : '') + '"><button data-action="sort" data-k="' + c.k + '">' + c.label + (on ? (f.dir < 0 ? ' ↓' : ' ↑') : '') + '</button></th>';
    }).join('');
    var body = list.map(function (p) {
      return '<tr data-action="open" data-key="' + esc(p.key) + '" tabindex="0">' + cols.map(function (c) {
        switch (c.k) {
          case 'product': return '<td class="txt prod"><b>' + pname(p) + '</b><small>' + esc([p.sku, p.buyers.join(', '), p.units > 1 ? p.units + ' campaigns/ads' : ''].filter(Boolean).join(' · ')) + '</small></td>';
          case 'verdict': return '<td class="txt">' + badge(p.diag.verdict, true) + '</td>';
          case 'insight': return '<td class="txt insight">' + esc(p.diag.headline) + '</td>';
          case 'spend': return '<td class="num">' + F.money(p.spend, { compact: true }) + '</td>';
          case 'roas': return '<td class="num ' + roasCls(p.roas, ctx) + '"><b>' + F.x(p.roas) + '</b></td>';
          case 'purchases': return '<td class="num">' + F.num(p.purchases) + '</td>';
          default:
            var st = c.st && p.diag.st[c.k] ? ' c-' + p.diag.st[c.k].status : '';
            return '<td class="num' + st + '">' + F.metric(c.k, p[c.k]) + '</td>';
        }
      }).join('') + '</tr>';
    }).join('');
    return '<section class="card"><div class="card-h row-between"><div><h3>All products</h3><p>Coloured cells compare each metric with your account\'s typical product (green = better, amber/red = weaker). Click a row for the full diagnosis.</p></div>' +
      '<input class="search" type="search" placeholder="Search product, SKU, buyer…" value="' + esc(f.q) + '" data-input="q" aria-label="Search products"></div>' +
      '<div class="table-wrap"><table class="tbl"><thead><tr>' + head + '</tr></thead><tbody>' + (body || '<tr><td colspan="' + cols.length + '" class="muted">No products match.</td></tr>') + '</tbody></table></div></section>';
  }

  /* ================= PRODUCT DOCTOR ================= */
  function currentProduct() {
    var P = S.model.products;
    var p = P.filter(function (x) { return x.key === S.sel; })[0];
    if (!p) { p = P.slice().sort(function (a, b) { return b.spend - a.spend; })[0]; S.sel = p.key; }
    return p;
  }

  function pageDoctor() {
    var p = currentProduct(), d = p.diag, ctx = S.model.ctx;
    var opts = S.model.products.slice().sort(function (a, b) { return b.spend - a.spend; }).map(function (x) {
      return '<option value="' + esc(x.key) + '"' + (x.key === p.key ? ' selected' : '') + '>' + esc(x.product) + ' — ROAS ' + F.x(x.roas) + ' · ' + VERDICTS[x.diag.verdict].label + '</option>';
    }).join('');
    var meta = [p.sku, p.buyers.length ? 'by ' + p.buyers.join(', ') : '', p.start ? 'started ' + F.date(p.start) : '',
      p.active === true ? 'Running' : p.active === false ? 'Switched off' : '', p.units > 1 ? p.units + ' campaigns/ads' : ''].filter(Boolean);
    var winner = d.verdict === 'scale' || d.verdict === 'relaunch';

    var h = '<div class="picker"><label for="pick">Product</label><select id="pick" data-input="pick">' + opts + '</select></div>';
    h += '<section class="card doc-head"><div class="doc-t"><div class="eyebrow">' + esc(meta.join(' · ')) + '</div><h2>' + pname(p) + '</h2>' +
      '<p class="reason">' + badge(d.verdict) + ' ' + esc(d.reason) + '</p>' +
      (d.notes.length ? '<ul class="notes">' + d.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : '') +
      '</div><div class="doc-a"><button class="btn primary" data-action="copy-plan">Copy action plan</button><small>Paste in WhatsApp / Slack for the team</small></div></section>';

    h += '<section class="kpis">' +
      kpi('Spend', F.money(p.spend), F.num(p.impressions) + ' impressions') +
      kpi('Revenue', F.money(p.revenue)) +
      kpi('ROAS', F.x(p.roas), 'Target ' + F.x(ctx.target) + ' · Break-even ' + F.x(ctx.be), roasCls(p.roas, ctx)) +
      kpi('Orders', F.num(p.purchases), isNum(p.clicks) ? F.num(p.clicks) + ' link clicks' : '') +
      kpi('Cost per order', F.money(p.cpp), 'Your usual ' + F.money(ctx.B.cpp)) +
      kpi('AOV', F.money(p.aov), 'Your usual ' + F.money(ctx.B.aov)) +
      '</section>';

    h += '<section class="grid-2">' + funnelCard(p) + whatIfCard(p, winner) + '</section>';

    if (winner) h += winnerSections(p);
    else if (d.verdict === 'test') h += testSection(p);
    h += issuesSection(p, winner);
    h += trendSection(p);
    h += unitsSection(p);
    h += researchSection(p);
    return h;
  }

  function funnelCard(p) {
    var d = p.diag, ctx = S.model.ctx;
    var rows = d.funnel.map(function (f) {
      var mx = Math.max(f.v || 0, f.b || 0, f.w || 0) * 1.15 || 1;
      var pos = function (v) { return Math.min(100, v / mx * 100).toFixed(1); };
      var tipTxt = 'This product: ' + F.metric(f.m, f.v) + ' · Your usual: ' + F.metric(f.m, f.b) + ' · Your winners: ' + F.metric(f.m, f.w);
      return '<div class="fn-row">' +
        '<div class="fn-l">' + M[f.m].label + '<small>' + M[f.m].long + (M[f.m].better === 'low' ? ' · lower is better' : '') + '</small></div>' +
        '<div class="fn-v">' + F.metric(f.m, f.v) + '</div>' +
        '<div class="fn-track" data-tip="' + esc(tipTxt) + '"><div class="fn-bar c-' + f.status + '" style="width:' + pos(f.v) + '%"></div>' +
        (isNum(f.b) ? '<span class="mk mk-b" style="left:' + pos(f.b) + '%"></span>' : '') +
        (isNum(f.w) ? '<span class="mk mk-w" style="left:' + pos(f.w) + '%"></span>' : '') + '</div>' +
        '<div class="fn-s">' + statusChip(f.status) + (f.pctile != null ? '<small>beats ' + Math.round(f.pctile * 100) + '% of products</small>' : '') + '</div>' +
        '</div>';
    }).join('');
    var missing = [];
    if (!ctx.has.hook) missing.push('Hook rate'); if (!ctx.has.hold) missing.push('Hold rate'); if (!ctx.has.clicks) missing.push('Link clicks / CTR');
    return '<div class="card"><div class="card-h"><h3>Funnel health vs your account</h3><p>Where this product wins or leaks money, step by step.</p></div>' +
      '<div class="fn-legend"><span><i class="lg-bar"></i>This product</span><span><i class="lg-b"></i>Your usual (median)</span><span><i class="lg-w"></i>Your winners</span></div>' +
      rows + (missing.length ? '<p class="muted small">Not in your export: ' + missing.join(', ') + '.</p>' : '') + '</div>';
  }

  function whatIfCard(p, winner) {
    var d = p.diag, ctx = S.model.ctx;
    var list = winner ? d.upside : d.whatIf, all = winner ? d.upsideAll : d.whatIfAll;
    var title = winner ? 'Even more upside' : 'ROAS what-if';
    var sub = winner ? 'If its weaker levers matched your usual or best products, ROAS would become…' :'If one lever moved to your account\'s usual level, ROAS would become…';
    var rows = [{ label: 'Now', roas: p.roas, cls: 'now' }];
    list.forEach(function (w) { rows.push({ label: 'Fix ' + M[w.lever].label + ' (' + F.metric(w.lever, w.from) + ' → ' + F.metric(w.lever, w.to) + ')', roas: w.roas, mult: w.mult, cls: 'alt' }); });
    if (all) rows.push({ label: 'Fix all of the above', roas: all, mult: p.roas > 0 ? all / p.roas : null, cls: 'all' });
    var body;
    if (rows.length === 1) {
      body = '<p class="muted">' + (winner ? 'This product is already at or above your winners on every money lever. 🎯 Focus on scaling it.' : 'Every money lever is already at or above your account\'s usual level. ROAS gap comes from small differences across the funnel.') + '</p>';
    } else {
      var mx = AD.maxOf(rows.map(function (r) { return r.roas || 0; }).concat([ctx.target])) * 1.08;
      var pos = function (v) { return Math.min(100, (v || 0) / mx * 100).toFixed(1); };
      body = '<div class="wi">' + rows.map(function (r) {
        return '<div class="wi-row"><div class="wi-l">' + esc(r.label) + '</div><div class="wi-track" data-tip="' + esc('ROAS ' + F.x(r.roas)) + '">' +
          '<div class="wi-bar ' + r.cls + '" style="width:' + pos(r.roas) + '%"></div>' +
          '<span class="wi-ref be" style="left:' + pos(ctx.be) + '%"></span><span class="wi-ref tg" style="left:' + pos(ctx.target) + '%"></span></div>' +
          '<div class="wi-v"><b>' + F.x(r.roas) + '</b>' + (r.mult ? '<small>' + F.mult(r.mult) + '</small>' : '') + '</div></div>';
      }).join('') + '</div><div class="fn-legend"><span><i class="lg-be"></i>Break-even ' + F.x(ctx.be) + '</span><span><i class="lg-tg"></i>Target ' + F.x(ctx.target) + '</span></div>';
    }
    return '<div class="card"><div class="card-h"><h3>' + title + '</h3><p>' + sub + '</p></div>' + body +
      '<p class="formula">ROAS = CTR × Conversion rate × AOV × 1000 ÷ CPM — each lever multiplies ROAS directly, so these numbers are exact, not guesses.</p></div>';
  }

  function winnerSections(p) {
    var d = p.diag, ctx = S.model.ctx, sc = d.scale, hr = sc && sc.headroom;
    var h = '<section class="grid-2">';
    h += '<div class="card good-edge"><div class="card-h"><h3>Why this product worked</h3><p>What it did better than your typical product — copy these into new launches.</p></div>' +
      (d.strengths.length ? '<ul class="checks">' + d.strengths.map(function (s) { return '<li>' + esc(s.text) + '</li>'; }).join('') + '</ul>'
        : '<p class="muted">No single metric stands out — it is balanced across the whole funnel.</p>') + '</div>';
    h += '<div class="card"><div class="card-h"><h3>How to sell more</h3><p>' + (sc.underScaled ? 'It was under-funded — budget, not the product, was the limit.' : 'Scale step by step and protect ROAS.') + '</p></div>';
    if (hr) {
      h += '<div class="headroom"><div><small>Could have spent</small><b>' + F.money(hr.spend, { compact: true }) + '</b><span>' + hr.mult.toFixed(1) + '× today' + (hr.capped ? ' (capped)' : '') + '</span></div>' +
        '<div><small>ROAS at that spend</small><b>' + F.x(hr.roas) + '</b><span>still ≥ target ' + F.x(ctx.target) + '</span></div>' +
        '<div><small>Extra revenue</small><b>+' + F.money(hr.extraRev, { compact: true }) + '</b><span>' + (isNum(hr.extraOrders) ? '≈ ' + F.num(hr.extraOrders) + ' more orders' : '') + '</span></div></div>' +
        '<p class="muted small">Rough estimate: assumes ROAS drops about ' + Math.round(hr.dropPerDoubling * 100) + '% each time the budget doubles' + (hr.capped ? ', capped at 10× current spend' : '') + '. Change the assumption in Data &amp; settings.</p>';
    }
    h += '<ol class="steps">' + sc.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ol></div>';
    return h + '</section>';
  }

  function testSection(p) {
    var ctx = S.model.ctx;
    var need = Math.max(ctx.minSpend, isNum(ctx.B.cpp) ? ctx.B.cpp * 3 : 0);
    return '<section class="card"><div class="card-h"><h3>Not enough data yet</h3></div><ul class="checks plain">' +
      '<li>Spend at least ' + F.money(need) + ' (about 3× your usual cost per order) before deciding.</li>' +
      '<li>Early signal to watch: if CTR stays below ' + F.pct(ctx.B.ctr * 0.65) + ' or CPM above ' + F.money(ctx.B.cpm * 1.5) + ' after 3,000+ impressions, change the creative before spending more.</li>' +
      '<li>If it gets ' + F.money(isNum(ctx.B.cpp) ? ctx.B.cpp * 2 : need) + ' spend with zero orders, stop it.</li></ul></section>';
  }

  function issuesSection(p, winner) {
    var d = p.diag;
    if (!d.issues.length) {
      return winner ? '' : '<section class="card"><div class="card-h"><h3>What\'s wrong</h3></div><p class="muted">No lever is clearly weak versus your account. The gap is spread thin — try a new creative angle or offer and compare.</p></section>';
    }
    var title = winner ? 'Weak spots (fix for extra profit)' : 'What\'s wrong & what to do';
    return '<section class="card"><div class="card-h"><h3>' + title + '</h3><p>Ordered by impact on ROAS. Fix #1 first.</p></div>' +
      d.issues.map(function (it, i) { return issueCard(it, i + 1); }).join('') + '</section>';
  }

  function issueCard(it, n) {
    var impact = '';
    if (it.impact) impact = '<div class="impact"><small>Fix this alone →</small><b>ROAS ' + F.x(it.impact.roas) + '</b>' + (it.impact.mult ? '<small>' + F.mult(it.impact.mult) + '</small>' : '') + '</div>';
    else if (it.rootOf) impact = '<div class="impact root"><small>Root cause of</small><b>' + esc(AD.SHORT_BAD[it.rootOf]) + '</b></div>';
    else if (it.minor) impact = '<div class="impact root"><small>Opportunity</small><b>Creative</b></div>';
    return '<article class="issue sev-' + it.severity + (it.minor ? ' minor' : '') + '">' +
      '<div class="issue-h"><span class="n">' + n + '</span><div class="issue-t"><h4>' + esc(it.title) + '</h4><p>' + esc(it.detail) + '</p></div>' + impact + '</div>' +
      '<div class="issue-b"><div><h5>Why it usually happens</h5><ul>' + it.causes.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul></div>' +
      '<div><h5>Do this</h5><ol>' + it.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ol></div></div></article>';
  }

  function trendSection(p) {
    var daily = p.diag.daily;
    if (!daily || daily.length < 3) return '';
    var ctx = S.model.ctx;
    S.mounts.push(function () {
      AD.charts.line($('#tr-roas'), daily.map(function (x) { return { x: x.date, y: x.roas }; }), { label: 'ROAS', fmt: F.x, fmtAxis: function (v) { return +v.toFixed(1); }, refs: [{ y: ctx.target, label: 'Target', cls: 'ref-target' }, { y: ctx.be, label: 'Break-even', cls: 'ref-be' }] });
      AD.charts.line($('#tr-spend'), daily.map(function (x) { return { x: x.date, y: x.spend }; }), { label: 'Spend', fmt: function (v) { return F.money(v); }, fmtAxis: AD.shortMoney });
      AD.charts.line($('#tr-ctr'), daily.map(function (x) { return { x: x.date, y: x.ctr }; }), { label: 'CTR', fmt: F.pct, fmtAxis: function (v) { return +(v * 100).toFixed(2) + '%'; } });
      AD.charts.line($('#tr-cpm'), daily.map(function (x) { return { x: x.date, y: x.cpm }; }), { label: 'CPM', fmt: function (v) { return F.money(v); }, fmtAxis: AD.shortMoney });
    });
    return '<section class="card"><div class="card-h"><h3>Day by day</h3><p>Falling CTR with rising CPM over time = creative fatigue.</p></div><div class="grid-4">' +
      '<div><h5>ROAS</h5><div id="tr-roas"></div></div><div><h5>Spend per day</h5><div id="tr-spend"></div></div>' +
      '<div><h5>CTR (link)</h5><div id="tr-ctr"></div></div><div><h5>CPM</h5><div id="tr-cpm"></div></div></div></section>';
  }

  function unitsSection(p) {
    var g = {};
    p.rows.forEach(function (r) { (g[r.label] = g[r.label] || []).push(r); });
    var names = Object.keys(g);
    if (names.length < 2) return '';
    var ctx = S.model.ctx;
    var units = names.map(function (n) { var a = AD.aggregate(g[n]); a.name = n; a.active = g[n].some(function (r) { return r.active; }); return a; })
      .sort(function (a, b) { return b.spend - a.spend; });
    var sig = units.filter(function (u) { return u.spend >= p.spend * 0.1 && u.purchases > 0; });
    var best = sig.slice().sort(function (a, b) { return b.roas - a.roas; })[0];
    var worst = sig.slice().sort(function (a, b) { return a.roas - b.roas; })[0];
    var note = best && worst && best !== worst ? '<p class="callout">Best: <b>' + esc(best.name) + '</b> (ROAS ' + F.x(best.roas) + ') vs worst: <b>' + esc(worst.name) + '</b> (ROAS ' + F.x(worst.roas) + '). Move budget to the best one and use its creative as the template for new ones.</p>' : '';
    var showHook = ctx.has.hook, showHold = ctx.has.hold;
    return '<section class="card"><div class="card-h"><h3>Campaigns / ads inside this product</h3></div>' + note +
      '<div class="table-wrap"><table class="tbl"><thead><tr><th class="txt">Name</th><th class="num">Spend</th><th class="num">ROAS</th><th class="num">Orders</th><th class="num">CPM</th>' +
      (showHook ? '<th class="num">Hook</th>' : '') + (showHold ? '<th class="num">Hold</th>' : '') + '<th class="num">CTR</th><th class="num">Conv.</th></tr></thead><tbody>' +
      units.map(function (u) {
        var c = function (m) { var s = AD.statusOf(AD.ratio(m, u[m], ctx.B[m])); return ' c-' + s; };
        return '<tr' + (u === best ? ' class="best"' : '') + '><td class="txt">' + esc(u.name) + '</td><td class="num">' + F.money(u.spend, { compact: true }) + '</td><td class="num ' + roasCls(u.roas, ctx) + '"><b>' + F.x(u.roas) + '</b></td><td class="num">' + F.num(u.purchases) + '</td>' +
          '<td class="num' + c('cpm') + '">' + F.money(u.cpm) + '</td>' + (showHook ? '<td class="num' + c('hook') + '">' + F.pct(u.hook) + '</td>' : '') + (showHold ? '<td class="num' + c('hold') + '">' + F.pct(u.hold) + '</td>' : '') +
          '<td class="num' + c('ctr') + '">' + F.pct(u.ctr) + '</td><td class="num' + c('cvr') + '">' + F.pct(u.cvr) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }

  function researchLinks(p) {
    var name = String(p.product).split(/\s+/).slice(0, 6).join(' ');
    var q = encodeURIComponent(name), c = (S.settings.country || 'IN').toUpperCase();
    var amazon = { IN: 'amazon.in', US: 'amazon.com', GB: 'amazon.co.uk', UK: 'amazon.co.uk', AE: 'amazon.ae', CA: 'amazon.ca', AU: 'amazon.com.au', DE: 'amazon.de' }[c] || 'amazon.com';
    var L = [
      { t: 'Meta Ad Library', d: 'Competitors\' live ads for this product — steal hooks, offers and angles that are already working.', u: 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=' + c + '&q=' + q + '&search_type=keyword_unordered&media_type=all' },
      { t: 'Amazon', d: 'Price check. Read the 1–3★ reviews: every complaint is an objection your ad / page should answer.', u: 'https://www.' + amazon + '/s?k=' + q }
    ];
    if (c === 'IN') L.push({ t: 'Flipkart', d: 'Second price check + more customer reviews.', u: 'https://www.flipkart.com/search?q=' + q });
    L.push(
      { t: 'YouTube reviews', d: 'Demo & review videos — find real-use shots and the words buyers use.', u: 'https://www.youtube.com/results?search_query=' + q + '+review' },
      { t: 'Google Trends', d: 'Is demand rising, falling or seasonal? Plan budget around the peaks.', u: 'https://trends.google.com/trends/explore?date=today%2012-m&geo=' + c + '&q=' + q },
      { t: 'Google Shopping', d: 'Who else sells it and at what price.', u: 'https://www.google.com/search?tbm=shop&q=' + q },
      { t: 'Instagram Reels', d: 'Viral reels about this product (via Google, no login).', u: 'https://www.google.com/search?q=' + q + '+site%3Ainstagram.com%2Freel' }
    );
    return L;
  }

  function researchSection(p) {
    return '<section class="card"><div class="card-h"><h3>Research this product on the internet</h3><p>Free, no API — opens the public page in a new tab with the product name already searched.</p></div><div class="links">' +
      researchLinks(p).map(function (l) {
        return '<a class="link-card" href="' + esc(l.u) + '" target="_blank" rel="noopener noreferrer"><b>' + esc(l.t) + ' ↗</b><span>' + esc(l.d) + '</span></a>';
      }).join('') + '</div></section>';
  }

  function planText(p) {
    var d = p.diag, ctx = S.model.ctx, L = [];
    L.push('📦 ' + p.product + (p.sku ? ' (' + p.sku + ')' : '') + ' — ' + VERDICTS[d.verdict].label.toUpperCase());
    L.push('Spend ' + F.money(p.spend) + ' · Revenue ' + F.money(p.revenue) + ' · ROAS ' + F.x(p.roas) + ' (target ' + F.x(ctx.target) + ', break-even ' + F.x(ctx.be) + ') · Orders ' + F.num(p.purchases) + ' · Cost/order ' + F.money(p.cpp));
    L.push(d.reason);
    if (d.scale) {
      if (d.strengths.length) { L.push(''); L.push('✅ Why it worked:'); d.strengths.forEach(function (s) { L.push('• ' + s.text); }); }
      var hr = d.scale.headroom;
      L.push(''); L.push('🚀 How to sell more:' + (hr ? ' (est. room: ~' + F.money(hr.spend, { compact: true }) + ' spend at ROAS ~' + F.x(hr.roas) + ', +' + F.money(hr.extraRev, { compact: true }) + ' revenue)' : ''));
      d.scale.actions.forEach(function (a, i) { L.push((i + 1) + '. ' + a); });
    }
    if (d.issues.length) {
      L.push(''); L.push(d.scale ? '🔧 Weak spots:' : '🔧 Problems (fix in this order):');
      d.issues.forEach(function (it, i) {
        L.push((i + 1) + '. ' + it.title + (it.impact ? '  → fixing alone: ROAS ' + F.x(p.roas) + ' → ' + F.x(it.impact.roas) : ''));
        it.actions.slice(0, 3).forEach(function (a) { L.push('   - ' + a); });
      });
    }
    L.push(''); L.push('🔎 Competitor ads: ' + researchLinks(p)[0].u);
    return L.join('\n');
  }

  /* ================= WINNERS DNA ================= */
  function pageDNA() {
    var ctx = S.model.ctx, D = ctx.dna;
    if (ctx.pool.length < 4) {
      return '<section class="card"><h3>Need more products</h3><p class="muted">Upload an export with at least 4 products that each spent ' + F.money(ctx.minSpend) + '+ to compare winners against the rest.</p></section>';
    }
    var h = '<section class="card intro"><div class="card-h"><h3>What your winning products have in common</h3><p>' +
      (ctx.winnersAreTop ? 'Few products beat the target, so "winners" = your top 25% by ROAS' : '"Winners" = products with ROAS ≥ ' + F.x(ctx.target)) +
      ' (' + ctx.winners.length + ' products) vs the other ' + ctx.others.length + '. Only products with ' + F.money(ctx.minSpend) + '+ spend are counted.</p></div>';
    h += '<div class="grid-2 tight"><div><h4 class="good-t">✓ Winning formula in your account</h4>' +
      (D.formula.length ? '<ol class="steps">' + D.formula.map(function (f) { return '<li>' + esc(f.text) + '</li>'; }).join('') + '</ol>' : '<p class="muted">No metric clearly separates winners from the rest.</p>') + '</div>' +
      '<div><h4>Not a driver (don\'t over-optimise)</h4>' +
      (D.notDrivers.length ? '<ul class="checks plain">' + D.notDrivers.map(function (f) { return '<li>' + esc(f.text) + '</li>'; }).join('') + '</ul>' : '<p class="muted">Every measured lever is at least as good in winners.</p>') +
      budgetCallout(D, ctx) +
      '</div></div></section>';

    // paired bars
    var rows = D.rows.filter(function (r) { return r.m !== 'spend'; });
    h += '<section class="card"><div class="card-h"><h3>Winners vs the rest — metric by metric</h3><p>Median values. Each row has its own scale.</p></div>' +
      '<div class="fn-legend"><span><i class="lg-win"></i>Winners</span><span><i class="lg-oth"></i>The rest</span></div>' +
      rows.map(function (r) {
        var mx = Math.max(r.w, r.o) * 1.1 || 1;
        var adv = r.adv >= 1.15 ? '<span class="st st-strong"><i>▲</i>' + advTxt(r.adv) + ' better</span>' : r.adv <= 0.87 ? '<span class="st st-ok"><i>●</i>not a driver</span>' : '<span class="st st-ok"><i>●</i>similar</span>';
        return '<div class="pair"><div class="fn-l">' + M[r.m].label + '<small>' + M[r.m].long + (M[r.m].better === 'low' ? ' · lower is better' : '') + '</small></div>' +
          '<div class="pair-bars"><div class="pb"><div class="pb-bar win" style="width:' + (r.w / mx * 100).toFixed(1) + '%"></div><span>' + F.metric(r.m, r.w) + '</span></div>' +
          '<div class="pb"><div class="pb-bar oth" style="width:' + (r.o / mx * 100).toFixed(1) + '%"></div><span>' + F.metric(r.m, r.o) + '</span></div></div>' +
          '<div class="fn-s">' + adv + '</div></div>';
      }).join('') + '</section>';

    // opportunities
    if (D.opportunities.length) {
      h += '<section class="card"><div class="card-h"><h3>Old winners to bring back / scale</h3><p>Sorted by estimated extra revenue. Estimates assume ROAS falls ~' + Math.round((1 - Math.pow(2, -ctx.decay)) * 100) + '% each time budget doubles.</p></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th class="txt">Product</th><th class="txt">Verdict</th><th class="num">Spent</th><th class="num">ROAS</th><th class="num">Could spend</th><th class="num">ROAS then</th><th class="num">Extra revenue</th><th class="txt">Why it worked</th></tr></thead><tbody>' +
        D.opportunities.map(function (p) {
          var hr = p.diag.scale.headroom || {};
          return '<tr data-action="open" data-key="' + esc(p.key) + '" tabindex="0"><td class="txt prod"><b>' + pname(p) + '</b><small>' + esc(p.sku || '') + '</small></td><td class="txt">' + badge(p.diag.verdict, true) + '</td>' +
            '<td class="num">' + F.money(p.spend, { compact: true }) + '</td><td class="num r-good"><b>' + F.x(p.roas) + '</b></td>' +
            '<td class="num">' + F.money(hr.spend, { compact: true }) + '</td><td class="num">' + F.x(hr.roas) + '</td><td class="num"><b>+' + F.money(hr.extraRev, { compact: true }) + '</b></td>' +
            '<td class="txt insight">' + esc(p.diag.headline) + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }

    h += '<section class="grid-2">' + statTable('ROAS by price (AOV)', 'Which price range sells best with ads.', D.bands) +
      statTable('ROAS by word in product name', 'Words used in 2+ products. Spot categories that work (e.g. "solar").', D.keywords.slice(0, 14)) + '</section>';
    var extra = '';
    if (D.months.length > 1) extra += statTable('ROAS by launch month', 'Seasonality — when your launches worked.', D.months);
    if (D.buyers.length) extra += statTable('ROAS by buyer / owner', 'From the 3rd part of the campaign name.', D.buyers);
    if (extra) h += '<section class="grid-2">' + extra + '</section>';
    return h;
  }

  function budgetCallout(D, ctx) {
    var s = D.spendRow;
    if (!s || !(s.o > 0) || !(ctx.O.roas > 0)) return '';
    var spendX = s.w / s.o, roasX = ctx.W.roas / ctx.O.roas;
    var txt = 'Budget: winners got a median of <b>' + F.money(s.w) + '</b> each vs <b>' + F.money(s.o) + '</b> for the rest';
    if (roasX >= 1.5 && spendX < roasX / 1.5) {
      txt += ' — they earned <b>' + roasX.toFixed(1) + '×</b> more per rupee but got only <b>' + spendX.toFixed(1) + '×</b> the budget. Under-funding winners is the biggest missed opportunity.';
    } else txt += '.';
    return '<p class="callout">' + txt + '</p>';
  }

  function advTxt(a) { return a >= 1.995 ? a.toFixed(1) + '×' : Math.round((a - 1) * 100) + '%'; }

  function statTable(title, sub, list) {
    var ctx = S.model.ctx;
    if (!list.length) return '<div class="card"><div class="card-h"><h3>' + title + '</h3></div><p class="muted">Not enough data.</p></div>';
    var mx = AD.maxOf(list.map(function (x) { return x.roas; })) || 1;
    return '<div class="card"><div class="card-h"><h3>' + title + '</h3><p>' + sub + '</p></div><div class="table-wrap"><table class="tbl compact"><thead><tr><th class="txt">Group</th><th class="num">Products</th><th class="num">Winners</th><th class="num">Spend</th><th class="txt">ROAS</th></tr></thead><tbody>' +
      list.map(function (x) {
        return '<tr><td class="txt">' + esc(x.label) + '</td><td class="num">' + x.count + '</td><td class="num">' + x.winners + '</td><td class="num">' + F.money(x.spend, { compact: true }) + '</td>' +
          '<td class="txt"><div class="inbar"><div class="inbar-b ' + roasCls(x.roas, ctx) + '" style="width:' + (x.roas / mx * 100).toFixed(1) + '%"></div><b>' + F.x(x.roas) + '</b></div></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* ================= DATA & SETTINGS ================= */
  function pageData() {
    var st = S.settings, ctx = S.model && S.model.ctx;
    var h = '';
    if (S.error) h += '<div class="alert crit">' + esc(S.error) + '</div>';
    if (S.norm && S.norm.missing.length) h += '<div class="alert crit"><b>Missing columns:</b> ' + esc(S.norm.missing.join(', ')) + '. Map them below or re-export with these columns.</div>';
    if (S.norm && !S.norm.missing.length && !S.norm.rows.length) h += '<div class="alert crit">No usable rows (every row has zero spend and impressions).</div>';

    h += '<section class="card upload"><div id="drop" class="drop" data-action="pick-file" tabindex="0">' +
      '<div class="drop-i" aria-hidden="true">⬆</div><h3>Drop your Meta Ads Manager export here</h3>' +
      '<p>CSV or Excel (.xlsx). Everything is calculated inside this page — your data never leaves your computer.</p>' +
      '<div class="row"><button class="btn primary" data-action="pick-file">Choose file</button><button class="btn" data-action="load-sample">Try the demo data</button></div>' +
      '</div><input type="file" id="file" accept=".csv,.xlsx,.xls,.tsv,.txt" hidden>' +
      (S.table ? '<div class="loaded"><span>Loaded: <b>' + esc(S.fileName) + '</b> · ' + F.num(S.table.rows.length) + ' rows · ' + S.table.headers.length + ' columns' +
        (S.model ? ' · ' + S.model.products.length + ' products' : '') + '</span><button class="btn ghost" data-action="clear">Remove data</button></div>' : '') +
      (S.norm && S.norm.recommended.length ? '<p class="muted small">For a deeper diagnosis also export: ' + esc(S.norm.recommended.join(' · ')) + '</p>' : '') +
      '</section>';

    h += '<section class="grid-2">';
    h += '<div class="card"><div class="card-h"><h3>How to export from Meta Ads Manager</h3></div><ol class="steps">' +
      '<li>Open <b>Ads Manager → Campaigns</b> (or the <b>Ads</b> tab to compare creatives).</li>' +
      '<li>Date range: <b>Maximum</b> (or last 90 days).</li>' +
      '<li><b>Columns → Customize columns</b>, tick: Campaign name, Delivery, Starts, Amount spent, Impressions, Reach, Frequency, CPM, Link clicks, CTR (link click-through rate), Landing page views, Adds to cart, Checkouts initiated, Purchases, Purchases conversion value, Purchase ROAS, 3-second video plays, ThruPlays — plus your custom <b>Hook rate</b> and <b>Hold rate</b>. Save it as a preset like "ADS Monitor".</li>' +
      '<li>Optional: <b>Breakdown → By time → Day</b> to get day-by-day trends and fatigue detection.</li>' +
      '<li>Click the <b>Export</b> icon → <b>Export table data</b> → .csv or .xlsx.</li>' +
      '<li>Drop the file above. Name campaigns like <code>SKU_Product Name_Buyer_Date</code> so each product is grouped automatically.</li></ol></div>';

    h += '<div class="card"><div class="card-h"><h3>Your numbers</h3><p>The tool judges every product against these.</p></div><div class="form">' +
      field('Break-even ROAS', '<input type="number" step="0.1" min="0.1" data-setting="breakEven" value="' + esc(st.breakEven) + '">', 'Below this you lose money. = 1 ÷ profit margin before ads. Example: 33% margin → 3.0.') +
      field('Target ROAS', '<input type="number" step="0.1" min="0" data-setting="target" value="' + esc(st.target) + '" placeholder="auto' + (ctx ? ' (' + F.x(ctx.autoTarget) + ')' : '') + '">', 'Above this a product is a winner. Leave empty = your account median ROAS (at least 1.5× break-even).') +
      field('Minimum spend to judge', '<input type="number" step="100" min="0" data-setting="minSpend" value="' + esc(st.minSpend) + '">', 'Products with less spend are marked "Need data" (not enough evidence yet).') +
      field('Scaling assumption', '<select data-setting="decay">' +
        [[0.35, 'Careful (−22% ROAS per 2× budget)'], [0.25, 'Normal (−16% ROAS per 2× budget)'], [0.15, 'Optimistic (−10% ROAS per 2× budget)']]
          .map(function (o) { return '<option value="' + o[0] + '"' + (+st.decay === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>', 'Used only for the "how much more could we have sold" estimate.') +
      field('Group rows by', '<select data-setting="groupBy"><option value="product"' + (st.groupBy === 'product' ? ' selected' : '') + '>Product (SKU / name from campaign name)</option><option value="campaign"' + (st.groupBy === 'campaign' ? ' selected' : '') + '>Each campaign separately</option></select>', 'Product mode merges all campaigns of the same SKU into one.') +
      field('Country for research links', '<input type="text" maxlength="2" data-setting="country" value="' + esc(st.country) + '">', 'Two letters, e.g. IN, US, AE.') +
      '</div></div></section>';

    if (S.table) h += mappingCard();
    return h;
  }

  function field(label, control, help) {
    return '<label class="fld"><span>' + label + '</span>' + control + '<small>' + help + '</small></label>';
  }

  function mappingCard() {
    var H = S.table.headers, sample = S.table.rows[0] || [];
    var opts = function (cur) {
      return '<option value="">— not in file —</option>' + H.map(function (h) { return '<option' + (h === cur ? ' selected' : '') + '>' + esc(h) + '</option>'; }).join('');
    };
    var groups = { name: 'Name', required: 'Required', recommended: 'Recommended', optional: 'Optional' };
    return '<section class="card"><div class="card-h"><h3>Column mapping</h3><p>Auto-detected from your file. Fix anything that is wrong — the choice is remembered for files with the same columns.</p></div>' +
      '<div class="table-wrap"><table class="tbl compact map"><thead><tr><th class="txt">What the tool needs</th><th class="txt">Column in your file</th><th class="txt">First row value</th></tr></thead><tbody>' +
      AD.FIELDS.map(function (f) {
        var cur = S.mapping[f.key] || '', i = H.indexOf(cur);
        return '<tr><td class="txt">' + esc(f.label) + ' <span class="tag t-' + f.group + '">' + groups[f.group] + '</span></td>' +
          '<td class="txt"><select data-map="' + f.key + '" aria-label="' + esc(f.label) + '">' + opts(cur) + '</select></td>' +
          '<td class="txt muted">' + (i >= 0 ? esc(String(sample[i]).slice(0, 60)) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="row"><button class="btn ghost" data-action="reset-map">Reset to auto-detect</button></div></section>';
  }

  /* ================= events ================= */
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2200);
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? res() : rej(); } catch (e) { rej(e); }
      document.body.removeChild(ta);
    });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-action]');
    if (!a) return;
    var act = a.getAttribute('data-action');
    if (act === 'pick-file') { e.stopPropagation(); var fi = $('#file'); if (fi) fi.click(); return; }
    if (act === 'load-sample') {
      e.stopPropagation();
      setTable(AD.tableFromRows(AD.parseCSV(AD.SAMPLE_CSV)), AD.SAMPLE_NAME, true);
      go('overview'); toast('Sample loaded'); return;
    }
    if (act === 'clear') {
      AD.store.del('table'); S.table = null; S.norm = null; S.model = null; S.error = ''; go('data'); return;
    }
    if (act === 'filter') { var v = a.getAttribute('data-v'); S.filter.verdict = S.filter.verdict === v ? '' : v; render(); return; }
    if (act === 'sort') {
      var k = a.getAttribute('data-k');
      if (S.filter.sort === k) S.filter.dir *= -1; else { S.filter.sort = k; S.filter.dir = ['product', 'verdict', 'cpm', 'cpp'].indexOf(k) >= 0 ? 1 : -1; }
      render(); return;
    }
    if (act === 'open') { go('doctor/' + encodeURIComponent(a.getAttribute('data-key'))); return; }
    if (act === 'tab') { if (!a.disabled) go(a.getAttribute('data-page')); return; }
    if (act === 'copy-plan') {
      copy(planText(currentProduct())).then(function () { toast('Action plan copied'); }, function () { toast('Could not copy — select the text manually'); });
      return;
    }
    if (act === 'reset-map') {
      AD.store.del(sigOf(S.table.headers)); S.mapping = AD.autoMap(S.table.headers); recompute(); render(); toast('Mapping reset'); return;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var a = e.target.closest && e.target.closest('tr[data-action="open"], #drop');
    if (a) { e.preventDefault(); a.click(); }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'file') { handleFile(t.files[0]); t.value = ''; return; }
    if (t.getAttribute('data-input') === 'pick') { go('doctor/' + encodeURIComponent(t.value)); return; }
    var s = t.getAttribute('data-setting');
    if (s) {
      S.settings[s] = t.type === 'number' ? (t.value === '' ? '' : +t.value) : (s === 'decay' ? +t.value : t.value);
      AD.store.set('settings', S.settings); recompute(); render(); toast('Updated'); return;
    }
    var m = t.getAttribute('data-map');
    if (m) {
      S.mapping[m] = t.value; AD.store.set(sigOf(S.table.headers), S.mapping); recompute(); render(); return;
    }
  });

  var qTimer;
  document.addEventListener('input', function (e) {
    if (e.target.getAttribute('data-input') !== 'q') return;
    var v = e.target.value;
    clearTimeout(qTimer);
    qTimer = setTimeout(function () {
      S.filter.q = v; render();
      var el = $('[data-input="q"]'); if (el) { el.focus(); el.setSelectionRange(v.length, v.length); }
    }, 180);
  });

  // generic hover tooltips on [data-tip]
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) AD.tip.show(esc(t.getAttribute('data-tip')), e);
  });
  document.addEventListener('mousemove', function (e) {
    if (e.target.closest && e.target.closest('[data-tip]')) AD.tip.move(e);
  });
  document.addEventListener('mouseout', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) AD.tip.hide();
  });

  // drag & drop anywhere on the page
  ['dragenter', 'dragover'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); document.body.classList.add('dragging'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      e.preventDefault();
      if (ev === 'dragleave' && e.relatedTarget) return;
      document.body.classList.remove('dragging');
      if (ev === 'drop' && e.dataTransfer && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    });
  });

  var rz;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(function () { if (S.page === 'overview' || S.page === 'doctor') render(); }, 200);
  });
  window.addEventListener('hashchange', route);

  /* ================= boot ================= */
  AD.boot = function () {
    var saved = AD.store.get('table', null);
    if (/[?&]sample\b/.test(location.search)) setTable(AD.tableFromRows(AD.parseCSV(AD.SAMPLE_CSV)), AD.SAMPLE_NAME, true, true);
    else if (saved && saved.table && saved.table.headers) setTable(saved.table, saved.fileName, saved.isSample, true);
    route();
  };
  AD.planText = planText;
  AD.loadTable = function (table, name) { setTable(table, name || 'data', false, true); route(); };
})(window.AD);
