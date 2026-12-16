import site from '../data/site.json';
import roomsRaw from '../data/rooms.json';
import worksRaw from '../data/works.json';
import themesRaw from '../data/themes.json';

export type Platform = 'threads' | 'x' | 'other';
export interface Room { room: string; player: string; intro?: string; banner?: string; links?: { label: string; url: string }[] }
export interface Theme { id: string; name: string; banner: string; description?: string; make_start: string; public_start: string; public_end: string; status: 'past' | 'recruit' | 'make' | 'open'; no?: number; recruit_start?: string }
export interface Work { theme: string; room: string; post: string; title?: string; platform: Platform }

export function platformOf(url: string): Platform {
  const h = new URL(url).hostname.replace(/^www\./, '');
  if (h === 'threads.net' || h === 'threads.com') return 'threads';
  if (h === 'x.com' || h === 'twitter.com') return 'x';
  return 'other';
}

function fail(msg: string): never { throw new Error(`[資料錯誤] ${msg}`); }

const perPage = site.worksPerPage;
if (!Number.isInteger(perPage) || perPage < 10 || perPage > 25) fail('site.worksPerPage 須為 10 至 25 的整數');

const rooms = roomsRaw as Room[];
const themes = themesRaw as Theme[];
const roomSet = new Set<string>();
for (const r of rooms) {
  if (!/^\d{3}$/.test(r.room)) fail(`房號格式錯誤：${r.room}`);
  if (roomSet.has(r.room)) fail(`房號重複：${r.room}`);
  if (!r.player) fail(`房號 ${r.room} 缺少 player`);
  roomSet.add(r.room);
}
const themeSet = new Set<string>();
for (const t of themes) {
  if (themeSet.has(t.id)) fail(`主題 id 重複：${t.id}`);
  if (!['past', 'recruit', 'make', 'open'].includes(t.status)) fail(`主題 ${t.id} 的 status 須為 past／recruit／make／open`);
  themeSet.add(t.id);
}
const seen = new Set<string>();
const works: Work[] = (worksRaw as Omit<Work, 'platform'>[]).map((w) => {
  if (!themeSet.has(w.theme)) fail(`作品指向不存在的主題：${w.theme}`);
  if (!roomSet.has(w.room)) fail(`作品指向不存在的房號：${w.room}`);
  const key = `${w.theme}/${w.room}`;
  if (seen.has(key)) fail(`同一期同一房號只能有一筆：${key}`);
  seen.add(key);
  let platform: Platform;
  try { platform = platformOf(w.post); } catch { fail(`post 不是有效網址：${w.post}`); }
  return { ...w, platform };
}).sort((a, b) => a.room.localeCompare(b.room));

export { site, rooms, themes, works, perPage };
// 房間主圖（選填）：外部圖床網址；開頭為 / 的站內路徑僅供示範資料使用
for (const r of rooms) {
  if (r.banner && !/^(https:\/\/|\/(?!\/))/.test(r.banner)) fail(`房號 ${r.room} 的 banner 須為 https 網址：${r.banner}`);
}
// 畫面顯示用：資料與網址維持三位數（"001"），顯示時去掉前面的 0
export const roomLabel = (id: string) => `${Number(id)} 號室`;
export const roomOf = (id: string) => rooms.find((r) => r.room === id)!;
export const themeOf = (id: string) => themes.find((t) => t.id === id)!;
export const worksOfTheme = (id: string) => works.filter((w) => w.theme === id);
export const worksOfRoom = (id: string) =>
  works.filter((w) => w.room === id).sort((a, b) => themes.findIndex((t) => t.id === a.theme) - themes.findIndex((t) => t.id === b.theme));
export const themeNoLabel = (no: number) => `第${'一二三四五六七八九十'[no - 1] ?? no}期`;
export const statusLabel = { recruit: ['badge-recruit', '招募中'], make: ['badge-make', '製作中'], open: ['badge-open', '公開中'], past: ['badge-end', '已結束'] } as const;
export const fmtDate = (s: string) => s.slice(0, 10).replace(/-/g, '/');

const banners = import.meta.glob<{ default: ImageMetadata }>('../assets/banners/*', { eager: true });
export const bannerOf = (t: Theme) => banners[`../assets/banners/${t.banner}`]?.default ?? fail(`找不到主題 banner：${t.banner}`);
// 主題主視覺固定 1920×960，建置時一次檢查所有主題
for (const t of themes) {
  const { width, height } = bannerOf(t);
  if (width !== 1920 || height !== 960) fail(`主題 ${t.id} 的主視覺須為 1920×960，目前是 ${width}×${height}`);
}
