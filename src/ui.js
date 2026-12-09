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
$('s-cubes').onclick = () => { heldObj = null; resetCubes(); };
$('s-example').onclick = async () => { if (await ask('Zastąpić obecny projekt przykładowym? Twoje programy i punkty zostaną usunięte.', '', { noInput: true })) { sim.abort(); loadExample(); heldObj = null; resetCubes(); loadEditor(); sim.emit('vars'); sim.changed(); } };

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
$('v-pend').onclick = e => { const h = $('pend').classList.toggle('hide'); e.target.classList.toggle('on', !h); refresh(); setTimeout(resize3d, 20); };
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
// ---------- scene objects (kostki, walce, płyty, plansze, palety, pojemniki) ----------
// Każdy obiekt: { id, type, name, w, d, h, color, grip, m }  m = macierz 4x4 (środek bryły), wymiary w mm.
const OBJ_TYPES = {
  cube:   { name: 'Kostka',          w: 25,  d: 25,  h: 25, color: '#2f80ed', grip: true },
  cyl:    { name: 'Walec',           w: 25,  d: 25,  h: 30, color: '#e0393e', grip: true },
  block:  { name: 'Klocek',          w: 50,  d: 25,  h: 25, color: '#f2b705', grip: true },
  plate:  { name: 'Płyta',           w: 200, d: 150, h: 10, color: '#9aa3ab', grip: false },
  board:  { name: 'Plansza A4',      w: 297, d: 210, h: 3,  color: '#ffffff', grip: false },
  pallet: { name: 'Paleta 2×2',      w: 120, d: 120, h: 2,  color: '#b7d4f0', grip: false },
  box:    { name: 'Pojemnik',        w: 150, d: 100, h: 60, color: '#5b6670', grip: false },
};
const SCENE_STORE = 'astrener.scene.v1';
const objs = [];
let objSeq = 1, selObj = null;
const objPose = (x, y, zb, h, rz = 0) => M.mul(M.T(x, y, zb + h / 2), M.Rz(rz));
function makeObj(type, x, y, zb = 0, rz = 0, over = {}) {
  const t = OBJ_TYPES[type]; const o = { id: objSeq++, type, name: t.name, w: t.w, d: t.d, h: t.h, color: t.color, grip: t.grip, ...over };
  o.m = objPose(x, y, zb, o.h, rz); return o;
}
function defaultScene() {
  objs.length = 0; objSeq = 1;
  objs.push(makeObj('pallet', 270, 150, 0));
  for (let i = 0; i < 4; i++) objs.push(makeObj('cube', 260 + i * 40, -150, 0));
}
function saveScene() { try { localStorage.setItem(SCENE_STORE, JSON.stringify(objs.map(o => ({ ...o, held: undefined })))); } catch (e) {} }
function loadScene() {
  try {
    const d = JSON.parse(localStorage.getItem(SCENE_STORE) || 'null');
    if (Array.isArray(d) && d.length) { objs.length = 0; for (const o of d) if (OBJ_TYPES[o.type] && Array.isArray(o.m) && o.m.length === 16) objs.push(o); objSeq = Math.max(0, ...objs.map(o => o.id)) + 1; return objs.length > 0; }
  } catch (e) {}
  return false;
}
if (!loadScene()) defaultScene();
// wysokość, na której obiekt o może stanąć w punkcie (x,y): blat (0) albo wierzch innego obiektu pod spodem
function supportZ(o, x, y) {
  let z = 0;
  for (const p of objs) {
    if (p === o || p === heldObj) continue;
    const dx = x - p.m[3], dy = y - p.m[7]; const c = p.m[0], s = p.m[4];
    const lx = c * dx + s * dy, ly = -s * dx + c * dy; // do układu obiektu p
    const top = p.m[11] + p.h / 2;
    if (Math.abs(lx) <= p.w / 2 && Math.abs(ly) <= p.d / 2 && top <= o.m[11] - o.h / 2 + 2 + o.h) z = Math.max(z, p.type === 'box' ? p.m[11] - p.h / 2 + 3 : top);
  }
  return z;
}
function dropObj(o) {
  const yaw = Math.atan2(o.m[4], o.m[0]) * R2D;
  o.m = objPose(o.m[3], o.m[7], supportZ(o, o.m[3], o.m[7]), o.h, yaw);
}
function resetCubes() { defaultScene(); selObj = null; saveScene(); if (R3) syncObjMeshes(); renderObjPanel(); }
let gripRel = null, heldObj = null;
sim.on('grip', on => {
  const T = sim.tcp(); const p = M.pos(T);
  if (on) {
    if (heldObj) return; let best = null, bd = 1e9;
    for (const o of objs) {
      if (!o.grip) continue;
      const d = Math.hypot(o.m[3] - p[0], o.m[7] - p[1], o.m[11] - p[2]);
      const lim = Math.max(18, Math.min(o.h, o.w, o.d) * 0.9);
      if (d < lim && d < bd) { bd = d; best = o; }
    }
    if (best) { heldObj = best; gripRel = M.mul(M.inv(T), best.m); }
  } else if (heldObj) { const o = heldObj; heldObj = null; dropObj(o); saveScene(); }
});

