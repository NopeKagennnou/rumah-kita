import path from 'node:path';
import { HouseholdStore } from '../core/household-store.js';
import { createRumahKitaServer } from '../server/index.js';

async function bootstrapDesktopApp() {
  let electron;
  try {
    electron = await import('electron');
  } catch {
    console.error('Electron tidak tersedia. Jalankan npm start untuk membuka versi web.');
    process.exitCode = 1;
    return;
  }

  const { app, BrowserWindow, shell } = electron.default || electron;

  const userDataPath = app.getPath('userData');
  const dbFilePath = path.join(userDataPath, 'rumah-kita-store.json');

  const store = new HouseholdStore({ filePath: dbFilePath });
  const { server } = createRumahKitaServer({ store });

  await app.whenReady();

  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 3080;
    const localUrl = `http://127.0.0.1:${port}`;

    const mainWindow = new BrowserWindow({
      width: 1280,
      height: 840,
      minWidth: 960,
      minHeight: 640,
      title: 'Rumah Kita',
      backgroundColor: '#fcfbf6',
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    mainWindow.loadURL(localUrl);

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://github.com/')) {
        shell.openExternal(url);
      }
      return { action: 'deny' };
    });
  });

  app.on('window-all-closed', () => {
    server.close();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

bootstrapDesktopApp();
