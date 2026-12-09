{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const f3 = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);
const sim = new Sim();
window.sim = sim;
const STORE = 'astrener.v1';

// ---------- extra controller helpers ----------
Sim.prototype.goHome = function () {
  try { if (this.run && !this.run.held) throw ERR.running(); this.canMove(); this.startMotion(this.jointMotion(this.home, { s: { v: 100, unit: '%' }, a: 100, d: 100 })); }
  catch (e) { this.fail(e); }
};
Sim.prototype.runTemp = function (src) {
  try {
    if (this.run && !this.run.held) throw ERR.running();
    const c = compile(src); if (c.errors.length) throw c.errors[0].err;
    this.programs.__tmp = { src, upSrc: src, code: c.code };
    const prev = this.prime; this.execute('__tmp', 1); this.prime = prev;
  } catch (e) { this.fail(e); }
};
const userProgs = () => Object.keys(sim.programs).filter(n => !n.startsWith('__'));

// ---------- example project (sample content) ----------
function loadExample() {
  sim.programs = {
    main: { src: `; Przykład (do nauki): przełożenie 4 kostek do palety 2x2
; p0 = pierwsza kostka, p6 = pierwsze miejsce na palecie
SPEED 60 ALWAYS
CALL open_clamp
HOME
FOR i = 0 TO 3
  POINT pick = SHIFT(p0 BY i*40, 0, 0)
  POINT place = SHIFT(p6 BY (i MOD 2)*40, INT(i/2)*40, 0)
  LAPPRO pick, 50
  SPEED 30 MM/S
  LMOVE pick
  CALL close_clamp
  LDEPART 50
  LAPPRO place, 50
  SPEED 30 MM/S
  LMOVE place
  CALL open_clamp
  LDEPART 50
END
HOME
PRINT "Gotowe, przelozono ", i, " kostki"
` },
    open_clamp: { src: `SIGNAL -1\nTWAIT 0.5\n` },
    close_clamp: { src: `SIGNAL 1\nTWAIT 0.5\n` },
    okrag: { src: `; Ruch kołowy: C1MOVE (punkt pośredni) + C2MOVE (punkt końcowy)
SPEED 40 ALWAYS
JMOVE c_start
C1MOVE c_mid
C2MOVE c_end
LMOVE c_start
HOME
` },
  };
  sim.vars = {
    p0: { T: true, m: M.fromXYZOAT([260, -150, 12.5, 0, 180, 0]) },
    p6: { T: true, m: M.fromXYZOAT([250, 130, 12.5, 0, 180, 0]) },
    c_start: { T: true, m: M.fromXYZOAT([300, -80, 120, 0, 180, 0]) },
    c_mid: { T: true, m: M.fromXYZOAT([380, 0, 120, 0, 180, 0]) },
    c_end: { T: true, m: M.fromXYZOAT([300, 80, 120, 0, 180, 0]) },
  };
  sim.home = [0, 0, 90, 0, 90, 0]; sim.j = sim.home.slice(); sim.prime = 'main';
  sim.tools = { 1: [0, 0, 55, 0, 0, 0], 2: [0, 0, 0, 0, 0, 0], 3: [0, 0, 0, 0, 0, 0] }; sim.toolNo = 1;
  selProg = 'main';
}
let selProg = null;
let saved = null; try { saved = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
if (!(saved && sim.load(saved) && userProgs().length)) loadExample();
selProg = selProg || sim.prime || userProgs()[0];
sim.j = sim.home.slice();
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(sim.serialize())); } catch (e) {} }, 600); };
const _ser = sim.serialize.bind(sim);
sim.serialize = () => { const d = _ser(); delete d.programs.__tmp; return d; };

// ---------- dialog (alert/prompt/confirm are blocked) ----------
const dlg = document.createElement('div');
dlg.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.35);display:none;place-items:center;z-index:50';
dlg.innerHTML = '<div style="background:var(--pn2);border:1px solid var(--ln);border-radius:8px;padding:16px;width:min(460px,92vw);box-shadow:0 10px 30px rgba(0,0,0,.3)"><div id="dq" style="font-weight:600;margin-bottom:8px"></div><input id="di" style="width:100%;margin-bottom:10px"><textarea id="dt" style="width:100%;height:220px;font:12px var(--mono);margin-bottom:10px;display:none"></textarea><div style="display:flex;gap:8px;justify-content:flex-end"><button id="dc">Anuluj</button><button id="dok" class="pri">OK</button></div></div>';
document.body.appendChild(dlg);
function ask(q, def = '', opt = {}) {
  return new Promise(res => {
    $('dq').textContent = q; const i = $('di'), t = $('dt');
    i.style.display = opt.noInput || opt.text ? 'none' : ''; t.style.display = opt.text ? '' : 'none';
    i.value = def; t.value = opt.text || ''; $('dc').style.display = opt.noCancel ? 'none' : '';
    dlg.style.display = 'grid'; (opt.text ? t : i).focus(); if (!opt.noInput && !opt.text) i.select();
    const done = v => { dlg.style.display = 'none'; $('dok').onclick = $('dc').onclick = i.onkeydown = null; res(v); };
    $('dok').onclick = () => done(opt.noInput || opt.text ? true : i.value.trim());
    $('dc').onclick = () => done(null);
    i.onkeydown = e => { if (e.key === 'Enter') $('dok').click(); if (e.key === 'Escape') done(null); };
  });
}

// ---------- tabs ----------
let curTab = 'programs'; try { curTab = localStorage.getItem('astrener.tab') || 'programs'; } catch (e) {}
function showTab(t) {
  curTab = t;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('act', p.id === 'p-' + t));
  try { localStorage.setItem('astrener.tab', t); } catch (e) {}
  refresh();
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.t); };

// ---------- terminal ----------
const tout = $('tout'); const hist = []; let hi = 0;
sim.on('log', (s, cls) => { const d = document.createElement('div'); d.className = cls || 'out'; d.textContent = s; tout.appendChild(d); while (tout.childNodes.length > 600) tout.removeChild(tout.firstChild); tout.scrollTop = tout.scrollHeight; });
sim.on('cls', () => { tout.textContent = ''; });
$('tcls').onclick = () => { tout.textContent = ''; };
$('tin').onkeydown = e => {
  if (e.key === 'Enter') { const v = e.target.value; if (v.trim()) { hist.push(v); hi = hist.length; sim.terminal(v); } e.target.value = ''; }
  else if (e.key === 'ArrowUp') { if (hi > 0) e.target.value = hist[--hi]; e.preventDefault(); }
  else if (e.key === 'ArrowDown') { if (hi < hist.length - 1) e.target.value = hist[++hi]; else { hi = hist.length; e.target.value = ''; } e.preventDefault(); }
};

