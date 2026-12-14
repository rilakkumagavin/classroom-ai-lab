// v61 教學發行版。先在綁定試算表執行 setup。選用設定一律讀取本專案指令碼屬性。
function labSetting_(key) { return String(PropertiesService.getScriptProperties().getProperty(key) || '').trim(); }
const QR_ONLY = labSetting_('QR_ONLY') === 'true';
const MAIN_SS_ID = QR_ONLY ? labSetting_('MAIN_SS_ID') : '';
const PUBLIC_URL = labSetting_('PUBLIC_URL');
const PUBLIC_FOR_SS = labSetting_('PUBLIC_FOR_SS');
/**
 * 班級打卡系統 — Google Apps Script 後端
 * 設計者：青溪國小資訊組 Gavin Huang
 * 兩種打卡方式：
 *   1. 電腦教室：學生用學校 Google 帳號登入，自己打卡（網址不加參數）
 *   2. 一般教室：老師開「點名板」（?page=kiosk），預設全班到校，老師勾選未到者
 * 老師後台：?page=teacher
 */

const TZ = 'Asia/Taipei';

/* ───────────── 版本與更新提示 ─────────────
 * 每次改版：APP_VERSION 加 1，並在 APP_CHANGELOG 最前面加一行。
 * 主系統的「QR 公開打卡」專案提供 ?page=version（不用登入、不讀任何資料），
 * 其他老師複製的系統在老師後台會去查，發現比自己新就顯示提示與更新方式。 */
const APP_VERSION = 61;
const APP_CHANGELOG = [
  [61, '2026-12-14', '今天有學生掃 QR Code 或點名字打卡時，沒打卡的學生預設「未到」（不再預設到校）'],
  [60, '2026-11-17', '學生登入頁可切換 Google 帳號'],
  [59, '2026-11-13', '黑板畫面每次打開都從「黑板」開始；黑板日期一律顯示今天（今天還沒登記作業時沿用最近一次並註明日期）；儀表板「前日作業未交」改算人數；作業裡的英數（如 P5~P6）在黑板上橫著寫'],
  [58, '2026-11-10', '學生帳號登入一次可用 7 天，再打開打卡網址不用重新登入；新增「不是我／切換帳號」'],
  [57, '2026-11-10', '修正學生帳號（stu 網域）登入打卡時出現「已封鎖」的問題'],
  [56, '2026-11-09', '分組時黑板上不再顯示分組規則的說明（學生看不到）'],
  [55, '2026-11-08', '名單可以記錄性別；分組時可以讓男女盡量平均'],
  [54, '2026-11-08', '老師後台會提示新版本，並說明更新方式'],
  [53, '2026-11-08', '抽籤、分組加上「清空」：示範後可以清空名單並收回加分'],
  [52, '2026-11-08', '新學期：封存舊學期資料，名單與設定保留（網址不變）'],
  [51, '2026-11-08', '資料累積後讀取更快（積分彙總快取）'],
  [50, '2026-11-08', '黑板小工具：抽籤、隱藏彩蛋、全班／個別加分'],
  [47, '2026-11-08', '黑板小工具：班級分組（不能同組、要同組、排除名單）'],
  [43, '2026-11-08', '黑板小工具：粉筆時鐘、考試時間（沙漏倒數）'],
];
const APP_UPDATE_FEED = labSetting_('APP_UPDATE_FEED');
const APP_TEMPLATE_COPY = labSetting_('APP_TEMPLATE_COPY');
const APP_AUTHOR = '青溪國小資訊組 Gavin Huang';
function versionInfo_() {
  return { version: APP_VERSION, notes: APP_CHANGELOG.map(r => ({ v: r[0], date: r[1], text: r[2] })), template: APP_TEMPLATE_COPY, author: APP_AUTHOR };
}
const SH = {
  CLASSES: '班級設定',
  ROSTER: '學生名單',
  SUMMARY: '出席總表',
  LOG: '打卡紀錄',
  POINTS: '積分紀錄',
  BEHAVIOR: '行為項目',
  SETTINGS: '設定',
  HW: '每日作業',
  HWSUB: '作業繳交',
};
const DEFAULT_CLASS_ID = 'C001';
var ACTIVE_CLASS_ID = DEFAULT_CLASS_ID;
const STATUS = ['準時', '遲到', '請假', '未到'];
const SUMMARY_MARK = { '準時': '✓', '遲到': '遲', '請假': '假', '未到': '缺' };
// 作業繳交狀態：已交／補交由老師登記；自填＝學生打卡時自己回報，等老師確認
const HW_STATUS = ['已交', '補交', '自填', '未交'];
const HW_MARK = { '已交': '✓', '補交': '補', '自填': '自', '未交': '✗' };
const HW_FROM_MARK = { '✓': '已交', '補': '補交', '自': '自填', '✗': '未交' };
const HW_COLOR = { '已交': '#dcfce7', '補交': '#dbeafe', '自填': '#fef9c3', '未交': '#fee2e2' };
const HW_REWARD = { '已交': 1, '補交': 1 }; // 只有老師確認的才加能量

const DEFAULT_SETTINGS = [
  ['班級名稱', 'XXX年度-555', '顯示在每個頁面上方'],
  ['學生打卡方式', '帳號登入', '帳號登入：學生用已列入名單的帳號；教室點名板：老師登入，預設全到並勾選未到學生'],
  ['開放打卡時間', '07:00', '這個時間之前不能打卡'],
  ['準時截止時間', '07:50', '這個時間（含）之前打卡算準時，之後算遲到'],
  ['停止打卡時間', '12:00', '這個時間之後不能打卡，請老師在後台補登'],
  ['準時加分', '1', '學生準時打卡或老師點名為到校時自動加的分數'],
  ['遲到加分', '0', '遲到打卡自動加的分數（可填 0 或負數）'],
  ['交作業加分', '1', '每項作業被老師登記為「已交」或「補交」時自動加的能量（0 表示不加）'],
  ['黑板注音', '關閉', '開啟後，作業黑板會加注音。破音字可在老師後台「每日作業」的黑板預覽點字修改'],
  ['黑板格子', '關閉', '開啟後，黑板上每個字放進對齊的方格（像稿紙）。教室黑板右上角也可以按「▦ 格子」單獨切換'],
  ['黑板作業', '開啟', '關閉後只做上課點名：不顯示作業黑板、每日作業與作業繳交（資料都保留，隨時可以再開啟）'],
  ['點名板收作業', '點名＋收作業', '教室點名板的模式。點名＋收作業：點名時可以一起登記作業與聯絡簿；只點名：點名板只點到校、未到、請假，作業改在後台登記'],
  ['收作業預設', '全部未交', '點名板收作業與聯絡簿時，還沒登記的學生預設算什麼。全部未交：學生交了自己點掉（改成已交）；全部已交：老師點未交的人'],
  ['考試名稱', '', '教室畫面「考試時間」上方的標題，例如：期中定期評量'],
  ['考試時間表', '', '教室畫面「考試時間」用，一行一科：科目 開始-結束，例如：國語 08:45-09:25'],
  ['分組不能同組', '', '教室黑板「分組」用。一行寫一組座號，這些學生不會被分在同一組，例如：3 15 22'],
  ['分組要同組', '', '教室黑板「分組」用。一行寫一組座號，這些學生一定分在同一組，例如：5 6'],
  ['抽籤加分', '1', '教室黑板「抽籤」抽到學生時自動加的分數（0 表示不自動加分，可在黑板上另外按 +1、+2）'],
  ['抽籤彩蛋', '關閉', '開啟後，抽籤時偶爾出現隱藏彩蛋：抽到的學生隨機多加 1–3 分'],
  ['每日聯絡簿', '開啟', '每天都要確認的聯絡簿繳交（不寫在黑板作業裡）。點名時可一起登記；未到、請假的學生自動記為未交'],
  ['點名預設', '全班到校', '導師點名時，還沒點到的學生預設算什麼。全班到校：老師點未到的人；全部未到：老師點到校的人'],
  ['上課日', '1,2,3,4,5', '1=週一 … 7=週日。上課日會自動在「出席總表」新增當天日期'],
  ['老師信箱', '', '教師帳號由部署者與 TEACHERS 名單判定，這個舊欄位不再使用'],
];

const DEFAULT_BEHAVIORS = [
  ['🙋', '積極發言', 1],
  ['🤝', '幫助同學', 1],
  ['📚', '作業完成', 1],
  ['🎯', '專心上課', 1],
  ['🧹', '打掃認真', 1],
  ['💬', '上課聊天', -1],
  ['📝', '忘記帶作業', -1],
  ['🐢', '動作太慢', -1],
];


/* ───────────── 選單與初始化 ───────────── */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🏫 打卡系統')
    .addItem('① 初始化（第一次使用請先按）', 'setup')
    .addItem('新增今天的日期欄', 'dailyRollover')
    .addItem('顯示網頁連結', 'showLinks')
    .addItem('📊 更新儀表板與統計彙整', 'updateDashboardsMenu')
    .addItem('分享與部署說明', 'showShareHelp')
    .addToUi();
}

function setup() {
  requireOwner_();
  const book = SpreadsheetApp.getActive();
  if (book) PropertiesService.getScriptProperties().setProperty('BOUND_BOOK',book.getId());
  const ss = ss_();
  ensureSheet_(ss, SH.CLASSES, ['班級代碼', '班級名稱', '啟用'], [1]);
  ensureSheet_(ss, SH.ROSTER, ['座號', '姓名', '學生信箱'], [1, 2, 3]);
  ensureSheet_(ss, SH.SUMMARY, ['座號', '姓名', '學生信箱'], [1, 2, 3]);
  ensureSheet_(ss, SH.LOG, ['日期', '時間', '座號', '姓名', '學生信箱', '狀態', '方式'], [1, 2, 3]);
  ensureSheet_(ss, SH.POINTS, ['時間戳記', '日期', '座號', '姓名', '學生信箱', '項目', '分數', '操作者'], [1, 2, 3]);
  const b = ensureSheet_(ss, SH.BEHAVIOR, ['圖示', '項目', '分數']);
  if (b.getLastRow() < 2) b.getRange(2, 1, DEFAULT_BEHAVIORS.length, 3).setValues(DEFAULT_BEHAVIORS);
  ensureSheet_(ss, SH.HW, ['日期', '作業內容', '更新時間', '注音'], [1]);
  ensureSheet_(ss, SH.HWSUB, ['座號', '姓名', '學生信箱'], [1, 2, 3]);
  const s = ensureSheet_(ss, SH.SETTINGS, ['設定', '值', '說明'], [2]);
  const have = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().flat().map(String) : [];
  const missing = DEFAULT_SETTINGS.filter(r => have.indexOf(r[0]) < 0);
  if (missing.length) s.getRange(s.getLastRow() + 1, 1, missing.length, 3).setValues(missing);
  const modeRow = have.indexOf('學生打卡方式');
  if (modeRow >= 0) s.getRange(modeRow + 2, 3).setValue(DEFAULT_SETTINGS.filter(r => r[0] === '學生打卡方式')[0][2]);
  s.setColumnWidth(3, 420);
  forget_();

  // 舊版資料沿用原工作表，作為第一個班級，不需搬動既有紀錄。
  const classSheet = sheet_(SH.CLASSES);
  if (classSheet.getLastRow() < 2) {
    const className = getSettings_()['班級名稱'] || 'XXX年度-555';
    classSheet.getRange(2, 1, 1, 3).setValues([[DEFAULT_CLASS_ID, className, '是']]);
    forget_('classes');
  }

  // 每天早上 6 點自動新增當天日期欄（只建一次）
  const exists = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'rollover_');
  if (!exists) {
    ScriptApp.newTrigger('rollover_').timeBased().atHour(6).everyDays(1).inTimezone(TZ).create();
  }
  syncSummaryRows_();
  dailyRollover();
  try {
    SpreadsheetApp.getUi().alert('初始化完成！\n\n第一班已登記為 C001，舊資料會沿用。到老師後台可新增其他班級並分別匯入名單。\n\n到「設定」調整打卡時間，再部署網頁應用程式。');
  } catch (e) { /* 從編輯器執行時沒有 UI */ }
}

/*
 * 從試算表選單或編輯器執行時，ScriptApp.getService().getUrl() 回傳的是 @HEAD 開發版網址，打開會出現「無法開啟這個檔案」。
 * 只有在網頁裡（doGet）取得的才是真正部署的網址，所以每次開網頁時記下來，選單「顯示網頁連結」用記下來的網址。
 */
function rememberWebUrl_() {
  try {
    const u = ScriptApp.getService().getUrl();
    if (!u || /\/dev(\?|$)/.test(u)) return;
    const p = PropertiesService.getScriptProperties();
    if (p.getProperty('WEB_URL') !== u) p.setProperty('WEB_URL', u);
  } catch (e) { /* 記不下來也不影響網頁 */ }
}

/** 剛複製、還沒按「① 初始化」就部署的系統：第一次開網頁時自動建立工作表（已初始化的只多檢查兩張表名）。 */
function ensureSetup_() {
  try {
    const ss = ss_();
    if (!ss.getSheetByName(SH.CLASSES) || !ss.getSheetByName(SH.SETTINGS)) setup();
  } catch (e) { /* 失敗時照舊顯示原本的錯誤畫面，老師仍可用選單「① 初始化」 */ }
}

function showLinks() {
  requireOwner_();
  const url = PropertiesService.getScriptProperties().getProperty('WEB_URL');
  const msg = url
    ? classes_().map(c => c.name + '：\n學生打卡：' + url + '?class=' + c.id +
      '\n教室點名板：' + url + '?page=kiosk&class=' + c.id +
      '\n老師後台：' + url + '?page=teacher&class=' + c.id).join('\n\n')
    : '還沒取得網頁網址，請依下面步驟：\n\n' +
      '1. 擴充功能 → Apps Script → 右上角「部署 → 管理部署作業」，複製「網頁應用程式」網址（結尾是 /exec）。\n' +
      '   （還沒部署：「部署 → 新增部署作業」→ 類型「網頁應用程式」→ 執行身分「我」→ 部署）\n' +
      '2. 直接打開這個網址就是老師後台（請存成書籤）。\n\n' +
      '打開一次之後，這裡就會顯示所有正確的連結。';
  SpreadsheetApp.getUi().alert(msg);
}

/* ───────────── 網頁入口 ───────────── */

function doGet(e) {
  // 最新版本資訊（給其他老師的後台查詢；不用登入、不讀任何資料）
  if (e && e.parameter && e.parameter.page === 'version') {
    return ContentService.createTextOutput(JSON.stringify(versionInfo_())).setMimeType(ContentService.MimeType.JSON);
  }
  // 沒有指定頁面：老師打開部署網址（後面什麼都沒加）直接進老師後台；學生或其他網址參數照舊是學生頁
  const P0 = (e && e.parameter) || {};
  let page = P0.page || '';
  if (!page) page = (!Object.keys(P0).length && isTeacher_(currentEmail_())) ? 'teacher' : 'student';
  const hasKey = !!(e && e.parameter && e.parameter.d);
  if (typeof QR_ONLY !== 'undefined' && QR_ONLY && page !== 'qr' && !(page === 'kiosk' && hasKey)) {
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:30px;text-align:center">這是 QR 掃碼打卡專用網址，請掃描教室螢幕上的 QR Code。</p>')
      .setTitle('掃碼打卡').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  rememberWebUrl_();
  if (!(typeof QR_ONLY !== 'undefined' && QR_ONLY)) ensureSetup_();
  const requestedClass = (e && e.parameter && e.parameter.class) || '';
  const validClass = /^[A-Z0-9_-]{1,20}$/.test(requestedClass) ? requestedClass : '';
  const classId = validClass || (page === 'student' ? '' : DEFAULT_CLASS_ID);
  const files = { student: 'Student', teacher: 'Teacher', kiosk: 'Kiosk', qr: 'Qr' };
  const t = HtmlService.createTemplateFromFile(files[page] || 'Student');
  // QR 公開專案的 getService().getUrl() 是 @HEAD 開發版網址（要登入），改用公開網址
  t.appUrl = (typeof QR_ONLY !== 'undefined' && QR_ONLY) ? publicUrl_() : ScriptApp.getService().getUrl();
  t.classId = classId;
  // 教室畫面模式（老師後台「教室畫面」產生的網址）：board／boardroll／roll／stats／checkin
  const reqMode = (e && e.parameter && e.parameter.mode) || '';
  t.mode = ['board', 'boardroll', 'roll', 'stats', 'checkin', 'qr', 'clock', 'exam'].indexOf(reqMode) >= 0 ? reqMode : '';
  const reqK = String((e && e.parameter && e.parameter.k) || '');
  t.k = /^[A-Za-z0-9_-]{8,40}$/.test(reqK) ? reqK : '';   // QR 掃碼點名的當日代碼
  const reqD = String((e && e.parameter && e.parameter.d) || '');
  t.d = /^[A-Za-z0-9_-]{10,40}$/.test(reqD) ? reqD : '';   // 免登入教室螢幕的長期金鑰
  t.demo = (e && e.parameter && e.parameter.demo) === '1' ? '1' : '';
  const reqTok = String((e && e.parameter && e.parameter.t) || '');
  t.tok = /^[A-Za-z0-9_.-]{20,3000}$/.test(reqTok) ? reqTok : '';   // 學生帳號登入橋接的通行證
  t.bridgeLink = '';
  try { t.bridgeLink = bridgeLoginUrl_(classId); } catch (err) { /* 沒設定橋接時留空 */ }   // 統計看板模擬資料（只顯示，不寫入）
  // 第一個畫面需要的資料直接放進網頁，瀏覽器不用再等一次 google.script.run 往返
  t.initJson = 'null';
  try {
    if (page === 'teacher') t.initJson = safeJson_(getTeacherData(null, classId));
    else if (page === 'kiosk') t.initJson = safeJson_(getKioskData(classId, t.d));
    else if (page === 'qr') t.initJson = safeJson_(t.d ? getQrDisplay(classId, t.d) : getQrData(classId, t.k));
    else t.initJson = safeJson_(getStudentState(classId || null, t.tok));
  } catch (err) {
    t.initJson = 'null';   // 例如沒有老師權限：前端照舊呼叫一次，顯示原本的錯誤畫面
  }
  const kioskTitles = { board: '教室黑板', boardroll: '教室點名板', roll: '教室點名', stats: '班級統計看板', checkin: '教室打卡', qr: 'QR Code 點名', clock: '教室時鐘', exam: '考試時間' };
  const titles = { student: '上課打卡', teacher: '老師後台', kiosk: kioskTitles[t.mode] || '教室點名板', qr: '掃碼打卡' };
  return t.evaluate()
    .setTitle(titles[page] || '上課打卡')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // 可嵌入 Google 協作平台
}

/** 放進 <script> 的 JSON：把 < 轉義，避免資料裡的 </script> 截斷頁面。 */
function safeJson_(o) { return JSON.stringify(o).replace(/[<\u2028\u2029]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)); }

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ───────────── 每日日期欄 ───────────── */

