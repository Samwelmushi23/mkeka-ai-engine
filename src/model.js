// Time-weighted attack/defence ratings (Poisson, shrunk to a prior) for goals, shots on target, corners and cards.
export const CFG = { halfLife: { g: 300, s: 150, c: 300, k: 150 }, prior: { g: 4, s: 20, c: 80, k: 25 }, sotBlend: 0.3, rho: -0.06 }; // chosen by `npm run backtest -- --tune`
const ok = (x) => !isNaN(x);
const OBS = {
  s: (r) => [r.HST, r.AST], c: (r) => [r.HC, r.AC],
  k: (r) => [r.HY + r.HR, r.AY + r.AR],
};
export function fit(rows, now, cfg = CFG) {
  const conv = (() => { let g = 0, s = 0; for (const r of rows) if (ok(r.HST + r.AST)) { g += r.FTHG + r.FTAG; s += r.HST + r.AST; } return s ? g / s : 0; })();
  const b = cfg.sotBlend;
  const obs = { ...OBS, g: (r) => ok(r.HST + r.AST) ? [(1 - b) * r.FTHG + b * conv * r.HST, (1 - b) * r.FTAG + b * conv * r.AST] : [r.FTHG, r.FTAG] };
  const season = Math.max(...rows.map((r) => r.season));
  const seen = new Set(rows.filter((r) => r.season === season - 1).flatMap((r) => [r.HomeTeam, r.AwayTeam]));
  const out = {};
  for (const m of ['g', 's', 'c', 'k']) {
    const D = [];
    for (const r of rows) { const [x, y] = obs[m](r); if (ok(x + y)) D.push([r.HomeTeam, r.AwayTeam, x, y, 0.5 ** ((now - r.t) / cfg.halfLife[m])]); }
    let W = 0, H = 0, A = 0; for (const d of D) { W += d[4]; H += d[4] * d[2]; A += d[4] * d[3]; }
    let bh = H / W, ba = A / W; const att = {}, def = {}, pa = {}, pd = {};
    for (const d of D) for (const t of [d[0], d[1]]) if (!(t in att)) {
      const promoted = !seen.has(t); // newly promoted sides start below average
      pa[t] = promoted && m !== 'k' ? 0.87 : 1; pd[t] = promoted && m !== 'k' ? 1.13 : 1; att[t] = pa[t]; def[t] = pd[t];
    }
    const k = cfg.prior[m];
    for (let it = 0; it < 25; it++) {
      const s = {}, e = {}; for (const t in att) { s[t] = k * pa[t]; e[t] = k; }
      for (const [h, a, x, y, w] of D) { s[h] += w * x; e[h] += w * bh * def[a]; s[a] += w * y; e[a] += w * ba * def[h]; }
      for (const t in att) att[t] = s[t] / e[t];
      for (const t in att) { s[t] = k * pd[t]; e[t] = k; }
      for (const [h, a, x, y, w] of D) { s[a] += w * x; e[a] += w * bh * att[h]; s[h] += w * y; e[h] += w * ba * att[a]; }
      for (const t in att) def[t] = s[t] / e[t];
      let eh = 0, ea = 0; for (const [h, a, , , w] of D) { eh += w * att[h] * def[a]; ea += w * att[a] * def[h]; }
      bh = H / eh; ba = A / ea;
    }
    // over-dispersion of totals and of single-team counts (negative binomial)
    let n = 0, vt = 0, mt = 0, v1 = 0, m1 = 0;
    for (const [h, a, x, y, w] of D) { const mh = bh * att[h] * def[a], ma = ba * att[a] * def[h];
      n += w; vt += w * ((x + y - mh - ma) ** 2 - (mh + ma)); mt += w * (mh + ma) ** 2;
      v1 += w * ((x - mh) ** 2 - mh + (y - ma) ** 2 - ma); m1 += w * (mh ** 2 + ma ** 2); }
    out[m] = { att, def, bh, ba, alphaT: Math.max(0, vt / mt), alpha1: Math.max(0, v1 / m1) };
  }
  return out;
}
export function means(M, h, a) {
  const o = {}; for (const m in M) { const r = M[m]; const g = (x, t) => x[t] ?? 1; o[m] = [r.bh * g(r.att, h) * g(r.def, a), r.ba * g(r.att, a) * g(r.def, h)]; } return o;
}
export function nb(mu, alpha, max) { // pmf 0..max
  const p = []; if (alpha < 1e-4) { let x = Math.exp(-mu); for (let i = 0; i <= max; i++) { p.push(x); x *= mu / (i + 1); } return p; }
  const r = 1 / alpha, q = mu / (mu + r); let x = (1 - q) ** r; for (let i = 0; i <= max; i++) { p.push(x); x *= (q * (i + r)) / (i + 1); } return p;
}
export function scoreGrid(lh, la, rho) {
  const P = nb(lh, 0, 10), Q = nb(la, 0, 10), G = P.map((p) => Q.map((q) => p * q));
  G[0][0] *= 1 - lh * la * rho; G[0][1] *= 1 + lh * rho; G[1][0] *= 1 + la * rho; G[1][1] *= 1 - rho;
  const s = G.flat().reduce((a, b) => a + b); return G.map((r) => r.map((x) => x / s));
}
