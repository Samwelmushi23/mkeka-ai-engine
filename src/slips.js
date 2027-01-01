// "Mkeka of the day": ready-made slips. Every leg is from a different match, so multiplying the chances is fair.
// A slip can change until its first match starts. After that it is locked and only marked won or lost.
import { hit } from './markets.js';
export const TYPES = [
  { type: 'safe', title: 'Safe', titleSw: 'Salama', legs: 2, min: 0.75 },
  { type: 'medium', title: 'Medium', titleSw: 'Wastani', legs: 4, min: 0.65 },
  { type: 'bold', title: 'Bold', titleSw: 'Jasiri', legs: 6, min: 0.55 },
];
const r3 = (x) => +x.toFixed(3);
export function build(date, matches, now) {
  const open = matches.filter((m) => m.date === date && m.mainPick && !m.started && m.kickoff && Date.parse(m.kickoff) > +now);
  return TYPES.map((T) => {
    const c = open.filter((m) => m.mainPick.probability >= T.min), rank = T.type === 'safe' ? (m) => m.mainPick.probability + Math.min(m.bigScore, 25) / 250 : (m) => m.bigScore;
    const legs = c.sort((a, b) => rank(b) - rank(a)).slice(0, T.legs); if (legs.length < T.legs) return null;
    legs.sort((a, b) => a.kickoff.localeCompare(b.kickoff)); const p = legs.reduce((x, m) => x * m.mainPick.probability, 1);
    return { id: `${date}-${T.type}`, date, type: T.type, title: T.title, titleSw: T.titleSw, probability: r3(p), fairOdds: +(1 / p).toFixed(2), firstKickoff: legs[0].kickoff, savedAt: now.toISOString(), status: 'pending',
      legs: legs.map((m) => ({ matchId: m.id, league: m.league, home: m.home.name, away: m.away.name, homeLogo: m.home.logo || null, awayLogo: m.away.logo || null, kickoff: m.kickoff, key: m.mainPick.key, label: m.mainPick.label, labelSw: m.mainPick.labelSw, probability: m.mainPick.probability, won: null })) };
  }).filter(Boolean);
}
export function update(slips, matches, rows, now) {
  const day = (n) => new Date(+now + n * 864e5).toISOString().slice(0, 10), kept = slips.filter((s) => Date.parse(s.firstKickoff) <= +now), ids = new Set(kept.map((s) => s.id));
  for (const d of [day(0), day(1)]) for (const s of build(d, matches, now)) if (!ids.has(s.id)) kept.push(s);
  for (const s of kept) if (s.status === 'pending') {
    for (const l of s.legs) if (l.won == null && rows.has(l.matchId)) { const r = rows.get(l.matchId), v = hit(l.key, r); if (v != null) { l.won = v; l.result = { home: r.FTHG, away: r.FTAG }; } }
    if (s.legs.some((l) => l.won === false)) s.status = 'lost'; else if (s.legs.every((l) => l.won)) s.status = 'won'; else if (+now - Date.parse(s.legs.at(-1).kickoff) > 6 * 864e5) s.status = 'void'; // postponed
  }
  // a lost slip keeps filling in its remaining legs
  for (const s of kept) if (s.status === 'lost') for (const l of s.legs) if (l.won == null && rows.has(l.matchId)) { const r = rows.get(l.matchId), v = hit(l.key, r); if (v != null) { l.won = v; l.result = { home: r.FTHG, away: r.FTAG }; } }
  return kept.sort((a, b) => b.date.localeCompare(a.date) || TYPES.findIndex((t) => t.type === a.type) - TYPES.findIndex((t) => t.type === b.type));
}
export const record = (slips) => Object.fromEntries(TYPES.map(({ type }) => { const d = slips.filter((s) => s.type === type && ['won', 'lost'].includes(s.status)); return [type, { settled: d.length, won: d.filter((s) => s.status === 'won').length }]; }));