/** 上課日自動在「出席總表」新增當天日期欄，並把前一個上課日沒打卡的人標成「缺」。 */
function dailyRollover() {
  requireOwner_();
  return rollover_();
}
function rollover_() {
  classes_().forEach(c => {
    setClassContext_(c.id);
    const cfg = getSettings_();
    const today = today_();
    const sh = sheet_(SH.SUMMARY);
    syncSummaryRows_();
    // 先把之前日期中空白的格子補「缺」
    const dates = summaryDates_(sh);
    const lastRow = sh.getLastRow();
    if (lastRow > 1) {
      dates.forEach((d, i) => {
        if (d >= today) return;
        const rng = sh.getRange(2, 4 + i, lastRow - 1, 1);
        const vals = rng.getValues();
        const away = [];
        vals.forEach((r, j) => { if (r[0] === '' || r[0] === null) { r[0] = SUMMARY_MARK['未到']; away.push(j); } });
        if (!away.length) return;
        rng.setValues(vals);
        // 那天沒打卡（缺席）的學生，那天要收的作業也記未交
        const emails = sh.getRange(2, 3, lastRow - 1, 1).getValues().map(r => cellStr_(r[0]).toLowerCase());
        markAwayHwMissing_(d, away.map(j => emails[j]).filter(Boolean));
      });
    }
    if (isSchoolDay_(cfg, new Date())) ensureDateColumn_(today);
  });
  try { buildDashboards_(); } catch (e) { console.log('儀表板更新失敗：' + (e && e.message)); }
}

function ensureDateColumn_(date) {
  const sh = sheet_(SH.SUMMARY);
  const dates = summaryDates_(sh);
  const idx = dates.indexOf(date);
  if (idx >= 0) return 4 + idx;
  const col = Math.max(sh.getLastColumn(), 3) + 1;
  if (col > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), col - sh.getMaxColumns());
  const cell = sh.getRange(1, col);
  cell.setNumberFormat('@').setValue(date).setFontWeight('bold').setBackground('#ede9fe');
  const d = new Date(date + 'T00:00:00+08:00');
  cell.setNote(fmt_(d, 'M/d') + '（' + '日一二三四五六'.charAt(Number(fmt_(d, 'u')) % 7) + '）');
  sh.setColumnWidth(col, 92);
  sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).setHorizontalAlignment('center');
  return col;
}

function summaryDates_(sh) {
  const lc = sh.getLastColumn();
  if (lc < 4) return [];
  return sh.getRange(1, 4, 1, lc - 3).getValues()[0].map(dateCell_);
}

/** 讓出席總表的學生列跟名單一致（用信箱對應，換座號不會亂掉）。 */
function syncSummaryRows_() { syncMatrixRows_(SH.SUMMARY); }

/** 「座號｜姓名｜信箱｜…」這種學生列的表格，依名單重排（出席總表、作業繳交共用）。 */
function syncMatrixRows_(name) {
  const sh = sheet_(name);
  const roster = roster_();
  const lr = sh.getLastRow();
  const lc = Math.max(sh.getLastColumn(), 3);
  const old = lr > 1 ? sh.getRange(2, 1, lr - 1, lc).getValues() : [];
  const byEmail = {};
  old.forEach(r => { const em = cellStr_(r[2]).toLowerCase(); if (em) byEmail[em] = r; });
  const rows = roster.map(s => {
    const prev = byEmail[s.email];
    const r = prev ? prev.slice() : new Array(lc).fill('');
    r[0] = s.seat; r[1] = s.name; r[2] = s.email;
    return r;
  });
  if (lr > 1) sh.getRange(2, 1, lr - 1, lc).clearContent();
  if (rows.length) {
    sh.getRange(2, 1, rows.length, 3).setNumberFormat('@');
    sh.getRange(2, 1, rows.length, lc).setValues(rows);
  }
}

function writeSummary_(date, email, status) {
  const one = {}; one[email] = status;
  writeSummaryBatch_(date, one);
}

/** 一次寫入多位學生某天的出席總表：整欄讀一次、寫一次（全班點名從約 170 次 API 降到 6 次左右）。 */
function writeSummaryBatch_(date, statusByEmail) {
  const want = Object.keys(statusByEmail || {});
  if (!want.length) return;
  const sh = sheet_(SH.SUMMARY);
  const col = ensureDateColumn_(date);
  const readEmails = () => {
    const lr = sh.getLastRow();
    return lr < 2 ? [] : sh.getRange(2, 3, lr - 1, 1).getValues().map(r => cellStr_(r[0]).toLowerCase());
  };
  let emails = readEmails();
  if (want.some(em => emails.indexOf(em) < 0)) { syncSummaryRows_(); emails = readEmails(); }  // 名單有新學生時先補列
  if (!emails.length) return;
  const rng = sh.getRange(2, col, emails.length, 1);
  const vals = rng.getValues(), bgs = rng.getBackgrounds();
  const isPast = date < today_();
  const colors = { '✓': '#dcfce7', '遲': '#fef3c7', '假': '#dbeafe', '缺': '#fee2e2' };
  emails.forEach((em, i) => {
    if (!(em in statusByEmail)) return;
    const status = statusByEmail[em];
    const mark = status === '未到' ? (isPast ? SUMMARY_MARK['未到'] : '') : SUMMARY_MARK[status];
    vals[i][0] = mark;
    bgs[i][0] = colors[mark] || '#ffffff';
  });
  rng.setValues(vals);
  rng.setBackgrounds(bgs);
}

/* ───────────── 學生帳號登入橋接（跨組織） ─────────────
 * 學生帳號（@student.example.org）和老師帳號是不同的 Google Workspace，以老師身分執行的網頁讀不到學生 email。
 * 學生先開「學生帳號登入」小程式（以學生身分執行、只讀 email），它用私鑰簽一張 7 天通行證（網址參數 t），
 * 這裡只用公開金鑰驗證，所以就算程式被複製，也沒辦法偽造通行證。
 * 通行證綁定本系統的部署 ID，拿到別的網址用不了。 */
// 橋接必須由 stu 網域的帳號（demo@stu）建立：Apps Script 的 OAuth 只允許「建立者所屬機構」的帳號使用，
// 由教師 帳號建立的話，@stu 學生會看到「已封鎖：程式只允許建立者自己的機構使用」。
const BRIDGE_URL = labSetting_('BRIDGE_URL');
const BRIDGE_PUBKEY_N = labSetting_('BRIDGE_PUBKEY_N');   // RSA 2048 公開金鑰模數（十六進位）；指數固定 65537

/** 學生身分：同組織直接讀得到 email；讀不到時改驗證橋接通行證。 */
function studentEmail_(tok) {
  if (QR_ONLY) return "";
  const em = currentEmail_();
  return em || bridgeEmail_(tok);
}

/** 驗證通行證；不合法、過期或不是給本系統的都回傳空字串。 */
function bridgeEmail_(tok) {
  const m = String(tok || '').match(/^([A-Za-z0-9_-]{10,2000})\.([A-Za-z0-9_-]{100,1000})$/);
  if (!m) return '';
  try {
    if (!rsaVerify_(m[1], b64urlBytes_(m[2]))) return '';
    const data = JSON.parse(Utilities.newBlob(b64urlBytes_(m[1])).getDataAsString('UTF-8'));
    const myId = (String(ScriptApp.getService().getUrl() || '').match(/\/s\/([A-Za-z0-9_-]+)\/exec/) || [])[1];
    if (!data || !myId || data.a !== myId) return '';
    if (!(Number(data.x) > Date.now() / 1000)) return '';
    return String(data.e || '').trim().toLowerCase();
  } catch (e) {
    return '';
  }
}
function b64urlBytes_(s) { s = String(s); while (s.length % 4) s += '='; return Utilities.base64DecodeWebSafe(s); }
function bytesHex_(bytes) { return bytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join(''); }
function modPow_(b, e, m) {
  let r = BigInt(1); b = b % m;
  const zero = BigInt(0), one = BigInt(1), two = BigInt(2);
  while (e > zero) { if (e % two === one) r = (r * b) % m; e = e / two; b = (b * b) % m; }
  return r;
}
/** RSASSA-PKCS1-v1_5 + SHA-256 驗證（Apps Script 沒有內建驗證函式，用 BigInt 計算）。 */
function rsaVerify_(msg, sigBytes) {
  const n = BigInt('0x' + BRIDGE_PUBKEY_N), k = BRIDGE_PUBKEY_N.length / 2;
  if (sigBytes.length !== k) return false;
  const s = BigInt('0x' + bytesHex_(sigBytes));
  if (s >= n) return false;
  const hash = bytesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, msg, Utilities.Charset.UTF_8));
  const t = '3031300d060960864801650304020105000420' + hash;          // DigestInfo(SHA-256) + 雜湊
  const em = '0001' + 'ff'.repeat(k - 3 - t.length / 2) + '00' + t;   // EMSA-PKCS1-v1_5
  return modPow_(s, BigInt(65537), n) === BigInt('0x' + em);
}
/** 學生登入連結：先到橋接取得通行證，再回到本系統（可帶班級）。 */
function bridgeLoginUrl_(classId) {
  if (!/^https:\/\//.test(BRIDGE_URL)) return '';
  const id = (String(ScriptApp.getService().getUrl() || '').match(/\/s\/([A-Za-z0-9_-]+)\/exec/) || [])[1];
  if (!id) return '';
  return BRIDGE_URL + '?return=' + encodeURIComponent('https://script.google.com/macros/s/' + id + '/exec') + (classId ? '&class=' + encodeURIComponent(classId) : '');
}

/* ───────────── 學生：帳號登入打卡 ───────────── */

function getStudentState(classId, tok) {
  if (QR_ONLY) throw new Error("QR only");
  const email = studentEmail_(tok);
  if (!email) return { error: 'NO_EMAIL', email: email, isTeacher: false, expired: !!tok };
  // 只要帳號在班級名單裡就能當學生（研習示範時，老師把自己的 @school 帳號加入名單即可體驗）；
  // 不在名單裡的非學生帳號，照舊提示「請使用學生帳號」。
  const notStudent = !isStudentAccount_(email);
  if (classId) {
    setClassContext_(classId);
    const base = studentBase_(email);
    const stu = roster_().filter(s => s.email === email)[0];
    if (!stu) return notStudent ? Object.assign(base, { error: 'STUDENT_ACCOUNT_REQUIRED' }) : Object.assign(base, { error: 'NOT_IN_ROSTER' });
    return Object.assign(base, studentSnapshot_(stu));
  }
  const matches = [];
  classes_().forEach(c => {
    setClassContext_(c.id);
    const stu = roster_().filter(s => s.email === email)[0];
    if (stu) matches.push({ id: c.id, name: c.name, student: stu });
  });
  if (!matches.length) return { error: notStudent ? 'STUDENT_ACCOUNT_REQUIRED' : 'NOT_IN_ROSTER', email: email, isTeacher: isTeacher_(email) };
  if (matches.length > 1) return { error: 'CHOOSE_CLASS', email: email, classes: matches.map(m => ({ id: m.id, name: m.name })) };
  setClassContext_(matches[0].id);
  return Object.assign(studentBase_(email), studentSnapshot_(matches[0].student));
}

/** 學生頁共用資訊。點名板模式的班級也能看作業黑板與小怪獸蛋，只是不能自己打卡。 */
function studentBase_(email) {
  const cfg = getSettings_();
  return {
    classId: ACTIVE_CLASS_ID, className: cfg['班級名稱'], email: email,
    isTeacher: isTeacher_(email, ACTIVE_CLASS_ID), window: checkWindow_(cfg), mode: studentCheckInMode_(),
    zhuyin: cfg['黑板注音'] === '開啟', grid: cfg['黑板格子'] === '開啟',
  };
}

/** 學生打卡後回報前一次作業「我交了」，記為「自填」，等老師在點名板或後台確認。 */
function studentHomeworkConfirm(classId, hwDate, idxList, tok) {
  setClassContext_(classId);
  const email = studentEmail_(tok);
  if (!email) throw new Error('沒有偵測到登入帳號，請重新登入');
  if (studentCheckInMode_() !== '帳號登入') throw new Error('本班由老師在點名板登記作業');
  const stu = roster_().filter(s => s.email === email)[0];
  if (!stu) throw new Error(isStudentAccount_(email) ? '你的帳號不在班級名單裡，請告訴老師' : '請使用 班級名單內的學生帳號（研習示範請先把這個帳號加入班級名單）');
  const map = homeworkMap_();
  const due = hwDateBefore_(map, today_(), false);
  if (!due || hwDate !== due) throw new Error('只能回報前一次的作業');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const M = hwMatrix_();
    (idxList || []).map(Number).forEach(i => {
      if (!(i >= 0 && i < map[due].length)) return;
      if (hwStatusMap_(M, due, i)[email]) return; // 老師已登記的不覆蓋
      const one = {}; one[email] = '自填';
      setHwStatuses_(due, i, one, map);
    });
  } finally {
    lock.releaseLock();
  }
  return Object.assign(studentBase_(email), studentSnapshot_(stu));
}

function checkIn(classId, tok) {
  if (classId) setClassContext_(classId);
  if (studentCheckInMode_() !== '帳號登入') throw new Error('本班使用教室點名板模式，請由老師開啟點名板');
  const email = studentEmail_(tok);
  if (!email) throw new Error('沒有偵測到登入帳號，或登入已過期，請重新用學生帳號登入');
  const stu = roster_().filter(s => s.email === email)[0];
  if (!stu) throw new Error(isStudentAccount_(email) ? '你的帳號不在班級名單裡，請告訴老師' : '請使用 班級名單內的學生帳號打卡（研習示範請先把這個帳號加入班級名單）');
  return doCheckIn_(stu, '帳號登入');
}

/* ───────────── 教室點名板（老師帳號，或網址帶教室螢幕金鑰免登入） ───────────── */

/**
 * 教室畫面的權限：網址帶正確的教室螢幕金鑰 d 就不用登入（教室平板、投影電腦用）；
 * 沒有金鑰時照舊要老師帳號。金鑰錯誤直接拒絕。
 */
