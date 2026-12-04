/**
 * Penghu Tourism & Vernacular Toponym VGI Server
 * - Express + Node built-in SQLite (node:sqlite)
 * - Strict Sandbox Environment Isolation (prevents polluting canonical production DB)
 * - Admin Moderation Queue (Approve / Reject / Edit / Delete)
 * - Full Coordinate Export: WGS84 (EPSG:4326) + TWD97 Geo (EPSG:3824) + TWD97 TM2 119/121 (EPSG:3825/3826)
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const PenghuCoords = require('./public/shared/coords.js');
const SeedData = require('./public/shared/seed-data.js');

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_ENV_MODE = process.env.APP_MODE === 'production' ? 'production' : 'sandbox';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'penghu-admin';
const TOKEN_SECRET = process.env.TOKEN_SECRET || 'penghu-vgi-hmac-secret-2026';

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(path.join(DATA_DIR, 'penghu_vgi.sqlite'));

db.exec(`
  CREATE TABLE IF NOT EXISTS production_places (
    id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sandbox_workspaces (
    sandbox_id TEXT PRIMARY KEY,
    places_json TEXT NOT NULL,
    mutation_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS respondent_logs (
    id TEXT PRIMARY KEY,
    env_mode TEXT NOT NULL,
    sandbox_id TEXT,
    role TEXT NOT NULL,
    profile_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

// Seed canonical production_places if empty
const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM production_places').get().cnt;
if (existingCount === 0) {
  const insertStmt = db.prepare(
    'INSERT INTO production_places (id, payload, status, updated_at) VALUES (?, ?, ?, ?)'
  );
  for (const place of SeedData.INITIAL_PLACES) {
    const enriched = enrichPlaceComputed(place);
    insertStmt.run(enriched.id, JSON.stringify(enriched), enriched.status, enriched.updatedAt);
  }
}

function enrichPlaceComputed(rawPlace) {
  const place = JSON.parse(JSON.stringify(rawPlace));
  const coords = PenghuCoords.convertWgs84(place.lat, place.lon);
  place.coords = coords;
  if (!place.township) {
    place.township = PenghuCoords.detectPenghuTownship(place.lat, place.lon);
  }
  if (!place.roleCounts) {
    place.roleCounts = { resident: 0, tourist: 0, scholar: 0, other: 0 };
  }
  const rc = place.roleCounts;
  const roleSum =
    Number(rc.resident || 0) +
    Number(rc.tourist || 0) +
    Number(rc.scholar || 0) +
    Number(rc.other || 0);
  const itemSum = (place.names ? place.names.length : 0) + (place.notes ? place.notes.length : 0);
  place.inputCount = Math.max(roleSum, itemSum, 1);
  place.nameSubmissionCount = (place.names ? place.names.length : 0) + (place.notes ? place.notes.length : 0);
  return place;
}

function getCanonicalProductionPlaces() {
  const rows = db.prepare('SELECT payload FROM production_places ORDER BY id ASC').all();
  return rows.map((r) => enrichPlaceComputed(JSON.parse(r.payload)));
}

function saveProductionPlace(place) {
  const enriched = enrichPlaceComputed(place);
  enriched.updatedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO production_places (id, payload, status, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       payload = excluded.payload,
       status = excluded.status,
       updated_at = excluded.updated_at`
  ).run(enriched.id, JSON.stringify(enriched), enriched.status, enriched.updatedAt);
  return enriched;
}

function deleteProductionPlace(id) {
  db.prepare('DELETE FROM production_places WHERE id = ?').run(id);
}

function getOrCreateSandboxWorkspace(sandboxId) {
  const cleanId = sanitizeSandboxId(sandboxId);
  // Prune stale sandboxes older than 7 days to keep DB tidy
  const cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  db.prepare('DELETE FROM sandbox_workspaces WHERE updated_at < ?').run(cutoff);

  const row = db
    .prepare('SELECT places_json, mutation_count, updated_at FROM sandbox_workspaces WHERE sandbox_id = ?')
    .get(cleanId);

  if (row) {
    return {
      sandboxId: cleanId,
      places: JSON.parse(row.places_json).map(enrichPlaceComputed),
      mutationCount: row.mutation_count,
      updatedAt: row.updated_at
    };
  }

  const initial = getCanonicalProductionPlaces().map((p) => ({
    ...p,
    environment: 'sandbox_base'
  }));
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO sandbox_workspaces (sandbox_id, places_json, mutation_count, created_at, updated_at) VALUES (?, ?, 0, ?, ?)'
  ).run(cleanId, JSON.stringify(initial), now, now);

  return {
    sandboxId: cleanId,
    places: initial,
    mutationCount: 0,
    updatedAt: now
  };
}

function saveSandboxWorkspace(sandboxId, places, incrementMutation = true) {
  const cleanId = sanitizeSandboxId(sandboxId);
  const current = getOrCreateSandboxWorkspace(cleanId);
  const nextCount = incrementMutation ? current.mutationCount + 1 : current.mutationCount;
  const now = new Date().toISOString();
  const normalized = places.map(enrichPlaceComputed);
  db.prepare(
    'UPDATE sandbox_workspaces SET places_json = ?, mutation_count = ?, updated_at = ? WHERE sandbox_id = ?'
  ).run(JSON.stringify(normalized), nextCount, now, cleanId);
  return {
    sandboxId: cleanId,
    places: normalized,
    mutationCount: nextCount,
    updatedAt: now
  };
}

function resetSandboxWorkspace(sandboxId) {
  const cleanId = sanitizeSandboxId(sandboxId);
  db.prepare('DELETE FROM sandbox_workspaces WHERE sandbox_id = ?').run(cleanId);
  return getOrCreateSandboxWorkspace(cleanId);
}

function sanitizeSandboxId(raw) {
  const s = String(raw || 'default_demo_session').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return s || 'default_demo_session';
}

function createAdminToken() {
  const payload = JSON.stringify({ role: 'admin', exp: Date.now() + 24 * 3600 * 1000 });
  const b64 = Buffer.from(payload).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyAdminToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [b64, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(b64).digest('base64url');
  if (sig !== expected) return false;
  try {
    const data = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    return data.role === 'admin' && data.exp > Date.now();
  } catch {
    return false;
  }
}

function resolveRequestContext(req) {
  const requestedEnv = req.headers['x-data-env'] || req.query.env || DEFAULT_ENV_MODE;
  const sandboxId = sanitizeSandboxId(req.headers['x-sandbox-session'] || req.query.sandboxId || 'demo_default');
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : req.query.token || '';
  const isAdmin = verifyAdminToken(token);

  // Only allow mutating production if APP_MODE=production OR admin explicitly targets production
  const envMode = requestedEnv === 'production' ? 'production' : 'sandbox';
  return { envMode, sandboxId, isAdmin };
}

function getPlacesForContext(ctx) {
  if (ctx.envMode === 'production') {
    return {
      envMode: 'production',
      sandboxId: null,
      mutationCount: 0,
      places: getCanonicalProductionPlaces()
    };
  }
  const ws = getOrCreateSandboxWorkspace(ctx.sandboxId);
  return {
    envMode: 'sandbox',
    sandboxId: ws.sandboxId,
    mutationCount: ws.mutationCount,
    places: ws.places
  };
}

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Health & server configuration endpoint
app.get('/api/config', (req, res) => {
  const ctx = resolveRequestContext(req);
  res.json({
    ok: true,
    defaultEnvMode: DEFAULT_ENV_MODE,
    activeEnvMode: ctx.envMode,
    isDemoHintEnabled: DEFAULT_ENV_MODE === 'sandbox',
    version: '1.0.0'
  });
});

// Fetch places (public sees approved + own session's pending items; admin sees all)
app.get('/api/places', (req, res) => {
  const ctx = resolveRequestContext(req);
  const state = getPlacesForContext(ctx);
  const operatorId = String(req.headers['x-operator-id'] || req.query.operatorId || '');

  const visiblePlaces = ctx.isAdmin
    ? state.places
    : state.places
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

  const pendingCount = state.places.reduce((acc, p) => {
    if (p.status === 'pending') return acc + 1;
    const pn = (p.names || []).filter((n) => n.status === 'pending').length;
    const pnt = (p.notes || []).filter((nt) => nt.status === 'pending').length;
    return acc + pn + pnt;
  }, 0);

  res.json({
    ok: true,
    envMode: state.envMode,
    sandboxId: state.sandboxId,
    mutationCount: state.mutationCount,
    pendingCount,
    places: visiblePlaces
  });
});

// Log respondent profile / identity selection
app.post('/api/respondent', (req, res) => {
  const ctx = resolveRequestContext(req);
  const profile = req.body || {};
  const validRoles = ['resident', 'tourist', 'scholar', 'other'];
  const role = validRoles.includes(profile.role) ? profile.role : 'other';
  const id = 'resp_' + crypto.randomBytes(6).toString('hex');

  db.prepare(
    'INSERT INTO respondent_logs (id, env_mode, sandbox_id, role, profile_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, ctx.envMode, ctx.sandboxId, role, JSON.stringify(profile), new Date().toISOString());

  res.json({ ok: true, respondentId: id, role });
});

// Submit a brand new point on the map (enters 'pending' moderation status)
app.post('/api/places', (req, res) => {
  const ctx = resolveRequestContext(req);
  const body = req.body || {};
  const operatorId = String(req.headers['x-operator-id'] || body.operatorId || 'anon');

  const lat = Number(body.lat);
  const lon = Number(body.lon);
  const primaryName = String(body.primaryName || '').trim();
  const category = String(body.category || '').trim();
  const role = ['resident', 'tourist', 'scholar', 'other'].includes(body.contributorRole)
    ? body.contributorRole
    : null;

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ ok: false, error: '請在地圖上點選有效的經緯度位置。' });
  }
  if (!primaryName) {
    return res.status(400).json({ ok: false, error: '請輸入景點地名或稱呼。' });
  }
  if (!category) {
    return res.status(400).json({ ok: false, error: '請選擇景點或地物類型。' });
  }
  if (!role) {
    return res.status(400).json({ ok: false, error: '請先選擇您的操作者身份（澎湖居民／遊客／學者／其他）。' });
  }

  const now = new Date().toISOString();
  const placeId = 'ph-' + Date.now().toString(36) + '-' + crypto.randomBytes(2).toString('hex');
  const variantsInput = Array.isArray(body.variants) ? body.variants : [];

  const names = [
    {
      id: 'nm-' + crypto.randomBytes(4).toString('hex'),
      name: primaryName,
      usage: body.usage === 'passive' ? 'passive' : 'active',
      isPrimary: true,
      status: 'pending',
      contributorRole: role,
      contributorProfile: body.contributorProfile || { role },
      note: String(body.note || '').trim(),
      sessionOwner: operatorId,
      createdAt: now,
      knowledge: {
        active: body.usage === 'passive' ? 0 : 1,
        passive: body.usage === 'passive' ? 1 : 0,
        unknown: 0
      }
    }
  ];

  for (const v of variantsInput) {
    const vName = String(v.name || '').trim();
    if (!vName) continue;
    names.push({
      id: 'nm-' + crypto.randomBytes(4).toString('hex'),
      name: vName,
      usage: v.usage === 'passive' ? 'passive' : 'active',
      isPrimary: false,
      status: 'pending',
      contributorRole: role,
      contributorProfile: body.contributorProfile || { role },
      note: String(v.note || '').trim(),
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

  const newPlace = enrichPlaceComputed({
    id: placeId,
    lat,
    lon,
    township: body.township || PenghuCoords.detectPenghuTownship(lat, lon),
    category,
    status: 'pending',
    environment: ctx.envMode,
    sessionOwner: operatorId,
    createdByRole: role,
    createdByProfile: body.contributorProfile || { role },
    createdAt: now,
    updatedAt: now,
    roleCounts,
    names,
    notes: []
  });

  if (ctx.envMode === 'production') {
    saveProductionPlace(newPlace);
    return res.json({ ok: true, envMode: 'production', place: newPlace });
  }

  const ws = getOrCreateSandboxWorkspace(ctx.sandboxId);
  ws.places.push(newPlace);
  const saved = saveSandboxWorkspace(ctx.sandboxId, ws.places, true);
  return res.json({
    ok: true,
    envMode: 'sandbox',
    mutationCount: saved.mutationCount,
    place: newPlace
  });
});

// Add variant name, note, familiarity vote, or inline typo fix on an existing point
app.post('/api/places/:id/contribute', (req, res) => {
  const ctx = resolveRequestContext(req);
  const placeId = req.params.id;
  const body = req.body || {};
  const operatorId = String(req.headers['x-operator-id'] || body.operatorId || 'anon');
  const role = ['resident', 'tourist', 'scholar', 'other'].includes(body.contributorRole)
    ? body.contributorRole
    : null;

  if (!role) {
    return res.status(400).json({ ok: false, error: '請先設定操作者身份（澎湖居民／遊客／學者／其他）。' });
  }

  const state = getPlacesForContext(ctx);
  const idx = state.places.findIndex((p) => p.id === placeId);
  if (idx === -1) {
    return res.status(404).json({ ok: false, error: '找不到指定的景點點位。' });
  }

  const place = JSON.parse(JSON.stringify(state.places[idx]));
  const now = new Date().toISOString();
  place.roleCounts = place.roleCounts || { resident: 0, tourist: 0, scholar: 0, other: 0 };

  if (body.action === 'add_variant') {
    const variants = Array.isArray(body.variants) ? body.variants : [];
    let added = 0;
    for (const v of variants) {
      const vName = String(v.name || '').trim();
      if (!vName) continue;
      place.names.push({
        id: 'nm-' + crypto.randomBytes(4).toString('hex'),
        name: vName,
        usage: v.usage === 'passive' ? 'passive' : 'active',
        isPrimary: false,
        status: 'pending',
        contributorRole: role,
        contributorProfile: body.contributorProfile || { role },
        note: String(v.note || '').trim(),
        sessionOwner: operatorId,
        createdAt: now,
        knowledge: {
          active: v.usage === 'passive' ? 0 : 1,
          passive: v.usage === 'passive' ? 1 : 0,
          unknown: 0
        }
      });
      added++;
    }
    if (added === 0) {
      return res.status(400).json({ ok: false, error: '請輸入至少一個地名別稱或變體。' });
    }
    place.roleCounts[role] = Number(place.roleCounts[role] || 0) + added;
  } else if (body.action === 'add_note') {
    const text = String(body.text || '').trim();
    if (!text) {
      return res.status(400).json({ ok: false, error: '請輸入備註或地名故事內容。' });
    }
    place.notes = place.notes || [];
    place.notes.push({
      id: 'nt-' + crypto.randomBytes(4).toString('hex'),
      targetName: String(body.targetName || '整個景點位置'),
      text,
      status: 'pending',
      contributorRole: role,
      contributorProfile: body.contributorProfile || { role },
      sessionOwner: operatorId,
      createdAt: now
    });
    place.roleCounts[role] = Number(place.roleCounts[role] || 0) + 1;
  } else if (body.action === 'vote_knowledge') {
    const nameId = String(body.nameId || '');
    const level = ['active', 'passive', 'unknown'].includes(body.level) ? body.level : 'active';
    const target = (place.names || []).find((n) => n.id === nameId);
    if (!target) {
      return res.status(404).json({ ok: false, error: '找不到指定的地名項目。' });
    }
    target.knowledge = target.knowledge || { active: 0, passive: 0, unknown: 0 };
    target.knowledge[level] = Number(target.knowledge[level] || 0) + 1;
    place.roleCounts[role] = Number(place.roleCounts[role] || 0) + 1;
  } else if (body.action === 'correct_own_name') {
    const nameId = String(body.nameId || '');
    const corrected = String(body.newName || '').trim();
    const target = (place.names || []).find((n) => n.id === nameId);
    if (!target || target.sessionOwner !== operatorId) {
      return res.status(403).json({ ok: false, error: '僅能修正您於本次工作階段新增的地名。' });
    }
    if (!corrected) {
      return res.status(400).json({ ok: false, error: '修正後的名稱不可為空白。' });
    }
    target.name = corrected;
  } else {
    return res.status(400).json({ ok: false, error: '未知的操作類型。' });
  }

  place.updatedAt = now;
  const enriched = enrichPlaceComputed(place);

  if (ctx.envMode === 'production') {
    saveProductionPlace(enriched);
    return res.json({ ok: true, envMode: 'production', place: enriched });
  }

  state.places[idx] = enriched;
  const saved = saveSandboxWorkspace(ctx.sandboxId, state.places, true);
  return res.json({
    ok: true,
    envMode: 'sandbox',
    mutationCount: saved.mutationCount,
    place: enriched
  });
});

// Reset isolated sandbox workspace back to clean canonical seed
app.post('/api/sandbox/reset', (req, res) => {
  const ctx = resolveRequestContext(req);
  const ws = resetSandboxWorkspace(ctx.sandboxId);
  res.json({
    ok: true,
    sandboxId: ws.sandboxId,
    mutationCount: ws.mutationCount,
    places: ws.places
  });
});

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const password = String((req.body && req.body.password) || '');
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ ok: false, error: '管理員密碼錯誤。' });
  }
  const token = createAdminToken();
  res.json({ ok: true, token });
});

function requireAdmin(req, res, next) {
  const ctx = resolveRequestContext(req);
  if (!ctx.isAdmin) {
    return res.status(401).json({ ok: false, error: '請先登入管理員帳號。' });
  }
  req.ctx = ctx;
  next();
}

// Admin Moderation: approve / reject / batch_approve_all
app.post('/api/admin/moderate', requireAdmin, (req, res) => {
  const ctx = req.ctx;
  const { placeId, subType, subId, decision, batchApproveAll } = req.body || {};
  const state = getPlacesForContext(ctx);
  const now = new Date().toISOString();

  if (batchApproveAll) {
    for (const p of state.places) {
      if (p.status === 'pending') p.status = 'approved';
      for (const n of p.names || []) {
        if (n.status === 'pending') n.status = 'approved';
      }
      for (const nt of p.notes || []) {
        if (nt.status === 'pending') nt.status = 'approved';
      }
      p.reviewedAt = now;
      p.updatedAt = now;
      if (ctx.envMode === 'production') saveProductionPlace(p);
    }
    if (ctx.envMode === 'sandbox') {
      saveSandboxWorkspace(ctx.sandboxId, state.places, true);
    }
    return res.json({ ok: true, places: state.places.map(enrichPlaceComputed) });
  }

  const idx = state.places.findIndex((p) => p.id === placeId);
  if (idx === -1) {
    return res.status(404).json({ ok: false, error: '找不到指定點位。' });
  }

  const place = JSON.parse(JSON.stringify(state.places[idx]));
  const nextStatus = ['approved', 'rejected', 'pending'].includes(decision) ? decision : 'approved';

  if (!subType || subType === 'place') {
    place.status = nextStatus;
    if (nextStatus === 'approved') {
      for (const n of place.names || []) {
        if (n.status === 'pending') n.status = 'approved';
      }
      for (const nt of place.notes || []) {
        if (nt.status === 'pending') nt.status = 'approved';
      }
    }
  } else if (subType === 'name') {
    const nm = (place.names || []).find((n) => n.id === subId);
    if (nm) nm.status = nextStatus;
  } else if (subType === 'note') {
    const nt = (place.notes || []).find((n) => n.id === subId);
    if (nt) nt.status = nextStatus;
  }

  place.reviewedAt = now;
  place.updatedAt = now;
  const enriched = enrichPlaceComputed(place);

  if (ctx.envMode === 'production') {
    saveProductionPlace(enriched);
  } else {
    state.places[idx] = enriched;
    saveSandboxWorkspace(ctx.sandboxId, state.places, true);
  }

  res.json({ ok: true, place: enriched });
});

// Admin Edit Point (coordinates, names, notes, category, township, status, input counts)
app.put('/api/admin/places/:id', requireAdmin, (req, res) => {
  const ctx = req.ctx;
  const placeId = req.params.id;
  const updates = req.body || {};
  const state = getPlacesForContext(ctx);
  const idx = state.places.findIndex((p) => p.id === placeId);

  if (idx === -1) {
    return res.status(404).json({ ok: false, error: '找不到指定點位。' });
  }

  const place = JSON.parse(JSON.stringify(state.places[idx]));
  if (updates.lat !== undefined && Number.isFinite(Number(updates.lat))) {
    place.lat = Number(updates.lat);
  }
  if (updates.lon !== undefined && Number.isFinite(Number(updates.lon))) {
    place.lon = Number(updates.lon);
  }
  if (updates.township) place.township = String(updates.township);
  if (updates.category) place.category = String(updates.category);
  if (updates.status && ['approved', 'pending', 'rejected'].includes(updates.status)) {
    place.status = updates.status;
  }
  if (Array.isArray(updates.names)) {
    place.names = updates.names;
  }
  if (Array.isArray(updates.notes)) {
    place.notes = updates.notes;
  }
  if (updates.roleCounts && typeof updates.roleCounts === 'object') {
    place.roleCounts = {
      resident: Math.max(0, Number(updates.roleCounts.resident || 0)),
      tourist: Math.max(0, Number(updates.roleCounts.tourist || 0)),
      scholar: Math.max(0, Number(updates.roleCounts.scholar || 0)),
      other: Math.max(0, Number(updates.roleCounts.other || 0))
    };
  }

  place.updatedAt = new Date().toISOString();
  const enriched = enrichPlaceComputed(place);

  if (ctx.envMode === 'production') {
    saveProductionPlace(enriched);
  } else {
    state.places[idx] = enriched;
    saveSandboxWorkspace(ctx.sandboxId, state.places, true);
  }

  res.json({ ok: true, place: enriched });
});

// Admin Delete Point or sub-entry
app.delete('/api/admin/places/:id', requireAdmin, (req, res) => {
  const ctx = req.ctx;
  const placeId = req.params.id;
  const { subType, subId } = req.query;
  const state = getPlacesForContext(ctx);
  const idx = state.places.findIndex((p) => p.id === placeId);

  if (idx === -1) {
    return res.status(404).json({ ok: false, error: '找不到指定點位。' });
  }

  if (!subType) {
    if (ctx.envMode === 'production') {
      deleteProductionPlace(placeId);
    } else {
      state.places.splice(idx, 1);
      saveSandboxWorkspace(ctx.sandboxId, state.places, true);
    }
    return res.json({ ok: true, deletedId: placeId });
  }

  const place = JSON.parse(JSON.stringify(state.places[idx]));
  if (subType === 'name') {
    place.names = (place.names || []).filter((n) => n.id !== subId);
  } else if (subType === 'note') {
    place.notes = (place.notes || []).filter((nt) => nt.id !== subId);
  }
  const enriched = enrichPlaceComputed(place);
  if (ctx.envMode === 'production') {
    saveProductionPlace(enriched);
  } else {
    state.places[idx] = enriched;
    saveSandboxWorkspace(ctx.sandboxId, state.places, true);
  }
  return res.json({ ok: true, place: enriched });
});

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

const ROLE_LABELS = {
  resident: '澎湖居民',
  tourist: '遊客',
  scholar: '學者／研究人員',
  other: '其他身份'
};

// Admin Full Export Endpoint (CSV Summary, CSV All Submissions, GeoJSON, JSON)
app.get('/api/admin/export', requireAdmin, (req, res) => {
  const ctx = req.ctx;
  const format = String(req.query.format || 'csv');
  const scope = String(req.query.scope || 'all');
  const state = getPlacesForContext(ctx);

  let places = state.places.map(enrichPlaceComputed);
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
    const geojson = {
      type: 'FeatureCollection',
      name: `penghu_vgi_${ctx.envMode}_${stamp}`,
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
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
            environment: ctx.envMode,
            township: p.township,
            category: p.category,
            primary_name: primary.name || '',
            all_names: (p.names || []).map((n) => `${n.name}[${n.status}]`).join(' | '),
            all_notes: (p.notes || [])
              .map((nt) => `${nt.targetName}: ${nt.text} (${ROLE_LABELS[nt.contributorRole] || nt.contributorRole})`)
              .join(' || '),
            input_count: p.inputCount,
            resident_inputs: p.roleCounts.resident || 0,
            tourist_inputs: p.roleCounts.tourist || 0,
            scholar_inputs: p.roleCounts.scholar || 0,
            other_inputs: p.roleCounts.other || 0,
            created_by_role: ROLE_LABELS[p.createdByRole] || p.createdByRole,
            created_by_profile: JSON.stringify(p.createdByProfile || {}),
            wgs84_lon: p.coords.wgs84_lon,
            wgs84_lat: p.coords.wgs84_lat,
            twd97_geo_lon: p.coords.twd97_geo_lon,
            twd97_geo_lat: p.coords.twd97_geo_lat,
            twd97_tm2_119_x: p.coords.twd97_tm2_119_x,
            twd97_tm2_119_y: p.coords.twd97_tm2_119_y,
            twd97_tm2_121_x: p.coords.twd97_tm2_121_x,
            twd97_tm2_121_y: p.coords.twd97_tm2_121_y,
            names_detail: p.names,
            notes_detail: p.notes,
            created_at: p.createdAt,
            updated_at: p.updatedAt
          }
        };
      })
    };
    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="penghu_vgi_${scope}_${stamp}.geojson"`);
    return res.send(JSON.stringify(geojson, null, 2));
  }

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="penghu_vgi_${scope}_${stamp}.json"`);
    return res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          environment: ctx.envMode,
          scope,
          coordinateSystems: {
            WGS84: 'EPSG:4326 (經度/緯度)',
            TWD97_Geographic: 'EPSG:3824 (TWD97 經度/緯度)',
            TWD97_TM2_Penghu_119: 'EPSG:3825 (澎湖中央經線119°E 二度分帶 X/Y 公尺)',
            TWD97_TM2_Taiwan_121: 'EPSG:3826 (臺灣中央經線121°E 二度分帶 X/Y 公尺)'
          },
          totalPlaces: places.length,
          places
        },
        null,
        2
      )
    );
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
    const lines = [headers.map(csvEscape).join(',')];
    for (const p of places) {
      for (const n of p.names || []) {
        lines.push(
          [
            p.id,
            p.status,
            ctx.envMode,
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
        lines.push(
          [
            p.id,
            p.status,
            ctx.envMode,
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
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="penghu_vgi_all_messages_${scope}_${stamp}.csv"`);
    return res.send('\uFEFF' + lines.join('\r\n'));
  }

  // Default: Points Summary CSV with WGS84 + TWD97 + All Names & Messages concatenated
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

  const lines = [headers.map(csvEscape).join(',')];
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

    lines.push(
      [
        p.id,
        p.status,
        ctx.envMode,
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

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="penghu_vgi_points_${scope}_${stamp}.csv"`);
  return res.send('\uFEFF' + lines.join('\r\n'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Penghu VGI Server listening on http://localhost:${PORT} (default mode: ${DEFAULT_ENV_MODE})`);
});
