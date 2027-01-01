// Builds data/predictions.json (what the app reads) and keeps an honest public record in data/history.json.
import { readFile, writeFile } from 'node:fs/promises';
import { LEAGUES, results, fixtures, seasonStart } from './data.js';
import { fit, means } from './model.js';
import { probs, hit, baseRates, calibrate, pick, label, catOf } from './markets.js';
import { schedule, norm, freshResults } from './espn.js';
import { TEAMS } from './teams.js';
const DAYS = 8, now = new Date(process.env.NOW || Date.now()), today = now.toISOString().slice(0, 10), S = seasonStart(now);
const at = (f) => new URL(`../data/${f}`, import.meta.url), json = async (f, d) => { try { return JSON.parse(await readFile(at(f), 'utf8')); } catch { return d; } };
const { cfg, slopes, backtest } = await json('model.json'); const hist = await json('history.json', []);
// The top pick is the best of ~80 options, which makes raw confidence run slightly high; correct it by what the test showed.
const fix = backtest.picks.main.hitRate / backtest.picks.main.predicted, r3 = (x) => +x.toFixed(3), r1 = (x) => +x.toFixed(1);
const days = [...Array(DAYS)].map((_, i) => new Date(Date.parse(today) + i * 864e5).toISOString().slice(0, 10));
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), fin = (x) => !isNaN(x);
function form(R, t, n = 6) { return R.filter((r) => r.HomeTeam === t || r.AwayTeam === t).slice(-n).reverse().map((r) => { const h = r.HomeTeam === t, gf = h ? r.FTHG : r.FTAG, ga = h ? r.FTAG : r.FTHG;
  return { date: r.Date, opp: h ? r.AwayTeam : r.HomeTeam, home: h, gf, ga, res: gf > ga ? 'W' : gf < ga ? 'L' : 'D', corners: h ? r.HC : r.AC, cards: h ? r.HY + r.HR : r.AY + r.AR, sot: h ? r.HST : r.AST, tot: { corners: r.HC + r.AC, cards: r.HY + r.HR + r.AY + r.AR, sot: r.HST + r.AST } }; }); }
function summary(f) { const c = (s) => f.filter((x) => x.res === s).length; return { string: f.slice(0, 5).map((x) => x.res).join(''), played: f.length, w: c('W'), d: c('D'), l: c('L'), goalsFor: r1(avg(f.map((x) => x.gf))), goalsAgainst: r1(avg(f.map((x) => x.ga))), corners: r1(avg(f.map((x) => x.corners).filter(fin))), cards: r1(avg(f.map((x) => x.cards).filter(fin))), shotsOnTarget: r1(avg(f.map((x) => x.sot).filter(fin))) }; }
function table(R) { const T = {}; for (const r of R) for (const [t, f, a] of [[r.HomeTeam, r.FTHG, r.FTAG], [r.AwayTeam, r.FTAG, r.FTHG]]) { const x = (T[t] ??= { t, p: 0, pts: 0, gd: 0, gf: 0 }); x.p++; x.pts += f > a ? 3 : f === a ? 1 : 0; x.gd += f - a; x.gf += f; }
  return Object.fromEntries(Object.values(T).sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf).map((x, i) => [x.t, { position: i + 1, points: x.pts, played: x.p, goalDiff: x.gd }])); }
function reasons(p, c) { const { H, A, mu, fh, fa, th, ta, h2h, base } = c, o = [], cat = p.cat;
  o.push(`The model gives this ${Math.round(p.p * 100)}%; the league average for the same bet is ${Math.round(base[p.key] * 100)}%.`);
  const n = fh.length, m = fa.length, tot = (k) => r1(avg([...fh, ...fa].map((x) => x.tot[k]).filter(fin)));
  if (cat === 'corners') o.push(`Expected corners: ${H} ${r1(mu.c[0])}, ${A} ${r1(mu.c[1])}.`, `Their recent matches averaged ${tot('corners')} corners in total.`);
  else if (cat === 'cards') o.push(`Expected cards: ${H} ${r1(mu.k[0])}, ${A} ${r1(mu.k[1])}.`, `Their recent matches averaged ${tot('cards')} cards in total.`);
  else if (cat === 'shots') o.push(`Expected shots on target: ${H} ${r1(mu.s[0])}, ${A} ${r1(mu.s[1])}.`, `Their recent matches averaged ${tot('sot')} shots on target in total.`);
  else { o.push(`Expected goals: ${H} ${r1(mu.g[0])}, ${A} ${r1(mu.g[1])}.`);
    if (n && m) o.push(`Last ${n}: ${H} won ${fh.filter((x) => x.res === 'W').length} and scored ${r1(avg(fh.map((x) => x.gf)))} a game; ${A} won ${fa.filter((x) => x.res === 'W').length} and scored ${r1(avg(fa.map((x) => x.gf)))}.`); }
  if (th && ta && cat !== 'cards') o.push(`League places: ${H} ${th.position}, ${A} ${ta.position}.`);
  if (h2h.length >= 3) { const y = h2h.map((r) => hit(p.key.replace(/:(H|A)\b/, ':$1'), r)).filter((v) => v != null); const neutral = /^(OU|BTTS|FH|C|K|S):/.test(p.key); if (neutral && y.length >= 3) o.push(`It came in for ${y.filter(Boolean).length} of their last ${y.length} league meetings.`); }
  return o; }
