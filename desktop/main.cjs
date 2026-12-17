// Desktop build: the game in its own window, no browser and no local server needed.
// The built game (vite build -> dist/) is packaged next to this file as game/ and served from app://game/,
// so its pages, modules and audio load exactly as they do on a web server.
//
// Saves: the career save lives in real files under the user's app-data folder
// (Windows: %APPDATA%\Cryptid Hunter\saves\), one file per save key: cryptidhunter.save.json is the career,
// cryptidhunter.save.json.bak its kept last-good copy. The page reaches them through preload.cjs
// (window.cryptidDesktop.storage), which src/save/gameStorage.js prefers over browser storage.
// Every write is atomic (temp file, then rename), so a crash mid-write never leaves a half-written save.

const { app, BrowserWindow, Menu, protocol, net, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

// Packaged: game/ sits next to this file. From the repo (npm run desktop): the fresh vite build in dist/.
const GAME_DIR = fs.existsSync(path.join(__dirname, 'game')) ? path.join(__dirname, 'game') : path.join(__dirname, '..', 'dist');
const ORIGIN = 'app://game';

// The same save folder however the game is started (packaged or from the repo).
app.setName('Cryptid Hunter');
app.setPath('userData', path.join(app.getPath('appData'), 'Cryptid Hunter'));

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

// ---- saves ----
const saveDir = () => path.join(app.getPath('userData'), 'saves');
const keyFile = (key) => path.join(saveDir(), String(key).replace(/[^A-Za-z0-9._-]/g, '_'));

ipcMain.on('save:get', (e, key) => {
  try { e.returnValue = fs.readFileSync(keyFile(key), 'utf8'); } catch { e.returnValue = null; }
});
ipcMain.on('save:set', (e, key, text) => {
  try {
    fs.mkdirSync(saveDir(), { recursive: true });
    const file = keyFile(key), tmp = `${file}.writing`;
    fs.writeFileSync(tmp, String(text), 'utf8');
    fs.renameSync(tmp, file);
    e.returnValue = true;
  } catch (err) { e.returnValue = String(err?.message ?? err); }
});
ipcMain.on('save:remove', (e, key) => {
  try { fs.rmSync(keyFile(key), { force: true }); } catch { /* already gone */ }
  e.returnValue = true;
});
ipcMain.on('save:dir', (e) => { e.returnValue = saveDir(); });

// ---- the window ----
function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 500,
    backgroundColor: '#000000', title: 'Cryptid Hunter', autoHideMenuBar: true, show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',   // the title music can start without a click first
      backgroundThrottling: false,
    },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // F11 toggles fullscreen. (Esc is the game's own: it releases the mouse and pauses.)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); }
  });
  // Stay inside the game: any outside link opens in the player's normal browser instead.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) { event.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); }
  });
  win.loadURL(`${ORIGIN}/`);
  return win;
}

// One copy at a time: two windows would write the same save.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', (req) => {
      const url = new URL(req.url);
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.normalize(path.join(GAME_DIR, rel));
      if (!file.startsWith(GAME_DIR + path.sep)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
    createWindow();
  });
  // QUIT on the title closes the window (window.close()), which ends the game.
  app.on('window-all-closed', () => app.quit());
}
