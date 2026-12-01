'use strict';
/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c);
  return e;
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clone = o => JSON.parse(JSON.stringify(o));
const safeDecode = s => { try { return decodeURIComponent(s); } catch { return s; } };
const gentleEncode = s => encodeURIComponent(s).replace(/%(2C|3A|2F|40|24|21|2A|27|28|29|3B|5B|5D|7B|7D|7C|2B)/gi, m => decodeURIComponent(m));
const formEncode = s => encodeURIComponent(s).replace(/%20/g, '+');
const formDecode = s => safeDecode(s.replace(/\+/g, ' '));
const b64utf8 = s => { let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b); };
function fmtBytes(n) { if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(1) + ' KB'; return (n / 1048576).toFixed(2) + ' MB'; }
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return '剛剛'; if (s < 3600) return Math.floor(s / 60) + ' 分鐘前';
  if (s < 86400) return Math.floor(s / 3600) + ' 小時前'; return new Date(ts).toLocaleDateString();
}
let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'on' + (err ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', err ? 4000 : 2500);
}

/* ---------- state ---------- */
const RAW_CT = { json: 'application/json', text: 'text/plain', xml: 'application/xml', html: 'text/html', javascript: 'application/javascript' };
const blank = () => ({ method: 'GET', url: '', params: [], headers: [], bodyMode: 'none', rawType: 'json', raw: '', urlencoded: [], formdata: [] });
const LS = { draft: 'apit.draft', hist: 'apit.history', set: 'apit.settings' };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let S = Object.assign(blank(), load(LS.draft, {}));
let settings = Object.assign({ timeout: 30, follow: true }, load(LS.set, {}));
let history = load(LS.hist, []);
const QS = new URLSearchParams(location.search);
const MINI = QS.has('mini');            // 精簡版面（側邊欄）
const SIDE = QS.has('side');            // Chrome 側邊欄
if (MINI) document.body.classList.add('mini');
const hasExt = !!globalThis.chrome?.runtime?.id;

/* 剪貼簿：側邊欄沒有焦點時直接讀取會被擋，改由背景程式（offscreen）處理 */
async function readClipboard() {
  if (hasExt) {
    try { const t = await chrome.runtime.sendMessage({ type: 'read-clipboard' }); if (typeof t === 'string') return t; } catch {}
  }
  return navigator.clipboard.readText();
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return; } catch {}
  const ta = h('textarea', { value: text });
  ta.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.append(ta); ta.select();
  const ok = document.execCommand('copy'); ta.remove();
  if (!ok) throw new Error('copy failed');
}
let bulkMode = false;

function stripFiles(st) { const c = clone(st); c.formdata.forEach(r => { if (r.file) r.file.b64 = ''; }); return c; }
let draftTimer;
function changed() {
  updateCounts();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { try { localStorage.setItem(LS.draft, JSON.stringify(stripFiles(S))); } catch {} }, 300);
}

/* ---------- URL <-> params ---------- */
function splitUrl(url) {
  let hash = ''; const hi = url.indexOf('#');
  if (hi >= 0) { hash = url.slice(hi); url = url.slice(0, hi); }
  const qi = url.indexOf('?');
  return qi < 0 ? { base: url, query: null, hash } : { base: url.slice(0, qi), query: url.slice(qi + 1), hash };
}
function parseQuery(q) {
  if (!q) return [];
  return q.split('&').filter(Boolean).map(p => {
    const i = p.indexOf('=');
    return i < 0 ? { on: true, k: safeDecode(p), v: '' } : { on: true, k: safeDecode(p.slice(0, i)), v: safeDecode(p.slice(i + 1)) };
  });
}
function syncUrlFromParams() {
  const { base, hash } = splitUrl(S.url);
  const qs = S.params.filter(p => p.on && p.k).map(p => gentleEncode(p.k) + (p.v === '' ? '' : '=' + gentleEncode(p.v))).join('&');
  S.url = base + (qs ? '?' + qs : '') + hash;
  $('#url').value = S.url;
}
function syncParamsFromUrl() {
  const disabled = S.params.filter(p => !p.on && (p.k || p.v));
  S.params = parseQuery(splitUrl(S.url).query).concat(disabled);
  paramsEd.render();
}

