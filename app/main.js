// Okno aplikacji AS Trener (Electron). Wczytuje jeden plik: web/index.html (zbudowany przez build.py).
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 1000, minHeight: 640,
    title: 'AS Trener', backgroundColor: '#0c0e10', show: false,
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  // linki zewnętrzne otwieraj w przeglądarce, nie w oknie aplikacji
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.loadFile(path.join(__dirname, 'web', 'index.html'));
}

const isMac = process.platform === 'darwin';
Menu.setApplicationMenu(Menu.buildFromTemplate([
  ...(isMac ? [{ label: 'AS Trener', submenu: [{ role: 'about', label: 'O programie' }, { type: 'separator' }, { role: 'hide', label: 'Ukryj' }, { role: 'quit', label: 'Zakończ' }] }] : []),
  { label: 'Plik', submenu: [isMac ? { role: 'close', label: 'Zamknij okno' } : { role: 'quit', label: 'Zakończ' }] },
  { label: 'Edycja', submenu: [{ role: 'undo', label: 'Cofnij' }, { role: 'redo', label: 'Ponów' }, { type: 'separator' }, { role: 'cut', label: 'Wytnij' }, { role: 'copy', label: 'Kopiuj' }, { role: 'paste', label: 'Wklej' }, { role: 'selectAll', label: 'Zaznacz wszystko' }] },
  { label: 'Widok', submenu: [{ role: 'reload', label: 'Odśwież' }, { role: 'resetZoom', label: 'Rozmiar 100%' }, { role: 'zoomIn', label: 'Powiększ' }, { role: 'zoomOut', label: 'Pomniejsz' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Pełny ekran' }, { role: 'toggleDevTools', label: 'Narzędzia deweloperskie' }] },
]));

app.setName('AS Trener');
app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (!isMac) app.quit(); });
