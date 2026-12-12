const { app, BrowserWindow, shell } = require('electron')
const path = require('path')

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 620,
    title: 'Radyo Akın: Ritim & Darbuka',
    backgroundColor: '#08090C',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.removeMenu()
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://youtube.com')) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('http://127.0.0.1:5173')) {
      event.preventDefault()
      shell.openExternal(url)
    }
  })

  const isDev = !app.isPackaged
  win.loadURL(isDev ? 'http://127.0.0.1:5173' : `file://${path.join(__dirname, 'dist/index.html')}`)
}

app.whenReady().then(createWindow)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
