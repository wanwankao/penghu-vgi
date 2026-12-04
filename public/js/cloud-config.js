/**
 * 澎湖觀光景點地名 VGI 系統 — 部署環境設定檔 (cloud-config.js)
 *
 * 【目前狀態】：預設為「Demo 沙盒隔離模式」(defaultEnvMode: 'sandbox')
 *  - 所有操作者的輸入資料均獨立儲存於專屬沙盒工作階段，完全不會污染正式資料庫。
 *  - 若部署於靜態託管平台 (GitHub Pages / Cloudflare Pages / Vercel) 並串接免費半永久
 *    Supabase (PostgreSQL + PostGIS) 雲端資料庫，只需填入下方 supabaseUrl 與 supabaseAnonKey。
 */
window.PENGHU_VGI_CONFIG = {
  // 'sandbox' (預設沙盒隔離，不污染正式庫) | 'production' (正式收件，公開提交進入待審核佇列)
  defaultEnvMode: 'sandbox',

  // 若使用 Supabase 半永久雲端資料庫（搭配 GitHub Pages / Cloudflare Pages 免費永久公開部署）：
  supabaseUrl: '',
  supabaseAnonKey: '',

  // 靜態沙盒模式下的測試管理員密碼（若使用 Node 後端則由環境變數 ADMIN_PASSWORD 驗證）
  demoAdminPasscode: 'penghu-admin'
};
