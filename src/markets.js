// Every betting option: how likely it is (probs), and whether it came in (hit).
import { scoreGrid, nb } from './model.js';
const range = (a, b) => { const o = []; for (let x = a; x <= b; x++) o.push(x + 0.5); return o; };
export const KEYS = [
  ...['H', 'D', 'A'].map((x) => `1X2:${x}`), ...['1X', 'X2', '12'].map((x) => `DC:${x}`),
  ...[1.5, 2.5, 3.5].flatMap((l) => [`OU:${l}:O`, `OU:${l}:U`]), 'BTTS:Y', 'BTTS:N',
  ...['H', 'A'].flatMap((t) => [0.5, 1.5, 2.5].flatMap((l) => [`TG:${t}:${l}:O`, `TG:${t}:${l}:U`])),
  'FH:0.5:O', 'FH:0.5:U', 'FH:1.5:O', 'FH:1.5:U',
  'CB:H:O1.5', 'CB:A:O1.5', 'CB:1X:U3.5', 'CB:X2:U3.5', 'CB:1X:O1.5', 'CB:X2:O1.5',
  ...range(7, 11).flatMap((l) => [`C:${l}:O`, `C:${l}:U`]), ...['H', 'A'].flatMap((t) => range(3, 6).flatMap((l) => [`CT:${t}:${l}:O`, `CT:${t}:${l}:U`])), 'CM:H', 'CM:A',
  ...range(2, 5).flatMap((l) => [`K:${l}:O`, `K:${l}:U`]), ...['H', 'A'].flatMap((t) => range(1, 2).flatMap((l) => [`KT:${t}:${l}:O`, `KT:${t}:${l}:U`])),
  ...range(6, 10).flatMap((l) => [`S:${l}:O`, `S:${l}:U`]), ...['H', 'A'].flatMap((t) => range(2, 6).flatMap((l) => [`ST:${t}:${l}:O`, `ST:${t}:${l}:U`])),
];
export const CAT = { '1X2': 'result', DC: 'result', OU: 'goals', BTTS: 'goals', TG: 'goals', FH: 'goals', CB: 'combo', C: 'corners', CT: 'corners', CM: 'corners', K: 'cards', KT: 'cards', S: 'shots', ST: 'shots' };
export const catOf = (k) => CAT[k.split(':')[0]];
const res = { H: (h, a) => h > a, D: (h, a) => h === a, A: (h, a) => h < a, '1X': (h, a) => h >= a, X2: (h, a) => h <= a, 12: (h, a) => h !== a };
const ou = (v, l, s) => (isNaN(v) ? null : s === 'O' ? v > +l : v < +l);
const onGoals = (k) => { const [m, x, y, z] = k.split(':');
  if (m === '1X2' || m === 'DC') return res[x]; if (m === 'OU') return (h, a) => ou(h + a, x, y);
  if (m === 'BTTS') return (h, a) => (h > 0 && a > 0) === (x === 'Y'); if (m === 'TG') return (h, a) => ou(x === 'H' ? h : a, y, z);
  if (m === 'CB') return (h, a) => res[x](h, a) && ou(h + a, y.slice(1), y[0]); return null; };
