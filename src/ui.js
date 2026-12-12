{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const f3 = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);
const sim = new Sim();
window.sim = sim;
const STORE = 'astrener.v1', SCENE_STORE_KEY = 'astrener.scene.v1';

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
sim.j = sim.powerOffPos.slice(); // po włączeniu: robot złożony, niewyzerowany (enkodery inkrementalne)
selProg = selProg || sim.prime || userProgs()[0];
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
let curTab = 'exam'; let firstRun = true; try { firstRun = !localStorage.getItem(SCENE_STORE_KEY); curTab = localStorage.getItem('astrener.tab') || 'exam'; } catch (e) {}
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
$('s-grip2').value = sim.gripOpenSig; $('s-grip2').onchange = e => { const v = Math.round(+e.target.value || 0); sim.gripOpenSig = v >= 1 && v <= 64 ? v : 0; e.target.value = sim.gripOpenSig; save(); };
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
  const st = { Connected: 'g', Zeroed: sim.zeroing ? 'y' : sim.zeroed ? 'g' : 'r', Error: sim.error ? 'r' : '', Ready: sim.zeroed && sim.motor && !sim.error && !sim.estop ? 'g' : '', Motors: sim.motor ? 'y' : '', 'EMERGENCY STOP': sim.estop ? 'r' : '', 'SAFETY FENCE': '', Cycle: r && !r.held ? 'y' : '', Hold: r && r.held ? 'y' : '', Home: sim.isHome() ? 'y' : '', DryRun: sim.dryRun ? 'y' : '', EXT_IT: '' };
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
$('g-start').onclick = () => { if (!sim.run && !sim.prime && selProg) sim.prime = selProg; sim.cycleStart(); };
$('g-hold').onclick = () => sim.hold();
$('g-step').onclick = () => { if (!sim.run && !sim.prime && selProg) sim.prime = selProg; sim.stepNext(); };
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
$('h-go').onclick = () => sim.goHome();
$('t-sel').onchange = e => { sim.toolNo = +e.target.value; sim.toolM = null; homeTool(); save(); sim.changed(); };
$('t-up').onclick = () => { if (!sim.toolNo) return; const v = [...$('t-data').querySelectorAll('input')].map(i => parseFloat(i.value) || 0); sim.tools[sim.toolNo] = v; sim.log('TOOL ' + sim.toolNo + ' uploaded: ' + v.map(f3).join(', '), 'sys'); save(); sim.changed(); };

// ---------- IO ----------
const ioBtns = (base, n) => Array.from({ length: n }, (_, i) => `<button data-s="${base + i}">${base + i}</button>`).join('');
$('io-out').innerHTML = ioBtns(1, 16); $('io-in').innerHTML = ioBtns(1001, 16); $('io-int').innerHTML = ioBtns(2001, 16);
['io-out', 'io-in', 'io-int'].forEach(id => $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = +b.dataset.s; sim.setSig(s, !sim.sig(s)); });
function renderIO() {
  const nm = {}; if (station.task) { for (const [n, sg] of TASK_IO.in) nm[sg] = n; for (const [n, sg] of TASK_IO.out) nm[sg] = n; for (const [n, sg] of Object.entries(station.lamps)) nm[sg] = n; }
  document.querySelectorAll('#p-io button[data-s]').forEach(b => { const sg = +b.dataset.s; b.classList.toggle('on', sim.sig(sg)); const t = nm[sg] ? sg + ' ' + nm[sg] : String(sg); if (b.textContent !== t) b.textContent = t; });
}

