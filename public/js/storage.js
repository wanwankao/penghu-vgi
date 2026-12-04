/**
 * Penghu VGI Unified Data & Sandbox Storage Layer
 * Supports:
 *  1. Node/Express + SQLite API Backend (/api/*) with per-session Sandbox Isolation
 *  2. Supabase Cloud REST Backend (PostgreSQL + PostGIS) for Serverless Semi-Permanent Hosting
 *  3. Pure Static / Read-Only Proxy Resilient Browser Sandbox Fallback
 */
(function (root) {
  const Coords = root.PenghuCoords;
  const Seed = root.PenghuSeedData;
  const Config = root.PENGHU_VGI_CONFIG || {};

  const STORAGE_KEYS = {
    SANDBOX_ID: 'penghu_vgi_sandbox_id_v1',
    OPERATOR_ID: 'penghu_vgi_operator_id_v1',
    RESPONDENT: 'penghu_vgi_respondent_v1',
    ADMIN_TOKEN: 'penghu_vgi_admin_token_v1',
    ENV_MODE: 'penghu_vgi_env_mode_v1',
    LOCAL_SANDBOX_DATA: 'penghu_vgi_local_places_v1',
    LOCAL_MUTATION_COUNT: 'penghu_vgi_local_mutations_v1',
    VOTED_MAP: 'penghu_vgi_voted_names_v1'
  };

  function randomId(prefix) {
    return (
      prefix +
      '_' +
      Date.now().toString(36) +
      '_' +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function getOrInitKey(key, prefix) {
    let val = localStorage.getItem(key);
    if (!val) {
      val = randomId(prefix);
      localStorage.setItem(key, val);
    }
    return val;
  }

  const sandboxId = getOrInitKey(STORAGE_KEYS.SANDBOX_ID, 'sbx');
  const operatorId = getOrInitKey(STORAGE_KEYS.OPERATOR_ID, 'op');

  let backendType = 'api'; // 'api' | 'supabase' | 'local'
  let envMode = localStorage.getItem(STORAGE_KEYS.ENV_MODE) || Config.defaultEnvMode || 'sandbox';
  let adminToken = sessionStorage.getItem(STORAGE_KEYS.ADMIN_TOKEN) || '';

  const ROLE_LABELS = {
    resident: '澎湖居民',
    tourist: '遊客',
    scholar: '學者／研究人員',
    other: '其他身份'
  };

  function enrichPlace(raw) {
    const p = JSON.parse(JSON.stringify(raw));
    p.coords = Coords.convertWgs84(p.lat, p.lon);
    if (!p.township) {
      p.township = Coords.detectPenghuTownship(p.lat, p.lon);
    }
    p.roleCounts = p.roleCounts || { resident: 0, tourist: 0, scholar: 0, other: 0 };
    const rc = p.roleCounts;
    const roleTotal =
      Number(rc.resident || 0) +
      Number(rc.tourist || 0) +
      Number(rc.scholar || 0) +
      Number(rc.other || 0);
    const itemTotal = (p.names ? p.names.length : 0) + (p.notes ? p.notes.length : 0);
    p.inputCount = Math.max(roleTotal, itemTotal, 1);
    p.nameSubmissionCount = itemTotal;
    return p;
  }

  function getHeaders() {
    const h = {
      'Content-Type': 'application/json',
      'X-Sandbox-Session': sandboxId,
      'X-Operator-Id': operatorId,
      'X-Data-Env': envMode
    };
    if (adminToken) {
      h.Authorization = `Bearer ${adminToken}`;
    }
    return h;
  }

  /**
   * Safe JSON API helper: detects non-JSON proxy blocks (e.g. read-only preview proxy blocking POST)
   * and seamlessly transitions to isolated local sandbox storage without throwing parse errors.
   */
  async function safeApiCall(url, options = {}) {
    try {
      const resp = await fetch(url, {
        ...options,
        headers: { ...getHeaders(), ...(options.headers || {}) }
      });
      const text = await resp.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        return { fallbackToLocal: true, ok: false, status: resp.status };
      }
      if (!data || typeof data !== 'object' || typeof data.ok !== 'boolean') {
        return { fallbackToLocal: true, ok: false, status: resp.status };
      }
      return { fallbackToLocal: false, ok: resp.ok && data.ok, status: resp.status, data };
    } catch {
      return { fallbackToLocal: true, ok: false, status: 0 };
    }
  }

  async function detectBackend() {
    if (Config.supabaseUrl && Config.supabaseAnonKey) {
      backendType = 'supabase';
      return backendType;
    }
    const res = await safeApiCall('/api/config', { method: 'GET' });
    if (!res.fallbackToLocal && res.ok) {
      backendType = 'api';
      if (!localStorage.getItem(STORAGE_KEYS.ENV_MODE) && res.data.defaultEnvMode) {
        envMode = res.data.defaultEnvMode;
      }
      return backendType;
    }
    backendType = 'local';
    return backendType;
  }

  function getCanonicalSeedPlaces() {
    return Seed.INITIAL_PLACES.map(enrichPlace);
  }

  function getLocalSandboxPlaces() {
    const saved = localStorage.getItem(STORAGE_KEYS.LOCAL_SANDBOX_DATA);
    if (saved) {
      try {
        return JSON.parse(saved).map(enrichPlace);
      } catch {
        // Fallback to seed
      }
    }
    const seeded = getCanonicalSeedPlaces();
    localStorage.setItem(STORAGE_KEYS.LOCAL_SANDBOX_DATA, JSON.stringify(seeded));
    localStorage.setItem(STORAGE_KEYS.LOCAL_MUTATION_COUNT, '0');
    return seeded;
  }

  function saveLocalSandboxPlaces(places, incMutation = true) {
    const enriched = places.map(enrichPlace);
    localStorage.setItem(STORAGE_KEYS.LOCAL_SANDBOX_DATA, JSON.stringify(enriched));
    const prev = Number(localStorage.getItem(STORAGE_KEYS.LOCAL_MUTATION_COUNT) || 0);
    const next = incMutation ? prev + 1 : prev;
    localStorage.setItem(STORAGE_KEYS.LOCAL_MUTATION_COUNT, String(next));
    return { places: enriched, mutationCount: next };
  }

  function countPendingItems(places) {
    return places.reduce((acc, p) => {
      if (p.status === 'pending') return acc + 1;
      const pn = (p.names || []).filter((n) => n.status === 'pending').length;
      const pnt = (p.notes || []).filter((nt) => nt.status === 'pending').length;
      return acc + pn + pnt;
    }, 0);
  }

  function filterPlacesForViewer(allPlaces, isAdmin) {
    if (isAdmin) return allPlaces;
    return allPlaces
      .filter((p) => p.status === 'approved' || (p.status === 'pending' && p.sessionOwner === operatorId))
      .map((p) => ({
        ...p,
        names: (p.names || []).filter(
          (n) => n.status === 'approved' || (n.status === 'pending' && n.sessionOwner === operatorId)
        ),
        notes: (p.notes || []).filter(
          (nt) => nt.status === 'approved' || (nt.status === 'pending' && nt.sessionOwner === operatorId)
        )
      }));
  }

  async function supabaseFetch(endpoint, options = {}) {
    const url = `${Config.supabaseUrl.replace(/\/$/, '')}/rest/v1/${endpoint}`;
    const headers = {
      apikey: Config.supabaseAnonKey,
      Authorization: `Bearer ${Config.supabaseAnonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {})
    };
    const resp = await fetch(url, { ...options, headers });
    if (!resp.ok) {
      const txt = await resp.text();
      throw new Error(txt || 'Supabase 連線失敗');
    }
    return resp.status === 204 ? null : resp.json();
  }

  async function fetchPlaces() {
    if (backendType === 'api') {
      const res = await safeApiCall('/api/places', { method: 'GET' });
      if (!res.fallbackToLocal && res.ok) {
        return {
          envMode: res.data.envMode,
          sandboxId: res.data.sandboxId,
          mutationCount: res.data.mutationCount || 0,
          pendingCount: res.data.pendingCount || 0,
          places: (res.data.places || []).map(enrichPlace)
        };
      }
      backendType = 'local';
    }

    if (backendType === 'supabase' && envMode === 'production') {
      const rows = await supabaseFetch('vgi_places?select=*&order=created_at.asc');
      const allPlaces = (rows || []).map((r) => enrichPlace(r.payload || r));
      const isAdmin = Boolean(adminToken);
      return {
        envMode: 'production',
        sandboxId: null,
        mutationCount: 0,
        pendingCount: countPendingItems(allPlaces),
        places: filterPlacesForViewer(allPlaces, isAdmin)
      };
    }

    // Local Sandbox or Canonical Production Inspection
    const isProdView = envMode === 'production';
    const sourcePlaces = isProdView ? getCanonicalSeedPlaces() : getLocalSandboxPlaces();
    const mutationCount = isProdView ? 0 : Number(localStorage.getItem(STORAGE_KEYS.LOCAL_MUTATION_COUNT) || 0);
    const isAdmin = Boolean(adminToken);

    return {
      envMode: isProdView ? 'production' : 'sandbox',
      sandboxId: isProdView ? null : sandboxId,
      mutationCount,
      pendingCount: countPendingItems(sourcePlaces),
      places: filterPlacesForViewer(sourcePlaces, isAdmin)
    };
  }

  function getRespondentProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.RESPONDENT);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function saveRespondentProfile(profile) {
    localStorage.setItem(STORAGE_KEYS.RESPONDENT, JSON.stringify(profile));
    if (backendType === 'api') {
      const res = await safeApiCall('/api/respondent', {
        method: 'POST',
        body: JSON.stringify(profile)
      });
      if (res.fallbackToLocal) backendType = 'local';
    }
    return profile;
  }

  async function createPlace(payload) {
    if (backendType === 'api') {
      const res = await safeApiCall('/api/places', {
        method: 'POST',
        body: JSON.stringify({ ...payload, operatorId })
      });
      if (!res.fallbackToLocal) {
        if (!res.ok) throw new Error(res.data.error || '新增點位失敗');
        return res.data.place;
      }
      backendType = 'local';
    }

    const now = new Date().toISOString();
    const role = payload.contributorRole;
    const names = [
      {
        id: randomId('nm'),
        name: payload.primaryName.trim(),
        usage: payload.usage === 'passive' ? 'passive' : 'active',
        isPrimary: true,
        status: 'pending',
        contributorRole: role,
        contributorProfile: payload.contributorProfile || { role },
        note: (payload.note || '').trim(),
        sessionOwner: operatorId,
        createdAt: now,
        knowledge: {
          active: payload.usage === 'passive' ? 0 : 1,
          passive: payload.usage === 'passive' ? 1 : 0,
          unknown: 0
        }
      }
    ];
    for (const v of payload.variants || []) {
      if (!v.name || !v.name.trim()) continue;
      names.push({
        id: randomId('nm'),
        name: v.name.trim(),
        usage: v.usage === 'passive' ? 'passive' : 'active',
        isPrimary: false,
        status: 'pending',
        contributorRole: role,
        contributorProfile: payload.contributorProfile || { role },
        note: (v.note || '').trim(),
        sessionOwner: operatorId,
        createdAt: now,
        knowledge: {
          active: v.usage === 'passive' ? 0 : 1,
          passive: v.usage === 'passive' ? 1 : 0,
          unknown: 0
        }
      });
    }
    const roleCounts = { resident: 0, tourist: 0, scholar: 0, other: 0 };
    roleCounts[role] = names.length;
    const newPlace = enrichPlace({
      id: randomId('ph'),
      lat: Number(payload.lat),
      lon: Number(payload.lon),
      township: payload.township || Coords.detectPenghuTownship(payload.lat, payload.lon),
      category: payload.category,
      status: 'pending',
      environment: envMode,
      sessionOwner: operatorId,
      createdByRole: role,
      createdByProfile: payload.contributorProfile || { role },
      createdAt: now,
      updatedAt: now,
      roleCounts,
      names,
      notes: []
    });

    if (backendType === 'supabase' && envMode === 'production') {
      await supabaseFetch('vgi_places', {
        method: 'POST',
        body: JSON.stringify({
          id: newPlace.id,
          status: newPlace.status,
          township: newPlace.township,
          lat: newPlace.lat,
          lon: newPlace.lon,
          payload: newPlace,
          created_at: now,
          updated_at: now
        })
      });
      return newPlace;
    }

    const all = getLocalSandboxPlaces();
    all.push(newPlace);
    saveLocalSandboxPlaces(all, true);
    return newPlace;
  }

  async function contributeToPlace(placeId, payload) {
    if (backendType === 'api') {
      const res = await safeApiCall(`/api/places/${encodeURIComponent(placeId)}/contribute`, {
        method: 'POST',
        body: JSON.stringify({ ...payload, operatorId })
      });
      if (!res.fallbackToLocal) {
        if (!res.ok) throw new Error(res.data.error || '送出資料失敗');
        return res.data.place;
      }
      backendType = 'local';
    }

    const all = getLocalSandboxPlaces();
    const idx = all.findIndex((p) => p.id === placeId);
    if (idx === -1) throw new Error('找不到指定點位');
    const place = JSON.parse(JSON.stringify(all[idx]));
    const now = new Date().toISOString();
    const role = payload.contributorRole;
    place.roleCounts = place.roleCounts || { resident: 0, tourist: 0, scholar: 0, other: 0 };

    if (payload.action === 'add_variant') {
      for (const v of payload.variants || []) {
        if (!v.name || !v.name.trim()) continue;
        place.names.push({
          id: randomId('nm'),
          name: v.name.trim(),
          usage: v.usage === 'passive' ? 'passive' : 'active',
          isPrimary: false,
          status: 'pending',
          contributorRole: role,
          contributorProfile: payload.contributorProfile || { role },
          note: (v.note || '').trim(),
          sessionOwner: operatorId,
          createdAt: now,
          knowledge: {
            active: v.usage === 'passive' ? 0 : 1,
            passive: v.usage === 'passive' ? 1 : 0,
            unknown: 0
          }
        });
        place.roleCounts[role] = Number(place.roleCounts[role] || 0) + 1;
      }
    } else if (payload.action === 'add_note') {
      place.notes = place.notes || [];
      place.notes.push({
        id: randomId('nt'),
        targetName: payload.targetName || '整個景點位置',
        text: payload.text.trim(),
        status: 'pending',
        contributorRole: role,
        contributorProfile: payload.contributorProfile || { role },
        sessionOwner: operatorId,
        createdAt: now
      });
      place.roleCounts[role] = Number(place.roleCounts[role] || 0) + 1;
    } else if (payload.action === 'vote_knowledge') {
      const target = (place.names || []).find((n) => n.id === payload.nameId);
      if (target) {
        target.knowledge = target.knowledge || { active: 0, passive: 0, unknown: 0 };
        target.knowledge[payload.level] = Number(target.knowledge[payload.level] || 0) + 1;
        place.roleCounts[role] = Number(place.roleCounts[role] || 0) + 1;
      }
    } else if (payload.action === 'correct_own_name') {
      const target = (place.names || []).find((n) => n.id === payload.nameId);
      if (target && target.sessionOwner === operatorId) {
        target.name = payload.newName.trim();
      }
    }

    place.updatedAt = now;
    const enriched = enrichPlace(place);
    all[idx] = enriched;
    saveLocalSandboxPlaces(all, true);
    return enriched;
  }

  async function resetSandbox() {
    localStorage.removeItem(STORAGE_KEYS.VOTED_MAP);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_SANDBOX_DATA);
    localStorage.setItem(STORAGE_KEYS.LOCAL_MUTATION_COUNT, '0');

    if (backendType === 'api') {
      const res = await safeApiCall('/api/sandbox/reset', { method: 'POST' });
      if (!res.fallbackToLocal && res.ok) {
        return res.data;
      }
      backendType = 'local';
    }
    return { places: getLocalSandboxPlaces(), mutationCount: 0 };
  }

  async function adminLogin(password) {
    if (backendType === 'api') {
      const res = await safeApiCall('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password })
      });
      if (!res.fallbackToLocal) {
        if (!res.ok) throw new Error(res.data.error || '密碼驗證失敗');
        adminToken = res.data.token;
        sessionStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN, adminToken);
        return true;
      }
      backendType = 'local';
    }

    const expected = Config.demoAdminPasscode || 'penghu-admin';
    if (password !== expected) {
      throw new Error('管理員密碼錯誤');
    }
    adminToken = 'local_admin_verified';
    sessionStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN, adminToken);
    return true;
  }

  function adminLogout() {
    adminToken = '';
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_TOKEN);
  }

  function isAdminAuthenticated() {
    return Boolean(adminToken);
  }

  async function adminModerate(payload) {
    if (backendType === 'api') {
      const res = await safeApiCall('/api/admin/moderate', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (!res.fallbackToLocal) {
        if (!res.ok) throw new Error(res.data.error || '審核操作失敗');
        return res.data;
      }
      backendType = 'local';
    }

    const all = getLocalSandboxPlaces();
    if (payload.batchApproveAll) {
      for (const p of all) {
        if (p.status === 'pending') p.status = 'approved';
        for (const n of p.names || []) if (n.status === 'pending') n.status = 'approved';
        for (const nt of p.notes || []) if (nt.status === 'pending') nt.status = 'approved';
      }
      saveLocalSandboxPlaces(all, true);
      return { ok: true };
    }

    const idx = all.findIndex((p) => p.id === payload.placeId);
    if (idx !== -1) {
      const p = all[idx];
      if (!payload.subType || payload.subType === 'place') {
        p.status = payload.decision;
        if (payload.decision === 'approved') {
          for (const n of p.names || []) if (n.status === 'pending') n.status = 'approved';
          for (const nt of p.notes || []) if (nt.status === 'pending') nt.status = 'approved';
        }
      } else if (payload.subType === 'name') {
        const nm = (p.names || []).find((n) => n.id === payload.subId);
        if (nm) nm.status = payload.decision;
      } else if (payload.subType === 'note') {
        const nt = (p.notes || []).find((n) => n.id === payload.subId);
        if (nt) nt.status = payload.decision;
      }
      saveLocalSandboxPlaces(all, true);
    }
    return { ok: true };
  }

  async function adminUpdatePlace(placeId, updates) {
    if (backendType === 'api') {
      const res = await safeApiCall(`/api/admin/places/${encodeURIComponent(placeId)}`, {
        method: 'PUT',
        body: JSON.stringify(updates)
      });
      if (!res.fallbackToLocal) {
        if (!res.ok) throw new Error(res.data.error || '更新點位失敗');
        return res.data.place;
      }
      backendType = 'local';
    }

    const all = getLocalSandboxPlaces();
    const idx = all.findIndex((p) => p.id === placeId);
    if (idx === -1) throw new Error('找不到點位');
    const merged = enrichPlace({ ...all[idx], ...updates, updatedAt: new Date().toISOString() });
    all[idx] = merged;
    saveLocalSandboxPlaces(all, true);
    return merged;
  }

  async function adminDeletePlace(placeId, subType, subId) {
    if (backendType === 'api') {
      const q = subType ? `?subType=${encodeURIComponent(subType)}&subId=${encodeURIComponent(subId)}` : '';
      const res = await safeApiCall(`/api/admin/places/${encodeURIComponent(placeId)}${q}`, {
        method: 'DELETE'
      });
      if (!res.fallbackToLocal) {
        if (!res.ok) throw new Error(res.data.error || '刪除失敗');
        return res.data;
      }
      backendType = 'local';
    }

    const all = getLocalSandboxPlaces();
    const idx = all.findIndex((p) => p.id === placeId);
    if (idx === -1) return { ok: true };
    if (!subType) {
      all.splice(idx, 1);
    } else if (subType === 'name') {
      all[idx].names = (all[idx].names || []).filter((n) => n.id !== subId);
    } else if (subType === 'note') {
      all[idx].notes = (all[idx].notes || []).filter((nt) => nt.id !== subId);
    }
    saveLocalSandboxPlaces(all, true);
    return { ok: true };
  }

  function csvEscape(v) {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function triggerBlobDownload(content, mimeType, filename) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function downloadDataset(placesList, format, scope) {
    let places = (placesList || []).map(enrichPlace);
    if (scope === 'approved') {
      places = places.filter((p) => p.status === 'approved');
    } else if (scope === 'pending') {
      places = places.filter(
        (p) =>
          p.status === 'pending' ||
          (p.names || []).some((n) => n.status === 'pending') ||
          (p.notes || []).some((nt) => nt.status === 'pending')
      );
    }

    const stamp = new Date().toISOString().slice(0, 10);

    if (format === 'geojson') {
      const fc = {
        type: 'FeatureCollection',
        name: `penghu_vgi_${envMode}_${stamp}`,
        features: places.map((p) => {
          const primary = (p.names || []).find((n) => n.isPrimary) || (p.names || [])[0] || {};
          return {
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [p.coords.wgs84_lon, p.coords.wgs84_lat]
            },
            properties: {
              id: p.id,
              status: p.status,
              environment: envMode,
              township: p.township,
              category: p.category,
              primary_name: primary.name || '',
              all_names: (p.names || []).map((n) => `${n.name}[${n.status}]`).join(' | '),
              all_notes: (p.notes || []).map((nt) => `${nt.targetName}: ${nt.text}`).join(' || '),
              input_count: p.inputCount,
              resident_inputs: p.roleCounts.resident || 0,
              tourist_inputs: p.roleCounts.tourist || 0,
              scholar_inputs: p.roleCounts.scholar || 0,
              other_inputs: p.roleCounts.other || 0,
              created_by_role: ROLE_LABELS[p.createdByRole] || p.createdByRole,
              wgs84_lon: p.coords.wgs84_lon,
              wgs84_lat: p.coords.wgs84_lat,
              twd97_geo_lon: p.coords.twd97_geo_lon,
              twd97_geo_lat: p.coords.twd97_geo_lat,
              twd97_tm2_119_x: p.coords.twd97_tm2_119_x,
              twd97_tm2_119_y: p.coords.twd97_tm2_119_y,
              twd97_tm2_121_x: p.coords.twd97_tm2_121_x,
              twd97_tm2_121_y: p.coords.twd97_tm2_121_y,
              names_detail: p.names,
              notes_detail: p.notes
            }
          };
        })
      };
      triggerBlobDownload(
        JSON.stringify(fc, null, 2),
        'application/geo+json;charset=utf-8',
        `penghu_vgi_${scope}_${stamp}.geojson`
      );
      return;
    }

    if (format === 'json') {
      const payload = {
        exportedAt: new Date().toISOString(),
        environment: envMode,
        scope,
        coordinateSystems: {
          WGS84: 'EPSG:4326 (經度/緯度)',
          TWD97_Geographic: 'EPSG:3824 (TWD97 地理經緯度)',
          TWD97_TM2_119: 'EPSG:3825 (澎湖群島中央經線119°E 二度分帶 X/Y 公尺)',
          TWD97_TM2_121: 'EPSG:3826 (臺灣本島中央經線121°E 二度分帶 X/Y 公尺)'
        },
        places
      };
      triggerBlobDownload(
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8',
        `penghu_vgi_${scope}_${stamp}.json`
      );
      return;
    }

    if (format === 'submissions_csv') {
      const headers = [
        '點位ID',
        '點位審核狀態',
        '資料環境',
        '鄉市',
        '景點地物分類',
        'WGS84_經度(Lon)',
        'WGS84_緯度(Lat)',
        'TWD97_地理經度(EPSG:3824)',
        'TWD97_地理緯度(EPSG:3824)',
        'TWD97_TM2澎湖帶_X(EPSG:3825)',
        'TWD97_TM2澎湖帶_Y(EPSG:3825)',
        'TWD97_TM2本島帶_X(EPSG:3826)',
        'TWD97_TM2本島帶_Y(EPSG:3826)',
        '點位總輸入次數',
        '訊息類型',
        '子項目ID',
        '子項目審核狀態',
        '地名或目標對象',
        '使用習慣',
        '輸入說明或故事備註',
        '熟悉度_知道且常用',
        '熟悉度_聽過不常用',
        '熟悉度_不知道',
        '填答者身份',
        '填答者背景資訊',
        '建立時間'
      ];
      const rows = [headers.map(csvEscape).join(',')];
      for (const p of places) {
        for (const n of p.names || []) {
          rows.push(
            [
              p.id,
              p.status,
              envMode,
              p.township,
              p.category,
              p.coords.wgs84_lon,
              p.coords.wgs84_lat,
              p.coords.twd97_geo_lon,
              p.coords.twd97_geo_lat,
              p.coords.twd97_tm2_119_x,
              p.coords.twd97_tm2_119_y,
              p.coords.twd97_tm2_121_x,
              p.coords.twd97_tm2_121_y,
              p.inputCount,
              n.isPrimary ? '主地名' : '地名別稱／變體',
              n.id,
              n.status,
              n.name,
              n.usage === 'passive' ? '聽過但不常用' : '常用／會這樣稱呼',
              n.note || '',
              (n.knowledge && n.knowledge.active) || 0,
              (n.knowledge && n.knowledge.passive) || 0,
              (n.knowledge && n.knowledge.unknown) || 0,
              ROLE_LABELS[n.contributorRole] || n.contributorRole || '',
              JSON.stringify(n.contributorProfile || p.createdByProfile || {}),
              n.createdAt || p.createdAt
            ]
              .map(csvEscape)
              .join(',')
          );
        }
        for (const nt of p.notes || []) {
          rows.push(
            [
              p.id,
              p.status,
              envMode,
              p.township,
              p.category,
              p.coords.wgs84_lon,
              p.coords.wgs84_lat,
              p.coords.twd97_geo_lon,
              p.coords.twd97_geo_lat,
              p.coords.twd97_tm2_119_x,
              p.coords.twd97_tm2_119_y,
              p.coords.twd97_tm2_121_x,
              p.coords.twd97_tm2_121_y,
              p.inputCount,
              '補充備註／地名故事',
              nt.id,
              nt.status,
              nt.targetName || '',
              '',
              nt.text || '',
              '',
              '',
              '',
              ROLE_LABELS[nt.contributorRole] || nt.contributorRole || '',
              JSON.stringify(nt.contributorProfile || {}),
              nt.createdAt || p.createdAt
            ]
              .map(csvEscape)
              .join(',')
          );
        }
      }
      triggerBlobDownload(
        '\uFEFF' + rows.join('\r\n'),
        'text/csv;charset=utf-8',
        `penghu_vgi_all_messages_${scope}_${stamp}.csv`
      );
      return;
    }

    const headers = [
      '點位ID',
      '審核狀態',
      '資料環境',
      '鄉市',
      '主要地名',
      '所有地名別稱與變體',
      '景點地物分類',
      'WGS84_經度(Lon)',
      'WGS84_緯度(Lat)',
      'TWD97_地理經度(EPSG:3824)',
      'TWD97_地理緯度(EPSG:3824)',
      'TWD97_TM2澎湖帶_X(EPSG:3825)',
      'TWD97_TM2澎湖帶_Y(EPSG:3825)',
      'TWD97_TM2本島帶_X(EPSG:3826)',
      'TWD97_TM2本島帶_Y(EPSG:3826)',
      '總輸入次數(熱點權重)',
      '澎湖居民輸入數',
      '遊客輸入數',
      '學者輸入數',
      '其他身份輸入數',
      '建立者身份',
      '建立者背景資訊',
      '所有地名說明與補充故事訊息',
      '建立時間',
      '最後更新時間'
    ];
    const rows = [headers.map(csvEscape).join(',')];
    for (const p of places) {
      const primary = (p.names || []).find((n) => n.isPrimary) || (p.names || [])[0] || {};
      const variants = (p.names || [])
        .filter((n) => n !== primary)
        .map((n) => `${n.name}（${n.usage === 'passive' ? '不常用' : '常用'}／${n.status}）`)
        .join('；');
      const allMessages = [
        ...(p.names || [])
          .filter((n) => n.note)
          .map((n) => `【${n.name}｜${ROLE_LABELS[n.contributorRole] || n.contributorRole}】${n.note}`),
        ...(p.notes || []).map(
          (nt) => `【備註：${nt.targetName}｜${ROLE_LABELS[nt.contributorRole] || nt.contributorRole}】${nt.text}`
        )
      ].join(' ／ ');

      rows.push(
        [
          p.id,
          p.status,
          envMode,
          p.township,
          primary.name || '',
          variants,
          p.category,
          p.coords.wgs84_lon,
          p.coords.wgs84_lat,
          p.coords.twd97_geo_lon,
          p.coords.twd97_geo_lat,
          p.coords.twd97_tm2_119_x,
          p.coords.twd97_tm2_119_y,
          p.coords.twd97_tm2_121_x,
          p.coords.twd97_tm2_121_y,
          p.inputCount,
          p.roleCounts.resident || 0,
          p.roleCounts.tourist || 0,
          p.roleCounts.scholar || 0,
          p.roleCounts.other || 0,
          ROLE_LABELS[p.createdByRole] || p.createdByRole || '',
          JSON.stringify(p.createdByProfile || {}),
          allMessages,
          p.createdAt,
          p.updatedAt
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    triggerBlobDownload(
      '\uFEFF' + rows.join('\r\n'),
      'text/csv;charset=utf-8',
      `penghu_vgi_points_${scope}_${stamp}.csv`
    );
  }

  function getVotedMap() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.VOTED_MAP) || '{}');
    } catch {
      return {};
    }
  }

  function setVotedName(nameId, level) {
    const map = getVotedMap();
    map[nameId] = level;
    localStorage.setItem(STORAGE_KEYS.VOTED_MAP, JSON.stringify(map));
  }

  function setEnvMode(nextMode) {
    envMode = nextMode === 'production' ? 'production' : 'sandbox';
    localStorage.setItem(STORAGE_KEYS.ENV_MODE, envMode);
    return envMode;
  }

  root.PenghuStorage = {
    detectBackend,
    fetchPlaces,
    getRespondentProfile,
    saveRespondentProfile,
    createPlace,
    contributeToPlace,
    resetSandbox,
    adminLogin,
    adminLogout,
    isAdminAuthenticated,
    adminModerate,
    adminUpdatePlace,
    adminDeletePlace,
    downloadDataset,
    getVotedMap,
    setVotedName,
    getOperatorId: () => operatorId,
    getSandboxId: () => sandboxId,
    getEnvMode: () => envMode,
    setEnvMode,
    getBackendType: () => backendType,
    ROLE_LABELS
  };
})(typeof self !== 'undefined' ? self : this);
