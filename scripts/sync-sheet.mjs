// 把試算表發布出來的資料寫進 src/data/。由 .github/workflows/publish.yml 執行。
// 環境變數 SHEET_API_URL：Apps Script 網頁應用程式網址（見 scripts/sheet-setup.md）
// 欄位內容的檢查交給 src/lib/data.ts（npm run build）。
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const fail = (msg) => { console.error(`[同步失敗] ${msg}`); process.exit(1); };

const url = process.env.SHEET_API_URL;
if (!url) fail('沒有設定 SHEET_API_URL');

// 錯誤訊息不要帶出網址
const res = await fetch(url).catch(() => fail('連不上試算表的網頁應用程式'));
if (!res.ok) fail(`試算表回應 HTTP ${res.status}`);
const data = await res.json().catch(() => fail('回應不是 JSON，請確認網頁應用程式的存取權是「所有人」'));
if (data.error) fail(data.error);

for (const key of ['themes', 'rooms', 'works']) {
  if (!Array.isArray(data[key])) fail(`回應缺少 ${key}`);
}
// 空的主題或房間多半是讀錯了，不要用它蓋掉現有資料
if (!data.themes.length || !data.rooms.length) fail('主題或房間是空的');

// 主視覺填 Drive 連結的話，下載後置中裁切成 1920×960 的 WebP 存進專案，並改成站內檔名。
// repo 和 Actions 紀錄是公開的：連結與檔案 ID 不可以寫進檔案或訊息。
const banners = new URL('../src/assets/banners/', import.meta.url);
const WIDTH = 1920;
const HEIGHT = 960;
const MAX_CROP = 0.25; // 最多裁掉四分之一（16:9、16:10 可以，4:3 不行），再多就請人自己裁
// 記下各期連結的雜湊值（反推不出檔案 ID），連結沒變就沿用已下載的圖
const sourcesFile = new URL('../src/data/banner-sources.json', import.meta.url);
const previous = await readFile(sourcesFile, 'utf8').then(JSON.parse).catch(() => ({}));
const sources = {};
for (const t of data.themes) {
  if (!String(t.banner).startsWith('https://')) continue;
  const label = `第 ${Number(t.id)} 期主視覺`;
  const id = t.banner.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/)?.[1];
  if (!id) fail(`${label}不是 Drive 的檔案連結`);
  const hash = createHash('sha256').update(id).digest('hex');
  sources[t.id] = hash;
  t.banner = `theme-${Number(t.id)}.webp`;
  if (previous[t.id] === hash && (await readdir(banners)).includes(t.banner)) continue;
  const file = await fetch(`https://drive.google.com/uc?export=download&id=${id}`)
    .then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null))
    .catch(() => null);
  if (file?.length > 10 * 1024 * 1024) fail(`${label}超過 10MB`);
  const meta = file && await sharp(file).metadata().catch(() => null);
  if (!['jpeg', 'png', 'webp'].includes(meta?.format)) fail(`${label}下載不到圖片，請確認是 JPG、PNG 或 WebP，且知道連結的人可以檢視`);
  // autoOrient：手機照片的方向記在檔案資訊裡，以轉正後的尺寸為準
  const { width, height } = meta.autoOrient;
  if (width < WIDTH || height < HEIGHT) fail(`${label}太小（${width}×${height}），至少要 ${WIDTH}×${HEIGHT}`);
  const ratio = (width / height) / (WIDTH / HEIGHT);
  if (1 - Math.min(ratio, 1 / ratio) > MAX_CROP) fail(`${label}的比例（${width}×${height}）和 2:1 差太多，請先自行裁切`);
  await sharp(file).autoOrient().resize(WIDTH, HEIGHT, { fit: 'cover' }).webp({ quality: 90 })
    .toFile(fileURLToPath(new URL(t.banner, banners)));
}
await writeFile(sourcesFile, JSON.stringify(sources, null, 2) + '\n');

const block = (list) => JSON.stringify(list, null, 2) + '\n';
const lines = (list) => (list.length
  ? `[\n${list.map((o) => `  { ${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`).join(',\n')}\n]\n`
  : '[]\n');

const files = {
  'themes.json': block(data.themes),
  'rooms.json': lines(data.rooms),
  'works.json': lines(data.works),
};
for (const [name, text] of Object.entries(files)) {
  await writeFile(new URL(`../src/data/${name}`, import.meta.url), text);
}
console.log(`主題 ${data.themes.length}、房間 ${data.rooms.length}、作品 ${data.works.length}`);
