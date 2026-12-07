// Teams Multi — run several Microsoft Teams (web) accounts side by side.
// Each account lives in its own persistent Chromium session partition, so
// cookies / tokens / IndexedDB never mix. A slim sidebar switches between them.

const {
  app, BaseWindow, WebContentsView, session, ipcMain, Menu, Tray,
  nativeImage, shell, desktopCapturer, dialog, clipboard, nativeTheme,
} = require('electron');
const path = require('path');
const fs = require('fs');

const TEAMS_URL = 'https://teams.microsoft.com/v2/';
const SIDEBAR_W = 68;
const COLORS = ['#6366F1', '#EC4899', '#10B981', '#F59E0B', '#0EA5E9', '#8B5CF6', '#EF4444', '#14B8A6'];
const ICON = path.join(__dirname, '..', 'assets', 'icon-256.png');
const TRAY_ICON = path.join(__dirname, '..', 'assets', 'tray.png');

// Hosts allowed to open popups *inside* the app (auth flows etc.). They inherit
// the opener's session, so the login lands in the right account.
const INTERNAL_HOSTS = [
  'teams.microsoft.com', 'teams.cloud.microsoft', 'teams.live.com',
  'login.microsoftonline.com', 'login.microsoft.com', 'login.live.com',
  'login.windows.net', 'account.live.com', 'msauth.net', 'msftauth.net',
  'device.login.microsoftonline.com', 'autologon.microsoftazuread-sso.com',
];

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  main();
}

