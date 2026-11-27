/* Demo data: 20 made-up products with realistic, internally consistent numbers
   (spend = impressions × CPM ÷ 1000, revenue = orders × order value). Not real campaigns.
   Same column names as a Meta Ads Manager export, so it goes through the same parser. */
export const SAMPLE_NAME = 'Demo: 20 sample campaigns';
export const SAMPLE_CSV = "Campaign name,Campaign delivery,Starts,Ends,Hook Rate,Hold rate,CTR (link click-through rate),Impressions,\"CPM (cost per 1,000 impressions) (INR)\",Results,Amount spent (INR),Purchase ROAS (return on ad spend),Cost per purchase (INR),AOV,Purchases conversion value (INR)\nDEMO1001_Solar Wall Lamp_Riya_4 Oct,active,2026-10-04,Ongoing,31.20%,44.80%,3.90,80308,92.40,68,7420.50,26.57,109.13,2899.00,197132.00\nDEMO1002_Smart Posture Corrector_Riya_18 Sep,off,2026-09-18,Ongoing,22.40%,26.10%,2.65,41903,148.20,34,6210.00,10.94,182.65,1999.00,67966.00\nDEMO1003_Rechargeable Mini Fan_Arjun_2 Sep,off,2026-09-02,Ongoing,36.10%,41.20%,3.10,58049,101.30,51,5880.40,13.00,115.30,1499.00,76449.00\nDEMO1004_Electric Lunch Box_Arjun_12 Oct,active,2026-10-12,Ongoing,15.80%,24.30%,0.92,22297,238.60,9,5320.00,4.23,591.11,2499.00,22491.00\nDEMO1005_Car Vacuum Cleaner_Riya_21 Sep,off,2026-09-21,Ongoing,29.70%,35.40%,2.84,44111,152.80,11,6740.20,5.38,612.75,3299.00,36289.00\nDEMO1006_Silicone Kitchen Mat Set_Neha_28 Aug,off,2026-08-28,Ongoing,26.30%,30.20%,2.12,24577,175.40,21,4310.80,8.76,205.28,1799.00,37779.00\nDEMO1007_Foldable Laptop Stand_Neha_1 Oct,active,2026-10-01,Ongoing,33.40%,39.70%,3.42,75105,118.90,57,8930.00,16.59,156.67,2599.00,148143.00\nDEMO1008_Pet Hair Remover Roller_Arjun_9 Sep,off,2026-09-09,Ongoing,39.20%,46.50%,3.75,51616,96.10,49,4960.30,12.83,101.23,1299.00,63651.00\nDEMO1009_LED Vanity Mirror Light_Riya_25 Sep,off,2026-09-25,Ongoing,27.80%,29.40%,2.30,9977,612.48,14,6110.70,8.02,436.48,3499.00,48986.00\nDEMO1010_Portable Blender Bottle_Neha_6 Oct,off,2026-10-06,Ongoing,24.60%,22.80%,1.95,25781,211.40,19,5450.00,5.92,286.84,1699.00,32281.00\nDEMO1011_Waterproof Shoe Covers_Arjun_14 Oct,off,2026-10-14,Ongoing,14.20%,18.60%,0.71,9297,342.09,1,3180.40,0.31,3180.40,999.00,999.00\nDEMO1012_Neck and Shoulder Massager_Riya_14 Sep,off,2026-09-14,Ongoing,30.50%,37.90%,2.58,34432,164.70,27,5670.90,5.71,210.03,1199.00,32373.00\nDEMO1013_Magnetic Car Phone Mount_Neha_30 Sep,off,2026-09-30,Ongoing,33.90%,28.40%,2.71,29369,143.20,31,4205.60,6.63,135.66,899.00,27869.00\nDEMO1014_Indoor Herb Garden Kit_Riya_20 Nov,active,2026-11-20,Ongoing,25.10%,31.00%,1.88,7713,189.29,2,1460.00,3.01,730.00,2199.00,4398.00\nDEMO1015_Electric Spin Scrubber_Arjun_11 Sep,off,2026-09-11,Ongoing,34.70%,42.10%,3.05,50965,124.60,33,6350.20,14.55,192.43,2799.00,92367.00\nDEMO1016_Travel Organizer Pouch Set_Neha_9 Oct,off,2026-10-09,Ongoing,19.40%,21.70%,1.12,17925,268.90,7,4820.10,2.18,688.59,1499.00,10493.00\nDEMO1017_Smart Plant Moisture Sensor_Riya_16 Oct,off,2026-10-16,Ongoing,16.30%,19.80%,0.64,8469,402.70,1,3410.50,0.56,3410.50,1899.00,1899.00\nDEMO1018_Cordless Hair Straightener_Neha_19 Sep,off,2026-09-19,Ongoing,28.90%,33.60%,2.24,29626,236.80,22,7015.40,10.97,318.88,3499.00,76978.00\nDEMO1019_Baby Bottle Warmer_Arjun_3 Oct,off,2026-10-03,Ongoing,23.70%,27.90%,1.74,18439,284.20,12,5240.30,5.26,436.69,2299.00,27588.00\nDEMO1020_Mosquito Killer Lamp_Riya_19 Aug,active,2026-08-19,Ongoing,37.40%,45.30%,2.96,102828,88.70,84,9120.80,17.49,108.58,1899.00,159516.00";

