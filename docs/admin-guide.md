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
| `site.json` | 地址、Discord、表單網址、版權字串、房號區間大小與房號總數 |
| `themes.json` | 各期主題 |
| `rooms.json` | 房號與房間主圖 |
| `works.json` | 作品：某房間在某一期的貼文網址 |

### 更新 `site.json`
- `visitForm`：實況預約表單網址。貼上表單的填寫網址（`…/viewform`），`/visit` 會顯示網站自己的預約表單，送出的內容寫進這份 Google 表單。
- `visitFormFields`：Google 表單各題的欄位代號。只改題目說明不必動；改題目文字要同步改 Apps Script 的 `Q`；新增、刪除或重建題目時，要更新代號並修改 `src/components/BookingForm.astro`，改完實際送一次測試。
- 首頁 ABOUT 的活動照片：檔案放進 `src/assets/about/`，命名 `1`、`2`、`3`（jpg／png／webp），由左到右；建議橫式 16:9，其他比例會置中裁切。一張都沒放時照片區不顯示。
- `worksPerPage`：主題頁每個房號區間的房間數，只能是 10 至 25（目前 15）。
- `roomCount`：企劃的房號上限（目前 50）。各期主題頁的房號區間另由 `themes.json` 的 `room_max` 決定。

### 新增一期主題
1. 把主題主視覺做成 1920×960（尺寸不符建置會失敗，圖上不要含文字）、轉成 WebP，放進 `src/assets/banners/`。
2. 在 `themes.json` 加一筆：

```json
{
  "id": 1,
  "name": "主題名稱",
  "banner": "theme2.webp",
  "description": "一句話介紹（選填）",
  "make_start": "2027-01-15",
  "public_start": "2027-02-15",
  "public_end": "2027-04-14",
  "room_max": 50,
  "status": "make"
}
```

日期都寫 `YYYY-MM-DD`，以當天為準；`public_start`～`public_end` 是公開期間。社群貼文在 `public_start` 前一天 20:00 發布，這是給住戶的約定，不寫進資料。

`id` 是正整數（不加引號）、不可重複，會成為網址（`/works/1`）。`status` 只能是：

- `recruit`：招募中（第一期的籌備期）
- `make`：製作中
- `open`：公開中
- `past`：已結束

首頁「當前主題」會顯示第一筆 `recruit` 或 `make`，沒有的話顯示第一筆 `open`。選填欄位：`no`（期數，顯示成「第一期」）、`recruit_start`（有填時，時間條會多一段「企劃籌備期」，只有第一期需要）、`room_max`（該期入住到幾號，決定主題頁的房號區間；留空時以最後一件作品的房號為準，作品房號超過上限時建置會失敗）。主視覺建議用官方素材；首頁以名片卡呈現、不裁切，文字在圖片右側。`description` 目前刻意不填，讓玩家自由發想。換階段時只要改 `status`。

### 新增房間與作品
1. 新房號：在 `rooms.json` 加 `{ "room": 12 }`。房號是整數（不加引號、不補 0），不可重複，也不可超過 `roomCount`。
   房間主圖（選填）：圖片上傳到外部圖床（建議 1920×960），再加 `"banner": "https://…/12.webp"`，須是直接開啟就是圖片的網址。不要用 Discord 附件連結（會失效）。
   換房客時清掉或換掉 `banner`；房號保留不要刪（刪掉後舊作品會讓建置失敗）。
2. 公開日後，每筆作品在 `works.json` 加一筆：

```json
{ "theme": 1, "room": 12, "post": "https://x.com/…/status/…", "title": "作品名（選填）" }
```

- 每個房號每一期只能有一筆；重複會建置失敗。
- `post` 是玩家自己發布的貼文網址，`post` 須以 `https://` 開頭，否則建置失敗。Threads 與 X 會提供內嵌預覽，其他平台只顯示連結。
- 當期沒參與的房號不用補資料。主題頁依房號區間分頁，該房號就是少一件，不會由後面的房號遞補。
- Threads 請填 `https://www.threads.com/@帳號/post/…` 格式；`/share/` 短連結無法內嵌（用瀏覽器開啟後複製網址列）。
- 網站不存放玩家作品圖片。

建置時若 `theme` 或 `room` 對不上，或網址無效，`npm run build` 會直接報錯並指出哪一筆。

## 分享預覽圖

貼連結到 Discord、社群時顯示的圖片是 `public/ogp.jpg`（1200×630），全站共用。要換圖或改字，編輯 `design/ogp.html` 後重新輸出（指令寫在該檔開頭），或直接用同尺寸的圖片蓋掉。各平台會快取舊圖，換圖後不一定立刻更新。

## 修改規範文字

規範文字不在 JSON 裡，直接寫在頁面檔，逐字照 Notion 原文：

| 頁面 | 檔案 | Notion 原文 |
|---|---|---|
| `/rules` | `src/pages/rules.astro` | 入居者注意事項（購買條件表來自企劃主頁） |
| `/visit` | `src/pages/visit.astro` | 參觀者注意事項 |

每個項目是一個 `<div class="rule-block">`，標題用 `<h2 class="h3">`，一段一個 `<p>`，段內換行用 `<br />`。原文有格式時加上 class：

| 原文格式 | 寫法 |
|---|---|
| 紅字 | `class="text-alert"` |
| 灰字 | `class="muted"` |
| 底色標示 | `class="text-mark"` |
| 粗體 | `<strong>` |

## 更新流程

1. 改 JSON 或放入圖片。
2. `npm run dev` 預覽，確認畫面。
3. `npm run build` 確認沒有錯誤。
4. push 到主分支，Vercel 會自動部署。

## 目前仍是假資料／佔位

- 目前 `works.json` 是示範作品（他人的貼文），正式上線前要換掉。第一期主題名稱與主視覺是「票選中」佔位。
- `public/robots.txt` 目前禁止搜尋引擎收錄；內容正式後把 `Disallow: /` 改成 `Allow: /`。
- `src/assets/hero-sample.webp` 是參考截圖，不是正式素材（首頁 Hero 與 ACCESS 背景都用它）。換上正式截圖後，要重調首頁 Hero 三個菱形的裁切（`src/styles/home.css` 的 `.trio .a/.b/.c` 的 `--p`、`--z`），並確認標題疊圖仍清楚可讀。

## 連結失效

外部貼文可能被刪除或帳號改名。目前沒有自動檢查，嵌入失敗的卡片會顯示「前往貼文」連結；請定期（例如每期公開前）抽查貼文是否還能開啟。是否在建置時自動檢查連結，尚待決定。

## 結構

```
src/
├─ pages/       index、works、rooms、visit、rules
├─ layouts/     Base（導覽＋頁尾）
├─ components/  Nav、Footer、WorkCard、EmbedScript、Visiting、DiscordIcon
├─ lib/data.ts  讀取並驗證 JSON
├─ data/        上面四個 JSON
├─ assets/      會被處理成 WebP 的圖片
└─ styles/      tokens.css、components.css（設計規範）、home.css（頁面用）
public/         直接輸出的檔案（robots.txt、網站圖示）
icon/           網站圖示原始檔（不屬於網站建置）
design/         設計規範與原型（不屬於網站建置）
docs/           文件（本手冊、規格）
```

設計規範見 [design-system.html](../design/design-system.html)。