// ---------- 3D view ----------
function init3d() {
  if (!window.THREE) { $('vload').textContent = 'Nie udało się wczytać three.js (widok 3D). Reszta programu działa.'; return; }
  $('vload').remove();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  view.prepend(renderer.domElement);
  const C = h => new THREE.Color(h).convertSRGBToLinear();
  const scene = new THREE.Scene(); scene.background = C(0xe9ebee); scene.fog = new THREE.Fog(C(0xe9ebee), 3500, 9000);
  const cam = new THREE.PerspectiveCamera(38, 1, 5, 20000);
  // jasne „studio” jako mapa odbić – dzięki temu czarny plastik robota ma połysk
  {
    const es = new THREE.Scene(); const bm = new THREE.MeshBasicMaterial({ color: C(0xbfc4ca), side: THREE.BackSide });
    es.add(new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), bm));
    const lamp = (x, y, z, sx, sy, sz, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k) })); m.position.set(x, y, z); es.add(m); };
    lamp(0, 49, 0, 60, 1, 30, 6); lamp(-49, 15, 10, 1, 20, 40, 3); lamp(49, 10, -15, 1, 16, 50, 2.2); lamp(10, 20, 49, 40, 15, 1, 2.5);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshBasicMaterial({ color: C(0x8c9196) })); floor.rotation.x = -Math.PI / 2; floor.position.y = -49; es.add(floor);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.02).texture; pm.dispose();
  }
  scene.add(new THREE.HemisphereLight(0xffffff, C(0xb8bcc2), 0.55));
  const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(700, 1600, 900); dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048); dl.shadow.bias = -0.0004; dl.shadow.radius = 4;
  Object.assign(dl.shadow.camera, { left: -900, right: 900, top: 900, bottom: -900, near: 100, far: 4500 }); scene.add(dl);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(-900, 500, -600); scene.add(fill);
  const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; scene.add(root);

  // materiały
  const BLACK = new THREE.MeshPhysicalMaterial({ color: C(0x141518), roughness: 0.32, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.22, envMapIntensity: 1.1 });
  const SATIN = new THREE.MeshPhysicalMaterial({ color: C(0x1f2125), roughness: 0.62, metalness: 0.0, clearcoat: 0.15 });
  const RED = new THREE.MeshPhysicalMaterial({ color: C(0xc8161d), roughness: 0.3, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const ALU = new THREE.MeshStandardMaterial({ color: C(0xc3c7cc), roughness: 0.32, metalness: 0.9 });
  const STEEL = new THREE.MeshStandardMaterial({ color: C(0x7d848b), roughness: 0.4, metalness: 0.85 });
  const DARKMET = new THREE.MeshStandardMaterial({ color: C(0x34383d), roughness: 0.45, metalness: 0.7 });
  const sh = m => { m.castShadow = true; m.receiveShadow = true; return m; };
  const mesh = (g, m) => sh(new THREE.Mesh(g, m));
  // walec wzdłuż Z od z0 (promień dolny r, górny r2)
  const cylZ = (r, h, m, r2, z0 = 0, seg = 64) => { const g = new THREE.CylinderGeometry(r2 ?? r, r, h, seg); g.rotateX(Math.PI / 2); g.translate(0, 0, z0 + h / 2); return mesh(g, m); };
  // walec wzdłuż Y wyśrodkowany (oś stawu)
  const cylY = (r, len, m, y0 = 0, seg = 64) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.translate(0, y0, 0); return mesh(g, m); };
  // bryła z obrotu profilu [[r,z],...] wokół osi Z
  const lathe = (pts, m) => { const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 72); g.rotateX(Math.PI / 2); return mesh(g, m); };
  // profil „stadionu” (dwa okręgi r1 w z=0 i r2 w z=L połączone stycznymi) wyciągnięty na grubość t wzdłuż Y
  const stadium = (r1, r2, L, t, m, bev = 5) => {
    const s = new THREE.Shape(); const a = Math.asin((r1 - r2) / L);
    s.absarc(0, 0, r1, Math.PI + a, -a, false); s.absarc(0, L, r2, -a, Math.PI + a, false); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 48 });
    g.translate(0, 0, -(t - 2 * bev) / 2); g.rotateX(Math.PI / 2); return mesh(g, m);
  };
  const rbox = (w, d, h, r, m, z0 = 0) => { // zaokrąglony prostopadłościan (zaokrąglenia w rzucie XY)
    const s = new THREE.Shape(); const x = w / 2 - r, y = d / 2 - r;
    s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, 1.5 * Math.PI); s.absarc(x, -y, r, 1.5 * Math.PI, 2 * Math.PI);
    const b = Math.min(3, h / 4); const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 16 });
    g.translate(0, 0, z0 + b); return mesh(g, m);
  };

  // ---------- stanowisko: stół z profili aluminiowych ----------
  const TW = 1200, TD = 900, TX = 200;
  const top = new THREE.Mesh(new THREE.BoxGeometry(TW, TD, 28), new THREE.MeshStandardMaterial({ color: C(0xf3f4f5), roughness: 0.75 }));
  top.position.set(TX, 0, -14); top.receiveShadow = true; top.castShadow = true; root.add(top);
  const edgeM = new THREE.MeshStandardMaterial({ color: C(0xb5bac0), roughness: 0.35, metalness: 0.8 });
  for (const [x, y, w, d] of [[TX, TD / 2 + 10, TW + 40, 20], [TX, -TD / 2 - 10, TW + 40, 20], [TX - TW / 2 - 10, 0, 20, TD], [TX + TW / 2 + 10, 0, 20, TD]]) { const e = mesh(new THREE.BoxGeometry(w, d, 40), edgeM); e.position.set(x, y, -20); root.add(e); }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(40, 40, 760), edgeM); l.position.set(TX + sx * (TW / 2 - 10), sy * (TD / 2 - 10), -420); root.add(l); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshStandardMaterial({ color: C(0xdfe2e5), roughness: 0.95 })); floor.position.z = -800; floor.receiveShadow = true; root.add(floor);
  const grid = new THREE.GridHelper(1100, 22, C(0xc4c9ce), C(0xdcdfe2)); grid.rotation.x = Math.PI / 2; grid.position.set(TX, 0, 0.3); grid.material.transparent = true; grid.material.opacity = 0.8; root.add(grid);
  const axes = new THREE.AxesHelper(120); axes.position.z = 1; root.add(axes);

  // ---------- robot (czarny korpus, małe czerwone akcenty) ----------
  const base = new THREE.Group(); root.add(base);
  base.add(rbox(190, 190, 12, 22, SATIN));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const b = cylZ(6, 4, STEEL, 6, 12, 16); b.position.set(sx * 75, sy * 75, 0); base.add(b); }
  base.add(lathe([[0, 12], [84, 12], [86, 16], [80, 30], [74, 70], [72, 100], [0, 100]], BLACK));
  base.add(cylZ(73, 4, RED, 73, 100)); // czerwony pierścień JT1
  base.add(cylZ(60, 3, SATIN, 60, 120 - 3, 48)); // szczelina
  const g1 = new THREE.Group(); base.add(g1);
  g1.add(lathe([[0, 104], [70, 104], [68, 140], [62, 150], [0, 150]], BLACK));
  // obudowa barku: blok + piasta osi JT2
  const shb = rbox(116, 118, 54, 30, BLACK, 146); g1.add(shb);
  const shHub = cylY(62, 136, BLACK); shHub.position.z = KIN.D1; g1.add(shHub);
  for (const s of [-1, 1]) {
    const cap = cylY(44, 5, RED, s * 70.5); cap.position.z = KIN.D1; g1.add(cap);
    const ring = cylY(30, 3, SATIN, s * 74); ring.position.z = KIN.D1; g1.add(ring);
  }
  // kabel / kanał na plecach
  const duct = rbox(36, 40, 70, 14, SATIN, 120); duct.position.x = -62; g1.add(duct);

  const g2 = new THREE.Group(); g2.position.z = KIN.D1; g1.add(g2);
  g2.add(stadium(54, 44, KIN.L2, 96, BLACK, 7));
  for (const s of [-1, 1]) { // wpuszczone boczne pokrywy
    const c = stadium(34, 26, KIN.L2, 3, SATIN, 1); c.position.y = s * 48.5; g2.add(c);
  }
  const g3 = new THREE.Group(); g3.position.z = KIN.L2; g2.add(g3);
  g3.add(cylY(46, 112, BLACK));
  for (const s of [-1, 1]) { g3.add(cylY(30, 4, RED, s * 57)); }
  // przedramię: blok łokcia + rura
  const eb = stadium(46, 40, 60, 84, BLACK, 6); g3.add(eb);
  g3.add(lathe([[0, 58], [40, 58], [38, KIN.L3 * 0.42 - 2], [0, KIN.L3 * 0.42 - 2]], BLACK));
  const g4 = new THREE.Group(); g4.position.z = KIN.L3 * 0.42; g3.add(g4);
  g4.add(cylZ(38.5, 4, RED, 38.5, -2)); // czerwony pierścień JT4
  g4.add(lathe([[0, 2], [36, 2], [31, KIN.L3 * 0.58 - 46], [0, KIN.L3 * 0.58 - 46]], BLACK));
  // widełki nadgarstka
  const fork = stadium(32, 27, 46, 70, BLACK, 5); fork.position.z = KIN.L3 * 0.58 - 46; g4.add(fork);
  const g5 = new THREE.Group(); g5.position.z = KIN.L3 * 0.58; g4.add(g5);
  g5.add(cylY(27, 74, SATIN));
  for (const s of [-1, 1]) g5.add(cylY(16, 3, RED, s * 37.5));
  g5.add(cylZ(25, KIN.L6 * 0.45, BLACK, 23));
  const g6 = new THREE.Group(); g6.position.z = KIN.L6 * 0.45; g5.add(g6);
  g6.add(cylZ(23.5, 3, RED, 23.5, 0));
  g6.add(cylZ(22, KIN.L6 * 0.55 - 3, ALU, 22, 3));
  for (let i = 0; i < 4; i++) { const b = cylZ(2.4, 1.5, STEEL, 2.4, KIN.L6 * 0.55, 10); const a = i * Math.PI / 2 + Math.PI / 4; b.position.set(Math.cos(a) * 15, Math.sin(a) * 15, 0); g6.add(b); }
  // chwytak równoległy
  const grip = new THREE.Group(); grip.position.z = KIN.L6 * 0.55; g6.add(grip);
  grip.add(cylZ(20, 6, DARKMET, 20, 0));
  grip.add(rbox(66, 34, 20, 4, ALU, 6));
  const rail = mesh(new THREE.BoxGeometry(70, 10, 4), DARKMET); rail.position.z = 28; grip.add(rail);
  const finger = () => { const g = new THREE.Group(); const a = mesh(new THREE.BoxGeometry(10, 22, 12), DARKMET); a.position.z = 32; const b = mesh(new THREE.BoxGeometry(6, 18, 36), STEEL); b.position.z = 52; g.add(a, b); return g; };
  const fA = finger(), fB = finger(); grip.add(fA, fB);
  const tcpDot = new THREE.Mesh(new THREE.SphereGeometry(3.5, 16, 10), new THREE.MeshBasicMaterial({ color: 0xff2d55, depthTest: false })); tcpDot.renderOrder = 5; root.add(tcpDot);

  // ---------- obiekty sceny ----------
  const objRoot = new THREE.Group(); root.add(objRoot);
  const texCache = {};
  function patternTex(kind) {
    if (texCache[kind]) return texCache[kind];
    const c = document.createElement('canvas'); c.width = 1188; c.height = 840; const x = c.getContext('2d'); const k = 4; // 4 px/mm
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    if (kind === 'board') {
      x.strokeStyle = '#e3e6ea'; x.lineWidth = 1; for (let i = 0; i <= 297; i += 10) { x.beginPath(); x.moveTo(i * k, 0); x.lineTo(i * k, c.height); x.stroke(); } for (let i = 0; i <= 210; i += 10) { x.beginPath(); x.moveTo(0, i * k); x.lineTo(c.width, i * k); x.stroke(); }
      x.strokeStyle = '#1b1e22'; x.lineWidth = 6; x.lineJoin = 'round';
      x.strokeRect(25 * k, 25 * k, 70 * k, 70 * k);                                   // kwadrat
      x.beginPath(); x.arc(160 * k, 60 * k, 35 * k, 0, 2 * Math.PI); x.stroke();          // okrąg
      x.beginPath(); x.moveTo(205 * k, 95 * k); x.lineTo(240 * k, 25 * k); x.lineTo(275 * k, 95 * k); x.closePath(); x.stroke(); // trójkąt
      x.beginPath(); x.moveTo(25 * k, 175 * k); for (let i = 0; i <= 120; i++) x.lineTo((25 + i * 2) * k, (155 + 20 * Math.sin(i / 120 * 4 * Math.PI)) * k); x.stroke(); // sinusoida
      x.fillStyle = '#c8161d'; x.font = `bold ${7 * k}px sans-serif`;
      [[25, 25, '1'], [160, 25, '2'], [240, 25, '3'], [25, 175, '4']].forEach(([px, py, t]) => { x.beginPath(); x.arc(px * k, py * k, 3 * k, 0, 7); x.fill(); x.fillText(t, (px + 4) * k, (py - 4) * k); });
    } else if (kind === 'pallet') {
      x.fillStyle = '#d7e8f8'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#3b6ea5'; x.lineWidth = 8;
      for (const i of [0, 1]) for (const j of [0, 1]) x.strokeRect((0.08 + i * 0.5) * c.width, (0.08 + j * 0.5) * c.height, 0.34 * c.width, 0.34 * c.height);
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return texCache[kind] = t;
  }
  function objMesh(o) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.obj = o;
    const m = new THREE.MeshPhysicalMaterial({ color: C(o.color), roughness: o.type === 'plate' ? 0.45 : 0.4, metalness: o.type === 'plate' ? 0.5 : 0, clearcoat: o.grip ? 0.4 : 0 });
    let part;
    if (o.type === 'cyl') { const geo = new THREE.CylinderGeometry(o.w / 2, o.w / 2, o.h, 48); geo.rotateX(Math.PI / 2); part = mesh(geo, m); g.add(part); }
    else if (o.type === 'box') {
      const t = 4; const pieces = [[o.w, o.d, t, 0, 0, -o.h / 2 + t / 2], [t, o.d, o.h, -o.w / 2 + t / 2, 0, 0], [t, o.d, o.h, o.w / 2 - t / 2, 0, 0], [o.w, t, o.h, 0, -o.d / 2 + t / 2, 0], [o.w, t, o.h, 0, o.d / 2 - t / 2, 0]];
      for (const [w, d, h, x, y, z] of pieces) { const p = mesh(new THREE.BoxGeometry(w, d, h), m); p.position.set(x, y, z); g.add(p); }
    } else if (o.type === 'board' || o.type === 'pallet') {
      const topM = new THREE.MeshStandardMaterial({ map: patternTex(o.type), roughness: 0.8, color: C(o.color) });
      part = mesh(new THREE.BoxGeometry(o.w, o.d, o.h), [m, m, m, m, topM, m]); g.add(part);
    } else { part = mesh(new THREE.BoxGeometry(o.w, o.d, o.h), m); g.add(part); }
    g.traverse(c => { if (c.isMesh) c.userData.obj = o; });
    const sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(o.w + 4, o.d + 4, o.h + 4)), new THREE.LineBasicMaterial({ color: 0xe0393e, depthTest: false, transparent: true }));
    sel.renderOrder = 4; sel.visible = false; sel.raycast = () => {}; g.add(sel); g.userData.sel = sel;
    return g;
  }
  window.syncObjMeshes = () => { while (objRoot.children.length) objRoot.remove(objRoot.children[0]); for (const o of objs) objRoot.add(objMesh(o)); };
  syncObjMeshes();

  // ślad TCP
  const TN = 5000; const tbuf = new Float32Array(TN * 3); const tgeo = new THREE.BufferGeometry(); tgeo.setAttribute('position', new THREE.BufferAttribute(tbuf, 3)); tgeo.setDrawRange(0, 0);
  const trail = new THREE.Line(tgeo, new THREE.LineBasicMaterial({ color: 0xe0393e })); trail.frustumCulled = false; root.add(trail);
  let tn = 0, lastP = null;
  // znaczniki punktów
  const ptGroup = new THREE.Group(); root.add(ptGroup);
  const lblCache = {};
  function label(txt) {
    if (lblCache[txt]) return lblCache[txt];
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    x.font = '600 30px ui-monospace, Menlo, Consolas, monospace'; const w = x.measureText(txt).width + 16;
    x.fillStyle = 'rgba(20,24,28,.82)'; x.fillRect(0, 10, w, 44); x.fillStyle = '#fff'; x.fillText(txt, 8, 43);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; return lblCache[txt] = new THREE.SpriteMaterial({ map: tex, depthTest: false, sizeAttenuation: false });
  }
  window.point3d = () => {
    while (ptGroup.children.length) ptGroup.remove(ptGroup.children[0]);
    for (const [n, v] of Object.entries(sim.vars)) {
      if (!isPose(v) && !isJoint(v)) continue; let m; try { m = isPose(v) ? v.m : sim.tcp(v.j); } catch (e) { continue; }
      const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.fromArray(m).transpose();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(4.5, 12, 8), new THREE.MeshBasicMaterial({ color: isPose(v) ? 0x16a34a : 0x7c3aed })));
      const ln = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 30)]); g.add(new THREE.Line(ln, new THREE.LineBasicMaterial({ color: 0x16a34a })));
      const sp = new THREE.Sprite(label(n)); sp.scale.set(0.11, 0.0275, 1); sp.position.set(0, 0, -14); sp.center.set(0, 0.5); g.add(sp);
      ptGroup.add(g);
    }
  };
  point3d();

  // kamera (orbit) + zaznaczanie i przesuwanie obiektów myszą
  const tgt = new THREE.Vector3(170, 190, 0); let az = 0.8, el = 0.38, dist = 1250;
  const setCam = () => { cam.position.set(tgt.x + dist * Math.cos(el) * Math.sin(az), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(el) * Math.cos(az)); cam.lookAt(tgt); };
  $('v-reset').onclick = () => { tgt.set(170, 190, 0); az = 0.8; el = 0.38; dist = 1250; setCam(); };
  $('v-top').onclick = () => { tgt.set(220, 0, 0); az = 0; el = 1.55; dist = 1500; setCam(); };
  let showTrail = true;
  $('v-trail').onclick = e => { showTrail = !showTrail; trail.visible = showTrail; e.target.classList.toggle('on', showTrail); };
  $('v-pts').onclick = e => { ptGroup.visible = !ptGroup.visible; e.target.classList.toggle('on', ptGroup.visible); };
  $('v-clear').onclick = () => { tn = 0; tgeo.setDrawRange(0, 0); };
  const cv = renderer.domElement; const ptrs = new Map(); let pinch = 0;
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  const rayAt = e => { const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, cam); };
  const toRoot = new THREE.Matrix4();
  // punkt przecięcia promienia z poziomą płaszczyzną z (w układzie robota)
  const hitPlane = (e, z) => { rayAt(e); toRoot.copy(root.matrixWorld).invert(); const o = ray.ray.origin.clone().applyMatrix4(toRoot), d = ray.ray.direction.clone().transformDirection(toRoot); if (Math.abs(d.z) < 1e-6) return null; const t = (z - o.z) / d.z; return t > 0 ? o.addScaledVector(d, t) : null; };
  let drag = null;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, s: e.shiftKey, moved: 0 });
    if (e.button === 0 && !e.shiftKey && ptrs.size === 1) {
      rayAt(e); const hit = ray.intersectObjects(objRoot.children, true)[0]; const o = hit && hit.object.userData.obj;
      if (o && o !== heldObj) { const p = hitPlane(e, o.m[11]); drag = p && { o, dx: o.m[3] - p.x, dy: o.m[7] - p.y, pid: e.pointerId }; selectObj(o); }
    }
  });
  const endPtr = e => {
    const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); pinch = 0;
    if (drag && drag.pid === e.pointerId) { dropObj(drag.o); saveScene(); renderObjPanel(); drag = null; }
    else if (p && p.b === 0 && p.moved < 4) { rayAt(e); if (!ray.intersectObjects(objRoot.children, true).length) selectObj(null); }
  };
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved += Math.abs(dx) + Math.abs(dy);
    if (drag && drag.pid === e.pointerId) { const q = hitPlane(e, drag.o.m[11]); if (q) { drag.o.m[3] = Math.round(q.x + drag.dx); drag.o.m[7] = Math.round(q.y + drag.dy); objFields(); } return; }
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
    const closed = sim.sig(sim.gripSig); const gap = closed ? (heldObj ? Math.min(heldObj.w, heldObj.d) : 8) : 46;
    fA.position.x = -(gap / 2 + 3); fB.position.x = gap / 2 + 3;
    if (heldObj) heldObj.m = M.mul(T, gripRel);
    for (const g of objRoot.children) { const o = g.userData.obj; g.matrix.copy(toM4(o.m)); g.userData.sel.visible = o === selObj; }
    if (showTrail && (!lastP || Math.hypot(p[0] - lastP[0], p[1] - lastP[1], p[2] - lastP[2]) > 1.5)) {
      if (tn >= TN) { tbuf.copyWithin(0, 3); tn = TN - 1; } tbuf.set(p, tn * 3); tn++; tgeo.setDrawRange(0, tn); tgeo.attributes.position.needsUpdate = true; lastP = p;
    }
    renderer.render(scene, cam);
  };
}