/* The demo also comes with an earlier month, so the "What changed" page has something to show.
   Each product's levers are nudged with a made-up story (a CPM spike, a tired creative, a better landing page). */
export const SAMPLE_PREV_NAME = 'Demo: the month before';
const CUR_RANGE = ['2026-10-27', '2026-11-25'], PREV_RANGE = ['2026-09-27', '2026-10-26'];

type F = { spend?: number; cpm?: number; ctr?: number; cvr?: number; hook?: number; on?: boolean };
const STORY: Record<string, F> = {
  DEMO1001: { spend: 0.55, cvr: 0.8, cpm: 1.05 },
  DEMO1002: { spend: 1.1, cpm: 0.86, on: true },
  DEMO1003: { spend: 1.2, ctr: 1.05, on: true },
  DEMO1004: { spend: 1.3, ctr: 1.55, hook: 1.3 },
  DEMO1005: { cvr: 1.12, on: true },
  DEMO1006: { spend: 0.8 },
  DEMO1007: { spend: 0.7, cpm: 1.22 },
  DEMO1008: { spend: 1.1, on: true },
  DEMO1009: { cpm: 0.55, on: true },
  DEMO1010: { cvr: 1.3, on: true },
  DEMO1011: { spend: 0.4 },
  DEMO1012: { ctr: 0.85, on: true },
  DEMO1013: { cvr: 1.25, on: true },
  DEMO1015: { spend: 1.25, on: true },
  DEMO1016: { spend: 1.1, ctr: 1.2, on: true },
  DEMO1017: { spend: 0.3 },
  DEMO1018: { cvr: 0.85, on: true },
  DEMO1019: { on: true },
  DEMO1020: { spend: 0.8, ctr: 0.86 },
};

const csvLine = (r: string[]) => r.map((v) => (/[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',');

function withRange(lines: string[][], [a, b]: string[]): string {
  return [[...lines[0], 'Reporting starts', 'Reporting ends'], ...lines.slice(1).map((r) => [...r, a, b])].map(csvLine).join('\n');
}

function parse(csv: string): string[][] {
  return csv.split('\n').map((line) => {
    const out: string[] = []; let f = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(f); f = ''; } else f += c;
    }
    out.push(f);
    return out;
  });
}

export const sampleCurrentCsv = () => withRange(parse(SAMPLE_CSV), CUR_RANGE);

export function samplePreviousCsv(): string {
  const [head, ...rows] = parse(SAMPLE_CSV);
  const out: string[][] = [head];
  for (const r of rows) {
    const sku = r[0].split('_')[0];
    if (r[2] > PREV_RANGE[1]) continue; // launched after that month
    const f = STORY[sku] ?? {};
    const [hook, hold, ctr, imp, cpm, results, spend, , , aov] = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => parseFloat(r[i]));
    const cvr = results / ((imp * ctr) / 100);
    const s2 = spend * (f.spend ?? 0.9), cpm2 = cpm * (f.cpm ?? 1), imp2 = Math.round((s2 / cpm2) * 1000);
    const ctr2 = ctr * (f.ctr ?? 1), res2 = Math.max(0, Math.round(((imp2 * ctr2) / 100) * cvr * (f.cvr ?? 1)));
    const rev2 = res2 * aov;
    out.push([
      r[0], f.on ? 'active' : r[1], r[2], r[3],
      `${(hook * (f.hook ?? 1)).toFixed(2)}%`, `${hold.toFixed(2)}%`, ctr2.toFixed(2), String(imp2), cpm2.toFixed(2), String(res2),
      s2.toFixed(2), (rev2 / s2).toFixed(2), res2 ? (s2 / res2).toFixed(2) : '', aov.toFixed(2), rev2.toFixed(2),
    ]);
  }
  // a product that ran then and was stopped since
  out.push(['DEMO0995_Magnetic Eyelash Kit_Neha_2 Sep', 'off', '2026-09-02', 'Ongoing', '21.00%', '24.00%', '1.60', '24762', '210.00', '9', '5200.00', '3.11', '577.78', '1799.00', '16191.00']);
  return withRange(out, PREV_RANGE);
}
