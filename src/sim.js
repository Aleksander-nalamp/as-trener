// ===================== Simulated controller: state, evaluator, motion, VM =====================
const isPose = v => v && v.T === true, isJoint = v => v && v.J === true;
const TRUE = -1;
// pozycja wyzerowana = pozycja wyłączenia napędów: robot złożony (jak na rysunkach z manuala astorino)
const POWER_OFF_POS = [0, -60, 155, 0, 0, 0];
class Sim {
  constructor() {
    this.j = [0, 0, 90, 0, 90, 0]; // po uruchomieniu programu robot stoi w pozycji HOME, ale nie jest wyzerowany
    this.powerOffPos = POWER_OFF_POS.slice();
    this.zeroed = false; this.motor = false; this.mode = 'TEACH'; this.estop = false; this.error = null;
    this.dryRun = false; this.monitor = 100; this.warp = 1; this.time = 0;
    this.home = [0, 0, 90, 0, 90, 0];
    this.tools = { 1: [0, 0, 55, 0, 0, 0], 2: [0, 0, 0, 0, 0, 0], 3: [0, 0, 0, 0, 0, 0] };
    this.toolNo = 1; this.toolM = null; this.baseM = null;
    this.out = {}; this.inp = {}; this.timers = {};
    this.gripSig = 1;        // jeden sygnał: ON = zamknij
    this.gripOpenSig = 0;    // >0: chwytak z zaworem 5/2 bistabilnym – osobny sygnał „otwórz” (np. zadania CKE)
    this.gripClosed = false; this.zeroing = null;
    this.vars = {}; this.programs = {}; this.prime = null;
    this.run = null; this.motion = null; this.jog = null; this.pendingSigs = [];
    this.jogCfg = { mode: 'JOINT', speed: 3, stepDist: 1, stepSpeed: 10 };
    this.speed = { v: 100, unit: '%' }; this.nextSpeed = null; this.accel = 100; this.decel = 100; this.nextAccel = null; this.nextDecel = null;
    this.repCont = false; this.stepOnce = false;
    this.listeners = {}; this.trail = []; this.works = [];
  }
  on(ev, f) { (this.listeners[ev] = this.listeners[ev] || []).push(f); }
  emit(ev, ...a) { (this.listeners[ev] || []).forEach(f => f(...a)); }
  log(s, cls) { this.emit('log', s, cls); }
  changed() { this.emit('change'); }

  // ---- frames ----
  toolMat() { if (this.toolM) return this.toolM; if (!this.toolNo) return M.I(); return M.fromXYZOAT(this.tools[this.toolNo] || [0,0,0,0,0,0]); }
  tcp(j = this.j) { return M.mul(FK(j).m, this.toolMat()); }
  ikTcp(T, cur = this.j) { return IK(M.mul(T, M.inv(this.toolMat())), cur); }
  isHome() { return this.j.every((v, i) => Math.abs(v - this.home[i]) < 0.5); }

  // ---- error handling ----
  interruptMotion() {
    const r = this.run; this.motion = null;
    if (r && r.wait && r.wait.t === 'motion' && r.motionPc !== undefined) { r.stack[r.stack.length - 1].pc = r.motionPc; r.wait = null; if (r.jumpStage) r.jumpStage--; }
  }
  fail(e, where) {
    if (!(e instanceof ASErr)) { console.error(e); e = new ASErr('P9999', String(e.message || e)); }
    if (this.zeroing && e.code === ERR.zeroBusy().code) { this.log('(' + e.code + ') ' + e.message, 'warn'); return; } // klawisz w trakcie zerowania – zerowanie trwa dalej
    if (this.zeroing) { this.zeroing = null; this.zeroed = false; this._homeAfterZero = false; } // błąd przerywa zerowanie – trzeba je powtórzyć
    this.error = { code: e.code, msg: e.message, where };
    this.interruptMotion(); this.jog = null;
    if (this.run) this.run.held = true;
    this.log('(' + e.code + ') ' + e.message + (where ? '  ' + where : ''), 'err');
    this.emit('error', this.error); this.changed();
  }
  reset() {
    if (this.estop) { this.log('Release EMERGENCY STOP first.', 'warn'); return; }
    if (this.error) { this.error = null; this.log('Error reset.', 'sys'); }
    this.changed();
  }
  canMove(fromProgram) {
    if (this.estop) throw ERR.estop();
    if (this.error) throw ERR.inErr();
    if (this.zeroing) throw ERR.zeroBusy();
    if (!this.zeroed) throw ERR.zero();
    if (!this.motor && !this.dryRun) throw ERR.motor();
  }
  setMotor(on) {
    if (on) { if (this.estop) return this.fail(ERR.estop()); if (this.error) { this.log('Reset the error before MOTOR ON.', 'warn'); return; } this.motor = true; this.log('Motor power ON.', 'sys'); }
    else {
      // jak w astorino: po zerowaniu robot najpierw jedzie do pozycji wyłączenia napędów (Power Off Position), potem wyłącza silniki
      if (this.motor && this.zeroed && !this.estop && !this.error && !this._powerOff && !this.zeroing) {
        this.interruptMotion(); this.jog = null; if (this.run) this.run.held = true;
        this._powerOff = true; this.motion = this.jointMotion(this.powerOffPos, { s: { v: 100, unit: '%' }, a: 100, d: 100 });
        this.log('Moving to power off position ...', 'sys'); this.changed(); return;
      }
      this._powerOff = false; const was = this.motor; this.motor = false; this.interruptMotion(); this.jog = null; this.zeroing = null; if (this.run) this.run.held = true; if (was && this.zeroed) { this.zeroed = false; this.log('Motor power OFF. Zeroing is required after MOTOR ON.', 'sys'); } else this.log('Motor power OFF.', 'sys'); }
    this.changed();
  }
  setMode(m) {
    if (this.run && !this.run.held) { this.fail(ERR.running()); return; }
    this.mode = m; this.jog = null; this.log('Mode: ' + m, 'sys'); this.changed();
  }
  setEstop(on) {
    this.estop = on;
    if (on) { this.motor = false; this.zeroed = false; this.zeroing = null; this.interruptMotion(); this.jog = null; if (this.run) this.run.held = true; this.fail(ERR.estop()); }
    else { this.log('EMERGENCY STOP released. Press RESET.', 'sys'); this.changed(); }
  }
  // Zerowanie jak w astorino (enkodery inkrementalne): każda oś szuka czujnika i staje w 0°.
  // Domyślna kolejność: nadgarstek (JT4-JT6) → JT3 → JT2 → JT1. Po zakończeniu robot stoi pionowo (wszystkie osie = 0).
  zero(instant) {
    if (this.run && !this.run.held) return this.fail(ERR.running());
    if (this.estop) return this.fail(ERR.estop());
    if (this.error) { this.log('Reset the error before zeroing.', 'warn'); return; }
    if (this.zeroing) return;
    if (!this.motor) { this.motor = true; this.log('Motor power ON.', 'sys'); }
    if (this.run) { this.run = null; }
    this.zeroed = false; this.jog = null; this.motion = null;
    if (instant) { this.j = this.powerOffPos.slice(); this.zeroed = true; this.log('Zeroing completed.', 'sys'); this.changed(); return; }
    // zerowanie: robot zjeżdża do pozycji wyzerowanej = złożonej (pozycja wyłączenia napędów), wszystkie osie naraz
    this.zeroing = { seq: [this.powerOffPos.slice()], k: 0 };
    this.log('Zeroing ...', 'sys'); this.changed();
  }
  stepZeroing() {
    const z = this.zeroing;
    if (z.k >= z.seq.length) {
      const ok = z.seq[z.seq.length - 1].every((v, i) => Math.abs(v - this.j[i]) < 0.5); this.zeroing = null; this.zeroed = ok;
      this.log(ok ? 'Zeroing completed.' : 'Zeroing interrupted – repeat zeroing.', ok ? 'sys' : 'warn'); this.changed(); return;
    }
    const t = z.seq[z.k++]; const T = Math.max(0.3, ...t.map((v, i) => Math.abs(v - this.j[i]) / VMAX[i]));
    this.motion = this.makeMotion([this.j.slice(), t], T, { a: 100, d: 100 });
  }