const TITLES = { result: 'Match result', goals: 'Goals', combo: 'Combined bets', corners: 'Corners', cards: 'Cards', shots: 'Shots on target' };
const matches = [], fdName = new Map(Object.values(TEAMS).map(([fd, name]) => [norm(name), fd])); let dataTo = '', added = 0;
for (const L of LEAGUES) {
  let R, F; try { R = await results(L, S, 5); F = await fixtures(L, S); } catch (e) { console.warn('Skipped', L.name, e.message); continue; }
  if (!process.env.NO_ESPN) { const now_ = R.filter((r) => r.season === S), last = now_.at(-1)?.Date, have = new Set(now_.map((r) => `${r.HomeTeam}|${r.AwayTeam}`));
    // start 3 days before the newest known result, because its last round can be half complete
    if (last) { const from = new Date(Math.max(Date.parse(last) - 3 * 864e5, Date.parse(today) - 40 * 864e5)).toISOString().slice(0, 10), extra = await freshResults(L.id, from, today, fdName, S, have); added += extra.length; R = [...R, ...extra].sort((x, y) => x.t - y.t); } }
  const newest = R.at(-1)?.Date || ''; if (newest > dataTo) dataTo = newest;
  const cur = R.filter((r) => r.season === S), done = new Map(cur.map((r) => [`${r.HomeTeam}|${r.AwayTeam}`, r])), past = R.filter((r) => r.Date < today);
  const M = fit(past, Date.parse(today) / 864e5, cfg), base = baseRates(past), T = table(cur), fhShare = past.reduce((s, r) => s + (r.HTHG + r.HTAG || 0), 0) / past.reduce((s, r) => s + r.FTHG + r.FTAG, 0);
  for (const h of hist) if (h.leagueId === L.id && !h.result) { const r = done.get(h.fd); if (r && h.season === S) { const v = hit(h.key, r); if (v != null) { h.result = { home: r.FTHG, away: r.FTAG }; h.won = v; } } }
  const E = process.env.NO_ESPN ? new Map() : await schedule(L.id, [new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10), ...days]);
  for (const f of F) { const [h, H, hc, hb] = f.h, [a, A, ac, ab] = f.a; if (done.has(`${h}|${a}`)) continue;
    const e = E.get(`${norm(H)}|${norm(A)}`), date = e ? e.kickoff.slice(0, 10) : f.date; if (!days.includes(date)) continue;
    const kickoff = e?.kickoff || null, mu = means(M, h, a), { P: raw, G } = probs(mu, M, cfg, fhShare), P = calibrate(raw, base, slopes), pk = pick(P, base);
    const fh = form(R, h), fa = form(R, a), h2h = past.filter((r) => (r.HomeTeam === h && r.AwayTeam === a) || (r.HomeTeam === a && r.AwayTeam === h)).slice(-6).reverse();
    const c = { H, A, mu, fh, fa, th: T[h], ta: T[a], h2h, base }, shape = (p, main) => ({ key: p.key, category: p.cat, label: label(p.key, H, A), probability: r3(main ? p.p * fix : p.p), leagueAverage: r3(p.base), fairOdds: +(1 / (main ? p.p * fix : p.p)).toFixed(2), reasons: reasons(main ? { ...p, p: p.p * fix } : p, c) });
    const scores = G.flatMap((row, i) => row.map((p, j) => ({ score: `${i}-${j}`, probability: r3(p) }))).sort((x, y) => y.probability - x.probability).slice(0, 4);
    const markets = Object.entries(TITLES).map(([id, title]) => ({ id, title, options: Object.keys(P).filter((k) => catOf(k) === id && P[k] >= 0.05 && P[k] <= 0.95).map((k) => ({ key: k, label: label(k, H, A), probability: r3(P[k]) })) }));
    const team = (id, name, code, f) => ({ name, code, form: summary(f), table: T[id] || null, recent: f.slice(0, 5).map((x) => ({ date: x.date, opponent: x.opp, home: x.home, score: `${x.gf}-${x.ga}`, result: x.res })) });
    const big = (hb + ab + 0.6 * Math.min(hb, ab)) * L.weight;
    matches.push({ id: `${L.id}-${S}-${hc}-${ac}`, fd: `${h}|${a}`, leagueId: L.id, league: L.name, country: L.country, round: f.round, date, kickoff, kickoffConfirmed: !!kickoff, localTime: kickoff ? null : f.time, venue: e?.venue || null, espnId: e?.espnId || null, bigScore: r1(big),
      home: team(h, H, hc, fh), away: team(a, A, ac, fa), outcome: { home: r3(P['1X2:H']), draw: r3(P['1X2:D']), away: r3(P['1X2:A']) },
      expected: { goals: mu.g.map(r1), shotsOnTarget: mu.s.map(r1), corners: mu.c.map(r1), cards: mu.k.map(r1) }, likelyScores: scores,
      mainPick: pk.main && shape(pk.main, true), otherPicks: pk.byCat.slice(1).map((p) => shape(p)), markets,
      headToHead: h2h.map((r) => ({ date: r.Date, home: r.HomeTeam, away: r.AwayTeam, score: `${r.FTHG}-${r.FTAG}` })) }); } }