// ---------- control tab ----------
$('c-motor').onclick = () => sim.setMotor(!sim.motor);
$('c-mode').onclick = () => sim.setMode(sim.mode === 'TEACH' ? 'REPEAT' : 'TEACH');
$('c-hold').onclick = () => sim.hold();
$('c-reset').onclick = () => sim.reset();
$('c-home').onclick = () => sim.goHome();
$('c-zero').onclick = () => sim.zero();
$('c-dry').onclick = $('g-dry').onclick = () => { sim.dryRun = !sim.dryRun; sim.log('DryRun ' + (sim.dryRun ? 'ON (bez ruchu robota)' : 'OFF'), 'sys'); sim.changed(); };
$('c-estop').onclick = $('pd-estop').onclick = () => sim.setEstop(!sim.estop);
$('kininfo').textContent = `podstawa ${KIN.D1} mm, ramię ${KIN.L2} mm, przedramię ${KIN.L3} mm, nadgarstek→kołnierz ${KIN.L6} mm (szacunkowo)`;
$('s-warp').onchange = e => { sim.warp = +e.target.value; };
$('s-grip').value = sim.gripSig; $('s-grip').onchange = e => { sim.gripSig = Math.max(1, Math.min(64, +e.target.value || 1)); save(); };
function copyText(txt, name) {
  const fallback = () => ask('Skopiuj ręcznie (Ctrl+C):', '', { text: txt, noCancel: true });
  try { navigator.clipboard.writeText(txt).then(() => sim.log('Skopiowano do schowka.', 'sys'), fallback); } catch (e) { fallback(); }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); a.download = name; a.click(); } catch (e) {}
}
$('s-export').onclick = () => { const d = { ...sim }; copyText(exportAS({ programs: Object.fromEntries(userProgs().map(n => [n, sim.programs[n]])), vars: sim.vars }), 'projekt.as'); };
const fin = document.createElement('input'); fin.type = 'file'; fin.accept = '.as,.pg,.txt,.AS,.PG'; fin.style.display = 'none'; document.body.appendChild(fin);
$('s-import').onclick = $('g-imp').onclick = () => fin.click();
fin.onchange = async () => {
  const f = fin.files[0]; if (!f) return; const txt = await f.text();
  const base = f.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^[^a-z]/, 'p');
  const r = importAS(txt, base);
  for (const [n, s] of Object.entries(r.programs)) { sim.programs[n] = { src: s }; selProg = n; }
  Object.assign(sim.vars, r.vars);
  sim.log('Wczytano: ' + Object.keys(r.programs).length + ' programów, ' + Object.keys(r.vars).length + ' zmiennych/punktów z ' + f.name, 'sys');
  fin.value = ''; sim.emit('vars'); loadEditor(); sim.changed();
};
$('s-cubes').onclick = () => resetCubes();
$('s-example').onclick = async () => { if (await ask('Zastąpić obecny projekt przykładowym? Twoje programy i punkty zostaną usunięte.', '', { noInput: true })) { sim.abort(); loadExample(); resetCubes(); loadEditor(); sim.emit('vars'); sim.changed(); } };

// ---------- status ----------
const LAMPS = ['Connected', 'Zeroed', 'Error', 'Ready', 'Motors', 'EMERGENCY STOP', 'SAFETY FENCE', 'Cycle', 'Hold', 'Home', 'DryRun', 'EXT_IT'];
$('lamps').innerHTML = LAMPS.map(l => `<span class="lamp" data-l="${l}">${l}</span>`).join('');
function lamps() {
  const r = sim.run;
  const st = { Connected: 'g', Zeroed: sim.zeroed ? 'g' : 'r', Error: sim.error ? 'r' : '', Ready: sim.zeroed && sim.motor && !sim.error && !sim.estop ? 'g' : '', Motors: sim.motor ? 'y' : '', 'EMERGENCY STOP': sim.estop ? 'r' : '', 'SAFETY FENCE': '', Cycle: r && !r.held ? 'y' : '', Hold: r && r.held ? 'y' : '', Home: sim.isHome() ? 'y' : '', DryRun: sim.dryRun ? 'y' : '', EXT_IT: '' };
  document.querySelectorAll('.lamp').forEach(e => e.className = 'lamp ' + (st[e.dataset.l] || ''));
  const mc = $('modechip'); mc.textContent = sim.mode; mc.classList.toggle('rep', sim.mode === 'REPEAT');
}

// ---------- error bar ----------
$('errreset').onclick = () => sim.reset();
function errbar() { const e = sim.error; $('errbar').classList.toggle('show', !!e); if (e) $('errtxt').textContent = `(${e.code}) ${e.msg}${e.where ? '   ' + e.where : ''}`; }

