// One Wizard against the field:  node tests/wiz_arena.js <wizard> <ai file for that Wizard> <ai file for the others> [games=100] [level=expert] [seed offset]
// e.g. node tests/wiz_arena.js trevor ../ai.js ai_v6.js 200     Prints the Wizard's win rate and how often Trevor's medley was used.
const fs = require('fs'), path = require('path'), Module = require('module');
const load = f => { const m = new Module(f); m._compile(fs.readFileSync(path.join(__dirname, '../engine.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, f), 'utf8') + '\nmodule.exports={WIZ_IDS,newState,Game,aiChoose};', path.join(__dirname, f.replace(/\W/g, '_') + '.wz.js')); return m.exports; };
const wz = process.argv[2], A = load(process.argv[3] || '../ai.js'), B = load(process.argv[4] || '../ai.js'), N = +process.argv[5] || 100, lvs = (process.argv[6] || 'expert').split(':'), lv = lvs[0], lvB = lvs[1] || lvs[0], off = +process.argv[7] || 0;
const why = {}; let mk = 0, win = 0, done = 0, med = 0, turns = 0, ms = 0, dec = 0; const others = A.WIZ_IDS.filter(w => w !== wz);
for (let g = 0; g < N; g++) {
  const seat = g % 2, opp = others[(g >> 1) % others.length], wiz = seat ? [opp, wz] : [wz, opp];
  const S = A.newState({wiz, seed: (off + g) * 71 + 13, ed: 2}); S.log = undefined; S.maxTurns = 120; const G = new A.Game(S);
  let mt = -1;
  while (!G.over) { const q = G.req, mine = q.p === seat, t = Date.now(), i = (mine ? A : B).aiChoose(G, mine ? lv : lvB); if (mine) { ms += Date.now() - t; dec++; if (q.opts[i].id === 'trevor') { med++; mt = S.turn; } } G.answer(i); }
  if (S.winner >= 0) { done++; if (S.winner === seat) { win++; if (S.turn === mt + 1) mk++; why[S.reason] = (why[S.reason] || 0) + 1; } } turns += S.turn;
}
const p = win / done; console.log(`${wz} ${win} – ${done - win} · ${(100 * p).toFixed(1)}% ± ${(196 * Math.sqrt(p * (1 - p) / done)).toFixed(1)} · medleys/game ${(med / N).toFixed(2)} · won on a medley turn ${mk} · wins by ${JSON.stringify(why)} · avg turns ${(turns / N).toFixed(1)} · ${(ms / dec).toFixed(0)} ms/decision`);
