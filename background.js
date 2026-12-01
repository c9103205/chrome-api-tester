importScripts('sender.js');

const TESTER = chrome.runtime.getURL('tester.html');
const controllers = new Map();

/* =========================================================
   開啟方式：工具列圖示（獨立分頁）、右鍵選單、快捷鍵（側邊欄）
   ========================================================= */
async function openTesterTab(query = '') {
  // 找已開啟的獨立分頁（frameId 0 = 整個分頁，排除側邊欄）
  const ctx = (await chrome.runtime.getContexts({ contextTypes: ['TAB'] }))
    .find(c => c.frameId === 0 && c.tabId > 0 && c.documentUrl?.startsWith(TESTER));
  if (ctx) {
    const tab = await chrome.tabs.update(ctx.tabId, { active: true, ...(query ? { url: TESTER + query } : {}) });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: TESTER + query });
  }
}
chrome.action.onClicked.addListener(() => openTesterTab());

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'open-side', title: '在側邊欄開啟 API Tester', contexts: ['all', 'action'] });
    chrome.contextMenus.create({ id: 'open-side-clip', title: '從剪貼簿帶入 cURL（F12 → Copy as cURL 之後）', contexts: ['all'] });
  });
});
chrome.contextMenus.onClicked.addListener((info, tab) => openSide(tab, info.menuItemId === 'open-side-clip' ? 'clip' : 'menu'));

chrome.commands.onCommand.addListener((cmd, tab) => {
  if (cmd !== 'open-mini-clipboard') return;
  openSide(tab, 'clip');
});

/* 側邊欄：sidePanel.open() 必須在使用者操作的當下「同步」呼叫，前面不能有 await */
function openSide(tab, mode) {
  const fallback = () => openTesterTab(mode === 'clip' ? '?mode=clip' : '');
  const target = tab?.windowId > 0 ? { windowId: tab.windowId } : tab?.id > 0 ? { tabId: tab.id } : null;
  if (!target || !chrome.sidePanel?.open) return fallback();
  chrome.sidePanel.open(target).catch(fallback);
  // 把指令交給側邊欄：已開著的用 storage 變更事件收到，剛開的在載入時讀取
  chrome.storage.session.set({ sideCmd: { mode, n: Date.now() } }).catch(() => {});
}

/* =========================================================
   記錄每個分頁的 Fetch / XHR 請求（給側邊欄使用）
   ========================================================= */
const NET_MAX = 100;               // 每個分頁保留最近幾筆
const BODY_MAX = 200 * 1024;       // body 最多保留 200KB
const FILTER = { urls: ['<all_urls>'], types: ['xmlhttprequest'] };
const pendingReq = new Map();      // requestId -> 記錄中
const tabNet = new Map();          // tabId -> [item]

function decodeRaw(raw) {
  const chunks = raw.filter(p => p.bytes).map(p => new Uint8Array(p.bytes));
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (!total) return null;
  const buf = new Uint8Array(Math.min(total, BODY_MAX));
  let o = 0;
  for (const c of chunks) {
    if (o >= buf.length) break;
    const part = c.subarray(0, buf.length - o);
    buf.set(part, o); o += part.length;
  }
  return new TextDecoder().decode(buf);
}

chrome.webRequest.onBeforeRequest.addListener(d => {
  if (d.tabId < 0 || !/^https?:/.test(d.url)) return;
  const rec = { id: d.requestId, tabId: d.tabId, method: d.method, url: d.url, t0: d.timeStamp, headers: [], body: null, formData: null };
  if (d.requestBody?.formData) rec.formData = d.requestBody.formData;
  else if (d.requestBody?.raw) rec.body = decodeRaw(d.requestBody.raw);
  pendingReq.set(d.requestId, rec);
}, FILTER, ['requestBody']);

chrome.webRequest.onSendHeaders.addListener(d => {
  const rec = pendingReq.get(d.requestId);
  if (rec) rec.headers = (d.requestHeaders || []).map(x => [x.name, x.value ?? '']);
}, FILTER, ['requestHeaders', 'extraHeaders']);