// ---------- JOG tab ----------
const AX = { JOINT: ['JT1', 'JT2', 'JT3', 'JT4', 'JT5', 'JT6'], BASE: ['X', 'Y', 'Z', 'RX', 'RY', 'RZ'], TOOL: ['x', 'y', 'z', 'rx', 'ry', 'rz'] };
function buildJogRows() {
  const n = AX[sim.jogCfg.mode];
  const pv = sim.jogCfg.mode === 'JOINT' ? n : ['X', 'Y', 'Z', 'O', 'A', 'T'];
  $('j-rows').innerHTML = n.map((l, i) => `<div class="jr"><button data-a="${i}" data-d="-1" aria-label="${l} minus">▼−</button><div class="lab"><b>${l}</b><span id="jv${i}"></span>${i > 2 && pv !== n ? ' <span class="mut">(' + pv[i] + ')</span>' : ''}</div><button data-a="${i}" data-d="1" aria-label="${l} plus">▲+</button></div>`).join('');
  buildPendantJog();
}
function bindHold(root, before) {
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    if (before && !before()) return;
    try { b.setPointerCapture(e.pointerId); } catch (_) {} b.classList.add("held");
    sim.jogStart(+b.dataset.a, +b.dataset.d);
    const up = () => { b.classList.remove('held'); sim.jogStop(); b.removeEventListener('pointerup', up); b.removeEventListener('pointercancel', up); b.removeEventListener('lostpointercapture', up); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  });
}
bindHold($('j-rows'));
$('j-mode').onclick = e => { const b = e.target.closest('button'); if (!b) return; sim.jogCfg.mode = b.dataset.m; buildJogRows(); refresh(); };
$('j-speed').onclick = e => { const b = e.target.closest('button'); if (!b) return; sim.jogCfg.speed = +b.dataset.s; refresh(); };
$('j-sd').onchange = e => sim.jogCfg.stepDist = Math.max(0.01, +e.target.value || 1);
$('j-ss').onchange = e => sim.jogCfg.stepSpeed = Math.max(1, Math.min(100, +e.target.value || 10));
let ptType = 'T';
$('j-ptype').onclick = e => { const b = e.target.closest('button'); if (!b) return; ptType = b.dataset.p; refresh(); };
function teachPoint(name, joint) {
  name = (name || '').trim().toLowerCase();
  if (!/^#?[a-z_][a-z0-9_.]*$/.test(name)) { sim.log('Podaj poprawną nazwę punktu (np. p1).', 'warn'); return; }
  if (!sim.zeroed) { sim.fail(ERR.zero()); return; }
  sim.here(name.replace(/^#/, joint || name.startsWith('#') ? '#' : ''), joint); save();
}
$('j-teach').onclick = () => teachPoint($('j-pname').value, ptType === 'J');
$('j-exec').onclick = () => {
  const c = $('j-cmd').value, p = $('j-target').value, d = +$('j-dist').value || 0;
  if (!p) return sim.log('Brak punktów. Najpierw naucz punkt (Teach).', 'warn');
  const line = c === 'LMOVE' || c === 'JMOVE' ? `${c} ${p}` : `${c} ${p}, ${d}`;
  sim.runTemp(`SPEED ${sim.jogCfg.stepSpeed} ALWAYS\n${line}\n`);
};

// ---------- programs tab ----------
const src = $('src'), hl = $('hl'), gut = $('gut'), curl = $('curl');
const KM = new Set([...MOTION, 'SPEED', 'ACCEL', 'DECEL', 'ACCURACY', 'TOOL', 'BASE']);
const KC = new Set(['IF', 'THEN', 'ELSE', 'END', 'FOR', 'TO', 'STEP', 'WHILE', 'DO', 'UNTIL', 'CASE', 'OF', 'VALUE', 'ANY', 'GOTO', 'CALL', 'RETURN', 'HALT', 'STOP', 'PAUSE']);
const KO = new Set(['SIGNAL', 'PULSE', 'DLYSIG', 'SWAIT', 'TWAIT', 'OPENI', 'CLOSEI', 'OPEN', 'CLOSE', 'BITS', 'POINT', 'HERE', 'DECOMPOSE', 'PRINT', 'TYPE', 'TIMER', 'ALWAYS', 'MM', 'BY', 'AND', 'OR', 'NOT', 'MOD', 'XOR', 'NULL', 'TRUE', 'FALSE', 'ON', 'OFF']);
const KF = new Set(['SHIFT', 'TRANS', '#PPOINT', 'DX', 'DY', 'DZ', 'DISTANCE', 'INRANGE', 'SIG', 'SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN', 'ATAN2', 'SQRT', 'ABS', 'INT', 'MAX', 'MIN', 'VAL', '$ENCODE', 'LEN', 'RX', 'RY', 'RZ', 'SIGN', 'RANDOM']);
function highlight(text) {
  return text.split('\n').map(line => {
    let q = false, ci = -1; for (let i = 0; i < line.length; i++) { if (line[i] === '"') q = !q; if (line[i] === ';' && !q) { ci = i; break; } }
    const code = ci >= 0 ? line.slice(0, ci) : line, com = ci >= 0 ? line.slice(ci) : '';
    let out = code.replace(/("[^"]*"?)|(\b\d+\.?\d*\b)|([$#]?[A-Za-z_][\w.]*)|([^"\w$#]+)/g, (m, s, n, id, o) => {
      if (s) return `<span class="k-s">${esc(s)}</span>`;
      if (n) return `<span class="k-n">${n}</span>`;
      if (id) { const u = id.toUpperCase(); const c = KM.has(u) ? 'k-m' : KC.has(u) ? 'k-c' : KO.has(u) ? 'k-o' : KF.has(u) ? 'k-f' : ''; return c ? `<span class="${c}">${esc(id)}</span>` : esc(id); }
      return esc(m);
    });
    return out + (com ? `<span class="k-r">${esc(com)}</span>` : '');
  }).join('\n') + '\n ';
}
let errLines = new Set();
function renderEditor() {
  hl.innerHTML = highlight(src.value);
  const n = src.value.split('\n').length;
  gut.innerHTML = Array.from({ length: n }, (_, i) => errLines.has(i + 1) ? `<span class="e">${i + 1}</span>` : String(i + 1)).join('\n') + '\n ';
  syncScroll();
}
function syncScroll() { hl.scrollTop = src.scrollTop; hl.scrollLeft = src.scrollLeft; gut.scrollTop = src.scrollTop; curLine(); }
src.addEventListener('scroll', syncScroll);
src.addEventListener('input', () => { if (!selProg) return; sim.programs[selProg].src = src.value; errLines.clear(); renderEditor(); progList(); save(); });
src.addEventListener('keydown', e => {
  if (e.key === 'Tab') { e.preventDefault(); const s = src.selectionStart; src.setRangeText('  ', s, src.selectionEnd, 'end'); src.dispatchEvent(new Event('input')); }
  if (e.key === 'Enter') { const s = src.selectionStart; const ls = src.value.lastIndexOf('\n', s - 1) + 1; const ind = /^\s*/.exec(src.value.slice(ls, s))[0]; if (ind) { e.preventDefault(); src.setRangeText('\n' + ind, s, src.selectionEnd, 'end'); src.dispatchEvent(new Event('input')); } }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); $('g-up').click(); }
});
function loadEditor() {
  if (!sim.programs[selProg]) selProg = userProgs()[0] || null;
  src.value = selProg ? sim.programs[selProg].src : ''; src.disabled = !selProg;
  const p = selProg && sim.programs[selProg]; errLines = new Set((p && p.errors || []).map(e => e.line));
  renderEditor(); progList(); buildList(p && p.errors, !!(p && p.code && !p.errors?.length && p.upSrc === p.src));
}
function progList() {
  $('g-list').innerHTML = userProgs().sort().map(n => {
    const p = sim.programs[n]; const st = !p.code ? '<i title="not uploaded – kliknij Upload">✗</i>' : p.upSrc !== p.src ? '<i class="mod" title="zmieniony, wymaga Upload">●</i>' : '<i class="ok" title="w pamięci kontrolera">✓</i>';
    return `<div data-n="${esc(n)}" class="${n === selProg ? 'sel' : ''}">${n === sim.prime ? '★ ' : ''}${esc(n)}${st}</div>`;
  }).join('') || '<div class="mut">Brak programów</div>';
}
$('g-list').onclick = e => { const d = e.target.closest('[data-n]'); if (!d) return; selProg = d.dataset.n; loadEditor(); };
function buildList(errs, ok) {
  const b = $('blist');
  if (errs && errs.length) b.innerHTML = errs.map(e => `<div class="bad" data-l="${e.line}">${esc(selProg)}  line ${e.line}: (${e.err.code}) ${esc(e.err.message)}</div>`).join('');
  else if (ok) b.innerHTML = `<div class="good">${esc(selProg)}: Build OK – program jest w pamięci kontrolera.</div>`;
  else b.innerHTML = '<div class="mut">Build list: kliknij Upload, aby skompilować program.</div>';
}
$('blist').onclick = e => { const d = e.target.closest('[data-l]'); if (!d) return; const ln = +d.dataset.l; const lines = src.value.split('\n'); let pos = 0; for (let i = 0; i < ln - 1; i++) pos += lines[i].length + 1; src.focus(); src.setSelectionRange(pos, pos + (lines[ln - 1] || '').length); src.scrollTop = Math.max(0, (ln - 5) * 20); };
const NAME_RE = /^[a-z][a-z0-9_]*$/;
$('g-new').onclick = async () => { const n = await ask('Nazwa nowego programu:', 'prog' + (userProgs().length + 1)); if (!n) return; const k = n.toLowerCase(); if (!NAME_RE.test(k)) return sim.log('Nazwa: litery, cyfry, _ (zaczyna się od litery).', 'warn'); if (sim.programs[k]) return sim.log('Program ' + k + ' już istnieje.', 'warn'); sim.programs[k] = { src: '' }; selProg = k; loadEditor(); save(); src.focus(); };
$('g-ren').onclick = async () => { if (!selProg) return; const n = await ask('Nowa nazwa programu:', selProg); if (!n) return; const k = n.toLowerCase(); if (!NAME_RE.test(k) || sim.programs[k]) return sim.log('Niepoprawna lub zajęta nazwa.', 'warn'); sim.programs[k] = sim.programs[selProg]; delete sim.programs[selProg]; if (sim.prime === selProg) sim.prime = k; selProg = k; loadEditor(); save(); };
$('g-del').onclick = async () => { if (!selProg) return; if (sim.run) return sim.fail(ERR.running()); if (!(await ask('Usunąć program ' + selProg + '?', '', { noInput: true }))) return; delete sim.programs[selProg]; if (sim.prime === selProg) sim.prime = null; selProg = null; loadEditor(); save(); };
$('g-copy').onclick = () => { if (selProg) copyText('.PROGRAM ' + selProg + '()\n' + src.value.replace(/\s+$/, '') + '\n.END\n', selProg + '.pg'); };
function upload(n, quiet) {
  const errs = sim.upload(n);
  if (n === selProg) { errLines = new Set(errs.map(e => e.line)); renderEditor(); buildList(errs, !errs.length); }
  if (errs.length) sim.log(`Upload ${n}: ${errs.length} błąd(ów). Zobacz Build list.`, 'err'); else if (!quiet) sim.log('Upload ' + n + ': OK', 'sys');
  return errs.length;
}
$('g-up').onclick = () => { if (!selProg) return; if (sim.run && !sim.run.held) return sim.fail(ERR.running()); upload(selProg); progList(); save(); };
$('g-upall').onclick = () => { if (sim.run && !sim.run.held) return sim.fail(ERR.running()); let bad = 0; userProgs().forEach(n => bad += upload(n, true)); sim.log('Upload all: ' + (bad ? bad + ' błąd(ów)' : 'OK'), bad ? 'err' : 'sys'); progList(); save(); };
$('g-prime').onclick = () => { if (!selProg) return; sim.prime = selProg; sim.log('Start program: ' + selProg, 'sys'); progList(); save(); sim.changed(); };
$('g-start').onclick = $('pd-cycle').onclick = () => { if (!sim.run && !sim.prime && selProg) sim.prime = selProg; sim.cycleStart(); };
$('g-hold').onclick = () => sim.hold();
$('g-step').onclick = $('pd-check').onclick = () => { if (!sim.run && !sim.prime && selProg) sim.prime = selProg; sim.stepNext(); };
$('g-abort').onclick = () => sim.abort();
$('g-rep').onclick = () => { sim.repCont = !sim.repCont; if (sim.run) sim.run.cycles = sim.repCont ? Infinity : 1; sim.changed(); };
$('g-stpo').onclick = () => { sim.stepOnce = !sim.stepOnce; sim.changed(); };
$('g-mon').oninput = e => { sim.monitor = +e.target.value; $('g-monv').textContent = sim.monitor + '%'; };
let lastCur = '';
function curLine() {
  const r = sim.run; const show = r && r.lastProg === selProg && r.lastLine;
  if (!show) { curl.style.display = 'none'; lastCur = ''; return; }
  curl.style.display = 'block'; curl.style.top = (8 + (r.lastLine - 1) * 20 - src.scrollTop) + 'px';
  const key = r.lastProg + ':' + r.lastLine;
  if (key !== lastCur) { lastCur = key; const top = (r.lastLine - 1) * 20; if (top < src.scrollTop || top > src.scrollTop + src.clientHeight - 40) src.scrollTop = Math.max(0, top - 60); }
}