function kioskAuth_(classId, d) {
  setClassContext_(classId);
  if (d) {
    if (String(d) !== qrDisplayKey_(ACTIVE_CLASS_ID)) throw new Error('DISPLAY_KEY');
    return { by: '教室螢幕（免登入）', key: true };
  }
  return { by: requireTeacher_(ACTIVE_CLASS_ID), key: false };
}
/** 免登入時把回傳資料裡的 email 換成「S+座號」，螢幕上拿不到學生 email。 */
function kioskOut_(o, a) {
  if (!a.key) return o;
  let s = JSON.stringify(o);
  roster_().forEach(st => { s = s.split(JSON.stringify(st.email)).join(JSON.stringify('S' + st.seat)); });
  return JSON.parse(s);
}
/** 免登入時把畫面送回來的「S+座號」換回 email（陣列、字串都可以）。 */
function kioskIn_(x, a) {
  if (!a.key) return x;
  const m = {};
  roster_().forEach(st => { m['S' + st.seat] = st.email; });
  const f = v => Array.isArray(v) ? v.map(f) : (typeof v === 'string' && m[v] ? m[v] : v);
  return f(x);
}
/*
 * 教室畫面的固定網址（含教室螢幕金鑰，不用老師帳號）。
 * 本系統：指向「QR 公開打卡」專案，完全不用登入（kioskKeyAnon）。
 * 複製出去的系統：指向自己的部署網址，用任何 Google 帳號（例如學生帳號）登入即可，不需要老師帳號。
 */
function kioskKeyAnon_() { return !!publicUrl_(); }
function kioskKeyUrl_(classId, appId) {
  let base = '';
  if (kioskKeyAnon_()) base = publicUrl_();
  else {
    const id = appId || (String(ScriptApp.getService().getUrl() || '').match(/\/s\/([A-Za-z0-9_-]+)\/exec/) || [])[1];
    if (id) base = webBase_(id);
  }
  return base ? base + '?page=kiosk&class=' + encodeURIComponent(classId) + '&d=' + qrDisplayKey_(classId) : '';
}

function getKioskData(classId, d) {
  const a = kioskAuth_(classId, d);
  return kioskOut_(kioskData_(), a);
}
function kioskData_() {
  const cfg = getSettings_();
  const today = today_();
  const day = dayLogMap_(today);
  const ptsTotal = pointTotals_();
  const roster = roster_();
  const hwMap = homeworkMap_();
  const M = hwMatrix_();
  const boardDate = hwDateBefore_(hwMap, today, true);
  const accountMode = studentCheckInMode_() !== '教室點名板';
  const kioskMode = accountMode ? '純黑板' : '黑板座號';
  return {
    className: cfg['班級名稱'],
    classId: ACTIVE_CLASS_ID,
    today: today,
    window: checkWindow_(cfg),
    kioskMode: kioskMode,
    accountMode: accountMode,
    hwOn: hwOn_(),
    qrUrl: qrUrl_(ACTIVE_CLASS_ID),
    rollDefault: rollDefaultOn_(today_()),
    rollSelf: rollDefault_() === '全班到校' && selfCheckInDay_(today_()),   // 今天有學生自己打卡，改成預設未到
    hwDefault: getSettings_()['收作業預設'] === '全部已交' ? '全部已交' : '全部未交',
    collectOn: getSettings_()['點名板收作業'] !== '只點名',
    exam: examInfo_(),
    groupRules: groupRules_(),
    draw: { auto: Math.max(0, Number(getSettings_()['抽籤加分']) || 0), egg: getSettings_()['抽籤彩蛋'] === '開啟' },
    zhuyin: cfg['黑板注音'] === '開啟', grid: cfg['黑板格子'] === '開啟',
    board: boardDate && hwOn_() ? { date: boardDate, items: hwMap[boardDate], zy: hwZyMap_()[boardDate] || null } : null,
    due: kioskDue_(hwMap, M, roster, today),
    students: roster.map(s => {
      const l = day[s.email];
      // 導師點名模式預設全到；帳號登入模式只顯示黑板，不在點名板改寫出席。
      const fallback = accountMode ? '' : '準時';
      // raw 保留真正的紀錄，空字串代表今天尚無紀錄。
      return { seat: s.seat, name: s.name, email: s.email, gender: s.gender || '', status: l ? l.status : fallback, raw: l ? l.status : '', time: l ? l.time : '', total: ptsTotal[s.email] || 0 };
    }),
  };
}

/** 點名板要收的東西：前日作業＋今天的聯絡簿（lb:true）。沒有作業時只有聯絡簿，date 用今天。 */
function kioskDue_(hwMap, M, roster, today) {
  if (!hwOn_()) return null;
  let due = hwInfo_(hwDateBefore_(hwMap, today, false), hwMap, M, roster);
  if (lbOn_()) {
    due = due || { date: today, items: [] };
    due.items.push(Object.assign(lbItem_(today, M, roster), { idx: due.items.length }));
  }
  return due;
}

/**
 * 「考試時間」畫面的科目表（設定 → 考試時間表）。一行一科，時間寫法彈性：
 * 「國語 08:45-09:25」「08:45~09:25 國語」「國語,8:45,9:25」都可以；依開始時間排序。
 */
function examInfo_() {
  const cfg = getSettings_();
  const pad = t => { const m = String(t).match(/^(\d{1,2})[:：](\d{2})$/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; };
  const items = String(cfg['考試時間表'] || '').split(/\r?\n|；|;/).map(line => {
    const times = line.match(/\d{1,2}[:：]\d{2}/g) || [];
    if (times.length < 2) return null;
    const subject = line.replace(/\d{1,2}[:：]\d{2}/g, ' ').replace(/[-~–—～到至,，、\s]+/g, ' ').trim();
    const start = pad(times[0]), end = pad(times[1]);
    return subject && start && end && start < end ? { subject: subject, start: start, end: end } : null;
  }).filter(Boolean).sort((a, b) => a.start < b.start ? -1 : 1);
  return { title: String(cfg['考試名稱'] || '').trim(), items: items };
}

/** 分組規則（設定 → 分組不能同組／分組要同組）：每行一組座號，回傳補成兩位數的座號陣列。 */
function groupRules_() {
  const cfg = getSettings_();
  const parse = k => String(cfg[k] || '').split(/\r?\n|；|;/).map(line => (line.match(/\d+/g) || []).map(n => padSeat_(n)))
    .map(a => a.filter((x, i) => a.indexOf(x) === i)).filter(a => a.length >= 2);
  return { apart: parse('分組不能同組'), together: parse('分組要同組') };
}

/** 點名板樣式固定依既有學生打卡方式決定，不提供手動切換。 */
function kioskMode_() {
  return studentCheckInMode_() === '教室點名板' ? '黑板座號' : '純黑板';
}

/** 點名板登記一項作業：勾選者記「未交」，其餘記「已交」（原本是補交的保留）。 */
function saveKioskHomework(hwDate, idx, missingEmails, classId, d) {
  const a = kioskAuth_(classId, d);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    kioskHomeworkCore_(hwDate, Number(idx), kioskIn_(missingEmails, a), homeworkMap_());
  } finally {
    lock.releaseLock();
  }
  return kioskOut_(kioskData_(), a);
}

/**
 * 黑板點名時一起登記作業：先存點名，再存老師勾選要收的作業項目。
 * hwMarks = { 項次: [未交的 email…] }，只會處理有列出的項次，沒收的作業不會被記成已交。
 */
function saveKioskRollAndHomework(absentEmails, leaveEmails, hwDate, hwMarks, classId, d) {
  const a = kioskAuth_(classId, d), by = a.by;
  absentEmails = kioskIn_(absentEmails, a); leaveEmails = kioskIn_(leaveEmails, a);
  const marks = {};
  Object.keys(hwMarks || {}).forEach(k => { marks[k] = kioskIn_(hwMarks[k], a); });
  hwMarks = marks;
  if (studentCheckInMode_() !== '教室點名板') throw new Error('本班使用學生帳號登入模式，不能使用教室點名板點名');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // 先檢查作業再寫入，避免作業被拒絕時點名已經先存了一半
    const map = homeworkMap_();
    const lbMiss = hwMarks && hwMarks.lb;
    const keys = Object.keys(hwMarks || {}).filter(k => k !== 'lb');
    if (lbMiss && !lbOn_()) throw new Error('每日聯絡簿已關閉，請重新整理點名板');
    if (keys.length) {
      hwDate = normDate_(hwDate);
      if (hwDate !== hwDateBefore_(map, today_(), false)) throw new Error('點名板只能登記前一次的作業，請重新整理點名板');
      keys.forEach(k => { if (!(Number(k) >= 0 && Number(k) < map[hwDate].length)) throw new Error('找不到這項作業，請重新整理點名板'); });
    }
    rollCallCore_(absentEmails, leaveEmails, by);
    keys.forEach(k => kioskHomeworkCore_(hwDate, Number(k), hwMarks[k], map));
    if (lbMiss) lbCore_(today_(), lbMiss);
  } finally {
    lock.releaseLock();
  }
  return kioskOut_(kioskData_(), a);
}

/**
 * 教室黑板加分（抽籤、隱藏彩蛋、全班或個別加分）。ids 是點名板上的學生代號（免登入時是 S+座號）。
 * 回傳最新能量總分（免登入時同樣換成 S+座號）。
 */
function kioskGivePoints(ids, item, score, classId, d) {
  const a = kioskAuth_(classId, d);
  score = Number(score);
  if (!score || Math.abs(score) > 10) throw new Error('分數要在 1–10 之間');
  item = String(item || '課堂加分').slice(0, 30);
  const map = rosterMap_();
  const list = kioskIn_(ids || [], a).map(e => map[String(e).toLowerCase()]).filter(Boolean);
  if (!list.length) throw new Error('沒有選到學生');
  const ts = appendPoints_(list, item, score, a.by);
  return kioskOut_({ totals: pointTotals_(), ts: ts }, a);
}

/**
 * 收回教室黑板今天加的分（抽籤示範後清空用）。entries = [{ id, item, score }]：
 * 從積分紀錄最後面往上找「今天、同一位學生、同項目、同分數」的列，一筆對一筆刪掉。
 */
function kioskRemovePoints(entries, classId, d) {
  const a = kioskAuth_(classId, d);
  const want = (entries || []).slice(0, 2000).map(e => ({ em: String(kioskIn_(e.id, a) || '').toLowerCase(), item: String(e.item || ''), score: Number(e.score) || 0, ts: String(e.ts || '') }))
    .filter(w => w.em && w.item && w.score && w.ts);   // 一定要有加分時間，只收回當初那幾筆
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let removed = 0;
  try {
    const sh = sheet_(SH.POINTS), lr = sh.getLastRow();
    if (lr >= 2 && want.length) {
      const n = Math.min(lr - 1, 5000), start = lr - n + 1, today = today_(), rows = [];
      const vals = sh.getRange(start, 1, n, 8).getValues();   // 今天加的分都在最後面，只讀最後 5000 列
      for (let i = vals.length - 1; i >= 0 && want.length; i--) {
        const r = vals[i];
        if (dateCell_(r[1]) !== today) continue;
        const em = cellStr_(r[4]).toLowerCase(), item = cellStr_(r[5]), sc = Number(r[6]) || 0;
        const ts = tsCell_(r[0]), k = want.findIndex(w => w.em === em && w.item === item && w.score === sc && w.ts === ts);
        if (k >= 0) { rows.push(start + i); want.splice(k, 1); }
      }
      deleteRowsDesc_(sh, rows);
      removed = rows.length;
    }
  } finally {
    lock.releaseLock();
  }
  return kioskOut_({ totals: pointTotals_(), removed: removed }, a);
}

/** 點名板只登記今天的聯絡簿：勾選者記「未交」，其餘記「已交」。 */
function saveKioskLb(missingEmails, classId, d) {
  const a = kioskAuth_(classId, d);
  if (!lbOn_()) throw new Error('每日聯絡簿已關閉，請重新整理點名板');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    lbCore_(today_(), kioskIn_(missingEmails, a));
  } finally {
    lock.releaseLock();
  }
  return kioskOut_(kioskData_(), a);
}

/** 只允許登記「前日作業」（今天以前最近一次），未來或當天的作業不能在點名板提前收。 */
function kioskHomeworkCore_(hwDate, idx, missingEmails, map) {
  hwDate = normDate_(hwDate);
  if (hwDate !== hwDateBefore_(map, today_(), false)) throw new Error('點名板只能登記前一次的作業，請重新整理點名板');
  const cur = hwStatusMap_(hwMatrix_(), hwDate, idx);
  const miss = {};
  (missingEmails || []).forEach(e => miss[String(e || '').trim().toLowerCase()] = 1);
  const obj = {};
  // 老師在點名板儲存＝確認：自填改為已交；補交保留；勾選的記未交
  roster_().forEach(s => { obj[s.email] = miss[s.email] ? '未交' : (cur[s.email] === '補交' ? '補交' : '已交'); });
  setHwStatuses_(hwDate, idx, obj, map);
}

/** 姓名打卡：學生在老師開啟的點名板點自己的名字打卡；已打過卡會回傳 already，不會重複記錄或加分。 */
function kioskCheckIn(email, classId, d) {
  const a = kioskAuth_(classId, d);
  email = kioskIn_(email, a);
  if (studentCheckInMode_() !== '教室點名板') throw new Error('本班使用學生帳號登入模式，請使用學生打卡頁');
  const stu = roster_().filter(s => s.email === String(email).toLowerCase())[0];
  if (!stu) throw new Error('找不到這位學生');
  const today = today_();
  const rec = logs_().filter(l => l.date === today && l.email === stu.email).pop();
  if (rec && rec.status === '請假') throw new Error(stu.name + ' 今天已登記請假，如需更改請老師在後台修改');
  return kioskOut_(doCheckIn_(stu, a.key ? '教室螢幕姓名打卡' : '點名板姓名打卡'), a);
}

/** 姓名打卡後，學生回報前日作業「我交了」→ 記為「自填」，等老師確認；老師已登記的項目不覆蓋。 */
function kioskHomeworkSelfReport(email, hwDate, idxList, classId, d) {
  const a = kioskAuth_(classId, d);
  const em = String(kioskIn_(email, a) || '').toLowerCase();
  if (!rosterMap_()[em]) throw new Error('找不到這位學生');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const map = homeworkMap_();
    const due = hwDateBefore_(map, today_(), false);
    if (!due || hwDate !== due) throw new Error('只能回報前一次的作業');
    const M = hwMatrix_();
    (idxList || []).map(Number).forEach(i => {
      if (!(i >= 0 && i < map[due].length) || hwStatusMap_(M, due, i)[em]) return;
      const one = {}; one[em] = '自填';
      setHwStatuses_(due, i, one, map);
    });
  } finally {
    lock.releaseLock();
  }
  return kioskOut_(kioskData_(), a);
}

/** 老師用教室點名板完成點名：可分別標記未到與請假，其餘預設到校。 */
/* ───────────── 系統擁有者功能：重置、分享範本 ─────────────
 * 網頁以「執行身分：我」部署，所以 getEffectiveUser 就是試算表擁有者。
 * 重置和分享會改動或外流資料，只開放給擁有者，其他老師看得到說明但不能按。 */
const RESET_PARTS = { attendance: '出席紀錄', points: '積分（能量）', homework: '作業與繳交', roster: '學生名單', settings: '設定' };
function ownerEmail_() { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); }
function isOwner_() { const em = currentEmail_(); return !!em && em === ownerEmail_(); }
function requireOwner_() {
  requireTeacher_();
  if (!isOwner_()) throw new Error('只有系統擁有者（' + ownerEmail_() + '）可以使用這個功能');
  return currentEmail_();
}

