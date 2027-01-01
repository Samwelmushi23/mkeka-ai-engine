// Optional extra: exact kick-off times and live-match ids from ESPN's public scoreboard (unofficial, no key).
// If it is ever unavailable the engine carries on with the fixture list alone.
const SLUG = { PL: 'eng.1', LL: 'esp.1', SA: 'ita.1', BL: 'ger.1', L1: 'fra.1' };
const ALIAS = { 'atletico madrid': 'atletico madrid', internazionale: 'inter milan', 'as roma': 'roma', milan: 'ac milan', 'psg': 'paris saint germain', 'sv elversberg': 'elversberg',
  'afc bournemouth': 'bournemouth', 'brighton hove albion': 'brighton', 'tottenham hotspur': 'tottenham', 'athletic club': 'athletic bilbao', 'mainz': 'mainz 05', 'fc cologne': 'fc koln', 'borussia monchengladbach': 'monchengladbach',
  'vfb stuttgart': 'stuttgart', 'sc freiburg': 'freiburg', 'fc augsburg': 'augsburg', 'tsg hoffenheim': 'hoffenheim', 'fc union berlin': 'union berlin', 'as monaco': 'monaco', 'stade rennais': 'rennes', 'le havre ac': 'le havre', 'aj auxerre': 'auxerre', 'hamburg sv': 'hamburger sv', 'sc paderborn 07': 'paderborn', '1 fc union berlin': 'union berlin', 'deportivo la coruna': 'deportivo la coruna', 'racing santander': 'racing santander' };
export const norm = (s) => { const n = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return ALIAS[n] || n; };
export async function schedule(lgId, days) {
  const out = new Map();
  for (const d of days) { try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${SLUG[lgId]}/scoreboard?dates=${d.replaceAll('-', '')}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) continue;
    for (const e of (await r.json()).events || []) { const c = e.competitions[0].competitors, n = (s) => norm(c.find((x) => x.homeAway === s).team.displayName);
      out.set(`${n('home')}|${n('away')}`, { kickoff: new Date(e.date).toISOString(), espnId: e.id, state: e.status?.type?.state, venue: e.competitions[0].venue?.fullName || null }); }
  } catch { if (!out.size) return out; } }
  return out;
}
