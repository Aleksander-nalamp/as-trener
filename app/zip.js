// Pakuje zbudowane aplikacje do plików .zip w ../release (do pobrania przez innych) i dokłada instrukcję uruchomienia
const { execFileSync } = require('child_process'); const fs = require('fs'), path = require('path');
const rel = path.join(__dirname, '..', 'release');
const NAMES = { 'AS Trener-darwin-arm64': 'AS-Trener-Mac-Apple-Silicon', 'AS Trener-darwin-x64': 'AS-Trener-Mac-Intel', 'AS Trener-win32-x64': 'AS-Trener-Windows' };
for (const d of fs.readdirSync(rel)) {
  if (!NAMES[d]) continue; const full = path.join(rel, d); if (!fs.statSync(full).isDirectory()) continue;
  const win = /win32/.test(d);
  const txt = fs.readFileSync(path.join(__dirname, 'assets', win ? 'JAK-URUCHOMIC-Windows.txt' : 'JAK-URUCHOMIC-Mac.txt'), 'utf8');
  fs.writeFileSync(path.join(full, 'JAK URUCHOMIĆ.txt'), '﻿' + (win ? txt.replace(/\r?\n/g, '\r\n') : txt));
  const out = path.join(rel, NAMES[d] + '.zip'); fs.rmSync(out, { force: true });
  fs.rmSync(path.join(rel, d.replace(/ /g, '-') + '.zip'), { force: true }); // stare nazwy plików
  // ditto zachowuje dowiązania i podpis wymagane przez aplikacje macOS
  if (process.platform === 'darwin') execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', d, out], { cwd: rel });
  else execFileSync('zip', ['-qry', out, d], { cwd: rel });
  console.log('OK:', path.basename(out));
}