  // ---- I/O ----
  sig(n) {
    n = Math.round(n);
    if (n >= 1 && n <= 64) return !!this.out[n];
    if (n >= 1001 && n <= 1064) return !!this.inp[n];
    if (n >= 2001 && n <= 2256) return !!this.out[n];
    throw ERR.sig(n);
  }
  setSig(n, on) {
    n = Math.round(n);
    if (n >= 1001 && n <= 1064) { this.inp[n] = on; }
    else if ((n >= 1 && n <= 64) || (n >= 2001 && n <= 2256)) {
      this.out[n] = on;
      if (this.gripOpenSig) { // zawór bistabilny: impuls/stan „zamknij” lub „otwórz”
        if (on && n === this.gripSig && !this.gripClosed) { this.gripClosed = true; this.emit('grip', true); }
        else if (on && n === this.gripOpenSig && this.gripClosed) { this.gripClosed = false; this.emit('grip', false); }
      } else if (n === this.gripSig && this.gripClosed !== on) { this.gripClosed = on; this.emit('grip', on); }
    }
    else throw ERR.sig(n);
    this.changed();
  }
  signal(list) { for (const s of list) { if (s === 0) continue; this.setSig(Math.abs(s), s > 0); } }

  // ---- evaluator ----
  num(v, what) { if (typeof v === 'boolean') return v ? TRUE : 0; if (typeof v !== 'number') throw ERR.type(what || 'number expected'); return v; }
  pose(v) { if (isPose(v)) return v.m; if (isJoint(v)) return this.tcp(v.j); throw ERR.type('pose expected'); }
  key(node) { return node.idx ? node.name + '[' + Math.round(this.num(this.ev(node.idx))) + ']' : node.name; }
  getVar(node) {
    const k = this.key(node);
    if (k in this.vars) return this.vars[k];
    const u = node.name.toUpperCase();
    if (u === 'TRUE' || u === 'ON') return TRUE;
    if (u === 'FALSE' || u === 'OFF') return 0;
    if (u === 'PI') return Math.PI;
    if (u === 'HERE') return { T: true, m: this.tcp() };
    if (u === '#HERE') return { J: true, j: this.j.slice() };
    if (u === 'NULL') return { T: true, m: M.I() };
    throw ERR.undef(k);
  }
  ev(n) {
    switch (n.k) {
      case 'num': return n.v;
      case 'str': return n.v;
      case 'var': return this.getVar(n);
      case 'shift': { const m = this.pose(this.ev(n.p)).slice(); m[3] += this.num(this.ev(n.x)); m[7] += this.num(this.ev(n.y)); m[11] += this.num(this.ev(n.z)); return { T: true, m }; }
      case 'un': { const a = this.ev(n.a); if (n.op === '-') { if (isPose(a)) return { T: true, m: M.inv(a.m) }; return -this.num(a); } if (n.op === 'NOT') return this.num(a) ? 0 : TRUE; return ~this.num(a); }
      case 'bin': {
        const a = this.ev(n.a), b = this.ev(n.b);
        if (n.op === '+' && (isPose(a) || isPose(b))) return { T: true, m: M.mul(this.pose(a), this.pose(b)) };
        if (n.op === '-' && isPose(a) && isPose(b)) return { T: true, m: M.mul(a.m, M.inv(b.m)) };
        if (n.op === '+' && (typeof a === 'string' || typeof b === 'string')) return String(a) + String(b);
        if ((n.op === '==' || n.op === '<>') && typeof a === 'string' && typeof b === 'string') return (a === b) === (n.op === '==') ? TRUE : 0;
        const x = this.num(a), y = this.num(b);
        switch (n.op) {
          case '+': return x + y; case '-': return x - y; case '*': return x * y;
          case '/': if (y === 0) throw ERR.div0(); return x / y;
          case 'MOD': if (y === 0) throw ERR.div0(); return x % y;
          case '^': return Math.pow(x, y);
          case '==': return x === y ? TRUE : 0; case '<>': return x !== y ? TRUE : 0;
          case '<': return x < y ? TRUE : 0; case '>': return x > y ? TRUE : 0; case '<=': return x <= y ? TRUE : 0; case '>=': return x >= y ? TRUE : 0;
          case 'AND': return x && y ? TRUE : 0; case 'OR': return x || y ? TRUE : 0; case 'XOR': return (!!x) !== (!!y) ? TRUE : 0;
          case 'BAND': return x & y; case 'BOR': return x | y;
        }
        throw ERR.syntax('Operator ' + n.op);
      }
      case 'call': return this.fn(n.f, n.args);
    }
    throw ERR.syntax();
  }
  fn(f, args) {
    const A = i => this.ev(args[i]), N = i => this.num(A(i));
    const need = k => { if (args.length < k) throw ERR.syntax(f + ': missing argument.'); };
    switch (f) {
      case 'SIN': need(1); return Math.sin(N(0) * D2R); case 'COS': need(1); return Math.cos(N(0) * D2R); case 'TAN': need(1); return Math.tan(N(0) * D2R);
      case 'ASIN': return Math.asin(N(0)) * R2D; case 'ACOS': return Math.acos(N(0)) * R2D; case 'ATAN': return Math.atan(N(0)) * R2D;
      case 'ATAN2': need(2); return Math.atan2(N(0), N(1)) * R2D;
      case 'SQRT': case 'SQR': return Math.sqrt(N(0)); case 'ABS': return Math.abs(N(0)); case 'INT': return Math.trunc(N(0));
      case 'SIGN': return Math.sign(N(0)); case 'MAX': return Math.max(...args.map((_, i) => N(i))); case 'MIN': return Math.min(...args.map((_, i) => N(i)));
      case 'RANDOM': return Math.random();
      case 'SIG': { need(1); return args.every((_, i) => { const s = N(i); return s < 0 ? !this.sig(-s) : this.sig(s); }) ? TRUE : 0; }
      case 'DX': return this.pose(A(0))[3]; case 'DY': return this.pose(A(0))[7]; case 'DZ': return this.pose(A(0))[11];
      case 'DISTANCE': { need(2); const a = this.pose(A(0)), b = this.pose(A(1)); return Math.hypot(a[3]-b[3], a[7]-b[7], a[11]-b[11]); }
      case 'INRANGE': { const p = A(0); if (isJoint(p)) { const bad = p.j.findIndex((v, i) => !inLim(i, v)); return bad < 0 ? 0 : 1 << bad; } const r = this.ikTcp(p.m || this.pose(p)); return r.err ? (r.err.code === 'E1014' ? 128 : 1) : 0; }
      case 'TRANS': { const v = [0,0,0,0,0,0].map((d, i) => i < args.length ? N(i) : 0); return { T: true, m: M.fromXYZOAT(v) }; }
      case 'FRAME': { // FRAME(a, b, c, d): oś X od a do b, płaszczyzna XY przez c, początek w d
        need(4); const P = [0, 1, 2, 3].map(i => M.pos(this.pose(A(i))));
        let x = v3.sub(P[1], P[0]); const lx = v3.len(x); if (lx < 1e-6) throw ERR.type('FRAME: points 1 and 2 are the same'); x = v3.sc(x, 1 / lx);
        let z = v3.cr(x, v3.sub(P[2], P[0])); const lz = v3.len(z); if (lz < 1e-6) throw ERR.type('FRAME: points are on one line'); z = v3.sc(z, 1 / lz);
        const y = v3.cr(z, x); const o = P[3];
        return { T: true, m: [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2], 0, 0, 0, 1] };
      }
      case 'RX': return { T: true, m: M.Rx(N(0)) }; case 'RY': return { T: true, m: M.Ry(N(0)) }; case 'RZ': return { T: true, m: M.Rz(N(0)) };
      case '#PPOINT': { const v = [0,0,0,0,0,0].map((d, i) => i < args.length ? N(i) : 0); return { J: true, j: v }; }
      case 'HERE': return { T: true, m: this.tcp() };
      case 'VAL': return parseFloat(String(A(0))) || 0;
      case '$ENCODE': return args.map((_, i) => { const v = A(i); return typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v); }).join('');
      case 'LEN': return String(A(0)).length;
      case '$LEFT': return String(A(0)).slice(0, N(1)); case '$RIGHT': { const s = String(A(0)); return s.slice(Math.max(0, s.length - N(1))); }
      case 'TIMER': return this.time - (this.timers[N(0)] || 0);
      case 'BITS': { const s = N(0), k = N(1); let v = 0; for (let i = 0; i < k; i++) if (this.sig(s + i)) v |= 1 << i; return v; }
      case 'TASK': return this.run ? 1 : 0;
    }
    throw ERR.syntax('Unknown function ' + f + '.');
  }
  assign(target, val) {
    const k = this.key(target);
    if (k.startsWith('$') && typeof val !== 'string') throw ERR.type('string expected');
    if (!k.startsWith('$') && typeof val === 'string') throw ERR.type('string variable must start with $');
    if (k.startsWith('#') && !isJoint(val)) throw ERR.type('joint value expected');
    this.vars[k] = val; this.emit('vars');
  }

  // ---- speeds ----
  takeSpeed() { const s = this.nextSpeed || this.speed; this.nextSpeed = null; const a = this.nextAccel ?? this.accel, d = this.nextDecel ?? this.decel; this.nextAccel = this.nextDecel = null; return { s, a, d }; }
  rates(sp) {
    const mon = this.monitor / 100; let pct, lin;
    if (sp.unit === '%') { pct = sp.v; lin = LIN_MAX * sp.v / 100; }
    else if (sp.unit === 'mm/s') { lin = sp.v; pct = sp.v / LIN_MAX * 100; }
    else if (sp.unit === 'mm/min') { lin = sp.v / 60; pct = lin / LIN_MAX * 100; }
    else { pct = 100; lin = LIN_MAX; }
    pct = Math.min(100, Math.max(0.01, pct)); lin = Math.min(LIN_MAX, Math.max(0.01, lin));
    let jv = VMAX.map(v => v * pct / 100 * mon), lv = lin * mon, rv = ROT_MAX * pct / 100 * mon;
    if (this.mode === 'TEACH') { jv = jv.map(v => Math.min(v, TEACH_JT)); lv = Math.min(lv, TEACH_LIN); rv = Math.min(rv, TEACH_JT * 2); }
    return { jv, lv, rv };
  }

  // ---- motion builders ----
  makeMotion(samples, T, prof, failErr) {
    const ta = Math.min(0.35 * 100 / Math.max(prof.a, 1), T * 0.5 + 0.01), td = Math.min(0.35 * 100 / Math.max(prof.d, 1), T * 0.5 + 0.01);
    const total = T + (ta + td) / 2;
    return { samples, T: total, t: 0, ta, td, failErr };
  }
  sProfile(mo, t) {
    const { T, ta, td } = mo; if (t <= 0) return 0; if (t >= T) return 1;
    const v = 1 / (T - ta / 2 - td / 2);
    if (t < ta) return 0.5 * v * t * t / ta;
    if (t > T - td) { const r = T - t; return 1 - 0.5 * v * r * r / td; }
    return v * (t - ta / 2);
  }
  jointMotion(target, sp) {
    const r = this.rates(sp.s); const d = target.map((v, i) => v - this.j[i]);
    const T = Math.max(0.05, ...d.map((x, i) => Math.abs(x) / r.jv[i]));
    return this.makeMotion([this.j.slice(), target.slice()], T, sp);
  }
  pathMotion(poseAt, sp, cartLen, rotLen) {
    const r = this.rates(sp.s);
    const Tc = Math.max(cartLen / r.lv, rotLen / r.rv, 0.05);
    const N = Math.max(2, Math.min(600, Math.ceil(Math.max(cartLen / 2, rotLen / 1.5, 2))));
    const samples = [this.j.slice()]; let cur = this.j.slice(), err = null, Tj = 0;
    for (let k = 1; k <= N; k++) {
      const res = this.ikTcp(poseAt(k / N), cur);
      if (res.err) { err = res.err; break; }
      const dj = res.j.map((v, i) => Math.abs(v - cur[i]));
      const big = dj.findIndex(x => x > 25);
      if (big >= 0) { err = ERR.path(big + 1); break; }
      Tj += Math.max(...dj.map((x, i) => x / VMAX[i]));
      samples.push(res.j); cur = res.j;
    }
    if (err && samples.length < 2) throw err;
    const frac = (samples.length - 1) / N;
    const T = Math.max(Tc * frac, Tj / (this.monitor / 100));
    return this.makeMotion(samples, T, sp, err);
  }
  linearTo(T1, sp) {
    { const chk = this.ikTcp(T1); if (chk.err) throw chk.err; }
    const T0 = this.tcp(); const p0 = M.pos(T0), p1 = M.pos(T1); const q0 = m2q(T0), q1 = m2q(T1);
    return this.pathMotion(s => q2m(slerp(q0, q1, s), v3.add(p0, v3.sc(v3.sub(p1, p0), s))), sp, v3.len(v3.sub(p1, p0)), qAngle(q0, q1));
  }
  circleTo(Tv, T2, sp) {
    { const chk = this.ikTcp(T2); if (chk.err) throw chk.err; }
    const T0 = this.tcp(); const P0 = M.pos(T0), P1 = M.pos(Tv), P2 = M.pos(T2);
    const a = v3.sub(P1, P0), b = v3.sub(P2, P0), n = v3.cr(a, b), nn = v3.dot(n, n);
    if (nn < 1e-3 * v3.len(a) * v3.len(b)) throw ERR.circle();
    const c = v3.add(P0, v3.sc(v3.add(v3.sc(v3.cr(b, n), v3.dot(a, a)), v3.sc(v3.cr(n, a), v3.dot(b, b))), 1 / (2 * nn)));
    const u0 = v3.sub(P0, c), R = v3.len(u0), u = v3.sc(u0, 1 / R), w = v3.cr(v3.sc(n, 1 / Math.sqrt(nn)), u);
    const ang = P => { const d = v3.sub(P, c); let t = Math.atan2(v3.dot(d, w), v3.dot(d, u)); if (t < 0) t += 2 * Math.PI; return t; };
    const t1 = ang(P1), t2 = ang(P2); const tot = t1 < t2 ? t2 : t2 - 2 * Math.PI;
    const q0 = m2q(T0), q2 = m2q(T2);
    return this.pathMotion(s => { const t = tot * s; return q2m(slerp(q0, q2, s), v3.add(c, v3.add(v3.sc(u, R * Math.cos(t)), v3.sc(w, R * Math.sin(t))))); }, sp, R * Math.abs(tot), qAngle(q0, q2));
  }
  targetJoints(v) {
    if (isJoint(v)) { const bad = v.j.findIndex((x, i) => !inLim(i, x)); if (bad >= 0) throw ERR.range(bad + 1); return v.j.slice(); }
    const r = this.ikTcp(this.pose(v)); if (r.err) throw r.err; return r.j;
  }
  startMotion(mo) {
    if (this.dryRun) { this.motion = null; return; }
    this.motion = mo; this.changed();
  }
  // execute a motion statement (shared by programs and DO terminal cmd)
  doMotion(st) {
    const sp = this.takeSpeed();
    switch (st.op) {
      case 'move': { const v = this.ev(st.p); if (st.kind === 'J') return this.startMotion(this.jointMotion(this.targetJoints(v), sp)); if (isJoint(v)) this.targetJoints(v); return this.startMotion(this.linearTo(this.pose(v), sp)); }
      case 'home': { const n = st.n ? this.num(this.ev(st.n)) : 1; return this.startMotion(this.jointMotion((n === 2 && this.home2) ? this.home2 : this.home, sp)); }
      case 'appro': { const T = M.mul(this.pose(this.ev(st.p)), M.T(0, 0, -this.num(this.ev(st.d)))); return this.startMotion(st.kind === 'J' ? this.jointMotion(this.targetJoints({ T: true, m: T }), sp) : this.linearTo(T, sp)); }
      case 'depart': { const T = M.mul(this.tcp(), M.T(0, 0, -this.num(this.ev(st.d)))); return this.startMotion(st.kind === 'J' ? this.jointMotion(this.targetJoints({ T: true, m: T }), sp) : this.linearTo(T, sp)); }
      case 'draw': {
        const v = st.a.map(e => e ? this.num(this.ev(e)) : 0); while (v.length < 6) v.push(0);
        if (st.a[6]) { sp.s = { v: v[6], unit: '%' }; }
        const d = M.mul(M.mul(M.mul(M.T(v[0], v[1], v[2]), M.Rx(v[3])), M.Ry(v[4])), M.Rz(v[5]));
        const cur = this.tcp(); let T;
        if (st.tool) T = M.mul(cur, d);
        else { const R = M.mul(M.mul(M.Rx(v[3]), M.Ry(v[4])), M.Rz(v[5])); const p = M.pos(cur); T = M.mul(M.T(p[0] + v[0], p[1] + v[1], p[2] + v[2]), M.mul(R, [cur[0],cur[1],cur[2],0, cur[4],cur[5],cur[6],0, cur[8],cur[9],cur[10],0, 0,0,0,1])); }
        return this.startMotion(this.linearTo(T, sp));
      }
      case 'drive': {
        const jt = Math.round(this.num(this.ev(st.a[0]))), deg = this.num(this.ev(st.a[1]));
        if (jt < 1 || jt > 6) throw ERR.syntax('Joint number 1-6.');
        if (st.a[2]) sp.s = { v: this.num(this.ev(st.a[2])), unit: '%' };
        const t = this.j.slice(); t[jt - 1] += deg; if (!inLim(jt - 1, t[jt - 1])) throw ERR.range(jt);
        return this.startMotion(this.jointMotion(t, sp));
      }
      case 'align': {
        const cur = this.tcp(); const z = [cur[2], cur[6], cur[10]]; const ax = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
        const best = ax.reduce((b, a) => v3.dot(a, z) > v3.dot(b, z) ? a : b);
        const xo = [cur[0], cur[4], cur[8]]; let y = v3.cr(best, xo); if (v3.len(y) < 1e-6) y = v3.cr(best, [cur[1], cur[5], cur[9]]); y = v3.sc(y, 1 / v3.len(y)); const x = v3.cr(y, best);
        const T = [x[0], y[0], best[0], cur[3], x[1], y[1], best[1], cur[7], x[2], y[2], best[2], cur[11], 0, 0, 0, 1];
        return this.startMotion(this.jointMotion(this.targetJoints({ T: true, m: T }), sp));
      }
    }
  }

  // ---- per-frame update ----
  tick(dtReal) {
    const dt = dtReal * this.warp; this.time += dt;
    // delayed signals
    if (this.pendingSigs.length) { this.pendingSigs = this.pendingSigs.filter(p => { if (this.time >= p.at) { try { this.setSig(p.s, p.on); } catch (e) {} return false; } return true; }); }
    if (this._powerOff && !this.motion) this.setMotor(false);
    if (this.zeroing && !this.motion) { this.stepZeroing(); if (!this.zeroing && this._homeAfterZero) { this._homeAfterZero = false; this.motion = this.jointMotion(this.home, { s: { v: 30, unit: '%' }, a: 100, d: 100 }); } }
    if (this.motion) this.stepMotion(dt);
    if (this.jog) this.stepJog(dt);
    if (this.run && !this.run.held && !this.error) this.stepVM(dt);
  }
  stepMotion(dt) {
    const mo = this.motion; mo.t += dt;
    const s = this.sProfile(mo, mo.t);
    const n = mo.samples.length - 1, x = s * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
    const a = mo.samples[i], b = mo.samples[i + 1];
    this.j = a.map((v, k) => v + (b[k] - v) * f);
    this.emit('pose');
    if (mo.t >= mo.T) {
      this.j = mo.samples[n].slice(); this.motion = null;
      if (mo.failErr) { this.interruptMotion(); this.fail(mo.failErr, this.where()); }
      this.changed();
    }
  }

  // ---- jog ----
  jogStart(axis, dir) {
    try {
      if (this.mode !== 'TEACH') throw ERR.repJog();
      if (this.run && !this.run.held) throw ERR.running();
      this.canMove();
      if (this.motion) return;
      const c = this.jogCfg;
      if (c.speed === 1) { // inching: one step
        if (c.mode === 'JOINT') { const t = this.j.slice(); t[axis] += dir * c.stepDist; if (!inLim(axis, t[axis])) throw ERR.jog(axis + 1); this.startMotion(this.jointMotion(t, { s: { v: c.stepSpeed, unit: '%' }, a: 100, d: 100 })); }
        else { const T = this.jogTarget(axis, dir * c.stepDist); const r = this.ikTcp(T); if (r.err) throw r.err; this.startMotion(this.jointMotion(r.j, { s: { v: c.stepSpeed, unit: '%' }, a: 100, d: 100 })); }
        return;
      }
      this.jog = { axis, dir };
      this.changed();
    } catch (e) { this.fail(e); }
  }
  jogStop() { if (this.jog) { this.jog = null; this.changed(); } }
  jogTarget(axis, amt) {
    const cur = this.tcp(); const mode = this.jogCfg.mode;
    if (axis < 3) { const d = [0, 0, 0]; d[axis] = amt; return mode === 'TOOL' ? M.mul(cur, M.T(...d)) : M.mul(M.T(...d), cur); }
    const R = [M.Rx, M.Ry, M.Rz][axis - 3](amt);
    if (mode === 'TOOL') return M.mul(cur, R);
    const p = M.pos(cur); return M.mul(M.mul(M.mul(M.T(...p), R), M.T(-p[0], -p[1], -p[2])), cur);
  }
  stepJog(dt) {
    const { axis, dir } = this.jog; const c = this.jogCfg; const lvl = [0, 0, 1, 2, 3, 4][c.speed];
    const jv = [0, 2, 4, 8, 12][lvl], lv = [0, 5, 10, 30, 60][lvl];
    try {
      if (!this.motor) throw ERR.motor();
      if (c.mode === 'JOINT') {
        const t = this.j.slice(); t[axis] += dir * jv * dt;
        if (!inLim(axis, t[axis])) { t[axis] = Math.max(LIM[axis][0], Math.min(LIM[axis][1], t[axis])); this.j = t; this.emit('pose'); throw ERR.jog(axis + 1); }
        this.j = t;
      } else {
        const amt = axis < 3 ? dir * lv * dt : dir * jv * dt;
        const r = this.ikTcp(this.jogTarget(axis, amt));
        if (r.err) throw r.err;
        if (r.j.some((v, i) => Math.abs(v - this.j[i]) > 15)) throw ERR.path(r.j.findIndex((v, i) => Math.abs(v - this.j[i]) > 15) + 1);
        this.j = r.j;
      }
      this.emit('pose');
    } catch (e) { this.jog = null; this.fail(e); }
  }

  // ---- teaching ----
  here(name, joint) {
    name = name.toLowerCase();
    if (joint && !name.startsWith('#')) name = '#' + name;
    this.vars[name] = joint || name.startsWith('#') ? { J: true, j: this.j.slice() } : { T: true, m: this.tcp() };
    this.log('Point ' + name + ' taught.', 'sys'); this.emit('vars'); this.changed();
  }

  // ---- programs ----
  upload(name) {
    const p = this.programs[name]; const c = compile(p.src);
    p.errors = c.errors;
    if (!c.errors.length) { p.code = c.code; p.upSrc = p.src; }
    return c.errors;
  }
  where() { if (!this.run) return ''; const f = this.run.stack[this.run.stack.length - 1]; if (!f) return ''; const ins = this.programs[f.prog]?.code?.[Math.max(0, f.pc - 1)]; return 'Program: ' + f.prog + '  Step: ' + (this.run.lastLine || (ins ? ins.line : '?')); }
  execute(name, cycles = 1, startLine = 0) {
    try {
      if (this.run && !this.run.held) throw ERR.running();
      name = (name || this.prime || '').toLowerCase();
      if (!name) throw ERR.noPrime();
      if (!this.programs[name]) throw ERR.noProg(name);
      if (!this.programs[name].code) throw ERR.notUp(name);
      this.canMove();
      this.prime = name;
      let pc0 = 0; if (startLine > 1) { const code = this.programs[name].code; pc0 = code.findIndex(c => c.line >= startLine); if (pc0 < 0) pc0 = code.length; } // start od wybranej linii (pendant)
      this.run = { root: name, stack: [{ prog: name, pc: pc0, slots: {} }], cycles, held: false, wait: null, c1: null, lastLine: 0, paused: false };
      this.speed = { v: 100, unit: '%' }; this.nextSpeed = null; this.accel = this.decel = 100; this.toolM = null;
      this.log('Program ' + name + ' started.' + (this.mode === 'TEACH' ? ' (TEACH: speed limited)' : ''), 'sys');
      this.changed();
    } catch (e) { this.fail(e); }
  }
  cycleStart() {
    if (this.run && this.run.held) {
      try { if (this.error) throw ERR.inErr(); this.canMove(); this.run.held = false; this.run.paused = false; this.log('Program resumed.', 'sys'); this.changed(); } catch (e) { this.fail(e); }
      return;
    }
    this.execute(this.prime, this.repCont ? Infinity : 1);
  }
  hold() { if (this.run && !this.run.held) { this.run.held = true; this.interruptMotion(); this.log('HOLD. Press CYCLE START to continue.', 'sys'); this.changed(); } }
  abort() { if (this.run) { this.run = null; this.motion = null; this.log('Program aborted.', 'sys'); this.changed(); } }
  stepNext(name, line) { // step-once / check forward (pendant: GO/CHECK wykonuje wybraną linię)
    if (this.run && this.run.held && !this.error) { this.run.held = false; this.run.single = true; this.changed(); return; }
    if (!this.run) { this.execute(name || this.prime, 1, line || 0); if (this.run) this.run.single = true; }
  }
  stepVM(dt) {
    const r = this.run; let budget = 5000;
    while (budget-- > 0 && this.run === r && !r.held && !this.error) {
      if (r.wait) {
        const w = r.wait;
        if (w.t === 'motion') { if (this.motion) return; }
        else if (w.t === 'time') { w.left -= dt; dt = 0; if (w.left > 0) return; }
        else if (w.t === 'sig') { try { if (!w.list.every(s => s < 0 ? !this.sig(-s) : this.sig(s))) return; } catch (e) { return this.fail(e, this.where()); } }
        r.wait = null;
        if (r.single || this.stepOnce) { r.held = true; r.single = false; this.changed(); return; }
      }
      const f = r.stack[r.stack.length - 1];
      const prog = this.programs[f.prog];
      const ins = prog.code[f.pc];
      if (!ins) { this.finishFrame(); continue; }
      r.lastLine = ins.line; r.lastProg = f.prog;
      const pcBefore = f.pc;
      try { this.exec(ins, f); }
      catch (e) { f.pc = pcBefore; return this.fail(e, this.where()); }
      if (this.run !== r) return;
      if (!r.wait && (r.single || this.stepOnce) && !['jz', 'jmp', 'forinit', 'fortest', 'forinc', 'caseinit', 'casetest'].includes(ins.op)) { r.held = true; r.single = false; this.changed(); return; }
    }
  }
  finishFrame() {
    const r = this.run; r.stack.pop();
    if (r.stack.length) return;
    r.cycles--;
    if (r.cycles > 0 && !this.error) { r.stack.push({ prog: r.root, pc: 0, slots: {} }); this.emit('cycle'); return; }
    this.log('Program completed. (' + (r.root === '__tmp' ? 'motion command' : r.root) + ')', 'sys'); this.run = null; this.changed();
  }
  exec(ins, f) {
    const r = this.run; f.pc++;
    const W = (t, o = {}) => { r.wait = { t, ...o }; };
    switch (ins.op) {
      case 'jz': if (!this.num(this.ev(ins.c))) f.pc = ins.to; return;
      case 'jmp': f.pc = ins.to; return;
      case 'goto': f.pc = ins.to; return;
      case 'ifgoto': if (this.num(this.ev(ins.c))) f.pc = ins.to; return;
      case 'forinit': { this.assign(ins.v, this.num(this.ev(ins.a))); f.slots[ins.slot] = { b: this.num(this.ev(ins.b)), st: this.num(this.ev(ins.st)) }; return; }
      case 'fortest': { const s = f.slots[ins.slot], v = this.num(this.getVar(ins.v)); if (s.st >= 0 ? v > s.b : v < s.b) f.pc = ins.to; return; }
      case 'forinc': { const s = f.slots[ins.slot]; this.assign(ins.v, this.num(this.getVar(ins.v)) + s.st); return; }
      case 'caseinit': f.slots[ins.slot] = this.ev(ins.e); return;
      case 'casetest': { const x = f.slots[ins.slot]; if (!ins.a.some(e => this.ev(e) === x)) f.pc = ins.to; return; }
      case 'assign': this.assign(ins.target, this.ev(ins.e)); return;
      case 'point': { let v = this.ev(ins.e); if (ins.target.name.startsWith('#')) { if (isPose(v)) { const k = this.ikTcp(v.m); if (k.err) throw k.err; v = { J: true, j: k.j }; } } else if (isJoint(v)) v = { T: true, m: this.tcp(v.j) }; if (!isPose(v) && !isJoint(v)) throw ERR.type('pose expected');
        if (ins.q && /^[XYZOAT]+$/.test(ins.q) && !ins.target.name.startsWith('#')) { // POINT/OAT a = b: z b tylko podane składowe
          const old = this.vars[ins.target.name]; if (!old || !isPose(old)) throw ERR.undef(ins.target.name);
          const o = M.toXYZOAT(old.m), n = M.toXYZOAT(this.pose(v)); 'XYZOAT'.split('').forEach((c, i) => { if (ins.q.includes(c)) o[i] = n[i]; });
          v = { T: true, m: M.fromXYZOAT(o) };
        }
        this.assign(ins.target, v); return; }
      case 'here': { const k = this.key(ins.target); this.vars[k] = k.startsWith('#') ? { J: true, j: this.j.slice() } : { T: true, m: this.tcp() }; this.emit('vars'); return; }
      case 'decompose': { const v = this.ev(ins.e); const vals = isJoint(v) ? v.j : M.toXYZOAT(this.pose(v)); const base = ins.target.idx ? Math.round(this.num(this.ev(ins.target.idx))) : 0; vals.forEach((x, i) => { this.vars[ins.target.name + '[' + (base + i) + ']'] = x; }); this.emit('vars'); return; }
      case 'print': { this.log(ins.a.map(e => { if (e.k === 'fmt') return ''; const v = this.ev(e); if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(3); if (isPose(v)) return M.toXYZOAT(v.m).map(x => x.toFixed(3)).join(', '); if (isJoint(v)) return v.j.map(x => x.toFixed(3)).join(', '); return String(v); }).join(''), 'out'); return; }
      case 'speed': { const v = { v: this.num(this.ev(ins.v)), unit: ins.unit }; if (ins.always) { this.speed = v; this.nextSpeed = null; } else this.nextSpeed = v; return; }
      case 'accel': case 'decel': { const v = this.num(this.ev(ins.v)); if (ins.always) this[ins.op] = v; else this[ins.op === 'accel' ? 'nextAccel' : 'nextDecel'] = v; return; }
      case 'accuracy': case 'base': return;
      case 'tool': { if (!ins.p) { this.toolM = null; this.toolNo = 0; } else { const v = this.ev(ins.p); if (typeof v === 'number') { if (![0,1,2,3].includes(v)) throw ERR.syntax('TOOL 1-3'); this.toolNo = v; this.toolM = null; } else this.toolM = this.pose(v); } this.changed(); return; }
      case 'signal': this.signal(ins.a.map(e => this.num(this.ev(e)))); return;
      case 'pulse': { const s = this.num(this.ev(ins.a[0])), t = ins.a[1] ? this.num(this.ev(ins.a[1])) : 0.2; this.setSig(s, true); this.pendingSigs.push({ s, on: false, at: this.time + t }); return; }
      case 'dlysig': { const s = this.num(this.ev(ins.a[0])), t = this.num(this.ev(ins.a[1])); this.sig(Math.abs(s)); this.pendingSigs.push({ s: Math.abs(s), on: s > 0, at: this.time + t }); return; }
      case 'hand': if (this.gripOpenSig) { this.setSig(ins.close ? this.gripOpenSig : this.gripSig, false); this.setSig(ins.close ? this.gripSig : this.gripOpenSig, true); } else this.setSig(this.gripSig, ins.close); return;
      case 'swait': { const list = ins.a.map(e => this.num(this.ev(e))); list.forEach(s => this.sig(Math.abs(s))); W('sig', { list }); return; }
      case 'twait': W('time', { left: Math.max(0, this.num(this.ev(ins.t))) }); return;
      case 'bits': { const s = this.num(this.ev(ins.s)), n = this.num(this.ev(ins.n)), v = this.num(this.ev(ins.e)); for (let i = 0; i < n; i++) this.setSig(s + i, !!(v & (1 << i))); return; }
      case 'timer': this.timers[this.num(this.ev(ins.n))] = this.time - this.num(this.ev(ins.e)); return;
      case 'call': { if (!this.programs[ins.name]) throw ERR.noProg(ins.name); if (!this.programs[ins.name].code) throw ERR.notUp(ins.name); if (r.stack.length > 20) throw new ASErr('P1024', 'Too many nested CALLs.'); r.stack.push({ prog: ins.name, pc: 0, slots: {} }); return; }
      case 'ret': f.pc--; this.finishFrame(); return;
      case 'halt': this.log('Program halted. (' + f.prog + ' step ' + ins.line + ')', 'sys'); this.run = null; this.changed(); return;
      case 'pause': r.held = true; this.log('PAUSE. Press CYCLE START to continue.', 'sys'); this.changed(); return;
      case 'c1': { const v = this.ev(ins.p); r.c1 = this.pose(v); return; }
      case 'c2': { if (!r.c1) throw ERR.c2(); this.canMove(); const v = this.pose(this.ev(ins.p)); const via = r.c1; r.c1 = null; r.motionPc = f.pc - 1; this.startMotion(this.circleTo(via, v, this.takeSpeed())); W('motion'); return; }
      case 'move': case 'home': case 'appro': case 'depart': case 'draw': case 'jump': case 'drive': case 'align':
        this.canMove();
        if (r.c1) throw ERR.c2();
        r.motionPc = f.pc - 1;
        if (ins.op === 'jump') { // depart up, travel above target, descend
          const h = this.num(this.ev(ins.h)), tgt = this.pose(this.ev(ins.p));
          const sp = this.takeSpeed();
          if (!r.jumpStage) r.jumpStage = 0;
          const stage = r.jumpStage;
          if (stage === 0) { this.startMotion(this.linearTo(M.mul(this.tcp(), M.T(0, 0, -h)), sp)); }
          else if (stage === 1) { this.startMotion(this.linearTo(M.mul(tgt, M.T(0, 0, -h)), sp)); }
          else { this.startMotion(this.linearTo(tgt, sp)); }
          r.jumpStage = stage + 1;
          if (r.jumpStage < 3) f.pc--; else r.jumpStage = 0;
          if (stage < 2) this.nextSpeed = sp.s;
          W('motion'); return;
        }
        this.doMotion(ins); W('motion'); return;
      case 'nop': return;
    }
    throw ERR.unknown(ins.op);
  }

  // ---- monitor (terminal) commands ----
  terminal(line) {
    const s = stripComment(line).trim(); if (!s) return;
    this.log('>' + s, 'cmd');
    const up = s.toUpperCase(); const w = up.split(/\s+/)[0]; const arg = s.slice(w.length).trim();
    try {
      switch (w) {
        case 'HELP': this.log('Commands: DO <instr>, EXECUTE [prog[,cycles]], PRIME prog, STEP, CONTINUE, HOLD, STOP/ABORT, ERESET, ZPOWER ON|OFF, ZZERO, MZH (motor on + zeroing + home), SPEED n (monitor %), HERE p, POINT p = ..., PRINT expr, WHERE, DIRECTORY, LIST /L, LIST /R, TEACH, REPEAT, CPUTEMP, FREE, CLS', 'out'); return;
        case 'DO': { const st = parseStmt(arg); if (['move', 'home', 'appro', 'depart', 'draw', 'drive', 'align'].includes(st.op)) { if (this.mode !== 'REPEAT') throw ERR.teachRun(); if (this.run && !this.run.held) throw ERR.running(); this.canMove(); this.doMotion(st); } else { const tmp = { stack: [], held: false }; const c = compile(arg); if (c.errors.length) throw c.errors[0].err; this.exec(c.code[0], { pc: 0, slots: {}, prog: '(DO)' }); } return; }
        case 'EXECUTE': case 'EX': { const [p, c] = arg.split(','); this.execute(p ? p.trim() : this.prime, c ? (parseInt(c) < 0 ? Infinity : parseInt(c)) : 1); return; }
        case 'PRIME': this.prime = arg.toLowerCase(); this.log('Program ' + this.prime + ' selected.', 'out'); this.changed(); return;
        case 'STEP': case 'STPNEXT': this.stepNext(); return;
        case 'CONTINUE': case 'RUN': this.cycleStart(); return;
        case 'HOLD': case 'HALT': this.hold(); return;
        case 'STOP': case 'ABORT': case 'KILL': this.abort(); return;
        case 'ERESET': this.reset(); return;
        case 'ZPOWER': this.setMotor(/ON/.test(up)); return;
        case 'ZZERO': this.zero(); return;
        case 'MZH': this.zero(); this._homeAfterZero = true; return;
        case 'TEACH': this.setMode('TEACH'); return;
        case 'REPEAT': this.setMode('REPEAT'); return;
        case 'SPEED': { const v = parseFloat(arg); if (!(v > 0 && v <= 100)) throw ERR.syntax('SPEED 1-100'); this.monitor = v; this.log('Monitor speed ' + v + '%', 'out'); this.changed(); return; }
        case 'REP_ONCE': this.repCont = !/ON/.test(up); this.changed(); return;
        case 'STP_ONCE': this.stepOnce = /ON/.test(up); this.changed(); return;
        case 'HERE': this.here(arg); return;
        case 'WHERE': { const t = M.toXYZOAT(this.tcp()); const p = a => a.map(v => v.toFixed(3).padStart(10)).join(''); this.log('       JT1       JT2       JT3       JT4       JT5       JT6\n' + p(this.j) + '\n     X[mm]     Y[mm]     Z[mm]     O[deg]    A[deg]    T[deg]\n' + p(t), 'out'); return; }
        case 'DIRECTORY': case 'DIR': this.log(Object.keys(this.programs).map(n => n + (this.programs[n].code ? '' : '  (not uploaded)')).join('\n') || '(no programs)', 'out'); return;
        case 'LIST': {
          const out = [];
          for (const [k, v] of Object.entries(this.vars)) { if (/\/L|\/J/i.test(arg) && (isPose(v) || isJoint(v))) out.push(k.padEnd(14) + (isPose(v) ? M.toXYZOAT(v.m) : v.j).map(x => x.toFixed(3).padStart(10)).join('')); else if (/\/R/i.test(arg) && typeof v === 'number') out.push(k + ' = ' + v); else if (/\/S/i.test(arg) && typeof v === 'string') out.push(k + ' = "' + v + '"'); }
          this.log(out.join('\n') || '(none)', 'out'); return;
        }
        case 'CPUTEMP': this.log('CPU temperature: 41.0 C (simulated)', 'out'); return;
        case 'FREE': this.log('Free memory: 87% (simulated)', 'out'); return;
        case 'CLS': this.emit('cls'); return;
        case 'Z_USER': case 'Z_OUTSOURCE': case 'Z_INPULL': this.log('OK', 'out'); return;
      }
      const st = parseStmt(s);
      if (['move', 'home', 'appro', 'depart', 'draw', 'drive', 'align', 'jump', 'c1', 'c2'].includes(st.op)) throw new ASErr('P1025', 'Motion instructions need DO, e.g.  DO LMOVE p1');
      if (['assign', 'point', 'here', 'print', 'signal', 'tool', 'decompose', 'speed', 'pulse', 'bits', 'timer', 'hand'].includes(st.op)) { if (st.op === 'speed') { this.monitor = Math.min(100, this.num(this.ev(st.v))); this.changed(); return; } this.exec(st, { pc: 0, slots: {}, prog: '(terminal)' }); this.changed(); return; }
      throw ERR.unknown(w);
    } catch (e) { this.fail(e); }
  }

  // ---- persistence ----
  serialize() {
    const vars = {}; for (const [k, v] of Object.entries(this.vars)) vars[k] = isPose(v) ? { T: M.toXYZOAT(v.m) } : isJoint(v) ? { J: v.j } : v;
    const programs = {}; for (const [k, p] of Object.entries(this.programs)) programs[k] = { src: p.src, upSrc: p.code ? p.upSrc : null };
    return { v: 1, vars, programs, home: this.home, tools: this.tools, toolNo: this.toolNo, prime: this.prime, j: this.j, gripSig: this.gripSig, gripOpenSig: this.gripOpenSig };
  }
  load(d) {
    if (!d || d.v !== 1) return false;
    this.vars = {}; for (const [k, v] of Object.entries(d.vars || {})) this.vars[k] = v && v.T ? { T: true, m: M.fromXYZOAT(v.T) } : v && v.J ? { J: true, j: v.J } : v;
    this.programs = {}; for (const [k, p] of Object.entries(d.programs || {})) { this.programs[k] = { src: p.src }; if (p.upSrc != null) { const c = compile(p.upSrc); if (!c.errors.length) { this.programs[k].code = c.code; this.programs[k].upSrc = p.upSrc; } } }
    if (d.home) this.home = d.home; if (d.tools) this.tools = d.tools; if (d.toolNo != null) this.toolNo = d.toolNo; this.prime = d.prime || null; if (d.j) this.j = d.j; if (d.gripSig) this.gripSig = d.gripSig; this.gripOpenSig = d.gripOpenSig || 0;
    return true;
  }
}
if (typeof module !== 'undefined') module.exports = { Sim };
