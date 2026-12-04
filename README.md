# 澎湖活地名 VGI（Penghu Tourism & Vernacular Toponyms VGI）

參考捷克利貝雷茨技術大學（TUL）群眾外包地名研究系統 **[Živá jména](https://mapy.fp.tul.cz/app/zj-demo/)** 建置之澎湖觀光景點與通俗地名群眾外包地理資訊網站（Volunteered Geographic Information, VGI）。

## 核心功能一覽
1. **地圖互動新增點位與審核公布**：操作者可於澎湖地圖點選並拖曳定位新增景點，填寫主要地名、多組俗稱變體、使用習慣、景點地物分類與歷史故事；亦可在既有點位補充別稱、故事與熟悉度。新輸入內容預設進入「待審核」佇列，經管理者核准後正式公開於地圖。
2. **管理者審核與雙座標完整匯出（WGS84 + TWD97）**：內建管理後台可審核（核准／退回／批次核准）、編輯座標與所有文字訊息、刪除異常資料，並支援一鍵匯出 **點位彙整 CSV**、**逐筆輸入訊息明細 CSV**（UTF-8 BOM，Excel 直接開啟不亂碼）、**GeoJSON** 與 **JSON**，自動輸出：
   - `WGS84` 經緯度（`EPSG:4326`）
   - `TWD97` 地理經緯度（`EPSG:3824`）
   - `TWD97 / TM2` 澎湖群島專用二度分帶 X/Y 公尺座標（`EPSG:3825`，中央經線 119°E）
   - `TWD97 / TM2` 臺灣本島二度分帶 X/Y 公尺座標（`EPSG:3826`，中央經線 121°E）
3. **點位輸入次數熱點圖（Heatmap）**：依各點位累計輸入與回饋次數動態繪製空間熱區，支援「群聚點位」、「輸入次數熱點圖」、「熱點＋點位疊加」三種模式，並可依填答者身份分群篩選與調整熱區半徑。
4. **操作者身份紀錄**：支援快速切換與詳細背景問卷，記錄填答者為 **澎湖居民**、**遊客**、**學者／研究人員** 或 **其他身份**。
5. **沙盒環境隔離保護**：Demo 模式預設為獨立沙盒工作階段（`Sandbox Workspace`），所有新增與審核測試均隔離儲存，絕不污染正式基準資料庫，並可一鍵重置還原。

## 本機或伺服器啟動方式

```bash
npm install
npm run dev
```

- 預設為 Demo 沙盒保護模式（管理後台預設測試密碼：`penghu-admin`）。
- 正式收件模式啟動：
  ```bash
  APP_MODE=production ADMIN_PASSWORD="您的高強度密碼" TOKEN_SECRET="隨機金鑰" npm start
  ```

## 半永久公開部署方式
1. **免費半永久雲端架構（推薦：Cloudflare Pages / GitHub Pages + Supabase PostGIS）**：
   - 建立免費 [Supabase](https://supabase.com/) 專案，在 SQL Editor 執行 `supabase/schema.sql`。
   - 將專案網址與 Anon Key 填入 `public/js/cloud-config.js`。
   - 將 `public/` 目錄部署至 Cloudflare Pages、GitHub Pages 或 Vercel，即可獲得免費 HTTPS 永久公開網址與零冷啟動體驗。
2. **Docker / 校園實驗室主機 / Render / Zeabur 常駐部署**：
   - 使用隨附之 `Dockerfile` 與 `docker-compose.yml` 執行 `docker compose up -d`，資料將持久化於 `./data/penghu_vgi.sqlite`。