if (!matches.length && !process.env.ALLOW_EMPTY) console.warn('No matches in the next days');
// Daily top picks: the best-known fixtures of each day, at most 6.
for (const d of days) matches.filter((m) => m.date === d && m.mainPick).sort((x, y) => y.bigScore - x.bigScore).slice(0, 6).forEach((m, i) => { m.featured = true; m.featuredRank = i + 1; });
matches.sort((x, y) => x.date.localeCompare(y.date) || (x.featuredRank || 99) - (y.featuredRank || 99) || y.bigScore - x.bigScore);
// Record featured picks before kick-off; once started they are frozen and can only be marked won or lost.
for (const m of matches) { if (!m.mainPick || !(m.featured || hist.some((h) => h.id === m.id))) continue; const started = m.kickoff ? Date.parse(m.kickoff) <= +now : m.date < today; const old = hist.find((h) => h.id === m.id); if (started || (old && old.result)) continue;
  const e = { id: m.id, fd: m.fd, season: S, leagueId: m.leagueId, league: m.league, date: m.date, home: m.home.name, away: m.away.name, key: m.mainPick.key, label: m.mainPick.label, category: m.mainPick.category, probability: m.mainPick.probability, savedAt: now.toISOString() }; old ? Object.assign(old, e) : hist.push(e); }
const doneH = hist.filter((h) => h.won != null); const record = { settled: doneH.length, won: doneH.filter((h) => h.won).length, pending: hist.length - doneH.length };
for (const m of matches) delete m.fd;
await writeFile(at('history.json'), JSON.stringify(hist, null, 1));
await writeFile(at('predictions.json'), JSON.stringify({ version: 1, generatedAt: now.toISOString(), resultsUpTo: dataTo, notice: 'Statistical estimates, not guarantees. 18+. Bet responsibly.', leagues: LEAGUES.map(({ id, name, country }) => ({ id, name, country })), record, backtest: { testedOn: backtest.testedOn, matches: backtest.matches, mainPickHitRate: backtest.picks.main.hitRate, leagueAverageHitRate: backtest.picks.main.leagueAverage, winnerAccuracy: backtest.winnerAccuracy }, history: hist.filter((h) => h.result).slice(-100).reverse().map(({ fd, key, season, ...x }) => x), matches }));
console.log(`${matches.length} matches, ${matches.filter((m) => m.featured).length} featured, ${matches.filter((m) => m.kickoffConfirmed).length} with confirmed times; ${added} fresh results added, results up to ${dataTo}; record`, record);
