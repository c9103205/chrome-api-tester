'use strict';
/* 左側「網路請求」清單，有兩種資料來源：
   - F12 DevTools 面板：chrome.devtools.network（HAR）
   - 側邊欄：背景程式用 webRequest 記錄的請求，跟著目前選取的分頁切換 */
(() => {
  const devtools = !!globalThis.chrome?.devtools?.network;
  let tabId = Number(QS.get('tab')) || 0;
  const fromBackground = MINI && hasExt && (SIDE || tabId > 0);
  if (!devtools && !fromBackground) return;

  let items = [];          // { id, method, url, status, ms, xhr, req }
  const MAX = 500;
  let selectedId = null;

  $('#side-tabs').style.display = '';
  function showSide(v) {
    $$('#side-tabs button').forEach(b => b.classList.toggle('on', b.dataset.side === v));
    $$('.side-view').forEach(x => x.style.display = x.dataset.view === v ? '' : 'none');
  }
  $('#side-tabs').onclick = e => { const b = e.target.closest('button'); if (b) showSide(b.dataset.side); };
  showSide('net');
  if (fromBackground) $('#net-xhr').closest('label').style.display = 'none';   // 背景只記錄 Fetch/XHR

  /* ---------- HAR → 匯入格式 ---------- */
  let harSeq = 0;
  function harToItem(e) {
    const r = e.request;
    const headers = r.headers.filter(x => !x.name.startsWith(':')).map(x => [x.name, x.value]);
    if (!headers.some(([k]) => /^cookie$/i.test(k)) && r.cookies?.length) {
      headers.push(['Cookie', r.cookies.map(c => `${c.name}=${c.value}`).join('; ')]);
    }
    let data = null, form = null;
    const pd = r.postData;
    if (pd) {
      if (/multipart\/form-data/i.test(pd.mimeType || '') && pd.params?.length) {
        form = pd.params.map(p => p.fileName ? { k: p.name, type: 'file', filename: p.fileName } : { k: p.name, type: 'text', v: p.value ?? '' });
      } else if (pd.text != null) data = pd.text;
      else if (pd.params?.length) data = pd.params.map(p => `${p.name}=${p.value ?? ''}`).join('&');
    }
    return {
      id: 'har-' + (++harSeq), method: r.method, url: r.url, status: e.response.status, ms: e.time,
      xhr: e._resourceType === 'xhr' || e._resourceType === 'fetch',
      req: { method: r.method, url: r.url, headers, data, form }
    };
  }

  /* ---------- 清單 ---------- */
  function itemEl(it) {
    let path = it.url, host = '';
    try { const u = new URL(it.url); path = u.pathname + u.search; host = u.host; } catch {}
    return h('div', { class: 'h-item' + (it.id === selectedId ? ' sel' : ''), title: it.url, onclick: () => {
      selectedId = it.id;
      try { applyImport('網路請求', it.req); } catch (err) { toast(err.message, true); }
      document.body.classList.remove('drawer');
      render();
    } },
      h('span', { class: 'm m-' + it.method }, it.method),
      h('span', { class: 'u' }, path),
      h('span', { class: 'meta' }, h('b', { class: 'st-' + String(it.status)[0] }, it.status || '失敗'), ` · ${Math.round(it.ms)} ms · ${host}`)
    );
  }
  function render() {
    const q = $('#net-q').value.trim().toLowerCase();
    const onlyXhr = $('#net-xhr').checked;
    const shown = items.filter(it => (!onlyXhr || it.xhr) && (!q || it.url.toLowerCase().includes(q)));
    $('#btn-reqs').textContent = `☰ 請求 (${items.length})`;
    const box = $('#netlist');
    if (!shown.length) {
      box.replaceChildren(h('div', { class: 'empty' }, items.length ? '沒有符合篩選的請求'
        : fromBackground ? (tabId > 0 ? '這個分頁還沒有 API 請求。操作網頁後，請求會即時出現在這裡。' : '找不到目前的分頁')
        : '重新整理網頁或操作網頁，請求會出現在這裡'));
      return;
    }
    box.replaceChildren(...shown.slice().reverse().map(itemEl));
  }
  function add(it) {
    if (!/^https?:/.test(it.url)) return;
    items.push(it);
    if (items.length > MAX) items.shift();
    render();
  }

  $('#net-q').oninput = render;
  $('#net-xhr').onchange = render;
  $('#btn-clear-net').onclick = () => {
    items = []; selectedId = null; render();
    if (fromBackground) chrome.runtime.sendMessage({ type: 'net-clear', tabId }).catch(() => {});
  };

  if (devtools) {
    chrome.devtools.network.getHAR(har => { (har?.entries || []).forEach(e => add(harToItem(e))); render(); });
    chrome.devtools.network.onRequestFinished.addListener(e => add(harToItem(e)));
  } else {
    let loadSeq = 0;
    function loadTab(id) {
      tabId = id; items = []; selectedId = null; render();
      if (!(id > 0)) return;
      const seq = ++loadSeq;
      chrome.runtime.sendMessage({ type: 'net-list', tabId: id })
        .then(list => { if (seq === loadSeq) { items = (list || []).concat(items); render(); } })
        .catch(() => {});
    }
    chrome.runtime.onMessage.addListener(m => { if (m?.type === 'net-update' && m.tabId === tabId && tabId > 0) add(m.item); });
    if (SIDE) {
      // 側邊欄屬於整個視窗：跟著這個視窗目前選取的分頁切換清單
      chrome.windows.getCurrent().then(win => {
        chrome.tabs.onActivated.addListener(info => { if (info.windowId === win.id) loadTab(info.tabId); });
        return chrome.tabs.query({ active: true, windowId: win.id });
      }).then(([t]) => loadTab(t?.id)).catch(() => render());
    } else loadTab(tabId);
  }
  render();

  if (!lastRes) $('#res-body').innerHTML = MINI
    ? '<div class="res-empty"><div style="font-size:14px">點「☰ 請求」選一筆帶入，修改後按「送出」</div><div>在 F12 複製 cURL 後，按快捷鍵或右鍵選單也能直接帶入</div></div>'
    : '<div class="res-empty"><div style="font-size:15px">點左側的請求即可帶入，修改後按「送出」</div><div>只會列出開啟此分頁後發生的請求，清單空白時請重新整理網頁</div></div>';
})();
