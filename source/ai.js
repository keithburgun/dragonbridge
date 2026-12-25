'use strict';
/* CPU players.
   The CPU never looks at hidden cards: before it thinks ahead, the cards it can't see (your hand, apart from cards
   it has been shown, and the deck) are reshuffled.
   Normal and up look at every way to play out the rest of the turn (up to a budget, shared evenly between the
   options so that no card goes unexamined) and score where each one leaves them. Hard and Expert then take the most promising of those and work through the opponent's replies to
   each, for several guesses at the opponent's hand, and pick the line whose worst case is best.
   Easy plays out a handful of random lines and sometimes just picks at random.
   Normal and Hard judge a position with hand-set weights (evalS); Expert uses one fitted to the CPU's own games (evalNet).
   Expert also counts cards (engine.js: Belief) and, instead of guessing a few hands for the other player, works out their
   best reply with each kind of card and averages over every hand they could hold (replyTable). It never looks at a hand.
   Trevor (Expert): on a turn when he could play his medley, `med` replaces the settings above: many more lines, twice as
   many of them checked against the reply, each judged over `redraw` guesses at the three cards he would draw afterwards.
   Against him, `medchk` hands drawn from the card count are searched for a medley in reply to the line about to be chosen.
   (tests/wiz_arena.js measures one Wizard against the rest.) */
const LEVELS = {
  easy:   {sample: 10, blunder: 0.3, noise: 14},
  normal: {own: 250,  top: 0,  dets: 0, opp: 0,   blunder: 0.05, noise: 5},
  hard:   {own: 900,  top: 5,  dets: 2, opp: 220, blunder: 0,    noise: 0},
  expert: {own: 2000, top: 8,  dets: 3, opp: 500, blunder: 0,    noise: 0, net: true, count: true, table: true, med: {own: 8000, redraw: 4, top: 16}, medchk: 2},
};
// Experiments: AIX='{"base":"hard","w":{"tile":3}}' defines a level "x" (tests/arena.js x v2:hard 100).
if (typeof process !== 'undefined' && process.env && process.env.AIX) { const j = JSON.parse(process.env.AIX); LEVELS.x = Object.assign({}, LEVELS[j.base || 'hard'], j); }
/* How far player p could get themself in one turn: best Action card plus a Gem teleport. Used to spot a Wizard who
   cannot get out of the Threatened tiles. Generous on purpose (it ignores Hacks and Items that add more). */
function selfReach(S, p) {
  const h = S.hand[p], rdy = S.ready[p], tp = S.gelf[1 - p] ? 0 : 1;
  const mb = S.t && S.cur === p ? 0 : 0, extra = (has(S, p, 'skates') ? (e2(S) ? 1 : 2) : 0) + (S.power === 'leap' ? 1 : 0) + (has(S, p, 'blink') ? (e2(S) ? 4 + (tileColor(S.pos[p]) === 'P' ? 1 : 0) : 5) : 0)
    + (isW(S, p, 'abragail') && (e2(S) ? rdy >= 2 : rdy === 1 || rdy === 2) ? 1 : 0) + (isW(S, p, 'may2') ? 1 : 0);
  const robot1 = isW(S, p, 'robot') && !e2(S), tpn = k => tp * Math.max(0, k + tpBonus(S, p));
  const one = (c, g = rdy) => c === 'hop' ? (robot1 ? 1 : 3) + extra : c === 'leap' ? (robot1 ? 1 : 2) + extra + (g > 0 ? tpn(2) : 0) : ACTIONS[c].move ? (robot1 ? 1 : 2) + extra : c === 'gale' ? tpn(1) : 0;
  let best = 0, gemUsed = false;
  for (const c of h) { const v = one(c); if (v > best) { best = v; gemUsed = c === 'leap' && rdy > 0; } }
  if (h.includes('step')) { let b2 = 0, g2 = false; h.forEach(c => { if (c !== 'step') { const v = one(c); if (v > b2) { b2 = v; g2 = c === 'leap' && rdy > 0; } } }); if (tpn(1) + b2 > best) { best = tpn(1) + b2; gemUsed = g2; } }
  let gem = rdy - (gemUsed ? 1 : 0) > 0 ? tpn(2) : 0;
  if (S.hacks.includes('sk8') && S.white[p] >= hackCost(S, p, 'sk8')) gem = Math.max(gem, tpn(3));
  if (S.hacks.includes('wyrm') && S.white[p] >= hackCost(S, p, 'wyrm')) gem = 99;
  if (isW(S, p, 'venice')) best += tpn(1);
  if (isW(S, p, 'bunny') && rdy > 0) gem = Math.max(gem, 3);
  if (isW(S, p, 'trevor') && rdy >= 2) {   // his medley: three cards in a row (Step is a free extra), for two Gems
    const g = rdy - 2, v = h.filter(c => c !== 'step').map(c => one(c, g)).sort((a, b) => b - a), med = (h.includes('step') ? tpn(1) : 0) + (v[0] || 0) + (v[1] || 0) + (v[2] || 0);
    let gm = g - (g > 0 && h.includes('leap') ? 1 : 0) > 0 ? tpn(2) : 0; if (gem > tpn(2)) gm = gem;   // (a Hack that carries him further costs no Gems)
    return Math.max(best + gem, med + gm);
  }
  return best + gem;
}
const dragDist = (S, p) => S.dragon === 0 ? S.pos[p] : LAST - S.pos[p];   // 0 = the tile next to the Dragon, 20 = far end
function canEscapeNow(S, p) {   // p is about to take a turn: is a win there for the taking?
  if (S.away[p]) return false;
  const d = dragDist(S, p), h = S.hand[p], mv = h.some(c => ACTIONS[c].move);
  if (d >= 16) return mv || isW(S, p, 'gelf') && h.some(c => ACTIONS[c].bump);
  if (isW(S, p, 'trevor')) return false;
  return mv && h.includes('step') && !S.gelf[1 - p] && d + Math.max(0, 1 + tpBonus(S, p)) >= 16;
}
function trapped(S, p) { if (S.away[p]) return false; const d = dragDist(S, p); return d <= 4 && selfReach(S, p) < 5 - d; }
/* Evaluation weights. A level can override any of them with `w: {...}` (used to A/B-test changes). */
const W0 = {gem: 4, own: 1.5, item: 9, white: 1, card: 0.8, tile: 2.6, exit: 26, exitMove: 40, threat: 28, deep: 8, near: 3, flight: 1, move: 0, bumpc: 0};
let EW = W0;
/* What holding each Item is worth to Normal and Hard, in the 2nd Edition (1st Edition: EW.item apiece). The proportions come
   from the Expert's fitted evaluation on games under the December 2026 Item rules (tests/gen_data.js with GRANT). */
