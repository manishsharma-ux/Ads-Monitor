/* ADS Monitor — reading Meta Ads Manager exports (CSV / Excel) and normalising rows */
(function (AD) {
  'use strict';
  var isNum = AD.isNum;

  /* Each field we understand, with header patterns tried in priority order.
     Headers are normalised first: lower-case, trailing currency like "(INR)" removed. */
  AD.FIELDS = [
    { key: 'campaign', label: 'Campaign name', group: 'name', pats: [/^campaign name$/, /^campaign$/] },
    { key: 'adset', label: 'Ad set name', group: 'name', pats: [/^ad set name$/, /^adset name$/] },
    { key: 'ad', label: 'Ad name', group: 'name', pats: [/^ad name$/] },
    { key: 'delivery', label: 'Delivery (on/off)', group: 'recommended', pats: [/^campaign delivery$/, /^ad set delivery$/, /^ad delivery$/, /^delivery( status)?$/] },
    { key: 'starts', label: 'Start date', group: 'optional', pats: [/^starts$/, /^start date$/, /^campaign start/] },
    { key: 'day', label: 'Day (daily breakdown)', group: 'optional', pats: [/^day$/, /^date$/] },
    { key: 'spend', label: 'Amount spent', group: 'required', pats: [/^amount spent/, /^spend$/, /^cost$/] },
    { key: 'impressions', label: 'Impressions', group: 'required', pats: [/^impressions$/] },
    { key: 'cpm', label: 'CPM', group: 'optional', pats: [/^cpm \(cost per 1,?000 impressions\)/, /^cpm$/] },
    { key: 'reach', label: 'Reach', group: 'optional', pats: [/^reach$/] },
    { key: 'frequency', label: 'Frequency', group: 'optional', pats: [/^frequency$/] },
    { key: 'linkClicks', label: 'Link clicks', group: 'recommended', pats: [/^link clicks$/, /^clicks \(link\)$/, /^outbound clicks$/] },
    { key: 'ctr', label: 'CTR (link click-through rate)', group: 'recommended', pats: [/^ctr \(link click-through rate\)$/, /^link ctr$/, /^ctr \(link\)$/, /^ctr$/] },
    { key: 'lpv', label: 'Landing page views', group: 'optional', pats: [/^(website )?landing page views$/] },
    { key: 'atc', label: 'Adds to cart', group: 'optional', pats: [/^(website )?adds to cart$/] },
    { key: 'ic', label: 'Checkouts initiated', group: 'optional', pats: [/^(website )?checkouts initiated$/] },
    { key: 'purchases', label: 'Purchases', group: 'required', pats: [/^(website )?purchases$/, /^results$/] },
    { key: 'revenue', label: 'Purchases conversion value', group: 'required', pats: [/^(website )?purchases? conversion value$/, /conversion value$/] },
    { key: 'roas', label: 'Purchase ROAS', group: 'optional', pats: [/^(website )?purchase roas/, /\broas\b/] },
    { key: 'cpp', label: 'Cost per purchase', group: 'optional', pats: [/^cost per (website )?purchase$/, /^cost per result$/] },
    { key: 'hook', label: 'Hook rate (custom)', group: 'recommended', pats: [/^hook( rate)?$/, /hook/, /thumb.?stop/] },
    { key: 'hold', label: 'Hold rate (custom)', group: 'recommended', pats: [/^hold( rate)?$/, /hold/] },
    { key: 'plays3s', label: '3-second video plays', group: 'optional', pats: [/^3-second video plays$/, /^3.?sec(ond)? video plays$/] },
    { key: 'thruplays', label: 'ThruPlays', group: 'optional', pats: [/^thruplays?$/] }
  ];

  AD.normHeader = function (h) {
    return String(h || '').toLowerCase().trim()
      .replace(/\s*\((inr|usd|eur|gbp|aed|sgd|aud|cad|idr|myr|php|thb|bdt|pkr|npr|lkr)\)\s*$/, '')
      .replace(/\s+/g, ' ');
  };

  AD.autoMap = function (headers) {
    var norm = headers.map(AD.normHeader), used = {}, map = {};
    AD.FIELDS.forEach(function (f) {
      map[f.key] = '';
      for (var p = 0; p < f.pats.length && !map[f.key]; p++) {
        for (var i = 0; i < norm.length; i++) {
          if (!used[i] && f.pats[p].test(norm[i])) { map[f.key] = headers[i]; used[i] = true; break; }
        }
      }
    });
    return map;
  };

  /* ---------- CSV ---------- */
  AD.parseCSV = function (text) {
    text = String(text).replace(/^﻿/, '');
    var firstLine = text.split(/\r?\n/, 1)[0];
    var delim = [',', ';', '\t'].map(function (d) { return [d, firstLine.split(d).length]; })
      .sort(function (a, b) { return b[1] - a[1]; })[0][0];
    var rows = [], row = [], field = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else { q = false; }
        } else { field += c; }
        continue;
      }
      if (c === '"') { q = true; }
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') { field += c; }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  };

  /* Find the header row (Meta exports sometimes have a title line above it) */
  AD.tableFromRows = function (rows) {
    var hi = 0;
    for (var i = 0; i < Math.min(rows.length, 15); i++) {
      var line = rows[i].join('|').toLowerCase();
      if (/impressions|amount spent/.test(line)) { hi = i; break; }
    }
    var headers = (rows[hi] || []).map(function (h) { return String(h == null ? '' : h).trim(); });
    var data = rows.slice(hi + 1).filter(function (r) {
      return r.some(function (v) { return String(v == null ? '' : v).trim() !== ''; });
    }).map(function (r) { return r.map(function (v) { return v == null ? '' : v; }); });
    return { headers: headers, rows: data };
  };

  AD.readFile = function (file) {
    return new Promise(function (resolve, reject) {
      if (/\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?|pdf|docx?|pptx?|zip)$/i.test(file.name)) {
        reject(new Error('"' + file.name + '" is not a spreadsheet. Use the file from Ads Manager: Export (download) button next to Breakdown → Export table data → CSV or Excel.'));
        return;
      }
      var reader = new FileReader();
      var isExcel = /\.(xlsx|xls|xlsm)$/i.test(file.name);
      reader.onerror = function () { reject(new Error('Could not read the file.')); };
      reader.onload = function () {
        try {
          if (isExcel) {
            if (!window.XLSX) throw new Error('Excel reader did not load. Save the file as CSV from Excel and try again.');
            var wb = window.XLSX.read(new Uint8Array(reader.result), { type: 'array', cellDates: false });
            var best = null;
            wb.SheetNames.forEach(function (n) {
              var rows = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' });
              var t = AD.tableFromRows(rows);
              var score = t.rows.length + (/impressions|amount spent/i.test(t.headers.join('|')) ? 1e6 : 0);
              if (!best || score > best.score) best = { t: t, score: score };
            });
            if (!best) throw new Error('The Excel file has no sheets.');
            resolve(best.t);
          } else {
            var t = AD.tableFromRows(AD.parseCSV(reader.result));
            if (t.headers.filter(function (h) { return h; }).length < 3) throw new Error('"' + file.name + '" is not an Ads Manager table export (it has fewer than 3 columns). Use Export → Export table data in Ads Manager.');
            resolve(t);
          }
        } catch (e) { reject(e); }
      };
      if (isExcel) reader.readAsArrayBuffer(file); else reader.readAsText(file);
    });
  };

  /* ---------- value parsing ---------- */
  AD.parseNum = function (v) {
    if (isNum(v)) return v;
    if (v == null) return null;
    var s = String(v).trim();
    if (!s || s === '-' || s === '—' || s === '–') return null;
    s = s.replace(/[₹$€£,\s]/g, '').replace(/%$/, '');
    if (/^[A-Za-z]{2,3}(?=[\d.-])/.test(s)) s = s.replace(/^[A-Za-z]{2,3}/, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : null;
  };

  AD.parseDate = function (v) {
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (v == null) return null;
    var s = String(v).trim();
    if (!s || /ongoing/i.test(s)) return null;
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
    if (m) { // assume day/month/year (India); swap if month > 12
      var a = +m[1], b = +m[2], y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
      if (b > 12 && a <= 12) { var t = a; a = b; b = t; }
      return new Date(y, b - 1, a);
    }
    var t2 = Date.parse(s);
    return isNaN(t2) ? null : new Date(t2);
  };

  function parseActive(s) {
    s = String(s || '').toLowerCase();
    if (!s) return null;
    if (/inactive|off|paused|not deliver|completed|archived|deleted|error|rejected|disapproved/.test(s)) return false;
    if (/active|learning|on\b|delivering|in review/.test(s)) return true;
    return null;
  }

  var NOT_BUYER = /^(cbo|abo|broad|lal|lookalike|retarget(ing)?|rt|asc|advantage|sales|conv(ersion)?s?|test(ing)?|new|copy|scale|scaling|india|in|v\d+|reels?|video|image|static|carousel)$/i;

  /* "DEMO1001_Solar Wall Lamp_Riya_4 Oct" -> sku, product, buyer */
  AD.parseName = function (name) {
    var clean = String(name || '').replace(/\s*[-–]\s*copy(\s*\d+)?\s*$/i, '').trim();
    var parts = clean.split(/\s*[_|]\s*|\s+[-–]\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var sku = null, product = clean, buyer = null;
    if (parts.length > 1 && /^[A-Za-z]{1,8}-?\d{2,}[A-Za-z]?$/.test(parts[0])) {
      sku = parts[0].toUpperCase();
      product = parts[1];
      buyer = parts[2] || null;
      if (buyer && (!/^[A-Za-z][A-Za-z.]{1,19}$/.test(buyer) || NOT_BUYER.test(buyer))) buyer = null;
    } else if (parts.length) {
      product = parts[0];
    }
    var key = sku || product.toLowerCase().replace(/\s+/g, ' ').trim();
    return { sku: sku, product: product, buyer: buyer, key: key };
  };

  /* Turn the raw table into clean rows the analysis understands */
  AD.normalize = function (table, mapping) {
    var H = table.headers, col = {};
    AD.FIELDS.forEach(function (f) { col[f.key] = mapping[f.key] ? H.indexOf(mapping[f.key]) : -1; });
    var has = function (k) { return col[k] >= 0; };
    var num = function (r, k) { return has(k) ? AD.parseNum(r[col[k]]) : null; };
    var str = function (r, k) { return has(k) ? String(r[col[k]] == null ? '' : r[col[k]]).trim() : ''; };

    // rate columns: Meta exports CTR as "2.06" (= 2.06%). Custom metrics may be 0.25 or 25 or "25%".
    var scale = {};
    ['ctr', 'hook', 'hold'].forEach(function (k) {
      if (!has(k)) return;
      var vals = table.rows.map(function (r) { return r[col[k]]; }).filter(function (v) { return v !== '' && v != null; });
      var hasPct = vals.some(function (v) { return String(v).indexOf('%') >= 0; });
      var max = AD.maxOf(vals.map(AD.parseNum).filter(isNum));
      scale[k] = (k === 'ctr' || hasPct || max > 1) ? 0.01 : 1;
    });

    // currency from header or values
    var cur = '₹';
    var spendHeader = mapping.spend || '';
    var cm = spendHeader.match(/\(([A-Z]{3})\)\s*$/);
    if (cm) cur = ({ INR: '₹', USD: '$', EUR: '€', GBP: '£' })[cm[1]] || (cm[1] + ' ');
    else if (has('spend') && table.rows.slice(0, 20).some(function (r) { return /\$/.test(String(r[col.spend])); })) cur = '$';

    var out = [];
    table.rows.forEach(function (r) {
      var campaign = str(r, 'campaign'), adset = str(r, 'adset'), ad = str(r, 'ad');
      var name = campaign || adset || ad;
      if (!name || /^(results? from|total)/i.test(name)) return;

      var spend = num(r, 'spend') || 0;
      var imp = num(r, 'impressions');
      var cpm = num(r, 'cpm');
      if (!isNum(imp) && cpm > 0) imp = spend / cpm * 1000;
      imp = imp || 0;
      if (spend <= 0 && imp <= 0) return;

      var clicks = num(r, 'linkClicks');
      var ctr = num(r, 'ctr');
      if (!isNum(clicks) && isNum(ctr)) clicks = ctr * scale.ctr * imp;

      var purchases = num(r, 'purchases');
      var cpp = num(r, 'cpp');
      if (!isNum(purchases) && cpp > 0) purchases = spend / cpp;

      var revenue = num(r, 'revenue');
      var roas = num(r, 'roas');
      if (!isNum(revenue) && isNum(roas)) revenue = roas * spend;

      // video: prefer the user's own Hook/Hold definitions when present
      var plays3s = num(r, 'plays3s'), thru = num(r, 'thruplays');
      var hook = num(r, 'hook'), hold = num(r, 'hold');
      if (isNum(hook)) plays3s = hook * scale.hook * imp;
      if (isNum(hold) && isNum(plays3s)) thru = hold * scale.hold * plays3s;

      var parsed = AD.parseName(campaign || adset || ad);
      out.push({
        name: name,
        label: ad || adset || campaign,
        campaign: campaign, adset: adset, ad: ad,
        sku: parsed.sku, product: parsed.product, buyer: parsed.buyer, key: parsed.key,
        deliveryText: str(r, 'delivery'),
        active: has('delivery') ? parseActive(str(r, 'delivery')) : null,
        start: has('starts') ? AD.parseDate(r[col.starts]) : null,
        day: has('day') ? AD.parseDate(r[col.day]) : null,
        spend: spend, impressions: imp,
        freq: num(r, 'frequency'),
        clicks: clicks, purchases: purchases, revenue: revenue,
        lpv: num(r, 'lpv'), atc: num(r, 'atc'), ic: num(r, 'ic'),
        plays3s: plays3s, thru: thru
      });
    });

    var missing = [], recommended = [];
    if (!has('campaign') && !has('adset') && !has('ad')) missing.push('Campaign name (or Ad set / Ad name)');
    if (!has('spend')) missing.push('Amount spent');
    if (!has('impressions') && !has('cpm')) missing.push('Impressions');
    if (!has('purchases') && !has('cpp')) missing.push('Purchases (or Results)');
    if (!has('revenue') && !has('roas')) missing.push('Purchases conversion value (or Purchase ROAS)');
    if (!has('linkClicks') && !has('ctr')) recommended.push('Link clicks or CTR (link)');
    if (!has('hook') && !has('plays3s')) recommended.push('Hook rate or 3-second video plays');
    if (!has('hold') && !has('thruplays')) recommended.push('Hold rate or ThruPlays');
    if (!has('delivery')) recommended.push('Delivery (to know which products are switched off)');

    return { rows: out, currency: cur, missing: missing, recommended: recommended };
  };
})(window.AD);