/** 清掉標題列以下的內容（保留工作表與標題），並把文字欄位格式設回純文字。 */
function clearBody_(sh, textCols) {
  const lr = sh.getLastRow(), lc = Math.max(sh.getLastColumn(), 1);
  if (lr > 1) sh.getRange(2, 1, lr - 1, lc).clear();
  (textCols || []).forEach(c => sh.getRange(2, c, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@'));
}
/** 刪掉第 4 欄以後（出席總表的日期欄、作業繳交的作業欄）。 */
function dropDataCols_(sh) { const lc = sh.getLastColumn(); if (lc > 3) sh.deleteColumns(4, lc - 3); }
function writeDefaultSettings_(sh, className) {
  clearBody_(sh, [2]);
  const rows = DEFAULT_SETTINGS.map(r => { const x = r.slice(); if (x[0] === '班級名稱') x[1] = className; return x; });
  sh.getRange(2, 2, rows.length, 1).setNumberFormat('@');
  sh.getRange(2, 1, rows.length, 3).setValues(rows);
}

/**
 * 重置目前班級的資料。parts = { attendance, points, homework, roster, settings }（勾選的才清）。
 * confirmName 必須等於班級名稱。清除前把受影響的工作表複製成隱藏的「備份MMdd-HHmm 原名」。
 */
function resetClassData(classId, parts, confirmName) {
  setClassContext_(classId);
  requireOwner_();
  const cfg = getSettings_();
  const className = cfg['班級名稱'];
  if (String(confirmName || '').trim() !== className) throw new Error('請輸入正確的班級名稱「' + className + '」才能重置');
  parts = parts || {};
  const chosen = Object.keys(RESET_PARTS).filter(k => parts[k]);
  if (!chosen.length) throw new Error('請至少勾選一項要重置的資料');
  ensureHwSheets_();
  const ss = ss_();
  const stamp = fmt_(new Date(), 'MMdd-HHmm');
  const backups = [];
  const backup = name => {
    const sh = sheet_(name), bname = ('備份' + stamp + ' ' + sh.getName()).slice(0, 99);
    if (backups.indexOf(bname) >= 0) return;
    const copy = sh.copyTo(ss);
    copy.setName(bname);
    copy.hideSheet();
    backups.push(bname);
  };
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (parts.attendance) { backup(SH.LOG); backup(SH.SUMMARY); clearBody_(sheet_(SH.LOG), [1, 2, 3]); dropDataCols_(sheet_(SH.SUMMARY)); }
    if (parts.points) { backup(SH.POINTS); clearBody_(sheet_(SH.POINTS), [1, 2, 3]); }
    if (parts.homework) { backup(SH.HW); backup(SH.HWSUB); clearBody_(sheet_(SH.HW), [1]); dropDataCols_(sheet_(SH.HWSUB)); }
    if (parts.roster) {
      backup(SH.ROSTER); backup(SH.SUMMARY); backup(SH.HWSUB);
      clearBody_(sheet_(SH.ROSTER), [1, 2, 3]); clearBody_(sheet_(SH.SUMMARY), [1, 2, 3]); clearBody_(sheet_(SH.HWSUB), [1, 2, 3]);
    }
    if (parts.settings) { backup(SH.SETTINGS); writeDefaultSettings_(sheet_(SH.SETTINGS), className); }
    forget_();
  } finally {
    lock.releaseLock();
  }
  const data = getTeacherData(null, ACTIVE_CLASS_ID);
  data.resetDone = { parts: chosen.map(k => RESET_PARTS[k]), backups: backups };
  return data;
}

/** 上次建立的分享範本（存在指令碼屬性）。 */
function shareInfo_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('SHARE_TEMPLATE') || 'null'); } catch (e) { return null; }
}

/**
 * 建立「分享範本」：複製整份試算表（連同程式），在副本裡清掉所有學生、出席、積分、作業資料，
 * 只留一個空的班級 C001「XXX年度-555」與預設設定，並設為學校網域內知道連結的人可檢視。
 * 其他老師打開 copyUrl 就能「建立副本」，得到自己的一套系統。
 * 需要 Google 雲端硬碟權限（DriveApp），第一次使用前擁有者要在 Apps Script 編輯器執行一次授權。
 */
function createShareTemplate() {
  requireOwner_();
  const ss = ss_();
  const step = (name, fn) => { try { return fn(); } catch (e) { throw new Error('建立分享範本失敗（' + name + '）：' + (e && e.message || e)); } };
  const file = step('複製試算表', () => DriveApp.getFileById(ss.getId()).makeCopy('班級打卡系統（分享範本 ' + today_() + '）'));
  // 剛複製的檔案有時要等幾秒才開得起來
  const tpl = step('開啟副本', () => {
    for (let i = 0; i < 5; i++) {
      try { return SpreadsheetApp.openById(file.getId()); } catch (e) { if (i === 4) throw e; Utilities.sleep(1500 * (i + 1)); }
    }
  });
  step('清除副本中的學生資料', () => cleanTemplate_(tpl));
  let shared = 'domain';
  try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (e) { shared = ''; }   // 學校網域不允許時，請擁有者自行在雲端硬碟設定共用
  const info = {
    id: file.getId(), url: tpl.getUrl(),
    copyUrl: 'https://docs.google.com/spreadsheets/d/' + file.getId() + '/copy',
    date: fmt_(new Date(), 'yyyy-MM-dd HH:mm'), shared: shared,
  };
  step('記錄範本連結', () => PropertiesService.getScriptProperties().setProperty('SHARE_TEMPLATE', JSON.stringify(info)));
  return info;
}

/* ───────────── 新學期 ─────────────
 * 保留：班級、學生名單、各班設定（含老師自己填的考試時間表、分組規則等）、加減分項目、老師自建的其他工作表。
 * 清空：打卡紀錄、積分紀錄、每日作業；出席總表、作業繳交只留學生列（刪掉日期／作業欄）。
 * 刪除：儀表板、統計彙整、重置時留下的備份工作表；另外產生新試算表時也刪掉「_系統」（新系統用自己的教室螢幕金鑰）。
 */
function semesterClean_(ss, opts) {
  opts = opts || {};
  const is = (name, base) => name === base || name.indexOf(base + '_') === 0;
  const del = [];
  ss.getSheets().forEach(sh => {
    const name = sh.getName();
    if (name === DASH_SHEET || name === SUMM_SHEET || /^備份\d{4}-\d{4} /.test(name) || (opts.dropSystem && name === '_系統')) { del.push(sh); return; }
    if (is(name, SH.LOG) || is(name, SH.POINTS)) clearBody_(sh, [1, 2, 3]);
    else if (is(name, SH.HW)) clearBody_(sh, [1]);
    else if (is(name, SH.SUMMARY) || is(name, SH.HWSUB)) dropDataCols_(sh);
  });
  del.forEach(sh => { try { ss.deleteSheet(sh); } catch (e) { /* 至少要留一張表 */ } });
}

/**
 * 開始新學期（只有系統擁有者）。
 * mode 'archive'（建議）：先完整複製一份「舊學期封存檔」，再把目前這份清空資料。網址、教室螢幕金鑰、QR 都不變。
 * mode 'new'：另外複製一份新學期試算表並清空資料；原本這份不動。新檔案要重新部署，網址會不同。
 */
function startNewSemester(mode, fileName, confirmText) {
  requireOwner_();
  if (String(confirmText || '').trim() !== '新學期') throw new Error('請在確認欄輸入「新學期」');
  mode = mode === 'new' ? 'new' : 'archive';
  const ss = ss_(), today = today_();
  const step = (name, fn) => { try { return fn(); } catch (e) { throw new Error('新學期失敗（' + name + '）：' + (e && e.message || e)); } };
  const name = String(fileName || '').trim().slice(0, 120) ||
    (mode === 'archive' ? ss.getName() + '（封存 ' + today + '）' : ss.getName() + '（新學期 ' + today + '）');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const file = step('複製試算表', () => DriveApp.getFileById(ss.getId()).makeCopy(name));
    const openCopy = () => {
      for (let i = 0; i < 5; i++) { try { return SpreadsheetApp.openById(file.getId()); } catch (e) { if (i === 4) throw e; Utilities.sleep(1500 * (i + 1)); } }
    };
    if (mode === 'archive') {
      step('確認封存檔', openCopy);   // 封存檔開得起來才清空目前這份
      step('清空目前資料', () => semesterClean_(ss, { dropSystem: false }));
      forget_();
      const keep = ACTIVE_CLASS_ID;
      classes_().forEach(c => { setClassContext_(c.id); ptsInvalidate_(); });
      try { dailyRollover(); } catch (e) { /* 明天早上也會自動補 */ }
      setClassContext_(keep);   // dailyRollover 會逐班切換，處理完切回原本的班級
      return { mode: mode, name: name, url: file.getUrl ? file.getUrl() : 'https://docs.google.com/spreadsheets/d/' + file.getId() + '/edit', date: today };
    }
    const ns = step('開啟新試算表', openCopy);
    step('清空新試算表的資料', () => semesterClean_(ns, { dropSystem: true }));
    return { mode: mode, name: name, url: ns.getUrl(), date: today };
  } finally {
    lock.releaseLock();
  }
}

/** 把範本副本清乾淨（只動副本，不會碰到原本的試算表）。 */
function cleanTemplate_(tpl) {
  const keep = [SH.CLASSES, SH.ROSTER, SH.SUMMARY, SH.LOG, SH.POINTS, SH.BEHAVIOR, SH.SETTINGS, SH.HW, SH.HWSUB];
  tpl.getSheets().forEach(sh => { if (keep.indexOf(sh.getName()) < 0) tpl.deleteSheet(sh); });   // 其他班級（_C002…）、備份工作表
  const get = name => tpl.getSheetByName(name);
  [[SH.ROSTER, [1, 2, 3]], [SH.LOG, [1, 2, 3]], [SH.POINTS, [1, 2, 3]], [SH.HW, [1]], [SH.SUMMARY, [1, 2, 3]], [SH.HWSUB, [1, 2, 3]]]
    .forEach(([name, cols]) => { const sh = get(name); if (sh) clearBody_(sh, cols); });
  [SH.SUMMARY, SH.HWSUB].forEach(name => { const sh = get(name); if (sh) dropDataCols_(sh); });
  const cls = get(SH.CLASSES);
  if (cls) { clearBody_(cls, [1]); cls.getRange(2, 1, 1, 3).setValues([[DEFAULT_CLASS_ID, 'XXX年度-555', '是']]); }
  const st = get(SH.SETTINGS);
  if (st) writeDefaultSettings_(st, 'XXX年度-555');
  const help = tpl.insertSheet('使用說明', 0);
  help.getRange(1, 1, SHARE_HELP.length, 1).setValues(SHARE_HELP.map(t => [t]));
  help.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  help.setColumnWidth(1, 900);
}

const SHARE_HELP = [
  '班級打卡系統：使用說明',
  '這是一份不含學生資料的範本，建立副本後就是你自己的一套系統。',
  '',
  '1. 檔案 →「建立副本」（如果是用分享連結打開，直接按「建立副本」）。',
  '2. 擴充功能 → Apps Script → 右上角「部署 → 新增部署作業」→ 類型選「網頁應用程式」。',
  '   執行身分：我；誰可以存取：所有已登入 Google 帳戶的使用者 → 部署，並授權。',
  '3. 點部署完成畫面上的「網頁應用程式」網址，就是老師後台（第一次打開會自動建立所有工作表）。',
  '   請把這個網址存成書籤；之後也可以在「部署 → 管理部署作業」或選單「顯示網頁連結」找到。',
  '4. 老師後台 →「匯入名單」貼上座號、姓名、學生信箱；到「設定」改班級名稱與打卡方式。',
  '5. 老師後台右上角「🖥 教室畫面」可以開黑板、點名、統計看板等畫面；學生網址也在那裡複製。',
  '',
  '提醒：副本以部署者為教師，其他教師及學生網域請重新設定指令碼屬性。',
];

/** 在 Apps Script 編輯器手動執行一次，讓擁有者同意雲端硬碟權限（建立分享範本需要）。不會改任何資料。 */
function authorizeShare() {
  requireOwner_();
  DriveApp.getRootFolder();
  PropertiesService.getScriptProperties().getKeys();
  return '授權完成，可以回老師後台建立分享範本';
}

/** 試算表選單：分享與部署說明。 */
function showShareHelp() {
  requireOwner_();
  SpreadsheetApp.getUi().alert(SHARE_HELP.join('\n'));
}

function rollDefault_() { return getSettings_()['點名預設'] === '全部未到' ? '全部未到' : '全班到校'; }
/* 今天已經有學生「自己打卡」（掃 QR Code、在教室螢幕點名字）：代表這班今天是學生自己打卡，
 * 沒打卡的學生預設「未到」，不套用「全班到校」，否則沒來的學生也會被當成到校。 */
const SELF_CHECKIN_NOTES = ['QR掃碼', '教室螢幕姓名打卡', '點名板姓名打卡'];
function selfCheckInDay_(date) { return logs_().some(l => l.date === date && SELF_CHECKIN_NOTES.indexOf(l.note) >= 0); }
function rollDefaultOn_(date) { return rollDefault_() === '全部未到' || selfCheckInDay_(date) ? '全部未到' : '全班到校'; }

/**
 * 老師後台「全班到校」：今天沒請假的學生都記為到校（已打卡的保留原本時間，請假的不變）。
 * 之後再用後台選學生「設為未到」即可，不一定要開點名板。
 */
function teacherAllPresent(classId) {
  setClassContext_(classId);
  const by = requireTeacher_(ACTIVE_CLASS_ID);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const today = today_();
    const leave = logs_().filter(l => l.date === today && l.status === '請假').map(l => l.email);
    rollCallCore_([], leave, by, '老師後台全班到校');
  } finally {
    lock.releaseLock();
  }
  return getTeacherData(null, ACTIVE_CLASS_ID);
}

function saveKioskRollCall(absentEmails, leaveEmails, classId, d) {
  // 舊版點名板只傳 (absentEmails, classId)，保留已開啟舊頁面的相容性。
  if (classId == null && typeof leaveEmails === 'string') { classId = leaveEmails; leaveEmails = []; }
  const a = kioskAuth_(classId, d), by = a.by;
  absentEmails = kioskIn_(absentEmails, a); leaveEmails = kioskIn_(leaveEmails, a);
  if (studentCheckInMode_() !== '教室點名板') throw new Error('本班使用學生帳號登入模式，不能使用教室點名板點名');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    rollCallCore_(absentEmails, leaveEmails, by);
  } finally {
    lock.releaseLock();
  }
  return kioskOut_(kioskData_(), a);
}

/** 點名核心（呼叫端負責上鎖）：勾未到／請假的照記，其餘到校；已加過到校分的不重複加。 */
function rollCallCore_(absentEmails, leaveEmails, by, via) {
  const date = today_();
  const attendancePoints = Number(getSettings_()['準時加分']) || 0;
  const roster = roster_();
  if (!roster.length) throw new Error('這個班級還沒有學生名單');
  const members = {}; roster.forEach(s => members[s.email] = 1);
  const absent = {};
  (absentEmails || []).forEach(e => {
    const em = String(e || '').trim().toLowerCase();
    if (members[em]) absent[em] = 1;
  });
  const leave = {};
  (leaveEmails || []).forEach(e => {
    const em = String(e || '').trim().toLowerCase();
    if (members[em] && !absent[em]) leave[em] = 1;
  });
  const prior = {};
  const dayRows = logs_().filter(l => l.date === date && members[l.email]);
  dayRows.forEach(l => prior[l.email] = l);
  const rewarded = {};
  Object.keys(ptsAgg_().att[date] || {}).forEach(em => { rewarded[em] = 1; });
  deleteRowsDesc_(sheet_(SH.LOG), dayRows.map(l => l.row));
  const time = fmt_(new Date(), 'HH:mm:ss');
  const toReward = [];
  const rows = roster.map(s => {
    const old = prior[s.email];
    const status = absent[s.email] ? '未到' : (leave[s.email] ? '請假' : (old && old.status === '遲到' ? '遲到' : '準時'));
    if (status === '準時' && !rewarded[s.email]) toReward.push(s);
    // 學生自己姓名打卡過的，保留原本時間與方式
    const keep = old && old.status === status && (status === '準時' || status === '遲到');
    return [date, keep ? old.time : time, s.seat, s.name, s.email, status, keep ? old.note : (via || '老師點名板') + '：' + by];
  });
  appendRows_(SH.LOG, rows);
  if (attendancePoints && toReward.length) appendPoints_(toReward, '老師點名到校', attendancePoints, '系統');
  const sum = {}; rows.forEach(r => sum[r[4]] = r[5]);
  writeSummaryBatch_(date, sum);
  markAwayHwMissing_(date, rows.filter(r => r[5] === '未到' || r[5] === '請假').map(r => r[4]));
}

/* ───────────── 共用打卡邏輯 ───────────── */

function doCheckIn_(stu, method) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const cfg = getSettings_();
    const w = checkWindow_(cfg);
    const today = today_();
    const todayLogs = logs_().filter(l => l.date === today);
    const existing = todayLogs.filter(l => l.email === stu.email).pop();
    if (existing && existing.status !== '未到') {
      return Object.assign({ already: true, record: existing }, studentSnapshot_(stu));
    }
    if (!w.ok) throw new Error(w.msg);
    const time = fmt_(new Date(), 'HH:mm:ss');
    appendRows_(SH.LOG, [[today, time, stu.seat, stu.name, stu.email, w.status, method]]);
    writeSummary_(today, stu.email, w.status);
    const add = Number(w.status === '準時' ? cfg['準時加分'] : cfg['遲到加分']) || 0;
    if (add) appendPoints_([stu], '打卡' + w.status, add, '系統');
    const order = todayLogs.filter(l => l.status === '準時' || l.status === '遲到').length + 1;
    return Object.assign({ already: false, order: order, added: add, record: { date: today, time: time, status: w.status } }, studentSnapshot_(stu));
  } finally {
    lock.releaseLock();
  }
}

