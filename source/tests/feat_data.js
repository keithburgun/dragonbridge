// Turns the positions from gen_data.js into rows for fit_eval.py:  node tests/feat_data.js in.jsonl > out.txt
// Each row: 1 if the player about to move went on to win, the old evaluation from their side, then index:value pairs.
const fs = require('fs'), path = require('path'), Module = require('module'), rl = require('readline');
const m = new Module('feat'); m._compile(fs.readFileSync(path.join(__dirname, '../engine.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, '../ai.js'), 'utf8') + '\nmodule.exports={FE,evalFeat,evalS};', path.join(__dirname, 'feat.arena.js'));
const E = m.exports, I = new Int32Array(160), V = new Float64Array(160);
if (process.argv[2] === '--names') { console.log(JSON.stringify(E.FE.names)); process.exit(0); }
rl.createInterface({input: fs.createReadStream(process.argv[2])}).on('line', l => {
  const t = l.indexOf('\t'), w = +l.slice(0, t), S = JSON.parse(l.slice(t + 1)); if (S.winner != null) return;
  const k = E.evalFeat(S, I, V); let o = (w === S.cur ? 1 : 0) + ' ' + Math.max(-500, Math.min(500, E.evalS(S, S.cur))).toFixed(2);
  for (let i = 0; i < k; i++) o += ' ' + I[i] + ':' + (+V[i].toFixed(3)); console.log(o);
});
