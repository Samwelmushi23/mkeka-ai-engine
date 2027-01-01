// Free, public-domain sources. To switch to a paid API later, only this file has to change.
import { readFile } from 'node:fs/promises';
import { LEAGUES, TEAMS } from './teams.js';
const RES = process.env.RESULTS_BASE || 'https://raw.githubusercontent.com/datasets/football-datasets/main/datasets';
const FIX = process.env.FIXTURES_BASE || 'https://raw.githubusercontent.com/openfootball/football.json/master';
async function load(base, path) {
  if (!base.startsWith('http')) return readFile(`${base}/${path}`, 'utf8');
  for (let i = 0; ; i++) {
    const r = await fetch(`${base}/${path}`).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) return r.text();
    if (i === 2) throw new Error(`${path}: ${r.status}`);
    await new Promise((s) => setTimeout(s, 2000 * (i + 1)));
  }
}
const NUM = ['FTHG', 'FTAG', 'HTHG', 'HTAG', 'HST', 'AST', 'HC', 'AC', 'HY', 'AY', 'HR', 'AR'];
export function parseCsv(txt) {
  const [h, ...ls] = txt.replace(/^\uFEFF/, '').trim().split(/\r?\n/); const cols = h.split(',');
  return ls.map((l) => { const v = l.split(','); const o = {}; cols.forEach((c, i) => (o[c] = v[i]));
    for (const n of NUM) o[n] = o[n] === '' || o[n] == null ? NaN : +o[n];
    o.t = Date.parse(o.Date) / 864e5; return o; }).filter((o) => o.t && !isNaN(o.FTHG) && !isNaN(o.FTAG));
}
const yy = (y) => String(y % 100).padStart(2, '0');
export const seasonStart = (d) => (d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);
export async function results(lg, last, n) {
  const out = [];
  for (let y = last - n + 1; y <= last; y++) {
    const rows = parseCsv(await load(RES, `${lg.dir}/season-${yy(y)}${yy(y + 1)}.csv`));
    rows.forEach((r) => (r.season = y)); out.push(...rows);
  }
  return out.sort((a, b) => a.t - b.t);
}
export async function fixtures(lg, season) {
  const j = JSON.parse(await load(FIX, `${season}-${yy(season + 1)}/${lg.fx}.json`));
  return j.matches.map((m) => {
    const h = TEAMS[m.team1], a = TEAMS[m.team2];
    if (!h || !a) { console.warn('Unknown team, skipped:', m.team1, m.team2); return null; }
    return { date: m.date, time: m.time || null, round: m.round, h, a };
  }).filter(Boolean);
}
export { LEAGUES };
