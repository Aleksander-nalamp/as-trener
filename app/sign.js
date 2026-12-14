// Podpis „ad-hoc” aplikacji na Maca. Bez niego macOS na innym komputerze (po pobraniu z internetu)
// pokazuje „aplikacja jest uszkodzona” i nie pozwala jej otworzyć. Z podpisem ad-hoc da się ją otworzyć
// przez Ustawienia systemowe → Prywatność i ochrona → „Otwórz mimo to” (płatny certyfikat Apple nie jest potrzebny).
const { execFileSync } = require('child_process'); const fs = require('fs'), path = require('path');
if (process.platform !== 'darwin') { console.log('sign.js: pomijam (nie macOS)'); process.exit(0); }
const rel = path.join(__dirname, '..', 'release');
for (const d of fs.readdirSync(rel)) {
  if (!/darwin/.test(d)) continue;
  const appDir = path.join(rel, d, 'AS Trener.app'); if (!fs.existsSync(appDir)) continue;
  execFileSync('xattr', ['-cr', appDir]);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appDir], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appDir], { stdio: 'inherit' });
  console.log('Podpisano (ad-hoc):', d);
}
