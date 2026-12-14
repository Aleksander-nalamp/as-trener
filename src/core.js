// ===================== AS Sim core: math, kinematics, AS language, VM =====================
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const KIN = { D1: 200, L2: 250, L3: 250, L6: 78 };
const LIM = [[-158, 158], [-90, 127], [0, 168], [-240, 240], [-120, 120], [-360, 360]];
const VMAX = [38, 26, 26, 67.5, 67.5, 128.5];
const LIN_MAX = 250, TEACH_LIN = 60, TEACH_JT = 12, ROT_MAX = 90;

// ---------- 4x4 row-major matrices ----------
const M = {
  I() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; },
  mul(a, b) { const r = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[i*4+k] * b[k*4+j]; r[i*4+j] = s; } return r; },
  T(x, y, z) { return [1,0,0,x, 0,1,0,y, 0,0,1,z, 0,0,0,1]; },
  Rz(d) { const c = Math.cos(d*D2R), s = Math.sin(d*D2R); return [c,-s,0,0, s,c,0,0, 0,0,1,0, 0,0,0,1]; },
  Ry(d) { const c = Math.cos(d*D2R), s = Math.sin(d*D2R); return [c,0,s,0, 0,1,0,0, -s,0,c,0, 0,0,0,1]; },
  Rx(d) { const c = Math.cos(d*D2R), s = Math.sin(d*D2R); return [1,0,0,0, 0,c,-s,0, 0,s,c,0, 0,0,0,1]; },
  inv(m) { // rigid transform inverse
    const r = [m[0],m[4],m[8],0, m[1],m[5],m[9],0, m[2],m[6],m[10],0, 0,0,0,1];
    r[3] = -(r[0]*m[3] + r[1]*m[7] + r[2]*m[11]);
    r[7] = -(r[4]*m[3] + r[5]*m[7] + r[6]*m[11]);
    r[11] = -(r[8]*m[3] + r[9]*m[7] + r[10]*m[11]);
    return r;
  },
  pos(m) { return [m[3], m[7], m[11]]; },
  fromXYZOAT(v) { return M.mul(M.mul(M.mul(M.T(v[0], v[1], v[2]), M.Rz(v[3])), M.Ry(v[4])), M.Rz(v[5])); },
  toXYZOAT(m) {
    const r13 = m[2], r23 = m[6], r33 = m[10], r31 = m[8], r32 = m[9];
    const sA = Math.hypot(r13, r23);
    let o, a, t;
    if (sA > 1e-6) { a = Math.atan2(sA, r33) * R2D; o = Math.atan2(r23, r13) * R2D; t = Math.atan2(r32, -r31) * R2D; }
    else if (r33 > 0) { a = 0; o = 0; t = Math.atan2(m[4], m[0]) * R2D; }
    else { a = 180; o = 0; t = Math.atan2(m[4], m[5]) * R2D; }
    return [m[3], m[7], m[11], o, a, t].map(x => Math.abs(x) < 5e-7 ? 0 : x);
  },
};
const n180 = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return a; };
const v3 = {
  sub: (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], add: (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]],
  sc: (a, s) => [a[0]*s, a[1]*s, a[2]*s], dot: (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2],
  cr: (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], len: a => Math.hypot(a[0], a[1], a[2]),
};
// quaternions [w,x,y,z]
function m2q(m) {
  const t = m[0] + m[5] + m[10]; let w, x, y, z;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s/4; x = (m[9]-m[6])/s; y = (m[2]-m[8])/s; z = (m[4]-m[1])/s; }
  else if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; w = (m[9]-m[6])/s; x = s/4; y = (m[1]+m[4])/s; z = (m[2]+m[8])/s; }
  else if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; w = (m[2]-m[8])/s; x = (m[1]+m[4])/s; y = s/4; z = (m[6]+m[9])/s; }
  else { const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; w = (m[4]-m[1])/s; x = (m[2]+m[8])/s; y = (m[6]+m[9])/s; z = s/4; }
  return [w, x, y, z];
}
function q2m(q, p) {
  const [w, x, y, z] = q;
  return [1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y), p[0], 2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x), p[1], 2*(x*z-w*y), 2*(y*z+w*x), 1-2*(x*x+y*y), p[2], 0,0,0,1];
}
function slerp(a, b, t) {
  let d = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
  if (d < 0) { b = b.map(v => -v); d = -d; }
  if (d > 0.9995) { const r = a.map((v, i) => v + (b[i] - v) * t); const l = Math.hypot(...r); return r.map(v => v / l); }
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return a.map((v, i) => v * wa + b[i] * wb);
}
const qAngle = (a, b) => { const d = Math.abs(a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3]); return 2 * Math.acos(Math.min(1, d)) * R2D; };

