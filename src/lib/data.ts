import site from '../data/site.json';
import roomsRaw from '../data/rooms.json';
import worksRaw from '../data/works.json';
import themesRaw from '../data/themes.json';

export type Platform = 'threads' | 'x' | 'other';
export interface Room { room: number; player: string; intro?: string; banner?: string; links?: { label: string; url: string }[] }
export interface Theme { id: number; name: string; banner: string; description?: string; make_start: string; public_start: string; public_end: string; status: 'past' | 'recruit' | 'make' | 'open'; no?: number; recruit_start?: string; room_max?: number | '' }
export interface Work { theme: number; room: number; post: string; title?: string; platform: Platform }

export function platformOf(url: string): Platform {
  const h = new URL(url).hostname.replace(/^www\./, '');
  if (h === 'threads.net' || h === 'threads.com') return 'threads';
  if (h === 'x.com' || h === 'twitter.com') return 'x';
  return 'other';
}

function fail(msg: string): never { throw new Error(`[資料錯誤] ${msg}`); }
// 資料裡的網址會直接變成頁面連結，只接受 https，擋掉 javascript: 這類網址
const isHttps = (u: string) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };

const perPage = site.worksPerPage;
if (!Number.isInteger(perPage) || perPage < 10 || perPage > 25) fail('site.worksPerPage 須為 10 至 25 的整數');

const rooms = roomsRaw as Room[];
const themes = themesRaw as Theme[];
const roomSet = new Set<number>();
for (const r of rooms) {
  if (!Number.isInteger(r.room) || r.room < 1 || r.room > site.roomCount) fail(`房號須為 1 至 ${site.roomCount} 的整數：${JSON.stringify(r.room)}`);
  if (roomSet.has(r.room)) fail(`房號重複：${r.room}`);
  // 空字串代表尚未填寫玩家名稱；欄位本身仍要有
  if (typeof r.player !== 'string') fail(`房號 ${r.room} 缺少 player`);
  for (const l of r.links ?? []) if (!isHttps(l.url)) fail(`房號 ${r.room} 的個人連結須為 https 網址：${l.url}`);
  roomSet.add(r.room);
}
const themeSet = new Set<number>();
for (const t of themes) {
  if (!Number.isInteger(t.id) || t.id < 1) fail(`主題 id 須為正整數：${JSON.stringify(t.id)}`);
  if (themeSet.has(t.id)) fail(`主題 id 重複：${t.id}`);
  if (!['past', 'recruit', 'make', 'open'].includes(t.status)) fail(`主題 ${t.id} 的 status 須為 past／recruit／make／open`);
  if (t.room_max !== undefined && t.room_max !== '' && (!Number.isInteger(t.room_max) || t.room_max < 1 || t.room_max > site.roomCount))
    fail(`主題 ${t.id} 的 room_max 須為 1 至 ${site.roomCount} 的整數，或留空`);
  themeSet.add(t.id);
}
const seen = new Set<string>();
const works: Work[] = (worksRaw as Omit<Work, 'platform'>[]).map((w) => {
  if (!themeSet.has(w.theme)) fail(`作品指向不存在的主題：${w.theme}`);
  if (!roomSet.has(w.room)) fail(`作品指向不存在的房號：${w.room}`);
  const key = `${w.theme}/${w.room}`;
  if (seen.has(key)) fail(`同一期同一房號只能有一筆：${key}`);
  seen.add(key);
  const max = themes.find((t) => t.id === w.theme)!.room_max;
  if (max && w.room > max) fail(`第 ${w.theme} 期的房號上限是 ${max}，作品的房號卻是 ${w.room}`);
  if (!isHttps(w.post)) fail(`post 須為 https 網址：${w.post}`);
  return { ...w, platform: platformOf(w.post) };
}).sort((a, b) => a.room - b.room);

export { site, rooms, themes, works, perPage };
// 房間主圖（選填）：外部圖床網址；開頭為 / 的站內路徑僅供示範資料使用
for (const r of rooms) {
  if (r.banner && !/^(https:\/\/|\/(?!\/))/.test(r.banner)) fail(`房號 ${r.room} 的 banner 須為 https 網址：${r.banner}`);
}
export const roomLabel = (id: number) => `${id} 號室`;
export const roomOf = (id: number) => rooms.find((r) => r.room === id)!;

// 房號依固定區間分組（1–15、16–30…），沒有項目的區間不列出；標題取該組實際的首尾房號
export const roomGroups = <T extends { room: number }>(items: T[]) => {
  const buckets = new Map<number, T[]>();
  for (const r of [...items].sort((a, b) => a.room - b.room)) {
    const i = Math.floor((r.room - 1) / perPage);
    buckets.set(i, [...(buckets.get(i) ?? []), r]);
  }
  return [...buckets.values()].map((list) => {
    const from = list[0].room;
    const to = list[list.length - 1].room;
    return { list, range: from === to ? `${from} 號室` : `${from}–${to} 號室` };
  });
};
export const themeOf = (id: number) => themes.find((t) => t.id === id)!;
// 公開中或已結束的主題才能點進主題頁
export const isPublic = (t: Theme) => t.status === 'open' || t.status === 'past';

// 主題頁的房號區間：從 1 到該期的房號上限，中間沒有作品的區間照樣列出；
// 沒填上限時以最後一件作品的房號為準
export const themeRanges = (theme: Theme) => {
  const list = works.filter((w) => w.theme === theme.id);
  const max = theme.room_max || Math.max(0, ...list.map((w) => w.room));
  return Array.from({ length: Math.ceil(max / perPage) }, (_, i) => {
    const from = i * perPage + 1;
    const to = Math.min(from + perPage - 1, max);
    return { list: list.filter((w) => w.room >= from && w.room <= to), range: from === to ? `${from} 號室` : `${from}–${to} 號室` };
  });
};
export const worksOfTheme = (id: number) => works.filter((w) => w.theme === id);
export const worksOfRoom = (id: number) =>
  works.filter((w) => w.room === id).sort((a, b) => themes.findIndex((t) => t.id === a.theme) - themes.findIndex((t) => t.id === b.theme));
export const themeNoLabel = (no: number) => `第${'一二三四五六七八九十'[no - 1] ?? no}期`;
export const statusLabel = { recruit: ['badge-recruit', '招募中'], make: ['badge-make', '製作中'], open: ['badge-open', '公開中'], past: ['badge-end', '已結束'] } as const;
export const fmtDate = (s: string) => s.slice(0, 10).replace(/-/g, '/');
// 日期未定（空字串）時回傳空字串，避免畫面只剩「～」
export const fmtRange = (a: string, b: string) => (a && b ? `${fmtDate(a)} ～ ${fmtDate(b)}` : '');

const banners = import.meta.glob<{ default: ImageMetadata }>('../assets/banners/*', { eager: true });
export const bannerOf = (t: Theme) => banners[`../assets/banners/${t.banner}`]?.default ?? fail(`找不到主題 banner：${t.banner}`);
// 主題主視覺固定 1920×960，建置時一次檢查所有主題
for (const t of themes) {
  const { width, height } = bannerOf(t);
  if (width !== 1920 || height !== 960) fail(`主題 ${t.id} 的主視覺須為 1920×960，目前是 ${width}×${height}`);
}
