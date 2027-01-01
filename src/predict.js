// Builds data/predictions.json (what the app reads) and keeps an honest public record in data/history.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { LEAGUES, results, fixtures, seasonStart } from './data.js';
import { fit, means } from './model.js';
import { KEYS, probs, hit, baseRates, calibrate, pick, label, labelSw, catOf } from './markets.js';
import { schedule, norm, freshResults } from './espn.js';
import { TEAMS } from './teams.js';
import { catalog, settleAll } from './options.js';
import { LOGO } from './logos.js';
import { update as updateSlips, record as slipRecord } from './slips.js';
const DAYS = 8, now = new Date(process.env.NOW || Date.now()), today = now.toISOString().slice(0, 10), S = seasonStart(now);
const at = (f) => new URL(`../data/${f}`, import.meta.url), json = async (f, d) => { try { return JSON.parse(await readFile(at(f), 'utf8')); } catch { return d; } };
const { cfg, slopes, backtest } = await json('model.json'); const hist = await json('history.json', []); let slips = await json('slips.json', []);
// The top pick is the best of ~80 options, which makes raw confidence run slightly high; correct it by what the test showed.
const fix = backtest.picks.main.hitRate / backtest.picks.main.predicted, r3 = (x) => +x.toFixed(3), r1 = (x) => +x.toFixed(1);
const days = [...Array(DAYS)].map((_, i) => new Date(Date.parse(today) + i * 864e5).toISOString().slice(0, 10));
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), fin = (x) => !isNaN(x);
function form(R, t, n = 6) { return R.filter((r) => r.HomeTeam === t || r.AwayTeam === t).slice(-n).reverse().map((r) => { const h = r.HomeTeam === t, gf = h ? r.FTHG : r.FTAG, ga = h ? r.FTAG : r.FTHG;
  return { date: r.Date, opp: h ? r.AwayTeam : r.HomeTeam, home: h, gf, ga, res: gf > ga ? 'W' : gf < ga ? 'L' : 'D', corners: h ? r.HC : r.AC, cards: h ? r.HY + r.HR : r.AY + r.AR, sot: h ? r.HST : r.AST, tot: { corners: r.HC + r.AC, cards: r.HY + r.HR + r.AY + r.AR, sot: r.HST + r.AST } }; }); }
function summary(f) { const c = (s) => f.filter((x) => x.res === s).length; return { string: f.slice(0, 5).map((x) => x.res).join(''), played: f.length, w: c('W'), d: c('D'), l: c('L'), goalsFor: r1(avg(f.map((x) => x.gf))), goalsAgainst: r1(avg(f.map((x) => x.ga))), corners: r1(avg(f.map((x) => x.corners).filter(fin))), cards: r1(avg(f.map((x) => x.cards).filter(fin))), shotsOnTarget: r1(avg(f.map((x) => x.sot).filter(fin))) }; }
function table(R) { const T = {}; for (const r of R) for (const [t, f, a] of [[r.HomeTeam, r.FTHG, r.FTAG], [r.AwayTeam, r.FTAG, r.FTHG]]) { const x = (T[t] ??= { t, p: 0, w: 0, d: 0, l: 0, pts: 0, gd: 0, gf: 0, ga: 0 }); x.p++; f > a ? x.w++ : f === a ? x.d++ : x.l++; x.ga += a; x.pts += f > a ? 3 : f === a ? 1 : 0; x.gd += f - a; x.gf += f; }
  return Object.fromEntries(Object.values(T).sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf).map((x, i) => [x.t, { position: i + 1, points: x.pts, played: x.p, won: x.w, drawn: x.d, lost: x.l, goalsFor: x.gf, goalsAgainst: x.ga, goalDiff: x.gd }])); }