// ---------- kinematics ----------
function FK(j) {
  let m = M.Rz(j[0]);
  m = M.mul(m, M.T(0, 0, KIN.D1)); const sh = M.pos(m);
  m = M.mul(m, M.Ry(j[1])); m = M.mul(m, M.T(0, 0, KIN.L2)); const el = M.pos(m);
  m = M.mul(m, M.Ry(j[2])); m = M.mul(m, M.T(0, 0, KIN.L3)); const wr = M.pos(m);
  m = M.mul(m, M.Rz(j[3])); m = M.mul(m, M.Ry(j[4])); m = M.mul(m, M.Rz(j[5])); m = M.mul(m, M.T(0, 0, KIN.L6));
  return { m, sh, el, wr };
}
const inLim = (i, v) => v >= LIM[i][0] - 1e-6 && v <= LIM[i][1] + 1e-6;
function nearestWrap(i, v, cur) { // choose v+360k closest to cur, prefer within limits
  let best = null;
  for (let k = -2; k <= 2; k++) { const c = v + 360 * k; if (!inLim(i, c)) continue; if (best === null || Math.abs(c - cur) < Math.abs(best - cur)) best = c; }
  if (best === null) { best = v; for (let k = -2; k <= 2; k++) { const c = v + 360*k; if (Math.abs(c - cur) < Math.abs(best - cur)) best = c; } }
  return best;
}
// IK: flange matrix -> joints nearest to cur. returns {j} or {err:{code,msg}}
function IK(F, cur) {
  const W = [F[3] - KIN.L6 * F[2], F[7] - KIN.L6 * F[6], F[11] - KIN.L6 * F[10]];
  const rxy = Math.hypot(W[0], W[1]);
  const base = rxy < 1e-3 ? cur[0] : Math.atan2(W[1], W[0]) * R2D;
  const sols = []; let reach = false;
  for (const s of [1, -1]) {
    let j1 = s === 1 ? base : base + 180; j1 = nearestWrap(0, n180(j1), cur[0]);
    const r = s * rxy, z = W[2] - KIN.D1;
    const c3 = (r*r + z*z - KIN.L2*KIN.L2 - KIN.L3*KIN.L3) / (2 * KIN.L2 * KIN.L3);
    if (c3 > 1 + 1e-9 || c3 < -1 - 1e-9) continue;
    reach = true;
    const j3 = Math.acos(Math.max(-1, Math.min(1, c3))) * R2D;
    const j2 = n180((Math.atan2(r, z) - Math.atan2(KIN.L3 * Math.sin(j3*D2R), KIN.L2 + KIN.L3 * Math.cos(j3*D2R))) * R2D);
    const Rw = M.mul(M.mul(M.Ry(-(j2 + j3)), M.Rz(-j1)), [F[0],F[1],F[2],0, F[4],F[5],F[6],0, F[8],F[9],F[10],0, 0,0,0,1]);
    const r13 = Rw[2], r23 = Rw[6], r33 = Rw[10], r31 = Rw[8], r32 = Rw[9];
    const s5 = Math.hypot(r13, r23);
    let wr;
    if (s5 < 1e-5) { // wrist singular
      const j4 = cur[3], tot = Math.atan2(Rw[4], Rw[0]) * R2D;
      if (r33 > 0) wr = [[j4, 0, tot - j4]]; else wr = [[j4, 180, -tot + j4]];
    } else {
      const j5 = Math.atan2(s5, r33) * R2D, j4 = Math.atan2(r23, r13) * R2D, j6 = Math.atan2(r32, -r31) * R2D;
      wr = [[j4, j5, j6], [j4 + 180, -j5, j6 + 180]];
    }
    for (const w of wr) {
      const j = [j1, j2, j3, nearestWrap(3, n180(w[0]), cur[3]), n180(w[1]), nearestWrap(5, n180(w[2]), cur[5])];
      sols.push(j);
    }
  }
  if (!reach) return { err: ERR.reach() };
  const wts = [3, 3, 2, 1, 1, 1];
  const cost = j => j.reduce((s, v, i) => s + wts[i] * Math.abs(v - cur[i]), 0);
  const ok = sols.filter(j => j.every((v, i) => inLim(i, v)));
  if (ok.length) { ok.sort((a, b) => cost(a) - cost(b)); return { j: ok[0] }; }
  sols.sort((a, b) => cost(a) - cost(b));
  const bad = sols[0].findIndex((v, i) => !inLim(i, v));
  return { err: ERR.range(bad + 1), j: sols[0] };
}

