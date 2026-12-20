/**
 * 試算表 → 網站資料發布
 * 放在「網站資料試算表」的 Apps Script（和實況預約回覆分開）
 * 部署步驟見 scripts/sheet-setup.md
 *
 * GitHub token 不要寫在程式裡：
 * 專案設定（齒輪）→ 指令碼屬性 → 新增 GITHUB_TOKEN
 */

const REPO = 'Hikage814/eorzhai-housing';
const WORKFLOW = 'publish.yml';
const API = 'https://api.github.com/repos/' + REPO + '/actions/workflows/' + WORKFLOW;
const DEFAULT_BANNER = 'voting.webp'; // src/assets/banners/ 裡的檔案
const ROOM_COUNT = 512; // 要和 src/data/site.json 的 roomCount 一致
const DRIVE_FILE = /^https:\/\/drive\.google\.com\/(file\/d\/|open\?id=)[\w-]{20,}/; // Drive 圖片檔的分享連結

// 分頁與欄位。欄位順序要和 scripts/export-sheet.mjs 一致
const TABS = {
  主題: ['編號', '名稱', '期數', '主視覺網址', '一句話介紹', '籌備開始', '製作開始', '公開開始', '公開結束', '狀態', '房號上限'],
  房間: ['房號', '房間主圖網址', '目前房主'], // 目前房主留空＝空房；名字不會發布
  作品: ['主題編號', '房號', '貼文網址', '作品名'],
};
const STATUS = { 招募中: 'recruit', 製作中: 'make', 公開中: 'open', 已結束: 'past' };
const DATE_COLUMNS = ['籌備開始', '製作開始', '公開開始', '公開結束'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('網站')
    .addItem('發布到網站', 'publish')
    .addItem('查看上次發布結果', 'showLastRun')
    .addToUi();
}

/** 在編輯器執行一次：建立分頁、欄位名稱、下拉選單與日期格式。不會清掉已填的資料 */
function setupSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetLocale('zh_TW');
  ss.setSpreadsheetTimeZone('Asia/Taipei');
  Object.keys(TABS).forEach(function (name) {
    const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    const headers = TABS[name];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    headers.forEach(function (h, i) {
      const body = sheet.getRange(2, i + 1, sheet.getMaxRows() - 1, 1);
      if (DATE_COLUMNS.indexOf(h) >= 0) body.setNumberFormat('yyyy-mm-dd');
      if (h === '狀態') {
        body.setDataValidation(SpreadsheetApp.newDataValidation()
          .requireValueInList(Object.keys(STATUS), true).setAllowInvalid(false).build());
      }
    });
  });
}

function publish() {
  const ui = SpreadsheetApp.getUi();
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(1000)) return ui.alert('有人正在發布，請稍後再試。');
  try {
    const result = collect();
    if (result.errors.length) {
      return ui.alert('資料有問題，沒有發布', result.errors.slice(0, 15).join('\n'), ui.ButtonSet.OK);
    }
    const d = result.data;
    const summary = '主題 ' + d.themes.length + '、房間 ' + d.rooms.length + '（空房 ' + d.rooms.filter(function (r) { return r.vacant; }).length + '）、作品 ' + d.works.length;
    if (ui.alert('發布到網站？', summary, ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;

    saveSnapshot(JSON.stringify(d));
    github(API + '/dispatches', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ ref: 'main' }) });
    ui.alert('已送出', '約幾分鐘後上線。稍後請用「網站 → 查看上次發布結果」確認成功。', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('發布失敗', e.message, ui.ButtonSet.OK);
  } finally {
    lock.releaseLock();
  }
}

function showLastRun() {
  const ui = SpreadsheetApp.getUi();
  try {
    const run = JSON.parse(github(API + '/runs?per_page=1', { method: 'get' })).workflow_runs[0];
    if (!run) return ui.alert('還沒有發布紀錄。');
    const time = Utilities.formatDate(new Date(run.created_at), 'Asia/Taipei', 'MM/dd HH:mm');
    const state = run.status !== 'completed' ? '進行中，請稍後再查'
      : run.conclusion === 'success' ? '成功（網站部署可能還要一兩分鐘）'
      : '失敗，網站維持原狀。請通知網站管理者查看 GitHub Actions';
    ui.alert(time + ' 的發布：' + state);
  } catch (e) {
    ui.alert('查詢失敗', e.message, ui.ButtonSet.OK);
  }
}