function reasons(p, c) { const { H, A, mu, fh, fa, th, ta, h2h, base } = c, en = [], sw = [], add = (a, b) => { en.push(a); sw.push(b); }, cat = p.cat, pc = Math.round(p.p * 100), bc = Math.round(base[p.key] * 100);
  add(`The model gives this ${pc}%; the league average for the same bet is ${bc}%.`, `Mfumo unaipa nafasi ya ${pc}%; wastani wa ligi kwa chaguo hili ni ${bc}%.`);
  const n = fh.length, m = fa.length, tot = (k) => r1(avg([...fh, ...fa].map((x) => x.tot[k]).filter(fin)));
  const two = (k, e, w, t) => { add(`Expected ${e}: ${H} ${r1(mu[k][0])}, ${A} ${r1(mu[k][1])}.`, `${w} zinazotarajiwa: ${H} ${r1(mu[k][0])}, ${A} ${r1(mu[k][1])}.`.replace('Mashuti yaliyolenga goli zinazotarajiwa', 'Mashuti yanayotarajiwa kulenga goli').replace('Magoli zinazotarajiwa', 'Magoli yanayotarajiwa')); if (t) add(`Their recent matches averaged ${tot(t)} ${e} in total.`, `Mechi zao za karibuni zilikuwa na wastani wa ${w.toLowerCase()} ${tot(t)}.`); };
  if (cat === 'corners') two('c', 'corners', 'Kona', 'corners'); else if (cat === 'cards') two('k', 'cards', 'Kadi', 'cards'); else if (cat === 'shots') two('s', 'shots on target', 'Mashuti yaliyolenga goli', 'sot');
  else { two('g', 'goals', 'Magoli'); const w = (f) => f.filter((x) => x.res === 'W').length, g = (f) => r1(avg(f.map((x) => x.gf)));
    if (n && m) add(`Last ${n}: ${H} won ${w(fh)} and scored ${g(fh)} a game; ${A} won ${w(fa)} and scored ${g(fa)}.`, `Mechi ${n} zilizopita: ${H} imeshinda ${w(fh)} na kufunga wastani wa ${g(fh)}; ${A} imeshinda ${w(fa)} na kufunga wastani wa ${g(fa)}.`); }
  if (th && ta && cat !== 'cards') add(`League places: ${H} ${th.position}, ${A} ${ta.position}.`, `Nafasi kwenye ligi: ${H} ${th.position}, ${A} ${ta.position}.`);
  if (h2h.length >= 3 && /^(OU|BTTS|FH|C|K|S):/.test(p.key)) { const y = h2h.map((r) => hit(p.key, r)).filter((v) => v != null), k = y.filter(Boolean).length; if (y.length >= 3) add(`It came in for ${k} of their last ${y.length} league meetings.`, `Ilitokea mara ${k} katika mechi ${y.length} za mwisho walizokutana kwenye ligi.`); }
  return { reasons: en, reasonsSw: sw }; }
