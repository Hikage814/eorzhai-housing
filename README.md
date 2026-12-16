# 艾歐宅亞 Eorzhai Housing Project

FF14 繁體中文服裝潢企劃「艾歐宅亞」的活動網站。介紹企劃、引導入厝、展示各房間作品，並讓實況主預約參觀。

非官方活動。本企劃經《ハウジンガーマンション》兩位發起人授權，沿用其企劃理念。

## 技術

Astro（靜態輸出）、原生 CSS、少量原生 JavaScript，部署於 Vercel。沒有後端與資料庫，內容都是 `src/data/` 裡的 JSON。

## 開始

需要 Node.js 22 以上。

```
npm install
npm run dev      # 本機預覽 http://localhost:4321
npm run build    # 建置；資料格式有誤會在這裡失敗
```

## 文件

| 文件 | 內容 |
|---|---|
| [docs/admin-guide.md](docs/admin-guide.md) | 管理員更新手冊：怎麼新增主題、房間與作品 |
| [docs/spec.md](docs/spec.md) | 規格文件 |
| [design/design-system.html](design/design-system.html) | 設計規範（用瀏覽器開啟） |

## 版權

FINAL FANTASY XIV© SQUARE ENIX Published by USERJOY Technology Co., Ltd. Jointly Published by NADA HOLDINGS.