// ---------- points tab ----------
let ptKind = 'T', ptSel = null;
$('pt-kind').onclick = e => { const b = e.target.closest('button'); if (!b) return; ptKind = b.dataset.k; renderPoints(); refresh(); };
function pointNames(kind) { return Object.keys(sim.vars).filter(k => kind === 'T' ? isPose(sim.vars[k]) : isJoint(sim.vars[k])).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); }
function renderPoints() {
  const names = pointNames(ptKind); const H = ptKind === 'T' ? ['X', 'Y', 'Z', 'O', 'A', 'T'] : ['JT1', 'JT2', 'JT3', 'JT4', 'JT5', 'JT6'];
  $('pt-tbl').innerHTML = `<tr><th>Name</th>${H.map(h => `<th>${h}</th>`).join('')}</tr>` + (names.map(n => {
    const v = sim.vars[n]; const vals = ptKind === 'T' ? M.toXYZOAT(v.m) : v.j;
    return `<tr data-n="${esc(n)}" style="${n === ptSel ? 'background:var(--acc2)' : ''}"><td style="cursor:pointer">${esc(n)}</td>${vals.map((x, i) => `<td><input data-i="${i}" value="${f3(x)}" inputmode="decimal"></td>`).join('')}</tr>`;
  }).join('') || `<tr><td colspan="7" class="mut">Brak punktów ${ptKind === 'T' ? 'transformacyjnych' : 'złączowych'}.</td></tr>`);
  const all = Object.keys(sim.vars).filter(k => isPose(sim.vars[k]) || isJoint(sim.vars[k])).sort();
  $('pt-list').innerHTML = all.map(n => `<option value="${esc(n)}">`).join('');
  const jt = $('j-target'), cur = jt.value; jt.innerHTML = all.map(n => `<option>${esc(n)}</option>`).join(''); if (all.includes(cur)) jt.value = cur;
}
$('pt-tbl').addEventListener('input', e => { if (e.target.matches('input')) e.target.classList.add('dirty'); });
$('pt-tbl').addEventListener('click', e => { const tr = e.target.closest('tr[data-n]'); if (tr && e.target.tagName === 'TD') { ptSel = tr.dataset.n; renderPoints(); } });
$('pt-save').onclick = () => {
  let n = 0, bad = 0;
  document.querySelectorAll('#pt-tbl tr[data-n]').forEach(tr => {
    const ins = [...tr.querySelectorAll('input')]; if (!ins.some(i => i.classList.contains('dirty'))) return;
    const vals = ins.map(i => parseFloat(i.value)); if (vals.some(v => !isFinite(v))) { bad++; return; }
    const k = tr.dataset.n; sim.vars[k] = ptKind === 'T' ? { T: true, m: M.fromXYZOAT(vals) } : { J: true, j: vals }; n++;
  });
  sim.log(`Points: zapisano ${n}` + (bad ? `, ${bad} z błędną liczbą` : ''), bad ? 'warn' : 'sys'); renderPoints(); sim.emit('vars'); save();
};
$('pt-del').onclick = async () => { if (!ptSel) return sim.log('Kliknij nazwę punktu, aby go zaznaczyć.', 'warn'); if (!(await ask('Usunąć punkt ' + ptSel + '?', '', { noInput: true }))) return; delete sim.vars[ptSel]; ptSel = null; sim.emit('vars'); save(); };
$('pt-new').onclick = async () => { const n = await ask(ptKind === 'T' ? 'Nazwa punktu (aktualna pozycja TCP):' : 'Nazwa punktu złączowego (aktualne osie):', ptKind === 'T' ? 'p' + (pointNames('T').length + 1) : '#p' + (pointNames('J').length + 1)); if (!n) return; teachPoint(n, ptKind === 'J'); };