const ITEMV2 = {loom: 19, thunderbox: 25, blade: 19, skates: 9, cutlass: 26, transmog: 10, blink: 15, backpack: 9, vr: 6};   // (half the fitted scale played best against the old flat 9)
function itemWorth(S, p) { if (!e2(S)) return EW.item * S.items[p].length; let v = 0; const k = EW.itemk != null ? EW.itemk : 1; for (const it of S.items[p]) v += (ITEMV2[it] != null ? ITEMV2[it] : EW.item) * k; return v; }
function tileVal(d, hasMove) {   // d: 0 = beside the Dragon ... 20 = the far (Exit) end
  if (d <= 4) return -(EW.threat + EW.deep * (5 - d));
  if (d >= 16) return EW.exit + (hasMove ? EW.exitMove : 0);
  return (d - 10) * EW.tile - (d <= 7 ? (8 - d) * EW.near : 0);
}
function flightSoon(S) {   // rough chance that the Dragon changes ends within a turn or so
  const gap = flightNeed(S) - wings(S); let p = gap <= 1 ? 0.6 : gap <= 3 ? 0.35 : gap <= 5 ? 0.15 : 0.05;
  if (S.nest.length >= 6 && gap > 3) p *= 0.3;   // a Roost will empty the Nest first
  return p;
}
function posVal(S, p) {
  if (S.away[p]) return 5;
  const d = dragDist(S, p), mv = S.hand[p].some(c => ACTIONS[c].move);
  let v = tileVal(d, mv);
  if (EW.flight) { const pf = EW.flight * flightSoon(S); v = (1 - pf) * v + pf * tileVal(LAST - d, mv); }
  if (EW.move || EW.bumpc) for (const c of S.hand[p]) v += (ACTIONS[c].move ? EW.move : 0) + (ACTIONS[c].bump ? EW.bumpc : 0);
  return v;
}
/* Scored at a turn boundary, from `me`'s side. S.cur is the player about to move. */
function evalS(S, me) {
  // Won or lost: sooner wins and later losses are better, and between equal ones the CPU still prefers to stand
  // further from the Dragon with more Gems, so that even a doomed Wizard doesn't walk toward it.
  if (S.winner != null) return S.winner === me ? 1e6 - 100 * S.turn : S.winner === 1 - me ? -1e6 + 100 * S.turn + (S.away[me] ? 0 : 20 * dragDist(S, me)) + 5 * S.ready[me] : 0;
  const o = 1 - me, m = S.cur;
  let v = EW.gem * (S.ready[me] - S.ready[o]) + EW.own * (S.gems[me] + S.aside[me] - S.gems[o] - S.aside[o]) + itemWorth(S, me) - itemWorth(S, o)
    + EW.white * (S.white[me] - S.white[o]) + EW.card * (S.hand[me].length - S.hand[o].length) + posVal(S, me) - posVal(S, o);
  if (canEscapeNow(S, m)) v += m === me ? 4e5 : -4e5;
  else if (trapped(S, m)) v += m === me ? -4e5 : 4e5;
  return v;
}
/* ---------- the Expert's learned evaluation ----------
   A logistic model of "the player about to move goes on to win", fitted to positions from the CPU's own games
   (tests/gen_data.js, tests/fit_eval.py). Its inputs are the things below, for the mover (m) and the other player (o):
   where each stands (softened by how soon the Dragon may change ends), Gems, White Gems, the cards in hand, Items, and so on. */
