// Le jardin : la surface « jardin » de Blender (3 faces : un grand parterre au nord et deux plates-bandes à l'ouest)
// est remplacée par un vrai jardin généré en code : pelouse, herbes folles, massifs de fleurs par taches de couleur,
// arbustes, grandes plantes à larges feuilles et bordure de pierres. Tout bouge doucement dans le vent.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return hash(xi, yi) * (1 - u) * (1 - v) + hash(xi + 1, yi) * u * (1 - v) + hash(xi, yi + 1) * (1 - u) * v + hash(xi + 1, yi + 1) * u * v;
}
const tex = (c, rep = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

/* ---------- textures dessinées par le code ---------- */
function lawnTexture() {
  const [c, g] = canvas(256, 256), r = rng(4);
  g.fillStyle = '#4d7a36'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) { const x = r() * 256, y = r() * 256, rad = 6 + r() * 22; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, r() < 0.5 ? 'rgba(120,170,70,0.25)' : 'rgba(30,70,25,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '170,205,90' : '25,60,20'},${0.15 + r() * 0.25})`; g.fillRect(r() * 256, r() * 256, 1, 2 + r() * 3); }
  for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(95,65,40,0.35)'; g.fillRect(r() * 256, r() * 256, 2 + r() * 4, 2 + r() * 3); }       // un peu de terre qui affleure
  return tex(c, true);
}
function bladesTexture() {                                   // touffe d'herbe : lames fines, pointe en haut
  const [c, g] = canvas(128, 128), r = rng(8);
  for (let i = 0; i < 26; i++) {
    const x = 8 + r() * 112, h = 55 + r() * 68, lean = (r() - 0.5) * 34, w = 2.5 + r() * 3.5;
    g.fillStyle = `hsl(${88 + r() * 32}, ${42 + r() * 20}%, ${24 + r() * 22}%)`;
    g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x - w * 0.4 + lean * 0.4, 128 - h * 0.55, x + lean, 128 - h); g.quadraticCurveTo(x + w * 0.4 + lean * 0.4, 128 - h * 0.55, x + w, 128); g.fill();
  }
  return tex(c);
}
function leavesTexture() {                                   // feuillage d'arbuste : nuée de feuilles ovales
  const [c, g] = canvas(256, 256), r = rng(15);
  for (let i = 0; i < 150; i++) {
    const x = 20 + r() * 216, y = 20 + r() * 216, a = r() * Math.PI, L = 20 + r() * 22, W = 7 + r() * 7;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `hsl(${100 + r() * 28}, ${38 + r() * 22}%, ${20 + r() * 24}%)`;
    g.beginPath(); g.ellipse(0, 0, L, W, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(200,230,150,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke();
    g.restore();
  }
  return tex(c);
}
function bigLeafTexture() {                                  // grande feuille de balisier / bananier
  const [c, g] = canvas(128, 256);
  const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, '#2f6b2c'); gr.addColorStop(0.5, '#4f9a3c'); gr.addColorStop(1, '#2f6b2c');
  g.fillStyle = gr; g.beginPath(); g.moveTo(64, 256); g.bezierCurveTo(-18, 190, 2, 60, 64, 2); g.bezierCurveTo(126, 60, 146, 190, 64, 256); g.fill();
  g.strokeStyle = 'rgba(190,225,140,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 254); g.lineTo(64, 6); g.stroke();
  g.strokeStyle = 'rgba(190,225,140,0.25)'; g.lineWidth = 1.2;
  for (let y = 24; y < 240; y += 14) { g.beginPath(); g.moveTo(64, y); g.lineTo(8 + (y / 256) * 12, y - 24); g.moveTo(64, y); g.lineTo(120 - (y / 256) * 12, y - 24); g.stroke(); }
  return tex(c);
}

/* ---------- géométries ---------- */
function crossCards(w, h, n) {                              // n cartes verticales croisées, base à y = 0
  const gs = []; for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); g.rotateY((i / n) * Math.PI); gs.push(g); }
  return mergeGeometries(gs);
}
function shrubGeometry() {                                  // boule de cartes-feuillage, 1 m de diamètre
  const r = rng(21), gs = [];
  for (let i = 0; i < 16; i++) {
    const g = new THREE.PlaneGeometry(0.62, 0.62); g.rotateX((r() - 0.5) * 1.5); g.rotateY(r() * 6.28);
    g.translate((r() - 0.5) * 0.45, 0.32 + r() * 0.4, (r() - 0.5) * 0.45); gs.push(g);
  }
  return mergeGeometries(gs);
}
function bigPlantGeometry() {                               // éventail de 7 grandes feuilles arquées
  const r = rng(33), gs = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.PlaneGeometry(0.42, 1.25, 1, 5); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const t = (p.getY(k) + 0.625) / 1.25; p.setZ(k, -0.32 * t * t); }      // la feuille s'arque vers l'arrière
    g.translate(0, 0.625, 0); g.rotateX(-0.18 - (r() * 0.25)); g.rotateY((i / 7) * 6.28 + r() * 0.5); gs.push(g);
  }
  return mergeGeometries(gs);
}
function flowerHead() {                                     // fleur : petit calice évasé, cœur plus foncé (couleur de pétales = couleur d'instance)
  const g = new THREE.CylinderGeometry(0.075, 0.018, 0.05, 9, 1, true); g.translate(0, 0.025, 0);
  const cen = new THREE.CircleGeometry(0.03, 8); cen.rotateX(-Math.PI / 2); cen.translate(0, 0.05, 0);
  const paint = (geo, v) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3).fill(v); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
  paint(g, 1); paint(cen, 0.32);
  return mergeGeometries([g.toNonIndexed(), cen.toNonIndexed()]);
}