export function hit(k, r) {
  const f = onGoals(k); if (f) return f(r.FTHG, r.FTAG);
  const [m, x, y, z] = k.split(':'), t = (h, a) => (x === 'H' ? h : a);
  const kh = r.HY + r.HR, ka = r.AY + r.AR;
  switch (m) { case 'FH': return ou(r.HTHG + r.HTAG, x, y); case 'C': return ou(r.HC + r.AC, x, y); case 'CT': return ou(t(r.HC, r.AC), y, z);
    case 'CM': return isNaN(r.HC + r.AC) ? null : x === 'H' ? r.HC > r.AC : r.AC > r.HC; case 'K': return ou(kh + ka, x, y); case 'KT': return ou(t(kh, ka), y, z);
    case 'S': return ou(r.HST + r.AST, x, y); case 'ST': return ou(t(r.HST, r.AST), y, z); } return null;
}
export function probs(mu, M, cfg, fhShare = 0.45) {
  const G = scoreGrid(...mu.g, cfg.rho), P = {};
  const over = (pm, l) => 1 - pm.slice(0, Math.floor(l) + 1).reduce((a, b) => a + b, 0);
  const cache = {}; const pmf = (m, t) => (cache[m + t] ??= t === 'T' ? nb(mu[m][0] + mu[m][1], M[m].alphaT, 40) : nb(mu[m][t === 'H' ? 0 : 1], M[m].alpha1, 40));
  const fh = nb((mu.g[0] + mu.g[1]) * fhShare, 0, 12);
  for (const k of KEYS) {
    const f = onGoals(k); if (f) { let s = 0; for (let h = 0; h <= 10; h++) for (let a = 0; a <= 10; a++) if (f(h, a)) s += G[h][a]; P[k] = s; continue; }
    const [m, x, y, z] = k.split(':'); const side = (o, s) => (s === 'O' ? o : 1 - o);
    if (m === 'FH') P[k] = side(over(fh, x), y);
    else if (m === 'CM') { const a = pmf('c', x), b = pmf('c', x === 'H' ? 'A' : 'H'); let s = 0, cum = 0; for (let i = 0; i < a.length; i++) { s += a[i] * cum; cum += b[i]; } P[k] = s; }
    else { const mm = m[0].toLowerCase(); P[k] = m.length === 1 ? side(over(pmf(mm, 'T'), x), y) : side(over(pmf(mm, x), y), z); }
  }
  return { P, G };
}
const lg = (p) => Math.log(p / (1 - p)), sg = (x) => 1 / (1 + Math.exp(-x)), cl = (p) => Math.min(0.995, Math.max(0.005, p));
export const shrink = (p, base, b) => sg(lg(cl(base)) + b * (lg(cl(p)) - lg(cl(base))));
export function calibrate(P, base, slopes) {
  const o = {}; for (const k in P) o[k] = shrink(P[k], base[k], slopes[catOf(k)] ?? 1);
  const s = o['1X2:H'] + o['1X2:D'] + o['1X2:A']; for (const x of 'HDA') o[`1X2:${x}`] /= s; // keep the three results adding to 100%
  o['DC:1X'] = o['1X2:H'] + o['1X2:D']; o['DC:X2'] = o['1X2:A'] + o['1X2:D']; o['DC:12'] = o['1X2:H'] + o['1X2:A']; return o;
}
export function baseRates(rows) { const o = {}; for (const k of KEYS) { let n = 0, s = 0; for (const r of rows) { const v = hit(k, r); if (v != null) { n++; s += v; } } o[k] = (s + 1) / (n + 2); } return o; }
// Ranking: reward a pick for being likely AND for telling us more than the league average does,
// so "Over 0.5 goals"-style filler never wins.
export const info = (p, b) => p * Math.log(p / b) + (1 - p) * Math.log((1 - p) / (1 - b));
// Shots on target are the most predictable option but fewer bookmakers offer them, so they need a bigger lead to be the main pick.
export const LEAD = 0.1;
export const WEIGHT = { shots: 0.55 };
export function pick(P, base, { min = 0.6, max = 0.9 } = {}) {
  const c = KEYS.filter((k) => P[k] >= min && P[k] <= max && P[k] > base[k] + 0.03).map((k) => ({ key: k, cat: catOf(k), p: P[k], base: base[k], score: (info(P[k], base[k]) + 0.12 * (P[k] - 0.6)) * (WEIGHT[catOf(k)] ?? 1) })).sort((a, b) => b.score - a.score);
  const byCat = []; for (const x of c) if (!byCat.some((y) => y.cat === x.cat)) byCat.push(x); // The main pick must be clearly better than the league average, not just a safe-looking bet that usually comes in anyway.
  const main = c.find((x) => x.p - x.base >= LEAD) || c[0] || null; if (main) { const rest = byCat.filter((x) => x.cat !== main.cat); return { main, byCat: [main, ...rest], all: c }; }
  return { main, byCat, all: c };
}
export function label(k, H, A) {
  const [m, x, y, z] = k.split(':'), T = x === 'H' ? H : A, w = (s) => (s === 'O' ? 'Over' : 'Under');
  const R = { H: `${H} to win`, D: 'Draw', A: `${A} to win`, '1X': `${H} win or draw`, X2: `${A} win or draw`, 12: `${H} or ${A} to win (no draw)` };
  switch (m) { case '1X2': case 'DC': return R[x]; case 'OU': return `${w(y)} ${x} goals`; case 'BTTS': return x === 'Y' ? 'Both teams to score' : 'Both teams NOT to score';
    case 'TG': return y === '0.5' ? (z === 'O' ? `${T} to score` : `${T} not to score`) : `${T} ${w(z).toLowerCase()} ${y} goals`; case 'FH': return `${w(y)} ${x} goals in first half`;
    case 'CB': return `${R[x]} & ${y[0] === 'O' ? 'over' : 'under'} ${y.slice(1)} goals`; case 'C': return `${w(y)} ${x} corners`; case 'CT': return `${T} ${w(z).toLowerCase()} ${y} corners`;
    case 'CM': return `${T} to win most corners`; case 'K': return `${w(y)} ${x} cards`; case 'KT': return `${T} ${w(z).toLowerCase()} ${y} cards`; case 'S': return `${w(y)} ${x} shots on target`; case 'ST': return `${T} ${w(z).toLowerCase()} ${y} shots on target`; } return k;
}

export function labelSw(k, H, A) {
  const [m, x, y, z] = k.split(':'), T = x === 'H' ? H : A, w = (s) => (s === 'O' ? 'zaidi ya' : 'chini ya');
  const R = { H: `${H} kushinda`, D: 'Sare', A: `${A} kushinda`, '1X': `${H} kushinda au sare`, X2: `${A} kushinda au sare`, 12: `${H} au ${A} kushinda (hakuna sare)` };
  switch (m) { case '1X2': case 'DC': return R[x]; case 'OU': return `Magoli ${w(y)} ${x}`; case 'BTTS': return x === 'Y' ? 'Timu zote kufunga' : 'Angalau timu moja kutofunga';
    case 'TG': return y === '0.5' ? (z === 'O' ? `${T} kufunga goli` : `${T} kutofunga`) : `${T} magoli ${w(z)} ${y}`; case 'FH': return `Kipindi cha kwanza: magoli ${w(y)} ${x}`;
    case 'CB': return `${R[x]} na magoli ${w(y[0])} ${y.slice(1)}`; case 'C': return `Kona ${w(y)} ${x}`; case 'CT': return `${T} kona ${w(z)} ${y}`; case 'CM': return `${T} kupata kona nyingi zaidi`;
    case 'K': return `Kadi ${w(y)} ${x}`; case 'KT': return `${T} kadi ${w(z)} ${y}`; case 'S': return `Mashuti yaliyolenga goli ${w(y)} ${x}`; case 'ST': return `${T} mashuti yaliyolenga goli ${w(z)} ${y}`; } return k;
}
