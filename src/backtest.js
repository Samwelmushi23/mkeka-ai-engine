// Honest walk-forward test: every match is predicted using only matches played before it.
// Settings are learned on 2023/24-2024/25, then scored on 2025/26 onwards, which the learning never saw.
import { writeFile } from 'node:fs/promises';
import { LEAGUES, results } from './data.js';
import { fit, means, CFG } from './model.js';
import { KEYS, probs, hit, baseRates, catOf, shrink, calibrate, pick } from './markets.js';
const LAST = +(process.env.SEASON || 2026), all = {};
for (const l of LEAGUES) all[l.id] = await results(l, LAST, 9);
export function walk(seasons, cfg) {
  const out = [];
  for (const l of LEAGUES) { const R = all[l.id]; let M, base, at = -99;
    for (const r of R) { if (!seasons.includes(r.season)) continue;
      if (r.t - at >= 7) { const past = R.filter((x) => x.t < r.t && x.t > r.t - 365 * 4); M = fit(past, r.t, cfg); base = baseRates(past); at = r.t; }
      out.push({ r, base, lg: l.id, P: probs(means(M, r.HomeTeam, r.AwayTeam), M, cfg).P }); } }
  return out;
}
const ll = (p, y) => -Math.log(Math.max(1e-6, y ? p : 1 - p));
function catLoss(W, slopes) { const o = {}; for (const w of W) for (const k of KEYS) { const y = hit(k, w.r); if (y == null) continue; const c = catOf(k), a = (o[c] ??= { n: 0, m: 0, b: 0 }); a.n++; a.m += ll(shrink(w.P[k], w.base[k], slopes[c] ?? 1), y); a.b += ll(w.base[k], y); } for (const c in o) { o[c].m /= o[c].n; o[c].b /= o[c].n; } return o; }
const train = [2023, 2024], test = [2025, 2026].filter((y) => y <= LAST); let cfg = structuredClone(CFG);
const met = { g: ['result', 'goals', 'combo'], s: ['shots'], c: ['corners'], k: ['cards'] };
if (process.argv.includes('--tune')) {
  const best = {}; for (const hl of [150, 300, 500]) for (const pr of [0.5, 1, 2]) for (const sb of [0.3, 0.6]) {
    const c = structuredClone(CFG); for (const m in met) { c.halfLife[m] = hl; c.prior[m] = CFG.prior[m] * pr; } c.sotBlend = sb;
    const L = catLoss(walk(train, c), {}); for (const m in met) { const v = met[m].reduce((s, x) => s + L[x].m, 0); if (!best[m] || v < best[m].v) best[m] = { v, hl, p: c.prior[m], sb }; } }
  console.log(best); for (const m in met) { cfg.halfLife[m] = best[m].hl; cfg.prior[m] = best[m].p; } cfg.sotBlend = best.g.sb;
}
const Wt = walk(train, cfg), slopes = {};
for (const c of Object.values(met).flat()) { let b = [9]; for (let s = 0.4; s <= 1.3; s += 0.05) { const v = catLoss(Wt, { [c]: s })[c].m; if (v < b[0]) b = [v, +s.toFixed(2)]; } slopes[c] = b[1]; }
const W = walk(test, cfg), L = catLoss(W, slopes); console.log('slopes', slopes); console.table(L);
const rec = {}, bins = {}; const add = (o, k, h, p, b) => { const a = (o[k] ??= { n: 0, won: 0, p: 0, base: 0 }); a.n++; a.won += h; a.p += p; a.base += b; };
for (const w of W) { const P = calibrate(w.P, w.base, slopes), s = pick(P, w.base); if (!s.main) continue;
  const h = hit(s.main.key, w.r); if (h == null) continue; add(rec, 'main', h, s.main.p, s.main.base); add(rec, 'main:' + s.main.cat, h, s.main.p, s.main.base); add(bins, Math.floor(s.main.p * 20) / 20, h, s.main.p, s.main.base);
  for (const x of s.byCat) { const v = hit(x.key, w.r); if (v != null) add(rec, 'best ' + x.cat, v, x.p, x.base); } }
const fin = (o) => Object.fromEntries(Object.entries(o).sort().map(([k, a]) => [k, { n: a.n, hitRate: +(a.won / a.n).toFixed(3), predicted: +(a.p / a.n).toFixed(3), leagueAverage: +(a.base / a.n).toFixed(3) }]));
console.log('matches', W.length); console.table(fin(rec)); console.table(fin(bins));
const fav = W.reduce((s, w) => { const k = ['H', 'D', 'A'].reduce((a, b) => (w.P[`1X2:${a}`] >= w.P[`1X2:${b}`] ? a : b)); return s + hit(`1X2:${k}`, w.r); }, 0) / W.length; console.log('1X2 accuracy', fav.toFixed(3));
await writeFile(new URL('../data/model.json', import.meta.url), JSON.stringify({ cfg, slopes, backtest: { trainedOn: '2023/24-2024/25', testedOn: '2025/26 onwards', matches: W.length, winnerAccuracy: +fav.toFixed(3), picks: fin(rec), byConfidence: fin(bins) } }, null, 1));
