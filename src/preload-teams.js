// Runs inside each Teams page. Prefixes desktop notifications with the account
// name and makes clicking a notification jump to the right account.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__teamsMulti', {
  name: () => ipcRenderer.sendSync('teams:account-name'),
  focus: () => ipcRenderer.send('teams:focus-me'),
});

function patchNotifications() {
  const N = window.Notification;
  if (!N || N.__teamsMultiPatched) return;
  class TMNotification extends N {
    constructor(title, opts) {
      let name = '';
      try { name = window.__teamsMulti.name(); } catch {}
      super(name ? `[${name}] ${title}` : title, opts);
      this.addEventListener('click', () => { try { window.__teamsMulti.focus(); } catch {} });
    }
  }
  Object.defineProperty(TMNotification, 'permission', { get: () => N.permission });
  TMNotification.requestPermission = (...a) => N.requestPermission(...a);
  TMNotification.__teamsMultiPatched = true;
  window.Notification = TMNotification;
}

// Electron on Linux has no WebAuthn/passkey UI ("Your device will open a
// security window" never appears and sign-in hangs). Hide WebAuthn so
// Microsoft login falls back to Authenticator push / password / code.
function disableWebAuthn() {
  try { Object.defineProperty(window, 'PublicKeyCredential', { value: undefined, configurable: true, writable: true }); } catch {}
  const c = navigator.credentials;
  if (!c) return;
  const reject = () => Promise.reject(new DOMException('WebAuthn is not supported in this app', 'NotSupportedError'));
  const get = c.get.bind(c);
  const create = c.create.bind(c);
  c.get = (o) => (o && o.publicKey ? reject() : get(o));
  c.create = (o) => (o && o.publicKey ? reject() : create(o));
}

contextBridge.executeInMainWorld({ func: patchNotifications });
contextBridge.executeInMainWorld({ func: disableWebAuthn });
