// Pakuje zbudowane aplikacje do plików .zip w ../release (do wysłania komuś)
const { execFileSync } = require('child_process'); const fs = require('fs'), path = require('path');
const rel = path.join(__dirname, '..', 'release');
for (const d of fs.readdirSync(rel)) {
  const full = path.join(rel, d); if (!fs.statSync(full).isDirectory()) continue;
  const out = path.join(rel, d.replace(/ /g, '-') + '.zip'); fs.rmSync(out, { force: true });
  // ditto zachowuje dowiązania i atrybuty wymagane przez aplikacje macOS
  if (process.platform === 'darwin') execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', d, out], { cwd: rel });
  else execFileSync('zip', ['-qry', out, d], { cwd: rel });
  console.log('OK:', path.basename(out));
}
