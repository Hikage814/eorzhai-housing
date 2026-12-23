# 用 Google 試算表更新網站資料

2026-12-17

管理員在試算表編輯主題、房間與作品，按選單「網站 → 發布到網站」上線。

## 運作方式

1. 試算表的 Apps Script（[`sheet-publish.gs`](sheet-publish.gs)）檢查資料，通過後記下這一版，並觸發 GitHub Actions。
2. GitHub Actions（[`publish.yml`](../.github/workflows/publish.yml)）取回資料、建置檢查，成功才寫進 `src/data/` 並 commit。
3. Vercel 看到新的 commit 後自動部署。

正式資料存在 git，試算表是編輯介面。任何一步失敗，網站維持原狀。

## 第一次設定

需要先把上述檔案 push 到 GitHub 的 `main`。

### 1. 建立試算表
1. 建立一個**新的**空白試算表（建議用艾歐宅亞專用帳號），不要和實況預約回覆共用。
2. 「擴充功能 → Apps Script」，刪掉預設內容，貼上 `sheet-publish.gs` 整份並儲存。
3. 函式選單選 `setupSheet` 按「執行」並授權，會建立三個分頁。原本的空白分頁可以刪除。

### 2. 填入現有資料
在專案資料夾執行：

```powershell
node scripts/export-sheet.mjs
```

打開 `private/sheet/` 裡的三個 `.tsv` 檔，全選複製，貼到同名分頁的 A2。沒有資料的檔案（例如目前的作品）略過。

### 3. 建立 GitHub token
GitHub「Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token」：

- Repository access：**Only select repositories**，只選 `eorzhai-housing`
- Permissions → Repository permissions → **Actions：Read and write**（Metadata 唯讀會自動加上），其他不開
- 記下到期日

回到 Apps Script「專案設定（齒輪）→ 指令碼屬性」，新增 `GITHUB_TOKEN`，值貼上 token。不要貼到其他地方。

### 4. 部署網頁應用程式
Apps Script 右上角「部署 → 新增部署作業 → 網頁應用程式」：

- 執行身分：**我**
- 誰可以存取：**所有人**

複製網頁應用程式網址（`…/exec`）。這個網址只回傳最後一次發布的資料，不能修改任何東西，但仍不要公開。

### 5. 設定 GitHub
repo 的「Settings → Secrets and variables → Actions → New repository secret」：名稱 `SHEET_API_URL`，值貼上第 4 步的網址。

### 6. 測試
1. 重新整理試算表，等「網站」選單出現，按「發布到網站」。
2. 幾分鐘後按「查看上次發布結果」，應顯示成功。資料沒有變動時不會有新的 commit，屬正常。
3. 改一個看得出來的資料再發布，確認 GitHub 有新的 commit，Vercel 有部署。

## 日常使用

| 分頁 | 填法 |
|---|---|
| 主題 | 一期一列，新主題加在最下面，不要重新排序（首頁依列的順序挑當前主題）。狀態用下拉選單；日期填 `YYYY-MM-DD` |
| 房間 | 一房一列。主圖網址選填。「目前房主」留空代表空房，名字不會發布；有作品的房號要保留 |
| 作品 | 一件一列：主題編號、房號、貼文網址、作品名（選填） |

給管理員看的操作說明是 [docs/sheet-user-guide.md](../docs/sheet-user-guide.md)，欄位的技術限制見 [管理員更新手冊](../docs/admin-guide.md)。欄位名稱（第一列）與分頁名稱不要改。

### 編輯時間自動更新

三個資料分頁最後面的「編輯時間」欄只給管理員看，不會發布到網站。要讓它在資料修改時自動填成當天日期：在 Apps Script 左側「檔案」按 ＋ → 指令碼，命名 `sheet-edit-time`，貼上 [`sheet-edit-time.gs`](sheet-edit-time.gs) 整份並儲存。存檔即生效，不用執行、授權或重新部署。

- 手動打字、貼上、下拉選單都會更新該列的日期；整列清空時日期一起清掉。
- 只改「編輯時間」那一欄不會被覆蓋，可以手動指定日期（`Ctrl + ;` 是今天）。

### 主題主視覺

「主視覺網址」欄填 Drive 圖片檔的分享連結，或 `src/assets/banners/` 裡現有的檔名；留空則用 `voting.webp`。填連結的話，發布時會下載、置中裁切成 1920×960，存成 `theme-<編號>.webp`（寫在 `sync-sheet.mjs`）；圖片小於 1920×960，或要裁掉超過四分之一時，發布會失敗。連結沒變就不重新下載，判斷依據是 `src/data/banner-sources.json`（自動產生，不要手動改；刪掉會讓下次發布全部重抓）。

「房間主圖網址」欄也可以填 Drive 連結，但不會下載，網頁直接讀取 Drive 上的圖片；連結會寫進公開的 `rooms.json`。

放圖片的 Drive 資料夾要讓「知道連結的人」能檢視。**這個資料夾要和試算表分開放**，否則試算表會繼承它的開放權限。資料夾和主視覺的連結不要寫進 repo。

## 維護

| 情況 | 要做的事 |
|---|---|
| 修改 `sheet-publish.gs` | 貼到 Apps Script 並儲存；再到「部署 → 管理部署作業 → 編輯 → 版本：新版本」，網址不變 |
| token 到期或管理員退出 | 在 GitHub 撤銷舊 token、建新的，更新指令碼屬性 |
| 新增管理員 | 在試算表「共用」加為編輯者。編輯者看得到 token，只加信任的人，不要開「知道連結的人可編輯」 |
| 調整房號上限 `roomCount` | `site.json` 與 `sheet-publish.gs` 的 `ROOM_COUNT` 一起改 |
| 試算表遺失 | 先從 Drive 垃圾桶還原；無法還原就照第一次設定重做，第 2 步會用 git 裡的資料重建。房主名字不在 git 裡，匯出時會填「待補」，要自己改回來 |

## 疑難排解

| 症狀 | 處理方式 |
|---|---|
| GitHub 回應錯誤：401 | token 過期或貼錯 |
| GitHub 回應錯誤：403 或 404 | token 沒選到這個 repo、沒開 Actions 寫入權限，或流程檔還沒 push 到 `main` |
| 上次發布失敗 | GitHub repo 的 Actions 頁點開那次執行看錯誤訊息 |
| 「回應不是 JSON」 | 網頁應用程式的「誰可以存取」要設為「所有人」 |
| Actions 成功但網站沒更新 | 到 Vercel 看該次部署是否被擋下或失敗 |
