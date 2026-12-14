/**
 * 班級打卡系統｜學生帳號登入橋接
 *
 * 學生帳號（@student.example.org）和老師帳號屬於不同的 Google Workspace，
 * 主系統（以老師身分執行）讀不到學生的 email。這個小程式以「學生自己的身分」執行，
 * 只申請「查看電子郵件地址」權限；讀出 email 後用私鑰簽一張 7 天有效的通行證，
 * 帶回主系統，主系統用公開金鑰驗證（無法偽造）。
 *
 * ⚠️ 下方私鑰請勿外流，也不要把這個專案分享給別人。
 */
const PRIVATE_KEY = String(PropertiesService.getScriptProperties().getProperty('PRIVATE_KEY') || '').replace(/\\n/g,'\n');
const TTL_SECONDS = 7 * 24 * 60 * 60;   // 7 天
// 只接受 Apps Script 網頁應用程式的 /exec 網址；回傳時一律改成不含網域的標準網址
const RETURN_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[A-Za-z0-9.-]+\/|macros\/)s\/([A-Za-z0-9_-]+)\/exec$/;

function doGet(e) {
  const p = (e && e.parameter) || {};
  const m = String(p.return || '').match(RETURN_RE);
  if (!m || !PRIVATE_KEY || m[1] !== PropertiesService.getScriptProperties().getProperty('RETURN_ID')) return page_('網址不完整', '<p>請從老師給的打卡連結進入。</p>');
  const ret = 'https://script.google.com/macros/s/' + m[1] + '/exec';
  const cls = /^[A-Z0-9_-]{1,20}$/.test(p.class || '') ? p.class : '';
  const email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  if (!email) return page_('沒有取得帳號', '<p>請先登入學校的 Google 帳號，再重新打開這個網址。</p>');
  const token = signToken_({ e: email, x: Math.floor(Date.now() / 1000) + TTL_SECONDS, a: m[1] });
  const url = ret + '?' + (cls ? 'class=' + cls + '&' : '') + 't=' + token;
  return page_('你好，' + email,
    '<p>確認是你的帳號後，按下面的按鈕進入打卡。</p>' +
    '<p><a class="go" href="' + url + '" target="_top">✅ 進入打卡</a></p>' +
    '<p class="tip">不是你的帳號？請登出這個 Google 帳號，改用自己的學校帳號登入後再開一次。</p>');
}

/** 通行證＝base64url(JSON) + "." + base64url(RSA-SHA256 簽章)。 */
function signToken_(data) {
  const payload = Utilities.base64EncodeWebSafe(JSON.stringify(data), Utilities.Charset.UTF_8).replace(/=+$/, '');
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(payload, PRIVATE_KEY)).replace(/=+$/, '');
  return payload + '.' + sig;
}

function page_(title, body) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><base target="_top">' +
    '<style>body{font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif;background:#f6f3ff;color:#2b2350;margin:0;padding:40px 16px;text-align:center}' +
    '.card{max-width:440px;margin:0 auto;background:#fff;border-radius:24px;padding:28px 22px;box-shadow:0 6px 24px rgba(43,35,80,.1)}' +
    'h2{margin:0 0 10px;font-size:22px;word-break:break-all}' +
    '.go{display:inline-block;background:#6d4aff;color:#fff;text-decoration:none;font-weight:900;font-size:20px;border-radius:16px;padding:14px 26px;box-shadow:0 4px 0 #4a28d6}' +
    '.tip{color:#7a7399;font-size:13px}</style></head><body><div class="card"><h2>' + esc(title) + '</h2>' + body + '</div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('學生帳號登入')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
