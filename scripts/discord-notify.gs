/**
 * 實況主預約參觀 → Discord 通知
 * 放在「表單回覆試算表」的 Apps Script（擴充功能 → Apps Script）
 *
 * Webhook 網址與身分組 ID 不要寫在程式裡：
 * 專案設定（齒輪）→ 指令碼屬性 → 新增下列兩項
 *   DISCORD_WEBHOOK = 你的 Webhook 網址
 *   DISCORD_ROLE_ID = 要 @ 的身分組 ID（Discord 開啟開發者模式後，右鍵身分組 →「複製身分組 ID」）
 */

// ===== 設定區 =====

// 表單題目名稱（必須和 Google 表單上的題目文字完全一樣）
const Q = {
  name:    '實況主名稱',
  channel: '頻道網址',
  date:    '預約日期',
  time:    '預約時段',
  rooms:   '想參觀的房間',
  note:    '備註',
};

// 每次預約都會 @ 這個身分組，ID 從指令碼屬性讀取（見檔案開頭說明）
const ROLE_ID = (PropertiesService.getScriptProperties().getProperty('DISCORD_ROLE_ID') || '').trim();

// ===== 一次性建置：建立表單 =====

const FORM_TITLE = '艾歐宅亞 實況參觀預約';
const FORM_DESCRIPTION =
  '填寫內容會轉發到艾歐宅亞厝邊的 Discord 頻道，供厝邊觀賞直播。\n' +
  '敬請提早 24 小時告知。';

/**
 * 在編輯器選這個函式按「執行」，只需要一次：
 * 建立表單 → 回覆寫入這個試算表 → 設定「提交表單時」觸發條件
 */
function setupForm() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('請從試算表的「擴充功能 → Apps Script」開啟後再執行');

  const props = PropertiesService.getScriptProperties();
  const oldId = props.getProperty('FORM_ID');
  if (oldId) {
    throw new Error('已經建過表單：' + FormApp.openById(oldId).getEditUrl() +
      '\n要重建的話，先刪除指令碼屬性 FORM_ID 並解除舊表單的試算表連結');
  }

  if (!ROLE_ID) throw new Error('請先設定指令碼屬性 DISCORD_ROLE_ID（住戶身分組 ID）');
  ss.setSpreadsheetLocale('zh_TW');
  ss.setSpreadsheetTimeZone('Asia/Taipei');

  const form = FormApp.create(FORM_TITLE);
  props.setProperty('FORM_ID', form.getId());
  form.setDescription(FORM_DESCRIPTION);
  form.setCollectEmail(false);

  form.addTextItem().setTitle(Q.name).setRequired(true);
  form.addTextItem()
    .setTitle(Q.channel)
    .setHelpText('Twitch、YouTube 等頻道網址，以 https:// 開頭')
    .setValidation(FormApp.createTextValidation().requireTextIsUrl().build())
    .setRequired(true);
  form.addDateItem().setTitle(Q.date).setHelpText('請提早 24 小時告知').setRequired(true);
  form.addTextItem()
    .setTitle(Q.time)
    .setHelpText('台灣時間，例：21:00～22:00')
    .setRequired(true);
  form.addTextItem().setTitle(Q.rooms).setHelpText('自由填寫，例：1號室、5號室');
  form.addParagraphTextItem().setTitle(Q.note);

  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  ScriptApp.newTrigger('onFormSubmit').forSpreadsheet(ss).onFormSubmit().create();
  if (form.supportsAdvancedResponderPermissions()) form.setPublished(true);

  console.log('填寫網址（貼到網站）：' + form.getPublishedUrl());
  console.log('編輯網址（管理員用）：' + form.getEditUrl());
}

// ===== 主程式 =====

function onFormSubmit(e) {
  const v = e.namedValues || {};
  const get = (k) => ((v[k] && v[k][0]) || '').toString().trim();

  const channel = get(Q.channel);
  // 填表內容一律跳脫，避免用 [文字](網址) 偽裝連結
  // 格式正確的網址保留原樣才能點擊；含空白或括號等字元的一律當一般文字
  const isUrl = /^https?:\/\/[^\s\[\]()<>]+$/i.test(channel);
  const name = clip(esc(get(Q.name)) || '（未填名稱）', 200);
  const date = fmtDate(get(Q.date));
  const time = esc(get(Q.time)) || '—';
  const rooms = esc(get(Q.rooms));
  const note = get(Q.note);

  // 主要資訊集中在內文，一眼看完「誰、哪天、幾點」
  const lines = [
    `## 🗓️ ${clip(date, 100)}`, // 不用 📅：Discord 的圖案上印著「JUL 17」，容易和預約日期混淆
    `## 🕘 ${clip(time, 100)}`,
    rooms ? `🏠 **參觀房間**　${clip(rooms, 500)}` : '',
    isUrl ? `📺 **直播頻道**　[前往觀看](${channel})` : (channel ? `📺 **直播頻道**　${clip(esc(channel), 500)}` : ''),
  ].filter(Boolean);
  if (note) lines.push('', '>>> ' + clip(esc(note), 1000));

  const embed = {
    author: { name: '實況參觀預約' },
    title: `🎥 ${name}`,
    description: lines.join('\n'),
    color: 0x4fc2b0, // 網站主色：以太綠
    footer: { text: '艾歐宅亞 Eorzhai Housing Project' },
    timestamp: new Date().toISOString(),
  };
  if (isUrl) embed.url = channel; // 網址格式不對會讓 Discord 拒收，所以先檢查

  const payload = {
    content: ['📢 有實況主預約參觀，歡迎來看直播！', ROLE_ID ? `<@&${ROLE_ID}>` : ''].join(' ').trim(),
    embeds: [embed],
    // 只允許 @ 住戶身分組；填表者在欄位裡寫 @everyone 也不會真的通知所有人
    allowed_mentions: { parse: [], roles: ROLE_ID ? [ROLE_ID] : [] },
  };

  const url = PropertiesService.getScriptProperties().getProperty('DISCORD_WEBHOOK');
  if (!url) throw new Error('尚未設定指令碼屬性 DISCORD_WEBHOOK');

  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) {
    // 丟出錯誤，執行項目才會標成失敗，Google 也會寄信通知觸發條件的擁有者
    throw new Error('Discord 回應錯誤：' + res.getResponseCode() + ' ' + res.getContentText());
  }
}

// 跳脫方括號（與反斜線），[文字](網址) 就不會變成偽裝連結；其他字元不動，避免弄壞內文裡的網址
function esc(s) {
  return s.replace(/[\\\[\]]/g, '\\$&');
}

// 「2026/12/20」→「2026/12/20（日）」；格式不符就原樣顯示
function fmtDate(s) {
  const m = s.match(/^(\d{4})[\/\-年](\d{1,2})[\/\-月](\d{1,2})/);
  if (!m) return esc(s) || '—';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return `${m[1]}/${+m[2]}/${+m[3]}（${'日一二三四五六'[d.getDay()]}）`;
}

function clip(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/** 手動測試用：在編輯器選這個函式按「執行」，Discord 應該會收到一則假通知 */
function testNotify() {
  onFormSubmit({
    namedValues: {
      [Q.name]: ['測試實況主'],
      [Q.channel]: ['https://www.twitch.tv/example'],
      [Q.date]: ['2026/12/20'],
      [Q.time]: ['21:00～22:00'],
      [Q.rooms]: ['1號室、2號室'],
      [Q.note]: ['這是測試訊息'],
    },
  });
}
