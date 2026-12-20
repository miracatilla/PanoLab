/* =========================================================================
   PanoLab — Uygulama mantığı (saf JS + Three.js)
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE;
  const CAT = PanoCatalog.byType;
  const WALL = 2;        // gövde et kalınlığı (mm)
  const DOOR_CLEAR = 5;  // kapı önü boşluğu (mm)
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* =======================================================================
     YARDIMCILAR
     ======================================================================= */
  let _uid = 1;
  const uid = () => 'i' + (_uid++) + Math.random().toString(36).slice(2, 6);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const snap = (v, g) => { const r = Math.round(v / g) * g; return r === 0 ? 0 : r; };
  const round1 = v => Math.round(v * 10) / 10;
  const numTR = (v, d = 1) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS_KEY = 'panolab.project.v2';

  const defaultEnclosure = () => ({ W: 800, H: 600, D: 250, plateZ: 20 });
  const defaultSettings = () => ({ grid: 5, ambient: 35, maxTemp: 55, labels: true, door: true, gridShow: true });

  let state = {
    name: 'Yeni Proje',
    enclosure: defaultEnclosure(),
    settings: defaultSettings(),
    items: [],
    counters: {},
    selectedId: null
  };

  function toast(msg, type = 'info') {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 280); }, 2400);
  }

  /* =======================================================================
     DURUM: SNAPSHOT / GERİ AL / OTOMATİK KAYIT
     ======================================================================= */
  const undoStack = [];
  const redoStack = [];
  let saveTimer = null;

  function snapshot() {
    return JSON.stringify({ name: state.name, enclosure: state.enclosure, settings: state.settings, items: state.items, counters: state.counters });
  }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0;
    updateUndoButtons();
  }
  function updateUndoButtons() {
    $('#btnUndo').disabled = undoStack.length === 0;
    $('#btnRedo').disabled = redoStack.length === 0;
  }
  function applySnapshot(json, keepSelection = true) {
    const d = JSON.parse(json);
    const sel = keepSelection ? state.selectedId : null;
    state.name = d.name || 'Proje';
    state.enclosure = Object.assign(defaultEnclosure(), d.enclosure || {});
    state.settings = Object.assign(defaultSettings(), d.settings || {});
    state.items = Array.isArray(d.items) ? d.items.filter(it => CAT[it.type]) : [];
    state.counters = d.counters || {};
    state.selectedId = state.items.some(it => it.id === sel) ? sel : null;
    $('#projectName').value = state.name;
    rebuildEnclosure();
    rebuildAllItems();
    refreshUI();
    updateOrtho();
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    const prev = undoStack.pop();
    applySnapshot(prev);
    updateUndoButtons();
    toast('Geri alındı', 'info');
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    const next = redoStack.pop();
    applySnapshot(next);
    updateUndoButtons();
    toast('İleri alındı', 'info');
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    const badge = $('#stSaved');
    badge.textContent = 'Kaydediliyor…';
    badge.classList.remove('ok');
    saveTimer = setTimeout(() => {
      try {
        const d = JSON.parse(snapshot());
        d.selectedId = state.selectedId;
        d.savedAt = Date.now();
        localStorage.setItem(LS_KEY, JSON.stringify(d));
        badge.textContent = 'Otomatik kaydedildi';
        badge.classList.add('ok');
      } catch (err) {
        badge.textContent = 'Kaydedilemedi';
      }
    }, 450);
  }

  /* =======================================================================
     THREE.JS SAHNESİ
     ======================================================================= */
  const viewport = $('#viewport');
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  viewport.insertBefore(renderer.domElement, viewport.firstChild);
  const dom = renderer.domElement;

  const scene = new T.Scene();
  scene.background = new T.Color(0x0a1320);

  const cam1 = new T.PerspectiveCamera(42, 1, 10, 30000);
  const cam2 = new T.OrthographicCamera(-500, 500, 400, -400, 10, 15000);
  let camera = cam1;
  let mode = '3d';
  let tool = 'select';
  let orbit = null;
  let vw = 1, vh = 1;

  /* ışıklar */
  scene.add(new T.HemisphereLight(0xcfe3ff, 0x1a2433, 1.0));
  const keyLight = new T.DirectionalLight(0xffffff, 2.7);
  keyLight.position.set(650, 1250, 1500);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -1100;
  keyLight.shadow.camera.right = 1100;
  keyLight.shadow.camera.top = 1100;
  keyLight.shadow.camera.bottom = -1100;
  keyLight.shadow.camera.near = 200;
  keyLight.shadow.camera.far = 5200;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.7;
  scene.add(keyLight);
  const fillLight = new T.DirectionalLight(0x86b6ff, 0.8);
  fillLight.position.set(-900, 400, 700);
  scene.add(fillLight);
  const rimLight = new T.DirectionalLight(0xffd7a8, 0.5);
  rimLight.position.set(200, 300, -900);
  scene.add(rimLight);

  const envGroup = new T.Group();      // gövde, plaka, zemin, ızgara
  const itemsGroup = new T.Group();    // yerleştirilen bileşenler
  const overlayGroup = new T.Group();  // çakışma kutuları
  const measureGroup = new T.Group();  // ölçüm çizgileri
  scene.add(envGroup, itemsGroup, overlayGroup, measureGroup);

  let doorGroup = null;
  let plateGrid = null;
  let selHelper = null;

  /* ------------------------- kamera: 3B yörünge ------------------------- */
  class Orbit {
    constructor(cam, el) {
      this.cam = cam; this.dom = el;
      this.target = new T.Vector3(0, 0, 50);
      this.radius = 1200; this.theta = 0.42; this.phi = 1.12;
      this.enabled = true; this.mode = '3d'; this.drag = null;
      el.addEventListener('pointerdown', e => this.onDown(e));
      el.addEventListener('pointermove', e => this.onMove(e));
      el.addEventListener('pointerup', e => this.onUp());
      el.addEventListener('pointercancel', e => this.onUp());
      el.addEventListener('wheel', e => this.onWheel(e), { passive: false });
      el.addEventListener('contextmenu', e => e.preventDefault());
    }
    onDown(e) {
      if (!this.enabled || this.mode !== '3d') return;
      if (e.button === 0 && !e.shiftKey) this.drag = { type: 'rot', x: e.clientX, y: e.clientY };
      else if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) this.drag = { type: 'pan', x: e.clientX, y: e.clientY };
      if (this.drag) { try { this.dom.setPointerCapture(e.pointerId); } catch (_) { /* yoksay */ } }
    }
    onMove(e) {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      if (this.drag.type === 'rot') {
        this.theta -= dx * 0.0055;
        this.phi = clamp(this.phi - dy * 0.0055, 0.16, 1.53);
      } else {
        const h = this.dom.clientHeight || 1;
        const k = 2 * this.radius * Math.tan((this.cam.fov * Math.PI / 180) / 2) / h;
        const right = new T.Vector3().setFromMatrixColumn(this.cam.matrix, 0);
        const up = new T.Vector3().setFromMatrixColumn(this.cam.matrix, 1);
        this.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
      }
      this.update();
    }
    onUp() { this.drag = null; }
    onWheel(e) {
      if (this.mode !== '3d') return;
      e.preventDefault();
      this.radius = clamp(this.radius * Math.exp(e.deltaY * 0.0011), 260, 8000);
      this.update();
    }
    update() {
      if (this.mode !== '3d') return;
      const sp = Math.sin(this.phi), cp = Math.cos(this.phi);
      this.cam.position.set(
        this.target.x + this.radius * sp * Math.sin(this.theta),
        this.target.y + this.radius * cp,
        this.target.z + this.radius * sp * Math.cos(this.theta)
      );
      this.cam.lookAt(this.target);
      this.cam.updateMatrixWorld();
    }
    fit() {
      const e = state.enclosure;
      this.target.set(0, -e.H * 0.04, e.D * 0.28);
      this.radius = Math.max(e.W * 1.12, e.H * 1.42, 620) + e.D * 0.95;
      this.theta = 0.42; this.phi = 1.12;
      this.update();
    }
  }

  /* =======================================================================
     GÖVDE / MONTAJ PLAKASI / IZGARA
     ======================================================================= */
  function plateW() { return state.enclosure.W - 2 * WALL; }
  function plateH() { return state.enclosure.H - 2 * WALL; }

  function clearGroup(g, disposeMats) {
    g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (disposeMats && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    while (g.children.length) g.remove(g.children[0]);
  }

  function makePlateGrid(PW, PH, z) {
    const pos = [], step = 50, hw = PW / 2, hh = PH / 2;
    for (let x = -Math.floor((hw - 8) / step) * step; x <= hw - 8; x += step) {
      if (Math.abs(x) > hw - 8) continue;
      pos.push(x, -hh, z, x, hh, z);
    }
    for (let y = -Math.floor((hh - 8) / step) * step; y <= hh - 8; y += step) {
      if (Math.abs(y) > hh - 8) continue;
      pos.push(-hw, y, z, hw, y, z);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const mat = new T.LineBasicMaterial({ color: 0x5f7fa3, transparent: true, opacity: 0.26, depthWrite: false });
    const lines = new T.LineSegments(geo, mat);
    lines.renderOrder = 1;
    return lines;
  }

  function rebuildEnclosure() {
    clearGroup(envGroup, true);
    const e = state.enclosure, W = e.W, H = e.H, D = e.D, pz = e.plateZ, t = WALL;
    const PW = plateW(), PH = plateH();
    const P = (color, o) => new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2, ...(o || {}) });
    const box = (w, h, d, mat, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; envGroup.add(m); return m;
    };
    const wallMat = P(0xd4dbe4, { roughness: 0.48, metalness: 0.32 });
    const innerMat = P(0x98a5b6, { roughness: 0.6, metalness: 0.25 });
    const plateMat = P(0xc3ccd6, { roughness: 0.34, metalness: 0.68 });
    // arka duvar (iç yüzü koyu) ve dış kabuk
    box(W, H, 4, P(0xbfc8d3, { roughness: 0.55, metalness: 0.3 }), 0, 0, 2);
    // yan duvarlar
    box(t, H, D, wallMat, -(W / 2 - t / 2), 0, D / 2);
    box(t, H, D, wallMat, (W / 2 - t / 2), 0, D / 2);
    // üst / alt duvarlar
    box(W - 2 * t, t, D, wallMat, 0, H / 2 - t / 2, D / 2);
    box(W - 2 * t, t, D, wallMat, 0, -(H / 2 - t / 2), D / 2);
    // montaj plakası (ön yüzü z = plateZ)
    box(PW, PH, 2.5, plateMat, 0, 0, pz - 1.25);
    // plaka arkasındaki boşluk koyu görünsün diye ince arka panel
    box(PW, PH, 0.6, innerMat, 0, 0, 4.4);
    // dış hat çizgileri
    const edges = new T.LineSegments(
      new T.EdgesGeometry(new T.BoxGeometry(W, H, D)),
      new T.LineBasicMaterial({ color: 0x86b3dd, transparent: true, opacity: 0.5 })
    );
    edges.position.set(0, 0, D / 2);
    envGroup.add(edges);
    // plaka kenar çizgisi
    const pEdges = new T.LineSegments(
      new T.EdgesGeometry(new T.BoxGeometry(PW, PH, 2.5)),
      new T.LineBasicMaterial({ color: 0x2f6a8f, transparent: true, opacity: 0.7 })
    );
    pEdges.position.set(0, 0, pz - 1.25);
    envGroup.add(pEdges);
    // plaka ızgarası
    plateGrid = makePlateGrid(PW, PH, pz + 0.25);
    plateGrid.visible = !!state.settings.gridShow;
    envGroup.add(plateGrid);
    // kapı
    doorGroup = new T.Group();
    const doorPanel = new T.Mesh(
      new T.PlaneGeometry(W, H),
      new T.MeshStandardMaterial({ color: 0x6fd4ff, transparent: true, opacity: 0.06, roughness: 0.1, metalness: 0.1, side: T.DoubleSide, depthWrite: false })
    );
    doorPanel.position.set(0, 0, D + 1.5);
    doorGroup.add(doorPanel);
    const doorEdges = new T.LineSegments(
      new T.EdgesGeometry(new T.BoxGeometry(W, H, 3)),
      new T.LineBasicMaterial({ color: 0x59c9f3, transparent: true, opacity: 0.7 })
    );
    doorEdges.position.set(0, 0, D + 1.5);
    doorGroup.add(doorEdges);
    doorGroup.visible = !!state.settings.door && mode === '3d';
    envGroup.add(doorGroup);
    // zemin: gölge yakalayıcı + ızgara
    const floorY = -H / 2 - 42;
    const shadow = new T.Mesh(new T.PlaneGeometry(4600, 4600), new T.ShadowMaterial({ opacity: 0.32 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, floorY, D / 2);
    shadow.receiveShadow = true;
    envGroup.add(shadow);
    const grid = new T.GridHelper(3600, 72, 0x2a4668, 0x18293f);
    grid.position.set(0, floorY - 0.6, D / 2);
    grid.material.transparent = true;
    grid.material.opacity = 0.55;
    envGroup.add(grid);
  }

  /* =======================================================================
     GÖRÜNÜM: 3B / 2B
     ======================================================================= */
  const v2 = { cx: 0, cy: 0, zoom: 1, baseHalf: 400 };

  function updateOrtho() {
    const e = state.enclosure;
    const aspect = vw / Math.max(1, vh);
    const needH = (e.H + 190) / 2, needW = (e.W + 220) / 2;
    v2.baseHalf = Math.max(needH, needW / aspect);
    const halfH = v2.baseHalf / v2.zoom, halfW = halfH * aspect;
    cam2.left = v2.cx - halfW; cam2.right = v2.cx + halfW;
    cam2.top = v2.cy + halfH; cam2.bottom = v2.cy - halfH;
    cam2.position.set(v2.cx, v2.cy, 4000);
    cam2.up.set(0, 1, 0);
    cam2.lookAt(v2.cx, v2.cy, 0);
    cam2.updateProjectionMatrix();
    cam2.updateMatrixWorld(true);
  }
  function fitView2D() { v2.cx = 0; v2.cy = 0; v2.zoom = 1; updateOrtho(); }

  function onResize() {
    vw = Math.max(50, viewport.clientWidth);
    vh = Math.max(50, viewport.clientHeight);
    renderer.setSize(vw, vh, false);
    cam1.aspect = vw / vh;
    cam1.updateProjectionMatrix();
    updateOrtho();
  }

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    tool = 'select';
    cancelMeasure();
    interaction = null;
    if (orbit) orbit.enabled = true;
    camera = m === '3d' ? cam1 : cam2;
    if (orbit) orbit.mode = m;
    if (m === '2d') { fitView2D(); } else { orbit.update(); }
    keyLight.castShadow = (m === '3d'); // 2B teknik görünümde gölge olmasın
    if (doorGroup) doorGroup.visible = !!state.settings.door && m === '3d';
    $$('.view-toggle button').forEach(b => b.classList.toggle('active', b.dataset.view === m));
    $('#viewBadge').textContent = m === '3d' ? '3B Görünüm' : '2B Ön Görünüm · Montaj plakası';
    $('#viewHelp').innerHTML = m === '3d'
      ? '<span><kbd>Sol tık + sürükle</kbd> döndür</span><span><kbd>Sağ tık + sürükle</kbd> kaydır</span><span><kbd>Tekerlek</kbd> yakınlaştır</span>'
      : '<span><kbd>Sol tık + sürükle</kbd> kaydır</span><span><kbd>Tekerlek</kbd> yakınlaştır</span><span><kbd>Bileşene tıkla</kbd> seç & taşı</span>';
    updateToolbar();
    refreshUI();
  }

  /* =======================================================================
     BİLEŞENLER
     ======================================================================= */
  const itemMeshes = new Map();
  const tagEls = new Map();

  function itemById(id) { return state.items.find(it => it.id === id) || null; }
  function kindOf(it) { const c = CAT[it.type]; return c ? c.kind : 'device'; }
  function effDims(it) { return (it.rot % 180 !== 0) ? { w: it.h, h: it.w } : { w: it.w, h: it.h }; }
  function itemLabel(it) { return it.tag || (CAT[it.type] ? CAT[it.type].name : it.type); }

  function nextTag(prefix) {
    if (!prefix) return '';
    const n = (state.counters[prefix] || 0) + 1;
    state.counters[prefix] = n;
    return prefix + n;
  }

  function buildItemMesh(it) {
    const old = itemMeshes.get(it.id);
    if (old) { itemsGroup.remove(old); clearGroup(old, false); itemMeshes.delete(it.id); }
    const g = PanoCatalog.build(it);
    g.traverse(o => { o.userData.itemId = it.id; });
    g.position.set(it.x, it.y, state.enclosure.plateZ);
    g.rotation.z = (it.rot || 0) * Math.PI / 180;
    itemsGroup.add(g);
    itemMeshes.set(it.id, g);
    return g;
  }
  function syncItemMesh(it) {
    const g = itemMeshes.get(it.id);
    if (g) g.position.set(it.x, it.y, state.enclosure.plateZ);
  }
  function rebuildAllItems() {
    for (const g of itemMeshes.values()) { itemsGroup.remove(g); clearGroup(g, false); }
    itemMeshes.clear();
    state.items.forEach(buildItemMesh);
  }

  function fitsPlate(x, y, w, h) {
    const g = state.settings.grid;
    const PW = plateW(), PH = plateH();
    if (Math.abs(x) + w / 2 > PW / 2 - 3) return false;
    if (Math.abs(y) + h / 2 > PH / 2 - 3) return false;
    return true;
  }
  function candConflicts(cx, cy, w, h, d, kind, ignoreId) {
    const pz = state.enclosure.plateZ;
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    for (const o of state.items) {
      if (o.id === ignoreId) continue;
      const ok = kindOf(o), e = effDims(o);
      if ((kind === 'rail' && ok === 'device') || (ok === 'rail' && kind === 'device')) continue;
      const ox = Math.min(x1, o.x + e.w / 2) - Math.max(x0, o.x - e.w / 2);
      const oy = Math.min(y1, o.y + e.h / 2) - Math.max(y0, o.y - e.h / 2);
      const oz = Math.min(pz + d, pz + o.d) - pz;
      if (ox > 0.05 && oy > 0.05 && oz > 0.05) return true;
    }
    return false;
  }
  function findFreeSpot(w, h, d, kind, ignoreId, startX = 0, startY = 0) {
    const g = Math.max(5, state.settings.grid);
    const step = Math.max(10, g * 2);
    if (fitsPlate(startX, startY, w, h) && !candConflicts(startX, startY, w, h, d, kind, ignoreId)) return { x: startX, y: startY };
    const PW = plateW(), PH = plateH();
    for (let r = step; r <= Math.max(PW, PH); r += step) {
      const pts = [];
      for (let i = -r; i <= r; i += step) { pts.push([i, r], [i, -r]); }
      for (let j = -r + step; j <= r - step; j += step) { pts.push([r, j], [-r, j]); }
      for (const [dx, dy] of pts) {
        const x = snap(startX + dx, g), y = snap(startY + dy, g);
        if (fitsPlate(x, y, w, h) && !candConflicts(x, y, w, h, d, kind, ignoreId)) return { x, y };
      }
    }
    const x = snap(startX, g), y = snap(startY, g);
    return { x, y };
  }

  function addItem(type, opts) {
    opts = opts || {};
    const c = CAT[type];
    if (!c) return null;
    const rot = opts.rot || 0;
    const e = rot % 180 ? { w: c.h, h: c.w } : { w: c.w, h: c.h };
    const x0 = opts.x !== undefined ? opts.x : (opts.startX !== undefined ? opts.startX : 0);
    const y0 = opts.y !== undefined ? opts.y : (opts.startY !== undefined ? opts.startY : 0);
    const id = uid();
    const it = {
      id, type, tag: c.kind === 'device' ? nextTag(c.prefix) : '',
      x: x0, y: y0, rot, w: c.w, h: c.h, d: c.d, power: c.power
    };
    if (!opts.exact) {
      const pos = findFreeSpot(e.w, e.h, c.d, c.kind, id, x0, y0);
      it.x = pos.x; it.y = pos.y;
    }
    state.items.push(it);
    buildItemMesh(it);
    return it;
  }

  function deleteItem(id) {
    const idx = state.items.findIndex(i => i.id === id);
    if (idx < 0) return;
    pushUndo();
    const [it] = state.items.splice(idx, 1);
    const g = itemMeshes.get(id);
    if (g) { itemsGroup.remove(g); clearGroup(g, false); itemMeshes.delete(id); }
    if (state.selectedId === id) state.selectedId = null;
    refreshUI();
    toast(itemLabel(it) + ' silindi', 'info');
  }

  function duplicateItem(id) {
    const src = itemById(id);
    if (!src) return;
    const c = CAT[src.type];
    pushUndo();
    const e = effDims(src);
    const g = state.settings.grid;
    const pos = findFreeSpot(e.w, e.h, src.d, c.kind, null, snap(src.x + e.w + Math.max(10, g), g), src.y);
    const it = {
      id: uid(), type: src.type, tag: c.kind === 'device' ? nextTag(c.prefix) : '',
      x: pos.x, y: pos.y, rot: src.rot, w: src.w, h: src.h, d: src.d, power: src.power
    };
    state.items.push(it);
    buildItemMesh(it);
    selectItem(it.id, true);
    refreshUI();
    toast(itemLabel(it) + ' kopyalandı', 'ok');
  }

  function rotateItem(id) {
    const it = itemById(id);
    if (!it) return;
    pushUndo();
    it.rot = ((it.rot || 0) + 90) % 180;
    buildItemMesh(it);
    refreshUI();
  }

  function moveItemTo(it, x, y, noUndo) {
    if (x === it.x && y === it.y) return;
    if (!noUndo) pushUndo();
    it.x = x; it.y = y;
    syncItemMesh(it);
  }

  function selectItem(id, switchTab) {
    state.selectedId = (id && itemById(id)) ? id : null;
    if (state.selectedId && switchTab) activateTab('props');
    updateSelectionHelper();
    updateTagClasses();
    renderProps();
    updateStatus();
    scheduleSave();
  }

  function updateSelectionHelper() {
    if (selHelper) { scene.remove(selHelper); selHelper.geometry.dispose(); selHelper.material.dispose(); selHelper = null; }
    const it = itemById(state.selectedId);
    const g = it ? itemMeshes.get(it.id) : null;
    if (!it || !g) return;
    g.updateMatrixWorld(true);
    selHelper = new T.BoxHelper(g, 0x3fe0ff);
    selHelper.material.depthTest = false;
    selHelper.material.transparent = true;
    selHelper.material.opacity = 0.95;
    selHelper.renderOrder = 20;
    scene.add(selHelper);
  }

  /* =======================================================================
     HESAPLAMALAR: ÇAKIŞMA / TERMAL / BOM / DELME
     ======================================================================= */
  let lastConflicts = { pairs: [], oob: [], deep: [], bad: new Set() };

  function computeConflicts() {
    const pz = state.enclosure.plateZ, D = state.enclosure.D;
    const PW = plateW(), PH = plateH();
    const pairs = [], oob = new Set(), deep = new Map();
    const list = state.items.map(it => {
      const e = effDims(it);
      return { it, hw: e.w / 2, hh: e.h / 2, z0: pz, z1: pz + it.d, kind: kindOf(it) };
    });
    for (const b of list) {
      const it = b.it;
      if (Math.abs(it.x) + b.hw > PW / 2 + 0.01 || Math.abs(it.y) + b.hh > PH / 2 + 0.01) oob.add(it.id);
      const over = pz + it.d - (D - DOOR_CLEAR);
      if (over > 0.01) deep.set(it.id, over);
    }
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if ((a.kind === 'rail' && b.kind === 'device') || (b.kind === 'rail' && a.kind === 'device')) continue;
        const ox = Math.min(a.it.x + a.hw, b.it.x + b.hw) - Math.max(a.it.x - a.hw, b.it.x - b.hw);
        const oy = Math.min(a.it.y + a.hh, b.it.y + b.hh) - Math.max(a.it.y - a.hh, b.it.y - b.hh);
        const oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
        if (ox > 0.05 && oy > 0.05 && oz > 0.05) pairs.push([a.it.id, b.it.id]);
      }
    }
    const bad = new Set(oob); deep.forEach((v, k) => bad.add(k));
    pairs.forEach(p => { bad.add(p[0]); bad.add(p[1]); });
    return { pairs, oob: [...oob], deep: [...deep.entries()].map(([id, over]) => ({ id, over })), bad };
  }

  function computeThermal() {
    const e = state.enclosure, s = state.settings;
    const P = state.items.reduce((a, it) => a + (it.power || 0), 0);
    const A = 1.8 * (e.H / 1000) * ((e.W + e.D) / 1000) + 1.4 * (e.W / 1000) * (e.D / 1000); // m² (IEC 60890)
    const k = 5.5; // W/(m²·K) doğal taşınım
    const dT = A > 0 ? P / (k * A) : 0;
    const Tin = s.ambient + dT;
    const ok = Tin <= s.maxTemp + 0.05;
    const fanFlow = ok ? 0 : 3.1 * P / Math.max(1, s.maxTemp - s.ambient);
    return { P, A, k, dT, Tin, ok, fanFlow, ambient: s.ambient, maxTemp: s.maxTemp };
  }

  function bomRows() {
    const map = new Map();
    for (const it of state.items) {
      const c = CAT[it.type];
      if (!c) continue;
      const key = [it.type, it.w, it.h, it.d].join('|');
      let r = map.get(key);
      if (!r) { r = { name: c.name, cat: c.cat, count: 0, w: it.w, h: it.h, d: it.d, unitPower: it.power, tags: [], type: it.type }; map.set(key, r); }
      r.count++;
      if (it.tag) r.tags.push(it.tag);
    }
    return Array.from(map.values()).map((r, i) => ({ ...r, idx: i + 1, totalPower: r.unitPower * r.count }));
  }

  function drillHoles() {
    const PW = plateW(), PH = plateH();
    const out = [];
    for (const it of state.items) {
      const holes = PanoCatalog.localHoles(it);
      if (!holes.length) continue;
      const rad = ((it.rot || 0) % 360) * Math.PI / 180;
      const cs = Math.cos(rad), sn = Math.sin(rad);
      for (const h of holes) {
        const wx = it.x + h.x * cs - h.y * sn;
        const wy = it.y + h.x * sn + h.y * cs;
        out.push({
          tag: it.tag || CAT[it.type].name, type: CAT[it.type].name,
          x: round1(wx + PW / 2), y: round1(wy + PH / 2), dia: h.dia
        });
      }
    }
    out.sort((a, b) => (a.x - b.x) || (a.y - b.y));
    return out;
  }

  /* =======================================================================
     KAPLAMALAR: ÇAKIŞMA KUTULARI + ETİKETLER
     ======================================================================= */
  function updateOverlays() {
    lastConflicts = computeConflicts();
    clearGroup(overlayGroup, true);
    const pz = state.enclosure.plateZ;
    const mat = new T.LineBasicMaterial({ color: 0xff5f70, transparent: true, opacity: 0.95, depthTest: false });
    lastConflicts.bad.forEach(id => {
      const it = itemById(id);
      if (!it) return;
      const e = effDims(it);
      const edges = new T.EdgesGeometry(new T.BoxGeometry(e.w + 5, e.h + 5, it.d + 5));
      const lines = new T.LineSegments(edges, mat);
      lines.position.set(it.x, it.y, pz + it.d / 2);
      lines.renderOrder = 16;
      overlayGroup.add(lines);
    });
    updateTagClasses();
  }

  const tagLift = new Map();
  function rebuildTags() {
    const layer = $('#tagLayer');
    layer.innerHTML = '';
    tagEls.clear();
    tagLift.clear();
    /* Aynı sırada yan yana olan etiketleri iki kademeye dağıt (üst üste binmesin) */
    const byY = new Map();
    const sorted = state.items.filter(it => it.tag).slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
    for (const it of sorted) {
      const key = Math.round(it.y / 12);
      let g = byY.get(key);
      if (!g) { g = { last: -1e9, row: 0 }; byY.set(key, g); }
      if (it.x - g.last < 38) g.row = (g.row + 1) % 2; else g.row = 0;
      g.last = it.x;
      tagLift.set(it.id, g.row * 18);
      const el = document.createElement('div');
      el.className = 'tag';
      el.textContent = it.tag;
      layer.appendChild(el);
      tagEls.set(it.id, el);
    }
    layer.style.display = state.settings.labels ? '' : 'none';
    updateTagClasses();
  }
  function updateTagClasses() {
    const bad = lastConflicts.bad || new Set();
    for (const [id, el] of tagEls) {
      el.classList.toggle('sel', id === state.selectedId);
      el.classList.toggle('bad', bad.has(id));
    }
  }
  const _v = new T.Vector3();
  function updateTagPositions() {
    if (!state.settings.labels || !tagEls.size) return;
    const pz = state.enclosure.plateZ;
    for (const [id, el] of tagEls) {
      const it = itemById(id);
      if (!it) { el.style.display = 'none'; continue; }
      const e = effDims(it);
      _v.set(it.x, it.y + e.h / 2 + 3 + (tagLift.get(id) || 0), pz + it.d + 3).project(camera);
      if (_v.z < -1 || _v.z > 1) { el.style.display = 'none'; continue; }
      const x = (_v.x * 0.5 + 0.5) * vw, y = (-_v.y * 0.5 + 0.5) * vh;
      if (x < -60 || x > vw + 60 || y < -20 || y > vh + 20) { el.style.display = 'none'; continue; }
      el.style.display = '';
      el.style.transform = 'translate(-50%, -100%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    }
  }

  /* =======================================================================
     ÖLÇÜM ARACI
     ======================================================================= */
  const measure = { pts: [] };
  function setMeasureReadout(txt) { $('#measureReadout').textContent = txt || ''; }

  function addMeasureMarker(x, y, z) {
    const m = new T.Mesh(new T.SphereGeometry(3.2, 14, 10), new T.MeshBasicMaterial({ color: 0xffb454, depthTest: false, transparent: true, opacity: 1 }));
    m.position.set(x, y, z);
    m.renderOrder = 32;
    measureGroup.add(m);
  }
  function measureClick(p) {
    const pz = state.enclosure.plateZ;
    if (measure.pts.length >= 2) { measure.pts = []; clearGroup(measureGroup, true); }
    measure.pts.push({ x: p.x, y: p.y });
    addMeasureMarker(p.x, p.y, pz + 2);
    if (measure.pts.length === 1) {
      setMeasureReadout('İlk nokta: ' + ptLabel(p.x, p.y) + ' — ikinci noktayı seçin');
    } else {
      const a = measure.pts[0], b = measure.pts[1];
      const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y), dist = Math.hypot(dx, dy);
      const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(a.x, a.y, pz + 2), new T.Vector3(b.x, b.y, pz + 2)]);
      const line = new T.Line(geo, new T.LineBasicMaterial({ color: 0xffb454, depthTest: false, transparent: true }));
      line.renderOrder = 31;
      measureGroup.add(line);
      setMeasureReadout('ΔX ' + numTR(dx) + ' · ΔY ' + numTR(dy) + ' · Mesafe ' + numTR(dist) + ' mm');
    }
  }
  function ptLabel(x, y) {
    return 'X ' + numTR(x + plateW() / 2) + ' / Y ' + numTR(y + plateH() / 2);
  }
  function cancelMeasure() {
    measure.pts = [];
    clearGroup(measureGroup, true);
    setMeasureReadout('');
    const hint = $('#measureHint');
    if (hint) hint.classList.add('hidden');
  }
  function updateToolbar() {
    $$('#toolbar button').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
    $('#measureHint').classList.toggle('hidden', tool !== 'measure');
    if (dom) dom.style.cursor = tool === 'measure' ? 'crosshair' : '';
  }
  function setTool(t) {
    tool = t;
    cancelMeasure();
    if (t === 'measure') setMeasureReadout('İki nokta seçin…');
    updateToolbar();
  }

  /* =======================================================================
     FARE / İŞARETÇİ ETKİLEŞİMİ
     ======================================================================= */
  let interaction = null;
  const raycaster = new T.Raycaster();
  const _ndc = new T.Vector2();
  const _plane = new T.Plane(new T.Vector3(0, 0, 1), 0);

  function setRay(e) {
    const r = dom.getBoundingClientRect();
    _ndc.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    _ndc.y = -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
    raycaster.setFromCamera(_ndc, camera);
  }
  function planePoint(z, e) {
    setRay(e);
    _plane.constant = -z;
    const out = new T.Vector3();
    return raycaster.ray.intersectPlane(_plane, out) ? out : null;
  }
  function pickItem(e) {
    setRay(e);
    const hits = raycaster.intersectObjects(itemsGroup.children, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.itemId) o = o.parent;
      if (o && o.userData.itemId && itemById(o.userData.itemId)) return o.userData.itemId;
    }
    return null;
  }
  function updateCursorCoord(e) {
    const el = $('#stCursor');
    if (!el) return;
    const p = planePoint(state.enclosure.plateZ, e);
    if (!p) return;
    el.textContent = 'İmleç: ' + ptLabel(p.x, p.y) + ' mm';
  }
  function hoverCursor(e) {
    if (tool !== 'select') { dom.style.cursor = tool === 'measure' ? 'crosshair' : 'grab'; return; }
    dom.style.cursor = pickItem(e) ? 'move' : 'grab';
  }

  function liveRefresh() {
    updateOverlays();
    const it = itemById(state.selectedId);
    const g = it ? itemMeshes.get(it.id) : null;
    if (selHelper && g) { g.updateMatrixWorld(true); selHelper.setFromObject(g); }
    if ($('#panel-props').classList.contains('active')) renderProps();
    if ($('#panel-check').classList.contains('active')) renderCheck();
    updateStatus();
    scheduleSave();
  }

  function onPointerDown(e) {
    if (e.target !== dom) return;
    const left = e.button === 0;

    /* Ölçüm aracı */
    if (tool === 'measure') {
      if (!left) return;
      if (orbit) orbit.enabled = false;
      const p = planePoint(state.enclosure.plateZ, e);
      if (p) measureClick(p);
      return;
    }
    if (!left) return;
    updateCursorCoord(e);

    if (mode === '3d') {
      const id = pickItem(e);
      if (id) {
        const it = itemById(id);
        if (!it) return;
        if (orbit) orbit.enabled = false;
        selectItem(id, true);
        const p = planePoint(state.enclosure.plateZ, e);
        interaction = { kind: 'item', id, offX: it.x - (p ? p.x : it.x), offY: it.y - (p ? p.y : it.y), moved: false, startX: e.clientX, startY: e.clientY };
        try { dom.setPointerCapture(e.pointerId); } catch (_) { /* yoksay */ }
      } else {
        interaction = { kind: 'empty3d', startX: e.clientX, startY: e.clientY };
      }
      return;
    }

    /* 2B görünüm */
    const id = pickItem(e);
    if (id) {
      const it = itemById(id);
      if (!it) return;
      selectItem(id, true);
      const p = planePoint(state.enclosure.plateZ, e);
      interaction = { kind: 'item', id, offX: it.x - (p ? p.x : it.x), offY: it.y - (p ? p.y : it.y), moved: false, startX: e.clientX, startY: e.clientY };
      try { dom.setPointerCapture(e.pointerId); } catch (_) { /* yoksay */ }
    } else {
      interaction = { kind: 'pan2d', startX: e.clientX, startY: e.clientY, moved: false, cx: v2.cx, cy: v2.cy };
      try { dom.setPointerCapture(e.pointerId); } catch (_) { /* yoksay */ }
    }
  }

  function onPointerMove(e) {
    updateCursorCoord(e);
    if (!interaction) { hoverCursor(e); return; }
    if (interaction.kind === 'item') {
      if (!interaction.moved) {
        if (Math.hypot(e.clientX - interaction.startX, e.clientY - interaction.startY) < 3) return;
        interaction.moved = true;
        pushUndo();
      }
      const p = planePoint(state.enclosure.plateZ, e);
      if (!p) return;
      const it = itemById(interaction.id);
      if (!it) return;
      const g = state.settings.grid;
      const nx = snap(p.x + interaction.offX, g), ny = snap(p.y + interaction.offY, g);
      if (nx !== it.x || ny !== it.y) {
        it.x = nx; it.y = ny;
        syncItemMesh(it);
        liveRefresh();
      }
    } else if (interaction.kind === 'pan2d') {
      const dx = e.clientX - interaction.startX, dy = e.clientY - interaction.startY;
      if (!interaction.moved) {
        if (Math.hypot(dx, dy) < 3) return;
        interaction.moved = true;
      }
      const halfH = v2.baseHalf / v2.zoom, halfW = halfH * (vw / Math.max(1, vh));
      v2.cx = interaction.cx - dx * (2 * halfW / Math.max(1, vw));
      v2.cy = interaction.cy + dy * (2 * halfH / Math.max(1, vh));
      updateOrtho();
    }
  }

  function onPointerUp(e) {
    if (orbit) orbit.enabled = true;
    const cur = interaction;
    interaction = null;
    if (!cur) return;
    if (cur.kind === 'empty3d') {
      if (Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY) < 4 && state.selectedId) selectItem(null);
    } else if (cur.kind === 'pan2d') {
      if (!cur.moved && state.selectedId) selectItem(null);
    } else if (cur.kind === 'item') {
      if (cur.moved) { refreshUI(); toast(itemLabel(itemById(cur.id) || { tag: 'Bileşen' }) + ' taşındı', 'info'); }
    }
  }

  function initPointer() {
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('pointerleave', () => { const el = $('#stCursor'); if (el && !interaction) el.textContent = 'İmleç: —'; });
    dom.addEventListener('wheel', e => {
      if (mode !== '2d') return;
      e.preventDefault();
      const r = dom.getBoundingClientRect();
      const aspect = vw / Math.max(1, vh);
      const halfH = v2.baseHalf / v2.zoom, halfW = halfH * aspect;
      const mx = (e.clientX - r.left) / Math.max(1, r.width), my = (e.clientY - r.top) / Math.max(1, r.height);
      const wx = v2.cx + (mx - 0.5) * 2 * halfW, wy = v2.cy - (my - 0.5) * 2 * halfH;
      const f = Math.exp(-e.deltaY * 0.0012);
      v2.zoom = clamp(v2.zoom * f, 0.3, 16);
      const nH = v2.baseHalf / v2.zoom, nW = nH * aspect;
      v2.cx = wx - (mx - 0.5) * 2 * nW;
      v2.cy = wy + (my - 0.5) * 2 * nH;
      updateOrtho();
    }, { passive: false });
  }

  /* ------------------------- klavye kısayolları ------------------------- */
  window.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    const mod = e.ctrlKey || e.metaKey;
    const k = (e.key || '').toLowerCase();
    if (mod && k === 'z') { if (typing) return; e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && k === 'y') { if (typing) return; e.preventDefault(); redo(); return; }
    if (mod && k === 's') { e.preventDefault(); saveProject(); return; }
    if (mod && k === 'd') { if (typing) return; e.preventDefault(); if (state.selectedId) duplicateItem(state.selectedId); return; }
    if (typing) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.selectedId) { e.preventDefault(); deleteItem(state.selectedId); }
      return;
    }
    if (e.key === 'Escape') {
      if (tool === 'measure') setTool('select'); else if (state.selectedId) selectItem(null);
      return;
    }
    if (k === 'r' && state.selectedId) { rotateItem(state.selectedId); return; }
    if (k === 'f') { if (mode === '3d') orbit.fit(); else fitView2D(); return; }
    if (k === 'v') { setTool('select'); return; }
    if (k === 'm') { setTool('measure'); return; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (arrows[e.key] && state.selectedId) {
      e.preventDefault();
      const it = itemById(state.selectedId);
      if (!it) return;
      const g = state.settings.grid;
      moveItemTo(it, it.x + arrows[e.key][0] * g, it.y + arrows[e.key][1] * g);
      refreshUI();
    }
  });

  /* =======================================================================
     ARAYÜZ: KATALOG
     ======================================================================= */
  const ui = { cat: 'Tümü', q: '' };
  function renderChips() {
    $('#catChips').innerHTML = PanoCatalog.categories.map(c =>
      '<button class="chip' + (c === ui.cat ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('');
  }
  function renderCatalog() {
    const list = $('#catList');
    const q = ui.q.trim().toLocaleLowerCase('tr-TR');
    const shown = PanoCatalog.list.filter(c =>
      (ui.cat === 'Tümü' || c.cat === ui.cat) &&
      (!q || (c.name + ' ' + c.cat + ' ' + (c.desc || '')).toLocaleLowerCase('tr-TR').includes(q)));
    if (!shown.length) { list.innerHTML = '<div class="cat-empty">Aramanızla eşleşen bileşen bulunamadı.</div>'; return; }
    let html = '', lastCat = '';
    for (const c of PanoCatalog.list) {
      if (!shown.includes(c)) continue;
      if (ui.cat === 'Tümü' && c.cat !== lastCat) { html += '<div class="cat-group-title">' + esc(c.cat) + '</div>'; lastCat = c.cat; }
      const letter = c.name.trim().charAt(0).toLocaleUpperCase('tr-TR');
      html += '<button class="cat-card" data-type="' + c.type + '" title="' + esc(c.desc || c.name) + '">' +
        '<span class="swatch" style="--sw:' + c.swatch + '">' + esc(letter) + '</span>' +
        '<span class="ci"><b>' + esc(c.name) + '</b><small>' + c.w + ' × ' + c.h + ' × ' + c.d + ' mm' + (c.power ? ' · ' + numTR(c.power) + ' W' : '') + '</small></span>' +
        '<span class="plus">+</span></button>';
    }
    list.innerHTML = html;
  }

  /* =======================================================================
     ARAYÜZ: SEKMELER
     ======================================================================= */
  function activateTab(name) {
    $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    $$('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + name));
    if (name === 'check') renderCheck();
    else if (name === 'bom') renderBom();
    else if (name === 'drill') renderDrill();
    else if (name === 'props') renderProps();
  }

  /* ------------------------- Seçim sekmesi ------------------------- */
  function renderProps() {
    const box = $('#propsBody');
    const it = itemById(state.selectedId);
    if (!it) {
      const P = state.items.reduce((a, x) => a + (x.power || 0), 0);
      const g = state.settings.grid;
      box.innerHTML =
        '<div class="empty-state">' +
          '<div class="big-icon"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l14 8-6.5 1.6L9.5 19z"/></svg></div>' +
          '<b>Bir bileşen seçin</b>' +
          '<p>Sahada bir bileşene tıklayın ya da soldaki kütüphaneden ekleyin. Seçili bileşeni sürükleyerek taşıyabilirsiniz.</p>' +
        '</div>' +
        '<div class="stat-row">' +
          '<div class="stat-box"><b>' + state.items.length + '</b><small>Bileşen</small></div>' +
          '<div class="stat-box"><b>' + numTR(P) + '</b><small>Güç kaybı (W)</small></div>' +
          '<div class="stat-box"><b>' + bomRows().length + '</b><small>Kalem</small></div>' +
        '</div>' +
        '<ul class="tips">' +
          '<li><kbd>Sol tık</kbd> seç · <kbd>Sürükle</kbd> taşı (ızgara adımı ' + g + ' mm)</li>' +
          '<li><kbd>R</kbd> 90° döndür · <kbd>Ctrl</kbd>+<kbd>D</kbd> kopyala · <kbd>Del</kbd> sil</li>' +
          '<li><kbd>Ok tuşları</kbd> ızgara adımı kadar kaydır</li>' +
          '<li><kbd>Ctrl</kbd>+<kbd>Z</kbd> geri al · <kbd>Ctrl</kbd>+<kbd>Y</kbd> ileri al</li>' +
          '<li><kbd>F</kbd> görünümü sıfırla · <kbd>M</kbd> ölçüm aracı · <kbd>V</kbd> seçim aracı</li>' +
        '</ul>';
      return;
    }
    const c = CAT[it.type];
    const e = effDims(it);
    const cf = computeConflicts();
    const problems = [];
    if (cf.oob.includes(it.id)) problems.push('Montaj plakası sınırlarının dışında.');
    const dp = cf.deep.find(d => d.id === it.id);
    if (dp) problems.push('Kapı derinliğini ' + numTR(dp.over) + ' mm aşıyor.');
    cf.pairs.forEach(([a, b]) => { if (a === it.id || b === it.id) problems.push(itemLabel(itemById(a === it.id ? b : a)) + ' ile çakışıyor.'); });

    const statusHtml = problems.length
      ? '<div class="status-line bad"><span class="dot"></span><span>' + problems.map(esc).join('<br>') + '</span></div>'
      : '<div class="status-line ok"><span class="dot"></span><span>Konum ve derinlik uygun. Çakışma yok.</span></div>';

    const dimFields = c.resizable
      ? '<label class="full">Uzunluk / X ölçüsü (mm)<input type="number" data-prop="w" min="' + c.minW + '" max="' + c.maxW + '" step="10" value="' + it.w + '"></label>' +
        '<label>Kesit Y (mm)<input type="text" value="' + it.h + '" readonly></label>' +
        '<label>Derinlik Z (mm)<input type="text" value="' + it.d + '" readonly></label>'
      : '<label>Genişlik X (mm)<input type="text" value="' + it.w + '" readonly></label>' +
        '<label>Yükseklik Y (mm)<input type="text" value="' + it.h + '" readonly></label>' +
        '<label>Derinlik Z (mm)<input type="text" value="' + it.d + '" readonly></label>' +
        '<label>Yerleşim ölçüsü<input type="text" value="' + e.w + ' × ' + e.h + ' mm" readonly></label>';

    box.innerHTML =
      '<div class="sel-head">' +
        '<div class="sel-swatch" style="--sw:' + c.swatch + '">' + esc(c.name.trim().charAt(0).toLocaleUpperCase('tr-TR')) + '</div>' +
        '<div class="sel-title"><b>' + esc(c.name) + '</b><small>' + esc(c.cat) + ' · ' + (c.kind === 'rail' ? 'Montaj rayı' : c.kind === 'duct' ? 'Kablo kanalı' : 'Ray tipi cihaz') + '</small></div>' +
      '</div>' +
      '<div class="prop-grid">' +
        '<label>Etiket (tag)<input type="text" data-prop="tag" maxlength="14" placeholder="ör. -Q1" value="' + esc(it.tag) + '"></label>' +
        '<label>Yönelim<select data-prop="rot"><option value="0"' + (it.rot % 180 === 0 ? ' selected' : '') + '>0° (yatay)</option><option value="90"' + (it.rot % 180 !== 0 ? ' selected' : '') + '>90° (dikey)</option></select></label>' +
        '<label>X konumu (mm, merkez)<input type="number" data-prop="x" step="1" value="' + it.x + '"></label>' +
        '<label>Y konumu (mm, merkez)<input type="number" data-prop="y" step="1" value="' + it.y + '"></label>' +
        dimFields +
        '<label>Güç kaybı (W)<input type="text" value="' + numTR(it.power) + '" readonly></label>' +
        '<label>Katalog ölçüsü<input type="text" value="' + c.w + ' × ' + c.h + ' × ' + c.d + ' mm" readonly></label>' +
      '</div>' +
      statusHtml +
      '<p class="prop-desc">' + esc(c.desc || '') + '</p>' +
      '<div class="row-btns">' +
        '<button class="btn ghost small" data-act="rotate" title="R">⟳ 90° Döndür</button>' +
        '<button class="btn ghost small" data-act="duplicate" title="Ctrl+D">⧉ Kopyala</button>' +
        '<button class="btn danger small" data-act="delete" title="Delete">🗑 Sil</button>' +
      '</div>';
  }

  /* ------------------------- Gövde sekmesi ------------------------- */
  function syncEnclosureInputs() {
    const e = state.enclosure, s = state.settings;
    $('#enW').value = e.W; $('#enH').value = e.H; $('#enD').value = e.D; $('#enPlateZ').value = e.plateZ;
    $('#enAmbient').value = s.ambient; $('#enMaxTemp').value = s.maxTemp;
    $('#enGrid').value = String(s.grid);
    $('#enLabels').checked = !!s.labels; $('#enDoor').checked = !!s.door; $('#enGridShow').checked = !!s.gridShow;
    $('#enPlateSize').value = plateW() + ' × ' + plateH() + ' mm';
    const usable = e.D - e.plateZ - DOOR_CLEAR;
    $('#enInfo').innerHTML = 'Montaj plakası: <b>' + plateW() + ' × ' + plateH() + ' mm</b> · Kapı önünde kullanılabilir derinlik: <b>' + Math.max(0, round1(usable)) + ' mm</b>';
  }
  function applyEnclosureFromInputs() {
    const val = id => parseFloat($(id).value);
    const ne = {
      W: Math.round(clamp(isFinite(val('#enW')) ? val('#enW') : 800, 300, 1600) / 10) * 10,
      H: Math.round(clamp(isFinite(val('#enH')) ? val('#enH') : 600, 250, 1200) / 10) * 10,
      D: Math.round(clamp(isFinite(val('#enD')) ? val('#enD') : 250, 120, 800) / 10) * 10,
      plateZ: clamp(isFinite(val('#enPlateZ')) ? val('#enPlateZ') : 20, 6, 150)
    };
    const same = ['W', 'H', 'D', 'plateZ'].every(k => ne[k] === state.enclosure[k]);
    if (same) { syncEnclosureInputs(); return; }
    pushUndo();
    state.enclosure = ne;
    rebuildEnclosure();
    rebuildAllItems();
    if (mode === '2d') fitView2D();
    refreshUI();
    updateOrtho();
    toast('Gövde ölçüleri güncellendi', 'info');
  }
  function setSetting(key, value) {
    if (state.settings[key] === value) return;
    pushUndo();
    state.settings[key] = value;
    refreshUI();
  }

  /* ------------------------- Kontrol sekmesi ------------------------- */
  function renderCheck() {
    const th = computeThermal();
    const cf = computeConflicts();
    const warn = [];
    cf.pairs.forEach(([a, b]) => {
      const A = itemById(a), B = itemById(b);
      if (A && B) warn.push({ cls: 'bad', icon: '✕', sel: a, text: itemLabel(A) + ' ↔ ' + itemLabel(B) + ' çakışıyor' });
    });
    cf.oob.forEach(id => { const A = itemById(id); if (A) warn.push({ cls: 'bad', icon: '!', sel: id, text: itemLabel(A) + ' montaj plakası sınırının dışında' }); });
    cf.deep.forEach(d => { const A = itemById(d.id); if (A) warn.push({ cls: 'warn', icon: '↕', sel: d.id, text: itemLabel(A) + ' kapı derinliğini ' + numTR(d.over) + ' mm aşıyor' }); });

    let html = '<div class="section-title">Termal Tahmin (IEC 60890 yaklaşımı)</div>';
    html += '<div class="thermal-grid">' +
      '<div class="tcard"><small>Toplam güç kaybı</small><b>' + numTR(th.P) + '<span>W</span></b></div>' +
      '<div class="tcard"><small>Etkin yüzey alanı</small><b>' + numTR(th.A, 2) + '<span>m²</span></b></div>' +
      '<div class="tcard"><small>Sıcaklık artışı (ΔT)</small><b>' + numTR(th.dT) + '<span>K</span></b></div>' +
      '<div class="tcard hl ' + (th.ok ? 'ok' : 'bad') + '"><small>İç sıcaklık</small><b>' + numTR(th.Tin) + '<span>°C</span></b></div>' +
    '</div>';
    if (th.ok) {
      html += '<div class="verdict ok"><b>✓ Doğal taşınım yeterli</b>İç sıcaklık ' + numTR(th.Tin) + ' °C, izin verilen ' + th.maxTemp + ' °C sınırının altında (ortam ' + th.ambient + ' °C, k = ' + numTR(th.k) + ' W/m²K).</div>';
    } else {
      html += '<div class="verdict bad"><b>⚠ Ek soğutma gerekli</b>İç sıcaklık ' + numTR(th.Tin) + ' °C, izin verilen ' + th.maxTemp + ' °C değerini ' + numTR(th.Tin - th.maxTemp) + ' K aşıyor. Gerekli havalandırma debisi yaklaşık <b>' + numTR(th.fanFlow, 0) + ' m³/sa</b> (ΔT = ' + Math.max(1, th.maxTemp - th.ambient) + ' K için).</div>';
    }

    html += '<div class="section-title">Geometrik Kontroller</div>';
    if (!warn.length) html += '<div class="ok-line"><span class="tick">✓</span><span>Çakışma yok · tüm bileşenler plaka içinde ve kapı derinliğine uygun.</span></div>';
    else html += '<div class="warn-list">' + warn.map((w, i) =>
      '<button class="warn-item ' + w.cls + '" data-sel="' + w.sel + '"><span class="wi">' + w.icon + '</span><span>' + esc(w.text) + '</span></button>').join('') + '</div>';

    const dims = PanoCatalog.categories.filter(c => c !== 'Tümü').map(cat => {
      const n = state.items.filter(it => CAT[it.type].cat === cat).length;
      return n ? cat + ': ' + n : null;
    }).filter(Boolean);
    html += '<div class="section-title">Özet</div><div class="thermal-grid">' +
      '<div class="tcard"><small>Toplam bileşen</small><b>' + state.items.length + '</b></div>' +
      '<div class="tcard"><small>Çakışan çift</small><b>' + cf.pairs.length + '</b></div>' +
      '<div class="tcard"><small>Sınır dışı</small><b>' + cf.oob.length + '</b></div>' +
      '<div class="tcard"><small>Derinlik aşımı</small><b>' + cf.deep.length + '</b></div>' +
    '</div>' + (dims.length ? '<div class="note">' + esc(dims.join(' · ')) + '</div>' : '');
    $('#checkBody').innerHTML = html;
  }

  /* ------------------------- BOM sekmesi ------------------------- */
  function renderBom() {
    const rows = bomRows();
    if (!rows.length) { $('#bomBody').innerHTML = '<div class="table-empty">Henüz bileşen yok. Soldaki kütüphaneden ekleyin.</div>'; return; }
    let totalP = 0;
    let html = '<table class="data-table"><thead><tr><th>#</th><th>Parça</th><th class="num">Adet</th><th>Ölçü (mm)</th><th class="num">Güç (W)</th></tr></thead><tbody>';
    rows.forEach(r => {
      totalP += r.totalPower;
      html += '<tr><td class="num">' + r.idx + '</td><td><span class="tname">' + esc(r.name) + '</span><span class="tsub">' + esc(r.cat) +
        (r.tags.length ? ' · <span class="tagcell">' + esc(r.tags.join(', ')) + '</span>' : '') + '</span></td>' +
        '<td class="num">' + r.count + '</td><td class="num">' + r.w + '×' + r.h + '×' + r.d + '</td><td class="num">' + numTR(r.totalPower) + '</td></tr>';
    });
    html += '</tbody><tfoot><tr><td colspan="2">Toplam (' + rows.length + ' kalem)</td><td class="num">' + state.items.length + '</td><td></td><td class="num">' + numTR(totalP) + '</td></tr></tfoot></table>' +
      '<div class="mini-note">BOM, aynı tip ve ölçüdeki parçaları gruplar. Uzunluğu değiştirilen ray ve kanallar ayrı satırda listelenir.</div>';
    $('#bomBody').innerHTML = html;
  }

  /* ------------------------- Delme sekmesi ------------------------- */
  function renderDrill() {
    const holes = drillHoles();
    const PW = plateW(), PH = plateH();
    let html = '<div class="note" style="margin-top:0">Montaj plakası: <b>' + PW + ' × ' + PH + ' mm</b> · Delik sayısı: <b>' + holes.length + '</b> · Orijin: plakanın sol-alt köşesi (X sağa, Y yukarı).</div>';
    if (!holes.length) {
      html += '<div class="table-empty">Delik üretilecek bileşen yok.<br>DIN rayı, kablo kanalı, güç kaynağı, motor sürücüsü veya fan ekleyin.</div>';
    } else {
      html += '<table class="data-table" style="margin-top:10px"><thead><tr><th class="num">No</th><th>Bileşen</th><th class="num">X (mm)</th><th class="num">Y (mm)</th><th class="num">Çap</th></tr></thead><tbody>';
      holes.forEach((h, i) => {
        html += '<tr><td class="num">' + (i + 1) + '</td><td><span class="tname">' + esc(h.tag) + '</span><span class="tsub">' + esc(h.tag === h.type ? 'Montaj plakası' : h.type) + '</span></td>' +
          '<td class="num">' + numTR(h.x) + '</td><td class="num">' + numTR(h.y) + '</td><td class="num">Ø' + numTR(h.dia) + '</td></tr>';
      });
      html += '</tbody></table><div class="mini-note">DIN rayı delikleri 25 mm adımla, kanal delikleri iki uçtan 15 mm içeride, cihaz delikleri montaj köşelerinden içeride hesaplanır.</div>';
    }
    $('#drillBody').innerHTML = html;
  }

  /* ------------------------- Durum çubuğu & genel yenileme ------------------------- */
  function updateStatus() {
    const s = state.settings, it = itemById(state.selectedId);
    $('#stGrid').textContent = 'Izgara: ' + s.grid + ' mm';
    $('#stSel').textContent = it
      ? 'Seçim: ' + itemLabel(it) + ' (' + CAT[it.type].name + ') · X ' + numTR(it.x, 0) + ' / Y ' + numTR(it.y, 0)
      : 'Seçim yok';
    const P = state.items.reduce((a, x) => a + (x.power || 0), 0);
    $('#stStats').textContent = state.items.length + ' bileşen · ' + numTR(P) + ' W';
  }
  function applySettingVisuals() {
    if (doorGroup) doorGroup.visible = !!state.settings.door && mode === '3d';
    if (plateGrid) plateGrid.visible = !!state.settings.gridShow;
    const layer = $('#tagLayer');
    if (layer) layer.style.display = state.settings.labels ? '' : 'none';
  }
  function refreshUI() {
    applySettingVisuals();
    lastConflicts = computeConflicts();
    updateOverlays();
    rebuildTags();
    updateSelectionHelper();
    if ($('#panel-props').classList.contains('active')) renderProps();
    if ($('#panel-check').classList.contains('active')) renderCheck();
    if ($('#panel-bom').classList.contains('active')) renderBom();
    if ($('#panel-drill').classList.contains('active')) renderDrill();
    updateStatus();
    syncEnclosureInputs();
    scheduleSave();
  }

  /* =======================================================================
     DIŞA AKTARIM
     ======================================================================= */
  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }
  const slug = () => (state.name || 'proje').toLowerCase()
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'proje';
  const trNum = (v, d = 2) => Number(v).toFixed(d).replace('.', ',');

  function exportBomCsv() {
    const rows = bomRows();
    if (!rows.length) { toast('Dışa aktarılacak bileşen yok', 'warn'); return; }
    const lines = [['Sıra', 'Parça', 'Kategori', 'Adet', 'Genişlik (mm)', 'Yükseklik (mm)', 'Derinlik (mm)', 'Birim Güç Kaybı (W)', 'Toplam Güç (W)', 'Etiketler'].join(';')];
    let totalP = 0;
    rows.forEach(r => {
      totalP += r.totalPower;
      lines.push([r.idx, r.name, r.cat, r.count, r.w, r.h, r.d, trNum(r.unitPower), trNum(r.totalPower), r.tags.join(', ')].join(';'));
    });
    lines.push(['', 'TOPLAM', '', state.items.length, '', '', '', '', trNum(totalP), ''].join(';'));
    download('bom-' + slug() + '.csv', '\uFEFF' + lines.join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
    toast('BOM CSV indirildi (' + rows.length + ' kalem)', 'ok');
  }

  function exportDrillCsv() {
    const holes = drillHoles();
    if (!holes.length) { toast('Delik üretilecek bileşen yok', 'warn'); return; }
    const lines = [['No', 'Bileşen', 'Tür', 'X (mm)', 'Y (mm)', 'Çap (mm)'].join(';')];
    holes.forEach((h, i) => lines.push([i + 1, h.tag, h.type, trNum(h.x), trNum(h.y), trNum(h.dia)].join(';')));
    download('delme-' + slug() + '.csv', '\uFEFF' + lines.join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
    toast(holes.length + ' delik CSV olarak indirildi', 'ok');
  }

  function exportDrillDrl() {
    const holes = drillHoles();
    if (!holes.length) { toast('Delik üretilecek bileşen yok', 'warn'); return; }
    const dias = Array.from(new Set(holes.map(h => h.dia))).sort((a, b) => a - b);
    const out = ['M48', 'METRIC,TZ', '; PanoLab - ' + state.name + ' - montaj plakasi delme', '; Orijin: plaka sol-alt kose, Y yukari'];
    dias.forEach((d, i) => out.push('T' + (i + 1) + 'C' + d.toFixed(3)));
    out.push('%', 'G90', 'G05');
    dias.forEach((d, i) => {
      out.push('T' + (i + 1));
      holes.filter(h => h.dia === d).forEach(h => out.push('X' + h.x.toFixed(3) + 'Y' + h.y.toFixed(3)));
    });
    out.push('M30');
    download('delme-' + slug() + '.drl', out.join('\r\n') + '\r\n', 'text/plain;charset=utf-8');
    toast(holes.length + ' delik .drl olarak indirildi', 'ok');
  }

  /* =======================================================================
     PROJE: KAYDET / AÇ / YENİ / ÖRNEK
     ======================================================================= */
  function saveNow() {
    try {
      const d = JSON.parse(snapshot());
      d.selectedId = state.selectedId;
      d.savedAt = Date.now();
      localStorage.setItem(LS_KEY, JSON.stringify(d));
    } catch (_) { /* depolama kapalı olabilir */ }
  }
  function saveProject() {
    state.name = ($('#projectName').value || 'Proje').trim() || 'Proje';
    const data = {
      app: 'PanoLab', version: 1, savedAt: new Date().toISOString(), name: state.name,
      enclosure: state.enclosure, settings: state.settings, items: state.items, counters: state.counters
    };
    download('panolab-' + slug() + '.json', JSON.stringify(data, null, 2), 'application/json');
    toast('Proje JSON olarak indirildi', 'ok');
  }

  function syncCounters() {
    for (const it of state.items) {
      const c = CAT[it.type];
      if (!c || !c.prefix || !it.tag) continue;
      const m = String(it.tag).match(new RegExp('^' + c.prefix + '(\\d+)$'));
      if (m) state.counters[c.prefix] = Math.max(state.counters[c.prefix] || 0, parseInt(m[1], 10));
    }
  }

  function loadProjectObject(obj, silent) {
    if (!obj || !Array.isArray(obj.items) || !obj.enclosure) throw new Error('Geçersiz proje dosyası');
    state.name = String(obj.name || 'Açılan Proje');
    state.enclosure = Object.assign(defaultEnclosure(), obj.enclosure);
    state.settings = Object.assign(defaultSettings(), obj.settings || {});
    state.items = obj.items.filter(it => it && CAT[it.type] && isFinite(it.x) && isFinite(it.y)).map(it => {
      const c = CAT[it.type];
      return {
        id: uid(), type: it.type, tag: typeof it.tag === 'string' ? it.tag : '',
        x: +it.x, y: +it.y, rot: it.rot === 90 ? 90 : 0,
        w: clamp(+it.w || c.w, 1, 2000), h: +it.h || c.h, d: +it.d || c.d,
        power: isFinite(it.power) ? +it.power : c.power
      };
    });
    state.counters = obj.counters || {};
    syncCounters();
    state.selectedId = null;
    $('#projectName').value = state.name;
    undoStack.length = 0; redoStack.length = 0; updateUndoButtons();
    rebuildEnclosure();
    rebuildAllItems();
    orbit.fit();
    fitView2D();
    refreshUI();
    updateOrtho();
    if (!silent) toast('Proje yüklendi: ' + state.name, 'ok');
  }

  function resetTotalsOnly() {
    state.items = []; state.counters = {}; state.selectedId = null;
    state.settings = defaultSettings();
  }

  function newProject() {
    pushUndo();
    state.name = 'Yeni Proje';
    state.enclosure = defaultEnclosure();
    resetTotalsOnly();
    $('#projectName').value = state.name;
    rebuildEnclosure();
    rebuildAllItems();
    orbit.fit();
    fitView2D();
    refreshUI();
    updateOrtho();
    toast('Yeni boş proje oluşturuldu', 'info');
  }

  function buildDemo() {
    state.name = 'Örnek Pano — 800×600';
    state.enclosure = { W: 800, H: 600, D: 250, plateZ: 20 };
    resetTotalsOnly();
    $('#projectName').value = state.name;
    const add = (type, x, y, extra) => {
      const c = CAT[type];
      const it = {
        id: uid(), type, tag: c.kind === 'device' ? nextTag(c.prefix) : '',
        x, y, rot: 0, w: c.w, h: c.h, d: c.d, power: c.power
      };
      if (extra) Object.assign(it, extra);
      state.items.push(it);
      return it;
    };
    add('duct', -60, 262, { w: 560 });
    add('duct', -60, -262, { w: 560 });
    add('dinrail', -60, 140, { w: 540 });
    add('dinrail', -60, -140, { w: 540 });
    /* üst ray: otomatlar, kontaktör, röleler, PLC, güç kaynağı */
    add('mcb1', -300, 140); add('mcb1', -281, 140); add('mcb1', -262, 140);
    add('mcb3', -222, 140);
    add('contactor', -160, 140);
    add('relay', -112, 140); add('relay', -85, 140);
    add('plc', -45, 140);
    add('plc_io', -10, 140); add('plc_io', 17, 140);
    add('psu', 85, 140);
    /* alt ray: klemensler ve sigortalar */
    for (let i = 0; i < 10; i++) add('terminal', -310 + i * 8, -140);
    add('fuse', -200, -140); add('fuse', -181, -140);
    /* motor sürücüsü sağ tarafta */
    add('vfd', 300, 0);
  }

  function loadDemo(push) {
    if (push) pushUndo();
    buildDemo();
    rebuildEnclosure();
    rebuildAllItems();
    orbit.fit();
    fitView2D();
    refreshUI();
    updateOrtho();
    if (push) toast('Örnek pano yüklendi', 'ok');
  }

  /* =======================================================================
     OLAY BAĞLAMALARI
     ======================================================================= */
  function fitCurrentView() { if (mode === '3d') orbit.fit(); else fitView2D(); }

  function bindUI() {
    /* --- katalog --- */
    $('#catChips').addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      ui.cat = b.dataset.cat; renderChips(); renderCatalog();
    });
    $('#catSearch').addEventListener('input', e => { ui.q = e.target.value; renderCatalog(); });
    $('#catList').addEventListener('click', e => {
      const card = e.target.closest('.cat-card'); if (!card) return;
      const type = card.dataset.type, c = CAT[type];
      pushUndo();
      const it = addItem(type);
      if (!it) return;
      selectItem(it.id, true);
      refreshUI();
      toast(c.name + ' eklendi' + (it.tag ? ' (' + it.tag + ')' : ''), 'ok');
    });

    /* --- sekmeler --- */
    $('#tabs').addEventListener('click', e => {
      const b = e.target.closest('button[data-tab]'); if (!b) return;
      activateTab(b.dataset.tab);
    });

    /* --- seçim sekmesi olayları (delegasyon) --- */
    $('#propsBody').addEventListener('change', e => {
      const el = e.target.closest('[data-prop]'); if (!el) return;
      const it = itemById(state.selectedId); if (!it) return;
      const c = CAT[it.type], prop = el.dataset.prop;
      if (prop === 'tag') {
        pushUndo();
        it.tag = el.value.trim().toUpperCase().toLocaleUpperCase('tr-TR').slice(0, 14);
      } else if (prop === 'x' || prop === 'y') {
        const v = parseFloat(el.value.replace(',', '.'));
        if (!isFinite(v)) { renderProps(); return; }
        pushUndo();
        it[prop] = Math.round(v);
        syncItemMesh(it);
      } else if (prop === 'w') {
        const raw = parseFloat(el.value.replace(',', '.'));
        pushUndo();
        it.w = Math.round(clamp(isFinite(raw) ? raw : c.w, c.minW || 60, c.maxW || 1200));
        buildItemMesh(it);
        selectItem(it.id, false);
      } else if (prop === 'rot') {
        pushUndo();
        it.rot = parseInt(el.value, 10) === 90 ? 90 : 0;
        buildItemMesh(it);
        selectItem(it.id, false);
      }
      refreshUI();
    });
    $('#propsBody').addEventListener('click', e => {
      const btn = e.target.closest('[data-act]'); if (!btn) return;
      const id = state.selectedId; if (!id) return;
      if (btn.dataset.act === 'rotate') rotateItem(id);
      else if (btn.dataset.act === 'duplicate') duplicateItem(id);
      else if (btn.dataset.act === 'delete') deleteItem(id);
    });

    /* --- kontrol sekmesi: uyarıya tıkla → seç --- */
    $('#checkBody').addEventListener('click', e => {
      const b = e.target.closest('[data-sel]'); if (!b) return;
      selectItem(b.dataset.sel, true);
    });

    /* --- proje adı --- */
    $('#projectName').addEventListener('input', e => { state.name = e.target.value || 'Proje'; scheduleSave(); });
    $('#projectName').addEventListener('change', e => { if (!e.target.value.trim()) { e.target.value = 'Proje'; state.name = 'Proje'; } });

    /* --- üst çubuk --- */
    $('#btnNew').addEventListener('click', newProject);
    $('#btnDemo').addEventListener('click', () => loadDemo(true));
    $('#btnSave').addEventListener('click', saveProject);
    $('#btnOpen').addEventListener('click', () => $('#fileOpen').click());
    $('#fileOpen').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try { loadProjectObject(JSON.parse(String(reader.result)), false); }
        catch (err) { toast('Dosya açılamadı: ' + (err.message || 'geçersiz JSON'), 'err'); }
      };
      reader.onerror = () => toast('Dosya okunamadı', 'err');
      reader.readAsText(f);
      e.target.value = '';
    });
    $('#btnUndo').addEventListener('click', undo);
    $('#btnRedo').addEventListener('click', redo);
    $('#btnFit').addEventListener('click', fitCurrentView);

    $$('.view-toggle button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.view)));
    $$('#toolbar button[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));

    /* --- dışa aktar menüsü --- */
    $('#btnExport').addEventListener('click', e => { e.stopPropagation(); $('#exportMenu').classList.toggle('open'); });
    document.addEventListener('click', e => { if (!e.target.closest('.dropdown')) $('#exportMenu').classList.remove('open'); });
    $('#exportMenu').addEventListener('click', e => {
      const b = e.target.closest('[data-export]'); if (!b) return;
      $('#exportMenu').classList.remove('open');
      const k = b.dataset.export;
      if (k === 'bom') exportBomCsv();
      else if (k === 'drill') exportDrillCsv();
      else if (k === 'drl') exportDrillDrl();
      else if (k === 'json') saveProject();
    });

    /* --- gövde sekmesi --- */
    ['enW', 'enH', 'enD', 'enPlateZ'].forEach(id => $('#' + id).addEventListener('change', applyEnclosureFromInputs));
    $('#enAmbient').addEventListener('change', () => { setSetting('ambient', clamp(parseFloat($('#enAmbient').value) || 35, 0, 60)); syncEnclosureInputs(); });
    $('#enMaxTemp').addEventListener('change', () => { setSetting('maxTemp', clamp(parseFloat($('#enMaxTemp').value) || 55, 25, 80)); syncEnclosureInputs(); });
    $('#enGrid').addEventListener('change', () => setSetting('grid', parseInt($('#enGrid').value, 10) || 5));
    $('#enLabels').addEventListener('change', e => setSetting('labels', e.target.checked));
    $('#enDoor').addEventListener('change', e => setSetting('door', e.target.checked));
    $('#enGridShow').addEventListener('change', e => setSetting('gridShow', e.target.checked));
    $('#btnFitView').addEventListener('click', fitCurrentView);
    $('#btnResetEnclosure').addEventListener('click', () => {
      const d = defaultEnclosure();
      if (['W', 'H', 'D', 'plateZ'].every(k => state.enclosure[k] === d[k])) { toast('Gövde zaten varsayılan ölçülerde', 'info'); return; }
      pushUndo();
      state.enclosure = d;
      rebuildEnclosure();
      rebuildAllItems();
      if (mode === '2d') fitView2D();
      refreshUI();
      updateOrtho();
      toast('Gövde varsayılan ölçülere döndürüldü', 'info');
    });

    /* --- BOM / Delme butonları --- */
    $('#btnBomCsv').addEventListener('click', exportBomCsv);
    $('#btnDrillCsv').addEventListener('click', exportDrillCsv);
    $('#btnDrillDrl').addEventListener('click', exportDrillDrl);

    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
  }

  /* =======================================================================
     BAŞLATMA
     ======================================================================= */
  function animate() {
    requestAnimationFrame(animate);
    if (mode === '3d' && orbit) orbit.update();
    updateTagPositions();
    renderer.render(scene, camera);
  }

  function init() {
    renderChips();
    renderCatalog();
    bindUI();
    initPointer();                 // önce uygulama dinleyicileri (Orbit sonra eklenir)
    orbit = new Orbit(cam1, dom);
    onResize();
    window.addEventListener('resize', onResize);
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(viewport);

    let restored = false;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && Array.isArray(obj.items) && obj.enclosure) { loadProjectObject(obj, true); restored = true; }
      }
    } catch (_) { restored = false; }
    if (!restored) {
      loadDemo(false);
      const badge = $('#stSaved'); badge.textContent = 'Örnek proje yüklendi'; badge.classList.add('ok');
    } else {
      toast('Son çalışmanız geri yüklendi', 'info');
    }
    updateUndoButtons();
    requestAnimationFrame(animate);
  }

  /* Test / hata ayıklama için küçük bir arayüz */
  window.PanoLab = {
    getState: () => state,
    plain: () => JSON.parse(snapshot()),
    conflicts: computeConflicts,
    thermal: computeThermal,
    bom: bomRows,
    holes: drillHoles,
    addItem, selectItem, setMode, setTool, refreshUI, orbit: () => orbit,
    project: (x, y, z) => {
      const v = new T.Vector3(x, y, z).project(camera);
      const r = dom.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
    }
  };

  init();
})();