// ---------- teach pendant (układ klawiszy jak w astorino: A = ALT, A + HOME = zerowanie) ----------
let enable = false, altLatch = false, altHeld = false, altUsed = false;
let pPage = 0, pLine = 1, pBuf = '', pMsg = '', pMsgErr = false, recIdx = 0, recSpeed = null;
const PAGES = ['PROGRAM', 'POSITION', 'I/O', 'STATUS'];
const REC_INS = ['JMOVE', 'LMOVE', 'C1MOVE', 'C2MOVE', 'JAPPRO', 'LAPPRO'];
const REC_SPD = [null, 10, 20, 30, 50, 100];
function pmsg(t, err) { pMsg = t; pMsgErr = !!err; pendScreen(); }
function buildPendantJog() {
  const n = AX[sim.jogCfg.mode]; let h = '';
  for (let i = 0; i < 6; i++) h += `<button data-a="${i}" data-d="-1" aria-label="${n[i]} minus">−</button><span>${n[i]}</span><button data-a="${i}" data-d="1" aria-label="${n[i]} plus">+</button>`;
  $('pd-jog').innerHTML = h;
}
const needEnable = what => { if (sim.mode === 'TEACH' && !enable) { pmsg('Trzymaj przycisk ENABLE (z boku pendanta), aby ' + what + '.', true); return false; } return true; };
bindHold($('pd-jog'), () => needEnable('jogować'));
$('pd-en').onclick = () => { enable = !enable; if (!enable) sim.jogStop(); refresh(); };
$('pd-key').onclick = () => sim.setMode(sim.mode === 'TEACH' ? 'REPEAT' : 'TEACH');
$('v-pend').onclick = e => { const h = $('pend').classList.toggle('hide'); e.target.classList.toggle('on', !h); refresh(); setTimeout(resize3d, 20); };
const progLines = () => (selProg && sim.programs[selProg] ? sim.programs[selProg].src.replace(/\n$/, '').split('\n') : []);
function setProgLines(lines) { if (!selProg) return; sim.programs[selProg].src = lines.join('\n') + '\n'; upload(selProg, true); loadEditor(); save(); }
function nextPointName() { let k = 1; while (sim.vars['p' + k]) k++; return 'p' + k; }
function recLine() {
  if (!sim.zeroed) { sim.fail(ERR.zero()); return null; }
  const ins = REC_INS[recIdx], name = nextPointName(); sim.here(name, false);
  return (recSpeed ? [`SPEED ${recSpeed}`] : []).concat([ins.endsWith('APPRO') ? `${ins} ${name}, 50` : `${ins} ${name}`]);
}
function pendKey(k, alt) {
  const L = progLines(); const clampLine = () => { pLine = Math.max(1, Math.min(Math.max(1, L.length), pLine)); };
  if (k[0] === 'n' && k.length === 2) { if (pBuf.length < 12) pBuf += k[1]; pendScreen(); return; }
  switch (k) {
    case 'menu': pPage = (pPage + 1) % PAGES.length; break;
    case 'r': pPage = 0; pBuf = ''; pMsg = ''; break;
    case 'up': if (pPage === 0) { pLine--; clampLine(); } break;
    case 'down': if (pPage === 0) { pLine++; clampLine(); } break;
    case 'left': case 'right': { const ps = userProgs().sort(); if (!ps.length) break; let i = ps.indexOf(selProg); i = (i + (k === 'right' ? 1 : ps.length - 1)) % ps.length; selProg = ps[i]; pLine = 1; loadEditor(); break; }
    case 'enter': if (selProg) { sim.prime = selProg; pmsg('Wybrany program: ' + selProg); progList(); save(); sim.changed(); } break;
    case 'reset': sim.reset(); pBuf = ''; pMsg = ''; break;
    case 'clr': pBuf = ''; pMsg = ''; break;
    case 'speed': if (alt) { recSpeed = REC_SPD[(REC_SPD.indexOf(recSpeed) + 1) % REC_SPD.length]; pmsg('REC: prędkość ' + (recSpeed ? recSpeed + ' %' : '(bez zmiany)')); } else { sim.jogCfg.speed = sim.jogCfg.speed % 5 + 1; } break;
    case 'interp': if (alt) { recIdx = (recIdx + 1) % REC_INS.length; pmsg('REC: instrukcja ' + REC_INS[recIdx]); } else { const o = ['JOINT', 'BASE', 'TOOL']; sim.jogCfg.mode = o[(o.indexOf(sim.jogCfg.mode) + 1) % 3]; buildJogRows(); } break;
    case 'tool': if (alt) { sim.toolNo = sim.toolNo % 3 + 1; sim.toolM = null; homeTool(); save(); sim.changed(); pmsg('TOOL ' + sim.toolNo); } else { pBuf = pBuf.slice(0, -1); } break;
    case 'home':
      if (alt) { pmsg('Zerowanie… (MOTOR ON → pozycja wyzerowana)'); sim.zero(); }
      else if (needEnable('pojechać do HOME')) { sim.goHome(); pmsg('HOME'); }
      break;
    case 'motor': if (alt) { sim.jogCfg.speed = 5; pmsg('Prędkość TEACH = 5'); } else sim.setMotor(!sim.motor); break;
    case 'check': if (needEnable('wykonać krok')) { if (!sim.run && selProg) sim.prime = selProg; sim.stepNext(); } break;
    case 'cycle': if (alt) { if (!sim.run && !sim.prime && selProg) sim.prime = selProg; sim.cycleStart(); } else { sim.stepOnce = !sim.stepOnce; pmsg(sim.stepOnce ? 'STEP ONCE (krok po kroku)' : 'CONT (ciągle)'); sim.changed(); } break;
    case 'hold': if (alt) sim.cycleStart(); else if (sim.run && !sim.run.held) sim.hold(); else pmsg('A + HOLD = RUN (wznów)'); break;
    case 'rec': case 'ins': {
      if (!selProg) { pmsg('Brak programu – utwórz go w zakładce Programs.', true); break; }
      if (k === 'ins' && !alt) { pmsg('Wstawianie: A + INS', true); break; }
      if (sim.run && !sim.run.held) { sim.fail(ERR.running()); break; }
      const add = recLine(); if (!add) break;
      if (k === 'rec') { L.push(...add); pLine = L.length; } else { clampLine(); L.splice(pLine - 1, 0, ...add); pLine += add.length - 1; }
      setProgLines(L); pmsg((k === 'rec' ? 'REC: ' : 'INS: ') + add.join(' / ')); break;
    }
    case 'del': if (!alt) { pmsg('Usuwanie linii: A + DEL', true); break; } if (!L.length) break; if (sim.run && !sim.run.held) { sim.fail(ERR.running()); break; } clampLine(); pmsg('Usunięto: ' + L[pLine - 1].trim()); L.splice(pLine - 1, 1); setProgLines(L); clampLine(); break;
    case 'posmod': {
      clampLine(); const ln = L[pLine - 1] || '';
      if (alt) { showTab('programs'); const lines = src.value.split('\n'); let pos = 0; for (let i = 0; i < pLine - 1; i++) pos += lines[i].length + 1; src.focus(); src.setSelectionRange(pos, pos + (lines[pLine - 1] || '').length); break; }
      const m = /^\s*(?:\d+\s+)?(?:JMOVE|LMOVE|C1MOVE|C2MOVE|JAPPRO|LAPPRO)\s+(#?[a-z_][\w.]*)/i.exec(ln);
      if (!m) { pmsg('POS MOD: ustaw kursor na linii ruchu z nazwą punktu.', true); break; }
      if (!sim.zeroed) { sim.fail(ERR.zero()); break; }
      const nm = m[1].toLowerCase(); sim.here(nm.replace(/^#/, nm.startsWith('#') ? '#' : ''), nm.startsWith('#')); save(); pmsg('POS MOD: ' + nm + ' = aktualna pozycja'); break;
    }
    case 'grip': { const close = !alt; try { if (sim.gripOpenSig) { sim.setSig(close ? sim.gripOpenSig : sim.gripSig, false); sim.setSig(close ? sim.gripSig : sim.gripOpenSig, true); } else sim.setSig(sim.gripSig, close); pmsg('Chwytak: ' + (close ? 'zamknij' : 'otwórz')); } catch (e) { sim.fail(e); } break; }
    case 'on': case 'off': { const n = parseInt(pBuf, 10); if (!(n >= 1 && n <= 64) && !(n >= 2001 && n <= 2256)) { pmsg('Wpisz numer wyjścia (1-64 / 2001-…) i naciśnij ON lub OFF.', true); break; } try { sim.setSig(n, k === 'on'); pmsg('SIGNAL ' + (k === 'on' ? '' : '-') + n); } catch (e) { sim.fail(e); } pBuf = ''; break; }
  }
  refresh();
}
const pkeys = $('pkeys');
pkeys.addEventListener('pointerdown', e => {
  const b = e.target.closest('button[data-k]'); if (!b) return;
  if (b.dataset.k === 'a') { altHeld = true; altUsed = false; refresh(); const up = () => { altHeld = false; if (!altUsed) altLatch = !altLatch; refresh(); window.removeEventListener('pointerup', up); }; window.addEventListener('pointerup', up); return; }
  const alt = altHeld || altLatch; altUsed = true; altLatch = false;
  pendKey(b.dataset.k, alt);
});
function pendScreen() {
  const r = sim.run, e = sim.error, c = sim.jogCfg;
  const hb = `<div class="hb"><span class="${sim.mode === 'REPEAT' ? 'g' : 'c'}">${sim.mode}</span><span>${c.mode === 'JOINT' ? 'JOINT' : c.mode === 'BASE' ? 'BASE' : 'TOOL'}</span><span>SPEED ${c.speed}</span><span>TOOL ${sim.toolM ? 'P' : sim.toolNo || '-'}</span><span>MON ${sim.monitor}%</span><span class="${sim.motor ? 'y' : ''}">${sim.motor ? 'MOTOR ON' : 'MOTOR OFF'}</span><span class="${sim.zeroing ? 'y' : sim.zeroed ? 'g' : 'r'}">${sim.zeroing ? 'ZEROING…' : sim.zeroed ? 'ZEROED' : 'NOT ZEROED'}</span>${r ? `<span class="${r.held ? 'y' : 'g'}">${r.held ? 'HOLD' : 'CYCLE'}</span>` : ''}${sim.stepOnce ? '<span class="y">STEP</span>' : ''}${e ? '<span class="r">ERROR</span>' : ''}</div>`;
  let body = '';
  if (pPage === 0) {
    const L = progLines(); pLine = Math.max(1, Math.min(Math.max(1, L.length), pLine));
    const runL = r && r.lastProg === selProg ? r.lastLine : 0;
    const first = Math.max(1, Math.min(pLine - 3, L.length - 7));
    let rows = ''; for (let i = first; i < first + 8 && i <= L.length; i++) rows += `<div class="ln ${i === pLine ? 'cur' : ''} ${i === runL ? 'run' : ''}"><i>${i}</i>${esc(L[i - 1] || ' ')}</div>`;
    body = `<div class="ttl"><span>${esc(selProg || '— brak programu —')}${selProg === sim.prime ? ' ★' : ''}</span><span>REC: ${REC_INS[recIdx]}${recSpeed ? ' ' + recSpeed + '%' : ''}</span></div><div class="pg">${rows || '<div class="ln"><i></i>(pusty program – REC dodaje ruch do aktualnej pozycji)</div>'}</div>`;
  } else if (pPage === 1) {
    const t = M.toXYZOAT(sim.tcp()); let rows = '';
    for (let i = 0; i < 6; i++) rows += `<tr><td>JT${i + 1}</td><td>${f3(sim.j[i])}</td><td>${['X', 'Y', 'Z', 'O', 'A', 'T'][i]}</td><td>${f3(t[i])}</td></tr>`;
    body = `<div class="ttl"><span>POSITION</span><span>TOOL ${sim.toolNo}</span></div><div class="pg"><table>${rows}</table></div>`;
  } else if (pPage === 2) {
    const row = (b, lab) => `<div class="ttl"><span>${lab}</span></div><div class="io">${Array.from({ length: 16 }, (_, i) => `<b class="${sim.sig(b + i) ? 'on' : ''}">${b + i}</b>`).join('')}</div>`;
    body = `<div class="pg">${row(1, 'OUTPUT')}${row(1001, 'INPUT')}</div>`;
  } else {
    body = `<div class="ttl"><span>STATUS</span></div><div class="pg" style="padding:2px 6px;white-space:pre-wrap">Program: ${esc(sim.prime || '—')}   Step: ${r ? r.lastLine || 0 : '—'}\nENABLE: ${enable ? 'ON' : 'OFF'}   A: ${altHeld || altLatch ? 'ON' : 'OFF'}\nE-STOP: ${sim.estop ? 'ON' : 'OFF'}   DryRun: ${sim.dryRun ? 'ON' : 'OFF'}\nHome: ${sim.home.map(v => +v.toFixed(1)).join(', ')}</div>`;
  }
  const msg = e ? `<div class="msg e">(${esc(e.code)}) ${esc(e.msg)}</div>` : `<div class="msg ${pMsgErr ? 'e' : ''}">${pBuf ? '› ' + esc(pBuf) + '   ' : ''}${esc(pMsg || (sim.zeroed ? 'MENU: ekran · ◀▶ program · ▲▼ linia · A+HOME: zerowanie' : 'Robot nie jest wyzerowany: naciśnij A + HOME'))}</div>`;
  $('pscr').innerHTML = hb + body + msg;
  $('tp').classList.toggle('alt', altHeld || altLatch); $('pk-a').classList.toggle('on', altHeld || altLatch);
  $('pd-en').classList.toggle('on', enable);
  const k = $('pd-key'); k.classList.toggle('rep', sim.mode === 'REPEAT'); k.classList.toggle('tch', sim.mode === 'TEACH');
  k.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x.dataset.m === sim.mode));
  $('pk-motor').classList.toggle('lit', sim.motor); $('pd-estop').classList.toggle('on', sim.estop);
  $('pk-cycle').classList.toggle('lit', !!(r && !r.held)); $('pk-hold').classList.toggle('lit', !!(r && r.held));
}

// ---------- refresh ----------
let refQ = false;
function refresh() { if (refQ) return; refQ = true; requestAnimationFrame(() => { refQ = false; doRefresh(); }); }
function doRefresh() {
  lamps(); errbar(); pendScreen(); progList();
  $('c-motor').classList.toggle('on', sim.motor); $('c-motor').textContent = sim.motor ? 'MOTOR OFF' : 'MOTOR ON';
  $('c-mode').textContent = sim.mode === 'TEACH' ? 'TEACH → REPEAT' : 'REPEAT → TEACH';
  $('c-zero').classList.toggle('on', sim.zeroed); $('c-zero').textContent = sim.zeroing ? 'Zeroing…' : 'Zeroing'; $('c-dry').classList.toggle('on', sim.dryRun); $('g-dry').classList.toggle('on', sim.dryRun);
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
  cube:   { name: 'Kostka',          w: 28,  d: 28,  h: 25, color: '#1f7ae0', grip: true },
  cyl:    { name: 'Walec',           w: 25,  d: 25,  h: 30, color: '#e0393e', grip: true },
  block:  { name: 'Klocek',          w: 50,  d: 25,  h: 25, color: '#f2b705', grip: true },
  plate:  { name: 'Płyta',           w: 200, d: 150, h: 10, color: '#9aa3ab', grip: false },
  board:  { name: 'Plansza A4',      w: 297, d: 210, h: 3,  color: '#ffffff', grip: false },
  pallet: { name: 'Paleta 2×2',      w: 100, d: 100, h: 2,  color: '#8fb8ec', grip: false },
  box:    { name: 'Pojemnik',        w: 150, d: 100, h: 60, color: '#5b6670', grip: false, cont: true },
  wmag:   { name: 'Magazyn detalu + czujnik', w: 52, d: 52, h: 30, color: '#9cc2f0', grip: false, cont: true },
  drop:   { name: 'Magazyn opadowy', w: 90, d: 55, h: 80, color: '#8db6ea', grip: false, cont: true },
  toolmag:{ name: 'Magazyn narzędzi', w: 113, d: 66, h: 40, color: '#b9d3f3', grip: false, cont: true },
  pen:    { name: 'Narzędzie – pisak', w: 20, d: 20, h: 80, color: '#2f6fd6', grip: true },
  panel:  { name: 'Panel S1 S2 H1 H2 H3', w: 205, d: 50, h: 40, color: '#2a2e33', grip: false },
};
const STATION_STORE = 'astrener.station.v1';
let station = { task: null, lamps: { H1: 1, H2: 2, H3: 3 }, S1: 1001, S2: 1002 };
try { const st = JSON.parse(localStorage.getItem(STATION_STORE) || 'null'); if (st && st.lamps) station = st; } catch (e) {}
const saveStation = () => { try { localStorage.setItem(STATION_STORE, JSON.stringify(station)); } catch (e) {} };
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
function saveScene() { try { localStorage.setItem(SCENE_STORE, JSON.stringify(objs.map(o => ({ ...o, held: o === heldObj ? gripRel : undefined })))); } catch (e) {} }
function loadScene() {
  try {
    const d = JSON.parse(localStorage.getItem(SCENE_STORE) || 'null');
    if (Array.isArray(d) && d.length) { objs.length = 0; for (const o of d) if (OBJ_TYPES[o.type] && Array.isArray(o.m) && o.m.length === 16) objs.push(o); objSeq = Math.max(0, ...objs.map(o => o.id)) + 1; return objs.length > 0; }
  } catch (e) {}
  return false;
}
if (!loadScene()) defaultScene();
window.sceneObjs = objs;
// wysokość, na której obiekt o może stanąć w punkcie (x,y): blat (0) albo wierzch innego obiektu pod spodem
function supportZ(o, x, y) {
  let z = 0;
  for (const p of objs) {
    if (p === o || p === heldObj) continue;
    const dx = x - p.m[3], dy = y - p.m[7]; const c = p.m[0], s = p.m[4];
    const lx = c * dx + s * dy, ly = -s * dx + c * dy; // do układu obiektu p
    const top = p.m[11] + p.h / 2;
    if (Math.abs(lx) <= p.w / 2 && Math.abs(ly) <= p.d / 2 && top <= o.m[11] - o.h / 2 + 2 + o.h) z = Math.max(z, OBJ_TYPES[p.type].cont ? p.m[11] - p.h / 2 + 3 : top);
  }
  return z;
}
function dropObj(o) {
  const yaw = Math.atan2(o.m[4], o.m[0]) * R2D;
  o.m = objPose(o.m[3], o.m[7], supportZ(o, o.m[3], o.m[7]), o.h, yaw);
}
function resetCubes() { defaultScene(); selObj = null; station = { task: null, lamps: { H1: 1, H2: 2, H3: 3 }, S1: 1001, S2: 1002 }; saveStation(); saveScene(); if (R3) syncObjMeshes(); renderObjPanel(); }
let gripRel = null, heldObj = null;
const gripFrame = () => M.mul(FK(sim.j).m, M.T(0, 0, 55)); // środek szczęk chwytaka (niezależnie od aktywnego TOOL)
function restoreHeld() { const h = objs.find(o => Array.isArray(o.held)); objs.forEach(o => { if (o !== h) delete o.held; }); // obiekt zapisany jako trzymany w chwytaku
  if (h) { heldObj = h; gripRel = h.held; delete h.held; sim.gripClosed = true; sim.out[sim.gripSig] = true; if (sim.gripOpenSig) sim.out[sim.gripOpenSig] = false; h.m = M.mul(gripFrame(), gripRel); } }
restoreHeld();
sim.on('grip', on => {
  const T = gripFrame(); const p = M.pos(T);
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

  // napis 3D (sprite) – stała wielkość w mm, zawsze zwrócony do kamery
  function label3d(text, bg = 'rgba(20,22,26,.82)', fg = '#fff', hmm = 20) {
    const c = document.createElement('canvas'); const x = c.getContext('2d'); const fs = 64; x.font = `700 ${fs}px Arial,sans-serif`; const w = Math.ceil(x.measureText(text).width) + 40; c.width = w; c.height = fs + 30;
    x.font = `700 ${fs}px Arial,sans-serif`; x.fillStyle = bg; const r = 18; x.beginPath(); x.moveTo(r, 0); x.arcTo(w, 0, w, c.height, r); x.arcTo(w, c.height, 0, c.height, r); x.arcTo(0, c.height, 0, 0, r); x.arcTo(0, 0, w, 0, r); x.fill();
    x.fillStyle = fg; x.textBaseline = 'middle'; x.fillText(text, 20, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }));
    sp.scale.set(hmm * w / c.height, hmm, 1); sp.renderOrder = 6; sp.raycast = () => {}; return sp;
  }
  // ---------- stanowisko: stół + perforowana płyta 800×500 mm (jak w CKE), czerwone uchwyty, E-STOP ----------
  const PX0 = -232, PX1 = 568, PW = 500, TZ = -40, TX = 150; // płyta 800×500, oś robota 568 mm od przedniej krawędzi (rysunek CKE)
  const tableM = new THREE.MeshStandardMaterial({ color: C(0x16181b), roughness: 0.7 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1500, 1050, 30), tableM); top.position.set(TX, 0, TZ - 15); top.receiveShadow = true; top.castShadow = true; root.add(top);
  const edgeM = new THREE.MeshStandardMaterial({ color: C(0x2c3036), roughness: 0.4, metalness: 0.7 });
  for (const [x, y, w, d] of [[TX, 535, 1540, 20], [TX, -535, 1540, 20], [TX - 760, 0, 20, 1050], [TX + 760, 0, 20, 1050]]) { const e = mesh(new THREE.BoxGeometry(w, d, 40), edgeM); e.position.set(x, y, TZ - 20); root.add(e); }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(40, 40, 740), edgeM); l.position.set(TX + sx * 730, sy * 505, TZ - 400); root.add(l); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshStandardMaterial({ color: C(0xdfe2e5), roughness: 0.95 })); floor.position.z = -800; floor.receiveShadow = true; root.add(floor);
  const holeTex = (() => { // perforacja co 25 mm
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 64, 64); g.addColorStop(0, '#3a3f46'); g.addColorStop(1, '#30353b'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#0c0d0f'; x.beginPath(); x.arc(32, 32, 9, 0, 7); x.fill(); x.beginPath(); x.arc(32, 31, 9, Math.PI * 1.05, Math.PI * 1.95); x.lineWidth = 1.5; x.strokeStyle = '#5a6068'; x.stroke();
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((PX1 - PX0) / 25, PW / 25); t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
  })();
  const plateTop = new THREE.MeshStandardMaterial({ map: holeTex, roughness: 0.55, metalness: 0.15 });
  const plate = mesh(new THREE.BoxGeometry(PX1 - PX0, PW, 12), [edgeM, edgeM, edgeM, edgeM, plateTop, edgeM]); plate.position.set((PX0 + PX1) / 2, 0, -6); root.add(plate);
  for (const x of [PX0 + 30, PX1 - 30]) for (const y of [-PW / 2 + 30, PW / 2 - 30]) { const f = cylZ(16, TZ * -1 - 12, DARKMET, 16, TZ); f.position.set(x, y, 0); root.add(f); }
  const handle = (x, sy) => { const g = new THREE.Group(); for (const dx of [-45, 45]) { const p = mesh(new THREE.BoxGeometry(14, 34, 16), RED); p.position.set(dx, sy * 17, 4); g.add(p); } const b = mesh(new THREE.CylinderGeometry(7, 7, 104, 24), RED); b.rotation.z = Math.PI / 2; b.position.set(0, sy * 32, 6); g.add(b); g.position.set(x, sy * PW / 2, -6); return g; };
  for (const x of [-100, 440]) for (const sy of [-1, 1]) root.add(handle(x, sy));
  { // żółta skrzynka E-STOP i zasilacz/kontroler obok płyty
    const YEL = new THREE.MeshStandardMaterial({ color: C(0xf2c200), roughness: 0.45 });
    const es = new THREE.Group(); es.position.set(-150, -340, TZ); root.add(es);
    es.add(rbox(80, 80, 70, 8, YEL)); es.add(cylZ(20, 8, DARKMET, 20, 70)); es.add(cylZ(26, 14, RED, 22, 78)); es.add(cylZ(22, 4, RED, 10, 92));
  }
  { // wyposażenie stałe płyty wg rysunku 1 CKE: rama, listwy zaciskowe, przekaźniki, PLC, zasilacz
    const BEIGE = new THREE.MeshStandardMaterial({ color: C(0xc9c09a), roughness: 0.6 });
    const bar = (x0, x1, y0, y1, h = 22) => { const b = mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), h), BEIGE); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, h / 2); root.add(b); };
    bar(131, -208, 145, 115); bar(138, 108, 115, -119); bar(170, -208, -119, -149);
    const stripes = (base, line) => { const c = document.createElement('canvas'); c.width = 16; c.height = 64; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 16, 64); x.fillStyle = line; x.fillRect(0, 0, 16, 7); x.fillStyle = '#9aa0a6'; for (const yy of [20, 44]) { x.beginPath(); x.arc(8, yy, 4, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t; };
    const strip = (x0, x1, y, base, line, h = 38, w = 50) => { const L = Math.abs(x0 - x1); const tx = stripes(base, line); tx.repeat.set(1, L / 6); tx.rotation = 0; const m = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }); const sm = new THREE.MeshStandardMaterial({ color: C(base), roughness: 0.6 }); const b = mesh(new THREE.BoxGeometry(L, w, h), [sm, sm, sm, sm, new THREE.MeshStandardMaterial({ map: (() => { const t2 = stripes(base, line); t2.repeat.set(L / 6, 1); t2.rotation = Math.PI / 2; t2.center.set(0.5, 0.5); return t2; })(), roughness: 0.6 }), sm]); b.position.set((x0 + x1) / 2, y, h / 2); root.add(b); return b; };
    // prawa kolumna: X3 (wejścia), X4 (wyjścia), X1 +24 V, X2 GND
    strip(-33, -80, -191, '#ece5cc', '#8a8470'); strip(-82, -130, -191, '#ece5cc', '#8a8470'); strip(-132, -168, -191, '#e2392f', '#7a1610'); strip(-170, -208, -191, '#2e5fd0', '#10285e');
    // lewa kolumna: X5, X6, przekaźniki K1–K3, PLC, X1, X2, zasilacz 24 V
    strip(178, 120, 194, '#ece5cc', '#8a8470'); strip(118, 62, 194, '#ece5cc', '#8a8470');
    const GRN = new THREE.MeshStandardMaterial({ color: C(0x1f9d4a), roughness: 0.45 }); for (let i = 0; i < 3; i++) { const r = mesh(new THREE.BoxGeometry(13, 46, 52), GRN); r.position.set(54 - i * 15, 194, 26); root.add(r); }
    const plc = rbox(115, 56, 60, 4, new THREE.MeshStandardMaterial({ color: C(0xa7adb3), roughness: 0.5 })); plc.position.set(-40, 194, 0); root.add(plc);
    strip(-100, -124, 194, '#e2392f', '#7a1610'); strip(-128, -152, 194, '#2e5fd0', '#10285e');
    const psu = rbox(48, 70, 45, 3, new THREE.MeshStandardMaterial({ color: C(0x8f969d), roughness: 0.35, metalness: 0.6 })); psu.position.set(-184, 194, 0); root.add(psu);
    for (const [t, x, y] of [['X3', -56, -191], ['X4', -106, -191], ['X1', -150, -191], ['X2', -189, -191], ['X5', 149, 194], ['X6', 90, 194], ['K1-K3', 39, 194], ['PLC', -40, 194], ['24 V', -184, 194]]) { const sp = label3d(t, 'rgba(20,22,26,.78)', '#fff', 18); sp.position.set(x, y, 78); root.add(sp); }
  }
  const axes = new THREE.AxesHelper(120); axes.position.z = 1; root.add(axes);

  // ---------- robot astorino: czarny korpus (PET-G), silniki krokowe z zielonymi sterownikami, czerwone akcenty ----------
  const PCB = new THREE.MeshStandardMaterial({ color: C(0x1d7a3a), roughness: 0.5, metalness: 0.15 });
  const MOT = new THREE.MeshStandardMaterial({ color: C(0x2b2d31), roughness: 0.45, metalness: 0.55 });
  const CHIP = new THREE.MeshStandardMaterial({ color: C(0x0e0e0f), roughness: 0.4 });
  const WHITE = new THREE.MeshStandardMaterial({ color: C(0xf1f1ef), roughness: 0.5 });
  const box = (w, d, h, m, x = 0, y = 0, z = 0) => { const b = mesh(new THREE.BoxGeometry(w, d, h), m); b.position.set(x, y, z); return b; };
  // silnik krokowy NEMA wzdłuż +Z (0..L): srebrne dekle, czarny korpus, z tyłu zielony sterownik ze złączem
  const stepper = (s, L) => {
    const g = new THREE.Group();
    g.add(box(s, s, L * 0.16, ALU, 0, 0, L * 0.08), box(s * 0.96, s * 0.96, L * 0.68, MOT, 0, 0, L * 0.5), box(s, s, L * 0.16, ALU, 0, 0, L * 0.92));
    g.add(box(s * 0.94, s * 0.94, 1.6, PCB, 0, 0, L + 5), box(s * 0.28, s * 0.28, 2, CHIP, -s * 0.18, s * 0.12, L + 6.6), box(s * 0.4, s * 0.13, 7, WHITE, s * 0.05, -s * 0.34, L + 9));
    for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) { const st = cylZ(1.4, 5, STEEL, 1.4, L, 8); st.position.set(a * s * 0.38, b * s * 0.38, 0); g.add(st); }
    return g;
  };
  const along = (o, dir, x, y, z) => { if (dir === 'y') o.rotation.x = -Math.PI / 2; else if (dir === '-y') o.rotation.x = Math.PI / 2; else if (dir === 'x') o.rotation.y = Math.PI / 2; else if (dir === '-x') o.rotation.y = -Math.PI / 2; o.position.set(x, y, z); return o; };
  const labelM = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 112; const x = c.getContext('2d'); x.fillStyle = '#f3f3f1'; x.font = '600 78px "Avenir Next","Helvetica Neue",Arial,sans-serif'; x.textBaseline = 'middle'; x.fillText('astorino', 14, 60); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, depthWrite: false }); })();
  const sideLabel = (len, sg, y, z) => { const g = new THREE.PlaneGeometry(len, len * 112 / 512); g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(sg, 0, 0), new THREE.Vector3(0, sg, 0))); const m = new THREE.Mesh(g, labelM); m.position.set(0, y, z); return m; };

  const base = new THREE.Group(); root.add(base);
  const rear = rbox(150, 150, 96, 18, BLACK); rear.position.x = -105; base.add(rear);                // skrzynka elektroniki
  base.add(box(28, 28, 3, RED, -140, 0, 97.5));                                                         // czerwony kwadrat (przycisk ON)
  base.add(box(4, 40, 22, SATIN, -181, 25, 40), box(3, 14, 8, ALU, -182, -20, 30), box(3, 10, 10, DARKMET, -182, -40, 30)); // złącza z tyłu
  base.add(lathe([[0, 0], [90, 0], [90, 8], [86, 14], [84, 92], [0, 92]], BLACK));                       // korpus JT1
  base.add(cylZ(82.5, 3, RED, 82.5, 92));                                                                    // czerwony pierścień JT1
  base.add(along(stepper(42, 40), 'y', -105, 75, 50));                                                   // silnik JT1 + sterownik
  const g1 = new THREE.Group(); base.add(g1);
  g1.add(lathe([[0, 96], [80, 96], [80, 110], [72, 120], [0, 120]], BLACK));
  g1.add(rbox(104, 100, KIN.D1 - 118, 22, BLACK, 118));
  { const hub = cylY(54, 126, BLACK); hub.position.z = KIN.D1; g1.add(hub); const cap = cylY(20, 3, RED, -64.5); cap.position.z = KIN.D1; g1.add(cap); const gb = cylY(36, 8, SATIN, 66); gb.position.z = KIN.D1; g1.add(gb); }
  g1.add(along(stepper(57, 56), 'y', 0, 70, KIN.D1));                                                    // silnik JT2 (NEMA 23)
  const g2 = new THREE.Group(); g2.position.z = KIN.D1; g1.add(g2);
  g2.add(stadium(48, 40, KIN.L2, 84, BLACK, 7));
  for (const sg of [-1, 1]) { const c = stadium(20, 16, KIN.L2 - 110, 2, SATIN, 0.5); c.position.set(0, sg * 42.5, 55); g2.add(c); }
  g2.add(along(stepper(42, 42), '-y', 0, -46, KIN.L2));                                                  // silnik JT3
  { const cap = cylY(15, 3, RED, 44); cap.position.z = KIN.L2; g2.add(cap); }
  const g3 = new THREE.Group(); g3.position.z = KIN.L2; g2.add(g3);
  g3.add(cylY(42, 96, BLACK));
  g3.add(rbox(78, 84, KIN.L3 * 0.42 - 26, 16, BLACK, 26));
  g3.add(along(stepper(35, 34), 'y', 0, 42, 70));                                                       // silnik JT4
  const g4 = new THREE.Group(); g4.position.z = KIN.L3 * 0.42; g3.add(g4);
  g4.add(cylZ(36, 4, RED, 36, 0));                                                                       // czerwony pierścień JT4
  const fz = KIN.L3 * 0.58;
  g4.add(rbox(64, 70, fz - 4 - 34, 14, BLACK, 4));
  g4.add(sideLabel(78, 1, 35.6, (fz - 34) / 2 + 2), sideLabel(78, -1, -35.6, (fz - 34) / 2 + 2));
  for (const sg of [-1, 1]) { const pr = stadium(24, 25, 40, 12, BLACK, 2); pr.position.set(0, sg * 30, fz - 40); g4.add(pr); }
  g4.add(along(stepper(28, 28), 'y', 0, 37, fz));                                                       // silnik JT5
  const g5 = new THREE.Group(); g5.position.z = fz; g4.add(g5);
  g5.add(cylY(21, 47, SATIN)); g5.add(cylY(15, 3, RED, -37.5));
  g5.add(cylZ(22, KIN.L6 * 0.45 - 16, BLACK, 21, 16));
  const g6 = new THREE.Group(); g6.position.z = KIN.L6 * 0.45; g5.add(g6);
  g6.add(cylZ(22.5, 3, RED, 22.5, 0));
  g6.add(cylZ(21, KIN.L6 * 0.55 - 3, ALU, 21, 3));
  for (let i = 0; i < 4; i++) { const b = cylZ(2.4, 1.5, STEEL, 2.4, KIN.L6 * 0.55, 10); const a = i * Math.PI / 2 + Math.PI / 4; b.position.set(Math.cos(a) * 15, Math.sin(a) * 15, 0); g6.add(b); }
  // chwytak szczękowy pneumatyczny: czarny korpus, czerwone szczęki, złączki pneumatyczne
  const grip = new THREE.Group(); grip.position.z = KIN.L6 * 0.55; g6.add(grip);
  grip.add(cylZ(20, 6, DARKMET, 20, 0));
  grip.add(rbox(64, 34, 22, 5, BLACK, 6));
  for (const dx of [-12, 12]) { const f = cylY(3.5, 12, ALU, 22); f.position.set(dx, 0, 16); grip.add(f); const t = cylY(2.6, 30, new THREE.MeshStandardMaterial({ color: C(0x2f6fd6), roughness: 0.4 }), 42); t.position.set(dx, 0, 16); grip.add(t); }
  const rail = mesh(new THREE.BoxGeometry(70, 10, 4), DARKMET); rail.position.z = 30; grip.add(rail);
  const finger = () => { const g = new THREE.Group(); const a = mesh(new THREE.BoxGeometry(10, 22, 12), DARKMET); a.position.z = 34; const b = mesh(new THREE.BoxGeometry(7, 18, 34), RED); b.position.z = 55; g.add(a, b); return g; };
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
    } else if (PATTERNS[kind]) { // kartki z zadań CKE: kartka pozioma, układ „u” w prawo, „v” do przodu robota
      const sh = sheetOf(kind); c.width = sh.V * k; c.height = sh.U * k; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.setTransform(0, k, k, 0, 0, 0); const P = PATTERNS[kind];
      const txt = (u, v, t, size, col = '#1b1e22') => { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.translate(v * k, u * k); x.rotate(Math.PI / 2); x.fillStyle = col; x.font = `${size * k}px Arial,sans-serif`; x.fillText(t, 0, 0); x.restore(); };
      const line = (pts, w, col) => { x.beginPath(); pts.forEach(([u, v], i) => i ? x.lineTo(u, v) : x.moveTo(u, v)); x.lineWidth = w; x.strokeStyle = col; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); };
      // w PATTERNS u = współrzędna „w prawo”, v = „w górę” na kartce; transformacja płótna robi z tego obrót kartki
      if (P.points) {
        const pt = i => { const q = P.points[i - 1]; return [q[1], q[2]]; };
        const arc = (a, b, c2) => { // łuk przez 3 punkty (u,v)
          const [ax, ay] = pt(a), [bx, by] = pt(b), [cx, cy] = pt(c2); const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
          const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d, uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
          const r = Math.hypot(ax - ux, ay - uy); const an = (px, py) => Math.atan2(py - uy, px - ux); const a0 = an(ax, ay), a1 = an(bx, by), a2 = an(cx, cy);
          const ccw = ((a1 - a0 + 4 * Math.PI) % (2 * Math.PI)) < ((a2 - a0 + 4 * Math.PI) % (2 * Math.PI));
          const out = []; let span = ((ccw ? a2 - a0 : a0 - a2) + 4 * Math.PI) % (2 * Math.PI); for (let i = 0; i <= 48; i++) { const t = a0 + (ccw ? 1 : -1) * span * i / 48; out.push([ux + r * Math.cos(t), uy + r * Math.sin(t)]); } return out;
        };
        const segs = P.path.map(s => s[0] === 'L' ? s.slice(1).map(pt) : arc(s[1], s[2], s[3]));
        for (const sg of segs) line(sg, 0.9, '#111');
        P.points.forEach(([n, u, v]) => { x.beginPath(); x.arc(u, v, 2.2, 0, 7); x.fillStyle = '#c8161d'; x.fill(); txt(u + 2.5, v + 3, n, 7.5, '#000'); });
        txt(6, sheetOf(kind).V - 4, P.label || '', 6, '#000');
      }
      for (const fr of P.frames || []) {
        const [ou, ov] = fr.o, s = fr.s; const to = (a, b) => [ou + s * a, ov + s * b];
        line([to(-8, 0), to(150, 0)], 0.8, '#000'); line([to(0, -8), to(0, 130)], 0.8, '#000');
        line([to(144, 3), to(150, 0), to(144, -3)], 0.8, '#000'); line([to(-3, 124), to(0, 130), to(3, 124)], 0.8, '#000');
        const [xu, xv] = to(152, -3), [yu, yv] = to(-6, 132), [zu, zv] = to(-7, -8);
        txt(xu, xv, 'X', 8, '#000'); txt(yu, yv, 'Y', 8, '#000'); txt(zu, zv, '0', 7, '#000'); const [nu, nv] = to(10, -12); txt(nu - (s < 0 ? 80 : 0), nv, fr.name, 5.2, '#000');
        for (const f of P.figs.filter(f => f.f === P.frames.indexOf(fr))) {
          if (f.square) { const [a, b, L] = f.square; line([to(a, b), to(a + L, b), to(a + L, b + L), to(a, b + L), to(a, b)], 0.7, '#000'); }
          if (f.circle) { const [cu, cv, r] = f.circle; const c0 = to(cu, cv); x.beginPath(); x.arc(c0[0], c0[1], r, 0, 7); x.lineWidth = 0.7; x.strokeStyle = '#000'; x.stroke(); }
          if (f.poly) line([...f.poly, f.poly[0]].map(([a, b]) => to(a, b)), 0.7, '#000');
        }
      }
      x.setTransform(1, 0, 0, 1, 0, 0);
    } else if (kind === 'pallet') {
      x.fillStyle = '#d7e8f8'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#3b6ea5'; x.lineWidth = 8;
      for (const i of [0, 1]) for (const j of [0, 1]) x.strokeRect((0.08 + i * 0.5) * c.width, (0.08 + j * 0.5) * c.height, 0.34 * c.width, 0.34 * c.height);
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.userData = { canvas: c }; return texCache[kind] = t;
  }
  function objMesh(o) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.obj = o;
    const m = new THREE.MeshPhysicalMaterial({ color: C(o.color), roughness: o.type === 'plate' ? 0.45 : 0.4, metalness: o.type === 'plate' ? 0.5 : 0, clearcoat: o.grip ? 0.4 : 0 });
    let part;
    if (o.type === 'cyl') { const geo = new THREE.CylinderGeometry(o.w / 2, o.w / 2, o.h, 48); geo.rotateX(Math.PI / 2); part = mesh(geo, m); g.add(part); }
    else if (o.type === 'box') {
      const t = 4; const pieces = [[o.w, o.d, t, 0, 0, -o.h / 2 + t / 2], [t, o.d, o.h, -o.w / 2 + t / 2, 0, 0], [t, o.d, o.h, o.w / 2 - t / 2, 0, 0], [o.w, t, o.h, 0, -o.d / 2 + t / 2, 0], [o.w, t, o.h, 0, o.d / 2 - t / 2, 0]];
      for (const [w, d, h, x, y, z] of pieces) { const p = mesh(new THREE.BoxGeometry(w, d, h), m); p.position.set(x, y, z); g.add(p); }
    } else if (o.type === 'wmag' || o.type === 'drop' || o.type === 'toolmag') {
      const t = o.type === 'toolmag' ? 10 : o.type === 'wmag' ? 7 : 4; const pieces = [[o.w, o.d, 3, 0, 0, -o.h / 2 + 1.5], [t, o.d, o.h, -o.w / 2 + t / 2, 0, 0], [t, o.d, o.h, o.w / 2 - t / 2, 0, 0], [o.w, t, o.h, 0, -o.d / 2 + t / 2, 0], [o.w, t, o.h, 0, o.d / 2 - t / 2, 0]];
      for (const [w, d, h, x, y, z] of pieces) { const p = mesh(new THREE.BoxGeometry(w, d, h), m); p.position.set(x, y, z); g.add(p); }
      if (o.type === 'drop') { const fm = mesh(new THREE.BoxGeometry(o.w + 16, o.d + 16, 4), m); fm.position.z = -o.h / 2 + 2; g.add(fm); }
      if (o.type === 'wmag') { // czujnik pojemnościowy M12 z diodą
        const sb = mesh(new THREE.CylinderGeometry(6, 6, 42, 24), new THREE.MeshStandardMaterial({ color: C(0x3c4248), metalness: 0.6, roughness: 0.4 })); sb.position.set(0, -o.d / 2 - 19, 0); g.add(sb);
        const led = new THREE.MeshStandardMaterial({ color: C(0x6b3a00), emissive: C(0xff8a00), emissiveIntensity: 0 }); const l = mesh(new THREE.CylinderGeometry(6.2, 6.2, 6, 24), led); l.position.set(0, -o.d / 2 - 43, 0); g.add(l); g.userData.sensor = led;
      }
    } else if (o.type === 'pen') {
      const hold = mesh(new THREE.BoxGeometry(o.w, o.d, 30), m); hold.position.z = o.h / 2 - 15; g.add(hold);
      const bg = new THREE.CylinderGeometry(5, 5, o.h - 38, 24); bg.rotateX(Math.PI / 2); const body = mesh(bg, new THREE.MeshStandardMaterial({ color: C(0x2b3f63), roughness: 0.35, clearcoat: 0.3 })); body.position.z = (o.h / 2 - 30 + (-o.h / 2 + 8)) / 2; g.add(body);
      const cg = new THREE.ConeGeometry(5, 8, 24); cg.rotateX(-Math.PI / 2); const tip = mesh(cg, new THREE.MeshStandardMaterial({ color: C(0x13305e), roughness: 0.5 })); tip.position.z = -o.h / 2 + 4; g.add(tip);
    } else if (o.type === 'panel') {
      part = mesh(new THREE.BoxGeometry(o.w, o.d, o.h), m); g.add(part); const lamps = {};
      const items = [['S1', 0x1fa64a, 'btn'], ['S2', 0xd42a20, 'btn'], ['H1', 0x23c55e, 'lamp'], ['H2', 0xff3b30, 'lamp'], ['H3', 0x23c55e, 'lamp']];
      const glows = {};
      items.forEach(([n, col, kind], i) => {
        const xx = o.w / 2 - 22 - i * (o.w - 44) / 4;
        const ring = mesh(new THREE.CylinderGeometry(18, 18, 5, 32), new THREE.MeshStandardMaterial({ color: C(0xd8dce0), metalness: 0.6, roughness: 0.3 })); ring.rotation.x = Math.PI / 2; ring.position.set(xx, 0, o.h / 2 + 2.5); g.add(ring);
        const mat = new THREE.MeshStandardMaterial({ color: C(col), roughness: 0.3, emissive: C(col), emissiveIntensity: 0.08 });
        const geo = kind === 'btn' ? new THREE.CylinderGeometry(14, 14, 9, 32) : new THREE.SphereGeometry(14, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
        const e = mesh(geo, mat); e.rotation.x = Math.PI / 2; e.position.set(xx, 0, o.h / 2 + (kind === 'btn' ? 7 : 4)); g.add(e); lamps[n] = mat;
        if (kind === 'lamp') { const gl = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: C(col), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gl.position.set(xx, 0, o.h / 2 + 8); gl.visible = false; gl.raycast = () => {}; g.add(gl); glows[n] = gl; }
        const lb = label3d(n, kind === 'btn' ? 'rgba(20,22,26,.85)' : 'rgba(20,22,26,.85)', '#fff', 15); lb.position.set(xx, -o.d / 2 - 14, o.h / 2 + 12); g.add(lb);
      });
      g.userData.lamps = lamps; g.userData.glows = glows;
    } else if (o.type === 'board') { // własne płótno kartki – pisak rysuje po nim
      const base = patternTex(o.pattern && PATTERNS[o.pattern] ? o.pattern : 'board').userData.canvas;
      const c = document.createElement('canvas'); c.width = base.width; c.height = base.height; const cx = c.getContext('2d'); cx.drawImage(base, 0, 0);
      const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const kx = c.width / o.w, ky = c.height / o.d;
      inkBoards.set(o, { line(a, b) { cx.beginPath(); cx.moveTo((a[0] + o.w / 2) * kx, (o.d / 2 - a[1]) * ky); cx.lineTo((b[0] + o.w / 2) * kx, (o.d / 2 - b[1]) * ky); cx.strokeStyle = '#0b3fd1'; cx.lineWidth = 1.1 * kx; cx.lineCap = 'round'; cx.stroke(); tex.needsUpdate = true; }, clear() { cx.drawImage(base, 0, 0); tex.needsUpdate = true; } });
      const topM = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); // kartka zawsze jasna i czytelna
      part = mesh(new THREE.BoxGeometry(o.w, o.d, o.h), [m, m, m, m, topM, m]); part.receiveShadow = false; g.add(part);
    } else if (o.type === 'pallet') {
      const topM = new THREE.MeshStandardMaterial({ map: patternTex(o.type), roughness: 0.8, color: C(o.color) });
      part = mesh(new THREE.BoxGeometry(o.w, o.d, o.h), [m, m, m, m, topM, m]); g.add(part);
    } else { part = mesh(new THREE.BoxGeometry(o.w, o.d, o.h), m); g.add(part); }
    const LBL = { pallet: 'PALETA', wmag: 'B1 · MAG. DETALU', drop: 'MAG. OPADOWY', toolmag: 'MAG. NARZĘDZI' }[o.type];
    if (LBL) { const lb = label3d(LBL, 'rgba(15,60,140,.85)', '#fff', 13); lb.position.set(-o.w / 2 - 12, 0, -o.h / 2 + 2); g.add(lb); }
    g.traverse(c => { if (c.isMesh) c.userData.obj = o; });
    const sel = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(o.w + 4, o.d + 4, o.h + 4)), new THREE.LineBasicMaterial({ color: 0xe0393e, depthTest: false, transparent: true }));
    sel.renderOrder = 4; sel.visible = false; sel.raycast = () => {}; g.add(sel); g.userData.sel = sel;
    return g;
  }
  const inkBoards = new Map();
  window.syncObjMeshes = () => { while (objRoot.children.length) objRoot.remove(objRoot.children[0]); inkBoards.clear(); for (const o of objs) objRoot.add(objMesh(o)); };
  syncObjMeshes();

  // ślad TCP
  const TN = 5000; const tbuf = new Float32Array(TN * 3); const tgeo = new THREE.BufferGeometry(); tgeo.setAttribute('position', new THREE.BufferAttribute(tbuf, 3)); tgeo.setDrawRange(0, 0);
  const trail = new THREE.Line(tgeo, new THREE.LineBasicMaterial({ color: 0xe0393e })); trail.frustumCulled = false; root.add(trail);
  let tn = 0, lastP = null;
  let lastInk = null; window.clearInk = () => { lastInk = null; inkBoards.forEach(b => b.clear()); };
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
  $('v-top').onclick = () => { tgt.set(170, 0, 0); az = -Math.PI / 2; el = 1.55; dist = 1450; setCam(); }; // jak rysunek CKE: przód robota do góry
  let showTrail = true;
  $('v-trail').onclick = e => { showTrail = !showTrail; trail.visible = showTrail; e.target.classList.toggle('on', showTrail); };
  $('v-pts').onclick = e => { ptGroup.visible = !ptGroup.visible; e.target.classList.toggle('on', ptGroup.visible); };
  $('v-clear').onclick = () => { tn = 0; tgeo.setDrawRange(0, 0); clearInk(); };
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
    const closed = sim.gripClosed; const gap = closed ? (heldObj ? Math.min(heldObj.w, heldObj.d) : 8) : 46;
    fA.position.x = -(gap / 2 + 3); fB.position.x = gap / 2 + 3;
    if (heldObj) heldObj.m = M.mul(gripFrame(), gripRel);
    for (const g of objRoot.children) {
      const o = g.userData.obj; g.matrix.copy(toM4(o.m)); g.userData.sel.visible = o === selObj;
      if (g.userData.lamps) for (const [n, mat] of Object.entries(g.userData.lamps)) { const on = n[0] === 'H' ? sim.sig(station.lamps[n]) : (n === 'S1' ? sim.sig(station.S1) : !sim.sig(station.S2)); mat.emissiveIntensity = on ? (n[0] === 'H' ? 3.2 : 0.9) : 0.08; if (g.userData.glows[n]) g.userData.glows[n].visible = on; }
      if (g.userData.sensor) g.userData.sensor.emissiveIntensity = sim.sig(o.sig || 1003) ? 3 : 0;
    }
    // ślad pisaka na kartce (koniec narzędzia dotyka kartki)
    if (heldObj && heldObj.type === 'pen') {
      const m = heldObj.m, hh = heldObj.h / 2, tip = [m[3] - m[2] * hh, m[7] - m[6] * hh, m[11] - m[10] * hh]; let hit = null;
      for (const b of objs) { if (b.type !== 'board') continue; const dx = tip[0] - b.m[3], dy = tip[1] - b.m[7], c = b.m[0], s2 = b.m[4]; const lx = c * dx + s2 * dy, ly = -s2 * dx + c * dy; const topZ = b.m[11] + b.h / 2; if (Math.abs(lx) < b.w / 2 && Math.abs(ly) < b.d / 2 && tip[2] <= topZ + 0.8 && tip[2] > topZ - 6) hit = { b, p: [lx, ly] }; }
      if (hit) { const ib = inkBoards.get(hit.b); if (lastInk && lastInk.b === hit.b) { if (Math.hypot(hit.p[0] - lastInk.p[0], hit.p[1] - lastInk.p[1]) > 0.4) { ib && ib.line(lastInk.p, hit.p); lastInk = hit; } } else { ib && ib.line(hit.p, hit.p); lastInk = hit; } }
      else lastInk = null;
    } else lastInk = null;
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


