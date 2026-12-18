// Self-play positions for fitting the Expert's evaluation (tests/fit_eval.py):
//   [ED=1] node tests/gen_data.js <level> <games> <seed offset> <out.jsonl> [eps=0.06]
// Every turn-start position of every game, with who won. eps: the chance of a random pick, for variety.
const fs = require('fs'), path = require('path'), Module = require('module');
const src = fs.readFileSync(path.join(__dirname, '../engine.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, process.env.AIFILE || '../ai.js'), 'utf8') + '\nmodule.exports={WIZ_IDS,newState,Game,aiChoose,clone};';
const m = new Module('gen'); m._compile(src, path.join(__dirname, 'gen.arena.js')); const E = m.exports;
fs.writeFileSync(process.argv[5] || 'data.jsonl', '');
const lv = process.argv[2] || 'hard', N = +process.argv[3] || 100, off = +process.argv[4] || 0, outFile = process.argv[5] || 'data.jsonl', eps = process.argv[6] != null ? +process.argv[6] : 0.06;
// GRANT=0.6: each player starts with an Item 60% of the time (two, 21%), dealt at random, so that what an Item is worth shows
// up even if the CPU seldom buys it. BUYEPS=0.25: when it could buy an Item, it does so on a whim a quarter of the time.
const grant = +process.env.GRANT || 0, buyEps = +process.env.BUYEPS || 0;
let rs = 12345 + off * 7919; const rnd = () => (rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let g = 0; g < N; g++) {
  const ws = E.WIZ_IDS, a = ws[Math.floor(rnd() * ws.length)]; let b; do b = ws[Math.floor(rnd() * ws.length)]; while (b === a);
  const S = E.newState({wiz: [a, b], seed: (off + g) * 131 + 17, ed: +process.env.ED || 2}); S.log = undefined; S.maxTurns = 120;
  if (grant) for (const p of [0, 1]) { const k = rnd(); for (let j = k < grant * 0.35 ? 2 : k < grant ? 1 : 0; j > 0 && S.itemDeck.length; j--) S.items[p].push(S.itemDeck.splice(Math.floor(rnd() * S.itemDeck.length), 1)[0]); }
  const G = new E.Game(S), rows = []; let last = null;
  while (!G.over) {
    if (G.snap !== last) { last = G.snap; rows.push(JSON.stringify(G.snap)); }
    const q = G.req; const buys = buyEps && q.kind === 'gem' ? q.opts.map((o, i) => o.act === 'buy' ? i : -1).filter(i => i >= 0) : [];
    G.answer(buys.length && rnd() < buyEps ? buys[Math.floor(rnd() * buys.length)] : rnd() < eps && !(q.kind === 'tile' && q.who === q.p) ? Math.floor(rnd() * q.opts.length) : E.aiChoose(G, lv));
  }
  if (S.winner >= 0) fs.appendFileSync(outFile, rows.map(r => S.winner + '\t' + r + '\n').join(''));   // (written game by game: little memory, and nothing is lost if the run is cut short)
}
