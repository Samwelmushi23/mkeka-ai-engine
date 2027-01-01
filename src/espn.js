// Optional extra: exact kick-off times and live-match ids from ESPN's public scoreboard (unofficial, no key).
// If it is ever unavailable the engine carries on with the fixture list alone.
const SLUG = { PL: 'eng.1', LL: 'esp.1', SA: 'ita.1', BL: 'ger.1', L1: 'fra.1' };
const ALIAS = { internazionale: 'inter milan', 'as roma': 'roma', milan: 'ac milan', 'psg': 'paris saint germain', 'sv elversberg': 'elversberg',
  'afc bournemouth': 'bournemouth', 'brighton hove albion': 'brighton', 'tottenham hotspur': 'tottenham', 'athletic club': 'athletic bilbao', 'mainz': 'mainz 05', 'fc cologne': 'fc koln', 'borussia monchengladbach': 'monchengladbach',
  'vfb stuttgart': 'stuttgart', 'sc freiburg': 'freiburg', 'fc augsburg': 'augsburg', 'tsg hoffenheim': 'hoffenheim', 'fc union berlin': 'union berlin', 'as monaco': 'monaco', 'stade rennais': 'rennes', 'le havre ac': 'le havre', 'aj auxerre': 'auxerre', 'hamburg sv': 'hamburger sv', 'sc paderborn 07': 'paderborn', '1 fc union berlin': 'union berlin', deportivo: 'deportivo la coruna', 'deportivo la coruna': 'deportivo la coruna' };
export const norm = (s) => { const n = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return ALIAS[n] || n; };
const board = async (lgId, d) => { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${SLUG[lgId]}/scoreboard?dates=${d.replaceAll('-', '')}`, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`ESPN ${r.status}`); return (await r.json()).events || []; };
// Turns one finished ESPN match into the same row shape as the main results data. Returns null if unfinished or the score is unclear.
export function toRow(e, fdName, season) {
  const c = e.competitions?.[0]; if (!c || !/^STATUS_(FULL_TIME|FINAL)$/.test(e.status?.type?.name || '')) return null;
  const h = c.competitors.find((x) => x.homeAway === 'home'), a = c.competitors.find((x) => x.homeAway === 'away');
  const HomeTeam = fdName.get(norm(h.team.displayName)), AwayTeam = fdName.get(norm(a.team.displayName)); if (!HomeTeam || !AwayTeam) { console.warn('ESPN team not recognised:', e.name); return null; }
  const st = (t, n) => { const v = (t.statistics || []).find((s) => s.name === n)?.displayValue; return v == null || v === '' ? NaN : +v; };
  const FTHG = +h.score, FTAG = +a.score, det = c.details || [], n = (t, f) => det.filter((d) => d.team?.id === t.team.id && f(d)).length;
  const goals = det.filter((d) => d.scoringPlay && !d.shootout), full = goals.length === FTHG + FTAG, first = (t) => (full ? n(t, (d) => d.scoringPlay && !d.shootout && d.clock.value <= 2700) : NaN);
  const stats = ['wonCorners', 'shotsOnTarget'].every((k) => !isNaN(st(h, k)) && !isNaN(st(a, k))) && st(h, 'shotsOnTarget') + st(a, 'shotsOnTarget') + st(h, 'wonCorners') + st(a, 'wonCorners') > 0, v = (x) => (stats ? x : NaN);
  const Date_ = new Date(e.date).toISOString().slice(0, 10);
  return { Date: Date_, t: Date.parse(Date_) / 864e5, season, HomeTeam, AwayTeam, FTHG, FTAG, HTHG: first(h), HTAG: first(a), HST: v(st(h, 'shotsOnTarget')), AST: v(st(a, 'shotsOnTarget')), HC: v(st(h, 'wonCorners')), AC: v(st(a, 'wonCorners')),
    HY: v(n(h, (d) => d.yellowCard)), AY: v(n(a, (d) => d.yellowCard)), HR: v(n(h, (d) => d.redCard)), AR: v(n(a, (d) => d.redCard)) };
}
// Results newer than the main data, so form and ratings are hours old instead of days.
export async function freshResults(lgId, from, to, fdName, season, done) {
  const out = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) { const d = new Date(t).toISOString().slice(0, 10);
    try { for (const e of await board(lgId, d)) { const r = toRow(e, fdName, season); if (r && !done.has(`${r.HomeTeam}|${r.AwayTeam}`) && !out.some((x) => x.HomeTeam === r.HomeTeam && x.AwayTeam === r.AwayTeam)) out.push(r); } } catch (x) { console.warn(lgId, d, x.message); } }
  return out;
}
export async function schedule(lgId, days) {
  const out = new Map();
  for (const d of days) { try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${SLUG[lgId]}/scoreboard?dates=${d.replaceAll('-', '')}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) continue;
    for (const e of (await r.json()).events || []) { const c = e.competitions[0].competitors, n = (s) => norm(c.find((x) => x.homeAway === s).team.displayName);
      out.set(`${n('home')}|${n('away')}`, { kickoff: new Date(e.date).toISOString(), espnId: e.id, state: e.status?.type?.state, venue: e.competitions[0].venue?.fullName || null, scorers: ['home', 'away'].map((s) => { const l = c.find((x) => x.homeAway === s)?.leaders?.find((x) => x.name === 'goals')?.leaders?.[0]; return l?.athlete?.displayName && l.value > 0 ? { name: l.athlete.displayName, goals: l.value } : null; }) }); }
  } catch { if (!out.size) return out; } }
  return out;
}