// ---------- stanowisko CKE: przyciski S1/S2, lampki H1-H3, czujnik B1 ----------
function holdBtn(el, sig, pressedVal) {
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} el.classList.add('held'); sim.setSig(sig(), pressedVal); const up = () => { el.classList.remove('held'); sim.setSig(sig(), !pressedVal); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
}
holdBtn($('stn-s1'), () => station.S1, true);
holdBtn($('stn-s2'), () => station.S2, false); // S2 = NC: wciśnięty → wejście OFF
function stationUI() {
  const has = objs.some(o => o.type === 'panel' || o.type === 'wmag');
  $('stn').classList.toggle('hide', !has); if (!has) return;
  $('stn-t').textContent = station.task ? 'Zad. ' + station.task : 'Stanowisko';
  const L = station.lamps; $('stn-h1').className = sim.sig(L.H1) ? 'g' : ''; $('stn-h2').className = sim.sig(L.H2) ? 'r' : ''; $('stn-h3').className = sim.sig(L.H3) ? 'g' : '';
  const wm = objs.find(o => o.type === 'wmag'); $('stn-b1').className = wm && sim.sig(wm.sig || 1003) ? 'o' : '';
}
// czujnik pojemnościowy: wykrywa detal leżący w magazynie
function sensors() {
  for (const w of objs) {
    if (w.type !== 'wmag') continue;
    const occ = objs.some(p => p.grip && p !== heldObj && Math.abs(p.m[3] - w.m[3]) < w.w / 2 && Math.abs(p.m[7] - w.m[7]) < w.d / 2 && p.m[11] - p.h / 2 < w.m[11] + w.h / 2 - 5);
    const sg = w.sig || 1003; if (sim.sig(sg) !== occ) sim.setSig(sg, occ);
  }
}
if (station.task || objs.some(o => o.type === 'panel')) { if (!sim.inp[station.S2]) sim.inp[station.S2] = true; }

