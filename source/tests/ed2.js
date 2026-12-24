// 2nd Edition card changes, one by one (and that 1st Edition still behaves the old way).
const E = require('./eng_all.js'); const assert = require('assert');
function setup(wiz, h0, o = {}) {
  const S = E.newState({wiz, seed: o.seed || 5, first: 0, ed: o.ed || 2});
  if (h0) { const all = S.deck.concat(S.hand[0]); for (const c of h0) all.splice(all.indexOf(c), 1); S.hand[0] = h0.slice(); S.deck = all; }
  if (o.pre) o.pre(S);
  return new E.Game(S);
}
const give = (S, p, it) => { for (const z of [S.market, S.itemDeck, S.items[1 - p]]) { const i = z.indexOf(it); if (i >= 0) z.splice(i, 1); } S.items[p].push(it); };
const pick = (G, f) => { const i = G.req.opts.findIndex(f); assert(i >= 0, 'no such option at: ' + G.req.prompt + ' [' + G.req.opts.map(o => o.label).join(' | ') + ']'); G.answer(i); };
const has = (G, f) => G.req.opts.some(f);
let G, S;
// Eve: +2 Bump for the turn when she starts it on a purple tile (tile index 11 is purple, 9 is yellow)
G = setup(['eve', 'derby'], ['dart', 'hop', 'soda', 'step'], {pre: S => { S.pos[0] = 11; S.pos[1] = 9; }}); S = G.S;
pick(G, o => o.card === 'dart'); assert(/Bump Derby 3/.test(G.req.prompt), G.req.prompt);
G = setup(['eve', 'derby'], ['dart', 'hop', 'soda', 'step'], {pre: S => { S.pos[0] = 9; S.pos[1] = 11; }});
pick(G, o => o.card === 'dart'); assert(/Bump Derby 1/.test(G.req.prompt), G.req.prompt);
G = setup(['eve', 'derby'], ['dart', 'hop', 'soda', 'step'], {ed: 1, pre: S => { S.pos[0] = 11; S.pos[1] = 9; }});
pick(G, o => o.card === 'dart'); assert(/Bump Derby 1/.test(G.req.prompt)); assert.deepEqual(G.req.opts.filter(o => o.dir === 1).map(o => o.total), [1, 3], '1E Eve keeps her optional +2');
// Abragail: 2 or 3 ready Gems (not 1)
G = setup(['abragail', 'derby'], ['hop', 'soda', 'step', 'bait'], {pre: S => { S.ready[0] = 2; }}); pick(G, o => o.card === 'hop'); assert(/Move up to 4/.test(G.req.prompt), G.req.prompt);
G = setup(['abragail', 'derby'], ['hop', 'soda', 'step', 'bait']); pick(G, o => o.card === 'hop'); assert(/Move up to 3/.test(G.req.prompt), G.req.prompt);
G = setup(['abragail', 'derby'], ['hop', 'soda', 'step', 'bait'], {ed: 1}); pick(G, o => o.card === 'hop'); assert(/Move up to 4/.test(G.req.prompt), '1E Abragail: 1 ready Gem counts');
// Abragail after buying: a Nest card, but no "ready a Gem"
G = setup(['abragail', 'derby'], ['bait', 'soda', 'step', 'hop'], {pre: S => { S.ready[0] = 3; S.nest = [S.deck.pop()]; }}); pick(G, o => o.card === 'bait'); if (G.req.kind === 'pick') pick(G, o => o.id === 'no'); pick(G, o => o.act === 'buy');
while (G.req.kind === 'tile' || G.req.kind === 'yn') G.answer(0);
assert(/Abragail/.test(G.req.prompt) && !has(G, o => o.id === 'gem'), G.req.prompt);
// Roller Skates: +1 Move either way
G = setup(['derby', 'gelf'], ['hop', 'soda', 'step', 'bait'], {pre: S => give(S, 0, 'skates')}); pick(G, o => o.card === 'hop'); assert(/Move up to 4$/.test(G.req.prompt), G.req.prompt);
assert.equal(G.req.opts.length, 9);
// Accursed Loom: its Bump gains no White Gem
G = setup(['derby', 'gelf'], ['hop', 'soda', 'step', 'bait'], {pre: S => give(S, 0, 'loom')}); S = G.S; pick(G, o => o.card === 'hop'); pick(G, o => o.label === 'Stay'); assert(/Bump 2 now/.test(G.req.prompt), G.req.prompt); pick(G, o => o.id === 'yes'); pick(G, o => o.dir === 1 && o.total === 2);
assert.equal(S.white[0], 0);
// Techno-Cutlass: a flat +1 Bump; landing on a Gem tile depletes and costs a White Gem
G = setup(['derby', 'gelf'], ['dart', 'soda', 'step', 'bait'], {pre: S => { give(S, 0, 'cutlass'); S.white[1] = 2; S.supply = 6; S.pos[1] = 11; }}); S = G.S;
pick(G, o => o.card === 'dart'); assert(has(G, o => o.dir === -1 && o.total === 2) && has(G, o => o.dir === 1 && o.total === 2), 'the +1 works in both directions'); pick(G, o => o.dir === 1 && o.total === 1);   // 11 -> 12, a Gem tile
assert.equal(S.pos[1], 12); assert.equal(S.white[1], 1); assert.equal(S.ready[1], 0);
// Cool Backpack: readying on a Gem tile readies a second Gem
G = setup(['derby', 'gelf'], ['bait', 'soda', 'step', 'hop'], {pre: S => { give(S, 0, 'backpack'); S.ready[0] = 0; S.pos[0] = 8; }}); S = G.S;
pick(G, o => o.card === 'bait'); if (G.req.kind === 'pick') pick(G, o => o.id === 'no'); pick(G, o => o.act === 'ready'); assert.equal(S.ready[0] >= 2, true);
// Thunderbox: no Dragon Check choice; on Flight its owner Bumps 2
G = setup(['derby', 'gelf'], ['bait', 'soda', 'step', 'hop'], {pre: S => { give(S, 0, 'thunderbox'); S.nest = []; for (const c of ['fireball', 'dart', 'transfer']) { S.deck.splice(S.deck.indexOf(c), 1); S.nest.push(c); } }}); S = G.S;
pick(G, o => o.card === 'bait'); if (G.req.kind === 'pick') pick(G, o => o.id === 'no'); pick(G, o => o.act === 'pass');
assert(/^Bump Gelf 2/.test(G.req.prompt), G.req.prompt); assert.equal(S.dragon, 1); assert(S.items[0].includes('thunderbox'));
// Robot Boy: a random Item at game start and on Flight; loses one on Roost; none of his old powers
G = setup(['robot', 'derby'], ['bait', 'soda', 'step', 'hop']); S = G.S;
while (G.req.kind !== 'card') G.answer(0);   // the Item he was dealt may ask something (VR Helmet)
assert.equal(S.items[0].length, 1);
G = setup(['robot', 'derby'], ['bait', 'soda', 'step', 'hop'], {seed: 9, pre: S => {
  const all = S.deck.concat(S.hand[1]); S.nest = [];
  for (const c of ['dazzle', 'charge', 'charge', 'gale', 'gale', 'leap']) { all.splice(all.indexOf(c), 1); S.nest.push(c); }   // 5 Wings + Bait's 3 = 8: a Roost, not a Flight
  S.hand[1] = all.splice(0, 4); S.deck = all;
}}); S = G.S;
while (G.req.kind !== 'card') G.answer(0);
const n0 = S.items[0].length; let asked = false; pick(G, o => o.card === 'bait');
while (G.req && S.turn === 1) { if (/Robot Boy, on Roost/.test(G.req.prompt)) asked = true; const i = G.req.opts.findIndex(o => o.id === 'no' || o.act === 'pass'); G.answer(i < 0 ? 0 : i); }
assert(asked, 'Robot Boy was not asked which Item to lose'); assert.equal(S.items[0].length, n0 - 1);
// May: after a Hack, Teleport 1 or a White Gem; Gem Action on purple: Bump 1 and a random card
G = setup(['may', 'derby'], ['bait', 'soda', 'step', 'hop'], {pre: S => { S.white[0] = 7; S.supply = 1; S.pos[0] = 11; S.pos[1] = 9; S.hacks[0] = 'gems'; S.hackDeck = S.hackDeck.filter(h => h !== 'gems'); }}); S = G.S;
assert.equal(new Set(S.hacks.concat(S.hackDeck)).size >= 8, true);
pick(G, o => o.card === 'bait'); if (G.req.kind === 'pick') pick(G, o => o.id === 'no');
assert(has(G, o => o.act === 'maytake')); const hk = G.req.opts.find(o => o.act === 'hack' && o.hack === 'gems'); assert(/\(3 White\)/.test(hk.label), 'no Hack discount in 2E: ' + hk.label);
pick(G, o => o.act === 'hack' && o.hack === 'gems'); assert(/Teleport 1 or gain a White Gem/.test(G.req.prompt)); pick(G, o => o.id === 'w'); assert.equal(S.white[0], 5); assert.equal(S.hackDown[0].length, 0);
G = setup(['may', 'derby'], ['bait', 'soda', 'step', 'hop'], {pre: S => { S.pos[0] = 11; S.pos[1] = 9; }}); S = G.S;
pick(G, o => o.card === 'bait'); if (G.req.kind === 'pick') pick(G, o => o.id === 'no'); pick(G, o => o.act === 'maytake'); pick(G, o => o.dir === -1);
assert.equal(S.hand[1].length, 3); assert.equal(S.hand[0].length, 4); assert.equal(S.known[0].length, 1); assert.equal(S.white[0], 1);
// chip tune lullaby: the opponent may shuffle a 2-Wing card; otherwise a free Item
for (const keep of [true, false]) {
  G = setup(['derby', 'gelf'], ['bait', 'soda', 'step', 'hop'], {pre: S => { S.white[0] = 4; S.supply = 5; S.hacks[0] = 'lullaby'; S.hackDeck = S.hackDeck.filter(h => h !== 'lullaby'); const all = S.deck.concat(S.hand[1]); for (const c of ['fireball', 'gale', 'charge', 'leap']) all.splice(all.indexOf(c), 1); S.hand[1] = ['fireball', 'gale', 'charge', 'leap']; S.deck = all; }}); S = G.S;
  if (S.hacks.filter(h => h === 'lullaby').length !== 1) continue;
  pick(G, o => o.card === 'bait'); if (G.req.kind === 'pick') pick(G, o => o.id === 'no'); pick(G, o => o.act === 'hack' && o.hack === 'lullaby');
  assert.equal(G.req.p, 1); assert.equal(G.req.opts.length, 2);
  if (keep) { pick(G, o => o.id === 'no'); assert.equal(G.req.kind, 'item'); G.answer(0); while (S.items[0].length === 0) G.answer(0); assert.equal(S.items[0].length, 1); }
  else { pick(G, o => o.card === 'fireball'); assert.equal(S.hand[1].length, 3); assert.equal(S.items[0].length, 0); }
}
// Fireball: its Gem is a cost, paid without asking; with no ready Gem it cannot be played (both editions)
for (const ed of [2, 1]) {
  G = setup(['derby', 'gelf'], ['fireball', 'soda', 'step', 'hop'], {ed, pre: S => { S.ready[0] = 1; S.pos = [9, 11]; }}); S = G.S;
  pick(G, o => o.card === 'fireball'); assert.equal(S.ready[0], 0, 'the Gem is depleted on playing it'); assert(G.req.kind === 'tile' && G.req.verb === 'bump' && /Bump Gelf 5/.test(G.req.prompt), 'straight to the Bump: ' + G.req.prompt);
  G = setup(['derby', 'gelf'], ['fireball', 'soda', 'step', 'hop'], {ed, pre: S => { S.ready[0] = 0; }});
  assert(!has(G, o => o.card === 'fireball') && has(G, o => o.card === 'soda'), 'no Fireball without a ready Gem');
  pick(G, o => o.card === 'step'); while (G.req.kind === 'tile') G.answer(0); assert(/Step: play another/.test(G.req.prompt) && !has(G, o => o.card === 'fireball'), 'nor after Step');
  // a hand of nothing but a Fireball you cannot pay for: the Action Phase is skipped
  G = setup(['derby', 'gelf'], null, {ed, pre: S => { S.deck = S.deck.concat(S.hand[0]); S.deck.splice(S.deck.indexOf('fireball'), 1); S.hand[0] = ['fireball']; S.ready[0] = 0; S.pos = [5, 11]; }}); S = G.S;
  assert(G.req.kind !== 'card' && S.hand[0].includes('fireball') && S.log.some(e => /no card they can play/.test(e.m)), 'the Action Phase is skipped: ' + G.req.prompt);
  // Soda readies a Gem; a Gem tile does too (tile 5): the turn after, Fireball is playable again
  assert.equal(E.checkState(S), null);
}
// Peebnup: readies along with the opponent while on a purple tile; no Gem Action
G = setup(['eve', 'peebnup'], ['soda', 'hop', 'step', 'bait'], {pre: S => { S.ready = [0, 0]; S.pos = [8, 11]; }}); S = G.S;
const toGem = G => { let n = 0; while (G.req.kind !== 'gem' && n++ < 20) G.answer(G.req.kind === 'tile' ? G.req.opts.findIndex(o => o.label === 'Stay') : G.req.opts.length - 1); };
pick(G, o => o.card === 'bait'); toGem(G); pick(G, o => o.act === 'ready'); assert.deepEqual(S.ready, [1, 1], 'Peebnup readies too: ' + S.ready);
G = setup(['eve', 'peebnup'], ['soda', 'hop', 'step', 'bait'], {pre: S => { S.ready = [0, 0]; S.pos = [8, 9]; }}); S = G.S;
pick(G, o => o.card === 'bait'); toGem(G); pick(G, o => o.act === 'ready'); assert.deepEqual(S.ready, [1, 0], 'not off a purple tile');
G = setup(['peebnup', 'eve'], ['soda', 'hop', 'step', 'bait'], {pre: S => { S.ready = [0, 0]; S.pos = [12, 11]; }}); S = G.S;
pick(G, o => o.card === 'bait'); toGem(G); assert(!has(G, o => o.act === 'peeb'), 'no Gem Action in 2E'); pick(G, o => o.act === 'ready'); assert.deepEqual(S.ready, [1, 0], 'his own readying gives the opponent nothing');
G = setup(['peebnup', 'derby'], ['soda', 'hop', 'step', 'bait'], {ed: 1, pre: S => { S.ready = [0, 0]; }}); pick(G, o => o.card === 'bait'); toGem(G); assert(has(G, o => o.act === 'peeb'), '1E keeps the Gem Action');
// Blink Scroll: from a purple tile, +1 Move and a White Gem; kept
G = setup(['derby', 'gelf'], ['hop', 'soda', 'step', 'bait'], {pre: S => { give(S, 0, 'blink'); S.pos = [11, 9]; }}); S = G.S;
pick(G, o => o.card === 'hop'); assert(/Blink Scroll for \+4/.test(G.req.prompt), G.req.prompt); pick(G, o => o.id !== 'yes'); assert(/Move up to 4$/.test(G.req.prompt), G.req.prompt); { const w = S.white[0]; pick(G, o => o.tile === 13); assert(S.white[0] === w + 1 && S.items[0].includes('blink'), 'a White Gem, and the Scroll stays'); }
G = setup(['derby', 'gelf'], ['hop', 'soda', 'step', 'bait'], {pre: S => { give(S, 0, 'blink'); S.pos = [9, 11]; }}); pick(G, o => o.card === 'hop'); pick(G, o => o.id !== 'yes'); assert(/Move up to 3$/.test(G.req.prompt), 'nothing from a yellow tile: ' + G.req.prompt);
G = setup(['derby', 'gelf'], ['hop', 'soda', 'step', 'bait'], {ed: 1, pre: S => { give(S, 0, 'blink'); }}); pick(G, o => o.card === 'hop'); assert(/Blink Scroll/.test(G.req.prompt), '1E still asks');
// Transmogrifier: 4 White Gems on Flight; no Gem Action
G = setup(['derby', 'gelf'], ['bait', 'soda', 'step', 'hop'], {pre: S => { give(S, 0, 'transmog'); const i = S.deck.indexOf('shockwave'); S.nest = ['gale', 'gale', 'charge'].map(c => S.deck.splice(S.deck.indexOf(c), 1)[0]); }}); S = G.S;
{ const w = S.white[0], need = E.flightNeed(S), wn = S.nest.reduce((a, c) => a + E.ACTIONS[c].w, 0); pick(G, o => o.card === 'bait'); let n = 0, sawT = false; while (!S.flights && !G.over && S.turn < 2 && n++ < 30) { if (G.req.kind === 'gem') { sawT = sawT || has(G, o => o.act === 'transmog'); } G.answer(G.req.opts.length - 1); }
  assert(!sawT, 'no Transmogrifier Gem Action in 2E'); if (S.flights) assert(S.white[0] >= w + 4 && S.items[0].includes('transmog'), 'Flight pays 4: ' + w + ' -> ' + S.white[0]); else assert(wn + 3 < need, 'expected a Flight (' + (wn + 3) + '/' + need + ')'); }
