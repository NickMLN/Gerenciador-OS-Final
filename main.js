'use strict';
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path'), fs = require('fs');
const start = require('./server');

app.disableHardwareAcceleration();   // evita tela branca/piscando em placas de vídeo antigas

// Dados e backups ficam fora da pasta do programa (reinstalar/atualizar nunca apaga as OS)
function baseDir() {
  const b = path.join(process.env.ProgramData || 'C:\\ProgramData', 'SistemaOS');
  try { fs.mkdirSync(path.join(b, 'Dados'), { recursive: true }); fs.mkdirSync(path.join(b, 'Backups'), { recursive: true });
        const t = path.join(b, '.w'); fs.writeFileSync(t, '1'); fs.unlinkSync(t); return b; }
  catch (_) { const f = path.join(app.getPath('userData'), 'SistemaOS'); fs.mkdirSync(f, { recursive: true }); return f; }
}
const uniquePath = (dir, name) => { const ext = path.extname(name), base = path.basename(name, ext); let p = path.join(dir, name), i = 1;
  while (fs.existsSync(p)) p = path.join(dir, `${base} (${i++})${ext}`); return p; };

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let win;
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    try {
      const base = baseDir();
      const srv = await start({ dataDir: path.join(base, 'Dados'), backupDir: path.join(base, 'Backups'), indexFile: path.join(__dirname, 'index.html'), assets: { '/vendor/jspdf.umd.min.js': path.join(__dirname, 'jspdf.umd.min.js') },
        configFile: path.join(base, 'config.json'), logFile: path.join(base, 'sistema-os.log') });
      Menu.setApplicationMenu(null);
      win = new BrowserWindow({ width: 1280, height: 820, minWidth: 380, minHeight: 500, show: false, title: 'Controle de OS AUDIOPHONIC',
        backgroundColor: '#f1f4f6', autoHideMenuBar: true,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false },
        ...(fs.existsSync(path.join(__dirname, 'icon.png')) ? { icon: path.join(__dirname, 'icon.png') } : {}) });
      win.once('ready-to-show', () => { win.maximize(); win.show(); });
      win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
      win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`http://127.0.0.1:${srv.port}/`)) e.preventDefault(); });
      // PDF gerado pelo botão "PDF": salva em Downloads e já abre
      win.webContents.session.on('will-download', (e, item) => {
        const p = uniquePath(app.getPath('downloads'), item.getFilename());
        item.setSavePath(p); item.once('done', (_, st) => { if (st === 'completed') shell.openPath(p); });
      });
      win.loadURL(`http://127.0.0.1:${srv.port}/?k=${srv.token}`);
    } catch (e) {
      dialog.showErrorBox('Não foi possível iniciar o Controle de OS', String(e && e.message || e));
      app.quit();
    }
  });
}
