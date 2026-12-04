/**
 * Penghu VGI Coordinate & Spatial Utilities
 * Supports:
 *  - WGS84 Geographic (EPSG:4326) [lon, lat]
 *  - TWD97 Geographic (EPSG:3824) [lon, lat]
 *  - TWD97 / TM2 Zone 119 - Penghu Archipelago Official Zone (EPSG:3825, Central Meridian 119°E)
 *  - TWD97 / TM2 Zone 121 - Taiwan Main Island Zone (EPSG:3826, Central Meridian 121°E)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const proj4 = require('proj4');
    module.exports = factory(proj4);
  } else {
    root.PenghuCoords = factory(root.proj4);
  }
})(typeof self !== 'undefined' ? self : this, function (proj4) {
  if (proj4 && typeof proj4.defs === 'function') {
    proj4.defs('EPSG:4326', '+proj=longlat +datum=WGS84 +no_defs');
    proj4.defs('EPSG:3824', '+proj=longlat +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +no_defs');
    proj4.defs(
      'EPSG:3825',
      '+proj=tmerc +lat_0=0 +lon_0=119 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs'
    );
    proj4.defs(
      'EPSG:3826',
      '+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs'
    );
  }

  function roundTo(val, decimals) {
    const factor = Math.pow(10, decimals);
    return Math.round(Number(val) * factor) / factor;
  }

  /**
   * Convert WGS84 (lat, lon) to full coordinate bundle including TWD97 Geo & TM2 (119 / 121)
   */
  function convertWgs84(lat, lon) {
    const cleanLat = Number(lat);
    const cleanLon = Number(lon);
    if (!Number.isFinite(cleanLat) || !Number.isFinite(cleanLon)) {
      return {
        wgs84_lat: 0,
        wgs84_lon: 0,
        twd97_geo_lat: 0,
        twd97_geo_lon: 0,
        twd97_tm2_119_x: 0,
        twd97_tm2_119_y: 0,
        twd97_tm2_121_x: 0,
        twd97_tm2_121_y: 0
      };
    }

    const [geoLon, geoLat] = proj4('EPSG:4326', 'EPSG:3824', [cleanLon, cleanLat]);
    const [tm119X, tm119Y] = proj4('EPSG:4326', 'EPSG:3825', [cleanLon, cleanLat]);
    const [tm121X, tm121Y] = proj4('EPSG:4326', 'EPSG:3826', [cleanLon, cleanLat]);

    return {
      wgs84_lat: roundTo(cleanLat, 6),
      wgs84_lon: roundTo(cleanLon, 6),
      twd97_geo_lat: roundTo(geoLat, 6),
      twd97_geo_lon: roundTo(geoLon, 6),
      twd97_tm2_119_x: roundTo(tm119X, 3),
      twd97_tm2_119_y: roundTo(tm119Y, 3),
      twd97_tm2_121_x: roundTo(tm121X, 3),
      twd97_tm2_121_y: roundTo(tm121Y, 3)
    };
  }

  /**
   * Convert TWD97 TM2 (Zone 119 or 121) back to WGS84 [lat, lon]
   */
  function convertTwd97Tm2ToWgs84(x, y, zone) {
    const epsg = String(zone) === '121' ? 'EPSG:3826' : 'EPSG:3825';
    const [lon, lat] = proj4(epsg, 'EPSG:4326', [Number(x), Number(y)]);
    return {
      lat: roundTo(lat, 6),
      lon: roundTo(lon, 6)
    };
  }

  /**
   * Heuristic township estimation in Penghu County based on coordinates
   */
  function detectPenghuTownship(lat, lon) {
    const la = Number(lat);
    const lo = Number(lon);
    if (la < 23.27) return '七美鄉';
    if (la < 23.44) return '望安鄉';
    if (lo < 119.538 && la >= 23.55 && la <= 23.67) return '西嶼鄉';
    if (la >= 23.625) return '白沙鄉';
    if (lo >= 119.605 && la >= 23.54 && la < 23.63) return '湖西鄉';
    return '馬公市';
  }

  const PENGHU_TOWNSHIPS = [
    { id: 'all', name: '澎湖全縣總覽', center: [23.565, 119.575], zoom: 11 },
    { id: '馬公市', name: '馬公市', center: [23.5655, 119.5665], zoom: 14 },
    { id: '湖西鄉', name: '湖西鄉', center: [23.583, 119.652], zoom: 13 },
    { id: '白沙鄉', name: '白沙鄉', center: [23.668, 119.585], zoom: 12 },
    { id: '西嶼鄉', name: '西嶼鄉', center: [23.602, 119.508], zoom: 13 },
    { id: '望安鄉', name: '望安鄉', center: [23.372, 119.501], zoom: 13 },
    { id: '七美鄉', name: '七美鄉', center: [23.208, 119.431], zoom: 14 }
  ];

  // Study boundary polygon around Penghu Archipelago [lat, lon]
  const PENGHU_STUDY_BOUNDARY = [
    [23.815, 119.555],
    [23.815, 119.655],
    [23.695, 119.705],
    [23.545, 119.715],
    [23.465, 119.635],
    [23.315, 119.565],
    [23.175, 119.475],
    [23.175, 119.385],
    [23.295, 119.315],
    [23.525, 119.435],
    [23.685, 119.465],
    [23.815, 119.555]
  ];

  return {
    convertWgs84,
    convertTwd97Tm2ToWgs84,
    detectPenghuTownship,
    PENGHU_TOWNSHIPS,
    PENGHU_STUDY_BOUNDARY
  };
});