// ---------- panel „Obiekty” (dodawanie i edycja obiektów sceny) ----------
const objPanel = document.createElement('div'); objPanel.className = 'objp hide'; objPanel.id = 'objp';
objPanel.innerHTML = `<div class="oh"><b>Obiekty na stanowisku</b><button id="o-x" title="Zamknij">✕</button></div>
<div class="oadd">${Object.entries(OBJ_TYPES).map(([k, t]) => `<button data-add="${k}">＋ ${t.name}</button>`).join('')}</div>
<div class="olist" id="o-list"></div>
<div class="oed" id="o-ed"></div>
<div class="ofoot"><button id="o-reset">Ustaw scenę od nowa</button><span class="mut">Kliknij obiekt w widoku 3D i przeciągnij, aby go przesunąć.</span></div>`;
view.appendChild(objPanel);
function selectObj(o) { selObj = o; renderObjPanel(); }
function renderObjPanel() {
  if (!$('o-list')) return;
  $('o-list').innerHTML = objs.map(o => `<div data-id="${o.id}" class="${o === selObj ? 'sel' : ''}"><i style="background:${esc(o.color)}"></i>${esc(o.name)} <span class="mut">#${o.id}</span>${o.grip ? '<span class="gtag">chwytany</span>' : ''}</div>`).join('') || '<div class="mut">Brak obiektów – dodaj coś przyciskami powyżej.</div>';
  const o = selObj;
  $('o-ed').innerHTML = !o ? '<p class="mut">Zaznacz obiekt na liście albo w widoku 3D.</p>' : `
    <div class="og"><label>Nazwa<input data-f="name" value="${esc(o.name)}"></label><label>Kolor<input data-f="color" type="color" value="${esc(o.color)}"></label></div>
    <div class="og"><label>X<input data-f="x" type="number" step="1"></label><label>Y<input data-f="y" type="number" step="1"></label><label>Z dół<input data-f="z" type="number" step="1"></label><label>Obrót°<input data-f="rz" type="number" step="5"></label></div>
    <div class="og"><label>${o.type === 'cyl' ? 'Średnica' : 'Szer. X'}<input data-f="w" type="number" min="1" step="1" value="${o.w}"></label>${o.type === 'cyl' ? '' : `<label>Głęb. Y<input data-f="d" type="number" min="1" step="1" value="${o.d}"></label>`}<label>Wys. Z<input data-f="h" type="number" min="1" step="1" value="${o.h}"></label></div>
    <div class="og"><label class="ck"><input data-f="grip" type="checkbox" ${o.grip ? 'checked' : ''}> chwytak może go podnieść</label><span style="flex:1"></span><button id="o-dup">Duplikuj</button><button id="o-del" class="danger">Usuń</button></div>`;
  objFields();
  const dup = $('o-dup'); if (dup) dup.onclick = () => { const c = { ...o, id: objSeq++, m: o.m.slice() }; c.m[3] += Math.max(30, o.w + 10); objs.push(c); dropObj(c); selObj = c; saveScene(); if (R3) syncObjMeshes(); renderObjPanel(); };
  const del = $('o-del'); if (del) del.onclick = () => { if (o === heldObj) return sim.log('Najpierw puść obiekt z chwytaka.', 'warn'); objs.splice(objs.indexOf(o), 1); selObj = null; saveScene(); if (R3) syncObjMeshes(); renderObjPanel(); };
}
function objFields() {
  const o = selObj, ed = $('o-ed'); if (!o || !ed) return;
  const v = { x: Math.round(o.m[3]), y: Math.round(o.m[7]), z: Math.round(o.m[11] - o.h / 2), rz: Math.round(Math.atan2(o.m[4], o.m[0]) * R2D) };
  for (const k in v) { const i = ed.querySelector(`[data-f=${k}]`); if (i && document.activeElement !== i) i.value = v[k]; }
}
objPanel.addEventListener('click', e => {
  const b = e.target.closest('button'); const row = e.target.closest('[data-id]');
  if (b && b.dataset.add) {
    const t = OBJ_TYPES[b.dataset.add]; const T = M.pos(sim.tcp());
    const o = makeObj(b.dataset.add, 0, 0, 0);
    // szukaj wolnego miejsca na stole (od pozycji narzędzia, po spirali co 20 mm)
    const free = (x, y) => objs.every(p => Math.abs(p.m[3] - x) > (p.w + o.w) / 2 + 10 || Math.abs(p.m[7] - y) > (p.d + o.d) / 2 + 10);
    const x0 = Math.max(150, Math.min(450, T[0])), y0 = Math.max(-250, Math.min(250, T[1])); let at = [x0, y0];
    search: for (let r = 0; r <= 400; r += 20) for (let k = 0; k < Math.max(1, r / 5); k++) { const a = k / Math.max(1, r / 5) * 2 * Math.PI, x = x0 + r * Math.cos(a), y = y0 + r * Math.sin(a); if (Math.hypot(x, y) > 120 + o.w / 2 && free(x, y)) { at = [x, y]; break search; } }
    o.m = objPose(Math.round(at[0]), Math.round(at[1]), 0, o.h);
    objs.push(o); dropObj(o); selObj = o; saveScene(); if (R3) syncObjMeshes(); renderObjPanel();
  } else if (row) selectObj(objs.find(o => o.id === +row.dataset.id) || null);
});
objPanel.addEventListener('change', e => {
  const f = e.target.dataset.f, o = selObj; if (!f || !o) return;
  if (o === heldObj && f !== 'name' && f !== 'color') { sim.log('Obiekt jest w chwytaku – najpierw go puść.', 'warn'); renderObjPanel(); return; }
  const num = () => { const v = parseFloat(e.target.value); return isFinite(v) ? v : null; };
  const yaw = Math.atan2(o.m[4], o.m[0]) * R2D, x = o.m[3], y = o.m[7], zb = o.m[11] - o.h / 2;
  if (f === 'name') o.name = e.target.value.trim() || OBJ_TYPES[o.type].name;
  else if (f === 'color') o.color = e.target.value;
  else if (f === 'grip') o.grip = e.target.checked;
  else if (num() === null) { renderObjPanel(); return; }
  else if (f === 'x') o.m = objPose(num(), y, zb, o.h, yaw);
  else if (f === 'y') o.m = objPose(x, num(), zb, o.h, yaw);
  else if (f === 'z') o.m = objPose(x, y, Math.max(0, num()), o.h, yaw);
  else if (f === 'rz') o.m = objPose(x, y, zb, o.h, num());
  else if (f === 'w' || f === 'd' || f === 'h') { o[f] = Math.max(1, Math.min(1500, num())); if (o.type === 'cyl' && f === 'w') o.d = o.w; o.m = objPose(x, y, zb, o.h, yaw); }
  saveScene(); if (R3 && !['x', 'y', 'z', 'rz', 'name'].includes(f)) syncObjMeshes(); renderObjPanel();
});
$('o-x').onclick = () => { objPanel.classList.add('hide'); $('v-obj').classList.remove('on'); };
$('o-reset').onclick = async () => { if (await ask('Ustawić scenę od nowa? Dodane obiekty zostaną usunięte.', '', { noInput: true })) { heldObj = null; resetCubes(); } };
$('v-obj').onclick = e => { const h = objPanel.classList.toggle('hide'); e.target.classList.toggle('on', !h); renderObjPanel(); };
renderObjPanel();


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
