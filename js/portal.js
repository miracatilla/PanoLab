/* =========================================================================
   PanoLab — Veri Portalı
   Ürün verileri, 2B teknik çizimler (SVG/PNG), 3B görseller (PNG) ve
   3B modeller (OBJ/STL) burada görüntülenir, indirilir ve saklanır.
   Özel ürünler PanoCatalog kayıt defterine eklenir ve localStorage'da tutulur.
   ========================================================================= */
(function (global) {
  'use strict';
  const T = THREE;
  const CAT = PanoCatalog.byType;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtMM = v => Number(v || 0).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  const fmtPower = v => Number(v || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const slugify = PanoCatalog.slugify;

  let built = false, overlay = null;
  let selectedType = null, query = '', catFilter = 'all', viewTab = '2d';
  let previewToken = 0;
  const cache3d = new Map();
  let editingType = null;
  const tmpImages = { image2d: '', image3d: '' };
  let editingSource = 'manual', editingCreated = '';

  /* ------------------------- renk yardımcıları ------------------------- */
  function parseHex(h) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ''));
    return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : [74, 144, 226];
  }
  function mixHex(a, b, t) {
    const A = parseHex(a), B = parseHex(b);
    const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function fitText(text, maxW, fs) {
    const s = String(text == null ? '' : text);
    const max = Math.max(1, Math.floor(maxW / (fs * 0.56)));
    return s.length > max ? s.slice(0, Math.max(0, max - 1)) + '…' : s;
  }
  function safeName(s) { return slugify(s || 'urun'); }

  /* =======================================================================
     2B ÜRÜN ÇİZİMİ (SVG)
     ======================================================================= */
  function productSVG(p) {
    const W = 480, H = 340;
    const ink = '#1b2737', muted = '#6b7c93', line = '#9fb0c4';
    const sw = /^#[0-9a-fA-F]{6}$/.test(p.swatch || '') ? p.swatch : '#4a90e2';
    const tint = mixHex(sw, '#ffffff', 0.8);
    const w = Math.max(0.5, +p.w || 10), h = Math.max(0.5, +p.h || 10);
    const box = { x: 70, y: 62, w: 320, h: 164 };
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const s = Math.min(box.w / w, box.h / h);
    const dw = Math.max(3, w * s), dh = Math.max(3, h * s);
    const left = cx - dw / 2, top = cy - dh / 2;
    const kind = p.kind || 'device';
    let g = '';

    if (kind === 'rail') {
      g += '<rect x="' + left + '" y="' + top + '" width="' + dw + '" height="' + dh + '" rx="' + Math.min(3, dh * 0.15) + '" fill="' + tint + '" stroke="' + ink + '" stroke-width="1.6"/>';
      g += '<rect x="' + (left + 2) + '" y="' + (top + Math.max(2, dh * 0.2)) + '" width="' + Math.max(1, dw - 4) + '" height="' + Math.max(1, dh - Math.max(4, dh * 0.4)) + '" fill="#f4f7fa" stroke="' + line + '" stroke-width="1"/>';
      const n = Math.max(1, Math.min(18, Math.floor(w / 25)));
      const pitch = dw / (n + 0.5);
      const sw2 = Math.max(2.5, Math.min(pitch * 0.52, 15 * s + 2)), sh2 = Math.max(2, Math.min(dh * 0.32, 7 * s + 2));
      for (let i = 0; i < n; i++) {
        const sx = left + pitch * (i + 0.75) - sw2 / 2;
        g += '<rect x="' + sx.toFixed(2) + '" y="' + (cy - sh2 / 2).toFixed(2) + '" width="' + sw2.toFixed(2) + '" height="' + sh2.toFixed(2) + '" rx="' + (sh2 / 2).toFixed(2) + '" fill="#ffffff" stroke="' + muted + '" stroke-width="0.9"/>';
      }
    } else if (kind === 'duct') {
      g += '<rect x="' + left + '" y="' + top + '" width="' + dw + '" height="' + dh + '" rx="1.5" fill="' + tint + '" stroke="' + ink + '" stroke-width="1.6"/>';
      const lip = Math.max(3, Math.min(dh * 0.16, 9 * s + 2));
      g += '<line x1="' + left + '" y1="' + (top + lip) + '" x2="' + (left + dw) + '" y2="' + (top + lip) + '" stroke="' + ink + '" stroke-width="1"/>';
      g += '<line x1="' + left + '" y1="' + (top + dh - lip) + '" x2="' + (left + dw) + '" y2="' + (top + dh - lip) + '" stroke="' + ink + '" stroke-width="1"/>';
      const n = Math.max(3, Math.min(26, Math.floor(w / 20)));
      const pitch = dw / n;
      for (let i = 0; i < n; i++) {
        const fx = left + i * pitch + pitch * 0.28, fw = pitch * 0.44;
        g += '<rect x="' + fx.toFixed(2) + '" y="' + (top - 0.5).toFixed(2) + '" width="' + fw.toFixed(2) + '" height="' + lip.toFixed(2) + '" fill="#ffffff" stroke="' + muted + '" stroke-width="0.8"/>';
        g += '<rect x="' + fx.toFixed(2) + '" y="' + (top + dh - lip + 0.5).toFixed(2) + '" width="' + fw.toFixed(2) + '" height="' + lip.toFixed(2) + '" fill="#ffffff" stroke="' + muted + '" stroke-width="0.8"/>';
      }
      g += '<rect x="' + (left + 3) + '" y="' + (top + lip + 3) + '" width="' + Math.max(1, dw - 6) + '" height="' + Math.max(1, dh - 2 * lip - 6) + '" fill="none" stroke="' + line + '" stroke-width="0.9" stroke-dasharray="4 3"/>';
    } else {
      const term = Math.max(3, Math.min(dh * 0.06, 8));
      g += '<rect x="' + left + '" y="' + top + '" width="' + dw + '" height="' + dh + '" rx="' + Math.min(4, dw * 0.06, dh * 0.03) + '" fill="#eef2f6" stroke="' + ink + '" stroke-width="1.6"/>';
      /* klemens şeritleri */
      g += '<rect x="' + (left + dw * 0.08) + '" y="' + (top + 1) + '" width="' + (dw * 0.84) + '" height="' + term + '" rx="1" fill="#394552"/>';
      g += '<rect x="' + (left + dw * 0.08) + '" y="' + (top + dh - term - 1) + '" width="' + (dw * 0.84) + '" height="' + term + '" rx="1" fill="#394552"/>';
      const np = dw > 70 ? 4 : 2;
      for (let i = 0; i < np; i++) {
        const px = left + dw * 0.2 + i * (dw * 0.6 / Math.max(1, np - 1));
        g += '<circle cx="' + px.toFixed(1) + '" cy="' + (top + 1 + term / 2).toFixed(1) + '" r="' + Math.max(1, Math.min(term * 0.26, 2.2)).toFixed(2) + '" fill="#c2ccd8"/>';
        g += '<circle cx="' + px.toFixed(1) + '" cy="' + (top + dh - term / 2 - 1).toFixed(1) + '" r="' + Math.max(1, Math.min(term * 0.26, 2.2)).toFixed(2) + '" fill="#c2ccd8"/>';
      }
      /* ön panel */
      const fpX = left + dw * 0.1, fpY = top + dh * 0.12, fpW = dw * 0.8, fpH = dh * 0.54;
      g += '<rect x="' + fpX.toFixed(2) + '" y="' + fpY.toFixed(2) + '" width="' + fpW.toFixed(2) + '" height="' + fpH.toFixed(2) + '" rx="2" fill="#fbfcfd" stroke="' + line + '" stroke-width="1.2"/>';
      /* LED */
      g += '<circle cx="' + (fpX + fpW * 0.15).toFixed(2) + '" cy="' + (fpY + fpH * 0.2).toFixed(2) + '" r="' + Math.max(1.4, Math.min(fpW * 0.035, fpH * 0.06, 3)).toFixed(2) + '" fill="#2bb673"/>';
      /* kumanda kolu / gösterge */
      const lw = Math.max(4, Math.min(fpW * 0.26, 16)), lh = Math.max(5, Math.min(fpH * 0.34, 22));
      g += '<rect x="' + (cx - lw / 2).toFixed(2) + '" y="' + (fpY + fpH * 0.16).toFixed(2) + '" width="' + lw.toFixed(2) + '" height="' + lh.toFixed(2) + '" rx="1.5" fill="' + sw + '" stroke="' + ink + '" stroke-width="1"/>';
      g += '<rect x="' + (cx - lw * 0.26).toFixed(2) + '" y="' + (fpY + fpH * 0.16 + lh * 0.34).toFixed(2) + '" width="' + (lw * 0.52).toFixed(2) + '" height="' + (lh * 0.32).toFixed(2) + '" fill="' + mixHex(sw, '#000000', 0.55) + '"/>';
      /* etiket çizgileri */
      const lbX = left + dw * 0.12, lbW = dw * 0.56, lbY = top + dh * 0.72, lbH = Math.max(3, Math.min(dh * 0.07, 11));
      g += '<rect x="' + lbX.toFixed(2) + '" y="' + lbY.toFixed(2) + '" width="' + lbW.toFixed(2) + '" height="' + lbH.toFixed(2) + '" rx="1" fill="#ffffff" stroke="' + line + '" stroke-width="0.9"/>';
      for (let i = 0; i < 2; i++) {
        g += '<line x1="' + (lbX + lbW * 0.12).toFixed(2) + '" y1="' + (lbY + lbH * (0.36 + i * 0.3)).toFixed(2) + '" x2="' + (lbX + lbW * (i ? 0.62 : 0.82)).toFixed(2) + '" y2="' + (lbY + lbH * (0.36 + i * 0.3)).toFixed(2) + '" stroke="' + line + '" stroke-width="1"/>';
      }
      /* renk bandı */
      const bH = Math.max(2, Math.min(dh * 0.035, 5));
      g += '<rect x="' + (left + dw * 0.12).toFixed(2) + '" y="' + (top + dh * 0.84).toFixed(2) + '" width="' + (dw * 0.76).toFixed(2) + '" height="' + bH.toFixed(2) + '" rx="1" fill="' + sw + '"/>';
    }

    /* ölçü çizgileri */
    const dimY = top + dh + 26;
    let dims = '';
    dims += '<line x1="' + left + '" y1="' + (top + dh + 5) + '" x2="' + left + '" y2="' + (dimY + 5) + '" stroke="' + line + '" stroke-width="0.8"/>';
    dims += '<line x1="' + (left + dw) + '" y1="' + (top + dh + 5) + '" x2="' + (left + dw) + '" y2="' + (dimY + 5) + '" stroke="' + line + '" stroke-width="0.8"/>';
    dims += '<line x1="' + left + '" y1="' + dimY + '" x2="' + (left + dw) + '" y2="' + dimY + '" stroke="' + ink + '" stroke-width="1"/>';
    dims += '<line x1="' + left + '" y1="' + (dimY - 4) + '" x2="' + left + '" y2="' + (dimY + 4) + '" stroke="' + ink + '" stroke-width="1.2"/>';
    dims += '<line x1="' + (left + dw) + '" y1="' + (dimY - 4) + '" x2="' + (left + dw) + '" y2="' + (dimY + 4) + '" stroke="' + ink + '" stroke-width="1.2"/>';
    const wLabel = 'W = ' + fmtMM(w) + ' mm';
    dims += '<rect x="' + (cx - wLabel.length * 3.3 - 6).toFixed(1) + '" y="' + (dimY - 17) + '" width="' + (wLabel.length * 6.6 + 12).toFixed(1) + '" height="14" fill="#ffffff"/>';
    dims += '<text x="' + cx + '" y="' + (dimY - 6) + '" text-anchor="middle" font-size="11" font-weight="700" fill="' + ink + '">' + esc(wLabel) + '</text>';

    const dimX = left + dw + 24;
    const midY = cy;
    dims += '<line x1="' + (left + dw + 5) + '" y1="' + top + '" x2="' + (dimX + 5) + '" y2="' + top + '" stroke="' + line + '" stroke-width="0.8"/>';
    dims += '<line x1="' + (left + dw + 5) + '" y1="' + (top + dh) + '" x2="' + (dimX + 5) + '" y2="' + (top + dh) + '" stroke="' + line + '" stroke-width="0.8"/>';
    dims += '<line x1="' + dimX + '" y1="' + top + '" x2="' + dimX + '" y2="' + (top + dh) + '" stroke="' + ink + '" stroke-width="1"/>';
    dims += '<line x1="' + (dimX - 4) + '" y1="' + top + '" x2="' + (dimX + 4) + '" y2="' + top + '" stroke="' + ink + '" stroke-width="1.2"/>';
    dims += '<line x1="' + (dimX - 4) + '" y1="' + (top + dh) + '" x2="' + (dimX + 4) + '" y2="' + (top + dh) + '" stroke="' + ink + '" stroke-width="1.2"/>';
    const hLabel = 'H = ' + fmtMM(h) + ' mm';
    dims += '<g transform="translate(' + (dimX + 14) + ',' + midY + ') rotate(-90)">' +
      '<rect x="' + (-hLabel.length * 3.3 - 6).toFixed(1) + '" y="-14" width="' + (hLabel.length * 6.6 + 12).toFixed(1) + '" height="14" fill="#ffffff"/>' +
      '<text x="0" y="-3" text-anchor="middle" font-size="11" font-weight="700" fill="' + ink + '">' + esc(hLabel) + '</text></g>';

    const title = fitText(p.name || 'Ürün', 330, 13);
    const sub = [p.brand, p.orderNo].filter(Boolean).join(' · ');
    const bottom = 'Genişlik ' + fmtMM(w) + ' × Yükseklik ' + fmtMM(h) + ' × Derinlik ' + fmtMM(p.d) + ' mm';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="Segoe UI, Arial, sans-serif">' +
      '<rect width="' + W + '" height="' + H + '" fill="#ffffff"/>' +
      '<rect x="0.5" y="0.5" width="' + (W - 1) + '" height="' + (H - 1) + '" fill="none" stroke="#d7dfe8"/>' +
      '<rect x="0" y="0" width="' + W + '" height="5" fill="' + sw + '"/>' +
      '<text x="18" y="34" font-size="15" font-weight="700" fill="' + ink + '">' + esc(title) + '</text>' +
      '<text x="' + (W - 18) + '" y="33" text-anchor="end" font-size="10.5" font-weight="700" fill="#0b6bcb" letter-spacing="1">2B GÖRÜNÜŞ</text>' +
      (sub ? '<text x="18" y="50" font-size="10" fill="' + muted + '">' + esc(fitText(sub, 420, 10)) + '</text>' : '') +
      g + dims +
      '<line x1="18" y1="304" x2="' + (W - 18) + '" y2="304" stroke="#d7dfe8" stroke-width="1"/>' +
      '<text x="18" y="322" font-size="11" font-weight="700" fill="' + ink + '">' + esc(bottom) + '</text>' +
      '<text x="' + (W - 18) + '" y="322" text-anchor="end" font-size="10" fill="' + muted + '">PanoLab Veri Portalı</text>' +
      '</svg>';
  }

  /* =======================================================================
     3B GÖRÜNÜM (PNG) — çevrimdışı WebGL render
     ======================================================================= */
  let prevRenderer = null;
  function getPreviewRenderer() {
    if (!prevRenderer) {
      prevRenderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      prevRenderer.setPixelRatio(1);
      if ('outputColorSpace' in prevRenderer && T.SRGBColorSpace) prevRenderer.outputColorSpace = T.SRGBColorSpace;
    }
    return prevRenderer;
  }
  function disposeModel(root) {
    root.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
  }
  function buildProductModel(p) {
    const c = CAT[p.type];
    return PanoCatalog.build({
      type: p.type, w: p.w != null ? p.w : (c ? c.w : 60), h: p.h != null ? p.h : (c ? c.h : 80),
      d: p.d != null ? p.d : (c ? c.d : 60), power: p.power || 0
    });
  }
  function render3DPng(p, size) {
    size = size || 560;
    if (p.image3d) return Promise.resolve(p.image3d);
    try {
      const model = buildProductModel(p);
      const scene = new T.Scene();
      scene.add(new T.HemisphereLight(0xffffff, 0x93a2b5, 1.25));
      const key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(180, 280, 340); scene.add(key);
      const fill = new T.DirectionalLight(0x9cc4ff, 0.95); fill.position.set(-300, 90, 180); scene.add(fill);
      const rim = new T.DirectionalLight(0xffe2bd, 0.75); rim.position.set(-80, 180, -260); scene.add(rim);
      scene.add(model);
      model.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(model);
      const center = box.getCenter(new T.Vector3());
      const sphere = box.getBoundingSphere(new T.Sphere());
      const r = Math.max(1, sphere.radius);
      const fov = 30;
      const cam = new T.PerspectiveCamera(fov, 1, Math.max(0.1, r * 0.02), r * 40);
      const dir = new T.Vector3(0.82, 0.6, 1.28).normalize();
      const dist = r / Math.sin(T.MathUtils.degToRad(fov / 2)) * 1.03;
      cam.position.copy(center).addScaledVector(dir, dist);
      cam.lookAt(center);
      const rr = getPreviewRenderer();
      rr.setSize(size, size, false);
      rr.setClearColor(0x000000, 0);
      rr.render(scene, cam);
      const url = rr.domElement.toDataURL('image/png');
      disposeModel(model);
      return Promise.resolve(url);
    } catch (err) {
      return Promise.reject(err);
    }
  }
  function preview3D(p) {
    if (p.image3d) return Promise.resolve(p.image3d);
    const key = [p.type, p.w, p.h, p.d, p.updatedAt || ''].join('|');
    if (cache3d.has(key)) return Promise.resolve(cache3d.get(key));
    return render3DPng(p, 560).then(url => { cache3d.set(key, url); return url; });
  }

  /* =======================================================================
     3B MODEL DIŞA AKTARIMI (OBJ / STL)
     ======================================================================= */
  function modelText(p, format) {
    const model = buildProductModel(p);
    model.updateMatrixWorld(true);
    const tris = [];
    model.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      o.updateWorldMatrix(true, false);
      let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      const pos = geo.attributes.position;
      if (pos) {
        for (let i = 0; i + 2 < pos.count; i += 3) {
          tris.push([pos.getX(i), pos.getY(i), pos.getZ(i), pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1), pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)]);
        }
      }
      geo.dispose();
    });
    const r4 = v => (Math.abs(v) < 1e-7 ? 0 : v).toFixed(4).replace(/\.?0+$/, '') || '0';
    const name = 'PanoLab ' + (p.name || p.type);
    let out = '';
    if (format === 'stl') {
      out += 'solid ' + safeName(p.name) + '\n';
      for (const t of tris) {
        const ax = t[3] - t[0], ay = t[4] - t[1], az = t[5] - t[2];
        const bx = t[6] - t[0], by = t[7] - t[1], bz = t[8] - t[2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        out += '  facet normal ' + r4(nx) + ' ' + r4(ny) + ' ' + r4(nz) + '\n    outer loop\n';
        out += '      vertex ' + r4(t[0]) + ' ' + r4(t[1]) + ' ' + r4(t[2]) + '\n';
        out += '      vertex ' + r4(t[3]) + ' ' + r4(t[4]) + ' ' + r4(t[5]) + '\n';
        out += '      vertex ' + r4(t[6]) + ' ' + r4(t[7]) + ' ' + r4(t[8]) + '\n';
        out += '    endloop\n  endfacet\n';
      }
      out += 'endsolid ' + safeName(p.name) + '\n';
    } else {
      const vmap = new Map(), verts = [], faces = [];
      const vid = (x, y, z) => {
        const k = r4(x) + ',' + r4(y) + ',' + r4(z);
        let i = vmap.get(k);
        if (i === undefined) { i = verts.length + 1; vmap.set(k, i); verts.push(k); }
        return i;
      };
      for (const t of tris) faces.push([vid(t[0], t[1], t[2]), vid(t[3], t[4], t[5]), vid(t[6], t[7], t[8])]);
      out += '# ' + name + '\n# PanoLab Veri Portalı — 3B model\n# Birim: milimetre (mm) · X sağ, Y yukarı, Z ön\n';
      out += 'o ' + safeName(p.name).replace(/-/g, '_') + '\n';
      for (const v of verts) out += 'v ' + v.replace(/,/g, ' ') + '\n';
      for (const f of faces) out += 'f ' + f[0] + ' ' + f[1] + ' ' + f[2] + '\n';
    }
    disposeModel(model);
    return out;
  }

  /* =======================================================================
     YARDIMCI: PORTAL İÇİ BİLDİRİM
     ======================================================================= */
  function ptoast(msg, type) {
    const box = $('#ptToasts'); if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 2600);
  }

  /* =======================================================================
     PORTAL ARAYÜZÜ
     ======================================================================= */
  function dataOfType(type) {
    const c = CAT[type];
    return c ? PanoCatalog.data(c) : null;
  }
  function allProducts() {
    return PanoCatalog.list.map(c => PanoCatalog.data(c));
  }

  function buildUI() {
    if (built) return;
    built = true;
    overlay = document.createElement('div');
    overlay.id = 'portalOverlay';
    overlay.className = 'studio hidden';
    overlay.innerHTML =
      '<div class="studio-head">' +
        '<div class="studio-title">' +
          '<div class="studio-ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/></svg></div>' +
          '<div><b>Veri Portalı</b><small>Ürün verileri · 2B çizim ve 3B görsel/model indirme · özel ürün kütüphanesi</small></div>' +
        '</div>' +
        '<div class="studio-tools">' +
          '<button class="btn ghost small" id="ptImportJson" title="JSON dosyasından ürün verisi içe aktar">JSON İçe Aktar</button>' +
          '<button class="btn ghost small" id="ptImportUrl" title="Bir web adresindeki JSON ürün verisini al">URL\'den Al</button>' +
          '<button class="btn ghost small" id="ptExportAll" title="Tüm ürün verilerini JSON olarak indir">Kütüphaneyi İndir</button>' +
          '<button class="btn primary small" id="ptNew">+ Yeni Ürün</button>' +
          '<button class="btn icon" id="ptClose" title="Kapat (ESC)">✕</button>' +
        '</div>' +
      '</div>' +
      '<div class="portal-body">' +
        '<aside class="portal-side">' +
          '<div class="portal-filters">' +
            '<div class="search"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="ptSearch" type="search" placeholder="Ürün ara: ad, marka, kod…" autocomplete="off"></div>' +
            '<select id="ptCat" title="Kategoriye göre süz"></select>' +
          '</div>' +
          '<div class="portal-count" id="ptCount"></div>' +
          '<div class="portal-grid" id="ptGrid"></div>' +
        '</aside>' +
        '<section class="portal-detail" id="ptDetail"></section>' +
      '</div>' +
      '<input type="file" id="ptFileJson" accept=".json,application/json" hidden>' +
      '<div class="modal-back hidden" id="ptEditorWrap"><div class="modal-card" id="ptEditorCard"></div></div>' +
      '<div class="modal-back hidden" id="ptUrlWrap"><div class="modal-card modal-small" id="ptUrlCard"></div></div>' +
      '<div class="studio-toasts" id="ptToasts"></div>';
    document.body.appendChild(overlay);
    bindEvents();
    refreshCatOptions();
  }

  function refreshCatOptions() {
    const sel = $('#ptCat', overlay); if (!sel) return;
    const cats = PanoCatalog.categories.filter(c => c !== 'Tümü');
    sel.innerHTML = '<option value="all">Tüm kategoriler</option>' + cats.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
    if (catFilter !== 'all' && cats.indexOf(catFilter) < 0) catFilter = 'all';
    sel.value = catFilter;
  }

  function refreshList() {
    refreshCatOptions();
    const grid = $('#ptGrid', overlay); if (!grid) return;
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const all = allProducts();
    const shown = all.filter(p =>
      (catFilter === 'all' || p.cat === catFilter) &&
      (!q || (p.name + ' ' + (p.brand || '') + ' ' + (p.orderNo || '') + ' ' + p.cat + ' ' + p.type + ' ' + (p.desc || '')).toLocaleLowerCase('tr-TR').includes(q)));
    $('#ptCount', overlay).innerHTML = '<b>' + shown.length + '</b> / ' + all.length + ' ürün · özel ürünler bu cihazda kalıcı saklanır';
    if (!shown.length) {
      grid.innerHTML = '<div class="pt-empty">Aramanızla eşleşen ürün yok.<br><small>“+ Yeni Ürün” ile kendi ürününüzü ekleyebilirsiniz.</small></div>';
      return;
    }
    grid.innerHTML = shown.map(p => {
      const thumb = p.image2d ? '<img src="' + esc(p.image2d) + '" alt="">' : productSVG(p);
      return '<button class="pt-card' + (p.type === selectedType ? ' active' : '') + '" data-type="' + esc(p.type) + '">' +
        '<span class="pt-thumb">' + thumb + '</span>' +
        '<span class="pt-meta"><b>' + esc(p.name) + '</b><small>' + fmtMM(p.w) + ' × ' + fmtMM(p.h) + ' × ' + fmtMM(p.d) + ' mm · ' + esc(p.cat) + '</small></span>' +
        (p.custom ? '<span class="pt-badge">Özel</span>' : '') +
        '</button>';
    }).join('');
    if (!selectedType || !CAT[selectedType]) selectedType = shown[0].type;
    $$('.pt-card', grid).forEach(c => c.classList.toggle('active', c.dataset.type === selectedType));
  }
  function $$(s, r) { return Array.from((r || document).querySelectorAll(s)); }

  function holesLabel(h) {
    if (!h || h.mode === 'none') return 'Delik yok';
    const t = { corners: 'Köşe delikleri', ends: 'Uç delikleri', rail: 'Ray delikleri' }[h.mode] || h.mode;
    return t + ' · Ø' + fmtMM(h.dia) + ' mm';
  }
  const KIND_LABEL = { device: 'Ray tipi cihaz', rail: 'Montaj rayı', duct: 'Kablo kanalı' };
  const SOURCE_LABEL = { builtin: 'Yerleşik katalog', manual: 'Elle eklendi', import: 'JSON içe aktarma', url: 'URL içe aktarma', clone: 'Katalogdan klonlandı' };

  function renderDetail() {
    const box = $('#ptDetail', overlay); if (!box) return;
    const p = dataOfType(selectedType);
    if (!p) { box.innerHTML = '<div class="pt-empty">Bir ürün seçin.</div>'; return; }
    const kindTxt = KIND_LABEL[p.kind] || p.kind;
    const rows = [
      ['Ürün kodu', p.type],
      ['Kategori', p.cat],
      ['Marka', p.brand || '—'],
      ['Sipariş / ürün no', p.orderNo || '—'],
      ['Ölçüler (G×Y×D)', fmtMM(p.w) + ' × ' + fmtMM(p.h) + ' × ' + fmtMM(p.d) + ' mm'],
      ['Güç kaybı', fmtPower(p.power) + ' W'],
      ['Montaj türü', kindTxt],
      ['Etiket öneki', p.prefix ? p.prefix + ' (ör. ' + p.prefix + '1)' : '— (tagsız)'],
      ['Delik düzeni', holesLabel(p.holes)],
      ['Kaynak', SOURCE_LABEL[p.source] || p.source || '—'],
      ['Güncelleme', p.updatedAt ? new Date(p.updatedAt).toLocaleString('tr-TR') : '—']
    ];
    box.innerHTML =
      '<div class="pd-head">' +
        '<div class="pd-title-wrap">' +
          '<div class="pd-title"><h3>' + esc(p.name) + '</h3>' + (p.custom ? '<span class="pt-badge inline">Özel ürün</span>' : '<span class="pt-badge inline builtin">Katalog</span>') + '</div>' +
          '<div class="pd-sub">' + esc(p.brand || '—') + (p.orderNo ? ' · ' + esc(p.orderNo) : '') + ' · ' + esc(p.cat) + '</div>' +
        '</div>' +
        '<div class="pd-actions">' +
          '<button class="btn primary small" data-pt-act="add" title="Bu ürünü panoya ekle">+ Panoya Ekle</button>' +
          '<button class="btn ghost small" data-pt-act="clone" title="Ürünün özel bir kopyasını oluştur">Klonla</button>' +
          (p.custom ? '<button class="btn ghost small" data-pt-act="edit">Düzenle</button><button class="btn danger small" data-pt-act="delete">Sil</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="pd-main">' +
        '<div class="pd-left">' +
          '<div class="pd-preview">' +
            '<div class="pd-tabs">' +
              '<button data-pt-tab="2d" class="' + (viewTab === '2d' ? 'active' : '') + '">2B Teknik Çizim</button>' +
              '<button data-pt-tab="3b" class="' + (viewTab === '3b' ? 'active' : '') + '">3B Görünüm</button>' +
              '<span class="grow"></span><small class="pd-hint">İndirmek için sağdaki düğmeleri kullanın</small>' +
            '</div>' +
            '<div class="pd-view" id="pdView"></div>' +
          '</div>' +
          (p.desc ? '<div class="pd-text"><div class="pd-sec-title">Açıklama</div><p>' + esc(p.desc) + '</p></div>' : '') +
          (p.notes ? '<div class="pd-text"><div class="pd-sec-title">Ürün Verisi / Notlar</div><p>' + esc(p.notes) + '</p></div>' : '') +
          (!p.desc && !p.notes ? '<div class="pd-text muted"><div class="pd-sec-title">Açıklama</div><p>Bu ürün için açıklama veya not girilmemiş. Özel ürünlerde “Düzenle” ile teknik veri ekleyebilirsiniz.</p></div>' : '') +
        '</div>' +
        '<div class="pd-right">' +
          '<div class="pd-card">' +
            '<div class="pd-sec-title">2B Görsel İndir</div>' +
            '<div class="dl-grid two">' +
              '<button class="dl-btn" data-pt-dl="svg" title="Ölçülü teknik çizim (vektör)"><b>SVG</b><small>Vektör çizim</small></button>' +
              '<button class="dl-btn" data-pt-dl="png2d" title="Yüksek çözünürlüklü PNG"><b>PNG</b><small>2B görsel</small></button>' +
            '</div>' +
            '<div class="pd-sec-title">3B Görsel ve Model İndir</div>' +
            '<div class="dl-grid three">' +
              '<button class="dl-btn" data-pt-dl="png3d" title="3B render görüntüsü (şeffaf PNG)"><b>PNG</b><small>3B görsel</small></button>' +
              '<button class="dl-btn" data-pt-dl="obj" title="Wavefront OBJ 3B model"><b>OBJ</b><small>3B model</small></button>' +
              '<button class="dl-btn" data-pt-dl="stl" title="STL 3B model (3B baskı / CAD)"><b>STL</b><small>3B model</small></button>' +
            '</div>' +
            '<div class="pd-sec-title">Ürün Verisi</div>' +
            '<div class="dl-grid one">' +
              '<button class="dl-btn" data-pt-dl="json" title="Ürün verisini JSON olarak indir"><b>JSON</b><small>Ürün verisi · ' + fmtMM(p.w) + '×' + fmtMM(p.h) + '×' + fmtMM(p.d) + ' mm · ' + fmtPower(p.power) + ' W</small></button>' +
            '</div>' +
          '</div>' +
          '<div class="pd-card">' +
            '<div class="pd-sec-title">Teknik Veriler</div>' +
            '<table class="pd-specs">' + rows.map(r => '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>').join('') + '</table>' +
          '</div>' +
        '</div>' +
      '</div>';
    renderPreview();
  }

  function renderPreview() {
    const view = $('#pdView', overlay); if (!view) return;
    const p = dataOfType(selectedType); if (!p) return;
    const token = ++previewToken;
    if (viewTab === '2d') {
      view.innerHTML = '<div class="pd-img pd-img-2d">' + (p.image2d ? '<img src="' + esc(p.image2d) + '" alt="2B görsel">' : productSVG(p)) + '</div>';
      return;
    }
    if (p.image3d) {
      view.innerHTML = '<div class="pd-img pd-img-3d uploaded"><img src="' + esc(p.image3d) + '" alt="3B görsel"></div>';
      return;
    }
    view.innerHTML = '<div class="pd-img pd-img-3d"><div class="pd-loading"><span class="spinner"></span>3B görünüm hazırlanıyor…</div></div>';
    preview3D(p).then(url => {
      if (token !== previewToken || !$('#pdView', overlay)) return;
      view.innerHTML = '<div class="pd-img pd-img-3d"><img src="' + url + '" alt="3B görünüm"><span class="pd-img-tag">3B · Şeffaf PNG olarak indirilebilir</span></div>';
    }).catch(err => {
      if (token !== previewToken) return;
      view.innerHTML = '<div class="pd-img pd-img-3d"><div class="pd-loading err">3B görünüm oluşturulamadı: ' + esc(err.message || err) + '</div></div>';
    });
  }

  function selectProduct(type) {
    if (!CAT[type]) return;
    selectedType = type;
    viewTab = '2d';
    $$('.pt-card', overlay).forEach(c => c.classList.toggle('active', c.dataset.type === type));
    renderDetail();
  }

  /* ------------------------- indirme işlemleri ------------------------- */
  async function downloadProduct(p, kind) {
    const base = safeName(p.name);
    const M = PanoMedia;
    try {
      if (kind === 'svg') {
        let svg;
        if (p.image2d) {
          if (/^data:image\/svg\+xml/i.test(p.image2d)) svg = svgFromDataUrl(p.image2d);
          else svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + p.w + '" height="' + p.h + '" viewBox="0 0 ' + p.w + ' ' + p.h + '"><image href="' + esc(p.image2d) + '" width="' + p.w + '" height="' + p.h + '"/></svg>';
        } else svg = productSVG(p);
        M.download(base + '-2b.svg', svg, 'image/svg+xml;charset=utf-8');
        ptoast(p.name + ' · 2B SVG indirildi', 'ok');
      } else if (kind === 'png2d') {
        if (p.image2d && !/^data:image\/svg\+xml/i.test(p.image2d)) {
          const blob = M.dataURLToBlob(p.image2d);
          if (!blob) throw new Error('Görsel verisi okunamadı');
          M.download(base + '-2b.png', blob);
        } else {
          const svg = p.image2d ? svgFromDataUrl(p.image2d) : productSVG(p);
          const blob = await M.svgToPngBlob(svg, 1440, 1020);
          M.download(base + '-2b.png', blob);
        }
        ptoast(p.name + ' · 2B PNG indirildi', 'ok');
      } else if (kind === 'png3d') {
        if (p.image3d) {
          const blob = M.dataURLToBlob(p.image3d);
          if (!blob) throw new Error('Görsel verisi okunamadı');
          M.download(base + '-3b.png', blob);
        } else {
          const url = await render3DPng(p, 900);
          const blob = M.dataURLToBlob(url);
          M.download(base + '-3b.png', blob);
        }
        ptoast(p.name + ' · 3B PNG indirildi', 'ok');
      } else if (kind === 'obj' || kind === 'stl') {
        const txt = modelText(p, kind);
        M.download(base + '-3b.' + kind, txt, 'text/plain;charset=utf-8');
        ptoast(p.name + ' · 3B ' + kind.toUpperCase() + ' modeli indirildi', 'ok');
      } else if (kind === 'json') {
        const data = Object.assign({}, p, { type: p.type, exportedAt: new Date().toISOString(), app: 'PanoLab', kind: 'product' });
        if (data.custom) data.type = p.type; else delete data.type;
        M.download(base + '-veri.json', JSON.stringify(data, null, 2), 'application/json');
        ptoast(p.name + ' · ürün verisi indirildi', 'ok');
      }
    } catch (err) {
      ptoast('İndirme başarısız: ' + (err.message || err), 'err');
    }
  }
  function svgFromDataUrl(url) {
    const m = /^data:image\/svg\+xml(;base64)?,(.*)$/i.exec(url);
    if (!m) return '';
    try { return m[1] ? decodeURIComponent(escape(atob(m[2]))) : decodeURIComponent(m[2]); } catch (_) { return ''; }
  }

  /* ------------------------- içe aktarma ------------------------- */
  function importProducts(arr, source) {
    if (!Array.isArray(arr)) arr = [arr];
    let ok = 0, skip = 0, fail = 0, lastType = null, lastErr = '';
    for (const raw of arr) {
      if (!raw || typeof raw !== 'object') { fail++; continue; }
      if (typeof raw.type === 'string' && CAT[raw.type] && !CAT[raw.type].custom) { skip++; continue; }
      try {
        const entry = PanoCatalog.register(Object.assign({}, raw, { source: raw.source || source }), { persist: true });
        ok++; lastType = entry.type;
      } catch (err) { fail++; lastErr = err.message || String(err); }
    }
    refreshCatOptions();
    refreshList();
    if (lastType) selectProduct(lastType); else renderDetail();
    if (ok) ptoast(ok + ' ürün içe aktarıldı' + (skip ? ' · ' + skip + ' yerleşik ürün atlandı' : '') + (fail ? ' · ' + fail + ' geçersiz' : ''), 'ok');
    else if (skip && !fail) ptoast('Ürünler zaten katalogda yer alıyor (' + skip + ' yerleşik ürün)', 'info');
    else ptoast('İçe aktarılamadı' + (lastErr ? ': ' + lastErr : ' — geçerli ürün verisi bulunamadı'), 'err');
    return { ok, skip, fail };
  }
  function extractProducts(json) {
    if (Array.isArray(json)) return json;
    if (json && Array.isArray(json.products)) return json.products;
    if (json && json.product && typeof json.product === 'object') return [json.product];
    if (json && (json.name || json.ad) && typeof json === 'object') return [json];
    return [];
  }

  function openUrlModal() {
    const wrap = $('#ptUrlWrap', overlay);
    $('#ptUrlCard', overlay).innerHTML =
      '<div class="modal-head"><b>URL\'den Ürün Verisi Al</b><button class="btn icon" data-pt-close-modal="url">✕</button></div>' +
      '<p class="modal-note">Bir web adresindeki JSON ürün verisini içe aktarın. Adres doğrudan JSON döndürmeli ve CORS erişimine izin vermelidir (ör. kendi sunucunuz, GitHub ham dosya vb.).</p>' +
      '<label class="field full">JSON adresi (URL)<input type="url" id="ptUrlInput" placeholder="https://ornek.com/urunler.json" spellcheck="false"></label>' +
      '<div class="row-btns"><button class="btn primary" id="ptUrlGo">İçe Aktar</button><button class="btn ghost" data-pt-close-modal="url">Vazgeç</button></div>' +
      '<div id="ptUrlStatus" class="modal-status"></div>';
    wrap.classList.remove('hidden');
    setTimeout(() => { const i = $('#ptUrlInput', overlay); if (i) i.focus(); }, 30);
  }
  async function importFromUrl() {
    const input = $('#ptUrlInput', overlay), st = $('#ptUrlStatus', overlay);
    const url = (input.value || '').trim();
    if (!url) { st.textContent = 'Lütfen bir adres girin.'; st.className = 'modal-status err'; return; }
    st.textContent = 'Veri alınıyor…'; st.className = 'modal-status';
    try {
      const res = await fetch(url, { mode: 'cors', headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const arr = extractProducts(json);
      if (!arr.length) throw new Error('JSON içinde ürün verisi bulunamadı');
      st.textContent = arr.length + ' ürün işleniyor…'; st.className = 'modal-status';
      const r = importProducts(arr, 'url');
      if (r.ok) { $('#ptUrlWrap', overlay).classList.add('hidden'); }
      else { st.textContent = 'Ürün kaydedilemedi: ' + (json && json.type && CAT[json.type] && !CAT[json.type].custom ? 'yerleşik katalog ürünü' : 'geçersiz alanlar'); st.className = 'modal-status err'; }
    } catch (err) {
      st.innerHTML = 'Adres alınamadı: ' + esc(err.message || String(err)) + '<br><small>Tarayıcı güvenliği (CORS) veya ağ bağlantısı engellemiş olabilir. Dosyayı indirip “JSON İçe Aktar” ile de ekleyebilirsiniz.</small>';
      st.className = 'modal-status err';
    }
  }

  /* ------------------------- ürün düzenleyici ------------------------- */
  function holesDefaults(h) {
    h = h || {};
    return { mode: h.mode || 'none', dia: h.dia != null ? h.dia : 5.5, ix: h.ix != null ? h.ix : 12, iy: h.iy != null ? h.iy : 12, inset: h.inset != null ? h.inset : 15, pitch: h.pitch != null ? h.pitch : 25 };
  }
  function openEditor(p, isEdit) {
    editingType = isEdit && p ? p.type : null;
    editingSource = p && p.source ? p.source : 'manual';
    editingCreated = p && p.createdAt ? p.createdAt : '';
    tmpImages.image2d = (p && p.image2d) || '';
    tmpImages.image3d = (p && p.image3d) || '';
    if (!p) p = { name: '', cat: 'Özel', brand: '', orderNo: '', kind: 'device', w: 60, h: 80, d: 60, power: 1, prefix: 'A', swatch: '#4a90e2', holes: {}, desc: '', notes: '', url: '' };
    const h = holesDefaults(p.holes);
    const cats = PanoCatalog.categories.filter(c => c !== 'Tümü');
    if (cats.indexOf(p.cat) < 0) cats.push(p.cat);
    if (cats.indexOf('Özel') < 0) cats.push('Özel');
    $('#ptEditorCard', overlay).innerHTML =
      '<div class="modal-head"><b>' + (isEdit ? 'Ürünü Düzenle' : 'Yeni Ürün Ekle') + '</b><button class="btn icon" id="peCancelX">✕</button></div>' +
      '<div class="modal-body">' +
        '<div class="pe-grid">' +
          '<label class="field full">Ürün adı *<input id="pe_name" type="text" maxlength="80" value="' + esc(p.name) + '" placeholder="ör. Akıllı Röle 16 A"></label>' +
          '<label class="field">Kategori<select id="pe_cat">' + cats.map(c => '<option value="' + esc(c) + '"' + (c === p.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' +
          '<label class="field">Marka<input id="pe_brand" type="text" maxlength="60" value="' + esc(p.brand || '') + '" placeholder="ör. Siemens"></label>' +
          '<label class="field">Sipariş / ürün no<input id="pe_order" type="text" maxlength="60" value="' + esc(p.orderNo || '') + '" placeholder="ör. 3RQ2000-1CW00"></label>' +
          '<label class="field">Etiket öneki<input id="pe_prefix" type="text" maxlength="4" value="' + esc(p.prefix || '') + '" placeholder="ör. K"></label>' +
          '<label class="field">Genişlik X (mm)<input id="pe_w" type="number" min="1" max="3000" step="0.5" value="' + p.w + '"></label>' +
          '<label class="field">Yükseklik Y (mm)<input id="pe_h" type="number" min="1" max="3000" step="0.5" value="' + p.h + '"></label>' +
          '<label class="field">Derinlik Z (mm)<input id="pe_d" type="number" min="1" max="3000" step="0.5" value="' + p.d + '"></label>' +
          '<label class="field">Güç kaybı (W)<input id="pe_power" type="number" min="0" max="5000" step="0.1" value="' + p.power + '"></label>' +
          '<label class="field">Ürün rengi<input id="pe_swatch" type="color" value="' + esc(/^#[0-9a-fA-F]{6}$/.test(p.swatch || '') ? p.swatch : '#4a90e2') + '"></label>' +
          '<label class="field">Montaj türü<select id="pe_kind">' +
            '<option value="device"' + (p.kind === 'device' ? ' selected' : '') + '>Ray tipi cihaz</option>' +
            '<option value="rail"' + (p.kind === 'rail' ? ' selected' : '') + '>Montaj rayı (DIN)</option>' +
            '<option value="duct"' + (p.kind === 'duct' ? ' selected' : '') + '>Kablo kanalı</option></select></label>' +
          '<label class="field">Delik düzeni<select id="pe_holemode">' +
            '<option value="none"' + (h.mode === 'none' ? ' selected' : '') + '>Delik yok</option>' +
            '<option value="corners"' + (h.mode === 'corners' ? ' selected' : '') + '>Köşe delikleri (4 adet)</option>' +
            '<option value="ends"' + (h.mode === 'ends' ? ' selected' : '') + '>Uç delikleri (2 adet)</option>' +
            '<option value="rail"' + (h.mode === 'rail' ? ' selected' : '') + '>Ray delikleri (dizi)</option></select></label>' +
          '<label class="field">Delik çapı Ø (mm)<input id="pe_dia" type="number" min="1" max="30" step="0.5" value="' + h.dia + '"></label>' +
          '<label class="field" data-hole-for="corners">Kenar payı X (mm)<input id="pe_ix" type="number" min="2" step="0.5" value="' + h.ix + '"></label>' +
          '<label class="field" data-hole-for="corners">Kenar payı Y (mm)<input id="pe_iy" type="number" min="2" step="0.5" value="' + h.iy + '"></label>' +
          '<label class="field" data-hole-for="ends">Uç girintisi (mm)<input id="pe_inset" type="number" min="2" step="0.5" value="' + h.inset + '"></label>' +
          '<label class="field" data-hole-for="rail">Delik aralığı (mm)<input id="pe_pitch" type="number" min="5" step="1" value="' + h.pitch + '"></label>' +
          '<label class="field full">Kısa açıklama<input id="pe_desc" type="text" maxlength="400" value="' + esc(p.desc || '') + '" placeholder="Ürünün kısa tanımı"></label>' +
          '<label class="field full">Ürün verisi / notlar<textarea id="pe_notes" rows="3" maxlength="4000" placeholder="Teknik veriler, bağlantı bilgileri, kullanım notları…">' + esc(p.notes || '') + '</textarea></label>' +
          '<label class="field full">Kaynak adresi (isteğe bağlı)<input id="pe_url" type="url" maxlength="500" value="' + esc(p.url || '') + '" placeholder="https://…"></label>' +
        '</div>' +
        '<div class="pe-images">' +
          '<div class="pe-imgbox"><div class="pd-sec-title">2B Görsel (isteğe bağlı)</div><div class="pe-imgprev" id="pe_prev2d"></div>' +
            '<div class="row-btns tight"><label class="btn ghost small file-btn">Dosya Seç (SVG/PNG)<input type="file" id="pe_img2d" accept="image/svg+xml,image/png,image/jpeg" hidden></label><button class="btn ghost small" id="pe_rm2d">Kaldır</button></div></div>' +
          '<div class="pe-imgbox"><div class="pd-sec-title">3B Görsel (isteğe bağlı)</div><div class="pe-imgprev" id="pe_prev3d"></div>' +
            '<div class="row-btns tight"><label class="btn ghost small file-btn">Dosya Seç (PNG/JPG)<input type="file" id="pe_img3d" accept="image/png,image/jpeg" hidden></label><button class="btn ghost small" id="pe_rm3d">Kaldır</button></div></div>' +
        '</div>' +
        '<div class="modal-note">Görsel yüklemezseniz PanoLab 2B teknik çizimi ve 3B görünümü ürün ölçülerinden otomatik üretir. Ürün verileri tarayıcınızda kalıcı olarak saklanır; “Kütüphaneyi İndir” ile yedekleyebilirsiniz.</div>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<span class="modal-status" id="peStatus"></span>' +
        '<div class="row-btns tight"><button class="btn ghost" id="peCancel">Vazgeç</button><button class="btn primary" id="peSave">' + (isEdit ? 'Değişiklikleri Kaydet' : 'Ürünü Kaydet') + '</button></div>' +
      '</div>';
    updateHolesFields();
    updateImgPreviews();
    $('#ptEditorWrap', overlay).classList.remove('hidden');
  }
  function closeEditor() { $('#ptEditorWrap', overlay).classList.add('hidden'); editingType = null; }
  function updateHolesFields() {
    const mode = $('#pe_holemode', overlay).value;
    $$('[data-hole-for]', overlay).forEach(el => { el.classList.toggle('dim', el.dataset.holeFor !== mode); });
    $('#pe_dia', overlay).disabled = mode === 'none';
  }
  function updateImgPreviews() {
    const p2 = $('#pe_prev2d', overlay), p3 = $('#pe_prev3d', overlay);
    if (p2) p2.innerHTML = tmpImages.image2d ? '<img src="' + esc(tmpImages.image2d) + '" alt="">' : '<span>Otomatik üretilecek</span>';
    if (p3) p3.innerHTML = tmpImages.image3d ? '<img src="' + esc(tmpImages.image3d) + '" alt="">' : '<span>Otomatik üretilecek</span>';
  }
  async function pickEditorImage(which, input) {
    const f = input.files && input.files[0]; if (!f) return;
    try {
      const url = await PanoMedia.readFileAsDataURL(f);
      if (url.length > 1800000) { ptoast('Görsel çok büyük (en fazla ~1,3 MB olmalı)', 'err'); return; }
      tmpImages[which] = url;
      updateImgPreviews();
    } catch (err) { ptoast('Görsel okunamadı', 'err'); }
    input.value = '';
  }
  function saveEditor() {
    const val = sel => { const el = $(sel, overlay); return el ? el.value.trim() : ''; };
    const raw = {
      type: editingType || undefined,
      name: val('#pe_name'), cat: val('#pe_cat') || 'Özel', brand: val('#pe_brand'), orderNo: val('#pe_order'),
      kind: $('#pe_kind', overlay).value, w: $('#pe_w', overlay).value, h: $('#pe_h', overlay).value, d: $('#pe_d', overlay).value,
      power: $('#pe_power', overlay).value, prefix: val('#pe_prefix'), swatch: $('#pe_swatch', overlay).value,
      holes: { mode: $('#pe_holemode', overlay).value, dia: $('#pe_dia', overlay).value, ix: $('#pe_ix', overlay).value, iy: $('#pe_iy', overlay).value, inset: $('#pe_inset', overlay).value, pitch: $('#pe_pitch', overlay).value },
      desc: val('#pe_desc'), notes: val('#pe_notes'), url: val('#pe_url'),
      image2d: tmpImages.image2d, image3d: tmpImages.image3d,
      source: editingType ? editingSource : 'manual', createdAt: editingType ? editingCreated : undefined
    };
    if (!raw.name) { ptoast('Ürün adı zorunlu', 'err'); const el = $('#pe_name', overlay); if (el) el.focus(); return; }
    try {
      const entry = PanoCatalog.register(raw, { persist: true });
      const wasEdit = !!editingType;
      selectedType = entry.type;
      closeEditor();
      viewTab = '2d';
      refreshCatOptions();
      refreshList();
      renderDetail();
      ptoast((wasEdit ? 'Ürün güncellendi: ' : 'Ürün eklendi: ') + entry.name, 'ok');
    } catch (err) {
      ptoast('Kaydedilemedi: ' + (err.message || err), 'err');
    }
  }

  /* ------------------------- eylemler ------------------------- */
  function cloneSelected() {
    const p = dataOfType(selectedType); if (!p) return;
    const copy = Object.assign({}, p, { name: p.name + ' (Kopya)', source: 'clone', createdAt: '' });
    openEditor(copy, false);
  }
  function deleteSelected() {
    const p = dataOfType(selectedType); if (!p || !p.custom) return;
    const st = global.PanoLab && PanoLab.getState ? PanoLab.getState() : null;
    if (st && st.items && st.items.some(it => it.type === p.type)) {
      ptoast('Bu ürün panoda kullanılıyor. Önce panodaki bileşenleri silin.', 'warn');
      return;
    }
    if (!global.confirm || !global.confirm('“' + p.name + '” özel ürünü kütüphaneden silinsin mi?')) return;
    if (PanoCatalog.unregister(p.type)) {
      selectedType = null;
      const vis = allProducts();
      refreshCatOptions();
      refreshList();
      if (vis.length) { selectedType = vis[0].type; refreshList(); }
      renderDetail();
      ptoast('Ürün silindi', 'info');
    }
  }
  function addToPanel() {
    const p = dataOfType(selectedType); if (!p) return;
    if (global.PanoLab && PanoLab.addProductToPanel) {
      PanoLab.addProductToPanel(p.type);
      close();
    } else ptoast('Pano şu anda kullanılamıyor', 'err');
  }

  function bindEvents() {
    $('#ptClose', overlay).addEventListener('click', close);
    $('#ptNew', overlay).addEventListener('click', () => openEditor(null, false));
    $('#ptSearch', overlay).addEventListener('input', e => {
      query = e.target.value;
      const keep = selectedType;
      refreshList();
      if (keep !== selectedType) renderDetail();
    });
    $('#ptCat', overlay).addEventListener('change', e => {
      catFilter = e.target.value; refreshList(); renderDetail();
    });
    $('#ptGrid', overlay).addEventListener('click', e => {
      const card = e.target.closest('.pt-card'); if (!card) return;
      selectProduct(card.dataset.type);
    });
    $('#ptDetail', overlay).addEventListener('click', e => {
      const tab = e.target.closest('[data-pt-tab]');
      if (tab) {
        viewTab = tab.dataset.ptTab;
        $$('[data-pt-tab]', overlay).forEach(b => b.classList.toggle('active', b === tab));
        renderPreview();
        return;
      }
      const act = e.target.closest('[data-pt-act]');
      if (act) {
        const a = act.dataset.ptAct;
        if (a === 'add') addToPanel();
        else if (a === 'clone') cloneSelected();
        else if (a === 'edit') { const p = dataOfType(selectedType); if (p) openEditor(p, true); }
        else if (a === 'delete') deleteSelected();
        return;
      }
      const dl = e.target.closest('[data-pt-dl]');
      if (dl) {
        const p = dataOfType(selectedType); if (p) downloadProduct(p, dl.dataset.ptDl);
      }
    });
    /* JSON dosyası içe aktarma */
    $('#ptImportJson', overlay).addEventListener('click', () => $('#ptFileJson', overlay).click());
    $('#ptFileJson', overlay).addEventListener('change', e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const json = JSON.parse(String(reader.result));
          const arr = extractProducts(json);
          if (!arr.length) { ptoast('Dosyada ürün verisi bulunamadı', 'err'); return; }
          importProducts(arr, 'import');
        } catch (err) { ptoast('JSON okunamadı: ' + (err.message || 'geçersiz dosya'), 'err'); }
      };
      reader.onerror = () => ptoast('Dosya okunamadı', 'err');
      reader.readAsText(f);
      e.target.value = '';
    });
    /* URL ile içe aktarma */
    $('#ptImportUrl', overlay).addEventListener('click', openUrlModal);
    $('#ptUrlWrap', overlay).addEventListener('click', e => {
      if (e.target === $('#ptUrlWrap', overlay) || e.target.closest('[data-pt-close-modal]')) { $('#ptUrlWrap', overlay).classList.add('hidden'); return; }
      if (e.target.closest('#ptUrlGo')) importFromUrl();
    });
    $('#ptUrlWrap', overlay).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); importFromUrl(); } });
    /* kütüphane indir */
    $('#ptExportAll', overlay).addEventListener('click', () => {
      const data = { app: 'PanoLab', kind: 'product-library', version: 1, exportedAt: new Date().toISOString(), products: allProducts() };
      PanoMedia.download('panolab-urun-kutuphanesi.json', JSON.stringify(data, null, 2), 'application/json');
      ptoast('Ürün kütüphanesi indirildi (' + data.products.length + ' ürün)', 'ok');
    });
    /* düzenleyici */
    $('#ptEditorWrap', overlay).addEventListener('click', e => {
      if (e.target === $('#ptEditorWrap', overlay) || e.target.closest('#peCancel') || e.target.closest('#peCancelX')) { closeEditor(); return; }
      if (e.target.closest('#peSave')) { saveEditor(); return; }
      if (e.target.closest('#pe_rm2d')) { tmpImages.image2d = ''; updateImgPreviews(); return; }
      if (e.target.closest('#pe_rm3d')) { tmpImages.image3d = ''; updateImgPreviews(); return; }
    });
    $('#ptEditorWrap', overlay).addEventListener('change', e => {
      if (e.target.id === 'pe_holemode') updateHolesFields();
      else if (e.target.id === 'pe_img2d') pickEditorImage('image2d', e.target);
      else if (e.target.id === 'pe_img3d') pickEditorImage('image3d', e.target);
    });
    overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
  }

  function open() {
    buildUI();
    if (global.PanoSheets && PanoSheets.isOpen && PanoSheets.isOpen()) PanoSheets.close();
    overlay.classList.remove('hidden');
    document.body.classList.add('overlay-open');
    refreshCatOptions();
    const keep = selectedType && CAT[selectedType] ? selectedType : null;
    refreshList();
    if (keep) selectProduct(keep); else renderDetail();
  }
  function close() {
    if (!overlay) return;
    overlay.classList.add('hidden');
    editingType = null;
    if (!document.querySelector('.studio:not(.hidden)')) document.body.classList.remove('overlay-open');
  }
  function isOpen() { return !!overlay && !overlay.classList.contains('hidden'); }
  function init() {
    buildUI();
    PanoCatalog.onChange(() => {
      if (!built) return;
      refreshCatOptions();
      if (isOpen()) { refreshList(); }
    });
  }

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isOpen()) {
      const ed = $('#ptEditorWrap', overlay), um = $('#ptUrlWrap', overlay);
      if (ed && !ed.classList.contains('hidden')) { closeEditor(); e.stopPropagation(); }
      else if (um && !um.classList.contains('hidden')) { um.classList.add('hidden'); e.stopPropagation(); }
      else { close(); e.stopPropagation(); }
    }
  }, true);

  global.PanoPortal = {
    init, open, close, isOpen, allProducts, productSVG, render3DPng, modelText, importProducts,
    select: selectProduct, _openEditor: openEditor, _downloadProduct: downloadProduct
  };
})(window);