// ---------- zakładka Egzamin (CKE ELM.08: zadania 110, 111, 112) ----------
let examSel = station.task || '110'; const quiz = {};
function setGripSigs(close, open) { sim.gripSig = close; sim.gripOpenSig = open; $('s-grip').value = close; $('s-grip2').value = open; save(); }
function loadTaskStation(id) {
  const T = TASKS[id]; if (!T) return;
  sim.abort(); heldObj = null; objs.length = 0; objSeq = 1; selObj = null;
  for (const [type, x, y, zb, rz, over] of T.scene) { const o2 = { ...over }; if (type === 'board' && o2.pattern) { const sh = sheetOf(o2.pattern); o2.w = sh.V; o2.d = sh.U; } objs.push(makeObj(type, x, y, zb, rz, o2)); }
  station = { task: id, lamps: { ...T.lamps }, S1: 1001, S2: 1002 }; saveStation();
  setGripSigs(T.grip.close, T.grip.open);
  for (let n = 1; n <= 16; n++) sim.out[n] = false;
  for (let n = 1001; n <= 1008; n++) sim.inp[n] = false; sim.inp[1002] = true;
  if (T.penInGripper) { // pisak w uchwycie już zamontowany w chwytaku
    const pen = makeObj('pen', 0, 0, 0, 0, { name: 'Pisak w uchwycie (w chwytaku)' }); objs.push(pen);
    sim.out[T.grip.open] = false; sim.out[T.grip.close] = true; sim.gripClosed = true;
    heldObj = pen; gripRel = M.Rx(180); pen.m = M.mul(gripFrame(), gripRel);
  } else { sim.out[T.grip.close] = false; sim.out[T.grip.open] = true; sim.gripClosed = false; }
  saveScene(); if (R3) { syncObjMeshes(); window.clearInk && clearInk(); } renderObjPanel(); stationUI();
  sim.log(`Stanowisko zadania ${id} gotowe. Wejścia: S1 = 1001, S2 = 1002 (NC)${id === '110' ? ', B1 = 1003' : ''}. Wyjścia: H1 = ${T.lamps.H1}, H2 = ${T.lamps.H2}, H3 = ${T.lamps.H3}; chwytak: ${T.grip.close} = ON (zamknij), ${T.grip.open} = OFF (otwórz).`, 'sys');
  sim.changed(); renderExam();
}
async function loadTaskSolution(id) {
  const sol = solution(id); if (!sol) return;
  if (!(await ask(`Wczytać przykładowe rozwiązanie zadania ${id}? Obecne programy i punkty zostaną zastąpione.`, '', { noInput: true }))) return;
  if (station.task !== id) loadTaskStation(id);
  sim.abort(); sim.programs = {}; sim.vars = {};
  for (const [k, src2] of Object.entries(sol.programs)) sim.programs[k] = { src: src2 };
  for (const [k, v] of Object.entries(sol.points)) sim.vars[k] = { T: true, m: M.fromXYZOAT(v) };
  sim.prime = sol.prime; selProg = sol.prime; sim.home = [0, 0, 90, 0, 90, 0]; sim.toolNo = 1; sim.toolM = null;
  let bad = 0; userProgs().forEach(n => bad += upload(n, true));
  loadEditor(); sim.emit('vars'); save(); sim.changed();
  sim.log(`Wczytano rozwiązanie zadania ${id} (program ${sol.prime}${bad ? ', BŁĘDY: ' + bad : ''}). Uruchom: A+HOME (zerowanie) → REPEAT → Cycle Start.${id !== '110' ? ' Cykl startuje przyciskiem S1 (na dole widoku 3D). Zmień h = 5 na h = 0, aby pisak rysował po kartce.' : ' W punkcie P7 naciśnij S1.'}`, 'sys');
}
function renderExam() {
  const T = TASKS[examSel];
  const ioRows = (list) => list.map(([n, sg, d]) => `<tr><td><b>${n}</b></td><td class="sig">${sg}</td><td>${esc(d)}</td></tr>`).join('');
  const q = quiz[examSel] || (quiz[examSel] = { a: {}, checked: false });
  const lampNote = T.lampsFixed ? (station.task === examSel && station.lamps.H1 !== T.lampsFixed.H1 ? `<p class="warn">Okablowanie H1/H2 jest zamienione (usterka z zadania). <button id="ex-fix">Napraw okablowanie (H1 → X4:1, H2 → X4:2)</button></p>` : (station.task === examSel ? '<p class="ok">Okablowanie H1/H2 naprawione.</p>' : '')) : '';
  $('p-exam').innerHTML = `<h3>Egzamin ELM.08 – zadania z arkuszy CKE</h3>
  <div class="days">${Object.entries(TASKS).map(([id, t]) => `<button data-ex="${id}" class="${id === examSel ? 'sel' : ''}">Zadanie ${id}<br><small>${t.days.join(', ')}</small></button>`).join('')}</div>
  <div class="card"><b>${esc(T.title)}</b>${T.summary}${lampNote}
   <div class="row"><button class="pri" id="ex-load">Ustaw stanowisko od nowa</button><button id="ex-sol">Wczytaj przykładowe rozwiązanie</button></div>
   <p class="mut">Stanowisko jak na rysunku 1 z arkusza CKE: płyta 500×800 mm, po prawej kolumna S1, S2, H1, H2, H3 i listwy X3/X4, po lewej X5/X6, przekaźniki K1–K3, PLC i zasilacz 24 V. ${examSel === '110' ? 'W zad. 110 rysunek CKE nie jest w skali – odległości do przodu są skrócone o 20 %, żeby wszystko było w zasięgu.' : 'Kartka A4 leży na osi robota, środek 350 mm przed osią JT1 (jak na rysunku).'} S1 i S2 możesz też klikać na dole widoku 3D.</p></div>
  <div class="card"><b>Przypisanie sygnałów (schemat CKE: X3 → wejścia, X4 → wyjścia)</b>
   <table><tr><th></th><th>Sygnał AS</th><th>Opis</th></tr>${ioRows(TASK_IO.in.slice(0, 3))}${ioRows(TASK_IO.out.slice(0, 5))}</table>
   <p class="mut">Wg schematu CKE: X3 = wejścia cyfrowe robota 1–8 → <b>1001…1008</b>, X4 = wyjścia cyfrowe robota 1–8 → <b>1…8</b>. Chwytak: <code>SIGNAL -5, 4</code> = chwytak ON (zamknij), <code>SIGNAL -4, 5</code> = chwytak OFF (otwórz); działa też CLOSEI/OPENI.</p></div>
  <div class="card"><b>Kolejność pracy na egzaminie</b><ol>
   <li>Sprawdź E-STOP (zwolniony), <b>RESET</b>. Zgłoś włączenie zasilania i powietrza.</li>
   <li><b>A + HOME</b> na pendancie → zerowanie (włącza MOTOR ON, osie do 0°). Potem <b>HOME</b> (z ENABLE).</li>
   <li>Przełącznik na <b>TEACH</b>, trzymaj <b>ENABLE</b>, jog (JOINT/BASE/TOOL), ucz punkty: <b>REC</b> / <b>POS MOD</b> albo HERE w terminalu.</li>
   <li>Napisz program, <b>Upload</b>, test w <b>CHECK</b> (GO/CHECK lub Step) przy <b>10 %</b> (Monitor speed).</li>
   <li>Przełącznik na <b>REPEAT</b>, prędkość wg zadania (min. 20 %), <b>A + CONT</b> (CYCLE START).</li>
   <li>Wypełnij tabelę TAK/NIE.</li></ol></div>
  <div class="card"><b>Tabela 1 – sprawdź się</b><table>${T.table.map(([qq, ans, why], i) => `<tr><td>${i + 1}</td><td>${esc(qq)}${q.checked ? `<br><span class="${q.a[i] === ans ? 'ok' : 'bad'}">${q.a[i] === ans ? '✓ dobrze' : '✗ poprawnie: ' + ans}</span> <span class="mut">${esc(why)}</span>` : ''}</td><td><select data-q="${i}"><option value="">–</option><option ${q.a[i] === 'TAK' ? 'selected' : ''}>TAK</option><option ${q.a[i] === 'NIE' ? 'selected' : ''}>NIE</option></select></td></tr>`).join('')}</table>
   <div class="row"><button id="ex-check">Sprawdź odpowiedzi</button><button id="ex-clear">Wyczyść</button></div>
   <p class="mut">Odpowiedzi dotyczą wzorcowego rozwiązania – jeśli Twój program działa inaczej (np. inna prędkość), odpowiedź może być inna.</p></div>
  <div class="card"><b>Przykładowy kod (rozwiązanie zadania ${examSel})</b>
   <p class="mut">Przetestowany w symulatorze. „Wczytaj przykładowe rozwiązanie” wgrywa go razem z punktami do robota.</p>
   ${(() => { const sol = solution(examSel); return Object.entries(sol.programs).map(([n, src2]) => `<details ${n === sol.prime ? 'open' : ''}><summary>.PROGRAM ${n}()</summary><pre class="code">${esc(src2)}</pre></details>`).join('') + (Object.keys(sol.points).length ? `<details><summary>Punkty (${Object.keys(sol.points).length})</summary><pre class="code">${esc(Object.entries(sol.points).map(([k, v]) => k.padEnd(6) + v.join(', ')).join('\n'))}</pre></details>` : ''); })()}</div>`;
}
$('p-exam').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ex) switchTask(b.dataset.ex);
  else if (b.id === 'ex-load') loadTaskStation(examSel);
  else if (b.id === 'ex-sol') loadTaskSolution(examSel);
  else if (b.id === 'ex-fix') { station.lamps = { ...TASKS[examSel].lampsFixed }; saveStation(); sim.log('Okablowanie lampek naprawione: H1 = 9 (X4:1), H2 = 10 (X4:2).', 'sys'); renderExam(); }
  else if (b.id === 'ex-check') { quiz[examSel].checked = true; renderExam(); }
  else if (b.id === 'ex-clear') { quiz[examSel] = { a: {}, checked: false }; renderExam(); }
});
$('p-exam').addEventListener('change', e => { const sl = e.target.closest('select[data-q]'); if (!sl) return; quiz[examSel].a[+sl.dataset.q] = sl.value; });
// ---------- przełącznik zadań: każde zadanie ma własną scenę, stanowisko, programy i punkty ----------
const WS_STORE = 'astrener.ws.v1';
let ws = {}; try { ws = JSON.parse(localStorage.getItem(WS_STORE) || '{}') || {}; } catch (e) {}
const curTaskKey = () => station.task || 'free';
function starterProgram(id) {
  const T = TASKS[id], name = id === '110' ? 'zad110' : 'egzamin';
  const src = `; ELM.08 – zadanie ${id}: ${T.title}
; Polecenie: zakładka Egzamin (po lewej). Wejścia (X3): S1 = 1001, S2 = 1002 (NC), B1 = 1003
; Wyjścia (X4): H1 = 1, H2 = 2, H3 = 3. Chwytak: SIGNAL -5, 4 = zamknij (ON), SIGNAL -4, 5 = otwórz (OFF)
HOME
; tu napisz swój program
HOME
`;
  return { name, src };
}
function snapshotWS() { saveScene(); let scene = null; try { scene = JSON.parse(localStorage.getItem(SCENE_STORE) || 'null'); } catch (e) {} ws[curTaskKey()] = { sim: sim.serialize(), scene, station: { ...station } }; try { localStorage.setItem(WS_STORE, JSON.stringify(ws)); } catch (e) {} }
function switchTask(id) {
  if (id !== 'free' && !TASKS[id]) return;
  if (id !== 'free') examSel = id;
  if (id === curTaskKey()) { renderExam(); taskSwUI(); return; }
  sim.abort(); snapshotWS();
  const w = ws[id]; heldObj = null; selObj = null;
  if (w && w.sim && w.scene) { // powrót do zadania: dokładnie tak, jak je zostawiłeś
    const j = sim.j.slice(); sim.load(w.sim); sim.j = j;
    station = { ...w.station }; saveStation();
    objs.length = 0; for (const o of w.scene) if (OBJ_TYPES[o.type]) objs.push(o); objSeq = Math.max(0, ...objs.map(o => o.id)) + 1;
    for (let n = 1; n <= 16; n++) sim.out[n] = false; sim.gripClosed = false;
    restoreHeld(); saveScene(); if (R3) { syncObjMeshes(); window.clearInk && clearInk(); } renderObjPanel(); stationUI();
  } else if (id === 'free') {
    sim.programs = {}; sim.vars = {}; loadExample(); setGripSigs(1, 0); resetCubes();
  } else { // pierwsze otwarcie zadania: stanowisko z arkusza + pusty program z nagłówkiem
    loadTaskStation(id);
    const st = starterProgram(id); sim.programs = { [st.name]: { src: st.src } }; sim.vars = {}; sim.prime = st.name;
    sim.home = [0, 0, 90, 0, 90, 0]; sim.toolNo = 1; sim.toolM = null;
  }
  selProg = sim.prime || Object.keys(sim.programs)[0] || null;
  loadEditor(); progList && progList(); sim.emit('vars'); save(); sim.changed(); renderExam(); taskSwUI();
  sim.log(id === 'free' ? 'Tryb wolny (bez zadania): przykładowa scena i program.' : `Przełączono na zadanie ${id}: stanowisko, kartka, lampki, programy i punkty tego zadania. Polecenie: zakładka Egzamin.`, 'sys');
}
function taskSwUI() { document.querySelectorAll('#tasksw button').forEach(b => b.classList.toggle('sel', b.dataset.task === curTaskKey())); }
$('tasksw').addEventListener('click', e => { const b = e.target.closest('button[data-task]'); if (b) switchTask(b.dataset.task); });
$('stn-t').onclick = () => showTab('exam');
renderExam();
if (firstRun) { loadTaskStation('110'); const st = starterProgram('110'); sim.programs = { [st.name]: { src: st.src } }; sim.vars = {}; sim.prime = selProg = st.name; save(); }
taskSwUI();

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  sim.tick(dt); sensors();
  liveNumbers(); stationUI(); if (R3) R3.draw();
  if (sim.run || sim.motion || sim.jog) { pendScreen(); curLine(); lamps(); }
  requestAnimationFrame(loop);
}

// ---------- start ----------
buildJogRows(); renderPoints(); renderVars(); homeTool(); loadEditor(); showTab(curTab);
$('j-sd').value = sim.jogCfg.stepDist; $('j-ss').value = sim.jogCfg.stepSpeed;
sim.log('AS Trener – symulator. Zacznij od zerowania: na pendancie A + HOME (albo Control → Zeroing, albo ZZERO w terminalu). Wpisz HELP w terminalu.', 'sys');
try { init3d(); } catch (e) { console.error(e); $('vload') && ($('vload').textContent = 'Widok 3D niedostępny: ' + e.message); }
requestAnimationFrame(loop);
}