/* vent doux dans le shader : fléchissement selon la hauteur² + frémissement (phase propre à chaque instance) */
function wind(mat, uTime, H, amp) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 1.3;
float hh = clamp(position.y / ${H.toFixed(3)}, 0.0, 1.5);
float gu = 0.6 + 0.4 * sin(uTime * 0.5 + ph * 0.3);
float sw = ${amp.toFixed(4)} * hh * hh * gu;
transformed.x += sw * (sin(uTime * 1.35 + ph) + 0.4 * sin(uTime * 2.9 + ph * 1.7)) * ${H.toFixed(3)};
transformed.z += sw * 0.6 * sin(uTime * 1.1 + ph * 1.3) * ${H.toFixed(3)};`);
  };
  mat.customProgramCacheKey = () => 'jardin-vent-' + H + '-' + amp;
}

export function buildJardin(ctx, jd) {
  const group = new THREE.Group(); group.name = 'JARDIN_CODE';
  if (!jd?.faces?.length) return { group, floors: [] };
  const GY = (jd.y ?? -0.91) + 0.015, r = rng(77);
  const uTime = { value: 0 };
  ctx.ticks.push((dt, t) => { uTime.value = t; });

  // triangles du jardin (chaque face est un quadrilatère) et leurs aires, pour semer au hasard sans sortir du jardin
  const tris = [], areas = [];
  jd.faces.forEach((f, fi) => { for (let k = 1; k < f.length - 1; k++) { const t = [f[0], f[k], f[k + 1]]; const a = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2; tris.push({ t, fi }); areas.push(a); } });
  const total = areas.reduce((a, b) => a + b, 0);
  const sample = (onlyBed) => {
    for (let tries = 0; tries < 30; tries++) {
      let q = r() * total, i = 0; while (i < areas.length - 1 && q > areas[i]) { q -= areas[i]; i++; }
      if (onlyBed !== undefined && (tris[i].fi > 0) !== onlyBed) continue;
      const [a, b, c] = tris[i].t; let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      return { x: a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, z: a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, bed: tris[i].fi > 0 };
    }
    return null;
  };

  // 1) sol : pelouse
  const pos = [], uv = [], idx = [];
  tris.forEach(({ t }) => {
    const b = pos.length / 3, [a, bb, cc] = t, ny = (bb[1] - a[1]) * (cc[0] - a[0]) - (bb[0] - a[0]) * (cc[1] - a[1]);   // face tournée vers le haut
    t.forEach(([x, z]) => { pos.push(x, GY, z); uv.push(x * 0.22, z * 0.22); }); idx.push(...(ny >= 0 ? [b, b + 1, b + 2] : [b, b + 2, b + 1]));
  });
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: lawnTexture(), roughness: 1 }));
  ground.receiveShadow = true; ground.name = 'Jardin_sol'; group.add(ground);

  const inst = (geo, mat, list, { color, shadow } = {}) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    list.forEach((it, i) => {
      q.setFromAxisAngle(up, it.yaw ?? r() * 6.28); m.compose(p.set(it.x, it.y ?? GY, it.z), q, s.set(it.sx ?? it.s, it.sy ?? it.s, it.sz ?? it.s)); im.setMatrixAt(i, m);
      if (color) im.setColorAt(i, c.set(it.color));
    });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false; im.castShadow = !!shadow; im.receiveShadow = true; group.add(im); return im;
  };

  // 2) herbes folles
  const grass = []; const nGrass = Math.round(total * 2.6);
  for (let i = 0; i < nGrass; i++) { const p = sample(); if (p) grass.push({ x: p.x, z: p.z, s: 0.7 + r() * 0.9, sy: 0.6 + r() * 0.9 }); }
  const grassMat = new THREE.MeshStandardMaterial({ map: bladesTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }); wind(grassMat, uTime, 0.4, 0.07);
  grass.forEach((g) => { g.sx = g.s; g.sz = g.s; });
  inst(crossCards(0.5, 0.4, 3), grassMat, grass);

  // 3) fleurs : des taches de couleur (bruit basse fréquence), très denses dans les plates-bandes
  const PAL = ['#e0302f', '#f8c628', '#f28a1f', '#ec6aa6', '#f6f1e6', '#9a68d0', '#ff5d7a', '#ffd84a'];
  const flowers = [];
  const nFl = Math.round(total * 3.4);
  for (let i = 0; i < nFl; i++) {
    const p = sample(); if (!p) continue;
    const patch = vnoise(p.x * 0.16, p.z * 0.16), keep = p.bed ? 0.97 : (patch > 0.42 ? 0.85 : 0.1);
    if (r() > keep) continue;
    const cell = hash(Math.floor(p.x / 3.4), Math.floor(p.z / 3.4)), hue = Math.floor((r() < 0.22 ? r() : cell) * PAL.length) % PAL.length;   // une couleur dominante par tache, quelques intruses
    flowers.push({ x: p.x, z: p.z, len: 0.28 + r() * 0.34, size: 1.2 + r() * 0.9, color: PAL[hue] });
  }
  const stemMat = new THREE.MeshStandardMaterial({ color: '#3f7a35', roughness: 0.9 }); wind(stemMat, uTime, 0.55, 0.09);
  const stemGeo = new THREE.CylinderGeometry(0.005, 0.008, 1, 5); stemGeo.translate(0, 0.5, 0);
  inst(stemGeo, stemMat, flowers.map((f) => ({ x: f.x, z: f.z, sx: 1, sy: f.len, sz: 1 })));
  const headMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide }); wind(headMat, uTime, 0.55, 0.09);
  inst(flowerHead(), headMat, flowers.map((f) => ({ x: f.x, z: f.z, y: GY + f.len, s: f.size, color: f.color })), { color: true });
  // feuilles basales sous les fleurs
  const leafMat = new THREE.MeshStandardMaterial({ map: leavesTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }); wind(leafMat, uTime, 0.5, 0.05);
  inst(crossCards(0.32, 0.22, 2), leafMat, flowers.filter((_, i) => i % 2 === 0).map((f) => ({ x: f.x, z: f.z, s: 0.8 + r() * 0.6 })));

  // 4) arbustes
  const shrubs = []; const nSh = Math.round(total / 5.5);
  for (let i = 0; i < nSh; i++) { const p = sample(false); if (p) shrubs.push({ x: p.x, z: p.z, s: 0.55 + r() * 0.95 }); }
  const sMat = new THREE.MeshStandardMaterial({ map: leavesTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }); wind(sMat, uTime, 1, 0.035);
  inst(shrubGeometry(), sMat, shrubs, { shadow: false });

  // 5) grandes plantes à larges feuilles (balisiers), en petits bouquets
  const big = []; const nBig = Math.round(total / 14);
  for (let i = 0; i < nBig; i++) { const p = sample(); if (!p) continue; const n = 1 + Math.floor(r() * 3); for (let k = 0; k < n; k++) big.push({ x: p.x + (r() - 0.5) * 0.9, z: p.z + (r() - 0.5) * 0.9, s: 0.8 + r() * 0.9 }); }
  const bMat = new THREE.MeshStandardMaterial({ map: bigLeafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }); wind(bMat, uTime, 1.4, 0.045);
  inst(bigPlantGeometry(), bMat, big);

  // 6) bordure de pierres le long du contour de chaque face
  const stones = [];
  jd.faces.forEach((f) => {
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 0.55)), yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; stones.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: GY + 0.07, yaw: yaw + (r() - 0.5) * 0.1, sx: 0.5 / 0.5 * (0.9 + r() * 0.2), sy: 0.8 + r() * 0.4, sz: 1, color: new THREE.Color().setHSL(0.09, 0.12, 0.7 + r() * 0.15) }); }
    }
  });
  const stoneGeo = new THREE.BoxGeometry(0.5, 0.16, 0.26, 1, 1, 1);
  inst(stoneGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), stones, { color: true, shadow: true });

  ctx.scene.add(group);
  return { group, floors: [ground], counts: { herbes: grass.length, fleurs: flowers.length, arbustes: shrubs.length, plantes: big.length, pierres: stones.length } };
}