const FE = (() => {
  const names = [], at = {}, add = (k, n = 1) => { at[k] = names.length; for (let i = 0; i < n; i++) names.push(n > 1 ? k + i : k); };
  const cards = Object.keys(ACTIONS), items = Object.keys(ITEMS), wizs = Object.keys(WIZ), ci = {}, ii = {}, wi = {};
  cards.forEach((c, i) => ci[c] = i); items.forEach((c, i) => ii[c] = i); wizs.forEach((c, i) => wi[c] = i);
  for (const r of ['m', 'o']) {
    add(r + 'away'); add(r + 'pos', 21); add(r + 'posmv', 21); add(r + 'ready', 4); add(r + 'own'); add(r + 'white', 5); add(r + 'hand'); add(r + 'card', cards.length);
    add(r + 'item', items.length); add(r + 'wiz', wizs.length); add(r + 'esc'); add(r + 'trap'); add(r + 'gelf'); add(r + 'hackd'); add(r + 'reach', 8); add(r + 'known');
  }
  add('gap', 12); add('nest'); add('power', cards.length + 1); add('bias');
  return {names, at, ci, ii, wi, n: names.length, nc: cards.length};
})();
function evalFeat(S, I, V) {   // fills I (indices) and V (values); returns how many
  let k = 0; const put = (i, v) => { I[k] = i; V[k++] = v; }, A = FE.at, m = S.cur, pf = flightSoon(S);
  for (let r = 0; r < 2; r++) {
    const p = r ? 1 - m : m, R = r ? 'o' : 'm';
    if (S.away[p]) put(A[R + 'away'], 1);
    else {
      const d = dragDist(S, p), b = A[R + (S.hand[p].some(c => ACTIONS[c].move) ? 'posmv' : 'pos')];
      put(b + d, 1 - pf); put(b + LAST - d, pf);
      if (canEscapeNow(S, p)) put(A[R + 'esc'], 1);
      if (d <= 6) put(A[R + 'reach'] + Math.max(0, Math.min(7, selfReach(S, p) - (5 - d) + 2)), 1);   // how far past the Threatened tiles they could get
      if (trapped(S, p)) put(A[R + 'trap'], 1);
    }
    put(A[R + 'ready'] + Math.min(3, S.ready[p]), 1); put(A[R + 'own'], S.gems[p] + S.aside[p]); put(A[R + 'white'] + Math.min(4, S.white[p]), 1); put(A[R + 'hand'], S.hand[p].length);
    for (const c of S.hand[p]) put(A[R + 'card'] + FE.ci[c], 1);
    for (const c of S.items[p]) put(A[R + 'item'] + FE.ii[c], 1);
    put(A[R + 'wiz'] + FE.wi[S.wiz[p]], 1); if (S.gelf[p]) put(A[R + 'gelf'], 1); if (S.hackDown[p].length) put(A[R + 'hackd'], S.hackDown[p].length);
    if (S.known[1 - p] && S.known[1 - p].length) put(A[R + 'known'], S.known[1 - p].length);
  }
  put(A.gap + Math.max(0, Math.min(11, flightNeed(S) - wings(S))), 1); put(A.nest, S.nest.length); put(A.power + (S.power ? FE.ci[S.power] : FE.nc), 1); put(A.bias, 1);
  return k;
}
let NETW = [0.0, -2.1902, -2.2141, -1.1255, -0.8018, -0.6878, -0.282, -0.2748, -0.3857, -0.2314, -0.3327, -0.1843, -0.0119, 0.378, 0.3544, 0.6465, 1.0216, 1.3315, 1.2619, 1.5571, 1.3555, 1.32, -2.1539, -1.552, -1.2529, -1.1287, -0.9812, -0.5925, -0.5218, -0.6653, -0.2915, -0.3229, -0.0461, 0.0873, 0.3678, 0.5645, 0.8009, 1.3017, 1.3832, 1.1796, 1.2652, 0.6148, 1.3481, -0.4523, -0.0687, 0.1551, 0.2744, -0.2238, -0.3401, -0.2173, -0.0101, 0.1437, 0.3322, 0.0703, 0.1689, -0.0255, 0.0923, 0.0181, -0.1045, -0.0649, -0.0178, 0.1141, -0.0257, -0.1731, -0.1, 0.0577, -0.1031, 0.0666, 0.1672, 0.8437, 0.9828, 0.8188, 0.395, 1.1106, 0.4572, 0.6879, 0.4441, 0.2424, 0.1409, -0.1278, -0.0942, -0.17, 0.0052, 0.0522, -0.2016, -0.0836, -0.1486, -0.5749, 0.1344, -0.0231, 0.322, -0.2427, 0.9204, 0.0, 4.0303, -1.4549, 0.1507, 0.0, -0.9896, -0.4653, -0.6989, -0.6083, -0.4495, -0.2578, -0.2794, -0.2541, 0.0032, 0.0, 0.2279, 0.4724, 0.4922, 0.5698, 0.2292, 1.2465, 0.847, 0.6323, 0.4835, 0.5308, 0.4592, 0.1634, -0.135, -0.24, -0.3659, -0.6507, -0.6397, -0.8301, -1.1438, -1.051, -1.1233, 0.4931, 0.8814, 0.9464, 1.6523, 1.4145, 1.3685, 1.211, 0.9435, 0.5316, 0.5284, 0.2434, 0.099, -0.135, -0.2864, -0.5123, -0.7896, -1.0019, -1.4171, -2.0619, -2.0174, -2.3574, 0.3596, 0.0471, -0.1946, -0.3037, 0.0353, 0.2912, 0.159, -0.0068, -0.1806, -0.3544, 0.1384, -0.1383, 0.0066, -0.0928, 0.0011, 0.1356, 0.1022, 0.0113, -0.1201, 0.0522, 0.2054, 0.1371, -0.0811, 0.1101, -0.0384, -0.1524, -0.7626, -0.9861, -0.7133, -0.3631, -1.0037, -0.439, -0.6141, -0.3944, -0.2325, -0.1626, 0.1179, 0.1104, 0.1496, 0.0282, -0.0243, 0.0623, 0.0482, 0.1463, 0.5318, -0.1084, -0.0082, -0.2847, 0.2094, -0.9076, 0.0, -0.4006, 1.4254, -0.3723, 0.0, 0.944, 0.4814, -0.1624, 0.4709, 0.1176, 0.0821, 0.0961, -0.163, -0.0132, 0.0, -0.0953, 0.0555, -0.1686, -0.0978, -0.018, 0.0488, 0.0005, 0.0698, 0.0392, 0.0281, 0.0464, 0.0152, -0.0981, -0.0149, -0.0611, 0.0669, -0.0234, 0.0214, 0.0102, 0.0, -0.0075, 0.0008, 0.0462, 0.0217, -0.0165, 0.0325, -0.056, -0.0137, -0.0916];   /*NETW*/
const NET_I = new Int32Array(160), NET_V = new Float64Array(160), NET_K = 60;   // NET_K: log-odds to the old evaluation's points
function evalNet(S, me) {
  if (S.winner != null) return evalS(S, me);
  const n = evalFeat(S, NET_I, NET_V); let z = 0; for (let i = 0; i < n; i++) z += NETW[NET_I[i]] * NET_V[i];
  let v = (S.cur === me ? z : -z) * NET_K; const m = S.cur;
  if (canEscapeNow(S, m)) v += m === me ? 4e5 : -4e5; else if (trapped(S, m)) v += m === me ? -4e5 : 4e5;
  return v;
}
let EV = evalS;
const randPolicy = q => Math.floor(Math.random() * q.opts.length);
const sigOf = q => q.kind + '|' + q.p + '|' + q.opts.map(o => o.label).join('/');
const stateKey = S => JSON.stringify([S.pos, S.ready, S.gems, S.aside, S.items, S.white, S.nest, S.power, S.dragon, S.hand, S.away, S.gelf, S.winner]);
/* Every way the play can go from `decs` until `turns` turns have ended. `me` picks the best for itself, the other
   player the worst for `me`. ctx.n is a node budget, shared out evenly between the options at every choice; where
   it runs out, the line is played on with random picks.
   ctx.leaves (optional) collects every end position reached. Returns {v, decs, sigs}.
   tr = [tiles `me` has gone up the bridge, tiles gone down it] so far this turn. Going one way and then back is
   wasted motion: between lines that end up equally good, the one without it is preferred (WASTE per tile, far too
   small to outweigh anything real, such as stepping onto the center to Bump from there and then leaving again). */
