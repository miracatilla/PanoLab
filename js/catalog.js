/* =========================================================================
   PanoLab — Parametrik bileşen kataloğu ve 3B model üreticileri
   Tüm ölçüler milimetredir (1 sahne birimi = 1 mm).
   Model yerel koordinatları: X = genişlik, Y = yükseklik, Z = derinlik (öne doğru).
   Montaj yüzeyi z = 0'dır; model +Z yönünde dışarı taşar.
   ========================================================================= */
(function (global) {
  'use strict';
  const T = THREE;

  /* ---------- malzeme / ilkel geometri yardımcıları ---------- */
  const matCache = new Map();
  function M(color, o) {
    if (!o) {
      if (matCache.has(color)) return matCache.get(color);
      const m = new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.12 });
      matCache.set(color, m);
      return m;
    }
    return new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.12, ...o });
  }
  function place(p, mesh, x, y, z) { mesh.position.set(x, y, z); p.add(mesh); return mesh; }
  function B(p, w, h, d, color, x, y, z, o) {
    const m = new T.Mesh(new T.BoxGeometry(Math.max(0.1, w), Math.max(0.1, h), Math.max(0.1, d)), M(color, o));
    return place(p, m, x || 0, y || 0, z || 0);
  }
  function C(p, r, h, color, x, y, z, o, axis, seg) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, Math.max(0.1, h), seg || 20), M(color, o));
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    else if (axis === 'x') m.rotation.z = Math.PI / 2;
    return place(p, m, x || 0, y || 0, z || 0);
  }
  function LED(p, color, x, y, z, s) {
    s = s || 2.4;
    return B(p, s, s, 1.2, color, x, y, z, { emissive: color, emissiveIntensity: 0.85, roughness: 0.3 });
  }
  function G() { return new T.Group(); }

  /* =======================================================================
     MODELLER
     ======================================================================= */

  /* DIN rayı TS35 — w = uzunluk, h = 35, d = 7.5 */
  function mDinRail(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w, h, 2, 0xb3bdc9, 0, 0, 1, { metalness: 0.75, roughness: 0.34 });
    B(p, w, h - 8, d - 2, 0xcbd4de, 0, 0, 2 + (d - 2) / 2, { metalness: 0.75, roughness: 0.3 });
    for (const sy of [-1, 1]) B(p, w, 1.5, 0.5, 0xe6ecf2, 0, sy * (h / 2 - 4.8), d + 0.08, { metalness: 0.6, roughness: 0.3 });
    const n = Math.max(0, Math.floor((w - 25) / 25));
    for (let i = 0; i < n; i++) {
      const x = n > 1 ? -(n - 1) * 12.5 + i * 25 : 0;
      B(p, 15, 6.5, 0.6, 0x46525f, x, 0, d + 0.14, { roughness: 0.85 });
    }
    return p;
  }

  /* Kablo kanalı — w = uzunluk, h = kanal genişliği, d = kanal yüksekliği */
  function mDuct(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w, h - 6, d - 2, 0x8794a6, 0, 0, (d - 2) / 2, { roughness: 0.68 });
    for (const sy of [-1, 1]) B(p, w, 5, d, 0xb6c0cc, 0, sy * (h / 2 - 2.5), d / 2, { roughness: 0.5 });
    const pitch = 20, n = Math.max(1, Math.floor((w - 16) / pitch));
    const start = -(n - 1) * pitch / 2;
    for (let i = 0; i < Math.min(n, 70); i++) {
      B(p, 2.6, h - 14, 0.5, 0x26303d, start + i * pitch, 0, d - 1.85, { roughness: 0.9 });
    }
    B(p, 3, h - 4, d + 0.6, 0x9daabb, -w / 2 + 1.5, 0, d / 2, { roughness: 0.55 });
    B(p, 3, h - 4, d + 0.6, 0x9daabb, w / 2 - 1.5, 0, d / 2, { roughness: 0.55 });
    return p;
  }

  /* Otomat / sigorta gövdesi (1P veya 3P) */
  function mMcb(p, it, o) {
    o = o || {};
    const poles = o.poles || 1;
    const body = o.body || 0xdfe4ea, front = o.front || 0xf3f6fa, lever = o.lever || 0x2176d8, brand = o.brand || 0x2b6cb0;
    const w = it.w, h = it.h, d = it.d;
    B(p, w - 0.6, h, d - 10, body, 0, 0, (d - 10) / 2, { roughness: 0.6, metalness: 0.04 });
    B(p, w - 2.2, h - 5, 10, front, 0, 0, d - 5, { roughness: 0.45 });
    const pw = w / poles;
    for (let i = 0; i < poles; i++) {
      const px = -w / 2 + pw * (i + 0.5);
      B(p, Math.min(8, pw - 5), 16, 10, lever, px, 9, d + 2, { roughness: 0.35 });
      B(p, Math.min(8, pw - 5), 7, 10, 0x17314f, px, 20, d + 2.4, { roughness: 0.4 });
      if (i > 0) B(p, 0.9, h - 9, 0.6, 0xa7b3c1, -w / 2 + pw * i, 0, d + 0.3);
    }
    B(p, w - 6, 16, 0.6, 0xffffff, 0, -16, d + 0.3, { roughness: 0.85 });
    B(p, w - 10, 2, 0.5, 0x8a97a8, 0, -12.5, d + 0.65);
    B(p, w - 10, 2, 0.5, 0x8a97a8, 0, -18.5, d + 0.65);
    B(p, w - 8, 3, 0.5, brand, 0, -h / 2 + 8, d + 0.3, { roughness: 0.5 });
    for (const sy of [-1, 1]) {
      B(p, w - 4, 3.6, 20, 0x394552, 0, sy * (h / 2 + 0.9), 22, { roughness: 0.7 });
      for (const sx of [-w / 4, w / 4]) C(p, 2.0, 4.4, 0x8e99a6, sx, sy * (h / 2 + 1.2), 26, { metalness: 0.7, roughness: 0.3 }, 'y');
    }
  }
  function mMcb1(it) { const p = G(); mMcb(p, it, { poles: 1 }); return p; }
  function mMcb3(it) { const p = G(); mMcb(p, it, { poles: 3, brand: 0xd35400 }); return p; }

  function mFuse(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w - 0.6, h, d - 12, 0x2f3742, 0, 0, (d - 12) / 2, { roughness: 0.6 });
    B(p, w - 3, h - 8, 12, 0xe9edf2, 0, 0, d - 6, { roughness: 0.5 });
    B(p, w - 7, 18, 7, 0x232b35, 0, -10, d + 2.4, { roughness: 0.5 });
    B(p, w - 5, 22, 0.6, 0xfdfdfd, 0, 16, d + 0.35, { roughness: 0.85 });
    B(p, w - 8, 3, 0.5, 0xd35400, 0, 30, d + 0.35);
    B(p, w - 8, 2, 0.5, 0x8a97a8, 0, 22, d + 0.65);
    for (const sy of [-1, 1]) {
      B(p, w - 4, 3.6, 20, 0x394552, 0, sy * (h / 2 + 0.9), 22);
      for (const sx of [-w / 4, w / 4]) C(p, 2.0, 4.4, 0x8e99a6, sx, sy * (h / 2 + 1.2), 26, { metalness: 0.7, roughness: 0.3 }, 'y');
    }
    return p;
  }

  function mContactor(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w - 1, h - 6, d - 16, 0x272e37, 0, 0, (d - 16) / 2, { roughness: 0.6 });
    B(p, w - 3, h - 14, 16, 0x3b4552, 0, 0, d - 8, { roughness: 0.5 });
    B(p, w - 12, 24, 0.6, 0xf1f4f7, 0, 15, d + 0.4, { roughness: 0.85 });
    for (const yy of [22, 17, 10]) B(p, w - 15, 2.2, 0.5, 0x8e9aa9, 0, yy, d + 0.75);
    B(p, 14, 14, 1.2, 0x2176d8, 0, -15, d + 0.6, { roughness: 0.4 });
    B(p, 8, 8, 1.2, 0x39c97a, 0, -h / 2 + 14, d + 0.6, { emissive: 0x1f8a4c, emissiveIntensity: 0.5 });
    for (const sy of [-1, 1]) {
      B(p, w - 6, 5, 22, 0x46515f, 0, sy * (h / 2 + 1.4), 26, { roughness: 0.65 });
      for (let i = -1; i <= 1; i++) C(p, 2.6, 5, 0xb8c2cd, i * (w / 4), sy * (h / 2 + 1.6), 29, { metalness: 0.75, roughness: 0.3 }, 'y');
    }
    return p;
  }

  function mRelay(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w - 1, h, d - 18, 0x323b47, 0, 0, (d - 18) / 2, { roughness: 0.6 });
    B(p, w - 3, h - 10, 18, 0x9db1c9, 0, 0, d - 9, { roughness: 0.22, metalness: 0.1 });
    B(p, w - 8, 20, 0.7, 0xf3f6f9, 0, 4, d + 0.2, { roughness: 0.85 });
    B(p, w - 11, 2, 0.5, 0x8a97a8, 0, 8, d + 0.55);
    B(p, w - 11, 2, 0.5, 0x8a97a8, 0, 2, d + 0.55);
    LED(p, 0xff8a2a, 0, -14, d + 0.45, 3.2);
    for (const sy of [-1, 1]) B(p, w - 6, 3.4, 16, 0x3d4856, 0, sy * (h / 2 + 0.8), 22);
    return p;
  }

  /* PLC CPU / IO modülü */
  function plcBody(p, it, io) {
    const w = it.w, h = it.h, d = it.d;
    B(p, w - 0.8, h, d - 14, 0x343d49, 0, 0, (d - 14) / 2, { roughness: 0.55 });
    B(p, w - 2.4, h - 6, 14, 0x414c5a, 0, 0, d - 7, { roughness: 0.5 });
    for (const sy of [-1, 1]) B(p, w - 6, 13, 5, 0x2c9a5b, 0, sy * (h / 2 - 9), d + 1.5, { roughness: 0.5 });
    const cols = [0x35d07f, 0xffc83d, 0xff5d5d, 0x35d07f, 0x4da3ff];
    const n = Math.max(2, Math.min(8, Math.floor((w - 8) / 5)));
    const start = -(n - 1) * 5 / 2;
    for (let i = 0; i < n; i++) LED(p, cols[i % cols.length], start + i * 5, h / 2 - 24, d + 0.8, 2.6);
    B(p, w - 10, io ? 28 : 34, 0.6, 0xf1f4f8, 0, io ? 4 : 0, d + 0.35, { roughness: 0.85 });
    B(p, w - 15, 2.2, 0.5, 0x9aa6b5, 0, (io ? 4 : 0) + 6, d + 0.7);
    B(p, w - 15, 2.2, 0.5, 0x9aa6b5, 0, (io ? 4 : 0), d + 0.7);
    B(p, w - 15, 2.2, 0.5, 0x9aa6b5, 0, (io ? 4 : 0) - 6, d + 0.7);
    B(p, 12, 9, 3.2, 0x161c24, 0, -h / 2 + 17, d + 1.4, { roughness: 0.7 });
    B(p, 6, 1.2, 0.6, 0x39c97a, 0, -h / 2 + 30, d + 0.6, { emissive: 0x1f8a4c, emissiveIntensity: 0.5 });
    return p;
  }
  function mPlc(it) { const p = G(); plcBody(p, it, false); return p; }
  function mPlcIo(it) { const p = G(); plcBody(p, it, true); return p; }

  function mPsu(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w - 1, h - 4, d - 3, 0xb6c0cb, 0, 0, (d - 3) / 2, { metalness: 0.55, roughness: 0.38 });
    B(p, w - 5, h - 12, 3, 0xe1e7ee, 0, 0, d - 1.5, { roughness: 0.5 });
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
      B(p, 5, 3, 0.8, 0x5a6675, -w / 2 + 13 + c * 8.5, h / 2 - 24 - r * 7.5, d + 0.15, { roughness: 0.85 });
    }
    B(p, w - 16, 16, 0.7, 0x1f6f4a, 0, -h / 2 + 26, d + 0.35, { roughness: 0.6 });
    B(p, w - 21, 2.2, 0.5, 0xd7efe3, 0, -h / 2 + 29, d + 0.75, { emissive: 0x1f6f4a, emissiveIntensity: 0.2 });
    B(p, w - 21, 2.2, 0.5, 0xd7efe3, 0, -h / 2 + 24, d + 0.75);
    LED(p, 0x35d07f, w / 2 - 11, -h / 2 + 26, d + 0.8, 3);
    B(p, w - 14, 9, 12, 0x2c9a5b, 0, -h / 2 + 3, d - 8, { roughness: 0.5 });
    for (let i = 0; i < 5; i++) C(p, 1.9, 3, 0xd7dde4, -w / 2 + 14 + i * ((w - 28) / 4), -h / 2 + 3, d - 1, { metalness: 0.6, roughness: 0.35 }, 'z');
    return p;
  }

  function mVfd(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w - 2, h - 2, d - 14, 0x2c333d, 0, 0, (d - 14) / 2, { roughness: 0.55, metalness: 0.2 });
    B(p, w - 4, h - 6, 14, 0x3b4552, 0, 0, d - 7, { roughness: 0.5 });
    /* arka soğutucu kanatçıkları (üstten görünür) */
    for (let i = 0; i < 9; i++) B(p, 3, 8, d - 26, 0x5a6573, -w / 2 + 10 + i * ((w - 20) / 8), h / 2 + 2.5, (d - 26) / 2, { metalness: 0.6, roughness: 0.4 });
    /* tuş takımı */
    B(p, w - 24, 50, 2.4, 0x222a35, 0, h / 2 - 40, d + 1.2, { roughness: 0.4 });
    B(p, w - 38, 20, 1, 0x12405a, 0, h / 2 - 29, d + 2.7, { emissive: 0x1d7ba0, emissiveIntensity: 0.55, roughness: 0.3 });
    C(p, 8.5, 3.4, 0x53616f, 0, h / 2 - 53, d + 3.6, { roughness: 0.4 }, 'z');
    LED(p, 0x39d98a, -w / 2 + 22, h / 2 - 53, d + 3, 3.2);
    B(p, 9, 5, 2, 0x53616f, w / 2 - 22, h / 2 - 53, d + 3, { roughness: 0.4 });
    B(p, w - 34, 34, 0.6, 0xf1f4f8, 0, 26, d + 0.4, { roughness: 0.85 });
    for (const yy of [34, 28, 22]) B(p, w - 44, 2.4, 0.5, 0x8e9aa9, 0, yy, d + 0.75);
    B(p, w - 34, 4, 0.6, 0xf08a24, 0, 76, d + 0.4, { roughness: 0.5 });
    B(p, w - 20, 10, 14, 0x2f3945, 0, -h / 2 + 6, d - 8, { roughness: 0.6 });
    for (let i = 0; i < 4; i++) B(p, 5, 5, 1.2, 0x2c9a5b, -w / 2 + 26 + i * ((w - 52) / 3), -h / 2 + 7, d - 0.6, { roughness: 0.5 });
    for (let i = 0; i < 6; i++) B(p, w - 44, 1.6, 0.6, 0x28313b, 0, -h / 2 + 24 + i * 5, d + 0.3, { roughness: 0.8 });
    return p;
  }

  function mTerminal(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    const pe = it.type === 'terminal_pe';
    const cap = pe ? 0x2f9e5b : 0x2f74d0;
    B(p, w - 1.4, h, d - 9, 0xcfd6de, 0, 0, (d - 9) / 2, { roughness: 0.6 });
    B(p, w - 2.4, h - 12, 9, cap, 0, 0, d - 4.5, { roughness: 0.45 });
    if (pe) B(p, w - 2.4, 12, 9.2, 0xf2c230, 0, 0, d - 4.5, { roughness: 0.45 });
    C(p, 2.3, 1.4, 0x8e99a6, 0, 12, d + 0.2, { metalness: 0.8, roughness: 0.3 }, 'z');
    C(p, 2.3, 1.4, 0x8e99a6, 0, -12, d + 0.2, { metalness: 0.8, roughness: 0.3 }, 'z');
    B(p, w - 3, 4, 0.6, 0xf1f4f8, 0, 0, d + 0.15, { roughness: 0.85 });
    return p;
  }

  function mFan(it) {
    const p = G(), w = it.w, h = it.h, d = it.d;
    B(p, w, h, 12, 0x28313c, 0, 0, 6, { roughness: 0.6 });
    const hubD = Math.max(6, d - 18);
    C(p, w * 0.17, hubD, 0x394552, 0, 0, 12 + hubD / 2, { roughness: 0.5 }, 'z');
    for (let i = 0; i < 5; i++) {
      const bl = new T.Mesh(new T.BoxGeometry(w * 0.32, h * 0.11, 2.6), M(0x4b5766, { roughness: 0.5 }));
      bl.geometry.translate(w * 0.32 / 2 + w * 0.12, 0, 0);
      bl.position.z = 13 + hubD * 0.55;
      bl.rotation.z = i * Math.PI * 2 / 5;
      p.add(bl);
    }
    const ring = new T.Mesh(new T.TorusGeometry(w / 2 - 7, 2.2, 8, 44), M(0x55616f, { roughness: 0.45, metalness: 0.3 }));
    ring.position.z = d - 3;
    p.add(ring);
    return p;
  }

  /* =======================================================================
     ÖZEL ÜRÜNLER İÇİN JENERİK MODEL
     ======================================================================= */
  const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
  function hexToInt(s, fb) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(s || ''));
    return m ? parseInt(m[1], 16) : fb;
  }

  /* Kullanıcının eklediği / portalden içe aktardığı ürünler için parametrik model */
  function mGeneric(it, c) {
    const p = G();
    const w = Math.max(2, +it.w || 10), h = Math.max(2, +it.h || 10), d = Math.max(2, +it.d || 10);
    const sw = hexToInt(c.swatch, 0x4a90e2);
    const kind = c.kind || 'device';

    if (kind === 'rail') {
      B(p, w, h, Math.max(1, d - 2), sw, 0, 0, (d - 2) / 2, { metalness: 0.6, roughness: 0.4 });
      B(p, w, Math.max(1, h - 8), Math.max(0.6, d - 2), 0xd7dee6, 0, 0, d / 2, { metalness: 0.65, roughness: 0.35 });
      const n = Math.max(0, Math.floor((w - 10) / 25));
      for (let i = 0; i < Math.min(n, 80); i++) {
        const x = n > 1 ? -(n - 1) * 12.5 + i * 25 : 0;
        B(p, Math.min(15, Math.max(4, w * 0.12)), clampN(h * 0.3, 2, 6.5), 0.6, 0x33404d, x, 0, d + 0.1, { roughness: 0.85 });
      }
      return p;
    }
    if (kind === 'duct') {
      B(p, w, Math.max(1, h - 6), Math.max(1, d - 2), sw, 0, 0, (d - 2) / 2, { roughness: 0.68 });
      const lip = clampN(h * 0.2, 2, 5);
      for (const sy of [-1, 1]) B(p, w, lip, d, 0xb6c0cc, 0, sy * (h / 2 - lip / 2), d / 2, { roughness: 0.5 });
      const pitch = 20, n = Math.max(1, Math.floor((w - 10) / pitch));
      const start = -(n - 1) * pitch / 2;
      for (let i = 0; i < Math.min(n, 70); i++) {
        B(p, 2.4, Math.max(1, h - 14), 0.5, 0x26303d, start + i * pitch, 0, d - 1.6, { roughness: 0.9 });
      }
      return p;
    }

    /* cihaz gövdesi */
    const bodyD = Math.max(2, d - Math.min(12, d * 0.2));
    B(p, Math.max(1, w - 0.6), h, bodyD, 0xdfe4ea, 0, 0, bodyD / 2, { roughness: 0.58, metalness: 0.08 });
    const frontD = Math.max(2, d - bodyD + 2);
    B(p, Math.max(1, w - 2), Math.max(1, h - 4), frontD, 0xf1f4f8, 0, 0, d - frontD / 2, { roughness: 0.48 });
    /* renk bandı (ürün rengi) */
    const bandH = clampN(h * 0.09, 2.5, 8);
    B(p, Math.max(1, w - 6), bandH, 0.6, sw, 0, -h / 2 + Math.max(8, h * 0.14), d + 0.25, { roughness: 0.45 });
    /* etiket alanı */
    const lblH = clampN(h * 0.24, 6, 22), lblW = Math.max(1, w - 10), lblY = h * 0.02;
    B(p, lblW, lblH, 0.6, 0xffffff, 0, lblY, d + 0.3, { roughness: 0.85 });
    for (let i = 0; i < 3; i++) B(p, lblW - 8, 1.6, 0.4, 0x93a1b1, 0, lblY + lblH * 0.22 - i * (lblH * 0.24), d + 0.65);
    /* kumanda kolu / gösterge */
    const leverW = clampN(w * 0.3, 4, 14), leverH = clampN(h * 0.13, 5, 16);
    B(p, leverW, leverH, Math.min(8, d * 0.14), sw, 0, h * 0.26, d + 1.2, { roughness: 0.35 });
    B(p, leverW * 0.55, leverH * 0.5, 3, 0x1d2b3a, 0, h * 0.28, d + 1.2 + Math.min(4, d * 0.07), { roughness: 0.4 });
    /* LED */
    if (w > 14 && h > 20) {
      const ls = clampN(w * 0.08, 2, 3.4);
      LED(p, 0x35d07f, -w / 2 + Math.min(8, w * 0.2), h / 2 - Math.min(12, h * 0.16), d + 0.5, ls);
    }
    /* üst/alt klemensler */
    if (h > 26) {
      const tw = Math.max(1, w - 4), td = clampN(d * 0.28, 8, 22);
      const tz = Math.min(td / 2 + 6, d / 2);
      for (const sy of [-1, 1]) {
        B(p, tw, 3.8, td, 0x394552, 0, sy * (h / 2 + 1.4), tz, { roughness: 0.7 });
        const np = w > 34 ? 3 : 2;
        for (let i = 0; i < np; i++) {
          const sx = -tw / 2 + Math.min(6, tw * 0.2) + i * ((tw - 2 * Math.min(6, tw * 0.2)) / (np - 1));
          C(p, clampN(tw / (np * 5), 1.1, 2.4), 4.2, 0x9aa6b3, sx, sy * (h / 2 + 1.6), tz, { metalness: 0.7, roughness: 0.3 }, 'y');
        }
      }
    }
    return p;
  }

  /* =======================================================================
     KATALOG LİSTESİ
     ======================================================================= */
  const CATALOG = [
    { type: 'dinrail', name: 'DIN Rayı TS35', cat: 'Ray & Kanal', w: 400, h: 35, d: 7.5, power: 0, prefix: '', kind: 'rail', swatch: '#93a2b4', resizable: true, minW: 80, maxW: 1200, holes: { mode: 'rail', pitch: 25, dia: 5.5 }, model: mDinRail,
      desc: '35 mm standart montaj rayı (EN 60715). Uzunluğu değiştirilebilir.' },
    { type: 'duct', name: 'Kablo Kanalı 60×40', cat: 'Ray & Kanal', w: 300, h: 60, d: 40, power: 0, prefix: '', kind: 'duct', swatch: '#7f8fa6', resizable: true, minW: 60, maxW: 1200, holes: { mode: 'ends', dia: 5.5, inset: 15 }, model: mDuct,
      desc: 'Yarıklı kablo kanalı. Uzunluğu değiştirilebilir; 90° döndürülebilir.' },

    { type: 'mcb1', name: 'Otomat 1P (C tipi)', cat: 'Koruma', w: 18, h: 80, d: 70, power: 2.0, prefix: 'F', kind: 'device', swatch: '#4a90e2', holes: { mode: 'none' }, model: mMcb1,
      desc: 'Ray tipi minyatür devre kesici, 1 kutuplu.' },
    { type: 'mcb3', name: 'Otomat 3P (C tipi)', cat: 'Koruma', w: 54, h: 80, d: 70, power: 4.5, prefix: 'Q', kind: 'device', swatch: '#e07b39', holes: { mode: 'none' }, model: mMcb3,
      desc: 'Ray tipi minyatür devre kesici, 3 kutuplu.' },
    { type: 'fuse', name: 'Sigorta Yuvası 10×38', cat: 'Koruma', w: 18, h: 80, d: 65, power: 1.2, prefix: 'F', kind: 'device', swatch: '#c9a227', holes: { mode: 'none' }, model: mFuse,
      desc: 'Ray tipi silindirik sigorta tutucu.' },

    { type: 'contactor', name: 'Kontaktör 9 A / 4 kW', cat: 'Kontrol', w: 45, h: 85, d: 90, power: 6, prefix: 'K', kind: 'device', swatch: '#3d4b5c', holes: { mode: 'none' }, model: mContactor,
      desc: '3 kutuplu AC kontaktör, 230 V bobin.' },
    { type: 'relay', name: 'Yardımcı Röle 24 V', cat: 'Kontrol', w: 25, h: 75, d: 70, power: 1.5, prefix: 'K', kind: 'device', swatch: '#8fa8c7', holes: { mode: 'none' }, model: mRelay,
      desc: 'Ray tipi yardımcı röle, 2 değişen kontak.' },
    { type: 'plc', name: 'PLC CPU Modülü', cat: 'Kontrol', w: 40, h: 100, d: 75, power: 5, prefix: 'A', kind: 'device', swatch: '#35b37e', holes: { mode: 'none' }, model: mPlc,
      desc: 'Kompakt PLC CPU (14 DI / 10 DO).' },
    { type: 'plc_io', name: 'PLC Genişletme Modülü', cat: 'Kontrol', w: 25, h: 100, d: 75, power: 3, prefix: 'A', kind: 'device', swatch: '#49c98f', holes: { mode: 'none' }, model: mPlcIo,
      desc: 'PLC genişletme / IO modülü.' },
    { type: 'psu', name: 'Güç Kaynağı 24 V 5 A', cat: 'Kontrol', w: 60, h: 110, d: 120, power: 15, prefix: 'G', kind: 'device', swatch: '#7f8c9b', holes: { mode: 'corners', dia: 5.5, ix: 12, iy: 12 }, model: mPsu,
      desc: 'Ray tipi anahtarlamalı güç kaynağı, 120 W.' },

    { type: 'vfd', name: 'Motor Sürücüsü 2.2 kW', cat: 'Sürücü', w: 110, h: 260, d: 180, power: 35, prefix: 'U', kind: 'device', swatch: '#f08a24', holes: { mode: 'corners', dia: 6.5, ix: 20, iy: 20 }, model: mVfd,
      desc: '3 fazlı AC hız kontrol cihazı (VFD), 2.2 kW.' },

    { type: 'terminal', name: 'Klemens 2.5 mm²', cat: 'Bağlantı', w: 8, h: 42, d: 45, power: 0.2, prefix: 'X', kind: 'device', swatch: '#2f74d0', holes: { mode: 'none' }, model: mTerminal,
      desc: 'Ray tipi geçiş klemensi, mavi.' },
    { type: 'terminal_pe', name: 'Topraklama Klemensi', cat: 'Bağlantı', w: 8, h: 42, d: 45, power: 0.2, prefix: 'X', kind: 'device', swatch: '#3fa565', holes: { mode: 'none' }, model: mTerminal,
      desc: 'Ray tipi PE (topraklama) klemensi, yeşil-sarı.' },
    { type: 'fan', name: 'Fan 120×120 mm', cat: 'Bağlantı', w: 120, h: 120, d: 40, power: 0, prefix: 'M', kind: 'device', swatch: '#4a5666', holes: { mode: 'corners', dia: 4.5, ix: 12, iy: 12 }, model: mFan,
      desc: 'Kabin havalandırma fanı (plaka veya duvar üstü).' }
  ];

  const byType = {};
  CATALOG.forEach(c => { byType[c.type] = c; });
  const CATEGORIES = ['Tümü', 'Ray & Kanal', 'Koruma', 'Kontrol', 'Sürücü', 'Bağlantı'];
  const PREFIX_NAMES = { F: 'Sigorta / Otomat', Q: 'Otomat 3P', K: 'Kontaktör / Röle', A: 'PLC', G: 'Güç Kaynağı', U: 'Motor Sürücüsü', X: 'Klemens', M: 'Fan' };
  const LS_CUSTOMS = 'panolab.portal.products.v1';
  const CUSTOMS = [];
  const changeListeners = [];

  function slugify(str) {
    return String(str || '').toLowerCase()
      .replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g')
      .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'urun';
  }
  function numVal(v, fb, min, max) {
    const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.'));
    return clampN(isFinite(n) ? n : fb, min, max);
  }
  function normalizeProduct(raw) {
    raw = raw || {};
    const name = String(raw.name || raw.ad || raw.title || '').trim().slice(0, 80);
    if (!name) throw new Error('Ürün adı zorunlu');
    const cat = (String(raw.cat || raw.category || raw.kategori || 'Özel').trim().slice(0, 40)) || 'Özel';
    const w = +numVal(raw.w != null ? raw.w : (raw.width != null ? raw.width : raw.genislik), 60, 1, 3000).toFixed(1);
    const h = +numVal(raw.h != null ? raw.h : (raw.height != null ? raw.height : raw.boy), 80, 1, 3000).toFixed(1);
    const d = +numVal(raw.d != null ? raw.d : (raw.depth != null ? raw.depth : raw.derinlik), 60, 1, 3000).toFixed(1);
    const power = +numVal(raw.power != null ? raw.power : (raw.guc != null ? raw.guc : raw.powerW), 0, 0, 5000).toFixed(2);
    const prefix = String(raw.prefix || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    const kind = ['device', 'rail', 'duct'].indexOf(raw.kind) >= 0 ? raw.kind : 'device';
    let swatch = String(raw.swatch || '#4a90e2').trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(swatch)) swatch = '#4a90e2';
    let holes = { mode: 'none' };
    const rh = raw.holes || {};
    if (['corners', 'ends', 'rail'].indexOf(rh.mode) >= 0) {
      holes = { mode: rh.mode, dia: +numVal(rh.dia, 5.5, 1, 30).toFixed(1) };
      if (rh.mode === 'corners') {
        holes.ix = +numVal(rh.ix, Math.min(12, w / 2 - 1), 2, 500).toFixed(1);
        holes.iy = +numVal(rh.iy, Math.min(12, h / 2 - 1), 2, 500).toFixed(1);
      } else if (rh.mode === 'ends') {
        holes.inset = +numVal(rh.inset, 15, 2, 500).toFixed(1);
      } else if (rh.mode === 'rail') {
        holes.pitch = +numVal(rh.pitch, 25, 5, 500).toFixed(1);
      }
    }
    const image = v => {
      const s = typeof v === 'string' ? v : '';
      return /^data:image\/(png|jpeg|jpg|svg\+xml|webp);/i.test(s) && s.length < 2500000 ? s : '';
    };
    const out = {
      name, cat, kind, w, h, d, power, prefix, swatch, holes,
      brand: String(raw.brand || raw.marka || raw.manufacturer || '').trim().slice(0, 60),
      orderNo: String(raw.orderNo || raw.orderno || raw.urunKodu || raw.code || '').trim().slice(0, 60),
      desc: String(raw.desc || raw.aciklama || raw.description || '').trim().slice(0, 400),
      notes: String(raw.notes || raw.datasheet || raw.notlar || '').trim().slice(0, 4000),
      source: String(raw.source || '').trim().slice(0, 20) || 'manual',
      url: String(raw.url || '').trim().slice(0, 500),
      image2d: image(raw.image2d), image3d: image(raw.image3d),
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (typeof raw.type === 'string' && /^custom_[a-z0-9_]{1,50}$/.test(raw.type)) out.type = raw.type;
    return out;
  }

  function customEntry(type, norm) {
    const data = Object.assign({}, norm);
    delete data.type;
    const entry = Object.assign({ type, custom: true, resizable: false, model: it => mGeneric(it, entry) }, data);
    return entry;
  }

  function emitChange() {
    changeListeners.forEach(fn => { try { fn(); } catch (_) { /* yoksay */ } });
  }
  function stripCustom(c) {
    const out = {};
    for (const k of Object.keys(c)) if (k !== 'model' && k !== 'custom' && typeof c[k] !== 'function') out[k] = c[k];
    out.custom = true;
    return out;
  }
  function saveCustoms() {
    try { localStorage.setItem(LS_CUSTOMS, JSON.stringify(CUSTOMS.map(stripCustom))); } catch (_) { /* depolama kapalı */ }
  }

  function registerProduct(raw, opts) {
    opts = opts || {};
    const norm = normalizeProduct(raw);
    let type = norm.type || null;
    delete norm.type;
    if (type) {
      const existing = byType[type];
      if (existing && !existing.custom) throw new Error('Bu ürün kodu katalog ürünüyle çakışıyor');
    } else {
      const base = 'custom_' + slugify(norm.name).replace(/-/g, '_').slice(0, 34);
      type = base;
      let n = 2;
      while (byType[type]) type = base + '_' + (n++);
    }
    const entry = customEntry(type, norm);
    const idx = CATALOG.findIndex(c => c.type === type);
    if (idx >= 0) CATALOG[idx] = entry; else CATALOG.push(entry);
    byType[type] = entry;
    const ci = CUSTOMS.findIndex(c => c.type === type);
    if (ci >= 0) CUSTOMS[ci] = entry; else CUSTOMS.push(entry);
    if (CATEGORIES.indexOf(entry.cat) < 0) CATEGORIES.push(entry.cat);
    if (opts.persist !== false) saveCustoms();
    emitChange();
    return entry;
  }
  function unregisterProduct(type) {
    const idx = CATALOG.findIndex(c => c.type === type);
    if (idx < 0 || !CATALOG[idx].custom) return false;
    CATALOG.splice(idx, 1);
    delete byType[type];
    const ci = CUSTOMS.findIndex(c => c.type === type);
    if (ci >= 0) CUSTOMS.splice(ci, 1);
    saveCustoms();
    emitChange();
    return true;
  }
  function loadCustoms() {
    let arr = [];
    try { arr = JSON.parse(localStorage.getItem(LS_CUSTOMS) || '[]'); } catch (_) { arr = []; }
    if (!Array.isArray(arr)) return;
    arr.forEach(raw => { try { registerProduct(raw, { persist: false }); } catch (_) { /* bozuk kayıt atlanır */ } });
  }
  function forgetCustoms() {
    /* yalnızca test / sıfırlama amaçlı */
    CUSTOMS.slice().forEach(c => { const i = CATALOG.findIndex(x => x.type === c.type); if (i >= 0) CATALOG.splice(i, 1); delete byType[c.type]; });
    CUSTOMS.length = 0;
    try { localStorage.removeItem(LS_CUSTOMS); } catch (_) { /* yoksay */ }
    emitChange();
  }

  /* Montaj plakasına delik gelecek yerel noktalar (döndürme öncesi) */
  function localHoles(it) {
    const c = byType[it.type];
    if (!c || !c.holes) return [];
    const h = c.holes, w = it.w, ht = it.h, out = [];
    if (h.mode === 'none') return out;
    if (h.mode === 'rail') {
      const n = Math.max(1, Math.floor((w - 25) / h.pitch));
      const span = (n - 1) * h.pitch, start = -span / 2;
      for (let i = 0; i < n; i++) out.push({ x: start + i * h.pitch, y: 0, dia: h.dia });
      return out;
    }
    if (h.mode === 'ends') {
      const inset = Math.min(h.inset, w / 2 - 5);
      return [{ x: -w / 2 + inset, y: 0, dia: h.dia }, { x: w / 2 - inset, y: 0, dia: h.dia }];
    }
    if (h.mode === 'corners') {
      const ix = Math.min(h.ix, w / 2 - 3), iy = Math.min(h.iy, ht / 2 - 3);
      return [{ x: -w / 2 + ix, y: -ht / 2 + iy, dia: h.dia }, { x: w / 2 - ix, y: -ht / 2 + iy, dia: h.dia },
              { x: -w / 2 + ix, y: ht / 2 - iy, dia: h.dia }, { x: w / 2 - ix, y: ht / 2 - iy, dia: h.dia }];
    }
    return out;
  }

  loadCustoms();

  function build(it) {
    const c = byType[it.type];
    const model = c && c.model ? c.model({ ...it, w: it.w, h: it.h, d: it.d, type: it.type }) : new T.Group();
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return model;
  }

  /* =======================================================================
     ORTAK MEDYA / İNDİRME YARDIMCILARI (portal + sayfalar kullanır)
     ======================================================================= */
  function download(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error('Dosya okunamadı'));
      r.readAsDataURL(blob);
    });
  }
  function dataURLToBlob(dataUrl) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(String(dataUrl || ''));
    if (!m) return null;
    if (m[2]) {
      const bin = atob(m[3]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: m[1] || 'application/octet-stream' });
    }
    return new Blob([decodeURIComponent(m[3])], { type: m[1] || 'application/octet-stream' });
  }
  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error('Dosya okunamadı'));
      r.readAsDataURL(file);
    });
  }
  /* SVG metnini yüksek çözünürlüklü PNG blob'una çevirir */
  function svgToPngBlob(svg, wPx, hPx) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(wPx)); c.height = Math.max(1, Math.round(hPx));
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(b => b ? resolve(b) : reject(new Error('PNG oluşturulamadı')), 'image/png');
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG görüntüsü yüklenemedi')); };
      img.src = url;
    });
  }
  function svgToPngDataURL(svg, wPx, hPx) {
    return svgToPngBlob(svg, wPx, hPx).then(blobToDataURL);
  }

  global.PanoCatalog = {
    list: CATALOG, byType, categories: CATEGORIES, prefixNames: PREFIX_NAMES, build, localHoles, slugify,
    register: registerProduct, unregister: unregisterProduct, loadCustoms, forgetCustoms,
    customProducts: () => CUSTOMS.slice(),
    onChange: fn => { changeListeners.push(fn); },
    /* ürün verisi (model fonksiyonu olmadan) */
    data: c => {
      const out = { type: c.type, name: c.name, cat: c.cat, kind: c.kind, w: c.w, h: c.h, d: c.d, power: c.power, prefix: c.prefix || '', swatch: c.swatch, holes: c.holes || { mode: 'none' }, desc: c.desc || '', custom: !!c.custom };
      if (c.custom) {
        out.brand = c.brand || ''; out.orderNo = c.orderNo || ''; out.notes = c.notes || ''; out.source = c.source || 'manual'; out.url = c.url || '';
        out.image2d = c.image2d || ''; out.image3d = c.image3d || ''; out.createdAt = c.createdAt || ''; out.updatedAt = c.updatedAt || '';
      } else {
        out.brand = 'PanoLab Katalog'; out.orderNo = 'PL-' + String(c.type).toUpperCase().replace(/[^A-Z0-9]/g, '-'); out.notes = ''; out.source = 'builtin'; out.url = '';
        out.image2d = ''; out.image3d = ''; out.createdAt = '';
      }
      return out;
    }
  };
  global.PanoMedia = { slugify, download, blobToDataURL, dataURLToBlob, readFileAsDataURL, svgToPngBlob, svgToPngDataURL };
})(window);