// ---------- errors (format modelled on Kawasaki AS controllers) ----------
class ASErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const ERR = {
  syntax: d => new ASErr('P0101', 'Syntax error.' + (d ? ' ' + d : '')),
  unknown: w => new ASErr('P0102', 'Unknown instruction: ' + w),
  noEnd: b => new ASErr('P0103', 'END missing for ' + b + '.'),
  extraEnd: () => new ASErr('P0104', 'END without matching block.'),
  label: l => new ASErr('P0105', 'Label ' + l + ' does not exist.'),
  noProg: p => new ASErr('P0106', 'Program "' + p + '" does not exist.'),
  undef: v => new ASErr('P1001', 'Variable is not defined. (' + v + ')'),
  motor: () => new ASErr('P1002', 'Motor power is OFF.'),
  teachRun: () => new ASErr('P1003', 'Cannot execute in TEACH mode.'),
  repJog: () => new ASErr('P1004', 'Cannot jog in REPEAT mode.'),
  inErr: () => new ASErr('P1005', 'Error is not reset. Press RESET.'),
  zero: () => new ASErr('P1006', 'Zeroing is not completed.'),
  zeroBusy: () => new ASErr('P1007', 'Zeroing in progress.'),
  range: n => new ASErr('E1013', 'Destination is out of motion range. (JT' + n + ')'),
  reach: () => new ASErr('E1014', 'Destination is out of reach.'),
  path: n => new ASErr('E1015', 'Cannot move along straight line. (JT' + n + ' / singularity)'),
  circle: () => new ASErr('E1016', 'Cannot make circular path (points are on one line).'),
  c2: () => new ASErr('P1017', 'C2MOVE without preceding C1MOVE.'),
  div0: () => new ASErr('P1018', 'Division by zero.'),
  type: d => new ASErr('P1019', 'Illegal data type.' + (d ? ' (' + d + ')' : '')),
  running: () => new ASErr('P1020', 'Program is running.'),
  estop: () => new ASErr('E0001', 'Emergency stop is pushed.'),
  noPrime: () => new ASErr('P1021', 'No program selected.'),
  notUp: p => new ASErr('P1022', 'Program "' + p + '" is not uploaded to the controller.'),
  sig: s => new ASErr('P1023', 'Illegal signal number. (' + s + ')'),
  jog: n => new ASErr('E1013', 'JT' + n + ' reached software motion limit.'),
};