const WASTE = 0.01;
function searchTurn(snap, decs, me, det, turns, ctx, sigs, tr = [0, 0]) {
  const r = probe(snap, decs, turns, det);
  if (!r.req) {
    // (an escape is a walk off the Exit end, so any step taken toward the Dragon before it was wasted)
    const waste = r.S.winner === me && r.S.reason === 'escape' ? tr[r.S.dragon === 0 ? 1 : 0] : Math.min(tr[0], tr[1]), leaf = {v: EV(r.S, me) - WASTE * waste, waste, decs, sigs, S: r.S}; if (ctx.leaves) ctx.leaves.push(leaf); return leaf;
  }
  const q = r.req, mine = q.p === me, n = q.opts.length, s2 = sigs.concat(sigOf(q));
  let best = null, none = null;
  if (ctx.only && !mine && q.kind === 'card' && q.main) {   // the other player's Action Phase, held to one kind of card
    let any = false; ctx.n = Math.max(ctx.n, 1);
    for (let i = 0; i < n; i++) if (ctx.only === '#trevor' ? q.opts[i].id === 'trevor' : q.opts[i].card === ctx.only) { any = true; ctx.n--; const c = searchTurn(snap, decs.concat(i), me, det, turns, ctx, s2, tr); if (!best || c.v < best.v) best = c; break; }
    return any ? best : {v: Infinity, none: true};
  }
  const walk = mine && q.kind === 'tile' && q.who === me;   // me choosing where I go myself
  const tryOpt = i => {
    if (ctx.nomed && mine && q.opts[i].id === 'trevor') return;
    ctx.n--; let t2 = tr; if (walk) { const d = q.opts[i].tile - r.S.pos[me]; if (d) t2 = d > 0 ? [tr[0] + d, tr[1]] : [tr[0], tr[1] - d]; }
    const c = searchTurn(snap, decs.concat(i), me, det, turns, ctx, s2, t2); if (c.none) { none = c; return; } if (!best || (mine ? c.v > best.v : c.v < best.v)) best = c;
  };
  const won = () => best && (mine ? best.v >= 9e5 && !best.waste : best.v <= -9e5);   // a win is enough: stop looking (but not at a win that wanders)
  if (ctx.n <= 0) tryOpt(Math.floor(Math.random() * n));   // out of budget: play on along one line
  else {   // share what is left of the budget evenly between the options, so that none goes unexamined
    let left = ctx.n;
    // (Trevor's medley, up to three cards in a row, is far the bushiest option: it is looked at last and gets half of what there is)
    const med = q.kind === 'card' && q.main && n > 1 && q.opts[n - 1].id === 'trevor';
    const each = med ? Math.floor(left / (2 * (n - 1))) : 0;
    for (let i = 0; i < n && !won(); i++) { const share = Math.max(1, med && i < n - 1 ? each : Math.floor(left / (n - i))); ctx.n = share; tryOpt(i); left -= share - ctx.n; }
    ctx.n = left;
  }
  return best || none;
}
/* What to expect from the other player's reply to the line lf, without guessing their hand: for each kind of card they
   might hold, search their turn as if they played that one; then average, over every hand they could have (by the card
   count if there is one, by an even deal if not), the result of their best card in that hand. null: use guesses instead. */
function replyTable(G, lf, me, det, L, seeds) {
  const at = lf.decs.length, d0 = {me, pts: Object.assign({}, det.pts), bel: det.bel}; d0.pts[at] = seeds[0];
  const r = probe(G.snap, lf.decs, 2, d0); if (!r.req || r.S.winner != null) return null;
  const S = r.S, o = 1 - me; trimKnown(S);
  const hid = S.hand[o].slice(); for (const c of S.known[o]) hid.splice(hid.indexOf(c), 1);
  if (!hid.length && !S.known[o].length) return null;
  const pool = cardCounts(S.deck.concat(hid)), k = cardCounts(S.known[o]), types = []; for (let c = 0; c < pool.length; c++) if (pool[c] + k[c] > 0) types.push(c);
  const vals = new Array(pool.length).fill(Infinity), each = Math.max(40, Math.floor(L.opp * L.dets / types.length));
  for (const c of types) {
    const d2 = {me, pts: Object.assign({}, det.pts), bel: det.bel, must: CARD_IDS[c], mustAt: at}; d2.pts[at] = seeds[c];
    const x = searchTurn(G.snap, lf.decs, me, d2, 2, {n: each, only: CARD_IDS[c]}, []); if (!x.none) vals[c] = x.v;
  }
  let bel = det.bel, e = bel ? bel.expect(pool, hid.length, k, vals) : null;
  if (e == null) { bel = new Belief(S, me); e = bel.expect(pool, hid.length, k, vals); }
  if (e != null && L.medchk && isW(S, o, 'trevor') && S.ready[o] >= 2 && S.cur === o) lf.medley = () => {
    // Trevor may answer with a medley of up to three cards, which no single card stands for: for a few hands drawn from
    // the count, see whether the medley does better for him than his best single card. Returns the average gain to him
    // (zero or less for me). It is a costly look, so aiChoose asks for it only for the line it is about to settle on.
    const K = L.medchk; let corr = 0, top = -Infinity; for (const v of vals) if (v !== Infinity && v > top) top = v;
    for (let j = 0; j < K; j++) {
      const d3 = {me, pts: Object.assign({}, det.pts), bel: det.bel}; d3.pts[at] = seeds[(j * 5 + 2) % seeds.length] ^ 0x5bd1e995;
      const r3 = probe(G.snap, lf.decs, 2, d3); if (!r3.req) continue;
      let m = Infinity; for (const c of r3.S.hand[o]) { const v = vals[CARD_IX[c]]; if (v < m) m = v; } if (m === Infinity) m = top;
      const x = searchTurn(G.snap, lf.decs, me, d3, 2, {n: L.opp * 4, only: '#trevor'}, []); if (!x.none && x.v < m) corr += x.v - m;
    }
    return corr / K;
  };
  if (e != null) { const pr = bel.marginals(pool, hid.length); if (pr) lf.reply = {vals, pr: pr.map((x, c) => k[c] > 0 ? 1 : x), counted: bel === det.bel}; }   // (kept for explaining the choice)
  return e;
}
/* ---------- the CPU says why ----------
   Each time the CPU works out a line of play it leaves a few plain sentences in G._why: what it means to do, how many
   ways it looked at, how it rates the result, what it liked next best and which reply it fears. The app keeps these
   with the replay ("Bot's Thought Process"). They describe what the search actually found; nothing is made up after. */
