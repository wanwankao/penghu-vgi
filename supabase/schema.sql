-- ============================================================================
-- 澎湖活地名 VGI — Supabase (PostgreSQL + PostGIS) 半永久公開部署資料庫結構
-- 搭配 GitHub Pages / Cloudflare Pages / Vercel 免費永久託管前端 (public/)
-- ============================================================================

-- 1. 啟用 PostGIS 空間擴充套件（內建 EPSG:4326 WGS84、EPSG:3825 TWD97澎湖帶、EPSG:3826 TWD97本島帶）
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. 建立景點點位與多地名訊息主表（公開送件預設為 status = 'pending'，隔離於待審核區）
CREATE TABLE IF NOT EXISTS public.vgi_places (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  township TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL,
  geom GEOMETRY(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lon, lat), 4326)) STORED,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vgi_places_status ON public.vgi_places (status);
CREATE INDEX IF NOT EXISTS idx_vgi_places_geom ON public.vgi_places USING GIST (geom);

-- 3. 建立自動輸出 WGS84 與 TWD97 (EPSG:3824 / EPSG:3825 / EPSG:3826) 之 GIS 空間檢視表
CREATE OR REPLACE VIEW public.vgi_places_gis_export AS
SELECT
  id,
  status,
  township,
  payload->>'category' AS category,
  lon AS wgs84_lon,
  lat AS wgs84_lat,
  ROUND(ST_X(ST_Transform(geom, 3824))::numeric, 6) AS twd97_geo_lon,
  ROUND(ST_Y(ST_Transform(geom, 3824))::numeric, 6) AS twd97_geo_lat,
  ROUND(ST_X(ST_Transform(geom, 3825))::numeric, 3) AS twd97_tm2_119_x,
  ROUND(ST_Y(ST_Transform(geom, 3825))::numeric, 3) AS twd97_tm2_119_y,
  ROUND(ST_X(ST_Transform(geom, 3826))::numeric, 3) AS twd97_tm2_121_x,
  ROUND(ST_Y(ST_Transform(geom, 3826))::numeric, 3) AS twd97_tm2_121_y,
  payload->'names' AS names_json,
  payload->'notes' AS notes_json,
  payload->'roleCounts' AS role_counts_json,
  created_at,
  updated_at
FROM public.vgi_places;

-- 4. 啟用 Row-Level Security (RLS) 防止未授權竄改正式資料庫
ALTER TABLE public.vgi_places ENABLE ROW LEVEL SECURITY;

-- 一般訪客僅能讀取已核准 (approved) 的公開點位
CREATE POLICY "Public read approved places"
  ON public.vgi_places
  FOR SELECT
  USING (status = 'approved');

-- 一般操作者新增點位時，強制只能寫入 status = 'pending' 待審核緩衝區，無法直接覆寫公開資料
CREATE POLICY "Public insert pending submissions only"
  ON public.vgi_places
  FOR INSERT
  WITH CHECK (status = 'pending');

-- 登入之管理員 (authenticated role) 擁有完整審核、修改與刪除權限
CREATE POLICY "Admin full management"
  ON public.vgi_places
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
