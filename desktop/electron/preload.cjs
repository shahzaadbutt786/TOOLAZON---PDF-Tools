const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('toolazonDesktop', {
  isDesktop: true,
  platform: process.platform,
});
