/* MyCAD for Windows – the small, fixed set of desktop functions the page may call (window.mycadDesktop). */
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const info = ipcRenderer.sendSync('info');

contextBridge.exposeInMainWorld('mycadDesktop', Object.freeze({
  version: info.version,
  web: info.web,
  electron: info.electron,
  platform: info.platform,
  test: !!info.test,
  ready: () => ipcRenderer.send('ready'),
  onOpenFile: cb => { ipcRenderer.on('open-file', (_e, m) => cb(m)); },
  onCommand: cb => { ipcRenderer.on('command', (_e, m) => cb(m)); },
  setTitle: t => ipcRenderer.send('set-title', String(t)),
  openDialog: () => ipcRenderer.invoke('open-dialog'),
  recent: () => ipcRenderer.invoke('recent'),
  openRecent: p => ipcRenderer.invoke('open-recent', p),
  openPath: p => ipcRenderer.invoke('open-path', p),
  saveAs: (name, data, dir) => ipcRenderer.invoke('save-dialog', { name, data, dir }),
  writeFile: (path, data) => ipcRenderer.invoke('write-file', { path, data }),
  showFolder: p => ipcRenderer.invoke('show-folder', p),
  fileTypes: on => ipcRenderer.invoke('file-types', !!on),
  googleLogin: sbUrl => ipcRenderer.invoke('google-login', sbUrl),
  join: code => ipcRenderer.invoke('join', code),
  autosave: (name, id, data) => ipcRenderer.invoke('autosave', { name, id, data }),
  openAutosaves: () => ipcRenderer.invoke('open-autosaves'),
  openDownload: () => ipcRenderer.invoke('open-download'),
  updateCheck: () => ipcRenderer.invoke('update-check'),
  updateInstall: () => ipcRenderer.invoke('update-install'),
  pathFor: file => { try { return webUtils.getPathForFile(file) || ''; } catch (_) { return ''; } }
}));