function stepText(q, i) {
  const o = q.opts[i], l = o.label || '';
  if (o.id === 'trevor') return 'play a medley of up to three cards for 2 Gems';
  if (o.id === 'no' && /^Trevor: play Action/.test(q.prompt)) return 'stop the medley there';
  if (q.kind === 'card' && o.card) return (q.main ? 'play ' : 'then play ') + ACTIONS[o.card].n;
  if (q.kind === 'tile') return l === 'Stay' ? 'stay put' : q.verb === 'bump' ? l.charAt(0).toLowerCase() + l.slice(1) : (q.verb || 'go') + ' to ' + l;
  if (o.item) return 'buy ' + ITEMS[o.item].n; if (o.hack) return 'use ' + HACKS[o.hack].n; if (o.card) return 'choose ' + ACTIONS[o.card].n;
  if (q.kind === 'gem') return /^end gem phase$/i.test(l) ? 'end the Gem Phase' : `take the Gem Action “${l}”`;
  return /^no\b/i.test(l) ? 'decline (“' + q.prompt + '”)' : `answer “${l}” (“${q.prompt}”)`;
}
function lineText(G, decs, from, det, me, max = 5) {
  const out = [];
  for (let k = from; k < decs.length && out.length < max; k++) { const r = probe(G.snap, decs.slice(0, k), 1, det); if (!r.req) break; if (r.req.p !== me || r.req.opts.length < 2) continue; const t = stepText(r.req, decs[k]); if (!/^end the gem phase$|^decline /i.test(t)) out.push(t); }
  return out;
}
const joinSteps = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function explain(G, L, me, at, best, others, nWays, nDeep, mine, det) {
  const pct = v => Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-v / NET_K))))), val = lf => lf.v2 != null ? lf.v2 : lf.v;
  const rate = v => v > 1e5 ? 'close to winning' : v < -1e5 ? 'in serious danger' : L.net ? `about ${pct(v)}% to win` : `${v >= 0 ? '+' : ''}${Math.round(v)} by my reckoning`;
  const steps = lineText(G, best.decs, at, det, me), plan = steps.length ? joinSteps(steps) : 'take the only sensible option', out = [];
  if (best.S.winner === me) return `I can win right now: ${plan}. ${best.S.reason === 'escape' ? 'That walks me off the Exit end of the bridge.' : 'That leaves you to the Dragon.'}`;
  out.push(mine ? `My plan this turn: ${plan}.` : `Answering on your turn, I ${plan}.`);
  out.push(`I looked at ${nWays} way${nWays === 1 ? '' : 's'} to play it` + (nDeep ? `, then at your best reply to the ${nDeep} most promising.` : '.'));
  if (best.redraws > 1) out.push(`With a medley on offer I judged each line over ${best.redraws} different guesses at the cards I would draw afterwards.`);
  const v = val(best);
  if (v <= -9e5) out.push('Every line I can find loses; this one at least makes you find the right play.');
  else if (v < -1e5) out.push('I think I am in real trouble: if you hold the right card you can finish me next turn. This line leaves you the fewest ways to do it.');
  else out.push(`That leaves me ${rate(v)}.`);
  const alt = others.filter(o => o !== best && val(o) > -Infinity).sort((a, b) => val(b) - val(a))[0];
  if (alt && v > -9e5) {
    let i = at; while (i < best.decs.length && i < alt.decs.length && best.decs[i] === alt.decs[i]) i++;
    const r = i < alt.decs.length ? probe(G.snap, alt.decs.slice(0, i), 1, det) : null;
    if (r && r.req && r.req.p === me) { const d = v - val(alt), close = L.net ? Math.abs(pct(v) - pct(val(alt))) <= 1 : Math.abs(d) < 3; out.push(`Next best was to ${stepText(r.req, alt.decs[i])} (${rate(val(alt))})${close ? ': almost nothing in it.' : '.'}`); }
  }
  if (best.reply && v > -9e5) {
    const R = best.reply; let w = -1; for (let c = 0; c < R.vals.length; c++) if (R.vals[c] !== Infinity && R.pr[c] >= 0.08 && (w < 0 || R.vals[c] < R.vals[w])) w = c;
    if (w >= 0) { const nmc = ACTIONS[CARD_IDS[w]].n, p = R.pr[w] >= 0.995 ? 'which I know you hold' : `about ${Math.round(R.pr[w] * 100)}% likely${R.counted ? ' by my card count' : ''}`;
      if (R.vals[w] <= -9e5 || (L.net ? pct(v) - pct(R.vals[w]) >= 4 : v - R.vals[w] >= 8)) out.push(R.vals[w] <= -9e5 ? `If you hold ${nmc} (${p}) you can win at once; I am accepting that because the other lines are worse.` : `The reply I would least like to see is ${nmc} (${p}): that would leave me ${rate(R.vals[w])}.`); }
  }
  return out.join(' ');
}
/* ---------- the Expert reviews a turn someone else played ----------
   G stands at the start of a turn; `line` is every choice that was then made in it. Sitting in the mover's seat, with
   the mover's own hand and the mover's card count (never the other player's hidden cards), the Expert works out what it
   would have played and rates both lines the same way it rates its own. Returns null if the turn cannot be judged, else
   {mark: 'ok' | 'meh' | 'bad', s: sentences, played, best}. */