/* ---------- key/value editor ---------- */
function kvEditor(el, getRows, opts = {}) {
  const blankRow = () => opts.file ? { on: true, k: '', v: '', type: 'text', file: null } : { on: true, k: '', v: '' };
  const isEmpty = r => !r.k && !r.v && !r.file;
  let table;
  function render() {
    const rows = getRows();
    if (!rows.length || !isEmpty(rows[rows.length - 1])) rows.push(blankRow());
    table = h('div', { class: 'kv' + (opts.file ? ' file' : '') });
    table.append(h('div', { class: 'kv-row head' }, h('div'), h('div', {}, 'Key'),
      opts.file ? h('div', {}, '類型') : null, h('div', {}, 'Value'), h('div')));
    rows.forEach(r => table.append(rowEl(r)));
    el.replaceChildren(table);
  }
  function refreshTail() {
    const rows = getRows();
    $$('.kv-row', table).forEach(x => x.classList.remove('tail'));
    table.lastChild.classList.add('tail');
    if (!isEmpty(rows[rows.length - 1])) { const nr = blankRow(); rows.push(nr); table.append(rowEl(nr)); table.lastChild.classList.add('tail'); table.children[table.children.length - 2].classList.remove('tail'); }
  }
  function rowEl(r) {
    const row = h('div', { class: 'kv-row' + (r.on ? '' : ' off') });
    const fire = () => { refreshTail(); opts.onChange && opts.onChange(); };
    const cb = h('input', { type: 'checkbox', checked: r.on, onchange: () => { r.on = cb.checked; row.classList.toggle('off', !r.on); fire(); } });
    const k = h('input', { type: 'text', value: r.k, placeholder: 'Key', spellcheck: false, oninput: () => { r.k = k.value; fire(); } });
    if (opts.suggest) k.setAttribute('list', 'hdr-names');
    let valueCell;
    if (opts.file && r.type === 'file') {
      const fi = h('input', { type: 'file', onchange: () => {
        const f = fi.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => { r.file = { name: f.name, type: f.type, b64: String(rd.result).split(',')[1] || '' }; label.textContent = f.name + ' · ' + fmtBytes(f.size); fire(); };
        rd.readAsDataURL(f);
      } });
      const label = h('span', {}, r.file ? (r.file.b64 ? r.file.name : '請重新選擇：' + r.file.name) : '');
      valueCell = h('div', { class: 'filecell' }, fi, label);
    } else {
      const v = h('input', { type: 'text', value: r.v, placeholder: 'Value', spellcheck: false, oninput: () => { r.v = v.value; fire(); } });
      valueCell = h('div', {}, v);
    }
    const typeSel = opts.file ? h('div', {}, h('select', { onchange: e => { r.type = e.target.value; r.file = null; r.v = ''; render(); fire(); } },
      h('option', { value: 'text', selected: r.type !== 'file' }, 'Text'), h('option', { value: 'file', selected: r.type === 'file' }, 'File'))) : null;
    const del = h('button', { class: 'del', title: '刪除', onclick: () => { const rows = getRows(); rows.splice(rows.indexOf(r), 1); render(); opts.onChange && opts.onChange(); } }, '✕');
    row.append(...[h('div', {}, cb), h('div', {}, k), typeSel, valueCell, h('div', {}, del)].filter(Boolean));
    return row;
  }
  return { render: () => { render(); refreshTail(); } };
}

const paramsEd = kvEditor($('#params'), () => S.params, { onChange: () => { syncUrlFromParams(); changed(); } });
const headersEd = kvEditor($('#headers-kv'), () => S.headers, { onChange: changed, suggest: true });
const urlencEd = kvEditor($('#urlenc'), () => S.urlencoded, { onChange: changed });
const formEd = kvEditor($('#formdata'), () => S.formdata, { onChange: changed, file: true });

/* ---------- render ---------- */
const active = rows => rows.filter(r => r.on && r.k.trim());
function updateCounts() {
  const n = active(S.params).length, hd = active(S.headers).length;
  $('#cnt-params').textContent = n ? `(${n})` : '';
  $('#cnt-headers').textContent = hd ? `(${hd})` : '';
  $('#cnt-body').textContent = S.bodyMode === 'none' ? '' : '●';
  const m = $('#method'); m.className = 'm-' + m.value;
}
function showBodyMode() {
  $$('#body-modes input').forEach(i => i.checked = i.value === S.bodyMode);
  $$('[data-bm]').forEach(d => d.style.display = d.dataset.bm === S.bodyMode ? '' : 'none');
  $('#raw-type').style.display = $('#btn-beautify').style.display = S.bodyMode === 'raw' ? '' : 'none';
}
function renderAll() {
  $('#method').value = S.method;
  $('#url').value = S.url;
  $('#raw').value = S.raw;
  $('#raw-type').value = S.rawType;
  if (bulkMode) toggleBulk(false);
  paramsEd.render(); headersEd.render(); urlencEd.render(); formEd.render();
  showBodyMode(); updateCounts();
}

/* ---------- tabs ---------- */
$$('.tabs').forEach(bar => bar.addEventListener('click', e => {
  const t = e.target.closest('.tab'); if (!t) return;
  selectTab(bar, t.dataset.tab);
}));
function selectTab(bar, name) {
  $$('.tab', bar).forEach(x => x.classList.toggle('on', x.dataset.tab === name));
  $$('.tabpage', bar.parentElement).forEach(p => p.classList.toggle('on', p.dataset.page === name));
}