function studentSnapshot_(stu) {
  const today = today_();
  const rec = logs_().filter(l => l.date === today && l.email === stu.email).pop() || null;
  const agg = ptsAgg_();
  const hwMap = homeworkMap_();
  const boardDate = hwDateBefore_(hwMap, today, true);
  const dueDate = hwDateBefore_(hwMap, today, false);
  const M = dueDate ? hwMatrix_() : null;
  return {
    student: stu,
    today: today,
    board: boardDate && hwOn_() ? { date: boardDate, items: hwMap[boardDate], zy: hwZyMap_()[boardDate] || null } : null,
    due: dueDate && hwOn_() ? {
      date: dueDate,
      items: hwMap[dueDate].map((t, i) => ({ idx: i, text: t, status: hwStatusMap_(M, dueDate, i)[stu.email] || '' })),
    } : null,
    record: rec,
    total: agg.totals[stu.email] || 0,
    todayPoints: (agg.days[today] || {})[stu.email] || 0,
    recent: (agg.recent[stu.email] || []).slice().reverse(),
  };
}

/* ───────────── 老師後台 ───────────── */

function getTeacherData(date, classId) {
  if (classId) setClassContext_(classId);
  const me = requireTeacher_(ACTIVE_CLASS_ID);
  const cfg = getSettings_();
  const today = today_();
  date = date || today;
  if (date === today && isSchoolDay_(cfg, new Date())) ensureDateColumn_(today);

  const roster = roster_();
  const logs = logs_();
  const ptsTot = pointTotals_(), ptsDay = pointsOnDate_(date);
  const hwMap = homeworkMap_();
  const M = hwMatrix_();
  const hwCount = hwCount_(M);

  // 上課日 = 出席總表上的日期（不含未來）
  const days = summaryDates_(sheet_(SH.SUMMARY)).filter(d => d && d <= today);
  const daySet = {}; days.forEach(d => daySet[d] = 1);

  const last = {}; // 每人每天最後一筆
  logs.forEach(l => { last[l.date + '|' + l.email] = l; });

  const stat = {};
  roster.forEach(s => stat[s.email] = { present: 0, late: 0, leave: 0, total: 0, today: 0 });
  Object.keys(last).forEach(k => {
    const l = last[k], st = stat[l.email];
    if (!st || !daySet[l.date]) return;
    if (l.status === '準時') st.present++;
    else if (l.status === '遲到') { st.present++; st.late++; }
    else if (l.status === '請假') st.leave++;
  });
  Object.keys(stat).forEach(em => { stat[em].total = ptsTot[em] || 0; stat[em].today = ptsDay[em] || 0; });

  // 缺席只算已經結束的上課日（今天停止打卡後才算進去）
  const counted = days.filter(d => d < today || (d === today && checkWindow_(cfg).phase === 'closed'));
  const countedDays = counted.length;

  // 導師點名班今天沒點名前預設到校（今天有學生掃 QR／點名字打卡時改為未到）；帳號登入班未打卡就是未到
  const defaultStatus = date === today && cfg['學生打卡方式'] === '教室點名板' && rollDefaultOn_(today) === '全班到校' ? '準時' : '未到';
  const students = roster.map(s => {
    const l = last[date + '|' + s.email];
    const st = stat[s.email];
    const absent = counted.filter(d => {
      const x = last[d + '|' + s.email];
      return !x || STATUS.indexOf(x.status) < 0 || x.status === '未到';
    }).length;
    return Object.assign({}, s, st, hwCount[s.email] || { hwMiss: 0, hwLate: 0 }, {
      status: l ? l.status : defaultStatus,
      time: l ? l.time : '',
      method: l ? l.note : '',
      absent: absent,
    });
  });

  return Object.assign({
    me: me,
    isOwner: isOwner_(),
    studentLoginUrl: bridgeLoginUrl_(ACTIVE_CLASS_ID),
    qrDisplayUrl: qrDisplayUrl_(ACTIVE_CLASS_ID),
    appVersion: APP_VERSION, appScriptId: ScriptApp.getScriptId(), updateFeed: APP_UPDATE_FEED, appAuthor: APP_AUTHOR,
    kioskKeyUrl: kioskKeyUrl_(ACTIVE_CLASS_ID),
    kioskKeyAnon: kioskKeyAnon_(),
    ssUrl: ss_().getUrl(),
    shareInfo: shareInfo_(),
    classId: ACTIVE_CLASS_ID,
    classes: teacherClasses_(me),
    className: cfg['班級名稱'],
    date: date,
    today: today,
    window: checkWindow_(cfg),
    schoolDays: countedDays,
    students: students,
    behaviors: behaviors_(),
    settings: settingsRows_(),
    url: ScriptApp.getService().getUrl(),
    checkInMode: studentCheckInMode_(),
    kioskMode: kioskMode_(),
    hwText: (hwMap[date] || []).join('\n'),
    hwZy: hwZyMap_()[date] || null,
    zhuyin: cfg['黑板注音'] === '開啟', grid: cfg['黑板格子'] === '開啟',
    hwOn: hwOn_(),
  }, hwPayload_(date, today, hwMap, M, roster));
}

/** 老師後台「作業」相關的資料；登記繳交後只回傳這一份，不用重讀整個後台。 */
function hwPayload_(date, today, hwMap, M, roster) {
  return {
    hw: hwInfo_(date, hwMap, M, roster) || { date: date, items: [] },
    hwDue: hwInfo_(hwDateBefore_(hwMap, date, false), hwMap, M, roster),
    // 已過（含今天）的作業與預先排定的未來作業分開；未來作業不會出現在學生頁、點名板與前日作業
    hwRecent: hwDates_(hwMap).filter(d => d <= today).slice(-12).reverse().map(d => ({
      date: d,
      items: hwInfo_(d, hwMap, M, roster).items.map(it => ({
        text: it.text, recorded: it.recorded, miss: it.counts['未交'],
        done: it.counts['已交'] + it.counts['補交'] + it.counts['自填'],
      })),
    })),
    hwUpcoming: hwDates_(hwMap).filter(d => d > today).map(d => ({ date: d, items: hwMap[d] })),
    lb: lbOn_() ? lbItem_(date, M, roster) : null,
  };
}
function hwCount_(M) {
  const out = {};
  Object.keys(M.byEmail).forEach(em => {
    const c = { hwMiss: 0, hwLate: 0 };
    M.byEmail[em].forEach(v => { if (v === HW_MARK['未交']) c.hwMiss++; else if (v === HW_MARK['補交']) c.hwLate++; });
    out[em] = c;
  });
  return out;
}

/* ───────────── 每日作業 ───────────── */

/**
 * 儲存某天的作業，一行一項；內容清空就刪除那天的作業。
 * zy：老師頁算好的注音（每行一個陣列，對應每個字，含老師改過的破音字）。
 *     沒傳（老師頁沒載入注音字典）時，作業內容沒變就保留原本的注音。
 */
function saveHomework(date, text, classId, zy) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  date = normDate_(date);
  const items = splitHw_(text);
  ensureHwSheets_();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = sheet_(SH.HW);
    if (cellStr_(sh.getRange(1, 4).getValue()) === '') sh.getRange(1, 4).setValue('注音').setFontWeight('bold').setBackground('#ede9fe');
    const lr = sh.getLastRow();
    const old = lr > 1 ? sh.getRange(2, 1, lr - 1, 4).getValues() : [];
    const i = old.map(r => dateCell_(r[0])).indexOf(date);
    let zyCell = '';
    if (validZy_(zy, items)) zyCell = JSON.stringify(zy);
    else if (zy == null && i >= 0 && splitHw_(old[i][1]).join('\n') === items.join('\n')) zyCell = cellStr_(old[i][3]);
    const row = [date, items.join('\n'), fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'), zyCell];
    if (!items.length) {
      if (i >= 0) sh.deleteRow(i + 2);
    } else {
      const r = i >= 0 ? i + 2 : lr + 1;
      sh.getRange(r, 1).setNumberFormat('@');
      sh.getRange(r, 4).setNumberFormat('@');
      sh.getRange(r, 1, 1, 4).setValues([row]);
    }
    forget_('hwrows|');   // 作業內容改了，清掉這次請求的快取
    // 繳交表欄位的註解同步成新的作業內容
    const sub = sheet_(SH.HWSUB);
    const lc = sub.getLastColumn();
    if (lc > 3) {
      sub.getRange(1, 4, 1, lc - 3).getValues()[0].map(cellStr_).forEach((k, j) => {
        if (k.indexOf(date + '#') !== 0) return;
        const n = Number(k.split('#')[1]) - 1;
        sub.getRange(1, 4 + j).setNote(items[n] || '（作業已刪除）');
      });
    }
  } finally {
    lock.releaseLock();
  }
  return getTeacherData(date, ACTIVE_CLASS_ID);
}

/** 老師補登作業繳交：status 為 已交／補交／自填／未交，空字串表示清除。 */
/** 老師後台：把選到的學生登記為聯絡簿 已交／補交／未交（空字串＝清除）。 */
function setLbStatus(emails, status, date, classId) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  status = String(status || '');
  if (status && HW_STATUS.indexOf(status) < 0) throw new Error('聯絡簿狀態錯誤');
  date = normDate_(date || today_());
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const members = rosterMap_(), obj = {};
    (emails || []).forEach(e => { const em = String(e || '').toLowerCase(); if (members[em]) obj[em] = status; });
    if (!Object.keys(obj).length) throw new Error('沒有選到學生');
    setLbStatuses_(date, obj);
  } finally {
    lock.releaseLock();
  }
  return getTeacherData(date, ACTIVE_CLASS_ID);
}

function setHomeworkStatus(hwDate, idx, emails, status, viewDate, classId) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  status = String(status || '');
  if (status && HW_STATUS.indexOf(status) < 0) throw new Error('作業狀態錯誤');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const members = rosterMap_();
    const obj = {};
    (emails || []).forEach(e => { const em = String(e || '').toLowerCase(); if (members[em]) obj[em] = status; });
    if (!Object.keys(obj).length) throw new Error('沒有選到學生');
    setHwStatuses_(normDate_(hwDate), Number(idx), obj);
  } finally {
    lock.releaseLock();
  }
  // 只回傳作業相關資料＋能量總分，前端就地更新畫面（比重讀整個後台快很多）
  const date = normDate_(viewDate || hwDate), M = hwMatrix_();
  return Object.assign({ light: true, date: date, totals: pointTotals_(), hwCount: hwCount_(M) },
    hwPayload_(date, today_(), homeworkMap_(), M, roster_()));
}

/**
 * 未到或請假的學生：那天要收的作業（前日作業）還沒登記的，記為「未交」。
 * 老師已經登記過的（已交、補交、未交、自填）不改；之後補交可在後台或點名板改。
 */
/* ───────────── QR Code 掃碼點名 ─────────────
 * 教室螢幕（點名板 mode=qr）顯示本班今天的 QR Code；學生用自己的裝置掃描後打開 ?page=qr&class=…&k=…，
 * 點自己的名字打卡。k 是「班級＋日期」的 HMAC，每天自動更換，昨天的 QR Code 今天就失效。
 * 學生不用登入學生帳號（跨組織也能用），回傳給學生頁的資料不含 email。 */
function qrSecret_() {
  return memo_('qrsecret', () => {
    const ss = ss_();
    let sh = ss.getSheetByName('_系統');
    if (!sh) { sh = ss.insertSheet('_系統'); sh.getRange(1, 1, 1, 2).setValues([['QR_SECRET', '']]); sh.hideSheet(); }
    let v = cellStr_(sh.getRange(1, 2).getValue());
    if (!v) { v = Utilities.getUuid() + Utilities.getUuid(); sh.getRange(1, 1, 1, 2).setValues([['QR_SECRET', v]]); }
    return v;
  });
}
function qrCode_(classId, date) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(classId + '|' + date, qrSecret_())).replace(/=+$/, '').slice(0, 16);
}
// 「QR 公開打卡」專案（任何人可開、不用登入）。用學校網域寫法 /a/macros/school.example.org/：
// 手機登入多個 Google 帳號時，一般寫法會被 Google 改成 /u/2/… 而打不開；網域寫法不會，未登入也能開。
const QR_PUBLIC_URL = '';
const QR_PUBLIC_FOR = '';   // 只有本系統用它；分享範本複製出去的系統會改用自己的網址
/* 學生掃碼頁的網址開頭。本系統與「QR 公開打卡」專案都用公開網址；
 * 注意：在 QR 公開專案裡 getService().getUrl() 會回傳 @HEAD 開發版網址（要登入），不能拿來給學生掃。 */
/*
 * 這份系統的「公開專案」網址（任何人不用登入）。
 * 1. 專案裡有設定檔定義 var PUBLIC_URL（複製出去的系統另外架公開專案時，兩邊都放同一個設定）→ 用它。
 * 2. 本系統與本系統的 QR 公開專案 → QR_PUBLIC_URL。
 * 3. 其他（一般複製出去的系統）→ 沒有公開專案，回傳空字串。
 */
function publicUrl_() {
  if (typeof PUBLIC_URL !== 'undefined' && PUBLIC_URL &&
      (typeof PUBLIC_FOR_SS === 'undefined' || !PUBLIC_FOR_SS || PUBLIC_FOR_SS === ss_().getId())) return PUBLIC_URL;
  const isQrProject = typeof QR_ONLY !== 'undefined' && QR_ONLY;
  if (QR_PUBLIC_URL && (isQrProject || ScriptApp.getScriptId() === QR_PUBLIC_FOR)) return QR_PUBLIC_URL;
  return '';
}
function qrBase_() {
  const pub = publicUrl_();
  if (pub) return pub;
  const id = (String(ScriptApp.getService().getUrl() || '').match(/\/s\/([A-Za-z0-9_-]+)\/exec/) || [])[1];
  return id ? webBase_(id) : '';
}
/*
 * 給手機掃的網址用「學校網域」寫法 /a/macros/<網域>/s/…：手機登入多個 Google 帳號時，
 * 一般寫法 /macros/s/… 會被 Google 改成 /macros/u/2/s/… 而打不開。網域取自部署者帳號；gmail 帳號用一般寫法。
 */
function webBase_(id) {
  let dom = '';
  try { dom = String(Session.getEffectiveUser().getEmail() || '').split('@')[1] || ''; } catch (e) { /* 取不到就用一般寫法 */ }
  const ws = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(dom) && !/^(gmail|googlemail)\.com$/i.test(dom);
  return 'https://script.google.com/' + (ws ? 'a/macros/' + dom.toLowerCase() : 'macros') + '/s/' + id + '/exec';
}
function qrUrl_(classId) {
  const base = qrBase_();
  return base ? base + '?page=qr&class=' + encodeURIComponent(classId) + '&k=' + qrCode_(classId, today_()) : '';
}
function requireQr_(classId, k) {
  setClassContext_(classId);
  if (!k || String(k) !== qrCode_(ACTIVE_CLASS_ID, today_())) throw new Error('QR_EXPIRED');
}
/** 掃碼打卡頁的資料（不需登入、不含 email）。 */
function getQrData(classId, k) {
  requireQr_(classId, k);
  const cfg = getSettings_(), today = today_(), day = dayLogMap_(today);
  return {
    classId: ACTIVE_CLASS_ID, className: cfg['班級名稱'], today: today, window: checkWindow_(cfg),
    students: roster_().map(s => { const l = day[s.email]; return { seat: s.seat, name: s.name, status: l ? l.status : '', time: l ? l.time : '' }; }),
  };
}
/* 免登入教室螢幕：網址帶長期「螢幕金鑰」d，教室平板不用登入老師帳號就能顯示當天 QR Code 與名單。
 * 畫面內容和學生掃碼頁相同（姓名、打卡狀態，沒有 email、不能改資料），只多了當天的 QR Code。 */
function qrDisplayKey_(classId) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(classId + '|display', qrSecret_())).replace(/=+$/, '').slice(0, 20);
}
function qrDisplayUrl_(classId) {
  const pub = publicUrl_();
  if (!pub) return '';
  return pub + '?page=qr&class=' + encodeURIComponent(classId) + '&d=' + qrDisplayKey_(classId);
}
function getQrDisplay(classId, d) {
  setClassContext_(classId);
  if (!d || String(d) !== qrDisplayKey_(ACTIVE_CLASS_ID)) throw new Error('DISPLAY_KEY');
  const k = qrCode_(ACTIVE_CLASS_ID, today_());
  const base = qrBase_();
  const url = base ? base + '?page=qr&class=' + encodeURIComponent(ACTIVE_CLASS_ID) + '&k=' + k : '';
  return Object.assign(getQrData(ACTIVE_CLASS_ID, k), { display: true, qrUrl: url });
}

