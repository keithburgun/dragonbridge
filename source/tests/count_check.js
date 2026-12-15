// How much does card counting know?  node tests/count_check.js [games=200] [level=hard]
// Plays CPU games with counting on and, at every choice, compares the probability the count gives to the hand the other
// player really holds with what an even deal of the unseen cards would give. (The true hand is only read here, to score.)
const fs = require('fs'), path = require('path'), Module = require('module');
const m = new Module('cc'); m._compile(fs.readFileSync(path.join(__dirname, '../engine.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, '../ai.js'), 'utf8') + '\nmodule.exports={WIZ_IDS,newState,Game,aiChoose,Belief,cardCounts};', path.join(__dirname, 'cc.arena.js'));
const E = m.exports, N = +process.argv[2] || 200, lv = process.argv[3] || 'hard';
let n = 0, lc = 0, lu = 0, zero = 0, worlds = 0, resets = 0, top = 0, topU = 0;
for (let g = 0; g < N; g++) {
  const ws = E.WIZ_IDS, a = ws[g % ws.length], b = ws[(g * 7 + 3) % ws.length === g % ws.length ? (g + 1) % ws.length : (g * 7 + 3) % ws.length];
  const S = E.newState({wiz: [a, b], seed: g * 977 + 5, ed: g % 5 ? 2 : 1}); S.log = undefined; S.maxTurns = 120; const G = new E.Game(S); G.track();
  while (!G.over) {
    for (const bel of G.bel) {
      const h = E.cardCounts(bel.hidden(S)), key = String.fromCharCode(...h.map(x => 48 + x)), p = bel.W.get(key) || 0, u = new E.Belief(S, bel.v), pu = u.W.get(key) || 0;
      n++; worlds += bel.W.size; if (!(p > 0)) zero++; else lc += Math.log(p); lu += Math.log(pu);
      top += Math.max(...bel.W.values()); topU += Math.max(...u.W.values());
    }
    G.answer(E.aiChoose(G, lv));
  }
}
console.log(`${n} looks · true hand given zero chance: ${zero} · avg worlds ${(worlds / n).toFixed(0)}`);
console.log(`avg log-probability of the true hand: counting ${(lc / (n - zero)).toFixed(3)}  even deal ${(lu / n).toFixed(3)}   (x${Math.exp(lc / (n - zero) - lu / n).toFixed(2)} as likely)`);
console.log(`avg chance of the likeliest hand: counting ${(top / n).toFixed(3)}  even deal ${(topU / n).toFixed(3)}`);
if (zero || !(lc / (n - zero) > lu / n + 0.3)) { console.log('FAIL: the count ' + (zero ? 'ruled out a hand that was really held' : 'knows no more than an even deal')); process.exit(1); }
console.log('card counting ok');
