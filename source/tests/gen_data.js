// Self-play positions for fitting the Expert's evaluation (tests/fit_eval.py):
//   [ED=1] node tests/gen_data.js <level> <games> <seed offset> <out.jsonl> [eps=0.06]
// Every turn-start position of every game, with who won. eps: the chance of a random pick, for variety.
const fs = require('fs'), path = require('path'), Module = require('module');
const src = fs.readFileSync(path.join(__dirname, '../engine.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, process.env.AIFILE || '../ai.js'), 'utf8') + '\nmodule.exports={WIZ_IDS,newState,Game,aiChoose,clone};';
const m = new Module('gen'); m._compile(src, path.join(__dirname, 'gen.arena.js')); const E = m.exports;
const lv = process.argv[2] || 'hard', N = +process.argv[3] || 100, off = +process.argv[4] || 0, out = fs.createWriteStream(process.argv[5] || 'data.jsonl'), eps = process.argv[6] != null ? +process.argv[6] : 0.06;
let rs = 12345 + off * 7919; const rnd = () => (rs = (rs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let g = 0; g < N; g++) {
  const ws = E.WIZ_IDS, a = ws[Math.floor(rnd() * ws.length)]; let b; do b = ws[Math.floor(rnd() * ws.length)]; while (b === a);
  const S = E.newState({wiz: [a, b], seed: (off + g) * 131 + 17, ed: +process.env.ED || 2}); S.log = undefined; S.maxTurns = 120;
  const G = new E.Game(S), rows = []; let last = null;
  while (!G.over) {
    if (G.snap !== last) { last = G.snap; rows.push(JSON.stringify(G.snap)); }
    const q = G.req; G.answer(rnd() < eps && !(q.kind === 'tile' && q.who === q.p) ? Math.floor(rnd() * q.opts.length) : E.aiChoose(G, lv));
  }
  if (S.winner >= 0) for (const r of rows) out.write(S.winner + '\t' + r + '\n');
}
out.end();