/** 掃碼打卡：學生點自己的座號姓名。已打過卡（或請假）的不能再點；依打卡時段記準時／遲到。 */
function qrCheckIn(classId, k, seat) {
  requireQr_(classId, k);
  const stu = roster_().filter(s => s.seat === padSeat_(seat))[0];
  if (!stu) throw new Error('找不到這位學生');
  const rec = logs_().filter(l => l.date === today_() && l.email === stu.email).pop();
  if (rec && rec.status === '請假') throw new Error(stu.seat + ' ' + stu.name + ' 今天已登記請假，如需更改請找老師');
  if (rec && rec.status !== '未到') throw new Error(stu.seat + ' ' + stu.name + ' 今天已經打過卡了');
  const r = doCheckIn_(stu, 'QR掃碼');
  return { seat: stu.seat, name: stu.name, status: r.record.status, time: r.record.time, added: r.added, total: r.total, order: r.order, data: getQrData(classId, k) };
}

/** 「設定 → 黑板作業」：關閉時只做上課點名。 */
function hwOn_() { return getSettings_()['黑板作業'] !== '關閉'; }

function markAwayHwMissing_(date, emails) {
  if (!emails || !emails.length || !hwOn_()) return;
  if (lbOn_()) {
    const cur = lbItem_(date, hwMatrix_(), roster_()).status, obj = {};
    emails.forEach(em => { if (!cur[em]) obj[em] = '未交'; });
    if (Object.keys(obj).length) setLbStatuses_(date, obj, true);
  }
  const map = homeworkMap_();
  const due = hwDateBefore_(map, date, false);
  if (!due) return;
  const M = hwMatrix_();
  map[due].forEach((t, i) => {
    const cur = hwStatusMap_(M, due, i), obj = {};
    emails.forEach(em => { if (!cur[em]) obj[em] = '未交'; });
    // 原本沒登記＝沒有交作業能量，不需要同步加減分
    if (Object.keys(obj).length) setHwStatuses_(due, i, obj, map, true);
  });
}

function ensureHwSheets_() {
  memo_('hwok|' + ACTIVE_CLASS_ID, () => {
    const ss = ss_();
    if (!ss.getSheetByName(sheetName_(SH.HW))) ensureSheet_(ss, sheetName_(SH.HW), ['日期', '作業內容', '更新時間', '注音'], [1]);
    if (!ss.getSheetByName(sheetName_(SH.HWSUB))) ensureSheet_(ss, sheetName_(SH.HWSUB), ['座號', '姓名', '學生信箱'], [1, 2, 3]);
    return true;
  });
}

/** { 'yyyy-MM-dd': ['國語第八課生字', ...] } */
function homeworkMap_() {
  const m = {};
  hwRows_().forEach(r => {
    const d = dateCell_(r[0]);
    const items = splitHw_(r[1]);
    if (d && items.length) m[d] = items;
  });
  return m;
}
/** { 'yyyy-MM-dd': [['ㄍㄨㄛˊ','ㄩˇ',…], …] }，只收和作業內容對得上的注音。 */
/** 「每日作業」表的內容；同一次請求只讀一次（作業、注音都從這裡取）。saveHomework 寫入後會清掉。 */
function hwRows_() {
  ensureHwSheets_();
  return memo_('hwrows|' + ACTIVE_CLASS_ID, () => rows_(SH.HW));
}
function hwZyMap_() {
  const m = {};
  hwRows_().forEach(r => {
    const d = dateCell_(r[0]), raw = cellStr_(r[3]);
    if (!d || !raw) return;
    try { const zy = JSON.parse(raw); if (validZy_(zy, splitHw_(r[1]))) m[d] = zy; } catch (e) { /* 手動改壞的注音就不用 */ }
  });
  return m;
}
function validZy_(zy, items) {
  return Array.isArray(zy) && items.length > 0 && zy.length === items.length && zy.every((a, i) =>
    Array.isArray(a) && a.length === Array.from(items[i]).length && a.every(s => typeof s === 'string' && s.length <= 6));
}
function splitHw_(t) { return String(t == null ? '' : t).split(/\r?\n/).map(s => s.trim()).filter(Boolean); }
function hwDates_(map) { return Object.keys(map).sort(); }
/** 在 date 之前（inclusive 時含當天）最近一次有作業的日期。 */
function hwDateBefore_(map, date, inclusive) {
  const ds = hwDates_(map).filter(d => inclusive ? d <= date : d < date);
  return ds.length ? ds[ds.length - 1] : '';
}
function hwKey_(date, idx) { return date + '#' + (idx + 1); }

/** 「作業繳交」表：列是學生、欄是「日期#項次」，格子是 ✓ 補 自 ✗。 */
function hwMatrix_() {
  ensureHwSheets_();
  const v = sheet_(SH.HWSUB).getDataRange().getValues();   // 一次讀完標題與內容
  const keys = v[0] && v[0].length > 3 ? v[0].slice(3).map(cellStr_) : [];
  const byEmail = {};
  if (keys.length) {
    v.slice(1).forEach(r => {
      const em = cellStr_(r[2]).toLowerCase();
      if (em) byEmail[em] = r.slice(3).map(cellStr_);
    });
  }
  return { keys: keys, byEmail: byEmail };
}
function hwStatusMap_(M, date, idx) {
  const out = {};
  const c = M.keys.indexOf(hwKey_(date, idx));
  if (c < 0) return out;
  Object.keys(M.byEmail).forEach(em => { const st = HW_FROM_MARK[M.byEmail[em][c]]; if (st) out[em] = st; });
  return out;
}
function hwInfo_(date, map, M, roster) {
  if (!date || !map[date]) return null;
  return {
    date: date,
    items: map[date].map((text, i) => {
      const all = hwStatusMap_(M, date, i), status = {};
      const counts = { '已交': 0, '補交': 0, '自填': 0, '未交': 0, '未登記': 0 };
      roster.forEach(s => { const st = all[s.email]; if (st) status[s.email] = st; counts[st || '未登記']++; });
      return { idx: i, text: text, status: status, counts: counts, recorded: counts['未登記'] < roster.length };
    }),
  };
}

/* ───────── 每日聯絡簿 ─────────
 * 和作業共用「作業繳交」表，欄位是「日期#聯絡簿」；日期是收聯絡簿的那一天（通常是今天）。
 * 不會出現在黑板作業裡；已交／補交一樣加「交作業加分」。 */
function lbOn_() { return hwOn_() && getSettings_()['每日聯絡簿'] !== '關閉'; }
function lbKey_(date) { return date + '#聯絡簿'; }
function lbItem_(date, M, roster) {
  const c = M.keys.indexOf(lbKey_(date)), status = {};
  const counts = { '已交': 0, '補交': 0, '自填': 0, '未交': 0, '未登記': 0 };
  roster.forEach(s => {
    const st = c >= 0 ? (HW_FROM_MARK[(M.byEmail[s.email] || [])[c]] || '') : '';
    if (st) status[s.email] = st;
    counts[st || '未登記']++;
  });
  return { lb: true, date: date, text: '聯絡簿', status: status, counts: counts, recorded: counts['未登記'] < roster.length };
}
/** 寫入聯絡簿繳交狀態；statusByEmail 的值為空字串表示清除。 */
function setLbStatuses_(date, statusByEmail, skipPoints) {
  writeHwColumn_(lbKey_(date), '每日聯絡簿', statusByEmail);
  if (!skipPoints) syncHwPointsLabel_('聯絡簿 ' + date, statusByEmail);
}
/** 點名板收聯絡簿：勾選者記「未交」，其餘記「已交」（原本是補交的保留）。 */
function lbCore_(date, missingEmails) {
  const M = hwMatrix_(), cur = lbItem_(date, M, roster_()).status, miss = {}, obj = {};
  (missingEmails || []).forEach(e => miss[String(e || '').trim().toLowerCase()] = 1);
  roster_().forEach(st => { obj[st.email] = miss[st.email] ? '未交' : (cur[st.email] === '補交' ? '補交' : '已交'); });
  setLbStatuses_(date, obj);
}

/** 寫入一項作業的繳交狀態並同步「交作業加分」。statusByEmail 的值為空字串表示清除。 */
function setHwStatuses_(date, idx, statusByEmail, map, skipPoints) {
  map = map || homeworkMap_();
  const items = map[date] || [];
  if (!(idx >= 0 && idx < items.length)) throw new Error('找不到這項作業');
  writeHwColumn_(hwKey_(date, idx), items[idx], statusByEmail);
  if (!skipPoints) syncHwPoints_(date, idx, statusByEmail);
}

/** 「作業繳交」表寫入一欄（作業或聯絡簿）。 */
function writeHwColumn_(key, note, statusByEmail) {
  const sh = sheet_(SH.HWSUB);
  const readEmails = () => sh.getLastRow() > 1 ? sh.getRange(2, 3, sh.getLastRow() - 1, 1).getValues().map(r => cellStr_(r[0]).toLowerCase()) : [];
  let emails = readEmails();
  if (roster_().some(s => emails.indexOf(s.email) < 0)) { syncMatrixRows_(SH.HWSUB); emails = readEmails(); }
  if (!emails.length) return;
  const col = hwColumnKey_(sh, key, note);
  const rng = sh.getRange(2, col, emails.length, 1);
  const vals = rng.getValues(), bgs = rng.getBackgrounds();
  emails.forEach((em, i) => {
    if (!(em in statusByEmail)) return;
    const st = statusByEmail[em];
    vals[i][0] = st ? HW_MARK[st] : '';
    bgs[i][0] = HW_COLOR[st] || '#ffffff';
  });
  rng.setValues(vals);
  rng.setBackgrounds(bgs);
}

function hwColumnKey_(sh, key, text) {
  const lc = sh.getLastColumn();
  const keys = lc > 3 ? sh.getRange(1, 4, 1, lc - 3).getValues()[0].map(cellStr_) : [];
  const i = keys.indexOf(key);
  if (i >= 0) return 4 + i;
  const col = Math.max(lc, 3) + 1;
  if (col > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), col - sh.getMaxColumns());
  sh.getRange(1, col).setNumberFormat('@').setValue(key).setFontWeight('bold').setBackground('#fef3c7').setNote(text);
  sh.setColumnWidth(col, 104);
  sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).setHorizontalAlignment('center');
  return col;
}

/** 已交／補交 → 確保有一筆交作業能量；其他狀態 → 拿掉那筆。設定為 0 時不動既有紀錄。 */
function syncHwPoints_(date, idx, statusByEmail) {
  syncHwPointsLabel_('交作業 ' + date + ' #' + (idx + 1), statusByEmail);
}
function syncHwPointsLabel_(label, statusByEmail) {
  const add = Number(getSettings_()['交作業加分']) || 0;
  if (!add) return;
  const sh = sheet_(SH.POINTS);
  const lr = sh.getLastRow();
  const have = {};
  if (lr > 1) {
    sh.getRange(2, 5, lr - 1, 2).getValues().forEach((r, j) => {   // 只讀「學生信箱、項目」兩欄
      if (cellStr_(r[1]) !== label) return;
      const em = cellStr_(r[0]).toLowerCase();
      (have[em] = have[em] || []).push(j + 2);
    });
  }
  const members = rosterMap_(), toAdd = [], toDel = [];
  Object.keys(statusByEmail).forEach(em => {
    const want = !!HW_REWARD[statusByEmail[em]];
    if (want && !have[em] && members[em]) toAdd.push(members[em]);
    if (!want && have[em]) toDel.push.apply(toDel, have[em]);
  });
  deleteRowsDesc_(sh, toDel);
  if (toAdd.length) appendPoints_(toAdd, label, add, '系統');
}

function givePoints(emails, item, score, date, classId) {
  if (classId) setClassContext_(classId);
  const by = requireTeacher_(ACTIVE_CLASS_ID);
  score = Number(score);
  if (!score) throw new Error('分數不能是 0');
  const map = rosterMap_();
  const list = (emails || []).map(e => map[e]).filter(Boolean);
  if (!list.length) throw new Error('沒有選到學生');
  appendPoints_(list, String(item || (score > 0 ? '加分' : '扣分')), score, by);
  return getTeacherData(date, ACTIVE_CLASS_ID);
}

/** 復原最後一次老師手動加減分（同一批一起復原）。 */
function undoLastPoints(date, classId) {
  if (classId) setClassContext_(classId);
  const by = requireTeacher_(ACTIVE_CLASS_ID);
  const sh = sheet_(SH.POINTS);
  const lr = sh.getLastRow();
  if (lr < 2) throw new Error('沒有可以復原的紀錄');
  const vals = sh.getRange(2, 1, lr - 1, 8).getValues();
  let i = vals.length - 1;
  while (i >= 0 && String(vals[i][7]) === '系統') i--;
  if (i < 0) throw new Error('沒有可以復原的紀錄');
  const key = tsCell_(vals[i][0]), op = String(vals[i][7]), item = String(vals[i][5]);
  const rows = [];
  vals.forEach((r, j) => { if (tsCell_(r[0]) === key && String(r[7]) === op) rows.push(j + 2); });
  deleteRowsDesc_(sh, rows);
  const data = getTeacherData(date, ACTIVE_CLASS_ID);
  data.undone = { item: item, count: rows.length };
  return data;
}

/** 老師補登／修改出席狀態。 */
function setAttendance(emails, status, date, classId) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  if (STATUS.indexOf(status) < 0) throw new Error('狀態錯誤');
  date = normDate_(date);
  if (date > today_()) throw new Error('不能登記未來日期的出席，未來日期只能預先排作業');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const set = {}; (emails || []).forEach(e => set[e] = 1);
    const sh = sheet_(SH.LOG);
    deleteRowsDesc_(sh, logs_().filter(l => l.date === date && set[l.email]).map(l => l.row));
    const map = rosterMap_();
    const time = fmt_(new Date(), 'HH:mm:ss');
    const list = Object.keys(set).map(e => map[e]).filter(Boolean);
    appendRows_(SH.LOG, list.map(s => [date, time, s.seat, s.name, s.email, status, '老師補登']));
    const sum = {}; list.forEach(s => sum[s.email] = status);
    writeSummaryBatch_(date, sum);
    if (status === '未到' || status === '請假') markAwayHwMissing_(date, list.map(s => s.email));
  } finally {
    lock.releaseLock();
  }
  return getTeacherData(date, ACTIVE_CLASS_ID);
}

/** 匯入名單：每行「座號、姓名、信箱」，可用 Tab（從試算表複製）或逗號分隔。 */
/**
 * 匯入名單。每行「座號、姓名、信箱」，可用 Tab（從試算表複製）、逗號或空白（含全形空白）分隔，順序不拘。
 * mode：'merge'＝新增或更新（預設，保留原名單；同信箱的更新座號姓名，新信箱加入）
 *       'replace'＝取代整份名單。
 * 打卡、積分、作業紀錄都用信箱對應，換座號、移除或重新加入都不會影響紀錄。
 */
function importRoster(text, classId, mode) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  mode = mode === 'replace' ? 'replace' : 'merge';
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const parsed = [], errors = [], seen = {};
  lines.forEach((line, i) => {
    const p = parseRosterLine_(line);
    if (!p) {
      if (i > 0 || !/座號|姓名|信箱|email/i.test(line)) errors.push('第 ' + (i + 1) + ' 行找不到學生信箱：' + line);
      return;
    }
    if (seen[p.email]) { errors.push('第 ' + (i + 1) + ' 行信箱重複：' + p.email); return; }
    seen[p.email] = 1;
    parsed.push(p);
  });
  if (!parsed.length) throw new Error('沒有讀到任何學生。' + (errors[0] || ''));
  const current = mode === 'merge' ? roster_() : [];
  const byEmail = {};
  current.forEach(s => byEmail[s.email] = { seat: s.seat, name: s.name, email: s.email, gender: s.gender || '' });
  let added = 0, updated = 0;
  parsed.forEach(p => {
    const old = byEmail[p.email];
    if (old) {
      if ((p.seat && p.seat !== old.seat) || (p.name && p.name !== old.name) || (p.gender && p.gender !== old.gender)) updated++;
      byEmail[p.email] = { seat: p.seat || old.seat, name: p.name || old.name, email: p.email, gender: p.gender || old.gender || '' };
    } else { added++; byEmail[p.email] = p; }
  });
  const out = Object.keys(byEmail).map(em => [byEmail[em].seat, byEmail[em].name, em, byEmail[em].gender || '']);
  out.sort((a, b) => (Number(a[0]) || 9999) - (Number(b[0]) || 9999) || String(a[0]).localeCompare(String(b[0])));
  writeRoster_(out);
  return { count: parsed.length, added: added, updated: updated, total: out.length, mode: mode, errors: errors, data: getTeacherData(null, ACTIVE_CLASS_ID) };
}

