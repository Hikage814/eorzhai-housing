import site from '../data/site.json';
import realRooms from '../data/rooms.json';
import realWorks from '../data/works.json';
import realThemes from '../data/themes.json';
import demoRooms from '../data/demo/rooms.json';
import demoWorks from '../data/demo/works.json';
import demoThemes from '../data/demo/themes.json';

// 示範資料：設定環境變數 DEMO=1 時，整組換成 src/data/demo/ 的假資料（不和正式資料混在一起）。
// 正式資料檔永遠不放假資料；正式站（Vercel production）開了 DEMO 會直接建置失敗。
export const demo = process.env.DEMO === '1';
if (demo && process.env.VERCEL_ENV === 'production') throw new Error('[資料錯誤] 正式站不可以開啟 DEMO');
const roomsRaw = demo ? demoRooms : realRooms;
const worksRaw = demo ? demoWorks : realWorks;
const themesRaw = demo ? demoThemes : realThemes;

export type Platform = 'threads' | 'x' | 'other';
export interface Room { room: number; banner?: string; vacant?: boolean }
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
  if (r.vacant !== undefined && typeof r.vacant !== 'boolean') fail(`房號 ${r.room} 的 vacant 須為 true／false`);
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
// 房間主圖（選填）：Drive 圖片的分享連結或外部圖床網址，不存進專案；開頭為 / 的站內路徑僅供示範資料使用
for (const r of rooms) {
  if (r.banner && !/^(https:\/\/|\/(?!\/))/.test(r.banner)) fail(`房號 ${r.room} 的 banner 須為 https 網址：${r.banner}`);
}
// Drive 分享連結打開的是預覽網頁，換成 Google 直接供圖的網址（寬 1920、壓縮成 JPG）。
// 空房不顯示主圖，避免留著前任房主的圖
export const roomBannerOf = (r: Room) => {
  if (r.vacant || !r.banner) return undefined;
  const id = r.banner.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/)?.[1];
  return id ? `https://lh3.googleusercontent.com/d/${id}=w1920-rj-l80` : r.banner;
};
export const roomLabel = (id: number) => `${id} 號室`;
export const roomOf = (id: number) => rooms.find((r) => r.room === id)!;

// 房間列表：固定每 15 間一組，對應遊戲內的一頁，不足的房號也補滿（不超過 roomCount）。
// 只列到最後一間「有人入住或有公開作品」的房間所在的那組
// lived：入住中；past：空房，有公開過的作品；empty：空房，沒有作品或從未入住
export const roomSlots = () => {
  const stateOf = (n: number) => {
    const r = rooms.find((x) => x.room === n);
    if (r && !r.vacant) return 'lived' as const;
    return worksOfRoom(n).some((w) => isPublic(themeOf(w.theme))) ? 'past' as const : 'empty' as const;
  };
  const last = Math.max(0, ...rooms.filter((r) => stateOf(r.room) !== 'empty').map((r) => r.room));
  return Array.from({ length: Math.ceil(last / perPage) }, (_, i) => {
    const from = i * perPage + 1;
    const to = Math.min(from + perPage - 1, site.roomCount);
    return { range: `${from}–${to} 號室`, list: Array.from({ length: to - from + 1 }, (_, k) => ({ room: from + k, state: stateOf(from + k) })) };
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
