'use strict';
/* 在背景 service worker 中執行實際的 HTTP 請求 */
/* 瀏覽器的 fetch 不允許設定 Cookie / Origin / Referer / User-Agent 等標頭，
   改用 declarativeNetRequest 的 session rule 只對「本擴充功能發出的請求」改寫標頭。 */
const FORBIDDEN = /^(accept-charset|access-control-request-headers|access-control-request-method|cookie|cookie2|date|dnt|origin|referer|user-agent|via|proxy-.*|sec-.*)$/i;
const DROP = /^(accept-encoding|connection|content-length|host|keep-alive|te|trailer|transfer-encoding|upgrade|expect)$/i;
const DNR_RULE_ID = 1;
async function setDnrHeaders(list) {
  if (!globalThis.chrome?.declarativeNetRequest) return;
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [DNR_RULE_ID],
    addRules: list.length ? [{
      id: DNR_RULE_ID, priority: 1,
      action: { type: 'modifyHeaders', requestHeaders: list },
      condition: { initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest', 'other'] }
    }] : []
  });
}
function b64ToBytes(b64) { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function bytesToB64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }

async function doSend(out, follow, signal) {
  const headers = new Headers();
  const dnr = [];
  for (const [k, v] of out.headers) {
    if (DROP.test(k) || k.startsWith(':')) continue;
    if (out.body.kind === 'multipart' && k.toLowerCase() === 'content-type') continue;
    if (FORBIDDEN.test(k)) dnr.push({ header: k, operation: 'set', value: v });
    else { try { headers.append(k, v); } catch { dnr.push({ header: k, operation: 'set', value: v }); } }
  }
  // 沒有指定 Origin 時移除瀏覽器自動加的 chrome-extension://… Origin，避免被伺服器拒絕
  if (!dnr.some(x => /^origin$/i.test(x.header))) dnr.push({ header: 'Origin', operation: 'remove' });
  await setDnrHeaders(dnr);

  let body;
  if (out.body.kind === 'raw') body = out.body.text;
  else if (out.body.kind === 'multipart') {
    body = new FormData();
    for (const f of out.body.fields) {
      if (f.type === 'file') body.append(f.key, new Blob([b64ToBytes(f.b64)], { type: f.contentType || 'application/octet-stream' }), f.filename || 'file');
      else body.append(f.key, f.value);
    }
  }
  if (['GET', 'HEAD'].includes(out.method)) body = undefined;   // fetch 規格不允許 GET/HEAD 帶 body

  const t0 = performance.now();
  const r = await fetch(out.url, {
    method: out.method, headers, body, signal,
    credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    redirect: follow ? 'follow' : 'manual'
  });
  if (r.type === 'opaqueredirect') {
    return { status: '3xx', reason: '重新導向（未跟隨）', url: out.url, headers: [], ms: performance.now() - t0, size: 0, contentType: '',
      text: '伺服器回傳重新導向。瀏覽器限制下無法讀取 Location，請在「設定」開啟「自動跟隨重新導向」。' };
  }
  const buf = new Uint8Array(await r.arrayBuffer());
  const ms = performance.now() - t0;
  const ct = (r.headers.get('content-type') || '').toLowerCase();
  const charset = (/charset=([\w-]+)/.exec(ct) || [])[1] || 'utf-8';
  const texty = /json|text|xml|javascript|html|x-www-form-urlencoded|graphql|yaml|csv/.test(ct);
  const res = { status: r.status, reason: r.statusText, url: r.url, headers: [...r.headers.entries()], ms, size: buf.length, contentType: ct };
  let text = null;
  if (texty || !ct) {
    try { text = new TextDecoder(charset, { fatal: true }).decode(buf); }
    catch { if (texty) text = new TextDecoder('utf-8').decode(buf); }
  }
  if (text != null) res.text = text; else res.b64 = bytesToB64(buf);
  return res;
}