/** 解析一行名單；找不到合法信箱就回傳 null。 */
function parseRosterLine_(line) {
  const isEmail = c => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c);
  let cells = line.split(/\t|,|，/).map(c => c.trim()).filter(c => c !== '');
  // 沒有 Tab／逗號，或分完仍找不到單獨的信箱時，連空白（半形、全形）一起分，例如「100　測試丙　demo@…」
  if (!cells.some(isEmail)) cells = line.split(/[\t,，\s]+/).map(c => c.trim()).filter(c => c !== '');
  const email = cells.filter(isEmail)[0];
  if (!email) return null;
  let rest = cells.filter(c => c !== email);
  const gTok = rest.filter(c => normGender_(c))[0];   // 「男／女」單獨一格時當作性別
  const gender = gTok ? normGender_(gTok) : '';
  if (gTok) rest = rest.filter(c => c !== gTok);
  let seat = rest.filter(c => /^\d+$/.test(c))[0] || '';
  let name = rest.filter(c => c !== seat).join(' ').trim();
  const m = !seat && name.match(/^(\d+)\s*(.+)$/);   // 「01測試甲」這種寫法
  if (m) { seat = m[1]; name = m[2]; }
  return { seat: padSeat_(seat), name: name, email: email.toLowerCase(), gender: gender };
}

function writeRoster_(rows) {
  const sh = sheet_(SH.ROSTER);
  rows = rows.map(r => [r[0], r[1], r[2], r[3] || '']);   // 第 4 欄是性別
  if (cellStr_(sh.getRange(1, 4).getValue()) !== '性別') sh.getRange(1, 4).setValue('性別').setFontWeight('bold').setBackground('#ede9fe');
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
  forget_('roster|');
  syncSummaryRows_();
}

/** 老師後台：設定一位學生的性別（男／女／空白）。 */
function setStudentGender(email, gender, classId) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  const em = String(email || '').trim().toLowerCase(), g = normGender_(gender);
  const list = roster_();
  if (!list.some(s => s.email === em)) throw new Error('名單裡找不到這位學生');
  writeRoster_(list.map(s => [s.seat, s.name, s.email, s.email === em ? g : (s.gender || '')]));
  return getTeacherData(null, ACTIVE_CLASS_ID);
}

/** 從名單移除一位學生（轉學等）。打卡、積分、作業紀錄保留在試算表；之後用同一信箱加回會接上原紀錄。 */
function removeStudent(email, classId) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  const em = String(email || '').trim().toLowerCase();
  const rows = roster_().filter(s => s.email !== em).map(s => [s.seat, s.name, s.email, s.gender || '']);
  if (rows.length === roster_().length) throw new Error('名單裡找不到這位學生');
  writeRoster_(rows);
  return getTeacherData(null, ACTIVE_CLASS_ID);
}

function saveSettings(obj, classId, viewDate) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  saveSettingsRows_(obj);
  return getTeacherData(viewDate || null, ACTIVE_CLASS_ID);
}

/** 寫入目前班級的設定表；新版才有的設定會補上一列。 */
function saveSettingsRows_(obj) {
  const sh = sheet_(SH.SETTINGS);
  const lr = sh.getLastRow();
  const keys = lr > 1 ? sh.getRange(2, 1, lr - 1, 1).getValues().map(r => String(r[0])) : [];
  Object.keys(obj || {}).forEach(k => {
    const i = keys.indexOf(k);
    if (i >= 0) { sh.getRange(2 + i, 2).setNumberFormat('@').setValue(String(obj[k])); return; }
    // 新版才有的設定（例如「交作業加分」），舊班級的設定表補上一列
    const def = DEFAULT_SETTINGS.filter(d => d[0] === k)[0];
    if (!def) return;
    const r = sh.getLastRow() + 1;
    sh.getRange(r, 2).setNumberFormat('@');
    sh.getRange(r, 1, 1, 3).setValues([[k, String(obj[k]), def[2]]]);
    keys.push(k);
  });
  forget_('cfg|');
  if (obj && obj['班級名稱']) {
    const classesSheet = sheet_(SH.CLASSES);
    const rows = classesSheet.getLastRow() > 1 ? classesSheet.getRange(2, 1, classesSheet.getLastRow() - 1, 1).getValues().flat().map(String) : [];
    const i = rows.indexOf(ACTIVE_CLASS_ID);
    if (i >= 0) classesSheet.getRange(i + 2, 2).setValue(String(obj['班級名稱']).trim());
    forget_('classes');
  }
}

function saveBehaviors(list, classId) {
  if (classId) setClassContext_(classId);
  requireTeacher_(ACTIVE_CLASS_ID);
  const rows = (list || []).filter(b => b && b.name && Number(b.score))
    .map(b => [String(b.icon || '⭐'), String(b.name), Number(b.score)]);
  const sh = sheet_(SH.BEHAVIOR);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 3).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, 3).setValues(rows);
  return getTeacherData(null, ACTIVE_CLASS_ID);
}

function addClass(name) {
  const me = currentEmail_();
  requireTeacher_();
  name = String(name || '').trim();
  if (!name) throw new Error('請輸入班級名稱');
  if (classes_().some(c => c.name === name)) throw new Error('這個班級名稱已經存在');
  const ids = classes_().map(c => Number(String(c.id).replace(/^C/, '')) || 0);
  const id = 'C' + ('000' + (Math.max.apply(null, ids.concat([0])) + 1)).slice(-3);
  const sh = sheet_(SH.CLASSES);
  sh.getRange(sh.getLastRow() + 1, 1, 1, 3).setValues([[id, name, '是']]);
  forget_('classes');
  setClassContext_(id);
  initializeClassSheets_(name, me);
  return { id: id, name: name };
}

/* ───────────── 讀取資料 ───────────── */

function roster_() {
  return memo_('roster|' + ACTIVE_CLASS_ID, () => rows_(SH.ROSTER)
    .map(r => ({ seat: padSeat_(cellStr_(r[0])), name: cellStr_(r[1]), email: cellStr_(r[2]).toLowerCase(), gender: normGender_(r[3]) }))
    .filter(s => s.email));
}
function rosterMap_() { const m = {}; roster_().forEach(s => m[s.email] = s); return m; }
/** 性別：男、女（也接受 M／F、boy／girl），其他都當作沒填。 */
function normGender_(v) {
  const t = String(v == null ? '' : v).trim().toLowerCase();
  if (/^(男|男生|m|male|boy|b)$/.test(t)) return '男';
  if (/^(女|女生|f|female|girl|g)$/.test(t)) return '女';
  return '';
}

function logs_() {
  return rows_(SH.LOG).map((r, i) => ({
    row: i + 2, date: dateCell_(r[0]), time: timeCell_(r[1]), seat: padSeat_(cellStr_(r[2])),
    name: cellStr_(r[3]), email: cellStr_(r[4]).toLowerCase(), status: cellStr_(r[5]), note: cellStr_(r[6]),
  })).filter(l => l.date && l.email);
}
function dayLogMap_(date) { const m = {}; logs_().forEach(l => { if (l.date === date) m[l.email] = l; }); return m; }

function points_() {
  return rows_(SH.POINTS).map(r => ({
    ts: tsCell_(r[0]), date: dateCell_(r[1]), seat: padSeat_(cellStr_(r[2])), name: cellStr_(r[3]),
    email: cellStr_(r[4]).toLowerCase(), item: cellStr_(r[5]), score: Number(r[6]) || 0, by: cellStr_(r[7]),
  })).filter(p => p.email);
}
/*
 * 積分彙總（效能）：積分紀錄一學年會累積到數萬列，原本每次載入都整張讀。
 * 改成把「每人總分、最近 40 天每天的分數、最近 6 筆、最近 7 天的到校加分」存在 CacheService，
 * 之後只讀新增的列；每次先核對上次最後一列有沒有變（刪除、插入列時整份重算）。快取 30 分鐘後自動重算一次。
 */
const PTS_ATT_ITEMS = { '打卡準時': 1, '打卡遲到': 1, '老師點名到校': 1 };
function ptsKey_() { return 'ptsagg2|' + ss_().getId() + '|' + ACTIVE_CLASS_ID; }
function ptsSig_(r) { return [tsCell_(r[0]), cellStr_(r[4]).toLowerCase(), cellStr_(r[5]), Number(r[6]) || 0].join('|'); }
function ptsAgg_() {
  return memo_('ptsagg|' + ACTIVE_CLASS_ID, () => {
    const sh = sheet_(SH.POINTS), lr = sh.getLastRow();
    let cache = null, agg = null;
    try { cache = CacheService.getScriptCache(); agg = JSON.parse(cache.get(ptsKey_()) || 'null'); } catch (e) { agg = null; }
    const fresh = () => ({ v: 2, n: 1, sig: '', totals: {}, days: {}, recent: {}, att: {} });
    if (!agg || agg.v !== 2 || agg.n > lr) agg = fresh();
    let start = agg.n >= 2 ? agg.n : 2;
    if (lr >= start) {
      let vals = sh.getRange(start, 1, lr - start + 1, 8).getValues();
      if (agg.n >= 2) {
        if (ptsSig_(vals[0]) !== agg.sig) {   // 上次最後一列變了（有人刪除或插入列）：整份重算
          agg = fresh();
          vals = lr >= 2 ? sh.getRange(2, 1, lr - 1, 8).getValues() : [];
        } else vals = vals.slice(1);
      }
      const keepDay = fmt_(new Date(Date.now() - 40 * 86400000), 'yyyy-MM-dd'), keepAtt = fmt_(new Date(Date.now() - 7 * 86400000), 'yyyy-MM-dd');
      vals.forEach(r => {
        const em = cellStr_(r[4]).toLowerCase(); if (!em) return;
        const score = Number(r[6]) || 0, date = dateCell_(r[1]), item = cellStr_(r[5]);
        agg.totals[em] = (agg.totals[em] || 0) + score;
        if (date >= keepDay) { const d = agg.days[date] = agg.days[date] || {}; d[em] = (d[em] || 0) + score; }
        if (PTS_ATT_ITEMS[item] && date >= keepAtt) (agg.att[date] = agg.att[date] || {})[em] = 1;
        const rc = agg.recent[em] = agg.recent[em] || [];
        rc.push({ date: date, item: item, score: score }); if (rc.length > 6) rc.shift();
      });
      if (lr >= 2) { agg.n = lr; agg.sig = ptsSig_(sh.getRange(lr, 1, 1, 8).getValues()[0]); }
      const old = fmt_(new Date(Date.now() - 40 * 86400000), 'yyyy-MM-dd'), oldAtt = fmt_(new Date(Date.now() - 7 * 86400000), 'yyyy-MM-dd');
      Object.keys(agg.days).forEach(d => { if (d < old) delete agg.days[d]; });
      Object.keys(agg.att).forEach(d => { if (d < oldAtt) delete agg.att[d]; });
      try { if (cache) cache.put(ptsKey_(), JSON.stringify(agg), 1800); } catch (e) { /* 太大或快取失敗就下次再算 */ }
    }
    return agg;
  });
}
function ptsInvalidate_() { forget_('ptsagg|'); try { CacheService.getScriptCache().remove(ptsKey_()); } catch (e) { /* 沒有快取 */ } }
function pointTotals_() { return Object.assign({}, ptsAgg_().totals); }
/** 某一天每人的分數；超過快取保留範圍（40 天）才整張讀。 */
function pointsOnDate_(date) {
  const agg = ptsAgg_();
  if (agg.days[date] || date >= fmt_(new Date(Date.now() - 39 * 86400000), 'yyyy-MM-dd')) return Object.assign({}, agg.days[date] || {});
  const m = {}; points_().forEach(p => { if (p.date === date) m[p.email] = (m[p.email] || 0) + p.score; }); return m;
}

function behaviors_() {
  return rows_(SH.BEHAVIOR).map(r => ({ icon: cellStr_(r[0]) || '⭐', name: cellStr_(r[1]), score: Number(r[2]) || 0 }))
    .filter(b => b.name && b.score);
}

function getSettings_() {
  return memo_('cfg|' + ACTIVE_CLASS_ID, () => {
    const o = {};
    try {
      rows_(SH.SETTINGS).forEach(r => { if (r[0]) o[String(r[0]).trim()] = r[1] instanceof Date ? fmt_(r[1], 'HH:mm') : String(r[1]).trim(); });
    } catch (e) { /* 尚未初始化 */ }
    DEFAULT_SETTINGS.forEach(d => { if (!(d[0] in o)) o[d[0]] = d[1]; });
    return o;
  });
}
function settingsRows_() {
  const cfg = getSettings_();
  return DEFAULT_SETTINGS.filter(d => d[0] !== '老師信箱').map(d => ({ key: d[0], value: cfg[d[0]], note: d[2] }));
}

function studentCheckInMode_() {
  return getSettings_()['學生打卡方式'] === '教室點名板' ? '教室點名板' : '帳號登入';
}

function appendPoints_(students, item, score, by) {
  const ts = fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'), day = today_();
  appendRows_(SH.POINTS, students.map(s => [ts, day, s.seat, s.name, s.email, item, score, by]));
  forget_('ptsagg|');
  return ts;   // 加分時間（教室黑板收回示範加分時用來精確比對）
}

/* ───────────── 時間規則 ───────────── */

function isSchoolDay_(cfg, now) {
  const days = String(cfg['上課日'] || '').split(/[,，\s]+/).filter(Boolean);
  return !days.length || days.indexOf(fmt_(now, 'u')) >= 0;
}

function checkWindow_(cfg, now) {
  now = now || new Date();
  const info = { open: cfg['開放打卡時間'], ontime: cfg['準時截止時間'], close: cfg['停止打卡時間'] };
  const mins = toMin_(fmt_(now, 'HH:mm'));
  if (!isSchoolDay_(cfg, now)) return Object.assign(info, { ok: false, phase: 'holiday', msg: '今天不是上課日，不用打卡喔！' });
  if (mins < toMin_(info.open)) return Object.assign(info, { ok: false, phase: 'early', msg: '還沒開放打卡，' + info.open + ' 開始' });
  if (mins > toMin_(info.close)) return Object.assign(info, { ok: false, phase: 'closed', msg: '今天的打卡時間已經結束，請找老師補登' });
  const onTime = mins <= toMin_(info.ontime);
  return Object.assign(info, {
    ok: true, phase: 'open', status: onTime ? '準時' : '遲到',
    msg: onTime ? info.ontime + ' 前打卡算準時' : '已經超過 ' + info.ontime + '，現在打卡會記為遲到',
  });
}

/* ───────────── 身分 ───────────── */

function currentEmail_() { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); }

function isTeacher_(email, classId) {
  if (QR_ONLY) return false;
  const em = String(email || '').trim().toLowerCase();
  return !!em && (em === ownerEmail_() || labSetting_('TEACHERS').toLowerCase().split(/[,;\s]+/).includes(em));
}

function isStudentAccount_(email) {
  return String(email || '').trim().toLowerCase().endsWith('@' + (labSetting_('STUDENT_DOMAIN') || 'student.example.org').toLowerCase());
}

function requireTeacher_(classId) {
  const em = currentEmail_();
  if (classId) setClassContext_(classId);
  if (!(classId ? isTeacher_(em, classId) : isTeacher_(em))) throw new Error('TEACHER_LOGIN_REQUIRED:' + (em || '未登入'));
  return em;
}

/* ───────────── 試算表儀表板與統計彙整 ─────────────
 * 「儀表板」：每班一列，今日出席與繳交概況＋各畫面連結（點「開啟」就能用）。
 * 「統計彙整」：每位學生本週、本月、本學期（含各月份）的出勤日數，與本學期作業、聯絡簿繳交統計。
 * 每天早上自動更新；老師後台「統計」分頁或試算表選單也可以立即更新。 */
const DASH_SHEET = '儀表板', SUMM_SHEET = '統計彙整';

function updateDashboards(classId) {
  if (classId) setClassContext_(classId);
  requireTeacher_();
  rememberWebUrl_();
  return buildDashboards_();
}
function updateDashboardsMenu() {
  requireOwner_();
  const r = buildDashboards_();
  try { SpreadsheetApp.getUi().alert('已更新「儀表板」與「統計彙整」：' + r.classes + ' 個班、' + r.students + ' 位學生。'); } catch (e) { /* 編輯器執行 */ }
}

