// Desktop build: gives the page its save storage (real files, see main.cjs) and nothing else.
// The shape is the browser's Storage (getItem / setItem / removeItem), so the save code is the same on
// both; src/save/gameStorage.js picks this one when it is here.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cryptidDesktop', {
  storage: {
    getItem: (key) => ipcRenderer.sendSync('save:get', String(key)),
    setItem: (key, value) => {
      const r = ipcRenderer.sendSync('save:set', String(key), String(value));
      if (r !== true) throw new Error(`save failed: ${r}`);
    },
    removeItem: (key) => { ipcRenderer.sendSync('save:remove', String(key)); },
  },
  saveFolder: ipcRenderer.sendSync('save:dir'),
});