function main() {
  /** @type {BaseWindow} */ let win;
  /** @type {WebContentsView} */ let sidebar;
  /** @type {Tray} */ let tray;
  let overlay = false;
  let quitting = false;
  const views = new Map(); // id -> { view, unread }
  const configuredSessions = new WeakSet();

  // ---------- persistence ----------
  const storeFile = () => path.join(app.getPath('userData'), 'accounts.json');
  let state;
  function loadState() {
    try {
      const s = JSON.parse(fs.readFileSync(storeFile(), 'utf8'));
      if (Array.isArray(s.accounts) && s.accounts.length) {
        // migrate v1 palette to the current one
        const OLD = ['#5B5FC7', '#E3008C', '#0F7B0F', '#CA5010', '#038387', '#8764B8', '#C239B3', '#986F0B'];
        for (const x of s.accounts) { const i = OLD.indexOf(x.color); if (i >= 0) x.color = COLORS[i]; }
        return s;
      }
    } catch { /* first run */ }
    return {
      accounts: [1, 2, 3].map((i) => ({ id: `acc${i}`, name: `Account ${i}`, color: COLORS[i - 1] })),
      active: 'acc1',
      bounds: null,
    };
  }
  function save() {
    try { fs.writeFileSync(storeFile(), JSON.stringify(state, null, 2)); } catch (e) { console.error(e); }
  }
  const acc = (id) => state.accounts.find((a) => a.id === id);

  // ---------- helpers ----------
  function hostAllowed(url) {
    try {
      const u = new URL(url);
      if (u.protocol === 'about:') return true;
      return INTERNAL_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith('.' + h));
    } catch { return false; }
  }

  function totalUnread() {
    let n = 0;
    for (const v of views.values()) n += v.unread || 0;
    return n;
  }

  function pushState() {
    if (!sidebar) return;
    const unread = {}, loading = {};
    for (const [id, v] of views) { unread[id] = v.unread || 0; loading[id] = !!v.loading; }
    sidebar.webContents.send('state', { accounts: state.accounts, active: state.active, unread, loading });
    const total = totalUnread();
    const a = acc(state.active);
    win?.setTitle(`Teams Multi — ${a ? a.name : ''}${total ? ` (${total})` : ''}`);
    app.setBadgeCount(total);
    tray?.setToolTip(total ? `Teams Multi — ${total} unread` : 'Teams Multi');
  }

  function layout() {
    if (!win) return;
    const { width, height } = win.getContentBounds();
    sidebar.setBounds(overlay ? { x: 0, y: 0, width, height } : { x: 0, y: 0, width: SIDEBAR_W, height });
    for (const [id, v] of views) {
      v.view.setBounds({ x: SIDEBAR_W, y: 0, width: Math.max(0, width - SIDEBAR_W), height });
      v.view.setVisible(id === state.active);
    }
  }

  function showWindow() {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }

  function select(id) {
    if (!views.has(id)) return;
    state.active = id;
    save();
    layout();
    views.get(id).view.webContents.focus();
    pushState();
  }

  function cycle(dir) {
    const ids = state.accounts.map((a) => a.id);
    const i = ids.indexOf(state.active);
    select(ids[(i + dir + ids.length) % ids.length]);
  }

  const activeWC = () => views.get(state.active)?.view.webContents;

  // ---------- per-account session ----------
  function setupSession(ses) {
    if (configuredSessions.has(ses)) return;
    configuredSessions.add(ses);

    const allowed = new Set([
      'notifications', 'media', 'display-capture', 'clipboard-read',
      'clipboard-sanitized-write', 'fullscreen', 'pointerLock', 'speaker-selection',
      'background-sync', 'idle-detection', 'window-management',
    ]);
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.has(perm)));
    ses.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));

    // Screen sharing. On Wayland the desktop portal shows its own picker and we
    // get back exactly one source; on X11 we offer a simple chooser.
    ses.setDisplayMediaRequestHandler(async (_req, cb) => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 },
        });
        if (!sources.length) return cb(null);
        let src = sources[0];
        if (sources.length > 1) {
          const list = sources.slice(0, 15);
          const names = list.map((s) => (s.name.length > 60 ? s.name.slice(0, 57) + '…' : s.name));
          const r = await dialog.showMessageBox(win, {
            type: 'question', title: 'Share your screen', message: 'What do you want to share?',
            buttons: [...names, 'Cancel'], cancelId: names.length, noLink: true,
          });
          if (r.response >= list.length) return cb(null);
          src = list[r.response];
        }
        cb({ video: src });
      } catch (e) {
        console.error('display media', e);
        cb(null);
      }
    });

    ses.setSpellCheckerLanguages(['en-US']);
  }

  function createAccountView(a) {
    const partition = `persist:${a.id}`;
    setupSession(session.fromPartition(partition));
    const view = new WebContentsView({
      webPreferences: {
        partition,
        preload: path.join(__dirname, 'preload-teams.js'),
        contextIsolation: true,
        sandbox: true,
        spellcheck: true,
        backgroundThrottling: false, // keep hidden accounts live for notifications
      },
    });
    const entry = { view, unread: 0, loading: true };
    views.set(a.id, entry);
    const wc = view.webContents;

    wc.on('page-title-updated', (_e, title) => {
      const m = /^\((\d+)\)/.exec(title);
      const n = m ? parseInt(m[1], 10) : 0;
      if (n !== entry.unread) { entry.unread = n; pushState(); }
    });

    wc.on('did-start-loading', () => { entry.loading = true; pushState(); });
    wc.on('did-stop-loading', () => { entry.loading = false; pushState(); });

    wc.setWindowOpenHandler(({ url }) => {
      if (hostAllowed(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: { autoHideMenuBar: true, width: 520, height: 720, icon: ICON },
        };
      }
      if (/^(https?|mailto|tel|msteams):/i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });

    wc.on('context-menu', (_e, p) => buildContextMenu(wc, p).popup());

    wc.on('did-fail-load', (_e, code, _desc, _url, isMain) => {
      if (isMain && code !== -3) setTimeout(() => !wc.isDestroyed() && wc.reload(), 10000);
    });
    wc.on('render-process-gone', () => setTimeout(() => !wc.isDestroyed() && wc.reload(), 2000));

    win.contentView.addChildView(view);
    wc.loadURL(TEAMS_URL);
    return entry;
  }

  function buildContextMenu(wc, p) {
    const t = [];
    if (p.misspelledWord) {
      for (const s of p.dictionarySuggestions.slice(0, 5)) {
        t.push({ label: s, click: () => wc.replaceMisspelling(s) });
      }
      t.push({ label: 'Add to dictionary', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) });
      t.push({ type: 'separator' });
    }
    if (p.linkURL) {
      t.push({ label: 'Open link in browser', click: () => shell.openExternal(p.linkURL) });
      t.push({ label: 'Copy link', click: () => clipboard.writeText(p.linkURL) });
      t.push({ type: 'separator' });
    }
    if (p.mediaType === 'image' && p.srcURL) {
      t.push({ label: 'Copy image', click: () => wc.copyImageAt(p.x, p.y) });
      t.push({ label: 'Save image…', click: () => wc.downloadURL(p.srcURL) });
      t.push({ type: 'separator' });
    }
    if (p.isEditable) {
      t.push({ role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'pasteAndMatchStyle' }, { role: 'selectAll' });
    } else if (p.selectionText) {
      t.push({ role: 'copy' });
    }
    if (!t.length || t[t.length - 1].type !== 'separator') t.push({ type: 'separator' });
    t.push({ label: 'Reload', click: () => wc.reload() });
    return Menu.buildFromTemplate(t);
  }

  // ---------- account management ----------
  function addAccount(name, color) {
    const a = {
      id: 'acc' + Date.now().toString(36),
      name: (name || '').trim() || `Account ${state.accounts.length + 1}`,
      color: color || COLORS[state.accounts.length % COLORS.length],
    };
    state.accounts.push(a);
    createAccountView(a);
    win.contentView.addChildView(sidebar); // keep sidebar topmost
    select(a.id);
    buildAppMenu();
  }

  function editAccount(id, name, color) {
    const a = acc(id);
    if (!a) return;
    if (name && name.trim()) a.name = name.trim();
    if (color) a.color = color;
    save();
    pushState();
    buildAppMenu();
  }

  function moveAccount(id, dir) {
    const i = state.accounts.findIndex((a) => a.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= state.accounts.length) return;
    [state.accounts[i], state.accounts[j]] = [state.accounts[j], state.accounts[i]];
    save();
    pushState();
    buildAppMenu();
  }

  async function removeAccount(id) {
    const a = acc(id);
    if (!a) return;
    if (state.accounts.length === 1) {
      dialog.showMessageBox(win, { type: 'info', message: 'You need at least one account.' });
      return;
    }
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Remove', 'Cancel'], defaultId: 1, cancelId: 1,
      message: `Remove "${a.name}"?`,
      detail: 'This signs the account out and deletes its local data from this app.',
    });
    if (r.response !== 0) return;
    const entry = views.get(id);
    if (entry) {
      win.contentView.removeChildView(entry.view);
      entry.view.webContents.close();
      views.delete(id);
    }
    await session.fromPartition(`persist:${id}`).clearStorageData().catch(() => {});
    state.accounts = state.accounts.filter((x) => x.id !== id);
    if (state.active === id) state.active = state.accounts[0].id;
    save();
    select(state.active);
    buildAppMenu();
  }

  function accountMenu(id) {
    const a = acc(id);
    if (!a) return;
    const wc = views.get(id)?.view.webContents;
    Menu.buildFromTemplate([
      { label: a.name, enabled: false },
      { type: 'separator' },
      { label: 'Edit name & colour…', click: () => sidebar.webContents.send('open-editor', a) },
      { label: 'Reload', click: () => wc?.reload() },
      { label: 'Go to Teams home', click: () => wc?.loadURL(TEAMS_URL) },
      { type: 'separator' },
      { label: 'Move up', enabled: state.accounts[0].id !== id, click: () => moveAccount(id, -1) },
      { label: 'Move down', enabled: state.accounts.at(-1).id !== id, click: () => moveAccount(id, 1) },
      { type: 'separator' },
      { label: 'Remove account…', click: () => removeAccount(id) },
    ]).popup({ window: win });
  }

  // ---------- menus / tray ----------
  function buildAppMenu() {
    const accItems = state.accounts.map((a, i) => ({
      label: a.name,
      accelerator: i < 9 ? `CmdOrCtrl+Alt+${i + 1}` : undefined,
      click: () => { showWindow(); select(a.id); },
    }));
    const zoom = (d) => { const wc = activeWC(); if (wc) wc.setZoomLevel(d === 0 ? 0 : wc.getZoomLevel() + d); };
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {
        label: 'Accounts',
        submenu: [
          ...accItems,
          { type: 'separator' },
          { label: 'Next account', accelerator: 'CmdOrCtrl+Alt+PageDown', click: () => cycle(1) },
          { label: 'Previous account', accelerator: 'CmdOrCtrl+Alt+PageUp', click: () => cycle(-1) },
          { label: 'Add account…', accelerator: 'CmdOrCtrl+Alt+N', click: () => sidebar.webContents.send('open-editor', null) },
          { type: 'separator' },
          { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => { quitting = true; app.quit(); } },
        ],
      },
      {
        label: 'Edit',
        submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' },
          { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
      },
      {
        label: 'View',
        submenu: [
          { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => activeWC()?.reload() },
          { label: 'Zoom in', accelerator: 'CmdOrCtrl+=', click: () => zoom(0.5) },
          { label: 'Zoom out', accelerator: 'CmdOrCtrl+-', click: () => zoom(-0.5) },
          { label: 'Reset zoom', accelerator: 'CmdOrCtrl+0', click: () => zoom(0) },
          { type: 'separator' },
          { label: 'Toggle full screen', accelerator: 'F11', click: () => win.setFullScreen(!win.isFullScreen()) },
          { label: 'Developer tools', accelerator: 'CmdOrCtrl+Shift+I', click: () => activeWC()?.toggleDevTools() },
        ],
      },
    ]));
    if (tray) {
      tray.setContextMenu(Menu.buildFromTemplate([
        { label: 'Show Teams Multi', click: showWindow },
        { type: 'separator' },
        ...state.accounts.map((a) => ({ label: a.name, click: () => { showWindow(); select(a.id); } })),
        { type: 'separator' },
        { label: 'Quit', click: () => { quitting = true; app.quit(); } },
      ]));
    }
  }

  // ---------- IPC ----------
  const accountIdFor = (sender) => {
    for (const [id, v] of views) if (v.view.webContents.id === sender.id) return id;
    // popups / child windows: fall back to session partition match
    return null;
  };
  ipcMain.on('teams:account-name', (e) => { e.returnValue = acc(accountIdFor(e.sender))?.name || ''; });
  ipcMain.on('teams:focus-me', (e) => {
    const id = accountIdFor(e.sender);
    showWindow();
    if (id) select(id);
  });
  ipcMain.handle('sidebar:get-state', () => {
    const unread = {}, loading = {};
    for (const [id, v] of views) { unread[id] = v.unread || 0; loading[id] = !!v.loading; }
    return { accounts: state.accounts, active: state.active, unread, loading, colors: COLORS };
  });
  ipcMain.on('sidebar:select', (_e, id) => select(id));
  ipcMain.on('sidebar:context', (_e, id) => accountMenu(id));
  ipcMain.on('sidebar:add', (_e, { name, color }) => addAccount(name, color));
  ipcMain.on('sidebar:remove', (_e, id) => removeAccount(id));
  ipcMain.on('sidebar:reorder', (_e, ids) => {
    if (!Array.isArray(ids) || ids.length !== state.accounts.length) return;
    const next = ids.map(acc).filter(Boolean);
    if (next.length !== state.accounts.length) return;
    state.accounts = next;
    save(); pushState(); buildAppMenu();
  });
  ipcMain.on('sidebar:edit', (_e, { id, name, color }) => editAccount(id, name, color));
  ipcMain.on('sidebar:overlay', (_e, on, focus) => {
    if (overlay === !!on && !focus) return;
    overlay = !!on;
    layout();
    if (overlay && focus) sidebar.webContents.focus();
    else if (!overlay && focus !== false) activeWC()?.focus();
  });

  // ---------- startup ----------
  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    // Teams refuses "unsupported" browsers; present as plain Chrome.
    app.userAgentFallback = app.userAgentFallback
      .replace(/\sElectron\/\S+/, '')
      .replace(/\steams-multi\/\S+/i, '')
      .replace(/\sTeams Multi\/\S+/i, '');

    state = loadState();
    if (!acc(state.active)) state.active = state.accounts[0].id;

    const b = state.bounds || { width: 1400, height: 900 };
    win = new BaseWindow({
      ...b, minWidth: 640, minHeight: 480, title: 'Teams Multi',
      icon: ICON, autoHideMenuBar: true,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#15151c' : '#ececf3',
    });

    sidebar = new WebContentsView({
      webPreferences: { preload: path.join(__dirname, 'preload-sidebar.js'), contextIsolation: true, sandbox: true },
    });
    sidebar.setBackgroundColor('#00000000');
    sidebar.webContents.loadFile(path.join(__dirname, 'sidebar.html'));

    for (const a of state.accounts) createAccountView(a);
    win.contentView.addChildView(sidebar); // topmost

    try {
      tray = new Tray(nativeImage.createFromPath(TRAY_ICON).resize({ width: 24, height: 24, quality: 'best' }));
      tray.setToolTip('Teams Multi');
      tray.on('click', showWindow);
    } catch (e) { console.warn('tray unavailable', e); }

    buildAppMenu();
    layout();
    pushState();
    sidebar.webContents.on('did-finish-load', pushState);

    const remember = () => { if (!win.isMaximized() && !win.isFullScreen()) { state.bounds = win.getBounds(); save(); } };
    win.on('resize', layout);
    win.on('resized', remember);
    win.on('moved', remember);
    win.on('maximize', layout);
    win.on('unmaximize', layout);
    win.on('enter-full-screen', layout);
    win.on('leave-full-screen', layout);
    win.on('focus', () => activeWC()?.focus());
    // Closing hides to tray so notifications keep coming; Quit from menu/tray.
    win.on('close', (e) => {
      if (!quitting && tray) { e.preventDefault(); win.hide(); }
    });
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
}
