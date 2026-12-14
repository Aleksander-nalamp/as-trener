// Testy rdzenia bez przeglądarki: node tests/test_core.js
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').replace(/if \(typeof module[\s\S]*$/, '');
eval(rd('core.js') + rd('sim.js') + rd('tasks.js') + ';global.solution=solution;global.Sim=Sim;global.FK=FK;global.IK=IK;global.M=M;global.LIM=LIM;global.ERR=ERR;');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

// 1. kinematyka: FK -> IK -> FK
let maxe = 0, ikFail = 0;
for (let k = 0; k < 3000; k++) {
  const j = [0, 1, 2, 3, 4, 5].map(i => LIM[i][0] + Math.random() * (LIM[i][1] - LIM[i][0]));
  if (Math.abs(j[4]) < 3 || j[2] < 2) continue; // pomijamy osobliwości (nadgarstek, wyprostowany łokieć)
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

// 4. zerowanie (sekwencja osi) i MOTOR OFF kasuje zerowanie
{ const z = new Sim(); z.j = [10, 20, 90, 5, 90, 30]; z.zero(); let t = 0; while ((z.zeroing || z.motion) && t < 60) { z.tick(0.05); t += 0.05; }
  ok(z.zeroed && z.motor && z.j.every((v, i) => Math.abs(v - z.powerOffPos[i]) < 1e-6) && t < 10, 'Zeroing: MOTOR ON + pozycja złożona (' + t.toFixed(1) + ' s)');
  z.setMotor(false); t = 0; while (z.motor && t < 60) { z.tick(0.05); t += 0.05; }
  ok(!z.zeroed && !z.motor && z.j.every((v, i) => Math.abs(v - z.powerOffPos[i]) < 1e-6), 'MOTOR OFF: jazda do pozycji wyłączenia, potem ponowne zerowanie (' + t.toFixed(1) + ' s)'); }
// 5. FRAME + chwytak z dwoma sygnałami (zawór 5/2)
{ const z = new Sim(); z.zeroed = true; z.motor = true; z.mode = 'REPEAT'; z.gripSig = 4; z.gripOpenSig = 5; const g = []; z.on('grip', v => g.push(v));
  z.programs.f = { src: 'POINT o = TRANS(300,0,0)\nPOINT xa = TRANS(300,-100,0)\nPOINT yb = TRANS(400,0,0)\nPOINT u1 = FRAME(o, xa, yb, o)\nPOINT q = u1 + TRANS(10,20,0)\nSIGNAL 4\nSIGNAL -4, 5\nCLOSEI\nOPENI' };
  ok(z.upload('f').length === 0, 'FRAME kompiluje się'); z.execute('f'); for (let i = 0; i < 40 && z.run; i++) z.tick(0.05);
  const q = M.pos(z.vars.q.m); ok(Math.abs(q[0] - 320) < 1e-6 && Math.abs(q[1] + 10) < 1e-6, 'FRAME: q = ' + q.map(v => v.toFixed(1)));
  ok(g.join() === 'true,false,true,false', 'chwytak bistabilny: ' + g.join()); }
// 6. wzorcowe rozwiązania zadań CKE 110/111/112 – kompilacja i przejazd bez błędu (zasięg, łuki)
for (const id of ['110', '111', '112']) {
  const z = new Sim(); z.zeroed = true; z.motor = true; z.mode = 'REPEAT'; z.gripSig = 4; z.gripOpenSig = 5;
  const sol = solution(id); for (const [k, v] of Object.entries(sol.points)) z.vars[k] = { T: true, m: M.fromXYZOAT(v) };
  let ce = 0; for (const [k, src] of Object.entries(sol.programs)) { z.programs[k] = { src }; ce += z.upload(k).length; }
  z.setSig(1003, true); z.setSig(1001, true); z.execute(sol.prime); let t = 0, moves = 0;
  while (z.run && t < 400 && !z.error) { z.tick(0.05); t += 0.05; if (z.motion) moves++; }
  ok(!ce && !z.error && moves > 50, `zadanie ${id}: rozwiązanie działa (${t.toFixed(0)} s symulacji${z.run ? ', pętla' : ''})`);
}
// 7. POINT/OAT – kopiuje tylko orientację
{ const z = new Sim(); z.zeroed = true; z.motor = true; z.mode = 'REPEAT'; z.vars.a = { T: true, m: M.fromXYZOAT([100, 20, 30, 0, 0, 0]) }; z.vars.b = { T: true, m: M.fromXYZOAT([5, 6, 7, 10, 170, 20]) };
  z.programs.o = { src: 'POINT/OAT a = b\n' }; z.upload('o'); z.execute('o'); for (let i = 0; i < 10 && z.run; i++) z.tick(0.05);
  const v = M.toXYZOAT(z.vars.a.m).map(x => Math.round(x)); ok(v.join() === '100,20,30,10,170,20', 'POINT/OAT: ' + v.join()); }
// 8. zadanie 111 – kod rysuje kwadrat w miejscu z kartki (kw3 = układ + (90,90))
{ const z = new Sim(); z.zeroed = true; z.motor = true; z.mode = 'REPEAT'; const sol = solution('111');
  for (const [k, v] of Object.entries(sol.points)) z.vars[k] = { T: true, m: M.fromXYZOAT(v) };
  z.programs.egzamin = { src: sol.programs.egzamin }; z.upload('egzamin'); z.execute('egzamin');
  for (let i = 0; i < 400 && !z.vars.kw3; i++) z.tick(0.05); for (let i = 0; i < 40 && !z.vars.okrag4 ; i++) z.tick(0.05);
  for (let i = 0; i < 20; i++) z.tick(0.05);
  const k3 = M.toXYZOAT(z.vars.kw3.m), p0 = M.pos(z.vars.p0.m);
  ok(Math.abs(k3[0] - (p0[0] + 90)) < 0.01 && Math.abs(k3[1] - (p0[1] - 90)) < 0.01 && Math.abs(k3[2] - p0[2]) < 0.01 && Math.abs(Math.abs(k3[4]) - 180) < 0.01, 'zad. 111: kw3 = ' + k3.map(x => x.toFixed(1))); }
// 9. start w HOME bez zerowania; HOME w trakcie zerowania nie psuje zerowania; inny błąd przerywa je (zeroed = false)
{ const z = new Sim(); ok(!z.zeroed && z.j.join() === '0,0,90,0,90,0', 'start: HOME, niewyzerowany');
  z.zero(); for (let i = 0; i < 10; i++) z.tick(0.05); try { z.canMove(); } catch (e) { z.fail(e); } for (let i = 0; i < 200 && z.zeroing; i++) z.tick(0.05);
  ok(z.zeroed && !z.error && Math.abs(z.j[1] + 60) < 0.01, 'HOME w trakcie zerowania: zerowanie kończy się w pozycji złożonej');
  const y = new Sim(); y.zero(); for (let i = 0; i < 10; i++) y.tick(0.05); y.fail(ERR.inErr()); for (let i = 0; i < 200; i++) y.tick(0.05);
  ok(!y.zeroed && !y.zeroing, 'błąd w trakcie zerowania: robot NIE jest wyzerowany'); }
// 10. start programu od wybranej linii (pendant: A + CycleStart / GO/CHECK)
{ const z = new Sim(); z.zero(true); z.mode = 'REPEAT'; z.programs.s = { src: 'a = 1\nb = 2\nc = 3\n' }; z.upload('s'); z.execute('s', 1, 3); for (let i = 0; i < 20 && z.run; i++) z.tick(0.05);
  ok(z.vars.a === undefined && z.vars.b === undefined && z.vars.c === 3, 'start od linii 3'); }
process.exit(fails ? 1 : 0);