// chip tune lullaby costs 4 in the 2nd Edition (3 in the 1st)
for (const [ed, w, can] of [[2, 3, false], [2, 4, true], [1, 3, true]]) {
  G = setup(['derby', 'gelf'], ['bait', 'soda', 'step', 'hop'], {ed, pre: S => { S.white[0] = w; S.hacks[0] = 'lullaby'; S.hackDeck = S.hackDeck.filter(h => h !== 'lullaby'); }});
  if (G.S.hacks.filter(h => h === 'lullaby').length !== 1) continue;
  pick(G, o => o.card === 'bait'); let n = 0; while (G.req.kind !== 'gem' && n++ < 20) G.answer(G.req.opts.length - 1);
  assert.equal(has(G, o => o.act === 'hack' && o.hack === 'lullaby'), can, `ed ${ed}, ${w} White Gems`);
}
// ---- the Item trial of December 2026 ----
// Blink Scroll: reshuffle it for +4 Move (on top of the purple-tile bonus)
G = setup(['derby', 'gelf'], ['hop', 'soda', 'step', 'bait'], {pre: S => { give(S, 0, 'blink'); S.pos = [11, 9]; }}); S = G.S;
pick(G, o => o.card === 'hop'); pick(G, o => o.id === 'yes'); assert(/Move up to 8$/.test(G.req.prompt) && !S.items[0].includes('blink') && S.itemDeck.concat(S.market).includes('blink'), 'reshuffled for +4: ' + G.req.prompt);
// Ruupart's Blade: +1 in either direction, or +5 by reshuffling it
G = setup(['derby', 'gelf'], ['dart', 'soda', 'step', 'bait'], {pre: S => { give(S, 0, 'blade'); S.pos = [9, 12]; }}); S = G.S;
pick(G, o => o.card === 'dart'); for (const d of [1, -1]) assert(has(G, o => o.dir === d && o.total === 2 && !o.blade) && has(G, o => o.dir === d && o.total === 6 && o.blade), 'Blade both ways: ' + G.req.opts.map(o => o.label).join(' | '));
pick(G, o => o.dir === -1 && o.total === 6); assert(S.pos[1] === 6 && !S.items[0].includes('blade'));
G = setup(['derby', 'gelf'], ['dart', 'soda', 'step', 'bait'], {ed: 1, pre: S => { give(S, 0, 'blade'); S.pos = [9, 12]; }}); pick(G, o => o.card === 'dart'); assert(!has(G, o => o.dir === -1 && o.total > 1), '1E Blade: away from center only');
// VR Helmet: Teleport 4 when you gain it
G = setup(['derby', 'gelf'], ['bait', 'soda', 'step', 'hop'], {pre: S => { S.ready[0] = 3; if (!S.market.includes('vr')) { S.itemDeck.splice(S.itemDeck.indexOf('vr'), 1); S.itemDeck.push(S.market[0]); S.market[0] = 'vr'; } }}); S = G.S;
pick(G, o => o.card === 'bait'); { let n = 0; while (G.req.kind !== 'gem' && n++ < 20) G.answer(G.req.opts.length - 1); } pick(G, o => o.act === 'buy' && o.item === 'vr'); assert(/Teleport up to 4/.test(G.req.prompt), G.req.prompt);
// Cool Backpack: after buying an Item, another Gem Action
G = setup(['derby', 'gelf'], ['bait', 'soda', 'step', 'hop'], {pre: S => { give(S, 0, 'backpack'); S.gems[0] = 4; S.ready[0] = 4; S.pos[0] = 9; for (const it of ['vr']) { const i = S.market.indexOf(it); if (i >= 0) { S.market[i] = S.itemDeck.pop(); S.itemDeck.unshift(it); } } }}); S = G.S;
pick(G, o => o.card === 'bait'); { let n = 0; while (G.req.kind !== 'gem' && n++ < 20) G.answer(G.req.opts.length - 1); }
{ const it = S.market[0], n0 = S.items[0].length; pick(G, o => o.act === 'buy' && o.item === it); let n = 0; while (G.req.kind !== 'gem' && n++ < 8) G.answer(G.req.opts.length - 1);
  assert(/Cool Backpack: you may use another Gem Action/.test(G.req.prompt) && S.items[0].length === n0 + 1 && S.cur === 0, 'a second Gem Action after buying: ' + G.req.prompt); assert(has(G, o => o.act === 'tp')); }