/* ---------- inputs ---------- */
$('#method').onchange = e => { S.method = e.target.value; changed(); };
$('#url').oninput = e => { S.url = e.target.value; syncParamsFromUrl(); changed(); };
$('#raw').oninput = e => { S.raw = e.target.value; changed(); };
$('#raw').onkeydown = e => {
  if (e.key === 'Tab') { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText('  ', s, t.selectionEnd, 'end'); S.raw = t.value; changed(); }
};
$('#raw-type').onchange = e => { S.rawType = e.target.value; changed(); };
$('#body-modes').onchange = e => { if (e.target.name === 'bm') { S.bodyMode = e.target.value; showBodyMode(); changed(); } };
$('#btn-beautify').onclick = () => {
  try { S.raw = JSON.stringify(JSON.parse(S.raw), null, 2); $('#raw').value = S.raw; changed(); }
  catch (e) { toast('不是合法的 JSON：' + e.message, true); }
};
function toggleBulk(on = !bulkMode) {
  if (bulkMode && !on) {   // bulk text -> rows
    S.headers = parseHeaderLines($('#bulk-text').value);
    headersEd.render(); changed();
  } else if (on) {
    $('#bulk-text').value = S.headers.filter(r => r.k || r.v).map(r => (r.on ? '' : '//') + r.k + ': ' + r.v).join('\n');
  }
  bulkMode = on;
  $('#headers-kv').style.display = on ? 'none' : '';
  $('#headers-bulk').style.display = on ? '' : 'none';
  $('#btn-bulk').textContent = on ? '表格編輯' : '批次編輯';
}
function parseHeaderLines(text) {
  const out = [];
  for (let line of text.split(/\r?\n/)) {
    let on = true;
    if (line.trim().startsWith('//')) { on = false; line = line.trim().slice(2); }
    const i = line.indexOf(':', line.trimStart().startsWith(':') ? line.indexOf(':') + 1 : 0);
    if (i <= 0) continue;
    const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
    if (!k || k.startsWith(':')) continue;   // 略過 HTTP/2 偽標頭 :authority 等
    out.push({ on, k, v });
  }
  return out;
}
$('#btn-bulk').onclick = () => toggleBulk();
$('#set-timeout').value = settings.timeout;
$('#set-follow').checked = settings.follow;
$('.settings').onchange = () => {
  settings = { timeout: +$('#set-timeout').value || 30, follow: $('#set-follow').checked };
  localStorage.setItem(LS.set, JSON.stringify(settings));
};

/* ---------- import parsers ---------- */
function shellSplit(s) {
  const out = []; let cur = '', has = false, i = 0; const n = s.length;
  while (i < n) {
    const c = s[i];
    if (c === '\\' && (s[i + 1] === '\n' || (s[i + 1] === '\r' && s[i + 2] === '\n'))) { i += s[i + 1] === '\r' ? 3 : 2; continue; }
    if (/\s/.test(c)) { if (has) { out.push(cur); cur = ''; has = false; } i++; continue; }
    has = true;
    if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) throw new Error('單引號未閉合'); cur += s.slice(i + 1, j); i = j + 1; continue; }
    if (c === '$' && s[i + 1] === "'") { const [str, end] = ansiC(s, i + 2); cur += str; i = end; continue; }
    if (c === '"') {
      i++;
      while (i < n && s[i] !== '"') {
        if (s[i] === '\\' && i + 1 < n && '"\\$`\n'.includes(s[i + 1])) { if (s[i + 1] !== '\n') cur += s[i + 1]; i += 2; }
        else cur += s[i++];
      }
      if (i >= n) throw new Error('雙引號未閉合');
      i++; continue;
    }
    if (c === '\\') { if (i + 1 < n) cur += s[i + 1]; i += 2; continue; }
    cur += c; i++;
  }
  if (has) out.push(cur);
  return out;
}
function ansiC(s, i) {   // bash $'...'
  let out = '', bytes = [];
  const flush = () => { if (bytes.length) { out += new TextDecoder().decode(new Uint8Array(bytes)); bytes = []; } };
  const map = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
  while (i < s.length && s[i] !== "'") {
    if (s[i] === '\\') {
      const d = s[i + 1];
      if (d === 'x') { const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 2)); if (m) { bytes.push(parseInt(m[0], 16)); i += 2 + m[0].length; continue; } }
      else if (/[0-7]/.test(d)) { const m = /^[0-7]{1,3}/.exec(s.slice(i + 1)); bytes.push(parseInt(m[0], 8) & 255); i += 1 + m[0].length; continue; }
      flush();
      if (d === 'u' || d === 'U') {
        const m = (d === 'u' ? /^[0-9a-fA-F]{1,4}/ : /^[0-9a-fA-F]{1,8}/).exec(s.slice(i + 2));
        if (m) { out += String.fromCodePoint(parseInt(m[0], 16)); i += 2 + m[0].length; continue; }
      }
      if (d in map) { out += map[d]; i += 2; continue; }
      out += '\\' + (d ?? ''); i += 2; continue;
    }
    flush(); out += s[i++];
  }
  flush();
  if (i >= s.length) throw new Error("$'...' 未閉合");
  return [out, i + 1];
}

