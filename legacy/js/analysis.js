/* ADS Monitor — the diagnosis engine.
   Core idea:  ROAS = CTR × Conversion rate × AOV × 1000 ÷ CPM
   so every product's ROAS gap can be split exactly into these four levers,
   compared with YOUR OWN account's typical product and your winners. */
(function (AD) {
  'use strict';
  var isNum = AD.isNum, F = AD.fmt;

  AD.METRICS = {
    cpm: { label: 'CPM', short: 'CPM', long: 'Cost per 1,000 impressions', fmt: 'money', better: 'low' },
    hook: { label: 'Hook rate', short: 'hook', long: 'Stopped scrolling in first 3 sec', fmt: 'pct', better: 'high' },
    hold: { label: 'Hold rate', short: 'hold', long: 'Kept watching after the hook', fmt: 'pct', better: 'high' },
    ctr: { label: 'CTR (link)', short: 'CTR', long: 'Link clicks ÷ impressions', fmt: 'pct', better: 'high' },
    cvr: { label: 'Conversion rate', short: 'conversion', long: 'Orders ÷ link clicks', fmt: 'pct', better: 'high' },
    aov: { label: 'AOV', short: 'AOV', long: 'Revenue ÷ orders', fmt: 'money', better: 'high' },
    cpp: { label: 'Cost per order', short: 'cost/order', long: 'Spend ÷ orders', fmt: 'money', better: 'low' },
    roas: { label: 'ROAS', short: 'ROAS', long: 'Revenue ÷ spend', fmt: 'x', better: 'high' },
    freq: { label: 'Frequency', short: 'frequency', long: 'Avg times each person saw it', fmt: 'dec', better: 'low' },
    spend: { label: 'Spend', short: 'spend', long: 'Amount spent', fmt: 'money', better: 'high' },
    rLpv: { label: 'Page load rate', long: 'Landing page views ÷ link clicks', fmt: 'pct', better: 'high' },
    rAtc: { label: 'Add-to-cart rate', long: 'Adds to cart ÷ page views', fmt: 'pct', better: 'high' },
    rIc: { label: 'Checkout rate', long: 'Checkouts ÷ adds to cart', fmt: 'pct', better: 'high' },
    rPur: { label: 'Checkout completion', long: 'Orders ÷ checkouts', fmt: 'pct', better: 'high' }
  };
  var M = AD.METRICS;
  var LEVERS = ['cpm', 'ctr', 'cvr', 'aov'];
  var FUNNEL = ['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov'];
  var BENCH_KEYS = ['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov', 'cpp', 'roas', 'freq', 'spend', 'rLpv', 'rAtc', 'rIc', 'rPur'];

  var SHORT_BAD = { cpm: 'Costly CPM', hook: 'Weak hook', hold: 'Weak hold', ctr: 'Low CTR', cvr: 'Low conversion', aov: 'Low AOV', freq: 'Ad fatigue', fatigue: 'Ad fatigue' };
  var SHORT_GOOD = { cpm: 'Cheap reach', hook: 'Strong hook', hold: 'Strong hold', ctr: 'High CTR', cvr: 'High conversion', aov: 'High AOV' };
  AD.SHORT_BAD = SHORT_BAD;

  /* ratio > 1 always means "better than benchmark" */
  function ratio(m, v, b) {
    if (!isNum(v) || !isNum(b) || b <= 0) return null;
    if (M[m].better === 'low') return v > 0 ? b / v : null;
    return v / b;
  }
  AD.ratio = ratio;

  function statusOf(r) {
    if (r == null) return 'na';
    if (r >= 1.15) return 'strong';
    if (r >= 0.85) return 'ok';
    if (r >= 0.65) return 'weak';
    return 'critical';
  }
  AD.statusOf = statusOf;

  function pctDiff(a, b) { return Math.round(Math.abs(a / b - 1) * 100); }

  /* ---------- aggregation ---------- */
  function aggregate(rows) {
    var a = { spend: 0, impressions: 0, clicks: 0, purchases: 0, revenue: 0, plays3s: 0, thru: 0, lpv: 0, atc: 0, ic: 0 };
    var has = {}, freqW = 0, freqImp = 0;
    rows.forEach(function (r) {
      a.spend += r.spend || 0;
      a.impressions += r.impressions || 0;
      ['clicks', 'purchases', 'revenue', 'plays3s', 'thru', 'lpv', 'atc', 'ic'].forEach(function (k) {
        if (isNum(r[k])) { a[k] += r[k]; has[k] = true; }
      });
      if (isNum(r.freq) && r.impressions > 0) { freqW += r.freq * r.impressions; freqImp += r.impressions; }
    });
    var m = {
      spend: a.spend, impressions: a.impressions,
      clicks: has.clicks ? a.clicks : null,
      purchases: has.purchases ? a.purchases : 0,
      revenue: has.revenue ? a.revenue : 0,
      lpv: has.lpv ? a.lpv : null, atc: has.atc ? a.atc : null, ic: has.ic ? a.ic : null,
      plays3s: has.plays3s ? a.plays3s : null, thru: has.thru ? a.thru : null
    };
    m.cpm = a.impressions > 0 ? a.spend / a.impressions * 1000 : null;
    m.ctr = has.clicks && a.impressions > 0 ? a.clicks / a.impressions : null;
    m.cvr = has.clicks && a.clicks > 0 ? m.purchases / a.clicks : null;
    m.aov = m.purchases > 0 ? m.revenue / m.purchases : null;
    m.roas = a.spend > 0 ? m.revenue / a.spend : null;
    m.cpp = m.purchases > 0 ? a.spend / m.purchases : null;
    m.hook = has.plays3s && a.impressions > 0 ? a.plays3s / a.impressions : null;
    m.hold = has.thru && a.plays3s > 0 ? a.thru / a.plays3s : null;
    m.freq = freqImp > 0 ? freqW / freqImp : null;
    // on-site funnel step rates
    m.rLpv = has.lpv && a.clicks > 0 ? a.lpv / a.clicks : null;
    var atcBase = has.lpv && a.lpv > 0 ? a.lpv : (has.clicks ? a.clicks : 0);
    m.rAtc = has.atc && atcBase > 0 ? a.atc / atcBase : null;
    m.rIc = has.ic && has.atc && a.atc > 0 ? a.ic / a.atc : null;
    m.rPur = has.ic && a.ic > 0 ? m.purchases / a.ic : null;
    return m;
  }
  AD.aggregate = aggregate;

  function byDay(rows) {
    var g = {};
    rows.forEach(function (r) {
      if (!r.day) return;
      var k = r.day.getTime();
      (g[k] = g[k] || []).push(r);
    });
    return Object.keys(g).map(Number).sort(function (a, b) { return a - b; }).map(function (k) {
      var x = aggregate(g[k]); x.date = new Date(k); return x;
    });
  }
  AD.byDay = byDay;

  /* ---------- main entry ---------- */
  AD.analyze = function (rows, settings) {
    var be = +settings.breakEven > 0 ? +settings.breakEven : 3;
    var minSpend = +settings.minSpend >= 0 ? +settings.minSpend : 2000;
    var groups = new Map();
    rows.forEach(function (r) {
      var key = settings.groupBy === 'campaign' ? 'c:' + r.name : r.key;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    });

    var products = [];
    groups.forEach(function (gr, key) {
      var f = gr[0];
      var p = aggregate(gr);
      p.key = key;
      p.rows = gr;
      p.sku = settings.groupBy === 'campaign' ? null : f.sku;
      p.product = settings.groupBy === 'campaign' ? f.name : f.product;
      p.buyers = Array.from(new Set(gr.map(function (r) { return r.buyer; }).filter(Boolean)));
      var starts = gr.map(function (r) { return r.start || r.day; }).filter(Boolean).map(Number);
      p.start = starts.length ? new Date(AD.minOf(starts)) : null;
      var days = gr.map(function (r) { return r.day; }).filter(Boolean).map(Number);
      p.lastDay = days.length ? new Date(AD.maxOf(days)) : null;
      var act = gr.map(function (r) { return r.active; }).filter(function (v) { return v != null; });
      p.active = act.length ? act.some(Boolean) : null;
      p.units = new Set(gr.map(function (r) { return r.label; })).size;
      p.significant = p.spend >= minSpend && p.impressions >= 1000;
      products.push(p);
    });

    var sig = products.filter(function (p) { return p.significant; });
    var pool = sig.length >= 3 ? sig : products.filter(function (p) { return p.spend > 0 && p.impressions > 0; });

    function med(list, m) {
      return AD.median(list.map(function (p) { return p[m]; }).filter(function (v) {
        return isNum(v) && (m === 'cvr' ? v >= 0 : v > 0);
      }));
    }
    var B = {};
    BENCH_KEYS.forEach(function (k) { B[k] = med(pool, k); });

    var autoTarget = Math.round(Math.max(B.roas || 0, be * 1.5) * 10) / 10;
    var target = +settings.target > 0 ? +settings.target : autoTarget;

    var winners = pool.filter(function (p) { return p.roas >= target; });
    var winnersAreTop = false;
    if (winners.length < 2 && pool.length >= 2) {
      winners = pool.slice().sort(function (a, b) { return b.roas - a.roas; })
        .slice(0, Math.max(1, Math.ceil(pool.length * 0.25)));
      winnersAreTop = true;
    }
    var wset = new Set(winners);
    var others = pool.filter(function (p) { return !wset.has(p); });
    var W = {}, O = {};
    BENCH_KEYS.forEach(function (k) { W[k] = med(winners, k); O[k] = med(others, k); });

    var ctx = {
      be: be, target: target, autoTarget: autoTarget, minSpend: minSpend, decay: +settings.decay || 0.25,
      B: B, W: W, O: O, pool: pool, winners: winners, others: others, winnersAreTop: winnersAreTop,
      products: products, settings: settings,
      has: {
        hook: products.some(function (p) { return p.hook != null; }),
        hold: products.some(function (p) { return p.hold != null; }),
        clicks: products.some(function (p) { return p.clicks != null; }),
        day: rows.some(function (r) { return r.day; }),
        delivery: rows.some(function (r) { return r.active != null; }),
        freq: products.some(function (p) { return p.freq != null; }),
        steps: products.some(function (p) { return p.rAtc != null || p.rIc != null; })
      }
    };

    products.forEach(function (p) { p.diag = AD.diagnose(p, ctx); });
    ctx.dna = AD.dna(ctx);
    return { rows: rows, products: products, ctx: ctx, totals: aggregate(rows) };
  };

  /* ---------- helpers for text ---------- */
  function pctile(m, v, pool) {
    var vals = pool.map(function (p) { return p[m]; }).filter(isNum);
    if (!vals.length || !isNum(v)) return null;
    var low = M[m].better === 'low';
    var worse = vals.filter(function (x) { return low ? x > v : x < v; }).length;
    return worse / vals.length;
  }

  function topBy(m, ctx, exclude, n) {
    var low = M[m].better === 'low';
    return ctx.pool.filter(function (p) { return p !== exclude && isNum(p[m]) && p[m] > 0; })
      .sort(function (a, b) { return low ? a[m] - b[m] : b[m] - a[m]; })
      .slice(0, n || 3);
  }

  function refList(m, ctx, p) {
    var tops = topBy(m, ctx, p, 3).filter(function (x) { return statusOf(ratio(m, x[m], ctx.B[m])) === 'strong'; });
    if (!tops.length) return null;
    return tops.map(function (x) { return x.product + ' (' + F.metric(m, x[m]) + ')'; }).join(', ');
  }

  var model = function (o) { return o.ctr * o.cvr * o.aov * 1000 / o.cpm; };

  function whatIfs(p, ref) {
    // returns ROAS if each lever moved to the reference level (only levers where ref is better)
    var list = [], all = null;
    if (!(isNum(p.ctr) && isNum(p.cpm) && p.cpm > 0)) return { list: list, all: all };
    if (!(isNum(ref.ctr) && isNum(ref.cvr) && isNum(ref.aov) && isNum(ref.cpm))) return { list: list, all: all };
    var cur = { cpm: p.cpm, ctr: p.ctr, cvr: isNum(p.cvr) ? p.cvr : 0, aov: isNum(p.aov) ? p.aov : ref.aov };
    var allAlt = Object.assign({}, cur), n = 0;
    LEVERS.forEach(function (lv) {
      var r0 = ratio(lv, cur[lv], ref[lv]);
      if (r0 == null || r0 > 0.97) return; // already at (or within 3% of) the reference — not worth showing
      var alt = Object.assign({}, cur); alt[lv] = ref[lv]; allAlt[lv] = ref[lv]; n++;
      var r = model(alt);
      list.push({ lever: lv, from: cur[lv], to: ref[lv], roas: r, mult: p.roas > 0 ? r / p.roas : null });
    });
    list.sort(function (a, b) { return b.roas - a.roas; });
    if (n > 1) all = model(allAlt);
    return { list: list, all: all };
  }

  /* ---------- diagnosis for one product ---------- */
  AD.diagnose = function (p, ctx) {
    var B = ctx.B, W = ctx.W, be = ctx.be, target = ctx.target;
    var d = { funnel: [], st: {}, issues: [], strengths: [], notes: [], scale: null };

    FUNNEL.forEach(function (m) {
      var v = p[m];
      if (!isNum(v)) return;
      var r = ratio(m, v, B[m]);
      var f = { m: m, v: v, b: B[m], w: W[m], r: r, status: statusOf(r), pctile: pctile(m, v, ctx.pool) };
      d.funnel.push(f); d.st[m] = f;
    });
    var weak = function (m) { return d.st[m] && (d.st[m].status === 'weak' || d.st[m].status === 'critical'); };
    var strong = function (m) { return d.st[m] && d.st[m].status === 'strong'; };

    var wi = whatIfs(p, B);
    d.whatIf = wi.list; d.whatIfAll = wi.all;
    // upside for winners: the better of "your usual" and "your winners" for each lever
    var best = {};
    LEVERS.forEach(function (lv) {
      var a = B[lv], b = W[lv];
      best[lv] = !isNum(a) ? b : !isNum(b) ? a : (M[lv].better === 'low' ? Math.min(a, b) : Math.max(a, b));
    });
    var up = whatIfs(p, best);
    d.upside = up.list; d.upsideAll = up.all;
    d.daily = ctx.has.day ? byDay(p.rows) : [];

    /* --- verdict --- */
    var bestSingle = d.whatIf.length ? d.whatIf[0].roas : p.roas;
    var v, reason;
    if (!p.significant) {
      if (p.purchases < 1 && isNum(B.cpp) && p.spend >= 2 * B.cpp) {
        v = 'kill';
        reason = 'Spent ' + F.money(p.spend) + ' (' + (p.spend / B.cpp).toFixed(1) + '× your usual cost per order of ' + F.money(B.cpp) + ') with zero orders.';
      } else {
        v = 'test';
        reason = 'Only ' + F.money(p.spend) + ' spent — need at least ' + F.money(ctx.minSpend) + ' to judge fairly. Numbers below can still swing a lot.';
      }
    } else if (p.roas >= target) {
      v = p.active === false ? 'relaunch' : 'scale';
      reason = 'ROAS ' + F.x(p.roas) + ' beats your target of ' + F.x(target) + (v === 'relaunch' ? ', but it is switched off. Bring it back and scale.' : '. Put more budget behind it.');
    } else if (p.roas >= be) {
      v = 'fix';
      reason = 'Profitable (ROAS ' + F.x(p.roas) + ' > break-even ' + F.x(be) + ') but below your target ' + F.x(target) + '. Fix the weakest lever below to turn it into a winner.';
    } else if (bestSingle >= be && d.whatIf.length) {
      v = 'fix';
      reason = 'Losing money now (ROAS ' + F.x(p.roas) + ' < break-even ' + F.x(be) + '), but fixing ' + M[d.whatIf[0].lever].label + ' alone could lift it to ' + F.x(bestSingle) + '.';
    } else {
      v = 'kill';
      reason = 'ROAS ' + F.x(p.roas) + ' is below break-even ' + F.x(be) + (d.whatIf.length ? ', and even fixing the biggest problem only reaches ' + F.x(bestSingle) + '.' : '.') + ' Stop spending unless you change the offer, price or creative angle completely.';
    }
    d.verdict = v; d.reason = reason;

    if (p.significant && p.purchases > 0 && p.purchases < 5) {
      d.notes.push('Only ' + F.num(p.purchases) + (Math.round(p.purchases) === 1 ? ' order' : ' orders') + ' — treat these numbers as a direction, not a final answer.');
    }
    if (!ctx.has.hook) d.notes.push('Add Hook rate / Hold rate (or 3-second video plays + ThruPlays) to your export to see where people drop inside the video.');

    /* --- issues (only for weak levers), ordered by ROAS impact --- */
    d.whatIf.forEach(function (w) {
      if (weak(w.lever)) d.issues.push(issueFor(w.lever, p, ctx, d, w, weak, strong));
    });
    var attn = [];
    if (weak('hook')) attn.push(issueFor('hook', p, ctx, d, null, weak, strong));
    if (weak('hold')) attn.push(issueFor('hold', p, ctx, d, null, weak, strong));
    if (attn.length) {
      var idx = -1;
      d.issues.forEach(function (x, i) { if (idx < 0 && (x.lever === 'ctr' || x.lever === 'cpm')) idx = i; });
      if (idx >= 0) {
        var root = d.issues[idx].lever;
        attn.forEach(function (a) { a.rootOf = root; });
        d.issues.splice.apply(d.issues, [idx + 1, 0].concat(attn));
      } else {
        attn.forEach(function (a) { a.minor = true; d.issues.push(a); });
      }
    }
    var fat = fatigueIssue(p, ctx, d);
    if (fat) d.issues.push(fat);

    /* --- strengths --- */
    d.funnel.forEach(function (f) {
      if (f.status === 'strong') d.strengths.push({ m: f.m, r: f.r, text: strengthText(f) });
    });
    d.strengths.sort(function (a, b) { return b.r - a.r; });

    /* --- scale plan for winners --- */
    if (v === 'scale' || v === 'relaunch') d.scale = scalePlan(p, ctx, d);

    /* --- headline for tables --- */
    if (v === 'test') d.headline = 'Low data';
    else if (v === 'scale' || v === 'relaunch') {
      d.headline = d.strengths.slice(0, 2).map(function (s) { return SHORT_GOOD[s.m]; }).join(' + ') || 'Balanced funnel';
    } else {
      var hl = d.issues.filter(function (i) { return !i.minor; }).slice(0, 2).map(function (i) { return SHORT_BAD[i.lever]; });
      d.headline = hl.join(' + ') || (d.whatIf[0] ? 'Slightly low ' + M[d.whatIf[0].lever].short : 'Below target');
    }
    return d;
  };

  function strengthText(f) {
    var B = f.b;
    switch (f.m) {
      case 'cpm': return 'Cheap reach — CPM ' + F.money(f.v) + ' vs your usual ' + F.money(B) + ' (' + pctDiff(f.v, B) + '% cheaper). Meta liked the creative and found buyers cheaply.';
      case 'hook': return 'Scroll-stopping opening — hook rate ' + F.pct(f.v) + ' vs ' + F.pct(B) + '. Reuse this opening style in new videos.';
      case 'hold': return 'People kept watching — hold rate ' + F.pct(f.v) + ' vs ' + F.pct(B) + '. The demo / story in the video works.';
      case 'ctr': return 'Strong click intent — CTR ' + F.pct(f.v) + ' vs ' + F.pct(B) + '. The offer and call-to-action were clear.';
      case 'cvr': return 'Visitors bought — ' + F.pct(f.v) + ' of clicks became orders vs ' + F.pct(B) + ' usually. Landing page, price and trust worked.';
      case 'aov': return 'High order value — ' + F.money(f.v) + ' per order vs ' + F.money(B) + ' usually. Each sale earns more.';
    }
    return '';
  }

  function issueFor(lever, p, ctx, d, w, weak, strong) {
    var B = ctx.B, st = d.st[lever];
    var it = {
      lever: lever,
      severity: st && st.status === 'critical' ? 'critical' : 'weak',
      impact: w ? { roas: w.roas, mult: w.mult } : null,
      title: '', detail: '', causes: [], actions: []
    };
    var ref;
    switch (lever) {
      case 'cpm':
        it.title = 'Expensive reach — CPM ' + F.money(p.cpm) + ' vs your usual ' + F.money(B.cpm);
        it.detail = 'You pay ' + pctDiff(p.cpm, B.cpm) + '% more than your typical product to show this ad 1,000 times, so every order costs more.';
        if (weak('hook')) it.causes.push('Low hook rate (' + F.pct(p.hook) + ') — Meta charges more for ads people scroll past (low engagement / quality ranking).');
        it.causes.push('Audience too narrow — stacked interests, few cities, tight age range.',
          'Placements restricted (Feed only) — Reels and Stories are usually cheaper.',
          'Budget split across many small ad sets, stuck in the Learning phase.',
          'Busy season (festive sales) or a crowded category.');
        it.actions.push('Go Broad / Advantage+ audience (only country + age) and let the creative find the buyer.',
          'Turn on Advantage+ placements so Meta can use cheaper Reels & Stories inventory.',
          'Add the "Quality ranking" and "Engagement rate ranking" columns in Ads Manager — "Below average" means the creative is the problem, not the audience.',
          'Merge small ad sets into one CBO / Advantage+ Shopping campaign so it exits learning faster (about 50 orders a week).');
        break;

      case 'ctr': {
        it.title = 'People see it but don\'t click — CTR ' + F.pct(p.ctr) + ' vs ' + F.pct(B.ctr);
        it.detail = 'Only ' + F.pct(p.ctr) + ' of people who saw the ad clicked (your usual is ' + F.pct(B.ctr) + ').';
        var sub = 'offer';
        if (isNum(p.hook)) {
          if (weak('hook')) { sub = 'hook'; it.detail += ' Biggest leak is the first 3 seconds: hook rate ' + F.pct(p.hook) + ' vs ' + F.pct(B.hook) + '.'; }
          else if (weak('hold')) { sub = 'hold'; it.detail += ' People do stop (hook ' + F.pct(p.hook) + ' is fine) but leave mid-video: hold rate ' + F.pct(p.hold) + ' vs ' + F.pct(B.hold) + '.'; }
          else { it.detail += ' Hook and hold look fine, so people watch but are not convinced to click — the offer / call-to-action is the gap.'; }
        }
        if (sub === 'hook') it.causes.push('Opening frame does not stop the scroll — slow intro, logo, nothing moving.', 'Problem or result not visible in the first 3 seconds.');
        if (sub === 'hold') it.causes.push('Video body is slow or does not deliver what the hook promised.', 'Product demo comes too late; video too long.');
        it.causes.push('Price / discount / COD not shown — no reason to click now.',
          'No clear call-to-action; headline is just the product name.',
          'Benefit unclear — the viewer does not see why they need it.');
        if (sub !== 'offer') it.actions.push('Fix the video first — see the ' + (sub === 'hook' ? 'Hook' : 'Hold') + ' card below.');
        it.actions.push('Put the offer on screen: MRP struck through + selling price + "COD available / Free delivery".',
          'End card with a clear ask ("Order now") and use the Shop Now / Order Now button.',
          'Headline = offer or main benefit, not the product name (e.g. "No more power cuts — 50% off today").',
          'Test a static image and a carousel (price + 3 benefits + reviews) next to the video.');
        ref = refList('ctr', ctx, p);
        if (ref) it.actions.push('Look at how your best-CTR products present the offer: ' + ref + '.');
        break;
      }

      case 'cvr': {
        var expected = isNum(p.clicks) && isNum(B.cvr) ? p.clicks * B.cvr : null;
        it.title = 'Clicks come, orders don\'t — conversion ' + F.pct(p.cvr) + ' vs ' + F.pct(B.cvr);
        it.detail = F.num(p.clicks) + ' link clicks turned into ' + F.num(p.purchases) + ' orders.' +
          (expected != null ? ' At your usual conversion rate the same clicks should have made about ' + F.num(expected) + ' orders.' : '');
        // pinpoint the on-site step if data exists
        var steps = ['rLpv', 'rAtc', 'rIc', 'rPur'].map(function (k) {
          return { k: k, r: ratio(k, p[k], B[k]) };
        }).filter(function (s) { return s.r != null; }).sort(function (a, b) { return a.r - b.r; });
        if (steps.length && steps[0].r < 0.85) {
          var s = steps[0].k;
          it.detail += ' Biggest on-site drop: ' + M[s].label.toLowerCase() + ' ' + F.pct(p[s]) + ' vs ' + F.pct(B[s]) + '.';
          var stepCause = {
            rLpv: 'Many clicks never load the page — page too slow on mobile data, or accidental clicks.',
            rAtc: 'Visitors look but don\'t add to cart — product page problem: price, photos, reviews or unclear offer.',
            rIc: 'Add to cart but no checkout — shipping cost shock, forced login or coupon confusion.',
            rPur: 'Checkout started but not finished — payment failure, no COD, OTP / address friction.'
          };
          it.causes.push(stepCause[s]);
        }
        if (d.st.ctr && d.st.ctr.r >= 1.3) it.causes.push('CTR is high but conversion is low — the ad creates curiosity clicks (people click just to see the price). Show the price in the ad to pre-qualify.');
        if (isNum(p.aov) && isNum(B.aov) && p.aov > 1.3 * B.aov) it.causes.push('Price (' + F.money(p.aov) + ' per order) is ' + (p.aov / B.aov).toFixed(1) + '× your usual — a higher price needs more trust: reviews, warranty, COD / EMI.');
        it.causes.push('Landing page does not match the ad (different visual, offer or price).',
          'Page slow on mobile data (more than 3 seconds).',
          'Cheaper on Amazon / Flipkart — buyers compare (use the research links below).',
          'Few reviews, no trust badges, no COD.');
        it.actions.push('Open the landing page on your phone with mobile data: the first screen must show the same visual as the ad, the price, the offer and a Buy button.',
          'Check the Amazon / Flipkart price for the same product. If cheaper there, add value (combo, free gift, warranty) rather than only cutting price.',
          'Add photo reviews / customer videos and trust badges (COD, 7-day return, secure payment) near the top.',
          'Offer COD plus a small prepaid discount; keep checkout short (1-click / 1 page).');
        if (!ctx.has.steps) it.actions.push('Add "Adds to cart" and "Checkouts initiated" to your export to see exactly which step loses people.');
        ref = refList('cvr', ctx, p);
        if (ref) it.actions.push('Compare with the landing pages of your best converters: ' + ref + '.');
        break;
      }

      case 'aov':
        it.title = 'Low order value — AOV ' + F.money(p.aov) + ' vs ' + F.money(B.aov);
        it.detail = 'Each order brings ' + pctDiff(p.aov, B.aov) + '% less revenue than your typical product, so you need cheaper clicks or better conversion to hit the same ROAS.';
        it.causes.push('Low price point and mostly single-unit orders.', 'No bundle, quantity offer or upsell.');
        it.actions.push('Bundle offer: "Buy 2 get 10% off" or a pack of 2 / 3.',
          'Add a matching add-on / upsell on the product or checkout page.',
          'Free shipping above about ' + F.money(Math.ceil(B.aov / 100) * 100) + ' to push order size up.',
          'Combo with a complementary product you already sell.');
        break;

      case 'hook':
        it.title = 'Weak scroll-stop — hook rate ' + F.pct(p.hook) + ' vs ' + F.pct(B.hook);
        it.detail = F.pct(1 - p.hook, 0) + ' of people scroll past in the first 3 seconds.';
        it.causes.push('Slow or logo intro; nothing moving in the first frame.', 'Problem or result not shown immediately.', 'Looks like an ad (studio shot) instead of native content.');
        it.actions.push('Make 3–5 versions with ONLY a new first 3 seconds; keep the rest of the video the same. Cheapest test you can run.',
          'Open with the problem — show the pain in frame 1 (e.g. "Raat ko light chali jaati hai?").',
          'Or open with the result / before → after, then explain.',
          'Big bold text on frame 1 (5–7 words) and movement — a hand using the product.',
          'UGC style: a real person talking to camera usually beats studio shots on Reels.');
        ref = refList('hook', ctx, p);
        if (ref) it.actions.push('Copy the opening style of your best hooks: ' + ref + '.');
        break;

      case 'hold':
        it.title = 'People stop but don\'t stay — hold rate ' + F.pct(p.hold) + ' vs ' + F.pct(B.hold);
        it.detail = 'Only ' + F.pct(p.hold) + ' of people who stopped kept watching.' +
          (strong('hook') ? ' Strong hook + weak hold usually means the hook promises something the video does not deliver quickly.' : '');
        it.causes.push('Slow middle; the demo comes late.', 'Hook and body don\'t match (clickbait opening).', 'Too long, no captions (most people watch on mute).');
        it.actions.push('Show the product working by second 3–5.',
          'Keep it 15–25 seconds with a cut every 1.5–2 seconds and captions.',
          'Stack 3 quick benefit demos + one short customer review clip.',
          'Make sure the body pays off exactly what the hook promised.');
        ref = refList('hold', ctx, p);
        if (ref) it.actions.push('Study the video structure of your best-hold products: ' + ref + '.');
        break;
    }
    return it;
  }

  function fatigueIssue(p, ctx, d) {
    var daily = d.daily.filter(function (x) { return x.impressions > 0; });
    var drop = null;
    if (daily.length >= 6) {
      var n = Math.floor(daily.length / 3);
      // compare the first third of days with the last third
      var sum = function (arr, k) { return arr.reduce(function (s, x) { return s + (x[k] || 0); }, 0); };
      var a = daily.slice(0, n), b = daily.slice(-n);
      var ctrA = sum(a, 'clicks') / sum(a, 'impressions'), ctrB = sum(b, 'clicks') / sum(b, 'impressions');
      var cpmA = sum(a, 'spend') / sum(a, 'impressions') * 1000, cpmB = sum(b, 'spend') / sum(b, 'impressions') * 1000;
      if (isNum(ctrA) && isNum(ctrB) && ctrA > 0 && ctrB < ctrA * 0.75) drop = { ctrA: ctrA, ctrB: ctrB, cpmA: cpmA, cpmB: cpmB };
    }
    var highFreq = isNum(p.freq) && p.freq >= 3;
    if (!drop && !highFreq) return null;
    var it = { lever: 'fatigue', severity: 'weak', impact: null, causes: [], actions: [] };
    it.title = 'Ad fatigue' + (highFreq ? ' — frequency ' + p.freq.toFixed(1) : '') + (drop ? ' — CTR fell from ' + F.pct(drop.ctrA) + ' to ' + F.pct(drop.ctrB) : '');
    it.detail = 'The same people are seeing the same ad again and again; results fade over time.';
    it.causes.push('Same creative running for weeks to the same audience.', 'Audience too small for the budget.');
    it.actions.push('Launch 2–3 fresh creatives on the same winning angle (new hook, new visuals).',
      'Broaden the audience or add new placements before raising budget further.',
      'Rotate creatives every 7–14 days when spend is high.');
    return it;
  }

  /* ROAS usually falls as budget grows. Simple model: ROAS(S) = R0 × (S/S0)^-k */
  function headroom(p, target, k) {
    if (!(p.roas > target) || !(p.spend > 0) || !(k > 0)) return null;
    var mult = Math.pow(p.roas / target, 1 / k), capped = false;
    if (mult > 10) { mult = 10; capped = true; }
    var S = p.spend * mult, R = p.roas * Math.pow(mult, -k);
    var extraRev = S * R - p.revenue;
    return {
      mult: mult, capped: capped, spend: S, roas: R, extraSpend: S - p.spend, extraRev: extraRev,
      extraOrders: isNum(p.aov) && p.aov > 0 ? extraRev / p.aov : null,
      dropPerDoubling: 1 - Math.pow(2, -k)
    };
  }
  AD.headroom = headroom;

  function scalePlan(p, ctx, d) {
    var hr = headroom(p, ctx.target, ctx.decay);
    var actions = [];
    if (d.verdict === 'relaunch') actions.push('Turn it back on: duplicate the winning campaign with the same creative (use the existing post ID to keep the likes and comments).');
    actions.push('Raise budget 20–30% every 2–3 days while ROAS stays above ' + F.x(ctx.target) + '. Avoid doubling overnight — it resets learning.');
    actions.push('Horizontal scale: put the same winning creative into a new broad / Advantage+ Shopping campaign.');
    var angle = d.strengths.some(function (s) { return s.m === 'hook'; }) ? ' Keep the same opening style — it is why people stopped.' : '';
    actions.push('Make 3–5 new creatives on the same winning angle (new visuals, same promise) so you are ready when the first one tires.' + angle);
    actions.push('Retarget 50% video viewers and site visitors (last 14 days) with a reviews / offer ad.');
    actions.push('Watch frequency: when it crosses ~3 and CTR starts falling, launch the next creative.');
    var under = (isNum(ctx.B.spend) && p.spend <= ctx.B.spend * 1.5) || p.roas >= ctx.target * 2;
    return { headroom: hr, actions: actions, underScaled: under };
  }

  /* ---------- what do winners have in common? ---------- */
  var STOP = { with: 1, for: 1, and: 1, the: 1, set: 1, pack: 1, new: 1, from: 1, pcs: 1, piece: 1, pieces: 1, combo: 1, of: 1, in: 1, to: 1, by: 1, kit: 0 };

  AD.dna = function (ctx) {
    var W = ctx.W, O = ctx.O;
    var drivers = ['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov', 'freq'];
    var rows = ['cpm', 'hook', 'hold', 'ctr', 'cvr', 'aov', 'cpp', 'freq', 'spend']
      .filter(function (m) { return isNum(W[m]) && isNum(O[m]); })
      .map(function (m) {
        var adv = ratio(m, W[m], O[m]);
        return { m: m, w: W[m], o: O[m], adv: adv, sep: adv ? Math.abs(Math.log(adv)) : 0 };
      });

    var drv = rows.filter(function (r) { return drivers.indexOf(r.m) >= 0; }).sort(function (a, b) { return b.sep - a.sep; });
    var formula = drv.filter(function (r) { return r.adv >= 1.15; }).slice(0, 4).map(function (r) { return { m: r.m, adv: r.adv, text: formulaText(r) }; });
    var notDrivers = drv.filter(function (r) { return r.adv <= 0.87; }).map(function (r) {
      return { m: r.m, text: M[r.m].label + ': winners were actually ' + (M[r.m].better === 'low' ? 'higher' : 'lower') + ' (' + F.metric(r.m, r.w) + ' vs ' + F.metric(r.m, r.o) + ') — not what drives ROAS in your account.' };
    });

    // spend comparison: were winners under-funded?
    var spendRow = rows.filter(function (r) { return r.m === 'spend'; })[0];

    // price bands
    var edges = AD.currency === '₹' ? [0, 500, 1000, 2000, 3000, 5000, Infinity] : [0, 10, 25, 50, 100, 200, Infinity];
    var wset = new Set(ctx.winners);
    var bands = [];
    for (var i = 0; i < edges.length - 1; i++) {
      var lo = edges[i], hi = edges[i + 1];
      var ps = ctx.pool.filter(function (p) { return isNum(p.aov) && p.aov >= lo && p.aov < hi; });
      if (!ps.length) continue;
      bands.push(groupStats(hi === Infinity ? F.money(lo) + '+' : F.money(lo) + ' – ' + F.money(hi), ps, wset));
    }

    // keywords in product names
    var kw = {};
    ctx.pool.forEach(function (p) {
      var words = String(p.product || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 3 && !STOP[w] && !/^\d+$/.test(w); });
      Array.from(new Set(words)).forEach(function (w) { (kw[w] = kw[w] || []).push(p); });
    });
    var keywords = Object.keys(kw).filter(function (w) { return kw[w].length >= 2; })
      .map(function (w) { return groupStats(w, kw[w], wset); })
      .sort(function (a, b) { return b.roas - a.roas; });

    // launch month
    var mon = {};
    ctx.pool.forEach(function (p) {
      if (!p.start) return;
      var k = p.start.getFullYear() * 100 + p.start.getMonth();
      (mon[k] = mon[k] || { d: p.start, ps: [] }).ps.push(p);
    });
    var months = Object.keys(mon).map(Number).sort().map(function (k) { return groupStats(F.month(mon[k].d), mon[k].ps, wset); });

    // buyers / owners (from campaign names)
    var buy = {};
    ctx.pool.forEach(function (p) {
      p.buyers.forEach(function (b) { (buy[b] = buy[b] || []).push(p); });
    });
    var buyers = Object.keys(buy).length >= 2 ? Object.keys(buy).map(function (b) { return groupStats(b, buy[b], wset); }).sort(function (a, b) { return b.roas - a.roas; }) : [];

    var opportunities = ctx.products.filter(function (p) { return p.diag && p.diag.scale; })
      .sort(function (a, b) {
        var x = a.diag.scale.headroom ? a.diag.scale.headroom.extraRev : 0;
        var y = b.diag.scale.headroom ? b.diag.scale.headroom.extraRev : 0;
        return y - x;
      });

    return { rows: rows, formula: formula, notDrivers: notDrivers, spendRow: spendRow, bands: bands, keywords: keywords, months: months, buyers: buyers, opportunities: opportunities };
  };

  function groupStats(label, ps, wset) {
    var spend = 0, rev = 0, orders = 0;
    ps.forEach(function (p) { spend += p.spend; rev += p.revenue; orders += p.purchases; });
    return {
      label: label, count: ps.length, spend: spend, revenue: rev, orders: orders,
      roas: spend > 0 ? rev / spend : 0,
      winners: ps.filter(function (p) { return wset.has(p); }).length
    };
  }

  function formulaText(r) {
    var x = r.adv >= 1.995 ? r.adv.toFixed(1) + '×' : Math.round((r.adv - 1) * 100) + '%';
    switch (r.m) {
      case 'cpm': return 'Cheaper reach — winners\' CPM ' + F.money(r.w) + ' vs ' + F.money(r.o) + ' for the rest (' + x + ' better). Broad-appeal products with engaging creatives get cheaper delivery.';
      case 'hook': return 'Stronger first 3 seconds — hook rate ' + F.pct(r.w) + ' vs ' + F.pct(r.o) + ' (' + x + ' better).';
      case 'hold': return 'Videos people keep watching — hold rate ' + F.pct(r.w) + ' vs ' + F.pct(r.o) + ' (' + x + ' better).';
      case 'ctr': return 'More clicks — CTR ' + F.pct(r.w) + ' vs ' + F.pct(r.o) + ' (' + x + ' better). Clear offer + strong reason to click.';
      case 'cvr': return 'Better conversion after the click — ' + F.pct(r.w) + ' vs ' + F.pct(r.o) + ' (' + x + ' better). Landing page, price and trust matter a lot in your account.';
      case 'aov': return 'Higher order value — ' + F.money(r.w) + ' vs ' + F.money(r.o) + ' (' + x + ' more per order).';
      case 'freq': return 'Lower frequency — ' + r.w.toFixed(2) + ' vs ' + r.o.toFixed(2) + '. Winners reached fresh people instead of repeating.';
    }
    return '';
  }
})(window.AD);
