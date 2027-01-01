// The full betting menu people can predict on, and how each option is settled from the real result.
// settle() returns 'won', 'lost', 'void' (stake returned, for example draw no bet on a draw) or null (no data).
const S3 = ['H', 'D', 'A'], DC = ['1X', '12', 'X2'], TT = ['H', 'A'], half = (a, b) => { const o = []; for (let x = a; x <= b; x++) o.push(x + 0.5); return o; };
const res = (h, a) => (h > a ? 'H' : h < a ? 'A' : 'D'), inDC = (d, r) => d.replace('1', 'H').replace('2', 'A').replace('X', 'D').includes(r);
const ou = (v, l, s) => (Number.isNaN(v) ? null : (s === 'O') === v > +l), yn = (b, s) => b === (s === 'Y'), w = (b) => (b == null ? null : b ? 'won' : 'lost');
const N = { en: { H: '{H}', A: '{A}', D: 'Draw', '1X': '{H} or draw', 12: '{H} or {A}', X2: '{A} or draw', O: 'Over', U: 'Under', Y: 'Yes', N: 'No' }, sw: { H: '{H}', A: '{A}', D: 'Sare', '1X': '{H} au sare', 12: '{H} au {A}', X2: '{A} au sare', O: 'Zaidi ya', U: 'Chini ya', Y: 'Ndiyo', N: 'Hapana' } };
const n = (x) => [N.en[x], N.sw[x]], ouL = (l) => ['O', 'U'].map((s) => [`${l}:${s}`, `${N.en[s]} ${l}`, `${N.sw[s]} ${l}`]), sgn = (x) => (x > 0 ? `+${x}` : `${x}`);
const three = S3.map((x) => [x, ...n(x)]), dc = DC.map((x) => [x, ...n(x)]), two = TT.map((x) => [x, ...n(x)]), YN = ['Y', 'N'].map((x) => [x, ...n(x)]);
const cross = (A, B) => A.flatMap(([a, ae, as]) => B.map(([b, be, bs]) => [`${a}:${b}`, `${ae} & ${be}`, `${as} & ${bs}`]));
const scores = (m) => { const o = []; for (let h = 0; h <= m; h++) for (let a = 0; a <= m; a++) o.push([`${h}-${a}`, `${h}-${a}`, `${h}-${a}`]); return o; };
const ahL = [-2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5].flatMap((l) => TT.map((t) => [`${t}:${l}`, `{${t}} ${sgn(l)}`, `{${t}} ${sgn(l)}`]));
const ehL = [-2, -1, 1, 2].flatMap((l) => S3.map((x) => [`${l}:${x}`, `${N.en[x]} (${sgn(l)})`, `${N.sw[x]} (${sgn(l)})`]));
const btts = [['Y', 'both score', 'zote zifunge'], ['N', 'not both score', 'zote zisifunge']], teamOu = (ls) => TT.flatMap((t) => ls.flatMap((l) => ['O', 'U'].map((s) => [`${t}:${l}:${s}`, `{${t}} ${N.en[s].toLowerCase()} ${l}`, `{${t}} ${N.sw[s].toLowerCase()} ${l}`])));
const MG = ['0-1', '1-2', '1-3', '2-3', '2-4', '3-4', '3-5', '4-6'].map((x) => [x, `${x} goals`, `Magoli ${x}`]);
const range = (s) => s.split('-').map(Number);
// [code, category, title, Kiswahili title, options, settle(parts, m)]  m: h,a full time; hh,ha half time; sh,sa second half; c,k,s = [home, away] corners, cards, shots on target; rc red cards
const G = [
  ['1X2', 'main', 'Match result (1X2)', 'Matokeo (1X2)', three, ([x], m) => w(res(m.h, m.a) === x)],
  ['DC', 'main', 'Double chance', 'Nafasi mbili', dc, ([x], m) => w(inDC(x, res(m.h, m.a)))],
  ['DNB', 'main', 'Draw no bet', 'Sare pesa inarudi', two, ([x], m) => (m.h === m.a ? 'void' : w(res(m.h, m.a) === x))],
  ['BTTS', 'main', 'Both teams to score', 'Timu zote kufunga', YN, ([x], m) => w(yn(m.h > 0 && m.a > 0, x))],
  ['OU', 'goals', 'Total goals', 'Jumla ya magoli', half(0, 6).flatMap(ouL), ([l, s], m) => w(ou(m.h + m.a, l, s))],
  ['TG', 'goals', 'Team goals', 'Magoli ya timu', teamOu(half(0, 3)), ([t, l, s], m) => w(ou(t === 'H' ? m.h : m.a, l, s))],
  ['EG', 'goals', 'Exact number of goals', 'Idadi kamili ya magoli', [0, 1, 2, 3, 4, 5, '6+'].map((x) => [`${x}`, `${x}`, `${x}`]), ([x], m) => w(x === '6+' ? m.h + m.a >= 6 : m.h + m.a === +x)],
  ['MG', 'goals', 'Goal range', 'Kati ya magoli', MG, ([x], m) => { const [a, b] = range(x), t = m.h + m.a; return w(t >= a && t <= b); }],
  ['OE', 'goals', 'Odd or even goals', 'Magoli witiri au shufwa', [['O', 'Odd', 'Witiri'], ['E', 'Even', 'Shufwa']], ([x], m) => w(((m.h + m.a) % 2 === 1) === (x === 'O'))],
  ['CLS', 'goals', 'Clean sheet', 'Kutofungwa goli', cross(two, YN), ([t, x], m) => w(yn((t === 'H' ? m.a : m.h) === 0, x))],
  ['WTN', 'goals', 'Win to nil', 'Kushinda bila kufungwa', two, ([t], m) => w(res(m.h, m.a) === t && (t === 'H' ? m.a : m.h) === 0)],
  ['CS', 'score', 'Correct score', 'Matokeo kamili', [...scores(5), ['OTHER', 'Any other score', 'Matokeo mengine']], ([x], m) => (x === 'OTHER' ? w(m.h > 5 || m.a > 5) : w(`${m.h}-${m.a}` === x))],
  ['WM', 'score', 'Winning margin', 'Tofauti ya magoli', [...TT.flatMap((t) => [1, 2, '3+'].map((x) => [`${t}:${x}`, `{${t}} by ${x}`, `{${t}} kwa ${x}`])), ['D', 'Draw', 'Sare']], ([t, x], m) => { const d = m.h - m.a; if (t === 'D') return w(d === 0); const v = t === 'H' ? d : -d; return w(x === '3+' ? v >= 3 : v === +x); }],
  ['HT', 'half', 'Half-time result', 'Matokeo ya mapumziko', three, ([x], m) => w(res(m.hh, m.ha) === x), 'ht'],
  ['HTDC', 'half', 'Half-time double chance', 'Mapumziko nafasi mbili', dc, ([x], m) => w(inDC(x, res(m.hh, m.ha))), 'ht'],
  ['HTFT', 'half', 'Half-time / full-time', 'Mapumziko / mwisho', S3.flatMap((a) => S3.map((b) => [`${a}:${b}`, `${N.en[a]} / ${N.en[b]}`, `${N.sw[a]} / ${N.sw[b]}`])), ([a, b], m) => w(res(m.hh, m.ha) === a && res(m.h, m.a) === b), 'ht'],
  ['FH', 'half', 'First-half goals', 'Magoli kipindi cha kwanza', half(0, 3).flatMap(ouL), ([l, s], m) => w(ou(m.hh + m.ha, l, s)), 'ht'],
  ['SH', 'half', 'Second-half goals', 'Magoli kipindi cha pili', half(0, 3).flatMap(ouL), ([l, s], m) => w(ou(m.sh + m.sa, l, s)), 'ht'],
  ['R2', 'half', 'Second-half result', 'Matokeo ya kipindi cha pili', three, ([x], m) => w(res(m.sh, m.sa) === x), 'ht'],
  ['BH1', 'half', 'Both teams score in first half', 'Zote kufunga kipindi cha kwanza', YN, ([x], m) => w(yn(m.hh > 0 && m.ha > 0, x)), 'ht'],
  ['BH2', 'half', 'Both teams score in second half', 'Zote kufunga kipindi cha pili', YN, ([x], m) => w(yn(m.sh > 0 && m.sa > 0, x)), 'ht'],
  ['HSH', 'half', 'Half with most goals', 'Kipindi chenye magoli mengi', [['1', 'First half', 'Cha kwanza'], ['2', 'Second half', 'Cha pili'], ['E', 'Equal', 'Sawa']], ([x], m) => { const a = m.hh + m.ha, b = m.sh + m.sa; return w(x === (a > b ? '1' : a < b ? '2' : 'E')); }, 'ht'],
  ['WEH', 'half', 'Win either half', 'Kushinda kipindi kimoja', two, ([t], m) => w(res(m.hh, m.ha) === t || res(m.sh, m.sa) === t), 'ht'],
  ['WBH', 'half', 'Win both halves', 'Kushinda vipindi vyote', two, ([t], m) => w(res(m.hh, m.ha) === t && res(m.sh, m.sa) === t), 'ht'],
  ['SBH', 'half', 'Team scores in both halves', 'Timu kufunga vipindi vyote', two, ([t], m) => w(t === 'H' ? m.hh > 0 && m.sh > 0 : m.ha > 0 && m.sa > 0), 'ht'],
  ['HCS', 'half', 'Half-time correct score', 'Matokeo kamili ya mapumziko', scores(3), ([x], m) => w(`${m.hh}-${m.ha}` === x), 'ht'],
  ['EH', 'handicap', 'Handicap (3-way)', 'Handicap (njia 3)', ehL, ([l, x], m) => w(res(m.h + +l, m.a) === x)],
  ['AH', 'handicap', 'Asian handicap', 'Asian handicap', ahL, ([t, l], m) => { const d = (t === 'H' ? m.h - m.a : m.a - m.h) + +l; return d === 0 ? 'void' : w(d > 0); }],
  ['RO', 'combo', 'Result & total goals', 'Matokeo na magoli', cross(three, [1.5, 2.5, 3.5, 4.5].flatMap(ouL).map(([a, b, c]) => [a, b.toLowerCase(), c.toLowerCase()])), ([x, l, s], m) => w(res(m.h, m.a) === x && ou(m.h + m.a, l, s))],
  ['RB', 'combo', 'Result & both teams score', 'Matokeo na zote kufunga', cross(three, btts), ([x, y], m) => w(res(m.h, m.a) === x && yn(m.h > 0 && m.a > 0, y))],
  ['DO', 'combo', 'Double chance & total goals', 'Nafasi mbili na magoli', cross(dc, [1.5, 2.5, 3.5, 4.5].flatMap(ouL).map(([a, b, c]) => [a, b.toLowerCase(), c.toLowerCase()])), ([x, l, s], m) => w(inDC(x, res(m.h, m.a)) && ou(m.h + m.a, l, s))],
  ['DB', 'combo', 'Double chance & both teams score', 'Nafasi mbili na zote kufunga', cross(dc, btts), ([x, y], m) => w(inDC(x, res(m.h, m.a)) && yn(m.h > 0 && m.a > 0, y))],
  ['OB', 'combo', 'Total goals & both teams score', 'Magoli na zote kufunga', cross([1.5, 2.5, 3.5].flatMap(ouL), btts), ([l, s, y], m) => w(ou(m.h + m.a, l, s) && yn(m.h > 0 && m.a > 0, y))],
  ['C', 'corners', 'Total corners', 'Jumla ya kona', half(5, 14).flatMap(ouL), ([l, s], m) => w(ou(m.c[0] + m.c[1], l, s)), 'c'],
  ['CT', 'corners', 'Team corners', 'Kona za timu', teamOu(half(1, 8)), ([t, l, s], m) => w(ou(m.c[t === 'H' ? 0 : 1], l, s)), 'c'],
  ['CM', 'corners', 'Most corners', 'Kona nyingi zaidi', three, ([x], m) => w(res(...m.c) === x), 'c'],
  ['CH', 'corners', 'Corner handicap', 'Handicap ya kona', [-3.5, -2.5, -1.5, 1.5, 2.5, 3.5].flatMap((l) => TT.map((t) => [`${t}:${l}`, `{${t}} ${sgn(l)}`, `{${t}} ${sgn(l)}`])), ([t, l], m) => w((t === 'H' ? m.c[0] - m.c[1] : m.c[1] - m.c[0]) + +l > 0), 'c'],
  ['COE', 'corners', 'Odd or even corners', 'Kona witiri au shufwa', [['O', 'Odd', 'Witiri'], ['E', 'Even', 'Shufwa']], ([x], m) => w(((m.c[0] + m.c[1]) % 2 === 1) === (x === 'O')), 'c'],
  ['K', 'cards', 'Total cards', 'Jumla ya kadi', half(0, 8).flatMap(ouL), ([l, s], m) => w(ou(m.k[0] + m.k[1], l, s)), 'k'],
  ['KT', 'cards', 'Team cards', 'Kadi za timu', teamOu(half(0, 4)), ([t, l, s], m) => w(ou(m.k[t === 'H' ? 0 : 1], l, s)), 'k'],
  ['KM', 'cards', 'Most cards', 'Kadi nyingi zaidi', three, ([x], m) => w(res(...m.k) === x), 'k'],
  ['RC', 'cards', 'Red card in the match', 'Kadi nyekundu kwenye mechi', YN, ([x], m) => w(yn(m.rc > 0, x)), 'k'],
  ['S', 'shots', 'Total shots on target', 'Jumla ya mashuti yaliyolenga goli', half(4, 14).flatMap(ouL), ([l, s], m) => w(ou(m.s[0] + m.s[1], l, s)), 's'],
  ['ST', 'shots', 'Team shots on target', 'Mashuti ya timu yaliyolenga goli', teamOu(half(0, 9)), ([t, l, s], m) => w(ou(m.s[t === 'H' ? 0 : 1], l, s)), 's'],
  ['SM', 'shots', 'Most shots on target', 'Mashuti mengi yaliyolenga goli', three, ([x], m) => w(res(...m.s) === x), 's'],
];
export const CATS = [['main', 'Main', 'Kuu'], ['goals', 'Goals', 'Magoli'], ['half', 'Halves', 'Vipindi'], ['score', 'Score', 'Matokeo kamili'], ['handicap', 'Handicap', 'Handicap'], ['combo', 'Combined', 'Mchanganyiko'], ['corners', 'Corners', 'Kona'], ['cards', 'Cards', 'Kadi'], ['shots', 'Shots', 'Mashuti']];
const BY = new Map(G.map((g) => [g[0], g]));
export const ALL = G.flatMap((g) => g[4].map((o) => `${g[0]}:${o[0]}`));
export const catalog = () => ({ version: 1, categories: CATS.map(([id, title, titleSw]) => ({ id, title, titleSw, markets: G.filter((g) => g[1] === id).map((g) => ({ code: g[0], title: g[2], titleSw: g[3], options: g[4].map(([k, label, labelSw]) => ({ key: `${g[0]}:${k}`, label, labelSw })) })) })) });
export const fromRow = (r) => ({ h: r.FTHG, a: r.FTAG, hh: r.HTHG, ha: r.HTAG, sh: r.FTHG - r.HTHG, sa: r.FTAG - r.HTAG, c: [r.HC, r.AC], k: [r.HY + r.HR, r.AY + r.AR], s: [r.HST, r.AST], rc: r.HR + r.AR });
export function settle(key, m) {
  const [code, ...p] = key.split(':'), g = BY.get(code); if (!g || Number.isNaN(m.h + m.a)) return null; const need = g[6];
  if (need === 'ht' && Number.isNaN(m.hh + m.ha)) return null; if (need && need !== 'ht' && Number.isNaN(m[need][0] + m[need][1])) return null;
  return g[5](p, m);
}
export function settleAll(r) { const m = fromRow(r), o = { won: [], void: [], unknown: [] }; for (const k of ALL) { const v = settle(k, m); if (v === 'won') o.won.push(k); else if (v === 'void') o.void.push(k); else if (v == null) o.unknown.push(k); } return o; }
