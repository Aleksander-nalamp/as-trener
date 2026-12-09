// Testy rdzenia bez przeglądarki: node tests/test_core.js
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').replace(/if \(typeof module[\s\S]*$/, '');
eval(rd('core.js') + rd('sim.js') + ';global.Sim=Sim;global.FK=FK;global.IK=IK;global.M=M;global.LIM=LIM;');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

// 1. kinematyka: FK -> IK -> FK
let maxe = 0, ikFail = 0;
for (let k = 0; k < 3000; k++) {
  const j = [0, 1, 2, 3, 4, 5].map(i => LIM[i][0] + Math.random() * (LIM[i][1] - LIM[i][0]));
  if (Math.abs(j[4]) < 3) continue;
  const F = FK(j).m, r = IK(F, j.map(v => v + (Math.random() - .5) * 10));
  if (r.err) { ikFail++; continue; }
  const F2 = FK(r.j).m; maxe = Math.max(maxe, ...F.map((v, i) => Math.abs(v - F2[i])));
}
ok(maxe < 1e-6 && ikFail === 0, `IK roundtrip (max err ${maxe.toExponential(2)}, fails ${ikFail})`);

// 2. program z większością instrukcji
const s = new Sim(); s.zeroed = true; s.motor = true; s.mode = 'REPEAT';
const logs = []; s.on('log', (m, c) => logs.push(c + ': ' + m));
s.programs.main = { src: `SPEED 50 ALWAYS
HOME
POINT p0 = TRANS(300,0,60,0,180,0)
x = 0
FOR i = 1 TO 3
  LAPPRO p0, 50
  LMOVE SHIFT(p0 BY 0, i*20, 0)
  SIGNAL 1
  TWAIT 0.2
  LDEPART 50
  x = x + i
END
IF x == 6 THEN
  PRINT "sum ok ", x
END
CASE x OF
 VALUE 6: PRINT "six"
 ANY : PRINT "other"
END
C1MOVE SHIFT(p0 BY 50,50,0)
C2MOVE SHIFT(p0 BY 100,0,0)
JUMP p0, 40
CALL sub
DRAW 0,0,30
DO
 x = x - 1
UNTIL x <= 0
HOME
` };
s.programs.sub = { src: 'PRINT "in sub"\nJMOVE #ppoint(0,20,100,0,60,0)\nRETURN' };
ok(s.upload('main').length === 0 && s.upload('sub').length === 0, 'kompilacja bez błędów');
s.execute('main'); let t = 0; while (s.run && t < 600) { s.tick(0.05); t += 0.05; }
ok(!s.error && !s.run, 'program dobiegł do końca bez błędu');
ok(logs.some(l => l.includes('sum ok 6')) && logs.some(l => l.includes('six')) && logs.some(l => l.includes('in sub')), 'PRINT / IF / CASE / CALL');

// 3. błędy kompilacji i ruchu
const errs = (() => { s.programs.bad = { src: 'FOR i=1 TO 3\nGOTO 99\nLMOVEE p1' }; return s.upload('bad').map(e => e.err.code); })();
ok(errs.includes('P0103') && errs.includes('P0105') && errs.includes('P0102'), 'błędy kompilacji: ' + errs.join(','));
s.programs.far = { src: 'LMOVE TRANS(900,0,0,0,180,0)' }; s.upload('far'); s.execute('far'); for (let i = 0; i < 50; i++) s.tick(.05);
ok(s.error && s.error.code === 'E1014', 'punkt poza zasięgiem -> E1014');
process.exit(fails ? 1 : 0);