const TITLES = { result: ['Match result', 'Matokeo'], goals: ['Goals', 'Magoli'], combo: ['Combined bets', 'Mchanganyiko'], corners: ['Corners', 'Kona'], cards: ['Cards', 'Kadi'], shots: ['Shots on target', 'Mashuti'] };
const matches = [], fdName = new Map(Object.values(TEAMS).map(([fd, name]) => [norm(name), fd])), CODE = new Map(Object.values(TEAMS).map(([fd, , code]) => [fd, code])), rows = new Map(), NAME = new Map(Object.values(TEAMS).map(([fd, name]) => [fd, name])), tables = {}, recentResults = [], settled = []; await mkdir(at('matchups/'), { recursive: true }); let dataTo = '', added = 0;
for (const L of LEAGUES) {
  let R, F; try { R = await results(L, S, 5); F = await fixtures(L, S); } catch (e) { console.warn('Skipped', L.name, e.message); continue; }
  if (!process.env.NO_ESPN) { const now_ = R.filter((r) => r.season === S), last = now_.at(-1)?.Date, have = new Set(now_.map((r) => `${r.HomeTeam}|${r.AwayTeam}`));
    // start 3 days before the newest known result, because its last round can be half complete
    if (last) { const from = new Date(Math.max(Date.parse(last) - 3 * 864e5, Date.parse(today) - 40 * 864e5)).toISOString().slice(0, 10), extra = await freshResults(L.id, from, today, fdName, S, have); added += extra.length; R = [...R, ...extra].sort((x, y) => x.t - y.t); } }
  const newest = R.at(-1)?.Date || ''; if (newest > dataTo) dataTo = newest;
  const cur = R.filter((r) => r.season === S), done = new Map(cur.map((r) => [`${r.HomeTeam}|${r.AwayTeam}`, r])), past = R.filter((r) => r.Date < today); for (const r of cur) rows.set(`${L.id}-${S}-${CODE.get(r.HomeTeam)}-${CODE.get(r.AwayTeam)}`, r);
  const M = fit(past, Date.parse(today) / 864e5, cfg), base = baseRates(past), T = table(cur), fhShare = past.reduce((s, r) => s + (r.HTHG + r.HTAG || 0), 0) / past.reduce((s, r) => s + r.FTHG + r.FTAG, 0);
  for (const h of hist) if (h.leagueId === L.id && !h.result) { const r = done.get(h.fd); if (r && h.season === S) { const v = hit(h.key, r); if (v != null) { h.result = { home: r.FTHG, away: r.FTAG }; h.won = v; } } }
  const E = process.env.NO_ESPN ? new Map() : await schedule(L.id, [new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10), ...days]);
  // League table, and results of the last 10 days with every option that came in, so the app can mark the user's own predictions.
  const row = (t) => ({ name: NAME.get(t), code: CODE.get(t), logo: LOGO.get(NAME.get(t)) || null, ...T[t], form: form(cur, t, 5).map((x) => x.res).join('') }), squad = Object.keys(T).filter((t) => CODE.has(t));
  tables[L.id] = squad.map(row);
  for (const r of cur) if (r.t >= Date.parse(today) / 864e5 - 10 && CODE.has(r.HomeTeam) && CODE.has(r.AwayTeam)) recentResults.push({ id: `${L.id}-${S}-${CODE.get(r.HomeTeam)}-${CODE.get(r.AwayTeam)}`, date: r.Date, leagueId: L.id, home: NAME.get(r.HomeTeam), away: NAME.get(r.AwayTeam), homeLogo: LOGO.get(NAME.get(r.HomeTeam)), awayLogo: LOGO.get(NAME.get(r.AwayTeam)), score: `${r.FTHG}-${r.FTAG}`, hits: KEYS.filter((k) => hit(k, r)), unknown: KEYS.filter((k) => hit(k, r) == null) });
  for (const r of cur) if (r.t >= Date.parse(today) / 864e5 - 14 && CODE.has(r.HomeTeam) && CODE.has(r.AwayTeam)) settled.push({ id: `${L.id}-${S}-${CODE.get(r.HomeTeam)}-${CODE.get(r.AwayTeam)}`, date: r.Date, home: r.FTHG, away: r.FTAG, halfTime: Number.isNaN(r.HTHG + r.HTAG) ? null : `${r.HTHG}-${r.HTAG}`, ...settleAll(r) });
  // Team v Team: every possible pairing inside the league, home and away.
  const pairs = {}; for (const h of squad) for (const a of squad) if (h !== a) { const H = NAME.get(h), A = NAME.get(a), mu = means(M, h, a), { P: raw, G } = probs(mu, M, cfg, fhShare), P = calibrate(raw, base, slopes), pk = pick(P, base), s = (p, k) => ({ key: p.key, category: p.cat, label: label(p.key, H, A), labelSw: labelSw(p.key, H, A), probability: r3(p.p * k), leagueAverage: r3(p.base) });
    pairs[`${CODE.get(h)}-${CODE.get(a)}`] = { outcome: { home: r3(P['1X2:H']), draw: r3(P['1X2:D']), away: r3(P['1X2:A']) }, expected: { goals: mu.g.map(r1), shotsOnTarget: mu.s.map(r1), corners: mu.c.map(r1), cards: mu.k.map(r1) },
      likelyScores: G.flatMap((w, i) => w.map((p, j) => ({ score: `${i}-${j}`, probability: r3(p) }))).sort((x, y) => y.probability - x.probability).slice(0, 3), mainPick: pk.main && s(pk.main, fix), otherPicks: pk.byCat.slice(1, 5).map((p) => s(p, 1)) }; }
  await writeFile(at(`matchups/${L.id}.json`), JSON.stringify({ generatedAt: now.toISOString(), leagueId: L.id, league: L.name, teams: tables[L.id], pairs }));
  for (const f of F) { const [h, H, hc, hb] = f.h, [a, A, ac, ab] = f.a; const e = E.get(`${norm(H)}|${norm(A)}`), fin_ = done.get(`${h}|${a}`), date = fin_ ? fin_.Date : e ? e.kickoff.slice(0, 10) : f.date; if (!days.includes(date)) continue; // finished matches stay visible until the day ends
    const kickoff = e?.kickoff || null, mu = means(M, h, a), { P: raw, G } = probs(mu, M, cfg, fhShare), P = calibrate(raw, base, slopes), pk = pick(P, base), id = `${L.id}-${S}-${hc}-${ac}`;
    // Once a match has started its pick is locked to the one saved before kick-off.
    const saved = hist.find((x) => x.id === id), started = !!fin_ || (kickoff ? Date.parse(kickoff) <= +now : date < today);
    if (started && saved) { pk.main = { key: saved.key, cat: saved.category, p: saved.probability / fix, base: base[saved.key] }; pk.byCat = [pk.main, ...pk.byCat.filter((x) => x.cat !== saved.category)]; }
    const fh = form(R, h), fa = form(R, a), h2h = past.filter((r) => (r.HomeTeam === h && r.AwayTeam === a) || (r.HomeTeam === a && r.AwayTeam === h)).slice(-6).reverse();
    const c = { H, A, mu, fh, fa, th: T[h], ta: T[a], h2h, base }, shape = (p, main) => ({ key: p.key, category: p.cat, label: label(p.key, H, A), labelSw: labelSw(p.key, H, A), probability: r3(main ? p.p * fix : p.p), leagueAverage: r3(p.base), fairOdds: +(1 / (main ? p.p * fix : p.p)).toFixed(2), ...reasons(main ? { ...p, p: p.p * fix } : p, c) });
    const scores = G.flatMap((row, i) => row.map((p, j) => ({ score: `${i}-${j}`, probability: r3(p) }))).sort((x, y) => y.probability - x.probability).slice(0, 4);
    const markets = Object.entries(TITLES).map(([id, [title, titleSw]]) => ({ id, title, titleSw, options: Object.keys(P).filter((k) => catOf(k) === id && P[k] >= 0.05 && P[k] <= 0.95).map((k) => ({ key: k, label: label(k, H, A), labelSw: labelSw(k, H, A), probability: r3(P[k]) })) }));
    const team = (id, name, code, f, scorer) => ({ name, code, logo: LOGO.get(name) || null, topScorer: scorer || null, form: summary(f), table: T[id] || null, recent: f.slice(0, 5).map((x) => ({ date: x.date, opponent: NAME.get(x.opp) || x.opp, home: x.home, score: `${x.gf}-${x.ga}`, result: x.res })) });
    const big = (hb + ab + 0.6 * Math.min(hb, ab)) * L.weight;
    matches.push({ id, started, finalScore: fin_ ? { home: fin_.FTHG, away: fin_.FTAG } : null, mainPickWon: fin_ && pk.main ? hit(pk.main.key, fin_) : null, fd: `${h}|${a}`, leagueId: L.id, league: L.name, country: L.country, round: f.round, date, kickoff, kickoffConfirmed: !!kickoff, localTime: kickoff ? null : f.time, venue: e?.venue || null, espnId: e?.espnId || null, bigScore: r1(big),
      home: team(h, H, hc, fh, e?.scorers?.[0]), away: team(a, A, ac, fa, e?.scorers?.[1]), outcome: { home: r3(P['1X2:H']), draw: r3(P['1X2:D']), away: r3(P['1X2:A']) },
      expected: { goals: mu.g.map(r1), shotsOnTarget: mu.s.map(r1), corners: mu.c.map(r1), cards: mu.k.map(r1) }, likelyScores: scores,
      mainPick: pk.main && shape(pk.main, true), otherPicks: pk.byCat.slice(1).map((p) => shape(p)), markets,
      headToHead: h2h.map((r) => ({ date: r.Date, home: NAME.get(r.HomeTeam) || r.HomeTeam, away: NAME.get(r.AwayTeam) || r.AwayTeam, score: `${r.FTHG}-${r.FTAG}` })) }); } }