/** GitHub Actions 來這裡拿資料。只回傳最後一次按「發布」時的內容，不是編輯中的內容 */
function doGet() {
  return ContentService.createTextOutput(loadSnapshot() || JSON.stringify({ error: '還沒有發布過資料' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// 指令碼屬性單一值上限 9KB，資料分段存放
function saveSnapshot(text) {
  const props = PropertiesService.getScriptProperties();
  const chunks = {};
  let n = 0;
  for (let i = 0; i < text.length; i += 2500) chunks['SNAPSHOT_' + n++] = text.slice(i, i + 2500);
  chunks.SNAPSHOT_COUNT = String(n);
  props.setProperties(chunks);
}

function loadSnapshot() {
  const all = PropertiesService.getScriptProperties().getProperties();
  let text = '';
  for (let i = 0; i < Number(all.SNAPSHOT_COUNT || 0); i++) text += all['SNAPSHOT_' + i];
  return text;
}

function github(url, options) {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('尚未設定指令碼屬性 GITHUB_TOKEN');
  options.headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
  options.muteHttpExceptions = true;
  const res = UrlFetchApp.fetch(url, options);
  const code = res.getResponseCode();
  if (code >= 300) throw new Error('GitHub 回應錯誤：' + code + (code === 401 ? '（token 可能過期）' : ''));
  return res.getContentText();
}

/** 讀分頁成物件陣列，key 是欄位名稱；整列空白略過 */
function readTab(name, errors) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(name);
  if (!sheet) { errors.push('找不到分頁「' + name + '」'); return []; }
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(function (h) { return String(h).trim(); });
  const missing = TABS[name].filter(function (h) { return headers.indexOf(h) < 0; });
  if (missing.length) { errors.push('分頁「' + name + '」缺少欄位：' + missing.join('、')); return []; }
  const rows = [];
  values.slice(1).forEach(function (row, i) {
    const o = { at: name + ' 第 ' + (i + 2) + ' 列' };
    let filled = false;
    TABS[name].forEach(function (h) {
      let v = row[headers.indexOf(h)];
      if (v instanceof Date) v = Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
      if (typeof v === 'string') v = v.trim();
      if (v !== '') filled = true;
      o[h] = v;
    });
    if (filled) rows.push(o);
  });
  return rows;
}

/** 收集並檢查資料。規則和 src/lib/data.ts 一致，讓錯誤在試算表就看得到 */
function collect() {
  const errors = [];
  const check = function (ok, at, msg) { if (!ok) errors.push(at + '：' + msg); };
  const isInt = function (v, max) { return typeof v === 'number' && Number.isInteger(v) && v >= 1 && (!max || v <= max); };
  const isHttps = function (v) { return /^https:\/\/\S+$/.test(v); };
  const isDate = function (v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  };
  const dateOrEmpty = function (row, h) { check(row[h] === '' || isDate(row[h]), row.at, h + '請填 YYYY-MM-DD 或留空'); };

  const themeMax = {};
  const themes = readTab('主題', errors).map(function (r) {
    const id = r['編號'];
    check(isInt(id), r.at, '編號須為正整數');
    check(!(id in themeMax), r.at, '編號重複');
    themeMax[id] = r['房號上限'];
    check(r['名稱'] !== '', r.at, '缺少名稱');
    const banner = String(r['主視覺網址']) || DEFAULT_BANNER; // 沒填就用預設圖
    check(/^[\w-]+\.(webp|png|jpe?g)$/i.test(banner) || DRIVE_FILE.test(banner),
      r.at, '主視覺請貼 Drive 圖片檔的連結（不是資料夾連結），或填現有檔名');
    check(r['期數'] === '' || isInt(r['期數']), r.at, '期數須為正整數或留空');
    check(r['房號上限'] === '' || isInt(r['房號上限'], ROOM_COUNT), r.at, '房號上限須為 1 至 ' + ROOM_COUNT + ' 或留空');
    check(r['狀態'] in STATUS, r.at, '請選擇狀態');
    ['籌備開始', '製作開始', '公開開始', '公開結束'].forEach(function (h) { dateOrEmpty(r, h); });
    const t = { id: id, name: String(r['名稱']) };
    if (r['期數'] !== '') t.no = r['期數'];
    t.banner = banner;
    if (r['一句話介紹'] !== '') t.description = String(r['一句話介紹']);
    if (r['籌備開始'] !== '') t.recruit_start = r['籌備開始'];
    t.make_start = r['製作開始'];
    t.public_start = r['公開開始'];
    t.public_end = r['公開結束'];
    t.status = STATUS[r['狀態']];
    t.room_max = r['房號上限'];
    return t;
  });

  const roomSet = {};
  const rooms = readTab('房間', errors).map(function (r) {
    const room = r['房號'];
    check(isInt(room, ROOM_COUNT), r.at, '房號須為 1 至 ' + ROOM_COUNT + ' 的整數');
    check(!roomSet[room], r.at, '房號重複');
    roomSet[room] = true;
    const banner = String(r['房間主圖網址']);
    const isDrive = /^https:\/\/(drive|docs)\.google\.com\//.test(banner);
    check(banner === '' || (isDrive ? DRIVE_FILE.test(banner) : isHttps(banner)),
      r.at, '房間主圖請貼 Drive 圖片檔的連結（不是資料夾連結），或 https:// 圖片網址');
    // 只送出是不是空房，不送房主名字；空房不送主圖
    if (r['目前房主'] === '') return { room: room, vacant: true };
    return banner === '' ? { room: room } : { room: room, banner: banner };
  });

  const seen = {};
  const works = readTab('作品', errors).map(function (r) {
    const theme = r['主題編號'];
    const room = r['房號'];
    check(theme in themeMax, r.at, '沒有這個主題編號');
    check(roomSet[room], r.at, '房號不在「房間」分頁');
    check(!seen[theme + '/' + room], r.at, '同一期同一房號只能有一筆');
    seen[theme + '/' + room] = true;
    check(!themeMax[theme] || room <= themeMax[theme], r.at, '房號超過這一期的房號上限');
    check(isHttps(r['貼文網址']), r.at, '貼文網址須以 https:// 開頭');
    const w = { theme: theme, room: room, post: r['貼文網址'] };
    if (r['作品名'] !== '') w.title = String(r['作品名']);
    return w;
  });

  if (!themes.length) errors.push('「主題」分頁沒有資料');
  if (!rooms.length) errors.push('「房間」分頁沒有資料');

  return { errors: errors, data: { themes: themes, rooms: rooms, works: works } };
}
