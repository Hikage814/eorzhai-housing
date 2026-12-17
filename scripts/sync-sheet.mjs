// 把試算表發布出來的資料寫進 src/data/。由 .github/workflows/publish.yml 執行。
// 環境變數 SHEET_API_URL：Apps Script 網頁應用程式網址（見 scripts/sheet-setup.md）
// 欄位內容的檢查交給 src/lib/data.ts（npm run build）。
import { readdir, rm, writeFile } from 'node:fs/promises';

const fail = (msg) => { console.error(`[同步失敗] ${msg}`); process.exit(1); };

const url = process.env.SHEET_API_URL;
if (!url) fail('沒有設定 SHEET_API_URL');

// 錯誤訊息不要帶出網址
const res = await fetch(url).catch(() => fail('連不上試算表的網頁應用程式'));
if (!res.ok) fail(`試算表回應 HTTP ${res.status}`);
const data = await res.json().catch(() => fail('回應不是 JSON，請確認網頁應用程式的存取權是「所有人」'));
if (data.error) fail(data.error);

for (const key of ['themes', 'rooms', 'works', 'rulesLog']) {
  if (!Array.isArray(data[key])) fail(`回應缺少 ${key}`);
}
// 空的主題或房間多半是讀錯了，不要用它蓋掉現有資料
if (!data.themes.length || !data.rooms.length) fail('主題或房間是空的');

// 主視覺填 Drive 連結的話，下載進專案並改成站內檔名。
// repo 和 Actions 紀錄是公開的：連結與檔案 ID 不可以寫進檔案或訊息。
const banners = new URL('../src/assets/banners/', import.meta.url);
const imageType = (b) => (b.subarray(0, 4).toString('hex') === '89504e47' ? 'png'
  : b.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpg'
    : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : '');
for (const t of data.themes) {
  if (!String(t.banner).startsWith('https://')) continue;
  const label = `第 ${Number(t.id)} 期主視覺`;
  const id = t.banner.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/)?.[1];
  if (!id) fail(`${label}不是 Drive 的檔案連結`);
  const file = await fetch(`https://drive.google.com/uc?export=download&id=${id}`)
    .then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null))
    .catch(() => null);
  const ext = file && imageType(file);
  if (!ext) fail(`${label}下載不到圖片，請確認是 JPG、PNG 或 WebP，且知道連結的人可以檢視`);
  if (file.length > 10 * 1024 * 1024) fail(`${label}超過 10MB`);
  const name = `theme-${Number(t.id)}.${ext}`;
  // 換了格式時移除舊檔
  for (const old of await readdir(banners)) {
    if (old.startsWith(`theme-${Number(t.id)}.`) && old !== name) await rm(new URL(old, banners));
  }
  await writeFile(new URL(name, banners), file);
  t.banner = name;
}

const block = (list) => JSON.stringify(list, null, 2) + '\n';
const lines = (list) => (list.length
  ? `[\n${list.map((o) => `  { ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`).join(',\n')}\n]\n`
  : '[]\n');

const files = {
  'themes.json': block(data.themes),
  'rooms.json': lines(data.rooms),
  'works.json': lines(data.works),
  'rules-log.json': lines(data.rulesLog),
};
for (const [name, text] of Object.entries(files)) {
  await writeFile(new URL(`../src/data/${name}`, import.meta.url), text);
}
console.log(`主題 ${data.themes.length}、房間 ${data.rooms.length}、作品 ${data.works.length}、編修紀錄 ${data.rulesLog.length}`);