if (!matches.length && !process.env.ALLOW_EMPTY) console.warn('No matches in the next days');
// Daily top picks: the best-known fixtures of each day, at most 6.
for (const d of days) matches.filter((m) => m.date === d && m.mainPick).sort((x, y) => y.bigScore - x.bigScore).slice(0, 6).forEach((m, i) => { m.featured = true; m.featuredRank = i + 1; });
matches.sort((x, y) => x.date.localeCompare(y.date) || (x.featuredRank || 99) - (y.featuredRank || 99) || y.bigScore - x.bigScore);
// Record featured picks before kick-off; once started they are frozen and can only be marked won or lost.
for (const m of matches) { if (!m.mainPick || !(m.featured || hist.some((h) => h.id === m.id))) continue; const started = m.started; const old = hist.find((h) => h.id === m.id); if (started || (old && old.result)) continue;
  const e = { id: m.id, fd: m.fd, season: S, leagueId: m.leagueId, league: m.league, date: m.date, home: m.home.name, away: m.away.name, key: m.mainPick.key, label: m.mainPick.label, category: m.mainPick.category, probability: m.mainPick.probability, savedAt: now.toISOString() }; old ? Object.assign(old, e) : hist.push(e); }
const doneH = hist.filter((h) => h.won != null); const record = { settled: doneH.length, won: doneH.filter((h) => h.won).length, pending: hist.length - doneH.length };
slips = updateSlips(slips, matches, rows, now);
for (const m of matches) delete m.fd;
await writeFile(at('options.json'), JSON.stringify(catalog())); await writeFile(at('settle.json'), JSON.stringify({ generatedAt: now.toISOString(), results: settled }));
await writeFile(at('history.json'), JSON.stringify(hist, null, 1)); await writeFile(at('slips.json'), JSON.stringify(slips, null, 1));
await writeFile(at('predictions.json'), JSON.stringify({ version: 1, generatedAt: now.toISOString(), resultsUpTo: dataTo, notice: 'Statistical estimates, not guarantees. 18+. Bet responsibly.', noticeSw: 'Haya ni makadirio ya takwimu, si uhakika. Miaka 18+. Cheza kwa kiasi.', leagues: LEAGUES.map(({ id, name, country }) => ({ id, name, country })), sources: [
  { name: 'football-data.co.uk', url: 'https://www.football-data.co.uk', what: 'Results, shots, corners and cards since 1993 (via the public datasets/football-datasets collection)', whatSw: 'Matokeo, mashuti, kona na kadi tangu 1993' },
  { name: 'openfootball', url: 'https://github.com/openfootball/football.json', what: 'Season fixture lists', whatSw: 'Ratiba za msimu' },
  { name: 'ESPN scoreboard', url: 'https://www.espn.com/soccer/scoreboard', what: 'Live scores, kick-off times, newest results, top scorers and team logos', whatSw: 'Matokeo ya moja kwa moja, muda wa mechi, matokeo mapya, wafungaji na nembo za timu' }],
  tables, recentResults, record, slips: slips.slice(0, 45), slipRecord: slipRecord(slips), backtest: { testedOn: backtest.testedOn, matches: backtest.matches, mainPickHitRate: backtest.picks.main.hitRate, leagueAverageHitRate: backtest.picks.main.leagueAverage, winnerAccuracy: backtest.winnerAccuracy }, history: hist.filter((h) => h.result).slice(-100).reverse().map(({ fd, key, season, ...x }) => x), matches }));
console.log(`${matches.length} matches, ${matches.filter((m) => m.featured).length} featured, ${matches.filter((m) => m.kickoffConfirmed).length} with confirmed times; ${slips.length} slips; ${added} fresh results added, results up to ${dataTo}; record`, record);
