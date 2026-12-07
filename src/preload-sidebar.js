const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tm', {
  getState: () => ipcRenderer.invoke('sidebar:get-state'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onOpenEditor: (cb) => ipcRenderer.on('open-editor', (_e, a) => cb(a)),
  select: (id) => ipcRenderer.send('sidebar:select', id),
  context: (id) => ipcRenderer.send('sidebar:context', id),
  add: (name, color) => ipcRenderer.send('sidebar:add', { name, color }),
  edit: (id, name, color) => ipcRenderer.send('sidebar:edit', { id, name, color }),
  remove: (id) => ipcRenderer.send('sidebar:remove', id),
  reorder: (ids) => ipcRenderer.send('sidebar:reorder', ids),
  overlay: (on, focus) => ipcRenderer.send('sidebar:overlay', on, focus),
});
