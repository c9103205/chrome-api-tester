// 背景 service worker 不能碰剪貼簿，由這個隱藏頁面代為讀取
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'offscreen-read-clipboard') return;
  const t = document.getElementById('t');
  t.value = '';
  t.focus();
  document.execCommand('paste');
  reply(t.value);
});