function finish(d, status) {
  const rec = pendingReq.get(d.requestId);
  if (!rec) return;
  pendingReq.delete(d.requestId);
  const ct = (rec.headers.find(([k]) => k.toLowerCase() === 'content-type') || [])[1] || '';
  let data = rec.body, form = null;
  if (rec.formData) {
    const pairs = Object.entries(rec.formData).flatMap(([k, vs]) => vs.map(v => [k, v]));
    if (/multipart/i.test(ct)) form = pairs.map(([k, v]) => ({ k, type: 'text', v }));
    else data = pairs.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  }
  pushItem(rec.tabId, {
    id: rec.id + '-' + Math.round(rec.t0), method: rec.method, url: rec.url, status, ms: d.timeStamp - rec.t0, xhr: true,
    req: { method: rec.method, url: rec.url, headers: rec.headers, data, form }
  });
}
chrome.webRequest.onCompleted.addListener(d => finish(d, d.statusCode), FILTER);
chrome.webRequest.onErrorOccurred.addListener(d => finish(d, 0), FILTER);

// service worker 可能被回收，所以同步一份到 storage.session
async function getTabNet(tabId) {
  if (!tabNet.has(tabId)) {
    const key = 'net:' + tabId;
    const got = await chrome.storage.session.get(key).catch(() => ({}));
    if (!tabNet.has(tabId)) tabNet.set(tabId, got[key] || []);
  }
  return tabNet.get(tabId);
}
const saveTimers = new Map();
function scheduleSave(tabId) {
  clearTimeout(saveTimers.get(tabId));
  saveTimers.set(tabId, setTimeout(() => {
    saveTimers.delete(tabId);
    chrome.storage.session.set({ ['net:' + tabId]: tabNet.get(tabId) || [] }).catch(() => {});
  }, 800));
}
async function pushItem(tabId, item) {
  const list = await getTabNet(tabId);
  list.push(item);
  if (list.length > NET_MAX) list.splice(0, list.length - NET_MAX);
  scheduleSave(tabId);
  chrome.runtime.sendMessage({ type: 'net-update', tabId, item }).catch(() => {});
}
chrome.tabs.onRemoved.addListener(tabId => {
  tabNet.delete(tabId);
  chrome.storage.session.remove('net:' + tabId).catch(() => {});
});

/* =========================================================
   剪貼簿（透過 offscreen document 讀取）
   ========================================================= */
let offscreenReady = null;
async function readClipboard() {
  if (!offscreenReady) {
    offscreenReady = (async () => {
      const exists = (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
      if (!exists) await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['CLIPBOARD'], justification: '讀取剪貼簿中的 cURL 指令' });
    })().catch(e => { offscreenReady = null; throw e; });
  }
  await offscreenReady;
  return chrome.runtime.sendMessage({ type: 'offscreen-read-clipboard' });
}

/* =========================================================
   訊息
   ========================================================= */
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  switch (msg?.type) {
    case 'send': {
      const ctl = new AbortController();
      controllers.set(msg.id, ctl);
      doSend(msg.out, msg.follow, ctl.signal)
        .then(reply, e => {
          let error = e.message;
          if (e.name === 'AbortError') error = '已取消';
          else if (e instanceof TypeError) error = '連線失敗：' + e.message + '\n可能原因：網域無法解析、伺服器沒有回應、SSL 憑證無效，或網址被瀏覽器封鎖。';
          reply({ error, name: e.name });
        })
        .finally(() => { controllers.delete(msg.id); setDnrHeaders([]).catch(() => {}); });
      return true;
    }
    case 'abort':
      controllers.get(msg.id)?.abort();
      return;
    case 'net-list':
      getTabNet(msg.tabId).then(list => reply(list));
      return true;
    case 'net-clear':
      tabNet.set(msg.tabId, []);
      scheduleSave(msg.tabId);
      return;
    case 'read-clipboard':
      readClipboard().then(reply, () => reply(null));
      return true;
  }
});