// ---------- variables tab ----------
function renderVars() {
  const ks = Object.keys(sim.vars).filter(k => !isPose(sim.vars[k]) && !isJoint(sim.vars[k])).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  $('v-tbl').innerHTML = '<tr><th>Name</th><th>Value</th></tr>' + (ks.map(k => { const v = sim.vars[k]; return `<tr><td>${esc(k)}</td><td>${typeof v === 'number' ? esc(Number.isInteger(v) ? v : v.toFixed(4)) : '"' + esc(v) + '"'}</td></tr>`; }).join('') || '<tr><td colspan="2" class="mut">Brak zmiennych.</td></tr>');
}
let varsT = 0;
sim.on('vars', () => { if (varsT) return; varsT = setTimeout(() => { varsT = 0; if (!document.querySelector('#pt-tbl input.dirty')) renderPoints(); renderVars(); point3d(); }, 150); save(); });

// ---------- home / tool ----------
function homeTool() {
  $('h-home').innerHTML = sim.home.map((v, i) => `<label>JT${i + 1} <input data-i="${i}" type="number" step="0.1" value="${f3(v)}" style="width:84px"></label>`).join('');
  const t = +$('t-sel').value || sim.toolNo; $('t-sel').value = String(sim.toolNo);
  const d = sim.toolNo ? sim.tools[sim.toolNo] : [0, 0, 0, 0, 0, 0];
  $('t-data').innerHTML = ['X', 'Y', 'Z', 'O', 'A', 'T'].map((l, i) => `<label>${l} <input data-i="${i}" type="number" step="0.1" value="${f3(d[i])}" style="width:84px" ${sim.toolNo ? '' : 'disabled'}></label>`).join('');
}
$('h-set').onclick = () => { if (!sim.zeroed) return sim.fail(ERR.zero()); sim.home = sim.j.map(v => +v.toFixed(3)); sim.log('Home set: ' + sim.home.map(f3).join(', '), 'sys'); homeTool(); save(); sim.changed(); };
$('h-save').onclick = () => { const v = [...$('h-home').querySelectorAll('input')].map(i => parseFloat(i.value)); const bad = v.findIndex((x, i) => !isFinite(x) || !inLim(i, x)); if (bad >= 0) return sim.fail(ERR.range(bad + 1)); sim.home = v; sim.log('Home saved.', 'sys'); save(); sim.changed(); };
$('h-go').onclick = $('pd-home').onclick = () => sim.goHome();
$('t-sel').onchange = e => { sim.toolNo = +e.target.value; sim.toolM = null; homeTool(); save(); sim.changed(); };
$('t-up').onclick = () => { if (!sim.toolNo) return; const v = [...$('t-data').querySelectorAll('input')].map(i => parseFloat(i.value) || 0); sim.tools[sim.toolNo] = v; sim.log('TOOL ' + sim.toolNo + ' uploaded: ' + v.map(f3).join(', '), 'sys'); save(); sim.changed(); };

// ---------- IO ----------
const ioBtns = (base, n) => Array.from({ length: n }, (_, i) => `<button data-s="${base + i}">${base + i}</button>`).join('');
$('io-out').innerHTML = ioBtns(1, 16); $('io-in').innerHTML = ioBtns(1001, 16); $('io-int').innerHTML = ioBtns(2001, 16);
['io-out', 'io-in', 'io-int'].forEach(id => $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = +b.dataset.s; sim.setSig(s, !sim.sig(s)); });
function renderIO() { document.querySelectorAll('#p-io button[data-s]').forEach(b => b.classList.toggle('on', sim.sig(+b.dataset.s))); }