/** 網頁部署 ID：網頁裡用目前的網址；排程或選單執行時用開網頁時記下來的網址。 */
function webAppId_() {
  let u = '';
  try { u = PropertiesService.getScriptProperties().getProperty('WEB_URL') || ''; } catch (e) { /* 沒有就用目前的 */ }
  if (!u) u = String(ScriptApp.getService().getUrl() || '');
  return (u.match(/\/s\/([A-Za-z0-9_-]+)\/exec/) || [])[1] || '';
}
function addDays_(date, n) { return fmt_(new Date(Date.parse(date + 'T12:00:00+08:00') + n * 86400000), 'yyyy-MM-dd'); }
/** 學期：8/1–1/31 上學期、2/1–7/31 下學期（民國學年度）。 */
function semester_(today) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  if (m >= 8) return { from: y + '-08-01', to: (y + 1) + '-01-31', name: (y - 1911) + '學年度上學期' };
  if (m === 1) return { from: (y - 1) + '-08-01', to: y + '-01-31', name: (y - 1912) + '學年度上學期' };
  return { from: y + '-02-01', to: y + '-07-31', name: (y - 1912) + '學年度下學期' };
}
function semMonths_(sem, today) {
  const out = [];
  let ym = sem.from.slice(0, 7);
  while (ym <= today.slice(0, 7) && ym <= sem.to.slice(0, 7)) {
    out.push(ym);
    const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    ym = m === 12 ? (y + 1) + '-01' : y + '-' + ('0' + (m + 1)).slice(-2);
  }
  return out;
}
function hyper_(url, label) { return url ? '=HYPERLINK("' + String(url).replace(/"/g, '%22') + '","' + label + '")' : ''; }

function buildDashboards_() {
  const ss = ss_(), today = today_(), appId = webAppId_();
  const base = appId ? webBase_(appId) : '';
  const sem = semester_(today), months = semMonths_(sem, today);
  const dow = Number(fmt_(new Date(Date.parse(today + 'T12:00:00+08:00')), 'u')) || 1;
  const wFrom = addDays_(today, 1 - dow), wTo = addDays_(today, 7 - dow), mon = today.slice(0, 7);
  const dashRows = [], summRows = [];
  let nStu = 0;
  const keep = ACTIVE_CLASS_ID;
  classes_().forEach(c => {
    setClassContext_(c.id);
    const cfg = getSettings_(), roster = roster_(), logs = logs_();
    nStu += roster.length;
    // 每天每位學生的出席（同一天多筆以最後一筆為準）；上課日＝出席總表的日期欄＋有紀錄的日期
    const day = {}, dates = {};
    logs.forEach(l => { if (l.date <= today) { (day[l.date] = day[l.date] || {})[l.email] = l.status; dates[l.date] = 1; } });
    try { summaryDates_(sheet_(SH.SUMMARY)).forEach(d => { if (d <= today) dates[d] = 1; }); } catch (e) { /* 沒有出席總表 */ }
    const allDates = Object.keys(dates).sort();
    const inR = (d, a, b) => d >= a && d <= b;
    // 作業與聯絡簿（本學期、今天以前）
    const M = hwMatrix_(), hwCols = [], lbCols = [];
    M.keys.forEach((k, i) => {
      const m = k.match(/^(\d{4}-\d{2}-\d{2})#(.+)$/);
      if (!m || !inR(m[1], sem.from, sem.to) || m[1] > today) return;
      (m[2] === '聯絡簿' ? lbCols : hwCols).push(i);
    });
    const tally = (em, cols) => {
      const r = { '已交': 0, '補交': 0, '自填': 0, '未交': 0 }, v = M.byEmail[em] || [];
      cols.forEach(i => { const st = HW_FROM_MARK[v[i]]; if (st) r[st]++; });
      return r;
    };
    const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 + '%' : '—';
    // 今日概況
    const td = day[today] || {};
    const present = roster.filter(st => td[st.email] === '準時' || td[st.email] === '遲到').length;
    const leave = roster.filter(st => td[st.email] === '請假').length;
    const hwMap = homeworkMap_();
    const due = hwOn_() ? hwInfo_(hwDateBefore_(hwMap, today, false), hwMap, M, roster) : null;
    // 前日作業未交：算「人數」（有任何一項未交的學生算 1 人），不是每份作業各算一次
    const dueMiss = due ? roster.filter(st => due.items.some(it => it.status[st.email] === '未交')).length : '';
    const lbToday = lbOn_() ? lbItem_(today, M, roster) : null;
    const kurl = kioskKeyUrl_(c.id, appId);
    const screen = mode => kurl ? kurl + '&mode=' + mode : (base ? base + '?page=kiosk&class=' + encodeURIComponent(c.id) + '&mode=' + mode : '');
    dashRows.push([c.id, cfg['班級名稱'] || c.name, roster.length, present, roster.length - present - leave, leave,
      dueMiss, lbToday ? lbToday.counts['未交'] : '',
      hyper_(base ? base + '?page=teacher&class=' + encodeURIComponent(c.id) : '', '開啟'),
      hyper_(screen('board'), '開啟'), hyper_(screen('boardroll'), '開啟'), hyper_(screen('roll'), '開啟'),
      hyper_(screen('stats'), '開啟'), hyper_(screen('checkin'), '開啟'), hyper_(screen('qr'), '開啟'),
      hyper_(base ? base + '?class=' + encodeURIComponent(c.id) : '', '開啟')]);
    // 統計彙整：每位學生一列
    roster.forEach(st => {
      const cnt = (a, b) => {
        const ds = allDates.filter(d => inR(d, a, b));
        const p = ds.filter(d => { const x = (day[d] || {})[st.email]; return x === '準時' || x === '遲到'; }).length;
        return { p: p, n: ds.length };
      };
      const w = cnt(wFrom, wTo), mo = cnt(mon + '-01', mon + '-31'), se = cnt(sem.from, sem.to);
      const semDs = allDates.filter(d => inR(d, sem.from, sem.to));
      const by = x => semDs.filter(d => (day[d] || {})[st.email] === x).length;
      const late = by('遲到'), lv = by('請假');
      const hw = tally(st.email, hwCols), lb = tally(st.email, lbCols);
      const hwDone = hw['已交'] + hw['補交'], lbDone = lb['已交'] + lb['補交'];
      summRows.push([cfg['班級名稱'] || c.name, st.seat, st.name,
        w.p + '/' + w.n, mo.p + '/' + mo.n, se.p, se.n, pct(se.p, se.n), late, lv, se.n - se.p - lv]
        .concat(months.map(ym => { const x = cnt(ym + '-01', ym + '-31'); return x.p + '/' + x.n; }))
        .concat([hwCols.length, hw['已交'], hw['補交'], hw['未交'], hw['自填'], pct(hwDone, hwDone + hw['未交']),
                 lbCols.length, lb['已交'] + lb['補交'], lb['未交'], pct(lbDone, lbDone + lb['未交'])]));
    });
  });
  setClassContext_(keep);
  const now = fmt_(new Date(), 'yyyy-MM-dd HH:mm');

  // 儀表板
  const dHead = ['班級代碼', '班級名稱', '學生數', '今日已到', '今日未到', '今日請假', '前日作業未交（人數）', '今日聯絡簿未交',
    '老師後台', '黑板', '黑板＋點名', '點名', '統計看板', '學生點名字打卡', 'QR Code 點名', '學生網址'];
  const dash = writeReport_(ss, DASH_SHEET, '🏫 班級打卡系統儀表板',
    '更新時間 ' + now + '。點「開啟」直接進入各畫面；教室畫面的網址含教室螢幕金鑰，請勿外流。每天早上自動更新，老師後台「統計」分頁可立即更新。',
    dHead, dashRows, [90, 140, 64, 76, 76, 76, 130, 120, 76, 64, 90, 64, 76, 110, 100, 76], [1]);

  // 統計彙整
  const sHead = ['班級', '座號', '姓名', '本週出席', '本月出席', '本學期出席日', '本學期上課日', '出席率', '遲到', '請假', '缺席']
    .concat(months.map(ym => Number(ym.slice(5, 7)) + '月出席'))
    .concat(['作業應交（項）', '已交', '補交', '未交', '自填待確認', '作業繳交率', '聯絡簿應交（天）', '聯絡簿已交', '聯絡簿未交', '聯絡簿繳交率']);
  const summ = writeReport_(ss, SUMM_SHEET, '📊 各班統計彙整・' + sem.name,
    '更新時間 ' + now + '。本週 ' + wFrom.slice(5).replace('-', '/') + '–' + wTo.slice(5).replace('-', '/') + '、本月 ' + Number(mon.slice(5)) + ' 月、本學期 ' +
      sem.from.slice(5).replace('-', '/') + '–' + sem.to.slice(5).replace('-', '/') + '（只算到今天）。「出席」＝準時＋遲到，格式為「出席日／上課日」。作業與聯絡簿只算已登記的項目。',
    sHead, summRows, [110, 52, 80, 76, 76, 92, 92, 70, 52, 52, 52].concat(months.map(() => 70)).concat([100, 52, 52, 52, 86, 86, 110, 86, 86, 96]),
    [2, 4, 5].concat(months.map((m, i) => 12 + i)));
  return { classes: dashRows.length, students: nStu, time: now,
    dashUrl: ss.getUrl() + '#gid=' + dash.getSheetId(), summUrl: ss.getUrl() + '#gid=' + summ.getSheetId() };
}

/** 整張表重寫：第 1 列標題、第 2 列說明、第 4 列欄位名稱、第 5 列起資料。新表放在最前面。 */
function writeReport_(ss, name, title, note, head, rows, widths, textCols) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name, 0);
  sh.clear();
  const w = head.length;
  sh.getRange(1, 1).setValue(title).setFontWeight('bold').setFontSize(16);
  sh.getRange(2, 1).setValue(note).setFontColor('#6b6488');
  sh.getRange(4, 1, 1, w).setValues([head]).setFontWeight('bold').setBackground('#ede9fe').setWrap(true).setVerticalAlignment('middle');
  if (rows.length) {
    // 座號 01、「3/4」這類文字不要被轉成數字或日期（連結欄不能設成文字，否則公式不會生效）
    (textCols || []).forEach(c => sh.getRange(5, c, rows.length, 1).setNumberFormat('@'));
    const rng = sh.getRange(5, 1, rows.length, w);
    rng.setValues(rows);
    rng.setHorizontalAlignment('center');
  }
  sh.setFrozenRows(4);
  (widths || []).forEach((px, i) => { if (i < w) sh.setColumnWidth(i + 1, px); });
  return sh;
}

/* ───────────── 小工具 ───────────── */

/*
 * 單次執行內的快取。Apps Script 每次 google.script.run 都會重新執行全域程式碼，
 * 所以 MEMO_ 只活在這一次請求裡，不會跨請求用到舊資料。
 * 只快取「設定、班級、名單、工作表物件」這類一次請求中會重複讀很多次的東西；
 * 寫入它們的地方都會呼叫 forget_() 清掉。
 */
var MEMO_ = {};
function memo_(key, fn) { if (!(key in MEMO_)) MEMO_[key] = fn(); return MEMO_[key]; }
function forget_(prefix) { Object.keys(MEMO_).forEach(k => { if (!prefix || k.indexOf(prefix) === 0) delete MEMO_[k]; }); }

/**
 * 目前使用的試算表。主系統（綁定在試算表上）就是自己的試算表；
 * 「QR 公開打卡」專案沒有綁定試算表，會在設定檔用 MAIN_SS_ID 指定主試算表。
 */
function ss_() {
  if (typeof MAIN_SS_ID !== 'undefined' && MAIN_SS_ID) return memo_('ss', () => SpreadsheetApp.openById(MAIN_SS_ID));
  const active = SpreadsheetApp.getActive();
  if (active) return active;
  const bound = labSetting_('BOUND_BOOK');
  if (!bound) throw new Error('請先從試算表執行 setup');
  return SpreadsheetApp.openById(bound);
}

function sheet_(name) {
  const scoped = name === SH.CLASSES ? name : (ACTIVE_CLASS_ID === DEFAULT_CLASS_ID ? name : name + '_' + ACTIVE_CLASS_ID);
  const key = 'sheet|' + scoped;
  if (MEMO_[key]) return MEMO_[key];
  const sh = ss_().getSheetByName(scoped);
  if (!sh) throw new Error('找不到工作表「' + scoped + '」，請先在試算表選單按「🏫 打卡系統 → 初始化」');
  return (MEMO_[key] = sh);
}

/** 由下往上刪除多列；連續的列合併成一次 deleteRows，避免一列一次 API 呼叫。 */
function deleteRowsDesc_(sh, rows) {
  if (rows.length && MEMO_['sheet|' + sheetName_(SH.POINTS)] === sh) ptsInvalidate_();   // 積分列被刪：彙總整份重算
  rows = rows.slice().sort((a, b) => b - a);
  let i = 0;
  while (i < rows.length) {
    let start = rows[i], j = i + 1;
    while (j < rows.length && rows[j] === start - 1) { start--; j++; }
    sh.deleteRows(start, rows[i] - start + 1);
    i = j;
  }
}

function classRows_() {
  return memo_('classes', () => {
    const sh = sheet_(SH.CLASSES);
    const lr = sh.getLastRow();
    if (lr < 2) return [];
    return sh.getRange(2, 1, lr - 1, 3).getValues()
      .map(r => ({ id: cellStr_(r[0]), name: cellStr_(r[1]), active: cellStr_(r[2]) !== '否' }))
      .filter(c => c.id && c.name && c.active);
  });
}
function classes_() { return classRows_(); }
function setClassContext_(classId) {
  const id = String(classId || DEFAULT_CLASS_ID).trim();
  if (!/^[A-Z0-9_-]{1,20}$/.test(id) || !classes_().some(c => c.id === id)) throw new Error('找不到指定的班級');
  ACTIVE_CLASS_ID = id;
  return id;
}
function teacherClasses_(email) {
  const owner = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  return classes_().filter(c => email === owner || isTeacher_(email, c.id)).map(c => ({ id: c.id, name: c.name }));
}
function initializeClassSheets_(className, teacherEmail) {
  const ss = ss_();
  ensureSheet_(ss, sheetName_(SH.ROSTER), ['座號', '姓名', '學生信箱'], [1, 2, 3]);
  ensureSheet_(ss, sheetName_(SH.SUMMARY), ['座號', '姓名', '學生信箱'], [1, 2, 3]);
  ensureSheet_(ss, sheetName_(SH.LOG), ['日期', '時間', '座號', '姓名', '學生信箱', '狀態', '方式'], [1, 2, 3]);
  ensureSheet_(ss, sheetName_(SH.POINTS), ['時間戳記', '日期', '座號', '姓名', '學生信箱', '項目', '分數', '操作者'], [1, 2, 3]);
  const bh = ensureSheet_(ss, sheetName_(SH.BEHAVIOR), ['圖示', '項目', '分數']);
  if (bh.getLastRow() < 2) bh.getRange(2, 1, DEFAULT_BEHAVIORS.length, 3).setValues(DEFAULT_BEHAVIORS);
  ensureHwSheets_();
  const settings =ensureSheet_(ss, sheetName_(SH.SETTINGS), ['設定', '值', '說明'], [2]);
  if (settings.getLastRow() < 2) {
    const initial = DEFAULT_SETTINGS.map(r => r.slice());
    initial.forEach(r => { if (r[0] === '班級名稱') r[1] = className; if (r[0] === '老師信箱') r[1] = teacherEmail || ''; });
    settings.getRange(2, 1, initial.length, 3).setValues(initial);
    settings.setColumnWidth(3, 420);
  }
  forget_();
}
function sheetName_(name) { return ACTIVE_CLASS_ID === DEFAULT_CLASS_ID ? name : name + '_' + ACTIVE_CLASS_ID; }
function ensureSheet_(ss, name, headers, textCols) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  (textCols || []).forEach(c => sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@'));
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#ede9fe');
    sh.setFrozenRows(1);
  }
  return sh;
}
/** 讀整張表（不含標題列）：getDataRange 一次呼叫就好，比 getLastRow＋getLastColumn＋getValues 少兩次往返。 */
function rows_(name) {
  const v = sheet_(name).getDataRange().getValues();
  return v.length > 1 ? v.slice(1) : [];
}
function appendRows_(name, rows) {
  if (!rows.length) return;
  const sh = sheet_(name);
  const rng = sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length);
  rng.offset(0, 0, rows.length, Math.min(3, rows[0].length)).setNumberFormat('@');
  rng.setValues(rows);
}
function fmt_(d, p) { return Utilities.formatDate(d, TZ, p); }
function today_() { return fmt_(new Date(), 'yyyy-MM-dd'); }
function normDate_(d) { d = String(d || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today_(); }
function toMin_(s) { const m = String(s).match(/(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; }
function cellStr_(v) { return v instanceof Date ? fmt_(v, 'yyyy-MM-dd') : String(v == null ? '' : v).trim(); }
function dateCell_(v) { return v instanceof Date ? fmt_(v, 'yyyy-MM-dd') : String(v == null ? '' : v).trim(); }
function timeCell_(v) { return v instanceof Date ? fmt_(v, 'HH:mm:ss') : String(v == null ? '' : v).trim(); }
function tsCell_(v) { return v instanceof Date ? fmt_(v, 'yyyy-MM-dd HH:mm:ss') : String(v == null ? '' : v).trim(); }
function padSeat_(s) { s = String(s || '').trim(); if (!/^\d+$/.test(s)) return s; const n = Number(s); return n < 10 ? '0' + n : String(n); }
