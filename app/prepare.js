// Kopiuje zbudowany dist/index.html do app/web/ (uruchom wcześniej: python3 build.py w katalogu projektu)
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'dist', 'index.html');
if (!fs.existsSync(src)) { console.error('Brak dist/index.html – uruchom najpierw: python3 build.py'); process.exit(1); }
fs.mkdirSync(path.join(__dirname, 'web'), { recursive: true });
fs.copyFileSync(src, path.join(__dirname, 'web', 'index.html'));
console.log('OK: web/index.html');