// ---------- pendant ----------
let enable = false;
function buildPendantJog() {
  const n = AX[sim.jogCfg.mode]; let h = '';
  for (let r = 0; r < 3; r++) for (const i of [r, r + 3]) h += `<button data-a="${i}" data-d="-1">${n[i]} −</button><button data-a="${i}" data-d="1">${n[i]} +</button>`;
  $('pd-jog').innerHTML = h;
}
bindHold($('pd-jog'), () => { if (!enable) { sim.log('Teach pendant: włącz przycisk zezwolenia A ENABLE.', 'warn'); return false; } return true; });
$('pd-en').onclick = () => { enable = !enable; refresh(); };
$('pd-int').onclick = () => { const o = ['JOINT', 'BASE', 'TOOL']; sim.jogCfg.mode = o[(o.indexOf(sim.jogCfg.mode) + 1) % 3]; buildJogRows(); refresh(); };
$('pd-reset').onclick = () => sim.reset();
$('pd-spm').onclick = () => { sim.jogCfg.speed = Math.max(1, sim.jogCfg.speed - 1); refresh(); };
$('pd-spp').onclick = () => { sim.jogCfg.speed = Math.min(5, sim.jogCfg.speed + 1); refresh(); };
$('pd-motor').onclick = () => sim.setMotor(!sim.motor);
$('pd-teach').onclick = () => sim.setMode('TEACH');
$('pd-rep').onclick = () => sim.setMode('REPEAT');
$('pd-hold').onclick = () => { if (sim.run && !sim.run.held) sim.hold(); else if (sim.run) sim.log('Program wstrzymany. Naciśnij CYCLE START.', 'sys'); };
$('pd-rec').onclick = () => teachPoint($('pd-pname').value, false);
$('v-pend').onclick = () => { $('pend').classList.toggle('hide'); refresh(); setTimeout(resize3d, 20); };
function pendScreen() {
  const r = sim.run, e = sim.error, c = sim.jogCfg;
  const vals = c.mode === 'JOINT' ? sim.j : M.toXYZOAT(sim.tcp()); const n = c.mode === 'JOINT' ? AX.JOINT : ['X', 'Y', 'Z', 'O', 'A', 'T'];
  let rows = ''; for (let i = 0; i < 3; i++) rows += `<tr><td>${n[i]}</td><td>${f3(vals[i])}</td><td>${n[i + 3]}</td><td>${f3(vals[i + 3])}</td></tr>`;
  $('pscr').innerHTML = `<div class="l1"><span class="tag ${sim.mode === 'REPEAT' ? 'g' : ''}">${sim.mode}</span><span class="tag ${sim.motor ? 'y' : ''}">MOTOR ${sim.motor ? 'ON' : 'OFF'}</span><span class="tag ${enable ? 'y' : ''}">A ${enable ? 'ON' : 'OFF'}</span><span class="tag ${e ? 'r' : ''}">${e ? 'ERROR' : sim.zeroed ? 'OK' : 'ZEROING?'}</span></div>
  <div class="l1"><span>Interp: <b>${c.mode}</b></span><span>Speed: <b>${c.speed}</b></span><span>Mon: <b>${sim.monitor}%</b></span></div>
  <div>Prog: <b>${esc(r ? (r.lastProg || sim.prime) : sim.prime || '—')}</b> Step: <b>${r ? r.lastLine || 0 : '—'}</b> ${r ? (r.held ? '[HOLD]' : '[RUN]') : ''}</div>
  <table>${rows}</table>${e ? `<div class="em">(${esc(e.code)}) ${esc(e.msg)}</div>` : ''}`;
  $('pd-en').classList.toggle('on', enable); $('pd-teach').className = sim.mode === 'TEACH' ? 'blu' : ''; $('pd-rep').className = sim.mode === 'REPEAT' ? 'grn' : '';
  $('pd-motor').classList.toggle('on', sim.motor); $('pd-estop').classList.toggle('on', sim.estop);
}

// ---------- refresh ----------
let refQ = false;
function refresh() { if (refQ) return; refQ = true; requestAnimationFrame(() => { refQ = false; doRefresh(); }); }
function doRefresh() {
  lamps(); errbar(); pendScreen(); progList();
  $('c-motor').classList.toggle('on', sim.motor); $('c-motor').textContent = sim.motor ? 'MOTOR OFF' : 'MOTOR ON';
  $('c-mode').textContent = sim.mode === 'TEACH' ? 'TEACH → REPEAT' : 'REPEAT → TEACH';
  $('c-zero').classList.toggle('on', sim.zeroed); $('c-dry').classList.toggle('on', sim.dryRun); $('g-dry').classList.toggle('on', sim.dryRun);
  $('g-rep').classList.toggle('on', sim.repCont); $('g-stpo').classList.toggle('on', sim.stepOnce);
  $('g-start').classList.toggle('on', !!(sim.run && !sim.run.held)); $('g-hold').classList.toggle('on', !!(sim.run && sim.run.held));
  document.querySelectorAll('#j-mode button').forEach(b => b.classList.toggle('sel', b.dataset.m === sim.jogCfg.mode));
  document.querySelectorAll('#j-speed button').forEach(b => b.classList.toggle('sel', +b.dataset.s === sim.jogCfg.speed));
  document.querySelectorAll('#j-ptype button').forEach(b => b.classList.toggle('sel', b.dataset.p === ptType));
  document.querySelectorAll('#pt-kind button').forEach(b => b.classList.toggle('sel', b.dataset.k === ptKind));
  $('j-tool').textContent = '· TOOL ' + (sim.toolM ? '(program)' : sim.toolNo || 'NULL');
  if (curTab === 'io') renderIO();
  if (curTab === 'hometool' && !document.activeElement.closest?.('#p-hometool')) homeTool();
  curLine();
}
sim.on('change', () => { refresh(); });
sim.on('error', () => { refresh(); });
sim.on('change', save);
function liveNumbers() {
  const t = M.toXYZOAT(sim.tcp());
  for (let i = 0; i < 6; i++) { $('pj' + i).textContent = f3(sim.j[i]); $('pt' + i).textContent = f3(t[i]); const jv = $('jv' + i); if (jv) jv.textContent = f3(sim.jogCfg.mode === 'JOINT' ? sim.j[i] : t[i]); }
  $('vinfo').textContent = `TCP  X ${f3(t[0]).padStart(9)}  Y ${f3(t[1]).padStart(9)}  Z ${f3(t[2]).padStart(9)}\n     O ${f3(t[3]).padStart(9)}  A ${f3(t[4]).padStart(9)}  T ${f3(t[5]).padStart(9)}`;
}

// ---------- divider ----------
$('divider').addEventListener('pointerdown', e => {
  const d = e.currentTarget; d.setPointerCapture(e.pointerId);
  const mv = ev => { const w = Math.min(80, Math.max(25, ev.clientX / innerWidth * 100)); $('split').style.setProperty('--lw', w + '%'); resize3d(); };
  const up = () => { d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); };
  d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up);
});

