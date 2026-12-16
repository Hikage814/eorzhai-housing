# 管理員更新手冊

管理員只需要改 JSON 與圖片，不必碰前端程式。專案簡介見根目錄 [README](../README.md)；實況預約的 Discord 通知設定放在本機的 `private/notify/`（不進 git）。

## 指令

```powershell
npm install        # 第一次
npm run dev        # 本機預覽 http://localhost:4321
npm run build      # 建置並檢查資料；資料有誤會在這裡失敗
```

> 這台電腦的 Node 由 fnm 管理，PowerShell 要先執行：
> `fnm env --shell powershell | Out-String | Invoke-Expression`

## 資料放哪裡（`src/data/`）

| 檔案 | 內容 |
|---|---|
| `site.json` | 地址、Discord、表單網址、版權字串、每頁作品數 |
| `themes.json` | 各期主題 |
| `rooms.json` | 房號與玩家 ID |
| `works.json` | 作品：某房間在某一期的貼文網址 |

### 更新 `site.json`
- `joinForm`：入居申請表單網址（目前空白）。
- `visitForm`：實況預約表單網址。填入後 `/visit` 會自動內嵌表單，並出現「開新分頁填寫」連結。
- `worksPerPage`：每頁作品數，只能是 10 至 25。

### 新增一期主題
1. 把主題主視覺轉成 WebP，放進 `src/assets/banners/`。
2. 在 `themes.json` 加一筆：

```json
{
  "id": "theme-01",
  "name": "主題名稱",
  "banner": "theme-01.webp",
  "description": "一句話介紹（選填）",
  "make_start": "2027-01-15",
  "reveal": "2027-02-14T20:00:00+08:00",
  "public_end": "2027-04-14",
  "status": "make"
}
```

`id` 會成為網址（`/works/theme-01`），只用英數與連字號。`status` 只能是：

- `make`：製作中
- `open`：公開中
- `past`：已結束

首頁「現在主題」會顯示第一筆 `make`，沒有的話顯示第一筆 `open`。換階段時只要改 `status`。

### 新增房間與作品
1. 新住戶：在 `rooms.json` 加 `{ "room": "012", "player": "玩家 ID" }`。房號是三位數字、不可重複。
   玩家自願公開的連結可加 `"links": [{ "label": "實況頻道", "url": "https://…" }]`。
2. 公開日後，每筆作品在 `works.json` 加一筆：

```json
{ "theme": "theme-01", "room": "012", "post": "https://x.com/…/status/…", "title": "作品名（選填）", "tags": ["室內", "庭院"] }
```

- 每個房號每一期只能有一筆；重複會建置失敗。
- `post` 是玩家自己發布的貼文網址。Threads 與 X 會提供內嵌預覽，其他平台只顯示連結。
- 當期沒參與的房號不用補空缺，頁面會自動接續排列。
- 網站不存放玩家作品圖片。

建置時若 `theme` 或 `room` 對不上，或網址無效，`npm run build` 會直接報錯並指出哪一筆。

## 更新流程

1. 改 JSON 或放入圖片。
2. `npm run dev` 預覽，確認畫面。
3. `npm run build` 確認沒有錯誤。
4. push 到主分支，Vercel 會自動部署。

## 目前仍是假資料／佔位

- `rooms.json`、`works.json`、`themes.json` 是示範用假資料（主題名稱含「假資料」），上線前要換成正式資料。
- `src/assets/hero-sample.webp` 與 `src/assets/banners/demo-*.webp` 都是參考截圖，不是正式素材。換上正式截圖後，要重調首頁 Hero 三個菱形的裁切（`src/styles/home.css` 的 `.trio .a/.b/.c` 的 `--p`、`--z`），並確認標題疊圖仍清楚可讀。
- `site.json` 的 `joinForm`、`visitForm` 尚未填。
- 規範頁的「部隊儲物櫃」規則、首頁 FAQ 的正式內容尚待補。

## 連結失效

外部貼文可能被刪除或帳號改名。目前沒有自動檢查，作品頁一律保留「前往貼文」連結；請定期（例如每期公開前）抽查貼文是否還能開啟。是否在建置時自動檢查連結，尚待決定。

## 結構

```
src/
├─ pages/       index、works、rooms、visit、rules
├─ layouts/     Base（導覽＋頁尾）
├─ components/  Nav、Footer、WorkCard、EmbedScript、Visiting
├─ lib/data.ts  讀取並驗證 JSON
├─ data/        上面四個 JSON
├─ assets/      會被處理成 WebP 的圖片
└─ styles/      tokens.css、components.css（設計規範）、home.css（頁面用）
design/         設計規範與原型（不屬於網站建置）
docs/           文件（本手冊、規格）
```

設計規範見 [design-system.html](../design/design-system.html)。
