/**
 * 澎湖活地名 VGI — Main Application Controller (app.js)
 * Faithful to TUL Živá jména (https://mapy.fp.tul.cz/app/zj-demo/)
 * Enhanced with Penghu Tourism Taxonomy, Input-Count Heatmap, Respondent Identity,
 * Sandbox Isolation, Admin Moderation Queue, and WGS84 + TWD97 Coordinate Exports.
 */
(function () {
  const Coords = window.PenghuCoords;
  const Seed = window.PenghuSeedData;
  const Storage = window.PenghuStorage;

  const state = {
    places: [],
    pendingCount: 0,
    mutationCount: 0,
    envMode: 'sandbox',
    respondent: null,
    pendingNextAction: null,

    // Map & Visualization state
    basemapKey: 'osm_muted',
    vizMode: 'clusters', // 'clusters' | 'heatmap' | 'both'
    heatRoleFilter: 'all',
    heatRadius: 34,
    activeTownship: 'all',

    // Sidebar state: 'home' | 'placing' | 'new_form' | 'detail'
    panelView: 'home',
    detailSubView: 'overview', // 'overview' | 'add_note' | 'add_variant' | 'knowledge'
    editingNameId: null,
    selectedPlaceId: null,
    draftCoords: null, // { lat, lon }
    draftVariants: [], // [{ name, usage, note }]

    // Directory filter in home view
    listSearch: '',
    listRoleFilter: 'all',

    // Admin modal state
    adminTab: 'pending', // 'pending' | 'manage' | 'export' | 'edit_place'
    adminSearch: '',
    adminStatusFilter: 'all',
    adminExportScope: 'all',
    adminEditingPlaceId: null
  };

  let map = null;
  let baseLayers = {};
  let clusterGroup = null;
  let heatLayer = null;
  let markerById = new Map();
  let newPointMarker = null;

  /* ==========================================================================
     HTML Escaping & Formatting Helpers
     ========================================================================== */
  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const stack = document.getElementById('toast_stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast-msg ${type === 'success' ? 'toast-success' : type === 'warn' ? 'toast-warn' : ''}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function roleBadgeHtml(role) {
    const label = Storage.ROLE_LABELS[role] || '其他身份';
    const cls =
      role === 'resident'
        ? 'badge-role-resident'
        : role === 'tourist'
        ? 'badge-role-tourist'
        : role === 'scholar'
        ? 'badge-role-scholar'
        : 'badge-role-other';
    return `<span class="badge ${cls}">${esc(label)}</span>`;
  }

  function statusBadgeHtml(status) {
    if (status === 'approved') return '<span class="badge badge-approved">已核准公布</span>';
    if (status === 'rejected') return '<span class="badge badge-rejected">已退回隱藏</span>';
    return '<span class="badge badge-pending">待審核</span>';
  }

  function getPrimaryNameObj(place) {
    const names = place.names || [];
    return names.find((n) => n.isPrimary) || names[0] || { name: '未命名景點', status: place.status };
  }

  function formatProfileSummary(profile) {
    if (!profile) return '匿名填答者';
    const parts = [];
    if (profile.residenceTownship) parts.push(`居住：${profile.residenceTownship}`);
    if (profile.yearsKnown !== undefined && profile.yearsKnown !== '') parts.push(`熟悉 ${profile.yearsKnown} 年`);
    if (profile.visitCount !== undefined && profile.visitCount !== '') parts.push(`造訪 ${profile.visitCount} 次`);
    if (profile.researchField) parts.push(`領域：${profile.researchField}`);
    if (profile.roleDetail) parts.push(`說明：${profile.roleDetail}`);
    if (profile.gender) parts.push(profile.gender);
    if (profile.birthYear) parts.push(`${profile.birthYear}年生`);
    if (profile.education) parts.push(profile.education);
    return parts.length ? parts.join(' · ') : '已完成基本身份確認';
  }

  /* ==========================================================================
     Map Initialization, Layers, Markers & Heatmap
     ========================================================================== */
  function initMap() {
    map = L.map('mapa', {
      center: [23.565, 119.575],
      zoom: 11,
      minZoom: 9,
      maxZoom: 19,
      zoomControl: true
    });

    baseLayers = {
      osm_muted: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        className: 'tiles-muted',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | 澎湖活地名 VGI'
      }),
      nlsc_emap: L.tileLayer(
        'https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}',
        {
          maxZoom: 19,
          className: 'tiles-muted',
          attribution: '&copy; 內政部國土測繪中心 NLSC | 澎湖活地名 VGI'
        }
      ),
      satellite: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          attribution: '&copy; Esri World Imagery | 澎湖活地名 VGI'
        }
      )
    };

    baseLayers.osm_muted.addTo(map);

    // Penghu study area boundary polygon (matching zj-demo study boundary cue)
    L.polygon(Coords.PENGHU_STUDY_BOUNDARY, {
      color: '#d9483b',
      weight: 1.8,
      opacity: 0.68,
      dashArray: '6, 5',
      fillColor: '#d9483b',
      fillOpacity: 0.015,
      interactive: false
    }).addTo(map);

    // MarkerCluster configured in zj-demo dark-navy style
    clusterGroup = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 46,
      spiderfyOnMaxZoom: true,
      iconCreateFunction(cluster) {
        const count = cluster.getChildCount();
        const size = count >= 30 ? 48 : count >= 10 ? 42 : 36;
        return L.divIcon({
          html: `<div class="zj-cluster-outer"><div class="zj-cluster-inner">${count}</div></div>`,
          className: 'zj-cluster-wrap',
          iconSize: L.point(size, size)
        });
      }
    });

    map.addLayer(clusterGroup);

    // Live coordinate bar update
    map.on('mousemove', (e) => {
      updateLiveCoordBar(e.latlng.lat, e.latlng.lng);
    });

    // Map click handler for placing a new point
    map.on('click', (e) => {
      if (state.panelView === 'placing' || state.panelView === 'new_form') {
        placeOrMoveDraftMarker(e.latlng.lat, e.latlng.lng);
      }
    });

    renderTownshipChips();
  }

  function updateLiveCoordBar(lat, lon) {
    const el = document.getElementById('coord_live_bar');
    if (!el) return;
    const c = Coords.convertWgs84(lat, lon);
    el.textContent = `WGS84: ${c.wgs84_lat.toFixed(5)}, ${c.wgs84_lon.toFixed(5)} ｜ TWD97(澎湖119): ${Math.round(
      c.twd97_tm2_119_x
    )}, ${Math.round(c.twd97_tm2_119_y)}`;
  }

  function renderTownshipChips() {
    const bar = document.getElementById('township_jump_bar');
    if (!bar) return;
    bar.innerHTML = Coords.PENGHU_TOWNSHIPS.map(
      (t) =>
        `<button type="button" class="township-chip ${
          state.activeTownship === t.id ? 'active' : ''
        }" data-township-id="${esc(t.id)}">${esc(t.name)}</button>`
    ).join('');

    bar.querySelectorAll('.township-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-township-id');
        state.activeTownship = id;
        const target = Coords.PENGHU_TOWNSHIPS.find((t) => t.id === id);
        if (target && map) {
          map.flyTo(target.center, target.zoom, { duration: 0.65 });
        }
        renderTownshipChips();
        if (state.panelView === 'home') renderSidePanel();
      });
    });
  }

  function switchBasemap(key) {
    if (!baseLayers[key] || key === state.basemapKey) return;
    map.removeLayer(baseLayers[state.basemapKey]);
    baseLayers[key].addTo(map);
    state.basemapKey = key;

    document.querySelectorAll('.basemap-option').forEach((opt) => {
      opt.classList.toggle('active', opt.getAttribute('data-basemap') === key);
    });

    const preview = document.getElementById('basemap_thumb_preview');
    const label = document.getElementById('basemap_thumb_label');
    if (key === 'satellite') {
      preview.classList.add('is-street-preview');
      label.textContent = '街道底圖';
    } else {
      preview.classList.remove('is-street-preview');
      label.textContent = '衛星影像';
    }
  }

  function getPointHeatWeight(place) {
    if (state.heatRoleFilter === 'all') {
      return Number(place.inputCount || 1);
    }
    const rc = place.roleCounts || {};
    return Number(rc[state.heatRoleFilter] || 0);
  }

  function refreshMapLayers() {
    if (!map || !clusterGroup) return;

    clusterGroup.clearLayers();
    markerById.clear();

    // Only plot approved places + current session's pending places on main map
    const mappable = state.places.filter((p) => p.status !== 'rejected');

    for (const p of mappable) {
      const isSelected = p.id === state.selectedPlaceId;
      const isPending = p.status === 'pending';
      const primary = getPrimaryNameObj(p);
      const extraCount = Math.max(0, (p.names || []).length - 1);
      const labelText =
        `${primary.name}` +
        (extraCount > 0 ? ` (+${extraCount})` : '') +
        (isPending ? ' [待審]' : '');

      const marker = L.marker([p.lat, p.lon], {
        icon: L.divIcon({
          className: 'zj-point-icon',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          html: `<div class="zj-point-circle ${isSelected ? 'is-selected' : ''} ${
            isPending ? 'is-pending' : ''
          }"><span class="zj-point-dot"></span></div>`
        })
      });

      marker.bindTooltip(esc(labelText), {
        permanent: true,
        direction: 'top',
        offset: [0, -11],
        className: `zj-label-tooltip ${isPending ? 'is-pending-label' : ''}`
      });

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (state.panelView === 'placing') {
          // Allow clicking near existing place or selecting it
        }
        selectExistingPlace(p.id);
      });

      markerById.set(p.id, marker);
      clusterGroup.addLayer(marker);
    }

    // Build Input-Count Heatmap Layer
    if (heatLayer) {
      map.removeLayer(heatLayer);
      heatLayer = null;
    }

    const weightedPlaces = mappable
      .map((p) => ({ place: p, weight: getPointHeatWeight(p) }))
      .filter((item) => item.weight > 0);

    const maxWeight = weightedPlaces.reduce((mx, i) => Math.max(mx, i.weight), 1);
    const totalInputs = weightedPlaces.reduce((sum, i) => sum + i.weight, 0);

    const heatData = weightedPlaces.map((item) => [
      item.place.lat,
      item.place.lon,
      Math.max(0.18, item.weight / maxWeight)
    ]);

    heatLayer = L.heatLayer(heatData, {
      radius: state.heatRadius,
      blur: Math.round(state.heatRadius * 0.68),
      maxZoom: 15,
      max: 1.0,
      minOpacity: 0.3,
      gradient: {
        0.2: '#2b83ba',
        0.42: '#80cdc1',
        0.65: '#fee08b',
        0.84: '#f46d43',
        1.0: '#b2182b'
      }
    });

    // Toggle active layers according to vizMode
    if (state.vizMode === 'clusters') {
      if (!map.hasLayer(clusterGroup)) map.addLayer(clusterGroup);
    } else if (state.vizMode === 'heatmap') {
      if (map.hasLayer(clusterGroup)) map.removeLayer(clusterGroup);
      heatLayer.addTo(map);
    } else if (state.vizMode === 'both') {
      if (!map.hasLayer(clusterGroup)) map.addLayer(clusterGroup);
      heatLayer.addTo(map);
    }

    // Update Heatmap Legend readouts
    const heatPanel = document.getElementById('heatmap_control_panel');
    heatPanel.classList.toggle('visible', state.vizMode === 'heatmap' || state.vizMode === 'both');
    document.getElementById('heat_summary_stat').textContent = `${weightedPlaces.length} 點 · 共 ${totalInputs} 次輸入`;
    document.getElementById('heat_mid_label').textContent = `中頻 (${Math.max(2, Math.round(maxWeight / 2))} 次)`;
    document.getElementById('heat_max_label').textContent = `最高 (${maxWeight} 次)`;
  }

  function updateSelectedMarkerHighlight() {
    for (const [id, marker] of markerById.entries()) {
      const p = state.places.find((item) => item.id === id);
      if (!p) continue;
      const isSelected = id === state.selectedPlaceId;
      const isPending = p.status === 'pending';
      marker.setIcon(
        L.divIcon({
          className: 'zj-point-icon',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          html: `<div class="zj-point-circle ${isSelected ? 'is-selected' : ''} ${
            isPending ? 'is-pending' : ''
          }"><span class="zj-point-dot"></span></div>`
        })
      );
    }
  }

  /* ==========================================================================
     Placing Draggable New Point Marker (zj-demo #novy_objekt flow)
     ========================================================================== */
  function clearDraftMarker() {
    if (newPointMarker && map) {
      map.removeLayer(newPointMarker);
      newPointMarker = null;
    }
    document.getElementById('mapa').classList.remove('placing-cursor');
  }

  function startNewPointPlacement() {
    if (!ensureOperatorIdentity(() => startNewPointPlacement())) {
      return;
    }
    state.selectedPlaceId = null;
    state.draftCoords = null;
    state.draftVariants = [];
    state.panelView = 'placing';
    clearDraftMarker();
    updateSelectedMarkerHighlight();
    document.getElementById('mapa').classList.add('placing-cursor');
    renderSidePanel();
  }

  function placeOrMoveDraftMarker(lat, lon) {
    const cleanLat = Number(lat.toFixed(6));
    const cleanLon = Number(lon.toFixed(6));
    state.draftCoords = { lat: cleanLat, lon: cleanLon };
    updateLiveCoordBar(cleanLat, cleanLon);

    if (!newPointMarker) {
      newPointMarker = L.marker([cleanLat, cleanLon], {
        draggable: true,
        icon: L.divIcon({
          className: 'zj-new-pin-wrap',
          iconSize: [30, 30],
          iconAnchor: [15, 15],
          html: '<div class="zj-new-pin-ring"><span class="zj-new-pin-core"></span></div>'
        })
      }).addTo(map);

      newPointMarker.on('dragend', () => {
        const pos = newPointMarker.getLatLng();
        state.draftCoords = {
          lat: Number(pos.lat.toFixed(6)),
          lon: Number(pos.lng.toFixed(6))
        };
        syncDraftCoordInputs();
      });
    } else {
      newPointMarker.setLatLng([cleanLat, cleanLon]);
    }

    document.getElementById('mapa').classList.remove('placing-cursor');

    if (state.panelView !== 'new_form') {
      state.panelView = 'new_form';
      renderSidePanel();
    } else {
      syncDraftCoordInputs();
    }
  }

  function syncDraftCoordInputs() {
    if (!state.draftCoords) return;
    const c = Coords.convertWgs84(state.draftCoords.lat, state.draftCoords.lon);
    const latInput = document.getElementById('new_lat_input');
    const lonInput = document.getElementById('new_lon_input');
    const twdDisplay = document.getElementById('new_twd97_readout');
    const townSelect = document.getElementById('new_township_select');

    if (latInput) latInput.value = c.wgs84_lat;
    if (lonInput) lonInput.value = c.wgs84_lon;
    if (twdDisplay) {
      twdDisplay.innerHTML = `
        <div>TWD97 澎湖119 X: <strong>${c.twd97_tm2_119_x}</strong></div>
        <div>TWD97 澎湖119 Y: <strong>${c.twd97_tm2_119_y}</strong></div>
        <div>TWD97 本島121 X: ${c.twd97_tm2_121_x}</div>
        <div>TWD97 本島121 Y: ${c.twd97_tm2_121_y}</div>
      `;
    }
    if (townSelect) {
      townSelect.value = Coords.detectPenghuTownship(c.wgs84_lat, c.wgs84_lon);
    }
  }

  /* ==========================================================================
     Operator Identity & Respondent Modal (Requirement #4)
     ========================================================================== */
  function ensureOperatorIdentity(resumeCallback) {
    if (state.respondent && state.respondent.role) {
      return true;
    }
    state.pendingNextAction = resumeCallback || null;
    showToast('請先選擇您的操作者身份（澎湖居民／遊客／學者／其他）', 'warn');
    openRespondentModal();
    return false;
  }

  function renderIdentityBar() {
    const box = document.getElementById('identity_bar');
    const summary = document.getElementById('identity_summary_text');
    const activeRole = state.respondent ? state.respondent.role : null;

    if (activeRole) {
      box.classList.remove('needs-selection');
      const roleLabel = Storage.ROLE_LABELS[activeRole] || '其他身份';
      const detail = formatProfileSummary(state.respondent);
      summary.innerHTML = `目前操作身份：${roleBadgeHtml(activeRole)} <span style="color:var(--basalt-500);font-size:12px;">${esc(
        detail
      )}</span>`;
    } else {
      box.classList.add('needs-selection');
      summary.innerHTML = '<strong>操作者身份（必填）：</strong>請先點選身份類別以新增點位或回饋地名';
    }

    document.querySelectorAll('#identity_quick_roles .role-quick-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-role') === activeRole);
    });
  }

  async function quickSelectRole(role) {
    const prev = state.respondent || {};
    const updated = {
      ...prev,
      role,
      updatedAt: new Date().toISOString()
    };
    state.respondent = await Storage.saveRespondentProfile(updated);
    renderIdentityBar();
    showToast(`已切換操作身份為「${Storage.ROLE_LABELS[role]}」（可點擊詳細問卷補充背景）`, 'success');
  }

  function openRespondentModal() {
    const modal = document.getElementById('respondent_modal');
    const current = state.respondent || { role: 'resident' };
    const selectedRole = current.role || 'resident';

    renderModalRoleCards(selectedRole);
    renderRoleSpecificFields(selectedRole, current);

    document.getElementById('resp_gender').value = current.gender || '';
    document.getElementById('resp_birth_year').value = current.birthYear || '';
    document.getElementById('resp_education').value = current.education || '';
    document.getElementById('resp_consent').checked = true;

    modal.classList.add('open');
  }

  function renderModalRoleCards(selectedRole) {
    const container = document.getElementById('modal_role_cards');
    container.innerHTML = Seed.RESPONDENT_ROLES.map(
      (r) => `
      <div class="role-option-card ${r.id === selectedRole ? 'selected' : ''}" data-select-role="${esc(r.id)}">
        <div class="role-option-title">${esc(r.label)}</div>
        <div class="role-option-desc">${esc(r.description)}</div>
      </div>
    `
    ).join('');

    container.querySelectorAll('.role-option-card').forEach((card) => {
      card.addEventListener('click', () => {
        const nextRole = card.getAttribute('data-select-role');
        renderModalRoleCards(nextRole);
        renderRoleSpecificFields(nextRole, state.respondent || {});
      });
    });
  }

  function renderRoleSpecificFields(role, current) {
    const wrap = document.getElementById('role_dynamic_fields');
    if (role === 'resident') {
      wrap.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <label for="resp_township" class="form-label">居住或淵源鄉市</label>
            <select id="resp_township" class="select-control">
              ${Coords.PENGHU_TOWNSHIPS.filter((t) => t.id !== 'all')
                .map(
                  (t) =>
                    `<option value="${esc(t.name)}" ${
                      current.residenceTownship === t.name ? 'selected' : ''
                    }>${esc(t.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <label for="resp_years" class="form-label">認識或居住澎湖年數</label>
            <input type="number" id="resp_years" class="input-control" min="0" max="100" value="${esc(
              current.yearsKnown ?? ''
            )}" placeholder="例如：20" />
          </div>
        </div>
      `;
    } else if (role === 'tourist') {
      wrap.innerHTML = `
        <div>
          <label for="resp_visits" class="form-label">造訪澎湖旅遊次數（約略）</label>
          <input type="number" id="resp_visits" class="input-control" min="1" max="99" value="${esc(
            current.visitCount ?? '1'
          )}" placeholder="例如：2" />
        </div>
      `;
    } else if (role === 'scholar') {
      wrap.innerHTML = `
        <div>
          <label for="resp_field" class="form-label">研究領域或學科專長</label>
          <input type="text" id="resp_field" class="input-control" value="${esc(
            current.researchField || ''
          )}" placeholder="例如：地名學、人文地理、GIS、海洋文史、觀光休閒" />
        </div>
      `;
    } else {
      wrap.innerHTML = `
        <div>
          <label for="resp_role_detail" class="form-label">請簡述您的身份與澎湖之關聯 *</label>
          <input type="text" id="resp_role_detail" class="input-control" required value="${esc(
            current.roleDetail || ''
          )}" placeholder="例如：在地帶團導遊、短期換宿志工、旅外澎湖鄉親、船長等" />
        </div>
      `;
    }
  }

  /* ==========================================================================
     Side Panel Views (Home, Placing, New Point Form, Point Detail)
     ========================================================================== */
  function selectExistingPlace(placeId) {
    clearDraftMarker();
    state.selectedPlaceId = placeId;
    state.panelView = 'detail';
    state.detailSubView = 'overview';
    state.editingNameId = null;
    updateSelectedMarkerHighlight();
    renderSidePanel();

    const p = state.places.find((item) => item.id === placeId);
    if (p && map) {
      updateLiveCoordBar(p.lat, p.lon);
      const targetZoom = Math.max(map.getZoom(), 14);
      map.flyTo([p.lat, p.lon], targetZoom, { duration: 0.5 });
    }
  }

  function goHomeView() {
    clearDraftMarker();
    state.selectedPlaceId = null;
    state.panelView = 'home';
    state.detailSubView = 'overview';
    updateSelectedMarkerHighlight();
    renderSidePanel();
  }

  function renderSidePanel() {
    const container = document.getElementById('side_panel_body');
    if (!container) return;

    if (state.panelView === 'placing') {
      container.innerHTML = `
        <div class="placing-guide-box">
          <h2>請先在地圖上點擊景點位置</h2>
          <p>
            請將滑鼠移至左側澎湖地圖，在您想記錄的觀光景點或地物位置<strong>點選一下</strong>。<br />
            若為沙灘、石滬群、聚落或步道等範圍型地景，請點選其大致中心位置；放置後仍可拖曳粉紅色圓點微調座標。
          </p>
          <button type="button" id="btn_cancel_placing" class="btn btn-secondary">取消新增</button>
        </div>
      `;
      document.getElementById('btn_cancel_placing').addEventListener('click', goHomeView);
      return;
    }

    if (state.panelView === 'new_form') {
      renderNewPointForm(container);
      return;
    }

    if (state.panelView === 'detail' && state.selectedPlaceId) {
      const place = state.places.find((p) => p.id === state.selectedPlaceId);
      if (place) {
        renderPlaceDetail(container, place);
        return;
      }
    }

    renderHomeDirectory(container);
  }

  function renderHomeDirectory(container) {
    const visiblePlaces = state.places
      .filter((p) => p.status !== 'rejected')
      .filter((p) => state.activeTownship === 'all' || p.township === state.activeTownship)
      .filter((p) => {
        if (state.listRoleFilter !== 'all') {
          const cnt = (p.roleCounts && p.roleCounts[state.listRoleFilter]) || 0;
          if (cnt <= 0 && p.createdByRole !== state.listRoleFilter) return false;
        }
        if (!state.listSearch.trim()) return true;
        const q = state.listSearch.trim().toLowerCase();
        const nameMatch = (p.names || []).some(
          (n) => n.name.toLowerCase().includes(q) || (n.note && n.note.toLowerCase().includes(q))
        );
        const townMatch = (p.township || '').toLowerCase().includes(q);
        const catMatch = (p.category || '').toLowerCase().includes(q);
        return nameMatch || townMatch || catMatch;
      })
      .sort((a, b) => b.inputCount - a.inputCount);

    container.innerHTML = `
      <div class="zj-hero-callout">
        <p class="lead-instruction">點擊地圖上的圓點檢視或補充地名</p>
        <div class="or-divider">— 或者 —</div>
        <button type="button" id="btn_start_add_point" class="btn btn-dark btn-lg">
          ＋ 在地圖新增景點點位
        </button>
      </div>

      <div class="sidebar-section-head">
        <h2 class="sidebar-section-title">已收錄澎湖景點地名（依輸入熱度排序）</h2>
        <span style="font-size:12px;color:var(--basalt-500);font-family:var(--font-mono);">${visiblePlaces.length} 處</span>
      </div>

      <div class="filter-bar-compact">
        <input
          type="search"
          id="sidebar_filter_search"
          class="input-control input-sm"
          placeholder="篩選地名、台語俗稱（如頂隙滬、豬母水）..."
          value="${esc(state.listSearch)}"
        />
        <select id="sidebar_filter_role" class="select-control select-sm" style="max-width:128px;">
          <option value="all" ${state.listRoleFilter === 'all' ? 'selected' : ''}>全部身份</option>
          <option value="resident" ${state.listRoleFilter === 'resident' ? 'selected' : ''}>澎湖居民</option>
          <option value="tourist" ${state.listRoleFilter === 'tourist' ? 'selected' : ''}>遊客</option>
          <option value="scholar" ${state.listRoleFilter === 'scholar' ? 'selected' : ''}>學者</option>
          <option value="other" ${state.listRoleFilter === 'other' ? 'selected' : ''}>其他身份</option>
        </select>
      </div>

      <div class="place-list">
        ${
          visiblePlaces.length === 0
            ? '<div style="padding:20px;text-align:center;color:var(--basalt-500);font-size:13px;">找不到符合條件的景點地名，歡迎點擊上方按鈕新增點位！</div>'
            : visiblePlaces
                .map((p) => {
                  const primary = getPrimaryNameObj(p);
                  const otherNames = (p.names || [])
                    .filter((n) => n !== primary)
                    .map((n) => n.name)
                    .join('、');
                  return `
                    <div class="place-list-card" data-open-place="${esc(p.id)}">
                      <div class="place-card-main">
                        <div class="place-card-title">
                          <span>${esc(primary.name)}</span>
                          ${
                            p.status === 'pending'
                              ? '<span class="badge badge-pending">待審預覽</span>'
                              : ''
                          }
                        </div>
                        <div class="place-card-sub">
                          ${esc(p.township)} · ${
                    otherNames ? `別稱：${esc(otherNames)}` : esc(p.category)
                  }
                        </div>
                      </div>
                      <span class="input-freq-badge" title="累計輸入與回饋次數">${p.inputCount} 次</span>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    `;

    document.getElementById('btn_start_add_point').addEventListener('click', startNewPointPlacement);

    const searchInput = document.getElementById('sidebar_filter_search');
    searchInput.addEventListener('input', (e) => {
      state.listSearch = e.target.value;
      const pos = searchInput.selectionStart;
      renderSidePanel();
      const nextInput = document.getElementById('sidebar_filter_search');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    document.getElementById('sidebar_filter_role').addEventListener('change', (e) => {
      state.listRoleFilter = e.target.value;
      renderSidePanel();
    });

    container.querySelectorAll('[data-open-place]').forEach((card) => {
      card.addEventListener('click', () => {
        selectExistingPlace(card.getAttribute('data-open-place'));
      });
    });
  }

  function renderCategorySelectOptions(selectedValue = '') {
    return (
      `<option value="">— 請選擇景點或地物類型 —</option>` +
      Seed.PLACE_CATEGORY_GROUPS.map(
        (grp) =>
          `<optgroup label="${esc(grp.group)}">` +
          grp.items
            .map(
              (item) =>
                `<option value="${esc(item)}" ${item === selectedValue ? 'selected' : ''}>${esc(
                  item
                )}</option>`
            )
            .join('') +
          `</optgroup>`
      ).join('')
    );
  }

  function renderNewPointForm(container) {
    const c = Coords.convertWgs84(state.draftCoords.lat, state.draftCoords.lon);
    const detectedTown = Coords.detectPenghuTownship(c.wgs84_lat, c.wgs84_lon);

    container.innerHTML = `
      <form id="form_new_place">
        <div class="form-action-strip">
          <button type="submit" class="btn btn-dark">儲存送出審核</button>
          <button type="button" id="btn_cancel_new_top" class="btn btn-secondary">取消</button>
        </div>

        <h2 style="margin:0 0 12px;font-size:18px;">新增澎湖景點地名資訊</h2>

        <div class="coord-readout-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="color:var(--navy-800);">點位座標（可拖曳粉紅色地標微調）</strong>
            <span style="font-size:11px;color:var(--basalt-500);">自動換算 TWD97</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:7px;">
            <div>
              <label for="new_lat_input" style="font-size:11px;color:var(--basalt-500);">WGS84 緯度 (Lat)</label>
              <input type="number" step="0.000001" id="new_lat_input" class="input-control input-sm" value="${c.wgs84_lat}" required />
            </div>
            <div>
              <label for="new_lon_input" style="font-size:11px;color:var(--basalt-500);">WGS84 經度 (Lon)</label>
              <input type="number" step="0.000001" id="new_lon_input" class="input-control input-sm" value="${c.wgs84_lon}" required />
            </div>
          </div>
          <div id="new_twd97_readout" class="coord-grid">
            <div>TWD97 澎湖119 X: <strong>${c.twd97_tm2_119_x}</strong></div>
            <div>TWD97 澎湖119 Y: <strong>${c.twd97_tm2_119_y}</strong></div>
            <div>TWD97 本島121 X: ${c.twd97_tm2_121_x}</div>
            <div>TWD97 本島121 Y: ${c.twd97_tm2_121_y}</div>
          </div>
        </div>

        <div class="form-group">
          <label for="new_primary_name" class="form-label">地名／景點稱呼 *</label>
          <input
            type="text"
            id="new_primary_name"
            class="input-control"
            required
            placeholder="請輸入景點名稱、台語俗稱或私房地名"
          />
          <div class="form-helper">可填寫官方景點名、澎湖在地古稱（如：頂隙滬、豬母水）或親友間使用的通俗稱呼。</div>
        </div>

        <div class="form-group">
          <span class="form-label">使用習慣 *</span>
          <div class="radio-inline-group">
            <label class="radio-label">
              <input type="radio" name="new_usage" value="active" checked />
              <span>我平時會這樣稱呼（常用）</span>
            </label>
            <label class="radio-label">
              <input type="radio" name="new_usage" value="passive" />
              <span>聽過但平時不這樣叫（不常用）</span>
            </label>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:130px 1fr;gap:8px;">
          <div class="form-group">
            <label for="new_township_select" class="form-label">所屬鄉市 *</label>
            <select id="new_township_select" class="select-control" required>
              ${Coords.PENGHU_TOWNSHIPS.filter((t) => t.id !== 'all')
                .map(
                  (t) =>
                    `<option value="${esc(t.name)}" ${
                      t.name === detectedTown ? 'selected' : ''
                    }>${esc(t.name)}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="new_category_select" class="form-label">景點／地物類型 *</label>
            <select id="new_category_select" class="select-control" required>
              ${renderCategorySelectOptions()}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label for="new_place_note" class="form-label">地名由來、歷史記憶或補充說明</label>
          <textarea
            id="new_place_note"
            class="textarea-control"
            rows="3"
            placeholder="例如：這個地名怎麼來的、台語發音、從誰那裡聽說、或與此地相關的旅遊／生活故事..."
          ></textarea>
        </div>

        <div id="draft_variants_container"></div>

        <div style="margin-bottom:14px;">
          <button type="button" id="btn_append_variant" class="btn btn-secondary btn-sm">
            ＋ 新增此地點的其他稱呼變體（如台語別名／舊稱）
          </button>
        </div>

        <div class="moderation-hint-box">
          <strong>審核與沙盒保護提示：</strong>送出後資料將標記為「待審核」，由管理者於後台審核通過後正式公開；目前處於沙盒環境，不會污染正式資料庫。
        </div>

        <div class="form-action-strip" style="margin-bottom:0;">
          <button type="submit" class="btn btn-dark">儲存送出審核</button>
          <button type="button" id="btn_cancel_new_bottom" class="btn btn-secondary">取消</button>
        </div>
      </form>
    `;

    const bindCoordinateSync = () => {
      const la = Number(document.getElementById('new_lat_input').value);
      const lo = Number(document.getElementById('new_lon_input').value);
      if (Number.isFinite(la) && Number.isFinite(lo)) {
        state.draftCoords = { lat: la, lon: lo };
        if (newPointMarker) newPointMarker.setLatLng([la, lo]);
        map.panTo([la, lo]);
        syncDraftCoordInputs();
      }
    };
    document.getElementById('new_lat_input').addEventListener('change', bindCoordinateSync);
    document.getElementById('new_lon_input').addEventListener('change', bindCoordinateSync);

    document.getElementById('btn_cancel_new_top').addEventListener('click', goHomeView);
    document.getElementById('btn_cancel_new_bottom').addEventListener('click', goHomeView);

    const renderVariantBlocks = () => {
      const wrap = document.getElementById('draft_variants_container');
      wrap.innerHTML = state.draftVariants
        .map(
          (v, i) => `
          <div class="variant-block" data-var-idx="${i}">
            <div class="variant-block-head">
              <span>其他稱呼變體 #${i + 1}</span>
              <button type="button" class="link-inline-btn" data-remove-var="${i}" style="color:var(--status-rejected-fg);">移除變體</button>
            </div>
            <div class="form-group" style="margin-bottom:8px;">
              <input type="text" class="input-control input-sm var-name-input" data-idx="${i}" required placeholder="輸入另一個稱呼或俗名" value="${esc(
            v.name
          )}" />
            </div>
            <div class="radio-inline-group" style="margin-bottom:8px;">
              <label class="radio-label" style="font-size:12.5px;">
                <input type="radio" name="var_usage_${i}" value="active" ${
            v.usage !== 'passive' ? 'checked' : ''
          } data-var-usage="${i}" />
                <span>常用</span>
              </label>
              <label class="radio-label" style="font-size:12.5px;">
                <input type="radio" name="var_usage_${i}" value="passive" ${
            v.usage === 'passive' ? 'checked' : ''
          } data-var-usage="${i}" />
                <span>聽過但不常用</span>
              </label>
            </div>
            <div>
              <input type="text" class="input-control input-sm var-note-input" data-idx="${i}" placeholder="此別稱之補充說明（選填）" value="${esc(
            v.note
          )}" />
            </div>
          </div>
        `
        )
        .join('');

      wrap.querySelectorAll('.var-name-input').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          state.draftVariants[Number(inp.getAttribute('data-idx'))].name = e.target.value;
        });
      });
      wrap.querySelectorAll('.var-note-input').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          state.draftVariants[Number(inp.getAttribute('data-idx'))].note = e.target.value;
        });
      });
      wrap.querySelectorAll('[data-var-usage]').forEach((rad) => {
        rad.addEventListener('change', (e) => {
          state.draftVariants[Number(rad.getAttribute('data-var-usage'))].usage = e.target.value;
        });
      });
      wrap.querySelectorAll('[data-remove-var]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.draftVariants.splice(Number(btn.getAttribute('data-remove-var')), 1);
          renderVariantBlocks();
        });
      });
    };

    renderVariantBlocks();

    document.getElementById('btn_append_variant').addEventListener('click', () => {
      state.draftVariants.push({ name: '', usage: 'active', note: '' });
      renderVariantBlocks();
    });

    document.getElementById('form_new_place').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!ensureOperatorIdentity()) return;

      const primaryName = document.getElementById('new_primary_name').value.trim();
      const usage = document.querySelector('input[name="new_usage"]:checked').value;
      const township = document.getElementById('new_township_select').value;
      const category = document.getElementById('new_category_select').value;
      const note = document.getElementById('new_place_note').value.trim();
      const lat = Number(document.getElementById('new_lat_input').value);
      const lon = Number(document.getElementById('new_lon_input').value);

      try {
        const created = await Storage.createPlace({
          lat,
          lon,
          township,
          category,
          primaryName,
          usage,
          note,
          variants: state.draftVariants,
          contributorRole: state.respondent.role,
          contributorProfile: state.respondent
        });

        clearDraftMarker();
        await reloadAllData();
        selectExistingPlace(created.id);
        showToast('已成功新增點位並送交審核！（可點右上「管理後台」體驗核准公布）', 'success');
      } catch (err) {
        showToast(err.message || '儲存失敗', 'warn');
      }
    });
  }

  function renderPlaceDetail(container, place) {
    const c = place.coords || Coords.convertWgs84(place.lat, place.lon);
    const myOpId = Storage.getOperatorId();
    const rc = place.roleCounts || {};
    const votedMap = Storage.getVotedMap();

    if (state.detailSubView === 'add_note') {
      container.innerHTML = `
        <div class="detail-top-bar">
          <button type="button" id="btn_back_overview" class="btn btn-secondary btn-sm">‹ 返回點位資訊</button>
        </div>
        <h2 style="margin:0 0 12px;font-size:17.5px;">新增備註或地名故事</h2>
        <form id="form_add_note">
          <div class="form-group">
            <label for="note_target_select" class="form-label">備註對應對象</label>
            <select id="note_target_select" class="select-control">
              <option value="整個景點位置">整個景點位置</option>
              ${(place.names || [])
                .map((n) => `<option value="${esc(n.name)}">針對名稱：${esc(n.name)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="note_text_input" class="form-label">備註／歷史由來／在地故事 *</label>
            <textarea id="note_text_input" class="textarea-control" rows="4" required placeholder="請輸入您知道的地名故事、發音細節或旅遊觀察..."></textarea>
          </div>
          <div class="moderation-hint-box">送出後將進入待審核佇列，並同步計入此點位的輸入互動次數。</div>
          <div class="form-action-strip">
            <button type="submit" class="btn btn-dark">儲存送出審核</button>
            <button type="button" id="btn_cancel_note" class="btn btn-secondary">取消</button>
          </div>
        </form>
      `;
      document.getElementById('btn_back_overview').addEventListener('click', () => {
        state.detailSubView = 'overview';
        renderSidePanel();
      });
      document.getElementById('btn_cancel_note').addEventListener('click', () => {
        state.detailSubView = 'overview';
        renderSidePanel();
      });
      document.getElementById('form_add_note').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!ensureOperatorIdentity()) return;
        try {
          await Storage.contributeToPlace(place.id, {
            action: 'add_note',
            targetName: document.getElementById('note_target_select').value,
            text: document.getElementById('note_text_input').value,
            contributorRole: state.respondent.role,
            contributorProfile: state.respondent
          });
          state.detailSubView = 'overview';
          await reloadAllData();
          showToast('已送出補充故事備註（待管理者審核公布）', 'success');
        } catch (err) {
          showToast(err.message, 'warn');
        }
      });
      return;
    }

    if (state.detailSubView === 'add_variant') {
      container.innerHTML = `
        <div class="detail-top-bar">
          <button type="button" id="btn_back_overview" class="btn btn-secondary btn-sm">‹ 返回點位資訊</button>
        </div>
        <h2 style="margin:0 0 12px;font-size:17.5px;">新增其他稱呼／俗稱變體</h2>
        <form id="form_add_variant">
          <div class="form-group">
            <label for="var_single_name" class="form-label">其他地名或俗稱 *</label>
            <input type="text" id="var_single_name" class="input-control" required placeholder="例如：台語舊稱、漁民稱呼或遊客暱稱" />
          </div>
          <div class="form-group">
            <span class="form-label">使用習慣 *</span>
            <div class="radio-inline-group">
              <label class="radio-label">
                <input type="radio" name="add_var_usage" value="active" checked />
                <span>我平時會這樣稱呼（常用）</span>
              </label>
              <label class="radio-label">
                <input type="radio" name="add_var_usage" value="passive" />
                <span>聽過但平時不這樣叫（不常用）</span>
              </label>
            </div>
          </div>
          <div class="form-group">
            <label for="var_single_note" class="form-label">關於此稱呼的說明（選填）</label>
            <textarea id="var_single_note" class="textarea-control" rows="3" placeholder="例如：這個稱呼是誰在用、背後有什麼典故..."></textarea>
          </div>
          <div class="moderation-hint-box">新增的地名變體將送交管理者審核，同時提升此點位的輸入熱度。</div>
          <div class="form-action-strip">
            <button type="submit" class="btn btn-dark">儲存送出審核</button>
            <button type="button" id="btn_cancel_var" class="btn btn-secondary">取消</button>
          </div>
        </form>
      `;
      const goBack = () => {
        state.detailSubView = 'overview';
        renderSidePanel();
      };
      document.getElementById('btn_back_overview').addEventListener('click', goBack);
      document.getElementById('btn_cancel_var').addEventListener('click', goBack);
      document.getElementById('form_add_variant').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!ensureOperatorIdentity()) return;
        try {
          await Storage.contributeToPlace(place.id, {
            action: 'add_variant',
            variants: [
              {
                name: document.getElementById('var_single_name').value,
                usage: document.querySelector('input[name="add_var_usage"]:checked').value,
                note: document.getElementById('var_single_note').value
              }
            ],
            contributorRole: state.respondent.role,
            contributorProfile: state.respondent
          });
          state.detailSubView = 'overview';
          await reloadAllData();
          showToast('已送出新稱呼變體（待管理者審核公布）', 'success');
        } catch (err) {
          showToast(err.message, 'warn');
        }
      });
      return;
    }

    if (state.detailSubView === 'knowledge') {
      container.innerHTML = `
        <div class="detail-top-bar">
          <button type="button" id="btn_back_overview" class="btn btn-secondary btn-sm">‹ 返回點位資訊</button>
        </div>
        <h2 style="margin:0 0 6px;font-size:17.5px;">回報您對各地名的熟悉程度</h2>
        <p style="margin:0 0 12px;font-size:12.5px;color:var(--basalt-500);">
          點擊下方按鈕回饋您是否聽過或使用該地名（仿照 TUL Živá jména 第二階段地名知識度調查）：
        </p>
        <div>
          ${(place.names || [])
            .map((n) => {
              const myVote = votedMap[n.id] || '';
              return `
                <div class="knowledge-vote-row">
                  <div style="font-weight:700;font-size:15px;color:var(--basalt-900);">${esc(n.name)}</div>
                  <div class="segmented-vote-group">
                    <button type="button" class="vote-choice-btn ${
                      myVote === 'active' ? 'voted' : ''
                    }" data-vote-name="${esc(n.id)}" data-level="active">知道且常用</button>
                    <button type="button" class="vote-choice-btn ${
                      myVote === 'passive' ? 'voted' : ''
                    }" data-vote-name="${esc(n.id)}" data-level="passive">聽過但不常用</button>
                    <button type="button" class="vote-choice-btn ${
                      myVote === 'unknown' ? 'voted' : ''
                    }" data-vote-name="${esc(n.id)}" data-level="unknown">沒聽過</button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
      document.getElementById('btn_back_overview').addEventListener('click', () => {
        state.detailSubView = 'overview';
        renderSidePanel();
      });
      container.querySelectorAll('[data-vote-name]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!ensureOperatorIdentity()) return;
          const nameId = btn.getAttribute('data-vote-name');
          const level = btn.getAttribute('data-level');
          try {
            await Storage.contributeToPlace(place.id, {
              action: 'vote_knowledge',
              nameId,
              level,
              contributorRole: state.respondent.role,
              contributorProfile: state.respondent
            });
            Storage.setVotedName(nameId, level);
            await reloadAllData();
            showToast('已記錄您的地名熟悉度回饋！', 'success');
          } catch (err) {
            showToast(err.message, 'warn');
          }
        });
      });
      return;
    }

    // Default: Overview of existing point (zj-demo style!)
    container.innerHTML = `
      <div class="detail-top-bar">
        <button type="button" id="btn_detail_home" class="btn btn-secondary btn-sm">‹ 返回景點總覽</button>
        <span class="input-freq-badge">累計輸入 ${place.inputCount} 次</span>
      </div>

      <div class="detail-meta-strip">
        <span class="badge" style="background:var(--navy-100);color:var(--navy-800);">${esc(place.township)}</span>
        <span style="font-size:12.5px;color:var(--basalt-500);font-style:italic;">${esc(place.category)}</span>
        ${place.status === 'pending' ? statusBadgeHtml('pending') : ''}
      </div>

      <div>
        ${(place.names || [])
          .map((n) => {
            const canCorrect = n.sessionOwner && n.sessionOwner === myOpId;
            const kw = n.knowledge || { active: 0, passive: 0, unknown: 0 };
            if (state.editingNameId === n.id) {
              return `
                <div class="toponym-entry-card">
                  <label class="form-label" style="font-size:12.5px;">修正您剛輸入的地名：</label>
                  <div style="display:flex;gap:6px;">
                    <input type="text" id="inline_correct_input" class="input-control input-sm" value="${esc(
                      n.name
                    )}" />
                    <button type="button" id="btn_save_inline_correct" data-nid="${esc(
                      n.id
                    )}" class="btn btn-dark btn-sm">儲存</button>
                    <button type="button" id="btn_cancel_inline_correct" class="btn btn-secondary btn-sm">取消</button>
                  </div>
                </div>
              `;
            }
            return `
              <div class="toponym-entry-card">
                <div class="toponym-heading-row">
                  <h3 class="toponym-title">
                    ${esc(n.name)}
                    ${
                      canCorrect
                        ? `<button type="button" class="link-inline-btn" data-edit-own="${esc(
                            n.id
                          )}" title="修正錯別字" style="margin-left:6px;font-size:12px;color:var(--navy-700);">✎ 修正</button>`
                        : ''
                    }
                  </h3>
                  <div style="display:flex;gap:4px;align-items:center;flex-shrink:0;">
                    ${n.status === 'pending' ? '<span class="badge badge-pending">待審核</span>' : ''}
                    ${roleBadgeHtml(n.contributorRole || place.createdByRole)}
                  </div>
                </div>
                ${n.note ? `<p class="bullet-note">${esc(n.note)}</p>` : ''}
                <div class="knowledge-mini-stats">
                  <span>常用: ${kw.active || 0}</span>
                  <span>聽過: ${kw.passive || 0}</span>
                  <span>未聞: ${kw.unknown || 0}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      ${
        place.notes && place.notes.length > 0
          ? `
            <div style="margin-top:12px;">
              <div style="font-size:12.5px;font-weight:700;color:var(--basalt-500);margin-bottom:4px;">補充故事與田野備註：</div>
              ${place.notes
                .map(
                  (nt) => `
                  <div style="padding:7px 10px;background:var(--sand-50);border-radius:6px;margin-bottom:6px;font-size:13px;">
                    <div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:3px;">
                      <strong style="font-size:12px;color:var(--navy-800);">${esc(nt.targetName || '景點備註')}</strong>
                      <div>
                        ${nt.status === 'pending' ? '<span class="badge badge-pending">待審核</span> ' : ''}
                        ${roleBadgeHtml(nt.contributorRole)}
                      </div>
                    </div>
                    <div style="color:var(--basalt-700);line-height:1.5;">» ${esc(nt.text)}</div>
                  </div>
                `
                )
                .join('')}
            </div>
          `
          : ''
      }

      <div class="coord-readout-card" style="margin-top:14px;margin-bottom:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="color:var(--basalt-700);">空間座標與填答身份分佈</strong>
          <button type="button" id="btn_copy_coords" class="link-inline-btn">複製座標</button>
        </div>
        <div class="coord-grid">
          <div>WGS84 緯度: ${c.wgs84_lat}</div>
          <div>WGS84 經度: ${c.wgs84_lon}</div>
          <div>TWD97(119) X: ${c.twd97_tm2_119_x}</div>
          <div>TWD97(119) Y: ${c.twd97_tm2_119_y}</div>
        </div>
        <div style="margin-top:7px;padding-top:6px;border-top:1px solid var(--basalt-200);font-size:11.5px;color:var(--basalt-500);display:flex;gap:10px;flex-wrap:wrap;">
          <span>澎湖居民: <strong>${rc.resident || 0}</strong></span>
          <span>遊客: <strong>${rc.tourist || 0}</strong></span>
          <span>學者: <strong>${rc.scholar || 0}</strong></span>
          <span>其他: <strong>${rc.other || 0}</strong></span>
        </div>
      </div>

      <div class="detail-action-stack">
        <button type="button" id="btn_go_add_variant" class="btn btn-dark btn-block">
          ＋ 新增其他稱呼／俗稱變體
        </button>
        <button type="button" id="btn_go_add_note" class="btn btn-secondary btn-block">
          ＋ 新增備註或地名故事
        </button>
        <button type="button" id="btn_go_knowledge" class="btn btn-secondary btn-block">
          ✓ 回報地名熟悉度（知道且常用／聽過／沒聽過）
        </button>
      </div>
    `;

    document.getElementById('btn_detail_home').addEventListener('click', goHomeView);
    document.getElementById('btn_go_add_variant').addEventListener('click', () => {
      if (!ensureOperatorIdentity(() => {
        state.detailSubView = 'add_variant';
        renderSidePanel();
      })) return;
      state.detailSubView = 'add_variant';
      renderSidePanel();
    });
    document.getElementById('btn_go_add_note').addEventListener('click', () => {
      if (!ensureOperatorIdentity(() => {
        state.detailSubView = 'add_note';
        renderSidePanel();
      })) return;
      state.detailSubView = 'add_note';
      renderSidePanel();
    });
    document.getElementById('btn_go_knowledge').addEventListener('click', () => {
      if (!ensureOperatorIdentity(() => {
        state.detailSubView = 'knowledge';
        renderSidePanel();
      })) return;
      state.detailSubView = 'knowledge';
      renderSidePanel();
    });

    const copyBtn = document.getElementById('btn_copy_coords');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const text = `WGS84: ${c.wgs84_lat}, ${c.wgs84_lon} | TWD97(EPSG:3825 澎湖119): ${c.twd97_tm2_119_x}, ${c.twd97_tm2_119_y} | TWD97(EPSG:3826): ${c.twd97_tm2_121_x}, ${c.twd97_tm2_121_y}`;
        navigator.clipboard?.writeText(text);
        showToast('已複製 WGS84 與 TWD97 座標！', 'success');
      });
    }

    container.querySelectorAll('[data-edit-own]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingNameId = btn.getAttribute('data-edit-own');
        renderSidePanel();
      });
    });

    const saveInlineBtn = document.getElementById('btn_save_inline_correct');
    if (saveInlineBtn) {
      saveInlineBtn.addEventListener('click', async () => {
        const nid = saveInlineBtn.getAttribute('data-nid');
        const val = document.getElementById('inline_correct_input').value.trim();
        if (!val) return;
        try {
          await Storage.contributeToPlace(place.id, {
            action: 'correct_own_name',
            nameId: nid,
            newName: val,
            contributorRole: (state.respondent && state.respondent.role) || 'other'
          });
          state.editingNameId = null;
          await reloadAllData();
          showToast('已更新地名文字', 'success');
        } catch (err) {
          showToast(err.message, 'warn');
        }
      });
      document.getElementById('btn_cancel_inline_correct').addEventListener('click', () => {
        state.editingNameId = null;
        renderSidePanel();
      });
    }
  }

  /* ==========================================================================
     Admin Moderation & WGS84/TWD97 Export Console (Requirement #1 & #2)
     ========================================================================== */
  async function openAdminModal() {
    const modal = document.getElementById('admin_modal');
    modal.classList.add('open');
    if (Storage.isAdminAuthenticated()) {
      await reloadAllData();
    }
    renderAdminModalContent();
  }

  function renderAdminModalContent() {
    const body = document.getElementById('admin_modal_body');
    const logoutBtn = document.getElementById('btn_admin_logout');
    const envBadge = document.getElementById('admin_env_badge');

    envBadge.textContent = state.envMode === 'production' ? '正式基準資料庫' : '沙盒隔離環境（安全測試）';
    envBadge.className = `badge ${state.envMode === 'production' ? 'badge-approved' : 'badge-pending'}`;

    if (!Storage.isAdminAuthenticated()) {
      logoutBtn.style.display = 'none';
      body.innerHTML = `
        <div style="max-width:440px;margin:32px auto;padding:24px;border:1px solid var(--basalt-200);border-radius:12px;background:var(--sand-50);">
          <h3 style="margin:0 0 8px;font-size:18px;">管理員身份驗證</h3>
          <p style="margin:0 0 16px;font-size:13px;color:var(--basalt-700);line-height:1.55;">
            登入後可審核所有使用者新增之點位、地名變體與備註（核准公布／退回／編輯／刪除），並以 <strong>WGS84</strong> 與 <strong>TWD97</strong> 座標格式完整匯出全站資料。
          </p>
          <form id="form_admin_login">
            <div class="form-group">
              <label for="admin_password_input" class="form-label">管理員密碼</label>
              <input
                type="password"
                id="admin_password_input"
                class="input-control"
                placeholder="請輸入管理密碼"
                value="penghu-admin"
                required
              />
              <div class="form-helper">Demo 預設測試密碼：<code>penghu-admin</code>（正式部署時由伺服器環境變數 <code>ADMIN_PASSWORD</code> 控制）</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="submit" id="btn_submit_admin_login" class="btn btn-dark">登入管理後台</button>
              <button type="button" id="btn_oneclick_demo_admin" class="btn btn-secondary">一鍵帶入 Demo 管理員登入</button>
            </div>
          </form>
        </div>
      `;

      const doLogin = async (pwd) => {
        try {
          await Storage.adminLogin(pwd);
          await reloadAllData();
          renderAdminModalContent();
          showToast('已登入管理者審核與匯出後台', 'success');
        } catch (err) {
          showToast(err.message || '登入失敗', 'warn');
        }
      };

      document.getElementById('form_admin_login').addEventListener('submit', (e) => {
        e.preventDefault();
        doLogin(document.getElementById('admin_password_input').value);
      });
      document.getElementById('btn_oneclick_demo_admin').addEventListener('click', () => {
        doLogin('penghu-admin');
      });
      return;
    }

    logoutBtn.style.display = 'inline-flex';

    // Gather KPI stats across all places (admin sees all statuses)
    const approvedPlaces = state.places.filter((p) => p.status === 'approved').length;
    const totalNamesAndNotes = state.places.reduce(
      (s, p) => s + (p.names ? p.names.length : 0) + (p.notes ? p.notes.length : 0),
      0
    );
    const totalInputs = state.places.reduce((s, p) => s + (p.inputCount || 0), 0);

    // Collect pending queue items (whole pending places + pending variants/notes on approved places)
    const pendingQueue = [];
    for (const p of state.places) {
      const primary = getPrimaryNameObj(p);
      if (p.status === 'pending') {
        pendingQueue.push({
          kind: 'place',
          place: p,
          subId: null,
          title: primary.name,
          detail:
            (p.names || [])
              .map((n) => `${n.name}${n.note ? `（${n.note}）` : ''}`)
              .join('；') +
            ((p.notes || []).length ? ' ｜ 備註：' + p.notes.map((nt) => nt.text).join('；') : ''),
          role: p.createdByRole,
          profile: p.createdByProfile,
          createdAt: p.createdAt
        });
      } else {
        for (const n of p.names || []) {
          if (n.status === 'pending') {
            pendingQueue.push({
              kind: 'name',
              place: p,
              subId: n.id,
              title: `${primary.name} → 新增變體「${n.name}」`,
              detail: n.note || '（無額外說明）',
              role: n.contributorRole || p.createdByRole,
              profile: n.contributorProfile,
              createdAt: n.createdAt
            });
          }
        }
        for (const nt of p.notes || []) {
          if (nt.status === 'pending') {
            pendingQueue.push({
              kind: 'note',
              place: p,
              subId: nt.id,
              title: `${primary.name} → 新增備註（${nt.targetName}）`,
              detail: nt.text,
              role: nt.contributorRole || p.createdByRole,
              profile: nt.contributorProfile,
              createdAt: nt.createdAt
            });
          }
        }
      }
    }

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;padding:9px 12px;background:var(--sand-50);border:1px solid var(--basalt-200);border-radius:8px;font-size:12.5px;">
        <div>
          <strong>資料隔離環境切換：</strong>
          <span>預設於「沙盒隔離環境」操作，所有測試與審核均不會污染正式基準庫。</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" id="btn_env_sandbox" class="btn btn-sm ${
            state.envMode === 'sandbox' ? 'btn-dark' : 'btn-secondary'
          }">沙盒隔離環境</button>
          <button type="button" id="btn_env_prod" class="btn btn-sm ${
            state.envMode === 'production' ? 'btn-dark' : 'btn-secondary'
          }">正式基準資料庫</button>
        </div>
      </div>

      <div class="admin-kpi-row">
        <div class="admin-kpi-box">
          <div class="admin-kpi-label">待審核項目數</div>
          <div class="admin-kpi-val" style="color:hsl(30,85%,38%);">${pendingQueue.length}</div>
        </div>
        <div class="admin-kpi-box">
          <div class="admin-kpi-label">已核准公開景點</div>
          <div class="admin-kpi-val">${approvedPlaces}</div>
        </div>
        <div class="admin-kpi-box">
          <div class="admin-kpi-label">總收錄地名與故事</div>
          <div class="admin-kpi-val">${totalNamesAndNotes}</div>
        </div>
        <div class="admin-kpi-box">
          <div class="admin-kpi-label">累計點位輸入次數</div>
          <div class="admin-kpi-val">${totalInputs}</div>
        </div>
      </div>

      <div class="admin-tabs">
        <button type="button" class="admin-tab-btn ${
          state.adminTab === 'pending' ? 'active' : ''
        }" data-admin-tab="pending" id="tab_admin_pending">
          1. 待審核公布佇列 (${pendingQueue.length})
        </button>
        <button type="button" class="admin-tab-btn ${
          state.adminTab === 'manage' || state.adminTab === 'edit_place' ? 'active' : ''
        }" data-admin-tab="manage" id="tab_admin_manage">
          2. 全站點位與訊息管理 (${state.places.length})
        </button>
        <button type="button" class="admin-tab-btn ${
          state.adminTab === 'export' ? 'active' : ''
        }" data-admin-tab="export" id="tab_admin_export">
          3. 座標與全訊息匯出 (WGS84 / TWD97)
        </button>
      </div>

      <div id="admin_tab_panel"></div>
    `;

    document.getElementById('btn_env_sandbox').addEventListener('click', async () => {
      Storage.setEnvMode('sandbox');
      await reloadAllData();
      renderAdminModalContent();
      showToast('已切換至沙盒隔離環境', 'info');
    });
    document.getElementById('btn_env_prod').addEventListener('click', async () => {
      Storage.setEnvMode('production');
      await reloadAllData();
      renderAdminModalContent();
      showToast('已切換檢視正式基準資料庫', 'info');
    });

    body.querySelectorAll('[data-admin-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        state.adminTab = tabBtn.getAttribute('data-admin-tab');
        state.adminEditingPlaceId = null;
        renderAdminModalContent();
      });
    });

    const panel = document.getElementById('admin_tab_panel');
    if (state.adminTab === 'pending') {
      renderAdminPendingTab(panel, pendingQueue);
    } else if (state.adminTab === 'edit_place' && state.adminEditingPlaceId) {
      renderAdminEditPlaceView(panel, state.adminEditingPlaceId);
    } else if (state.adminTab === 'manage') {
      renderAdminManageTab(panel);
    } else {
      renderAdminExportTab(panel);
    }
  }

  function renderAdminPendingTab(panel, pendingQueue) {
    if (pendingQueue.length === 0) {
      panel.innerHTML = `
        <div style="padding:36px 20px;text-align:center;color:var(--basalt-500);background:var(--sand-50);border-radius:10px;border:1px solid var(--basalt-200);">
          目前沒有待審核的項目！您可以關閉視窗在地圖上新增一筆景點或地名變體，再回來體驗審核公布流程。
        </div>
      `;
      return;
    }

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
        <span style="font-size:13px;color:var(--basalt-700);">審核通過後，該點位或地名將立即顯示於公開地圖並納入熱點圖權重：</span>
        <button type="button" id="btn_batch_approve_all" class="btn btn-success btn-sm">
          ✓ 一鍵全部核准公布 (${pendingQueue.length} 筆)
        </button>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>類型</th>
              <th>地名與輸入訊息內容</th>
              <th>填答者身份與背景</th>
              <th>WGS84 &amp; TWD97(澎湖119)</th>
              <th>審核操作</th>
            </tr>
          </thead>
          <tbody>
            ${pendingQueue
              .map((item) => {
                const c = item.place.coords;
                const kindLabel =
                  item.kind === 'place' ? '新景點點位' : item.kind === 'name' ? '新地名變體' : '新故事備註';
                return `
                  <tr>
                    <td>
                      <span class="badge badge-pending">${kindLabel}</span>
                      <div style="font-size:11.5px;color:var(--basalt-500);margin-top:4px;">${esc(
                        item.place.township
                      )}</div>
                    </td>
                    <td style="max-width:340px;">
                      <div style="font-weight:700;color:var(--basalt-900);margin-bottom:3px;">${esc(
                        item.title
                      )}</div>
                      <div style="font-size:12.5px;color:var(--basalt-700);line-height:1.45;">${esc(
                        item.detail
                      )}</div>
                      <div style="font-size:11.5px;color:var(--basalt-500);margin-top:3px;">分類：${esc(
                        item.place.category
                      )}</div>
                    </td>
                    <td>
                      ${roleBadgeHtml(item.role)}
                      <div style="font-size:11.5px;color:var(--basalt-500);margin-top:4px;max-width:180px;">
                        ${esc(formatProfileSummary(item.profile))}
                      </div>
                    </td>
                    <td class="mono-coords">
                      <div>WGS84: ${c.wgs84_lat}, ${c.wgs84_lon}</div>
                      <div>TWD97 X: ${c.twd97_tm2_119_x}</div>
                      <div>TWD97 Y: ${c.twd97_tm2_119_y}</div>
                    </td>
                    <td style="white-space:nowrap;">
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-success btn-sm" data-mod-action="approved" data-pid="${esc(
                          item.place.id
                        )}" data-kind="${esc(item.kind)}" data-sid="${esc(item.subId || '')}">核准公布</button>
                        <button type="button" class="btn btn-danger-outline btn-sm" data-mod-action="rejected" data-pid="${esc(
                          item.place.id
                        )}" data-kind="${esc(item.kind)}" data-sid="${esc(item.subId || '')}">退回</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-fly-pid="${esc(
                          item.place.id
                        )}">地圖定位</button>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('btn_batch_approve_all').addEventListener('click', async () => {
      await Storage.adminModerate({ batchApproveAll: true });
      await reloadAllData();
      renderAdminModalContent();
      showToast('已全數核准公布至地圖！', 'success');
    });

    panel.querySelectorAll('[data-mod-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const decision = btn.getAttribute('data-mod-action');
        const placeId = btn.getAttribute('data-pid');
        const subType = btn.getAttribute('data-kind');
        const subId = btn.getAttribute('data-sid') || null;
        await Storage.adminModerate({ placeId, subType, subId, decision });
        await reloadAllData();
        renderAdminModalContent();
        showToast(decision === 'approved' ? '已核准公布該筆資料！' : '已退回隱藏該筆資料', 'success');
      });
    });

    panel.querySelectorAll('[data-fly-pid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-fly-pid');
        document.getElementById('admin_modal').classList.remove('open');
        selectExistingPlace(pid);
      });
    });
  }

  function renderAdminManageTab(panel) {
    const filtered = state.places.filter((p) => {
      if (state.adminStatusFilter !== 'all' && p.status !== state.adminStatusFilter) return false;
      if (!state.adminSearch.trim()) return true;
      const q = state.adminSearch.trim().toLowerCase();
      const hitName = (p.names || []).some(
        (n) => n.name.toLowerCase().includes(q) || (n.note && n.note.toLowerCase().includes(q))
      );
      return hitName || (p.township || '').includes(q) || p.id.toLowerCase().includes(q);
    });

    panel.innerHTML = `
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
        <input
          type="search"
          id="admin_manage_search"
          class="input-control input-sm"
          style="max-width:300px;"
          placeholder="搜尋地名、變體、鄉市或點位 ID..."
          value="${esc(state.adminSearch)}"
        />
        <select id="admin_manage_status" class="select-control select-sm" style="max-width:160px;">
          <option value="all" ${state.adminStatusFilter === 'all' ? 'selected' : ''}>全部狀態</option>
          <option value="approved" ${state.adminStatusFilter === 'approved' ? 'selected' : ''}>已核准公布</option>
          <option value="pending" ${state.adminStatusFilter === 'pending' ? 'selected' : ''}>待審核</option>
          <option value="rejected" ${state.adminStatusFilter === 'rejected' ? 'selected' : ''}>已退回隱藏</option>
        </select>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>狀態 / 鄉市</th>
              <th>主地名與所有別稱變體</th>
              <th>輸入次數與身份統計</th>
              <th>WGS84 / TWD97 座標</th>
              <th>管理操作</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((p) => {
                const primary = getPrimaryNameObj(p);
                const variants = (p.names || [])
                  .filter((n) => n !== primary)
                  .map((n) => n.name)
                  .join('、');
                const c = p.coords;
                const rc = p.roleCounts || {};
                return `
                  <tr>
                    <td>
                      ${statusBadgeHtml(p.status)}
                      <div style="font-size:12px;font-weight:700;margin-top:4px;">${esc(p.township)}</div>
                      <div style="font-size:11px;color:var(--basalt-500);font-family:var(--font-mono);">${esc(
                        p.id
                      )}</div>
                    </td>
                    <td style="max-width:300px;">
                      <div style="font-weight:700;font-size:14px;">${esc(primary.name)}</div>
                      ${
                        variants
                          ? `<div style="font-size:12px;color:var(--navy-800);margin-top:2px;">別稱：${esc(
                              variants
                            )}</div>`
                          : ''
                      }
                      <div style="font-size:11.5px;color:var(--basalt-500);margin-top:3px;">${esc(
                        p.category
                      )}（故事備註 ${(p.notes || []).length} 則）</div>
                    </td>
                    <td style="font-size:12px;">
                      <div><strong>總輸入：${p.inputCount} 次</strong></div>
                      <div style="color:var(--basalt-500);margin-top:2px;">
                        居:${rc.resident || 0} · 遊:${rc.tourist || 0} · 學:${rc.scholar || 0} · 他:${
                  rc.other || 0
                }
                      </div>
                    </td>
                    <td class="mono-coords">
                      <div>WGS84: ${c.wgs84_lat}, ${c.wgs84_lon}</div>
                      <div>TWD97(119): ${c.twd97_tm2_119_x}, ${c.twd97_tm2_119_y}</div>
                      <div>TWD97(121): ${c.twd97_tm2_121_x}, ${c.twd97_tm2_121_y}</div>
                    </td>
                    <td style="white-space:nowrap;">
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-pid="${esc(
                          p.id
                        )}">編輯</button>
                        ${
                          p.status !== 'approved'
                            ? `<button type="button" class="btn btn-success btn-sm" data-quick-approve="${esc(
                                p.id
                              )}">核准</button>`
                            : `<button type="button" class="btn btn-secondary btn-sm" data-quick-hide="${esc(
                                p.id
                              )}">下架</button>`
                        }
                        <button type="button" class="btn btn-danger-outline btn-sm" data-del-pid="${esc(
                          p.id
                        )}">刪除</button>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('admin_manage_search').addEventListener('input', (e) => {
      state.adminSearch = e.target.value;
      renderAdminManageTab(panel);
      const inp = document.getElementById('admin_manage_search');
      if (inp) inp.focus();
    });

    document.getElementById('admin_manage_status').addEventListener('change', (e) => {
      state.adminStatusFilter = e.target.value;
      renderAdminManageTab(panel);
    });

    panel.querySelectorAll('[data-edit-pid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminEditingPlaceId = btn.getAttribute('data-edit-pid');
        state.adminTab = 'edit_place';
        renderAdminModalContent();
      });
    });

    panel.querySelectorAll('[data-quick-approve]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await Storage.adminModerate({
          placeId: btn.getAttribute('data-quick-approve'),
          subType: 'place',
          decision: 'approved'
        });
        await reloadAllData();
        renderAdminModalContent();
        showToast('已核准公開點位', 'success');
      });
    });

    panel.querySelectorAll('[data-quick-hide]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await Storage.adminModerate({
          placeId: btn.getAttribute('data-quick-hide'),
          subType: 'place',
          decision: 'rejected'
        });
        await reloadAllData();
        renderAdminModalContent();
        showToast('已將點位設為隱藏', 'info');
      });
    });

    panel.querySelectorAll('[data-del-pid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.getAttribute('data-del-pid');
        await Storage.adminDeletePlace(pid);
        await reloadAllData();
        renderAdminModalContent();
        showToast('已刪除該點位資料', 'info');
      });
    });
  }

  function renderAdminEditPlaceView(panel, placeId) {
    const place = state.places.find((p) => p.id === placeId);
    if (!place) {
      state.adminTab = 'manage';
      renderAdminModalContent();
      return;
    }

    const editCopy = JSON.parse(JSON.stringify(place));

    panel.innerHTML = `
      <div style="margin-bottom:12px;">
        <button type="button" id="btn_back_manage_list" class="btn btn-secondary btn-sm">‹ 返回全站點位列表</button>
      </div>
      <form id="form_admin_edit_place" style="background:var(--sand-50);padding:16px;border:1px solid var(--basalt-200);border-radius:10px;">
        <h3 style="margin:0 0 14px;">編輯點位與地名明細（ID: ${esc(editCopy.id)}）</h3>

        <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:10px;margin-bottom:12px;">
          <div>
            <label class="form-label">WGS84 緯度 (Lat)</label>
            <input type="number" step="0.000001" id="adm_edit_lat" class="input-control input-sm" value="${
              editCopy.lat
            }" required />
          </div>
          <div>
            <label class="form-label">WGS84 經度 (Lon)</label>
            <input type="number" step="0.000001" id="adm_edit_lon" class="input-control input-sm" value="${
              editCopy.lon
            }" required />
          </div>
          <div>
            <label class="form-label">鄉市</label>
            <select id="adm_edit_township" class="select-control select-sm">
              ${Coords.PENGHU_TOWNSHIPS.filter((t) => t.id !== 'all')
                .map(
                  (t) =>
                    `<option value="${esc(t.name)}" ${
                      t.name === editCopy.township ? 'selected' : ''
                    }>${esc(t.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <label class="form-label">審核狀態</label>
            <select id="adm_edit_status" class="select-control select-sm">
              <option value="approved" ${editCopy.status === 'approved' ? 'selected' : ''}>已核准公布</option>
              <option value="pending" ${editCopy.status === 'pending' ? 'selected' : ''}>待審核</option>
              <option value="rejected" ${editCopy.status === 'rejected' ? 'selected' : ''}>已退回隱藏</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">景點地物分類</label>
          <select id="adm_edit_category" class="select-control select-sm">
            ${renderCategorySelectOptions(editCopy.category)}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">各身份累計輸入次數（影響熱點圖權重）</label>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">
            <div>
              <span style="font-size:11.5px;color:var(--basalt-500);">澎湖居民</span>
              <input type="number" min="0" id="adm_rc_res" class="input-control input-sm" value="${
                editCopy.roleCounts.resident || 0
              }" />
            </div>
            <div>
              <span style="font-size:11.5px;color:var(--basalt-500);">遊客</span>
              <input type="number" min="0" id="adm_rc_tou" class="input-control input-sm" value="${
                editCopy.roleCounts.tourist || 0
              }" />
            </div>
            <div>
              <span style="font-size:11.5px;color:var(--basalt-500);">學者</span>
              <input type="number" min="0" id="adm_rc_sch" class="input-control input-sm" value="${
                editCopy.roleCounts.scholar || 0
              }" />
            </div>
            <div>
              <span style="font-size:11.5px;color:var(--basalt-500);">其他身份</span>
              <input type="number" min="0" id="adm_rc_oth" class="input-control input-sm" value="${
                editCopy.roleCounts.other || 0
              }" />
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">地名與別稱列表</label>
          <div id="adm_names_list">
            ${(editCopy.names || [])
              .map(
                (n, i) => `
                <div style="display:grid;grid-template-columns:1.2fr 2fr 120px;gap:6px;margin-bottom:6px;">
                  <input type="text" class="input-control input-sm adm-nm-val" data-i="${i}" value="${esc(
                  n.name
                )}" required />
                  <input type="text" class="input-control input-sm adm-nm-note" data-i="${i}" value="${esc(
                  n.note || ''
                )}" placeholder="地名說明" />
                  <select class="select-control select-sm adm-nm-status" data-i="${i}">
                    <option value="approved" ${n.status === 'approved' ? 'selected' : ''}>已公布</option>
                    <option value="pending" ${n.status === 'pending' ? 'selected' : ''}>待審核</option>
                    <option value="rejected" ${n.status === 'rejected' ? 'selected' : ''}>隱藏</option>
                  </select>
                </div>
              `
              )
              .join('')}
          </div>
        </div>

        <div style="display:flex;gap:8px;margin-top:14px;">
          <button type="submit" class="btn btn-dark">儲存變更</button>
          <button type="button" id="btn_cancel_adm_edit" class="btn btn-secondary">取消</button>
        </div>
      </form>
    `;

    const backToManage = () => {
      state.adminTab = 'manage';
      state.adminEditingPlaceId = null;
      renderAdminModalContent();
    };
    document.getElementById('btn_back_manage_list').addEventListener('click', backToManage);
    document.getElementById('btn_cancel_adm_edit').addEventListener('click', backToManage);

    document.getElementById('form_admin_edit_place').addEventListener('submit', async (e) => {
      e.preventDefault();
      panel.querySelectorAll('.adm-nm-val').forEach((inp) => {
        editCopy.names[Number(inp.getAttribute('data-i'))].name = inp.value.trim();
      });
      panel.querySelectorAll('.adm-nm-note').forEach((inp) => {
        editCopy.names[Number(inp.getAttribute('data-i'))].note = inp.value.trim();
      });
      panel.querySelectorAll('.adm-nm-status').forEach((sel) => {
        editCopy.names[Number(sel.getAttribute('data-i'))].status = sel.value;
      });

      await Storage.adminUpdatePlace(editCopy.id, {
        lat: Number(document.getElementById('adm_edit_lat').value),
        lon: Number(document.getElementById('adm_edit_lon').value),
        township: document.getElementById('adm_edit_township').value,
        status: document.getElementById('adm_edit_status').value,
        category: document.getElementById('adm_edit_category').value,
        roleCounts: {
          resident: Number(document.getElementById('adm_rc_res').value),
          tourist: Number(document.getElementById('adm_rc_tou').value),
          scholar: Number(document.getElementById('adm_rc_sch').value),
          other: Number(document.getElementById('adm_rc_oth').value)
        },
        names: editCopy.names
      });

      await reloadAllData();
      backToManage();
      showToast('已更新點位座標與資訊（TWD97 已自動重算）', 'success');
    });
  }

  function renderAdminExportTab(panel) {
    panel.innerHTML = `
      <div style="background:var(--sand-50);border:1px solid var(--basalt-200);border-radius:10px;padding:14px 16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div>
            <strong style="font-size:14.5px;">選擇匯出資料範圍：</strong>
            <div style="font-size:12.5px;color:var(--basalt-500);margin-top:2px;">
              每筆匯出均自動包含 <strong>WGS84 (EPSG:4326)</strong>、<strong>TWD97 地理經緯度 (EPSG:3824)</strong>、<strong>TWD97 澎湖專用二度分帶 (EPSG:3825, 中央經線119°E)</strong>、<strong>TWD97 臺灣本島帶 (EPSG:3826, 121°E)</strong> 以及所有輸入訊息與填答者身份背景。
            </div>
          </div>
          <select id="admin_export_scope" class="select-control select-sm" style="max-width:240px;">
            <option value="all" ${state.adminExportScope === 'all' ? 'selected' : ''}>全部資料（含已公布與待審核）</option>
            <option value="approved" ${state.adminExportScope === 'approved' ? 'selected' : ''}>僅已核准公開點位</option>
            <option value="pending" ${state.adminExportScope === 'pending' ? 'selected' : ''}>僅待審核項目</option>
          </select>
        </div>
      </div>

      <div class="export-cards-grid">
        <div class="export-card">
          <div>
            <h3>1. 點位彙整總表 CSV（Excel 直接開啟）</h3>
            <p>每一處景點一列，含 WGS84 經緯度、TWD97 (119/121) X/Y 座標、主要地名、所有別稱變體、各身份輸入次數與全部故事訊息彙整（UTF-8 with BOM 編碼，中文不亂碼）。</p>
          </div>
          <button type="button" class="btn btn-dark" data-export-fmt="csv" id="btn_export_summary_csv">
            ⬇ 下載點位彙整 CSV (.csv)
          </button>
        </div>

        <div class="export-card">
          <div>
            <h3>2. 逐筆輸入訊息明細表 CSV（研究分析專用）</h3>
            <p>每一筆主地名、別稱變體與補充故事各自獨立一列，完整保留填答者身份（澎湖居民／遊客／學者／其他）、使用習慣、熟悉度票數、背景問卷與雙座標系統。</p>
          </div>
          <button type="button" class="btn btn-dark" data-export-fmt="submissions_csv" id="btn_export_detail_csv">
            ⬇ 下載逐筆輸入明細 CSV (.csv)
          </button>
        </div>

        <div class="export-card">
          <div>
            <h3>3. 標準空間圖層 GeoJSON（QGIS / ArcGIS）</h3>
            <p>符合 OGC GeoJSON 規範之點位向量檔，屬性表內建雙座標欄位、輸入熱度權重與完整地名陣列，可直接拖曳進入 QGIS 或 ArcGIS Pro 製圖。</p>
          </div>
          <button type="button" class="btn btn-secondary" data-export-fmt="geojson" id="btn_export_geojson">
            ⬇ 下載空間圖層 (.geojson)
          </button>
        </div>

        <div class="export-card">
          <div>
            <h3>4. 完整資料庫結構備份 JSON</h3>
            <p>輸出系統完整階層式 JSON 資料結構與座標投影定義中繼資料，適合系統備份、程式串接或正式環境匯入。</p>
          </div>
          <button type="button" class="btn btn-secondary" data-export-fmt="json" id="btn_export_json">
            ⬇ 下載完整備份 (.json)
          </button>
        </div>
      </div>

      <h3 style="margin:18px 0 8px;font-size:14px;color:var(--basalt-700);">座標轉換即時預覽（前 8 筆點位）</h3>
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>點位地名</th>
              <th>WGS84 經度 / 緯度 (EPSG:4326)</th>
              <th>TWD97 澎湖二度分帶 X / Y (EPSG:3825)</th>
              <th>TWD97 本島二度分帶 X / Y (EPSG:3826)</th>
              <th>總輸入數</th>
            </tr>
          </thead>
          <tbody>
            ${state.places
              .slice(0, 8)
              .map((p) => {
                const primary = getPrimaryNameObj(p);
                const c = p.coords;
                return `
                  <tr>
                    <td><strong>${esc(primary.name)}</strong> <span style="color:var(--basalt-500);">(${esc(
                  p.township
                )})</span></td>
                    <td class="mono-coords">${c.wgs84_lon}, ${c.wgs84_lat}</td>
                    <td class="mono-coords">${c.twd97_tm2_119_x}, ${c.twd97_tm2_119_y}</td>
                    <td class="mono-coords">${c.twd97_tm2_121_x}, ${c.twd97_tm2_121_y}</td>
                    <td class="mono-coords">${p.inputCount}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('admin_export_scope').addEventListener('change', (e) => {
      state.adminExportScope = e.target.value;
    });

    panel.querySelectorAll('[data-export-fmt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fmt = btn.getAttribute('data-export-fmt');
        Storage.downloadDataset(state.places, fmt, state.adminExportScope);
        showToast(`已匯出下載 ${fmt.toUpperCase()} 檔案（含 WGS84 與 TWD97 座標）！`, 'success');
      });
    });
  }

  /* ==========================================================================
     Search / Geocoder Box on Map
     ========================================================================== */
  function bindMapSearch() {
    const bar = document.getElementById('map_search_bar');
    const toggleBtn = document.getElementById('btn_search_toggle');
    const input = document.getElementById('input_map_search');
    const resultsBox = document.getElementById('map_search_results');

    toggleBtn.addEventListener('click', () => {
      bar.classList.toggle('expanded');
      if (bar.classList.contains('expanded')) {
        input.focus();
      } else {
        resultsBox.classList.remove('open');
      }
    });

    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (!q) {
        resultsBox.classList.remove('open');
        return;
      }

      // Check if coordinate pair "23.56, 119.56"
      const coordMatch = q.match(/^(\d{2}\.\d+)\s*[,，\s]\s*(\d{3}\.\d+)$/);
      const items = [];
      if (coordMatch) {
        const la = Number(coordMatch[1]);
        const lo = Number(coordMatch[2]);
        items.push({
          type: 'coord',
          title: `跳轉至座標 ${la}, ${lo}`,
          sub: 'WGS84 經緯度定位',
          lat: la,
          lon: lo
        });
      }

      const lower = q.toLowerCase();
      for (const p of state.places) {
        if (p.status === 'rejected') continue;
        const matchedName = (p.names || []).find((n) => n.name.toLowerCase().includes(lower));
        if (matchedName || (p.township || '').includes(q)) {
          const primary = getPrimaryNameObj(p);
          items.push({
            type: 'place',
            id: p.id,
            title: primary.name,
            sub:
              matchedName && matchedName.name !== primary.name
                ? `符合別稱：${matchedName.name}（${p.township}）`
                : `${p.township} · ${p.inputCount} 次輸入`
          });
        }
      }

      if (items.length === 0) {
        resultsBox.innerHTML = '<div style="padding:10px;font-size:12.5px;color:var(--basalt-500);">找不到相符地名，可直接點擊新增點位</div>';
      } else {
        resultsBox.innerHTML = items
          .slice(0, 8)
          .map(
            (it, idx) => `
            <div class="search-result-item" data-res-idx="${idx}">
              <div>
                <div style="font-weight:700;color:var(--basalt-900);">${esc(it.title)}</div>
                <div style="font-size:11.5px;color:var(--basalt-500);">${esc(it.sub)}</div>
              </div>
              <span style="color:var(--navy-800);font-size:12px;">前往 ›</span>
            </div>
          `
          )
          .join('');
      }
      resultsBox.classList.add('open');

      resultsBox.querySelectorAll('[data-res-idx]').forEach((el) => {
        el.addEventListener('click', () => {
          const picked = items[Number(el.getAttribute('data-res-idx'))];
          resultsBox.classList.remove('open');
          if (picked.type === 'coord') {
            map.flyTo([picked.lat, picked.lon], 16);
          } else {
            selectExistingPlace(picked.id);
          }
        });
      });
    });
  }

  /* ==========================================================================
     Sandbox Banner & Global UI Event Bindings
     ========================================================================== */
  function updateEnvironmentIndicators() {
    const banner = document.getElementById('sandbox_banner');
    const bannerText = document.getElementById('sandbox_banner_text');
    const dot = document.getElementById('sandbox_status_dot');
    const dockLabel = document.getElementById('sandbox_dock_label');
    const resetBtn = document.getElementById('btn_reset_sandbox');
    const pendingBadge = document.getElementById('header_pending_badge');

    pendingBadge.textContent = String(state.pendingCount);

    if (state.envMode === 'production') {
      banner.classList.add('is-production');
      bannerText.innerHTML =
        '<strong>正式收件模式：</strong>公開提交之新點位與地名將進入待審核隔離佇列，經管理者核准後公布。';
      dot.classList.add('is-prod');
      dockLabel.textContent = '正式基準資料庫模式';
      resetBtn.style.display = 'none';
    } else {
      banner.classList.remove('is-production');
      bannerText.innerHTML =
        '<strong>沙盒隔離環境（Demo）：</strong>目前新增或審核的資料皆獨立暫存於專屬沙盒，不會污染正式資料庫。';
      dot.classList.remove('is-prod');
      dockLabel.textContent = `沙盒暫存變更：${state.mutationCount} 筆`;
      resetBtn.style.display = 'inline-flex';
    }
  }

  async function reloadAllData() {
    const res = await Storage.fetchPlaces();
    state.places = res.places || [];
    state.pendingCount = res.pendingCount || 0;
    state.mutationCount = res.mutationCount || 0;
    state.envMode = res.envMode || Storage.getEnvMode();

    updateEnvironmentIndicators();
    refreshMapLayers();
    renderSidePanel();
  }

  function bindGlobalEvents() {
    // Brand home button
    document.getElementById('brand_home_btn').addEventListener('click', () => {
      state.activeTownship = 'all';
      renderTownshipChips();
      map.flyTo([23.565, 119.575], 11, { duration: 0.6 });
      goHomeView();
    });

    // Quick identity role buttons
    document.querySelectorAll('#identity_quick_roles .role-quick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        quickSelectRole(btn.getAttribute('data-role'));
      });
    });

    // Respondent Modal open/close/save
    document.getElementById('btn_open_respondent_modal').addEventListener('click', openRespondentModal);
    document.getElementById('btn_close_respondent_modal').addEventListener('click', () => {
      document.getElementById('respondent_modal').classList.remove('open');
    });
    document.getElementById('btn_cancel_respondent').addEventListener('click', () => {
      document.getElementById('respondent_modal').classList.remove('open');
    });
    document.getElementById('form_respondent').addEventListener('submit', async (e) => {
      e.preventDefault();
      const selectedCard = document.querySelector('#modal_role_cards .role-option-card.selected');
      const role = selectedCard ? selectedCard.getAttribute('data-select-role') : 'resident';
      const profile = {
        role,
        gender: document.getElementById('resp_gender').value,
        birthYear: document.getElementById('resp_birth_year').value,
        education: document.getElementById('resp_education').value,
        residenceTownship: document.getElementById('resp_township')?.value || '',
        yearsKnown: document.getElementById('resp_years')?.value || '',
        visitCount: document.getElementById('resp_visits')?.value || '',
        researchField: document.getElementById('resp_field')?.value || '',
        roleDetail: document.getElementById('resp_role_detail')?.value || '',
        updatedAt: new Date().toISOString()
      };

      state.respondent = await Storage.saveRespondentProfile(profile);
      renderIdentityBar();
      document.getElementById('respondent_modal').classList.remove('open');
      showToast(`已儲存操作者身份：${Storage.ROLE_LABELS[role]}`, 'success');

      if (typeof state.pendingNextAction === 'function') {
        const cb = state.pendingNextAction;
        state.pendingNextAction = null;
        cb();
      }
    });

    // Help Modal
    const openHelp = () => document.getElementById('help_modal').classList.add('open');
    const closeHelp = () => document.getElementById('help_modal').classList.remove('open');
    document.getElementById('btn_open_help').addEventListener('click', openHelp);
    document.getElementById('btn_banner_explain').addEventListener('click', openHelp);
    document.getElementById('btn_close_help_modal').addEventListener('click', closeHelp);
    document.getElementById('btn_ok_help_modal').addEventListener('click', closeHelp);

    // Sandbox Banner dismiss & Reset Sandbox button
    document.getElementById('btn_banner_close').addEventListener('click', () => {
      document.getElementById('sandbox_banner').classList.add('hidden');
    });
    document.getElementById('btn_reset_sandbox').addEventListener('click', async () => {
      await Storage.resetSandbox();
      clearDraftMarker();
      state.selectedPlaceId = null;
      state.panelView = 'home';
      await reloadAllData();
      showToast('已重置沙盒環境並還原為乾淨初始資料！', 'info');
    });

    // Basemap Switcher
    const basemapMenu = document.getElementById('basemap_menu');
    document.getElementById('btn_basemap_thumb').addEventListener('click', () => {
      basemapMenu.classList.toggle('open');
    });
    document.querySelectorAll('.basemap-option').forEach((opt) => {
      opt.addEventListener('click', () => {
        switchBasemap(opt.getAttribute('data-basemap'));
        basemapMenu.classList.remove('open');
      });
    });

    // Visualization Mode (Clusters / Heatmap / Both)
    document.querySelectorAll('.viz-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.vizMode = btn.getAttribute('data-viz');
        document.querySelectorAll('.viz-mode-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        refreshMapLayers();
      });
    });

    // Heatmap Role Filter & Radius
    document.querySelectorAll('.heat-role-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.heatRoleFilter = pill.getAttribute('data-heat-role');
        document.querySelectorAll('.heat-role-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        refreshMapLayers();
      });
    });
    document.getElementById('input_heat_radius').addEventListener('input', (e) => {
      state.heatRadius = Number(e.target.value);
      document.getElementById('heat_radius_val').textContent = `${state.heatRadius}px`;
      refreshMapLayers();
    });

    // Admin Modal open / close / logout
    document.getElementById('btn_open_admin').addEventListener('click', openAdminModal);
    document.getElementById('btn_footer_admin_shortcut').addEventListener('click', openAdminModal);
    document.getElementById('btn_close_admin_modal').addEventListener('click', () => {
      document.getElementById('admin_modal').classList.remove('open');
    });
    document.getElementById('btn_admin_logout').addEventListener('click', async () => {
      Storage.adminLogout();
      await reloadAllData();
      renderAdminModalContent();
      showToast('已登出管理員模式', 'info');
    });

    // Mobile expand toggle
    document.getElementById('btn_mobile_expand').addEventListener('click', () => {
      const shell = document.getElementById('app_shell');
      const expanded = shell.classList.toggle('mobile-panel-expanded');
      document.getElementById('btn_mobile_expand').textContent = expanded ? '展開地圖畫面' : '展開操作面板';
      setTimeout(() => map && map.invalidateSize(), 280);
    });

    bindMapSearch();
  }

  /* ==========================================================================
     Bootstrap Application
     ========================================================================== */
  async function bootstrap() {
    initMap();
    bindGlobalEvents();
    await Storage.detectBackend();
    state.respondent = Storage.getRespondentProfile();
    state.envMode = Storage.getEnvMode();
    renderIdentityBar();
    await reloadAllData();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