// ================= 3D =================
let R3 = null; const view = $('view');
function resize3d() { if (!R3) return; const w = view.clientWidth, h = view.clientHeight; R3.renderer.setSize(w, h, false); R3.cam.aspect = w / Math.max(1, h); R3.cam.updateProjectionMatrix(); }
const cubes = [];
function resetCubes() {
  cubes.length = 0;
  for (let i = 0; i < 4; i++) cubes.push({ m: M.T(260 + i * 40, -150, 12.5), held: false });
  if (R3) syncCubeMeshes();
}
resetCubes();
let gripRel = null, heldCube = null;
sim.on('grip', on => {
  const T = sim.tcp(); const p = M.pos(T);
  if (on) { if (heldCube) return; let best = null, bd = 22; for (const c of cubes) { const d = Math.hypot(c.m[3] - p[0], c.m[7] - p[1], c.m[11] - p[2]); if (d < bd) { bd = d; best = c; } } if (best) { heldCube = best; best.held = true; gripRel = M.mul(M.inv(T), best.m); } }
  else if (heldCube) {
    const c = heldCube; heldCube = null; c.held = false;
    const yaw = Math.atan2(c.m[4], c.m[0]) * R2D; let z = 0;
    for (const o of cubes) if (o !== c && Math.abs(o.m[3] - c.m[3]) < 24 && Math.abs(o.m[7] - c.m[7]) < 24 && o.m[11] < c.m[11]) z = Math.max(z, o.m[11] + 12.5);
    c.m = M.mul(M.T(c.m[3], c.m[7], z + 12.5), M.Rz(yaw));
  }
});
function init3d() {
  if (!window.THREE) { $('vload').textContent = 'Nie udało się wczytać three.js (widok 3D). Reszta programu działa.'; return; }
  $('vload').remove();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  view.prepend(renderer.domElement);
  const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(40, 1, 5, 20000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.75));
  const dl = new THREE.DirectionalLight(0xffffff, 0.7); dl.position.set(600, 1400, 900); dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048);
  Object.assign(dl.shadow.camera, { left: -800, right: 800, top: 800, bottom: -800, near: 100, far: 4000 }); scene.add(dl);
  const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; scene.add(root);
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.08 });
  const WHITE = mat(0xf4f4f1), DARK = mat(0x2e3238), ORANGE = mat(0xf07a12), STEEL = mat(0x9aa3ad);
  const sh = m => { m.castShadow = true; m.receiveShadow = true; return m; };
  const cylZ = (r, h, m, r2) => { const g = new THREE.CylinderGeometry(r2 ?? r, r, h, 40); g.rotateX(Math.PI / 2); g.translate(0, 0, h / 2); return sh(new THREE.Mesh(g, m)); };
  const cylY = (r, h, m) => { const g = new THREE.CylinderGeometry(r, r, h, 40); return sh(new THREE.Mesh(g, m)); };
  const boxZ = (w, d, h, m, z0 = 0) => { const g = new THREE.BoxGeometry(w, d, h); g.translate(0, 0, z0 + h / 2); return sh(new THREE.Mesh(g, m)); };
  // table
  const table = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1100), new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.9 })); table.receiveShadow = true; table.position.set(150, 0, -0.5); root.add(table);
  const grid = new THREE.GridHelper(1400, 28, 0x8d96a0, 0xaab2bb); grid.rotation.x = Math.PI / 2; grid.position.set(150, 0, 0); root.add(grid);
  const pallet = boxZ(120, 120, 1, mat(0xb7d4f0)); pallet.position.set(270, 150, -0.4); root.add(pallet);
  const axes = new THREE.AxesHelper(160); axes.position.z = 1; root.add(axes);
  // robot
  const base = new THREE.Group(); root.add(base);
  base.add(cylZ(95, 18, DARK)); const bh = cylZ(72, 110, WHITE, 64); bh.position.z = 18; base.add(bh);
  const g1 = new THREE.Group(); g1.position.z = 0; base.add(g1);
  const ring1 = cylZ(66, 10, ORANGE); ring1.position.z = 128; g1.add(ring1);
  const tur = cylZ(60, KIN.D1 - 138, WHITE, 52); tur.position.z = 138; g1.add(tur);
  const shc = cylY(58, 130, WHITE); shc.position.z = KIN.D1; g1.add(shc);
  const shr = cylY(40, 136, DARK); shr.position.z = KIN.D1; g1.add(shr);
  const g2 = new THREE.Group(); g2.position.z = KIN.D1; g1.add(g2);
  const ua = boxZ(64, 70, KIN.L2, WHITE); g2.add(ua);
  const uaS = boxZ(66, 40, KIN.L2 - 70, ORANGE, 35); uaS.scale.set(1, 1, 1); uaS.position.x = 0.5; g2.add(uaS);
  const g3 = new THREE.Group(); g3.position.z = KIN.L2; g2.add(g3);
  const elc = cylY(46, 110, WHITE); g3.add(elc); const elr = cylY(32, 116, DARK); g3.add(elr);
  const fa1 = cylZ(38, KIN.L3 * 0.42, WHITE, 34); g3.add(fa1);
  const g4 = new THREE.Group(); g4.position.z = KIN.L3 * 0.42; g3.add(g4);
  const r4 = cylZ(34, 8, ORANGE); g4.add(r4);
  const fa2 = cylZ(32, KIN.L3 * 0.58 - 8, WHITE, 28); fa2.position.z = 8; g4.add(fa2);
  const g5 = new THREE.Group(); g5.position.z = KIN.L3 * 0.58; g4.add(g5);
  g5.add(cylY(30, 76, DARK));
  const g6 = new THREE.Group(); g6.position.z = KIN.L6 * 0.45; g5.add(g6);
  const wr = cylZ(26, KIN.L6 * 0.45, WHITE); wr.position.z = -KIN.L6 * 0.45; g6.add(wr);
  const fl = cylZ(30, KIN.L6 * 0.55, DARK); g6.add(fl);
  const grip = new THREE.Group(); grip.position.z = KIN.L6 * 0.55; g6.add(grip);
  grip.add(boxZ(70, 34, 22, STEEL));
  const fA = boxZ(8, 22, 45, DARK, 20), fB = boxZ(8, 22, 45, DARK, 20); grip.add(fA, fB);
  const tcpDot = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2d55 })); root.add(tcpDot);
  // cubes
  const cubeGeo = new THREE.BoxGeometry(25, 25, 25); const cubeMat = mat(0x2f80ed);
  const cubeMeshes = [];
  window.syncCubeMeshes = () => { cubeMeshes.forEach(m => root.remove(m)); cubeMeshes.length = 0; cubes.forEach(() => { const m = sh(new THREE.Mesh(cubeGeo, cubeMat)); m.matrixAutoUpdate = false; root.add(m); cubeMeshes.push(m); }); heldCube = null; };
  syncCubeMeshes();
  // trail
  const TN = 5000; const tbuf = new Float32Array(TN * 3); const tgeo = new THREE.BufferGeometry(); tgeo.setAttribute('position', new THREE.BufferAttribute(tbuf, 3)); tgeo.setDrawRange(0, 0);
  const trail = new THREE.Line(tgeo, new THREE.LineBasicMaterial({ color: 0xe8590c })); trail.frustumCulled = false; root.add(trail);
  let tn = 0, lastP = null;
  // point markers
  const ptGroup = new THREE.Group(); root.add(ptGroup);
  const lblCache = {};
  function label(txt) {
    if (lblCache[txt]) return lblCache[txt];
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = '600 30px IBM Plex Mono, monospace'; const w = x.measureText(txt).width + 16;
    x.fillStyle = 'rgba(20,24,28,.78)'; x.fillRect(0, 10, w, 44); x.fillStyle = '#fff'; x.fillText(txt, 8, 43);
    const tex = new THREE.CanvasTexture(c); return lblCache[txt] = new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false });
  }
  window.point3d = () => {
    while (ptGroup.children.length) ptGroup.remove(ptGroup.children[0]);
    for (const [n, v] of Object.entries(sim.vars)) {
      if (!isPose(v) && !isJoint(v)) continue; let m; try { m = isPose(v) ? v.m : sim.tcp(v.j); } catch (e) { continue; }
      const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.fromArray(m).transpose();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(5, 12, 8), new THREE.MeshBasicMaterial({ color: isPose(v) ? 0x16a34a : 0x7c3aed })));
      const ln = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 30)]); g.add(new THREE.Line(ln, new THREE.LineBasicMaterial({ color: 0x16a34a })));
      const sp = new THREE.Sprite(label(n)); sp.scale.set(0.11, 0.0275, 1); sp.position.set(0, 0, -14); sp.center.set(0, 0.5); g.add(sp);
      ptGroup.add(g);
    }
  };
  point3d();
  // camera orbit
  const tgt = new THREE.Vector3(170, 190, 0); let az = 0.8, el = 0.38, dist = 1250;
  const setCam = () => { cam.position.set(tgt.x + dist * Math.cos(el) * Math.sin(az), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(el) * Math.cos(az)); cam.lookAt(tgt); };
  $('v-reset').onclick = () => { tgt.set(170, 190, 0); az = 0.8; el = 0.38; dist = 1250; setCam(); };
  $('v-top').onclick = () => { tgt.set(220, 0, 0); az = 0; el = 1.55; dist = 1500; setCam(); };
  let showTrail = true;
  $('v-trail').onclick = e => { showTrail = !showTrail; trail.visible = showTrail; e.target.classList.toggle('on', showTrail); };
  $('v-pts').onclick = e => { ptGroup.visible = !ptGroup.visible; e.target.classList.toggle('on', ptGroup.visible); };
  $('v-clear').onclick = () => { tn = 0; tgeo.setDrawRange(0, 0); };
  const cv = renderer.domElement; const ptrs = new Map(); let pinch = 0;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, s: e.shiftKey }); });
  cv.addEventListener('pointerup', e => { ptrs.delete(e.pointerId); pinch = 0; });
  cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch = 0; });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) dist = Math.max(300, Math.min(6000, dist * pinch / d)); pinch = d; setCam(); return; }
    if (p.b === 2 || p.b === 1 || p.s) { const k = dist / 900; const right = new THREE.Vector3().subVectors(cam.position, tgt).cross(cam.up).normalize(); tgt.addScaledVector(right, dx * k); tgt.y += dy * k; }
    else { az -= dx * 0.006; el = Math.max(-0.2, Math.min(1.55, el + dy * 0.006)); }
    setCam();
  });
  cv.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(300, Math.min(6000, dist * Math.exp(e.deltaY * 0.001))); setCam(); }, { passive: false });
  setCam();
  R3 = { renderer, cam }; resize3d(); new ResizeObserver(resize3d).observe(view);
  const toM4 = (m) => new THREE.Matrix4().fromArray(m).transpose();
  R3.draw = () => {
    const j = sim.j; const r = D2R;
    g1.rotation.z = j[0] * r; g2.rotation.y = j[1] * r; g3.rotation.y = j[2] * r; g4.rotation.z = j[3] * r; g5.rotation.y = j[4] * r; g6.rotation.z = j[5] * r;
    const T = sim.tcp(); const p = M.pos(T);
    tcpDot.position.set(p[0], p[1], p[2]);
    const closed = sim.sig(sim.gripSig); const gap = closed ? (heldCube ? 25 : 8) : 44;
    fA.position.x = -(gap / 2 + 4); fB.position.x = gap / 2 + 4;
    if (heldCube) heldCube.m = M.mul(T, gripRel);
    cubes.forEach((c, i) => { if (cubeMeshes[i]) { cubeMeshes[i].matrix.copy(toM4(c.m)); } });
    if (showTrail && (!lastP || Math.hypot(p[0] - lastP[0], p[1] - lastP[1], p[2] - lastP[2]) > 1.5)) {
      if (tn >= TN) { tbuf.copyWithin(0, 3); tn = TN - 1; } tbuf.set(p, tn * 3); tn++; tgeo.setDrawRange(0, tn); tgeo.attributes.position.needsUpdate = true; lastP = p;
    }
    renderer.render(scene, cam);
  };
}

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  sim.tick(dt);
  liveNumbers(); if (R3) R3.draw();
  if (sim.run || sim.motion || sim.jog) { pendScreen(); curLine(); lamps(); }
  requestAnimationFrame(loop);
}

// ---------- start ----------
buildJogRows(); renderPoints(); renderVars(); homeTool(); loadEditor(); showTab(curTab);
$('j-sd').value = sim.jogCfg.stepDist; $('j-ss').value = sim.jogCfg.stepSpeed;
sim.log('AS Trener – symulator. Zacznij od: Zeroing → MOTOR ON. Wpisz HELP w terminalu.', 'sys');
try { init3d(); } catch (e) { console.error(e); $('vload') && ($('vload').textContent = 'Widok 3D niedostępny: ' + e.message); }
requestAnimationFrame(loop);
}