const CURL_IGNORE_WITH_VALUE = new Set(['-o', '--output', '-w', '--write-out', '--connect-timeout', '-m', '--max-time', '--retry',
  '-x', '--proxy', '-T', '--upload-file', '--resolve', '--cacert', '--capath', '--cert', '--key', '-E', '-c', '--cookie-jar', '-r', '--range',
  '-K', '--config', '--limit-rate', '--max-redirs', '--interface', '-U', '--proxy-user', '--retry-delay', '--retry-max-time', '-C',
  '--continue-at', '-z', '--time-cond', '--trace', '--trace-ascii', '--stderr', '--dns-servers', '--connect-to', '--noproxy']);

function parseCurl(input) {
  let s = input.trim();
  if (/\^\s*\r?\n/.test(s) || /\^"/.test(s)) s = s.replace(/\^\s*\r?\n/g, ' ').replace(/\^(.)/g, '$1');  // Windows cmd 格式
  s = s.replace(/`\s*\r?\n/g, ' ');                                                                     // PowerShell 換行
  const args = shellSplit(s);
  if (!/^curl(\.exe)?$/i.test(args[0] || '')) throw new Error('不是 cURL 指令');
  let method = null, url = null, user = null, isJson = false, getMode = false, head = false;
  const headers = [], data = [], form = [];
  const hasH = name => headers.some(([k]) => k.toLowerCase() === name);
  for (let i = 1; i < args.length; i++) {
    let a = args[i], v;
    let m;
    if (a.startsWith('--') && (m = a.match(/^(--[\w-]+)=([\s\S]*)$/))) { a = m[1]; v = m[2]; }
    else if (/^-[XHdbuAeFom]./.test(a)) { v = a.slice(2); a = a.slice(0, 2); }
    const val = () => { if (v !== undefined) return v; if (i + 1 >= args.length) throw new Error(a + ' 缺少參數'); return args[++i]; };
    switch (a) {
      case '-X': case '--request': method = val().toUpperCase(); break;
      case '-H': case '--header': {
        const hv = val(), idx = hv.indexOf(':');
        if (idx > 0) headers.push([hv.slice(0, idx).trim(), hv.slice(idx + 1).trim()]);
        else if (hv.endsWith(';')) headers.push([hv.slice(0, -1).trim(), '']);
        break;
      }
      case '-d': case '--data': case '--data-ascii': case '--data-binary': case '--data-raw': data.push(val()); break;
      case '--data-urlencode': {
        const d = val(), e = d.indexOf('=');
        data.push(e < 0 ? encodeURIComponent(d) : e === 0 ? encodeURIComponent(d.slice(1)) : d.slice(0, e) + '=' + encodeURIComponent(d.slice(e + 1)));
        break;
      }
      case '--json': data.push(val()); isJson = true; break;
      case '-F': case '--form': case '--form-string': {
        const f = val(), e = f.indexOf('='); const k = f.slice(0, e); const fv = f.slice(e + 1);
        if (a !== '--form-string' && fv.startsWith('@')) form.push({ k, type: 'file', filename: fv.slice(1).split(';')[0] });
        else form.push({ k, type: 'text', v: a === '--form-string' ? fv : fv.replace(/;type=[^;]*$/, '') });
        break;
      }
      case '-b': case '--cookie': { const c = val(); if (c.includes('=')) headers.push(['Cookie', c]); break; }
      case '-u': case '--user': user = val(); break;
      case '-A': case '--user-agent': headers.push(['User-Agent', val()]); break;
      case '-e': case '--referer': headers.push(['Referer', val()]); break;
      case '--oauth2-bearer': headers.push(['Authorization', 'Bearer ' + val()]); break;
      case '--url': url = val(); break;
      case '-G': case '--get': getMode = true; break;
      case '-I': case '--head': head = true; break;
      default:
        if (CURL_IGNORE_WITH_VALUE.has(a)) { val(); break; }
        if (a.startsWith('-') && a.length > 1) break;   // --compressed、-k、-L、-s 等布林旗標
        if (!url) url = a;
    }
  }
  if (!url) throw new Error('cURL 指令中找不到網址');
  if (!/^[a-z][\w+.-]*:\/\//i.test(url)) url = 'http://' + url;
  if (isJson) {
    if (!hasH('content-type')) headers.push(['Content-Type', 'application/json']);
    if (!hasH('accept')) headers.push(['Accept', 'application/json']);
  }
  if (user != null) headers.push(['Authorization', 'Basic ' + b64utf8(user)]);
  let body = data.length ? data.join('&') : null;
  if (getMode && body != null) { url += (url.includes('?') ? '&' : '?') + body; body = null; }
  // curl -d 預設是 urlencoded；但內容明顯是 JSON 等格式時不強加，交給 raw 類型自動判斷
  if (body != null && !hasH('content-type') && looksUrlEncoded(body)) headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
  if (!method) method = head ? 'HEAD' : (body != null || form.length) ? 'POST' : 'GET';
  return { method, url, headers, data: body, form: form.length ? form : null };
}

function matchBrace(t, i) {
  let depth = 0, q = null;
  for (; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  throw new Error('fetch 參數的大括號未閉合');
}
function looseParse(s) {
  return JSON.parse(s.replace(/'((?:\\.|[^'\\])*)'/g, (m, c) => JSON.stringify(c.replace(/\\'/g, "'")))
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":').replace(/,\s*([}\]])/g, '$1'));
}
function parseFetch(t) {
  let i = t.indexOf('(', t.search(/fetch\s*\(/)) + 1;
  while (/\s/.test(t[i] || '')) i++;
  const q = t[i];
  if (!q || !`"'\``.includes(q)) throw new Error('fetch 的第一個參數必須是字串網址');
  let j = i + 1, raw = '';
  while (j < t.length && t[j] !== q) { if (t[j] === '\\') { raw += t[j] + (t[j + 1] || ''); j += 2; } else raw += t[j++]; }
  const url = q === '"' ? JSON.parse('"' + raw + '"') : raw.replace(/\\(.)/g, '$1');
  j++; while (/\s/.test(t[j] || '')) j++;
  let opts = {};
  if (t[j] === ',') {
    j++; while (/\s/.test(t[j] || '')) j++;
    if (t[j] === '{') {
      const objText = t.slice(j, matchBrace(t, j) + 1);
      try { opts = JSON.parse(objText); } catch { try { opts = looseParse(objText); } catch { throw new Error('無法解析 fetch 的第二個參數'); } }
    }
  }
  let headers = [];
  if (Array.isArray(opts.headers)) headers = opts.headers.map(([k, v]) => [k, String(v)]);
  else if (opts.headers) headers = Object.entries(opts.headers).map(([k, v]) => [k, String(v)]);
  if (opts.referrer && !headers.some(([k]) => /^referer$/i.test(k))) headers.push(['Referer', opts.referrer]);
  const body = typeof opts.body === 'string' ? opts.body : null;
  return { method: (opts.method || (body ? 'POST' : 'GET')).toUpperCase(), url, headers, data: body, form: null };
}

function parseRawHttp(t) {
  const norm = t.replace(/\r\n/g, '\n');
  const sep = norm.indexOf('\n\n');
  const head = sep < 0 ? norm : norm.slice(0, sep), body = sep < 0 ? '' : norm.slice(sep + 2);
  const lines = head.split('\n');
  const [method, target] = lines[0].trim().split(/\s+/);
  const headers = parseHeaderLines(lines.slice(1).join('\n')).map(r => [r.k, r.v]);
  let url = target;
  if (!/^https?:\/\//i.test(target)) {
    const host = (headers.find(([k]) => /^host$/i.test(k)) || [])[1]
      || ((lines.find(l => /^:authority:/i.test(l)) || '').replace(/^:authority:\s*/i, ''));
    if (!host) throw new Error('原始請求缺少 Host header');
    url = (/:80$/.test(host) ? 'http' : 'https') + '://' + host + target;
  }
  return { method: method.toUpperCase(), url, headers: headers.filter(([k]) => !/^(host|content-length)$/i.test(k)), data: body || null, form: null };
}

function detectRawType(ct, data) {
  ct = ct.toLowerCase();
  if (ct.includes('json')) return 'json';
  if (ct.includes('xml')) return 'xml';
  if (ct.includes('html')) return 'html';
  if (ct.includes('javascript')) return 'javascript';
  if (!ct || ct.includes('text/plain')) { try { JSON.parse(data); if (/^\s*[[{]/.test(data)) return 'json'; } catch {} }
  return 'text';
}
const looksUrlEncoded = d => /^[^=&\s]+=[^&\s]*(&[^=&\s]+=[^&\s]*)*$/.test(d);

function detectAndParse(text) {
  const t = text.trim();
  if (/^curl(\.exe)?\s/i.test(t)) return ['cURL', parseCurl(t)];
  if (/\bfetch\s*\(/.test(t)) return ['fetch', parseFetch(t)];
  if (/^[A-Z]+\s+\S+\s+HTTP\/[\d.]+\s*(\r?\n|$)/.test(t)) return ['HTTP 請求', parseRawHttp(t)];
  if (/^https?:\/\/\S+$/i.test(t)) return ['網址', { method: 'GET', url: t, headers: [], data: null, form: null }];
  throw new Error('無法辨識格式。支援：cURL、fetch()、原始 HTTP 請求、網址');
}
const looksImportable = t => /^\s*(curl(\.exe)?\s|(await\s+)?fetch\s*\(|[A-Z]+\s+\S+\s+HTTP\/[\d.]+)/.test(t);

function importText(text) {
  const [kind, r] = detectAndParse(text);
  applyImport(kind, r);
}
function applyImport(kind, r) {
  const st = blank();
  st.method = r.method;
  st.url = r.url;
  st.headers = r.headers.filter(([k]) => !k.startsWith(':')).map(([k, v]) => ({ on: true, k, v }));
  st.params = parseQuery(splitUrl(st.url).query);
  const ct = (r.headers.find(([k]) => k.toLowerCase() === 'content-type') || [])[1] || '';
  if (r.form) {
    st.bodyMode = 'formdata';
    st.formdata = r.form.map(f => f.type === 'file' ? { on: true, k: f.k, v: '', type: 'file', file: { name: f.filename, type: '', b64: '' } } : { on: true, k: f.k, v: f.v, type: 'text', file: null });
    st.headers = st.headers.filter(x => x.k.toLowerCase() !== 'content-type');
  } else if (r.data != null && r.data !== '') {
    if (/x-www-form-urlencoded/i.test(ct) && looksUrlEncoded(r.data)) {
      st.bodyMode = 'urlencoded';
      st.urlencoded = r.data.split('&').map(p => { const i = p.indexOf('='); return { on: true, k: formDecode(p.slice(0, i)), v: formDecode(p.slice(i + 1)) }; });
    } else {
      st.bodyMode = 'raw'; st.raw = r.data; st.rawType = detectRawType(ct, r.data);
    }
  }
  S = st;
  renderAll(); changed();
  selectTab($('[data-group=req]'), st.bodyMode !== 'none' ? 'body' : 'headers');
  const missing = st.formdata.filter(f => f.type === 'file' && !f.file?.b64).length;
  toast(`已從 ${kind} 帶入：${st.method}，${active(st.headers).length} 個 header` + (st.bodyMode !== 'none' ? '，含 body' : '') + (missing ? `（請重新選擇 ${missing} 個檔案）` : ''));
}

/* ---------- import UI ---------- */
const modal = $('#modal');
function openImport(prefill = '') { $('#import-text').value = prefill; $('#import-err').textContent = ''; modal.classList.add('on'); $('#import-text').focus(); }
const closeImport = () => modal.classList.remove('on');
$('#btn-import').onclick = () => openImport();
$('#import-cancel').onclick = closeImport;
modal.onclick = e => { if (e.target === modal) closeImport(); };
$('#import-ok').onclick = () => {
  try { importText($('#import-text').value); closeImport(); } catch (e) { $('#import-err').textContent = e.message; }
};
async function clipImport() {
  let text;
  try { text = await readClipboard(); }
  catch { openImport(); toast('無法讀取剪貼簿，請直接貼上', true); return; }
  if (!text || !text.trim()) { openImport(); toast('剪貼簿是空的', true); return; }
  try { importText(text); } catch (e) { openImport(text); $('#import-err').textContent = e.message; }
}
$('#btn-clip').onclick = clipImport;
// 在網址列或頁面空白處貼上 cURL / fetch 時自動帶入
document.addEventListener('paste', e => {
  const text = e.clipboardData.getData('text');
  const tg = e.target, editable = tg.closest && tg.closest('input,textarea,[contenteditable]');
  if (modal.classList.contains('on')) return;
  if ((editable && tg.id !== 'url') || !looksImportable(text)) return;
  e.preventDefault();
  try { importText(text); } catch (err) { toast(err.message, true); }
});

/* ---------- build & send ---------- */
function buildOutgoing() {
  let url = S.url.trim();
  if (!url) throw new Error('請輸入網址');
  if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
  const headers = active(S.headers).map(r => [r.k.trim(), r.v]);
  const hasCT = headers.some(([k]) => k.toLowerCase() === 'content-type');
  let body = { kind: 'none' };
  if (S.bodyMode === 'raw') {
    body = { kind: 'raw', text: S.raw };
    if (!hasCT) headers.push(['Content-Type', RAW_CT[S.rawType]]);
  } else if (S.bodyMode === 'urlencoded') {
    body = { kind: 'raw', text: active(S.urlencoded).map(r => formEncode(r.k) + '=' + formEncode(r.v)).join('&') };
    if (!hasCT) headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
  } else if (S.bodyMode === 'formdata') {
    const fields = active(S.formdata).map(r => r.type === 'file'
      ? { key: r.k, type: 'file', filename: r.file?.name, contentType: r.file?.type, b64: r.file?.b64 || '' }
      : { key: r.k, type: 'text', value: r.v });
    const missing = fields.find(f => f.type === 'file' && !f.b64);
    if (missing) throw new Error(`form-data 欄位「${missing.key}」尚未選擇檔案`);
    body = { kind: 'multipart', fields };
  }
  return { method: S.method, url, headers, body };
}

let inflight = null;
async function send() {
  if (inflight) { inflight.abort(); return; }
  let out;
  try { out = buildOutgoing(); } catch (e) { toast(e.message, true); return; }
  if (bulkMode) { toggleBulk(false); out = buildOutgoing(); }
  const btn = $('#send');
  inflight = new AbortController();
  btn.textContent = '取消';
  $('#resmeta').replaceChildren();
  $('#res-body').innerHTML = '<div class="res-empty"><div class="spinner"></div>傳送中…</div>';
  const snapshot = stripFiles(S);
  const ctl = inflight;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, settings.timeout * 1000);
  try {
    const res = await remoteSend(out, ctl.signal);
    showResponse(res);
    addHistory(snapshot, res);
  } catch (e) {
    let msg = e.message;
    if (e.name === 'AbortError') msg = timedOut ? `請求逾時（${settings.timeout} 秒）` : '已取消';
    showResponse({ error: msg });
    if (e.name !== 'AbortError' || timedOut) addHistory(snapshot, { error: msg });
  } finally {
    clearTimeout(timer);
    inflight = null; btn.textContent = '送出';
  }
}

/* 實際發送交給背景 service worker（sender.js），DevTools 面板與獨立分頁共用 */
let reqSeq = 0;
function remoteSend(out, signal) {
  const id = Date.now() + '-' + (++reqSeq);
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      chrome.runtime.sendMessage({ type: 'abort', id }).catch(() => {});
      const e = new Error('aborted'); e.name = 'AbortError'; reject(e);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    chrome.runtime.sendMessage({ type: 'send', id, out, follow: settings.follow }).then(r => {
      signal.removeEventListener('abort', onAbort);
      if (!r) reject(new Error('背景程式沒有回應，請到 chrome://extensions 重新載入擴充功能'));
      else if (r.error) { const e = new Error(r.error); e.name = r.name || 'Error'; reject(e); }
      else resolve(r);
    }, reject);
  });
}

$('#send').onclick = send;
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (modal.classList.contains('on')) $('#import-ok').click(); else send(); }
  if (e.key === 'Escape' && modal.classList.contains('on')) closeImport();
});