function aiReview(G, line) {
  const L = LEVELS.expert, me = G.S.cur, q0 = G.req; if (!q0 || G.decs.length) return null;
  EW = W0; EV = NETW ? evalNet : evalS;
  const det = {me, pts: {}, bel: G.bel ? G.bel[me] : null}, ctx = {n: L.own, leaves: []};
  const end = probe(G.snap, line, 1, det); if (end.req) return null;   // (the record stops before the turn does)
  searchTurn(G.snap, [], me, det, 1, ctx, [], [0, 0]);
  const mineSteps = lineText(G, line, 0, det, me, 6); if (!mineSteps.length) return null;   // nothing was really chosen
  const pct = v => Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-v / NET_K))))), key = stateKey(end.S);
  const act = ctx.leaves.find(l => stateKey(l.S) === key) || {v: EV(end.S, me), decs: line.slice(), sigs: [], S: end.S};
  const played = joinSteps(mineSteps), seen = new Set(), cand = [];
  for (const lf of ctx.leaves.slice().sort((a, b) => b.v - a.v)) { const k = stateKey(lf.S); if (seen.has(k)) continue; seen.add(k); cand.push(lf); if (cand.length >= L.top) break; }
  if (!cand.includes(act) && !seen.has(key)) cand.push(act); else if (!cand.includes(act)) act.same = cand.find(l => stateKey(l.S) === key);
  const seeds = Array.from({length: CARD_IDS.length}, () => Math.floor(Math.random() * 2 ** 31)), mix = 0.85;
  let best = null;
  for (const lf of cand) {
    const tv = lf.S.winner == null ? replyTable(G, lf, me, det, L, seeds) : null;
    lf.v2 = lf.S.winner != null || tv == null ? lf.v : mix * tv + (1 - mix) * Math.max(-1e4, Math.min(1e4, lf.v));
    if (!best || lf.v2 > best.v2) best = lf;
  }
  const mine = act.same || act, same = stateKey(best.S) === key, vb = best.v2, va = mine.v2, bestTxt = joinSteps(lineText(G, best.decs, 0, det, me, 6));
  const rate = v => v > 1e5 ? 'close to winning' : v < -1e5 ? 'in serious danger' : `about ${pct(v)}% to win`;
  let mark, s;
  if (end.S.winner === me) { mark = 'ok'; s = `You chose to ${played}, which won the game. Nothing to add.`; }
  else if (best.S.winner === me) { mark = 'bad'; s = `You chose to ${played}, but you could have won on the spot: ${bestTxt}.`; }
  else if (end.S.winner != null) { mark = 'bad'; s = `You chose to ${played}, which lost at once. I would have chosen to ${bestTxt} (${rate(vb)}).`; }
  else if (same) { mark = 'ok'; s = `You chose to ${played}: ${rate(va)} by my reckoning. I would have played it the same way.`; }
  else {
    const gap = (vb > 1e5 ? 100 : vb < -1e5 ? 0 : pct(vb)) - (va > 1e5 ? 100 : va < -1e5 ? 0 : pct(va));
    mark = gap <= 2 ? 'ok' : gap <= 8 ? 'meh' : 'bad';
    s = `You chose to ${played}: ${rate(va)} by my reckoning. ` + (mark === 'ok' ? `I would have chosen to ${bestTxt}, but there is nothing in it (${rate(vb)}).`
      : mark === 'meh' ? `That is fine, though I prefer to ${bestTxt} (${rate(vb)}).` : `I think that was a mistake: I would have chosen to ${bestTxt} (${rate(vb)}).`);
    const R = mine.reply; if (R && mark !== 'ok' && va > -9e5) { let w = -1; for (let c = 0; c < R.vals.length; c++) if (R.vals[c] !== Infinity && R.pr[c] >= 0.08 && (w < 0 || R.vals[c] < R.vals[w])) w = c;
      if (w >= 0 && (R.vals[w] <= -9e5 || pct(va) - pct(R.vals[w]) >= 5)) s += ` Your line is exposed to ${ACTIONS[CARD_IDS[w]].n} (about ${Math.round(R.pr[w] * 100)}% likely from the cards you had seen)${R.vals[w] <= -9e5 ? ', which would win for me outright.' : '.'}`; }
  }
  return {mark, s, played, best: bestTxt};
}
function sampleChoose(G, L) {   // Easy
  const q = G.req, me = q.p, n = q.opts.length, per = Math.max(2, Math.ceil(L.sample / n));
  let bi = 0, bv = -Infinity;
  for (let i = 0; i < n; i++) for (let k = 0; k < per; k++) {
    const S = simulate(G.snap, G.decs.concat(i), randPolicy, 1, {me, pts: {}});
    const v = evalS(S, me) + (Math.random() - 0.5) * L.noise; if (v > bv) { bv = v; bi = i; }
  }
  return bi;
}
// The line of play `lf` again, from decision `at`, with the hidden cards guessed afresh (det): null if the choices on
// offer along the way are no longer the same ones.
function replayLine(snap, lf, at, det, me) {
  for (let c = at; c < lf.decs.length; c++) { const r = probe(snap, lf.decs.slice(0, c), 1, det); if (!r.req || sigOf(r.req) !== lf.sigs[c - at]) return null; }
  const r = probe(snap, lf.decs, 1, det); if (r.req) return null;
  return {v: EV(r.S, me), decs: lf.decs, sigs: lf.sigs, S: r.S};
}
function aiChoose(G, level) {
  const q = G.req, me = q.p, n = q.opts.length; let L = LEVELS[level] || LEVELS.normal;
  if (n === 1) return 0;
  // A careless pick (of a card, a target, a Gem Action: not of where it walks on its own turn), and never a step of
  // its own toward the Dragon's Threatened tiles. It is not careless enough to pass up a win it can see this turn.
  const careless = () => {
    const S = G.S, d = t => S.dragon === 0 ? t : LAST - t, here = S.away[me] ? 99 : dragDist(S, me);
    const sane = q.opts.map((o, i) => i).filter(i => { const o = q.opts[i]; return !(o.tile != null && q.who === me && d(o.tile) <= 4 && d(o.tile) < here); });
    return sane.length ? sane[Math.floor(Math.random() * sane.length)] : randPolicy(q);
  };
  const slip = i => { G._why = `A careless moment: I chose to ${stepText(q, i)} without thinking it through. (At this level I sometimes do.)`; return i; };
  let blunder = Math.random() < L.blunder && !(q.kind === 'tile' && q.who === me && G.S.cur === me);
  if (blunder && L.sample) return slip(careless());
  if (blunder && G._plan && G._plan.snap === G.snap && G._plan.level === level && G._plan.me === me) { if (G._plan.win) blunder = false; else return slip(careless()); }
  EW = L.w ? Object.assign({}, W0, L.w) : W0; EV = L.net && NETW ? evalNet : evalS;
  if (L.sample) { const i = sampleChoose(G, L); if (q.kind === 'card' || q.kind === 'gem') G._why = `I tried a few random ways each of my ${n} options could play out, and to ${stepText(q, i)} came out best. I don’t look further ahead than that.`; return i; }
  // still following the line worked out earlier this turn?
  const at = G.decs.length, pl = G._plan;
  if (pl && pl.snap === G.snap && pl.level === level && pl.me === me && pl.steps[at] && pl.steps[at].sig === sigOf(q) && pl.pre === G.decs.slice(0, pl.at).join()) {
    let okp = true; for (let k = pl.at; k < at; k++) if (!pl.steps[k] || pl.steps[k].i !== G.decs[k]) { okp = false; break; }
    if (okp && pl.steps[at].i < n) return pl.steps[at].i;
  }
  const mine = G.S.cur === me, det = {me, pts: {}, bel: L.count && G.track ? G.track()[me] : null};   // (bel: what it has worked out about the hidden hand by counting cards)
  if (!q.noDet) det.pts[at] = Math.floor(Math.random() * 2 ** 31);
  // Trevor, able to play a medley of three cards this turn: there are far more lines to look at, and three cards to draw
  // afterwards instead of one, so he looks harder (L.med) and judges each line over several guesses at what he will draw.
  const L0 = L, medley = L0.med && isW(G.S, me, 'trevor') && mine && G.S.ready[me] >= 2 && q.kind === 'card' && q.main;
  if (medley) L = Object.assign({}, L0, L0.med);
  const ctx = {n: L.own, leaves: [], nomed: L.nomed}, redraw = medley && L.table && det.pts[at] != null ? L.redraw || 1 : 1;
  const gone = mine && !G.S.away[me] && !G.snap.away[me] ? G.S.pos[me] - G.snap.pos[me] : 0;   // how far it has already gone this turn
  let best = searchTurn(G.snap, G.decs, me, det, 1, ctx, [], gone > 0 ? [gone, 0] : [0, -gone]);
  if (blunder && best.S.winner !== me) return slip(careless());
  const nWays = ctx.leaves.length; let pool = ctx.leaves, nDeep = 0;
  if (L.noise) {   // a little misjudgement, the same for every way of reaching the same position
    const nz = new Map(); for (const lf of ctx.leaves) { if (lf.S.winner != null) continue; const k = stateKey(lf.S); if (!nz.has(k)) nz.set(k, (Math.random() - 0.5) * L.noise); lf.v += nz.get(k); }
    best = ctx.leaves.reduce((a, b) => b.v > a.v ? b : a);
  }
  if (L.top && mine && best.S.winner == null) {
    // the most promising distinct end positions, then the opponent's best reply to each
    const seen = new Set(), cand = [];
    for (const lf of ctx.leaves.slice().sort((a, b) => b.v - a.v)) { const k = stateKey(lf.S); if (seen.has(k)) continue; seen.add(k); cand.push(lf); if (cand.length >= L.top * 3) break; }
    let done = 0, top = null;
    const seeds = Array.from({length: Math.max(L.dets, CARD_IDS.length)}, () => Math.floor(Math.random() * 2 ** 31));   // the same guesses at the hidden cards for every candidate
    const mixOf = () => L.mix != null ? L.mix : 0.85;
    const judge = lf => {
      let tv = lf.S.winner == null && L.table && mine ? replyTable(G, lf, me, det, L, seeds) : null;
      if (tv != null && redraw > 1) {   // the same line with other cards drawn at the end of it
        const mix = L.mix != null ? L.mix : 0.85, cl = v => Math.max(-1e4, Math.min(1e4, v)); let sum = mix * tv + (1 - mix) * cl(lf.v), k = 1;
        for (let j = 1; j < redraw; j++) {
          const dj = {me, pts: Object.assign({}, det.pts), bel: det.bel}; dj.pts[at] = seeds[j] ^ 0x2545f491;
          const lj = replayLine(G.snap, lf, at, dj, me); if (!lj) continue;
          if (lj.S.winner != null) { sum += lj.v; k++; continue; }
          const t2 = replyTable(G, lj, me, dj, L, seeds); if (t2 != null) { sum += mix * t2 + (1 - mix) * cl(lj.v); k++; }
        }
        lf.v2 = sum / k; lf.redraws = k;
      } else
      if (lf.S.winner != null) { lf.v2 = lf.v; } else if (tv != null) { const mix = L.mix != null ? L.mix : 0.85; lf.v2 = mix * tv + (1 - mix) * Math.max(-1e4, Math.min(1e4, lf.v)); } else {
        let sum = 0;
        for (let d = 0; d < L.dets; d++) {
          const det2 = {me, pts: Object.assign({}, det.pts), bel: det.bel}; det2.pts[lf.decs.length] = seeds[d];
          sum += searchTurn(G.snap, lf.decs, me, det2, 2, {n: L.opp}, []).v;
        }
        const mix = L.mix != null ? L.mix : 0.85; lf.v2 = mix * sum / L.dets + (1 - mix) * Math.max(-1e4, Math.min(1e4, lf.v));
      }
    };
    let looks = 0;
    for (;;) {
      while (done < cand.length && (done < L.top || top.v2 < -1e5 && done < L.top * 3)) { const lf = cand[done++]; judge(lf); if (!top || lf.v2 > top.v2) top = lf; }
      if (!top || !top.medley || looks >= 3) break;   // (three such looks at most: they are slow)
      // the line it would settle on: now the costly look at Trevor's medley in reply, which can only make it look worse
      const f = top.medley; top.medley = null; top.v2 += mixOf() * f(); looks++;
      for (let j = 0; j < done; j++) if (cand[j].v2 > top.v2) top = cand[j];
    }
    best = top; pool = cand.filter(lf => lf.v2 != null); nDeep = pool.length;
  }
  const steps = {}; for (let k = at; k < best.decs.length; k++) steps[k] = {i: best.decs[k], sig: best.sigs[k - at]};
  G._plan = {snap: G.snap, level, me, at, pre: G.decs.join(), steps, win: best.S.winner === me};
  try { if (pool.length > 400) { const seen = new Set(); pool = pool.slice().sort((a, b) => b.v - a.v).filter(lf => { const k = stateKey(lf.S); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 40); }
    G._why = explain(G, L, me, at, best, pool.filter(lf => lf === best || stateKey(lf.S) !== stateKey(best.S)).slice(0, 400), nWays, nDeep, mine, det); } catch (e) { G._why = null; }
  return best.decs[at];
}

/* ---------- exact search, for puzzles ---------- */
function probe(snap, decs, turns, det) {   // replay decs; stop at the next choice, or after `turns` turns. det: see simulate()
  const S = clone(snap), g = play(S); let r = g.next(), n = 0, i = 0;
  for (;;) {
    if (r.done) return {S, req: null};
    const q = r.value;
    if (q.kind === 'turn') { if (++n > turns) return {S, req: null}; r = g.next(); continue; }
    if (det && det.pts[i] != null && !q.noDet) determinize(S, det.me, det.pts[i], det.bel, i === det.mustAt ? det.must : null);
    if (i >= decs.length) return {S, req: q, turnNo: n};
    r = g.next(decs[i++]);
  }
}
/* Puzzles. The human is player 0. z.goal = {type, n}:
     escape  n   escape within n of your own turns                      (the puzzle runs 2n-1 turns)
     defeat  n   the opponent is pounced by the end of their nth turn   (2n turns)
     survive n   you have not lost after n of your turns and n of theirs (2n turns)
   Winning any other way inside that time also counts. */
const puzzleTurns = z => z.goal.type === 'escape' ? 2 * z.goal.n - 1 : 2 * z.goal.n;
const puzzleOk = (z, S) => z.goal.type === 'survive' ? S.winner !== 1 : S.winner === 0;
/* Can player 0 force success, whatever the opponent does? snap is a turn-start snapshot, decs the choices made so far
   this turn, turnsLeft counts this turn. ctx = {n: node budget, memo: Map, ban?: (option, S) => true to forbid one of
   player 0's options (used to check that a puzzle really needs its key move), opp?: (request, S) => index, a fixed
   way for the opponent to play (if you cannot succeed even against that, you certainly cannot force it)}. */
function puzzleForced(snap, decs, turnsLeft, z, ctx) {
  if (--ctx.n < 0) { ctx.cut = true; return false; }
  const r = probe(snap, decs, 1);
  if (r.S.winner != null) return puzzleOk(z, r.S);
  if (!r.req) {   // the turn is over; r.S is the next turn's starting position
    if (turnsLeft <= 1) return puzzleOk(z, r.S);
    const key = turnsLeft + JSON.stringify(r.S); if (ctx.memo && ctx.memo.has(key)) return ctx.memo.get(key);
    const v = puzzleForced(r.S, [], turnsLeft - 1, z, ctx); if (ctx.memo && !ctx.cut) ctx.memo.set(key, v); return v;
  }
  const mine = r.req.p === 0;
  if (!mine && ctx.opp) return puzzleForced(snap, decs.concat(ctx.opp(r.req, r.S)), turnsLeft, z, ctx);
  for (let i = 0; i < r.req.opts.length; i++) {
    if (mine && ctx.ban && ctx.ban(r.req.opts[i], r.S, r.req)) continue;
    const w = puzzleForced(snap, decs.concat(i), turnsLeft, z, ctx); if (mine && w) return true; if (!mine && !w) return false;
  }
  return !mine;
}
const puzzleTurnsLeft = (z, S) => puzzleTurns(z) - (S.turn - z.turn);
/* The puzzle opponent: a choice that stops you, if there is one. */
function puzzleReply(G, z, memo) {
  const q = G.req, left = puzzleTurnsLeft(z, G.S);
  // Look for a reply that stops you (a bounded search, so the game never stalls); otherwise play sensibly.
  let budget = 40000;
  for (let i = 0; i < q.opts.length && budget > 0; i++) { const ctx = {n: budget, memo}; const v = puzzleForced(G.snap, G.decs.concat(i), left, z, ctx); budget = ctx.n; if (!v && !ctx.cut) return i; }
  return aiChoose(G, 'hard');
}
/* For you: a choice that keeps the puzzle solvable (used by the tests), or -1. */
function puzzleHint(G, z, memo) {
  const q = G.req, left = puzzleTurnsLeft(z, G.S);
  for (let i = 0; i < q.opts.length; i++) if (puzzleForced(G.snap, G.decs.concat(i), left, z, {n: 3000000, memo})) return i;
  return -1;
}