// Transmogrifier: on Flight, 4 White Gems and a Gem Action; Thunderbox: Move 2 on Roost
{ let fl = 0, flAct = 0, ro = 0, roMove = 0;
  for (let seed = 1; seed < 40; seed++) {
    const S = E.newState({wiz: ['bill', 'eve'], seed, first: 0, ed: 2}); S.log = []; for (const it of ['transmog', 'thunderbox']) give(S, 0, it); const G = new E.Game(S); let n = 0, r = seed;
    while (!G.over && n++ < 500) {
      r = (r * 1103515245 + 12345) & 0x7fffffff; if (/^Transmogrifier: you may use a Gem Action/.test(G.req.prompt)) { flAct++; assert(G.req.p === 0 && G.req.kind === 'gem'); } if (/^Move up to/.test(G.req.prompt) && G.req.p === 0 && /^Thunderbox:/.test((S.log[S.log.length - 1] || {}).m || '')) roMove++;
      G.answer(r % G.req.opts.length);
    }
    fl += S.log.filter(e => e.m === 'Transmogrifier:').length; ro += S.log.filter((e, i) => e.m === 'Thunderbox:' && /^ROOST/.test((S.log.slice(0, i).reverse().find(x => /^(ROOST|FLIGHT)/.test(x.m)) || {}).m || '')).length;
    assert.equal(E.checkState(S), null);
  }
  assert(fl > 3 && flAct > 0 && flAct <= fl, `Transmogrifier Gem Actions offered ${flAct} of ${fl} Flights`); assert(ro > 3 && roMove > 0, `Thunderbox moved on Roost ${roMove} of ${ro}`);
}
// The Brickroad Rule: a new Nest (the start of the game, and after a Flight) begins with the top card of the deck in it
for (const ed of [1, 2]) {
  const S0 = E.newState({wiz: ['bill', 'eve'], seed: 7, ed}); assert.equal(S0.nest.length, 0, 'off by default');
  let flights = 0;
  for (let seed = 1; seed < 25; seed++) {
    const S = E.newState({wiz: ['bill', 'eve'], seed, ed, brick: true}); assert(S.nest.length === 1 && S.hand[0].length === 4 && S.hand[1].length === 4 && E.checkState(S) == null, 'one card in the Nest at the start');
    const G = new E.Game(S); let n = 0, r = seed;
    while (!G.over && n++ < 500) { r = (r * 1103515245 + 12345) & 0x7fffffff; const f = S.flights; G.answer(r % G.req.opts.length); if (S.flights > f && S.deck.length + S.nest.length > 0 && S.winner == null) { flights++; assert(S.log.some(e => /^Brickroad Rule/.test(e.m)), 'logged'); } assert(S.nest.length > 0 || S.deck.length === 0 || S.winner != null || S.inPlay.length > 0, 'the Nest is never left empty'); }
    assert.equal(E.checkState(S), null);
  }
  assert(flights > 3, 'Flights seen: ' + flights);
}
console.log('2nd Edition tests ok');