/* ---------- response ---------- */
let lastRes = null, resView = 'pretty';
function hlJson(str) {
  return esc(str).replace(/("(\\u[0-9a-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?)/g, m => {
    let c = 'j-n';
    if (m[0] === '"') c = /:$/.test(m) ? 'j-k' : 'j-s';
    else if (m === 'true' || m === 'false') c = 'j-b';
    else if (m === 'null') c = 'j-x';
    return `<span class="${c}">${m}</span>`;
  });
}
function showResponse(res) {
  lastRes = res;
  const meta = $('#resmeta');
  if (res.error) {
    meta.replaceChildren();
    $('#res-body').replaceChildren(h('div', { class: 'res-error' }, res.error));
    $('#res-headers').replaceChildren(); $('#cnt-rheaders').textContent = '';
    return;
  }
  const st = String(res.status)[0];
  meta.replaceChildren(
    h('span', {}, '狀態 ', h('b', { class: 'st-' + st }, `${res.status} ${res.reason}`)),
    h('span', {}, '時間 ', h('b', {}, `${Math.round(res.ms)} ms`)),
    h('span', {}, '大小 ', h('b', {}, fmtBytes(res.size) + (res.truncated ? '（已截斷）' : ''))),
    h('button', { class: 'btn ghost sm', onclick: copyResponse }, '複製')
  );
  $('#cnt-rheaders').textContent = `(${res.headers.length})`;
  $('#res-headers').replaceChildren(h('table', { class: 'hdrs' }, res.headers.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', { class: 'mono' }, v)))));
  resView = 'pretty';
  renderResBody();
}
function renderResBody() {
  const res = lastRes, box = $('#res-body');
  const ct = res.contentType || '';
  const isImg = ct.startsWith('image/');
  const isHtml = ct.includes('html');
  let json = null;
  if (res.text != null) { try { if (/^\s*[[{]/.test(res.text) || ct.includes('json')) json = JSON.parse(res.text); } catch {} }
  const views = ['pretty', 'raw']; if (isImg || isHtml) views.push('preview');
  const seg = h('div', { class: 'seg' }, views.map(v => h('button', { class: v === resView ? 'on' : '', onclick: () => { resView = v; renderResBody(); } },
    { pretty: 'Pretty', raw: 'Raw', preview: 'Preview' }[v])));
  const bar = h('div', { class: 'toolrow' }, seg, h('span', { class: 'grow' }), res.url ? h('span', { class: 'muted mono', style: 'font-size:11px' }, res.url) : null);
  let content;
  if (resView === 'preview' && isImg) {
    const src = res.b64 ? `data:${ct};base64,${res.b64}` : `data:${ct};charset=utf-8,${encodeURIComponent(res.text)}`;
    content = h('img', { class: 'preview', src });
  } else if (resView === 'preview' && isHtml) {
    content = h('iframe', { class: 'preview', sandbox: '', srcdoc: res.text || '' });
  } else if (res.text == null) {
    content = h('div', { class: 'res-empty' }, `二進位內容（${ct || '未知類型'}，${fmtBytes(res.size)}）`, isImg ? '可切到 Preview 檢視' : '');
  } else if (res.text === '') {
    content = h('div', { class: 'res-empty' }, '（回應沒有內容）');
  } else {
    const pre = h('pre', { class: 'body' });
    if (resView === 'pretty' && json !== null) {
      const pretty = JSON.stringify(json, null, 2);
      if (pretty.length < 2e6) pre.innerHTML = hlJson(pretty); else pre.textContent = pretty;
    } else pre.textContent = res.text;
    content = pre;
  }
  box.replaceChildren(bar, content);
}
function copyResponse() {
  if (!lastRes || lastRes.text == null) return toast('沒有可複製的文字內容', true);
  let t = lastRes.text; try { if (resView === 'pretty') t = JSON.stringify(JSON.parse(t), null, 2); } catch {}
  copyText(t).then(() => toast('已複製回應內容'), () => toast('無法寫入剪貼簿', true));
}

/* ---------- export cURL ---------- */
$('#btn-curl').onclick = () => {
  let o; try { o = buildOutgoing(); } catch (e) { return toast(e.message, true); }
  const q = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const parts = ['curl ' + q(o.url)];
  if (o.method !== 'GET' || o.body.kind !== 'none') parts.push('-X ' + o.method);
  o.headers.forEach(([k, v]) => parts.push('-H ' + q(`${k}: ${v}`)));
  if (o.body.kind === 'raw') parts.push('--data-raw ' + q(o.body.text));
  if (o.body.kind === 'multipart') o.body.fields.forEach(f => parts.push('-F ' + q(f.type === 'file' ? `${f.key}=@${f.filename}` : `${f.key}=${f.value}`)));
  copyText(parts.join(' \\\n  ')).then(() => toast('已複製 cURL 指令'), () => toast('無法寫入剪貼簿', true));
};

/* ---------- history ---------- */
function addHistory(snapshot, res) {
  history.unshift({ ts: Date.now(), req: snapshot, status: res.status ?? null, ms: res.ms ?? null, error: !!res.error });
  history = history.slice(0, 100);
  try { localStorage.setItem(LS.hist, JSON.stringify(history)); } catch { history = history.slice(0, 30); localStorage.setItem(LS.hist, JSON.stringify(history)); }
  renderHistory();
}
function renderHistory() {
  const box = $('#history');
  if (!history.length) { box.replaceChildren(h('div', { class: 'empty' }, '送出的請求會記錄在這裡')); return; }
  box.replaceChildren(...history.map(it => h('div', { class: 'h-item', title: it.req.url, onclick: () => {
    S = Object.assign(blank(), clone(it.req)); renderAll(); changed(); document.body.classList.remove('drawer'); toast('已載入歷史請求');
  } },
    h('span', { class: 'm m-' + it.req.method }, it.req.method),
    h('span', { class: 'u' }, it.req.url.replace(/^https?:\/\//, '')),
    h('span', { class: 'meta' }, (it.error ? '錯誤' : it.status + ' · ' + Math.round(it.ms) + ' ms') + ' · ' + ago(it.ts))
  )));
}
$('#btn-clear-history').onclick = () => { history = []; localStorage.removeItem(LS.hist); renderHistory(); };
$('#btn-new').onclick = () => { S = blank(); renderAll(); changed(); $('#url').focus(); };

/* ---------- splitter ---------- */
$('#splitter').onmousedown = e => {
  e.preventDefault();
  const main = $('main'), top = main.getBoundingClientRect().top + $('.reqline').offsetHeight;
  const move = ev => {
    const total = main.getBoundingClientRect().bottom - top - 6;
    const a = Math.min(Math.max(ev.clientY - top, 80), total - 80);
    main.style.gridTemplateRows = `auto ${a}px 6px minmax(0,1fr)`;
  };
  const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
  addEventListener('mousemove', move); addEventListener('mouseup', up);
};

/* ---------- init ---------- */
renderAll();
renderHistory();
if (MINI) {
  $('#btn-clip').textContent = '📋 剪貼簿';
  $('#btn-import').textContent = '貼上…';
  $('#btn-curl').textContent = '複製 cURL';
  $('#btn-new').textContent = '＋';
  $('#btn-new').title = '新請求';
  $('#btn-reqs').onclick = () => document.body.classList.toggle('drawer');
}
if (QS.get('mode') === 'clip') clipImport();
else if (MINI && QS.get('mode') === 'menu') document.body.classList.add('drawer');

/* 側邊欄：接收背景程式的指令（右鍵選單、快捷鍵） */
if (SIDE && hasExt) {
  const runCmd = cmd => {
    if (!cmd || Date.now() - cmd.n > 10000) return;   // 太舊的指令不處理
    chrome.storage.session.remove('sideCmd').catch(() => {});
    if (cmd.mode === 'clip') { document.body.classList.remove('drawer'); clipImport(); }
    else document.body.classList.add('drawer');
  };
  chrome.storage.session.get('sideCmd').then(r => runCmd(r.sideCmd)).catch(() => {});
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'session' && ch.sideCmd?.newValue) runCmd(ch.sideCmd.newValue); });
}
$('#res-body').innerHTML = '<div class="res-empty"><div style="font-size:15px">在任一網頁開 DevTools → 「API Tester」分頁 → 點請求即可帶入</div><div>或按「📋 從剪貼簿匯入」、在網址列直接貼上 cURL / fetch</div></div>';