// ---------- tokenizer ----------
function tokenize(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === ';') break;
    if (c === '"') { let j = i + 1; while (j < s.length && s[j] !== '"') j++; if (j >= s.length) throw ERR.syntax('Missing closing quote.'); out.push({ t: 'str', v: s.slice(i + 1, j) }); i = j + 1; continue; }
    if (/[0-9.]/.test(c) && /[0-9]/.test(s[i] === '.' ? s[i+1] || '' : c)) { const m = /^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/i.exec(s.slice(i)); out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
    if (/[A-Za-z_$#]/.test(c)) { const m = /^[$#]?[A-Za-z_][A-Za-z0-9_.]*/.exec(s.slice(i)); if (!m) throw ERR.syntax('Unexpected "' + c + '".'); out.push({ t: 'id', v: m[0], u: m[0].toUpperCase() }); i += m[0].length; continue; }
    const two = s.substr(i, 2);
    if (['==', '<>', '!=', '<=', '>=', '=<', '=>'].includes(two)) { out.push({ t: 'op', v: two === '=<' ? '<=' : two === '=>' ? '>=' : two === '!=' ? '<>' : two }); i += 2; continue; }
    if ('+-*/^()[],=<>:'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw ERR.syntax('Unexpected character "' + c + '".');
  }
  return out;
}
const stripComment = s => { let q = false; for (let i = 0; i < s.length; i++) { if (s[i] === '"') q = !q; if (s[i] === ';' && !q) return s.slice(0, i); } return s; };

// ---------- expression parser (Pratt) ----------
const BINP = { OR: 1, XOR: 1, BOR: 1, AND: 2, BAND: 2, '==': 4, '<>': 4, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, MOD: 6, '^': 8 };
class TS {
  constructor(toks) { this.k = toks; this.i = 0; }
  peek(o = 0) { return this.k[this.i + o]; }
  next() { return this.k[this.i++]; }
  eof() { return this.i >= this.k.length; }
  isOp(v) { const t = this.peek(); return t && t.t === 'op' && t.v === v; }
  isKw(v) { const t = this.peek(); return t && t.t === 'id' && t.u === v; }
  op(v) { if (!this.isOp(v)) throw ERR.syntax('"' + v + '" expected.'); this.i++; }
  kw(v) { if (!this.isKw(v)) throw ERR.syntax(v + ' expected.'); this.i++; }
  end() { if (!this.eof()) throw ERR.syntax('Unexpected "' + this.peek().v + '".'); }
  rest() { return this.k.slice(this.i).map(t => t.v).join(''); }
}
function binOf(t) { if (!t) return null; if (t.t === 'op' && BINP[t.v]) return t.v; if (t.t === 'id' && BINP[t.u]) return t.u; return null; }
function pExpr(ts, minP = 0) {
  let left = pUnary(ts);
  for (;;) {
    const op = binOf(ts.peek()); if (!op) break;
    const p = BINP[op]; if (p < minP) break;
    ts.next();
    const right = pExpr(ts, op === '^' ? p : p + 1);
    left = { k: 'bin', op, a: left, b: right };
  }
  return left;
}
function pUnary(ts) {
  const t = ts.peek(); if (!t) throw ERR.syntax('Expression expected.');
  if (t.t === 'op' && t.v === '-') { ts.next(); return { k: 'un', op: '-', a: pExpr(ts, 7) }; }
  if (t.t === 'op' && t.v === '+') { ts.next(); return pExpr(ts, 7); }
  if (t.t === 'id' && (t.u === 'NOT' || t.u === 'COM')) { ts.next(); return { k: 'un', op: t.u, a: pExpr(ts, 3) }; }
  return pPrimary(ts);
}
function pPrimary(ts) {
  const t = ts.next();
  if (t.t === 'num') return { k: 'num', v: t.v };
  if (t.t === 'str') return { k: 'str', v: t.v };
  if (t.t === 'op' && t.v === '(') { const e = pExpr(ts); ts.op(')'); return e; }
  if (t.t === 'id') {
    if (t.u === 'SHIFT' && ts.isOp('(')) { ts.next(); const p = pExpr(ts); ts.kw('BY'); const x = pExpr(ts); ts.op(','); const y = pExpr(ts); ts.op(','); const z = pExpr(ts); ts.op(')'); return { k: 'shift', p, x, y, z }; }
    if (ts.isOp('(')) { ts.next(); const args = []; if (!ts.isOp(')')) { args.push(pExpr(ts)); while (ts.isOp(',')) { ts.next(); args.push(pExpr(ts)); } } ts.op(')'); return { k: 'call', f: t.u, args }; }
    if (ts.isOp('[')) { ts.next(); const idx = pExpr(ts); ts.op(']'); return { k: 'var', name: t.v.toLowerCase(), idx }; }
    return { k: 'var', name: t.v.toLowerCase(), raw: t.u };
  }
  throw ERR.syntax('Unexpected "' + t.v + '".');
}
function pVarRef(ts) {
  const t = ts.next(); if (!t || t.t !== 'id') throw ERR.syntax('Variable name expected.');
  if (ts.isOp('[')) { ts.next(); const idx = pExpr(ts); ts.op(']'); return { k: 'var', name: t.v.toLowerCase(), idx }; }
  return { k: 'var', name: t.v.toLowerCase() };
}
function pList(ts) { const a = [pExpr(ts)]; while (ts.isOp(',')) { ts.next(); a.push(pExpr(ts)); } return a; }

// ---------- statement parser ----------
const MOTION = ['JMOVE', 'LMOVE', 'C1MOVE', 'C2MOVE', 'HOME', 'JAPPRO', 'LAPPRO', 'JDEPART', 'LDEPART', 'DRAW', 'TDRAW', 'JUMP', 'DRIVE', 'ALIGN'];
const KEYWORDS = new Set([...MOTION, 'SPEED', 'ACCEL', 'DECEL', 'ACCURACY', 'TOOL', 'BASE', 'SIGNAL', 'PULSE', 'DLYSIG', 'SWAIT', 'TWAIT', 'OPENI', 'CLOSEI', 'OPEN', 'CLOSE', 'IF', 'ELSE', 'END', 'FOR', 'WHILE', 'DO', 'UNTIL', 'CASE', 'VALUE', 'ANY', 'GOTO', 'CALL', 'RETURN', 'HALT', 'STOP', 'PAUSE', 'POINT', 'HERE', 'DECOMPOSE', 'PRINT', 'TYPE', 'BITS', 'TIMER', 'ERESET', 'CP', 'BREAK', 'DELAY', 'ZPOWER']);
function parseStmt(line) {
  const ts = new TS(tokenize(line));
  if (ts.eof()) return { op: 'nop' };
  const f = ts.peek();
  if (f.t !== 'id') throw ERR.syntax('Instruction expected.');
  const w = f.u;
  // assignment
  if (!KEYWORDS.has(w) || ((w === 'TIMER') && false)) {
    const target = pVarRef(ts);
    if (!ts.isOp('=')) throw ERR.unknown(f.v);
    ts.next(); const e = pExpr(ts); ts.end();
    return { op: 'assign', target, e };
  }
  ts.next();
  const S = (o) => { ts.end(); return o; };
  switch (w) {
    case 'JMOVE': case 'LMOVE': return S({ op: 'move', kind: w[0], p: pExpr(ts) });
    case 'C1MOVE': return S({ op: 'c1', p: pExpr(ts) });
    case 'C2MOVE': return S({ op: 'c2', p: pExpr(ts) });
    case 'HOME': return S({ op: 'home', n: ts.eof() ? null : pExpr(ts) });
    case 'JAPPRO': case 'LAPPRO': { const p = pExpr(ts); ts.op(','); return S({ op: 'appro', kind: w[0], p, d: pExpr(ts) }); }
    case 'JDEPART': case 'LDEPART': return S({ op: 'depart', kind: w[0], d: pExpr(ts) });
    case 'DRAW': case 'TDRAW': {
      const a = []; for (let k = 0; k < 7 && !ts.eof(); k++) { if (ts.isOp(',')) { a.push(null); ts.next(); continue; } a.push(pExpr(ts)); if (ts.isOp(',')) ts.next(); }
      return S({ op: 'draw', tool: w === 'TDRAW', a });
    }
    case 'JUMP': { const p = pExpr(ts); ts.op(','); return S({ op: 'jump', p, h: pExpr(ts) }); }
    case 'DRIVE': { const a = pList(ts); if (a.length < 2) throw ERR.syntax('DRIVE joint,angle[,speed]'); return S({ op: 'drive', a }); }
    case 'ALIGN': return S({ op: 'align' });
    case 'SPEED': {
      const v = pExpr(ts); let unit = '%', always = false;
      const rest = ts.rest().toUpperCase();
      if (/^MM\/S/.test(rest)) unit = 'mm/s'; else if (/^MM\/MIN/.test(rest)) unit = 'mm/min'; else if (/^S(ALWAYS)?$/.test(rest)) unit = 's';
      if (/ALWAYS$/.test(rest)) always = true;
      if (rest && !/^(MM\/S|MM\/MIN|S)?(ALWAYS)?$/.test(rest)) throw ERR.syntax('SPEED value [MM/S|MM/MIN|S] [ALWAYS]');
      return { op: 'speed', v, unit, always };
    }
    case 'ACCEL': case 'DECEL': case 'ACCURACY': {
      const v = pExpr(ts); const rest = ts.rest().toUpperCase();
      if (rest && !/^(ALWAYS|FINE|FINEALWAYS)$/.test(rest)) throw ERR.syntax(w + ' value [ALWAYS]');
      return { op: w.toLowerCase(), v, always: /ALWAYS/.test(rest) };
    }
    case 'TOOL': case 'BASE': {
      if (ts.isKw('NULL')) { ts.next(); return S({ op: w.toLowerCase(), p: null }); }
      return S({ op: w.toLowerCase(), p: pExpr(ts) });
    }
    case 'SIGNAL': return S({ op: 'signal', a: pList(ts) });
    case 'PULSE': case 'DLYSIG': { const a = pList(ts); return { op: w.toLowerCase(), a }; }
    case 'SWAIT': return S({ op: 'swait', a: pList(ts) });
    case 'TWAIT': case 'DELAY': return S({ op: 'twait', t: pExpr(ts) });
    case 'OPENI': case 'OPEN': return S({ op: 'hand', close: false });
    case 'CLOSEI': case 'CLOSE': return S({ op: 'hand', close: true });
    case 'IF': {
      const c = pExpr(ts);
      if (ts.isKw('THEN')) { ts.next(); return S({ op: 'if', c }); }
      if (ts.isKw('GOTO')) { ts.next(); const l = ts.next(); if (!l || l.t !== 'num') throw ERR.syntax('Label expected.'); return S({ op: 'ifgoto', c, l: String(l.v) }); }
      throw ERR.syntax('THEN expected.');
    }
    case 'ELSE': return S({ op: 'else' });
    case 'END': return S({ op: 'end' });
    case 'FOR': {
      const v = pVarRef(ts); ts.op('='); const a = pExpr(ts); ts.kw('TO'); const b = pExpr(ts);
      let st = { k: 'num', v: 1 }; if (ts.isKw('STEP')) { ts.next(); st = pExpr(ts); }
      return S({ op: 'for', v, a, b, st });
    }
    case 'WHILE': { const c = pExpr(ts); ts.kw('DO'); return S({ op: 'while', c }); }
    case 'DO': return S({ op: 'do' });
    case 'UNTIL': return S({ op: 'until', c: pExpr(ts) });
    case 'CASE': { const e = pExpr(ts); ts.kw('OF'); return S({ op: 'case', e }); }
    case 'VALUE': { const a = pList(ts); ts.op(':'); return S({ op: 'value', a }); }
    case 'ANY': { ts.op(':'); return S({ op: 'any' }); }
    case 'GOTO': { const l = ts.next(); if (!l || l.t !== 'num') throw ERR.syntax('Label expected.'); return S({ op: 'goto', l: String(l.v) }); }
    case 'CALL': { const n = ts.next(); if (!n || n.t !== 'id') throw ERR.syntax('Program name expected.'); if (ts.isOp('(')) { ts.next(); ts.op(')'); } return S({ op: 'call', name: n.v.toLowerCase() }); }
    case 'RETURN': return S({ op: 'ret' });
    case 'HALT': case 'STOP': return S({ op: 'halt' });
    case 'PAUSE': return S({ op: 'pause' });
    case 'BREAK': case 'CP': return { op: 'nop' };
    case 'POINT': {
      let q = null; if (ts.isOp('/')) { ts.next(); q = ts.next().u; } // POINT/X, /Y, /Z, /O, /A, /T, /OAT – tylko wybrane składowe
      const t = pVarRef(ts); ts.op('='); return S({ op: 'point', target: t, e: pExpr(ts), q });
    }
    case 'HERE': return S({ op: 'here', target: pVarRef(ts) });
    case 'DECOMPOSE': { const t = pVarRef(ts); ts.op('='); return S({ op: 'decompose', target: t, e: pExpr(ts) }); }
    case 'PRINT': case 'TYPE': {
      if (ts.peek() && ts.peek().t === 'num' && ts.peek(1) && ts.peek(1).t === 'op' && ts.peek(1).v === ':') { ts.next(); ts.next(); }
      if (ts.eof()) return { op: 'print', a: [] };
      const a = []; for (;;) { if (ts.isOp('/')) { ts.next(); const f = ts.next(); a.push({ k: 'fmt', v: f ? f.u : '' }); } else a.push(pExpr(ts)); if (!ts.isOp(',')) break; ts.next(); }
      return S({ op: 'print', a });
    }
    case 'BITS': { const s = pExpr(ts); ts.op(','); const n = pExpr(ts); ts.op('='); return S({ op: 'bits', s, n, e: pExpr(ts) }); }
    case 'TIMER': { const n = pExpr(ts); ts.op('='); return S({ op: 'timer', n, e: pExpr(ts) }); }
    case 'ERESET': return S({ op: 'nop' });
    case 'ZPOWER': return { op: 'nop' };
  }
  throw ERR.unknown(f.v);
}

// ---------- compiler: lines -> flat code ----------
function compile(src) {
  const lines = src.split(/\r?\n/); const code = []; const errors = []; const labels = {}; const stack = []; const gotos = [];
  lines.forEach((raw, li) => {
    const ln = li + 1;
    let s = stripComment(raw).trim();
    if (!s || /^\.(PROGRAM|END)/i.test(s)) return;
    const lm = /^(\d+)(\s+|$)(.*)$/.exec(s);
    if (lm) { if (labels[lm[1]] !== undefined) errors.push({ line: ln, err: ERR.syntax('Label ' + lm[1] + ' defined twice.') }); labels[lm[1]] = code.length; s = lm[3].trim(); if (!s) return; }
    const cm = /^((?:VALUE\b[^:]*|ANY\s*):)(.+)$/i.exec(s);
    if (cm) { proc(cm[1], ln); proc(cm[2].trim(), ln); } else proc(s, ln);
  });
  function proc(s, ln) {
    let st;
    try { st = parseStmt(s); } catch (e) { errors.push({ line: ln, err: e instanceof ASErr ? e : ERR.syntax(e.message) }); return; }
    st.line = ln;
    const emit = o => { o.line = ln; code.push(o); return o; };
    const top = stack[stack.length - 1];
    switch (st.op) {
      case 'nop': return;
      case 'if': { const jz = emit({ op: 'jz', c: st.c }); stack.push({ t: 'IF', jz, ln }); return; }
      case 'else': { if (!top || top.t !== 'IF' || top.els) { errors.push({ line: ln, err: ERR.syntax('ELSE without IF.') }); return; } const j = emit({ op: 'jmp' }); top.jz.to = code.length; top.jz = null; top.els = j; return; }
      case 'for': { const slot = 'f' + code.length; emit({ op: 'forinit', v: st.v, a: st.a, b: st.b, st: st.st, slot }); const test = emit({ op: 'fortest', v: st.v, slot }); stack.push({ t: 'FOR', test, ti: code.length - 1, slot, v: st.v, ln }); return; }
      case 'while': { const ti = code.length; const jz = emit({ op: 'jz', c: st.c }); stack.push({ t: 'WHILE', jz, ti, ln }); return; }
      case 'do': stack.push({ t: 'DO', start: code.length, ln }); return;
      case 'until': { if (!top || top.t !== 'DO') { errors.push({ line: ln, err: ERR.syntax('UNTIL without DO.') }); return; } stack.pop(); emit({ op: 'jz', c: st.c, to: top.start }); return; }
      case 'case': { const slot = 'c' + code.length; emit({ op: 'caseinit', e: st.e, slot }); stack.push({ t: 'CASE', slot, pend: null, ends: [], ln }); return; }
      case 'value': case 'any': {
        if (!top || top.t !== 'CASE') { errors.push({ line: ln, err: ERR.syntax(st.op.toUpperCase() + ' without CASE.') }); return; }
        if (top.started) top.ends.push(emit({ op: 'jmp' }));
        if (top.pend) top.pend.to = code.length;
        top.started = true;
        top.pend = st.op === 'value' ? emit({ op: 'casetest', slot: top.slot, a: st.a }) : null;
        return;
      }
      case 'end': {
        const b = stack.pop();
        if (!b) { errors.push({ line: ln, err: ERR.extraEnd() }); return; }
        if (b.t === 'IF') { if (b.jz) b.jz.to = code.length; if (b.els) b.els.to = code.length; }
        else if (b.t === 'FOR') { emit({ op: 'forinc', v: b.v, slot: b.slot }); emit({ op: 'jmp', to: b.ti }); b.test.to = code.length; }
        else if (b.t === 'WHILE') { emit({ op: 'jmp', to: b.ti }); b.jz.to = code.length; }
        else if (b.t === 'CASE') { if (b.pend) b.pend.to = code.length; b.ends.forEach(j => j.to = code.length); }
        else if (b.t === 'DO') { errors.push({ line: ln, err: ERR.syntax('DO block must end with UNTIL.') }); }
        return;
      }
      case 'goto': case 'ifgoto': gotos.push(emit(st)); return;
      default: emit(st);
    }
  }
  stack.forEach(b => errors.push({ line: b.ln, err: ERR.noEnd(b.t) }));
  gotos.forEach(g => { if (labels[g.l] === undefined) errors.push({ line: g.line, err: ERR.label(g.l) }); else g.to = labels[g.l]; });
  code.push({ op: 'ret', line: lines.length, implicit: true });
  errors.sort((a, b) => a.line - b.line);
  return { code, errors };
}

// ---------- AS-file import / export ----------
const fmt3 = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);
function exportAS(sim) {
  let out = '';
  for (const [n, p] of Object.entries(sim.programs)) out += '.PROGRAM ' + n + '()\n' + p.src.replace(/\s+$/, '').split('\n').map(l => l).join('\n') + '\n.END\n';
  const T = [], J = [], R = [], S = [];
  for (const [n, v] of Object.entries(sim.vars)) {
    if (v && v.T) T.push(n + ' ' + M.toXYZOAT(v.m).map(fmt3).join(' '));
    else if (v && v.J) J.push(n.replace(/^#/, '#') + ' ' + v.j.map(fmt3).join(' '));
    else if (typeof v === 'number') R.push(n + ' = ' + v);
    else if (typeof v === 'string') S.push(n + ' "' + v + '"');
  }
  if (T.length) out += '.TRANS\n' + T.join('\n') + '\n.END\n';
  if (J.length) out += '.JOINTS\n' + J.join('\n') + '\n.END\n';
  if (R.length) out += '.REALS\n' + R.join('\n') + '\n.END\n';
  if (S.length) out += '.STRINGS\n' + S.join('\n') + '\n.END\n';
  return out;
}
function importAS(text, fallbackName) {
  const res = { programs: {}, vars: {} };
  const lines = text.split(/\r?\n/); let mode = null, cur = null, buf = [];
  if (!/^\s*\.(PROGRAM|TRANS|JOINTS|REALS)/im.test(text)) { res.programs[fallbackName] = text; return res; }
  for (const l of lines) {
    const t = l.trim(); let m;
    if ((m = /^\.PROGRAM\s+([A-Za-z_][\w.]*)/i.exec(t))) { mode = 'P'; cur = m[1].toLowerCase(); buf = []; continue; }
    if (/^\.(TRANS|JOINTS|REALS|STRINGS)/i.test(t)) { mode = t.slice(1, 2).toUpperCase(); continue; }
    if (/^\.END/i.test(t)) { if (mode === 'P') res.programs[cur] = buf.join('\n'); mode = null; continue; }
    if (mode === 'P') buf.push(l.replace(/^  /, ''));
    else if (mode === 'T' || mode === 'J') { const p = t.split(/\s+/); if (p.length >= 7) { const v = p.slice(1, 7).map(Number); res.vars[p[0].toLowerCase()] = mode === 'T' ? { T: true, m: M.fromXYZOAT(v) } : { J: true, j: v }; } }
    else if (mode === 'R') { const m2 = /^(\S+)\s*=\s*(\S+)/.exec(t); if (m2) res.vars[m2[1].toLowerCase()] = Number(m2[2]); }
    else if (mode === 'S') { const m2 = /^(\S+)\s+"(.*)"/.exec(t); if (m2) res.vars[m2[1].toLowerCase()] = m2[2]; }
  }
  return res;
}

if (typeof module !== 'undefined') module.exports = { M, FK, IK, KIN, LIM, VMAX, tokenize, parseStmt, compile, pExpr, TS, ERR, ASErr, m2q, q2m, slerp, qAngle, v3, n180, exportAS, importAS, LIN_MAX, TEACH_LIN, TEACH_JT, ROT_MAX, inLim };
