// 把 src/data/ 轉成可以貼進試算表的文字檔，用於第一次填資料，或試算表遺失後重建。
// 執行：node scripts/export-sheet.mjs，輸出在 private/sheet/（不進版控）
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const read = async (name) => JSON.parse(await readFile(new URL(`../src/data/${name}`, import.meta.url), 'utf8'));
const STATUS = { recruit: '招募中', make: '製作中', open: '公開中', past: '已結束' };

// 欄位順序要和 sheet-publish.gs 的 TABS 一致
const tabs = {
  主題: (await read('themes.json')).map((t) => [t.id, t.name, t.no, t.banner, t.description,
    t.recruit_start, t.make_start, t.public_start, t.public_end, STATUS[t.status], t.room_max]),
  // 網站資料沒有房主名字：入住中的填「待補」（留空會被當成空房），貼進試算表後再改成實際名字
  房間: (await read('rooms.json')).map((r) => [r.room, r.banner, r.vacant ? '' : '待補']),
  作品: (await read('works.json')).map((w) => [w.theme, w.room, w.post, w.title]),
};

const dir = new URL('../private/sheet/', import.meta.url);
await mkdir(dir, { recursive: true });
const cell = (v) => {
  const s = String(v ?? '');
  return /[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
for (const [name, rows] of Object.entries(tabs)) {
  await writeFile(new URL(`${name}.tsv`, dir), rows.map((r) => r.map(cell).join('\t')).join('\n'));
  console.log(`private/sheet/${name}.tsv：${rows.length} 列`);
}
