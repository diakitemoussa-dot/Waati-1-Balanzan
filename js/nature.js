// Décor lointain « numérique » : le site est entouré d'un paysage fait de nuages de points reliés entre eux par de fins traits
// (comme un réseau 3D) : un mur de feuillage au bord de la zone, une rangée d'arbres (manguiers, acacias, palmiers) au premier plan, sous un ciel de crépuscule
// (mode visite). La silhouette de ville du fond a été supprimée à la demande de l'utilisateur. La caméra ne peut pas s'éloigner
// à plus de R_LIMIT mètres du centre du modèle, donc on ne voit jamais l'extérieur de ce paysage.
import * as THREE from 'three';

export const R_LIMIT = 115.222;                                   // rayon maximal de la caméra depuis le centre du modèle (m), demandé par l utilisateur
export const FOG_VISITE = { color: '#c9b28a', near: 50, far: 260 };
export const FOG_VUE = { color: '#d6e0e6', near: 220, far: 900 };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const PAL = ['#b9e35a', '#93c93f', '#6fb335', '#4f9a2b', '#3a7d27', '#2c6623', '#1f4f1d'].map((c) => new THREE.Color(c));

function sprite(soft) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, soft ? 0 : 2, 32, 32, 31);
  if (soft) { gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
  else { gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.72, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
  g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
  return new THREE.CanvasTexture(c);
}

/* ciel de crépuscule : mauve en haut, rose, or, puis lueur crème à l'horizon (carte équirectangulaire, dégradé vertical) */
function duskSky() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#5b4a74'); grd.addColorStop(0.22, '#8d6a86'); grd.addColorStop(0.36, '#d99a86'); grd.addColorStop(0.45, '#f3cf94'); grd.addColorStop(0.495, '#fff1c7');
  grd.addColorStop(0.5, '#e8c48c'); grd.addColorStop(0.5001, '#8a7452'); grd.addColorStop(1, '#4a3d2c');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

export function buildNature(ctx, centre) {
  const C = centre || new THREE.Vector3(), GROUND = -0.96, R = R_LIMIT;
  const r = rng(515), tmp = new THREE.Color(), warm = new THREE.Color('#d8743a');
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());
  const polar = (r0, r1) => { const a = r() * 6.2832, d = r0 + r() * (r1 - r0); return [C.x + Math.cos(a) * d, C.z + Math.sin(a) * d, a, d]; };

  // tampons : P = points nets (feuillage, conifères), L = traits qui les relient
  const P = { pos: [], col: [] }, L = { pos: [], col: [] };
  const push = (o, x, y, z, c) => { o.pos.push(x, y, z); o.col.push(c.r, c.g, c.b); };
  const link = (x1, y1, z1, x2, y2, z2, c1, c2) => { push(L, x1, y1, z1, c1); push(L, x2, y2, z2, c2); };

  /* 1) mur de feuillage : boules de points « chou-fleur » dont certains points sont reliés entre eux */
  const tops = [];
  const blob = (cx, cy, cz, Rb, tone) => {
    const subs = 4 + Math.floor(r() * 2);
    for (let s = 0; s < subs; s++) {
      const ox = gauss() * Rb * 0.42, oy = Math.abs(gauss()) * Rb * 0.3, oz = gauss() * Rb * 0.42, sr = Rb * (0.38 + r() * 0.22);
      const base = PAL[Math.min(PAL.length - 1, tone + Math.floor(r() * 3))], i0 = P.pos.length / 3;
      for (let k = 0; k < 200; k++) {
        const u = r(), th = 6.2832 * r(), ph = Math.acos(2 * r() - 1), rr = sr * Math.cbrt(u);
        const ly = rr * Math.cos(ph) * 0.78, lit = THREE.MathUtils.clamp(0.5 + ly / (sr * 1.2) + (r() - 0.5) * 0.35, 0, 1);
        tmp.copy(base).lerp(PAL[0], lit * 0.5).multiplyScalar(0.55 + lit * 0.5);
        push(P, cx + ox + rr * Math.sin(ph) * Math.cos(th), cy + oy + ly, cz + oz + rr * Math.sin(ph) * Math.sin(th), tmp);
      }
      const i1 = P.pos.length / 3, line = new THREE.Color();
      for (let k = i0; k < i1; k++) {                                                    // réseau : liens vers un voisin proche du même amas
        if (r() > 0.45) continue;
        const j = i0 + Math.floor(r() * (i1 - i0)); if (j === k) continue;
        const dx = P.pos[k * 3] - P.pos[j * 3], dy = P.pos[k * 3 + 1] - P.pos[j * 3 + 1], dz = P.pos[k * 3 + 2] - P.pos[j * 3 + 2];
        if (dx * dx + dy * dy + dz * dz > sr * sr * 0.8) continue;
        line.setRGB(P.col[k * 3], P.col[k * 3 + 1], P.col[k * 3 + 2]).lerp(PAL[0], 0.25);
        link(P.pos[k * 3], P.pos[k * 3 + 1], P.pos[k * 3 + 2], P.pos[j * 3], P.pos[j * 3 + 1], P.pos[j * 3 + 2], line, line);
      }
      if (r() < 0.2) tops.push([cx + ox, cy + oy + sr * 0.7, cz + oz]);
    }
  };
  for (let i = 0; i < 430; i++) { const [x, z] = polar(R - 3, R + 30); blob(x, GROUND + 1.5 + r() * 4, z, 3.5 + r() * 3.5, Math.floor(r() * 4)); }      // mur continu
  for (let i = 0; i < 200; i++) { const [x, z, , d] = polar(R + 10, R + 40); blob(x, GROUND + 4 + (d - R) * 0.08 + r() * 3, z, 4 + r() * 4, Math.floor(r() * 4)); }   // feuillage plus haut et plus loin
  // palmes en étoile sur le dessus de certaines boules
  tops.slice(0, 120).forEach(([x, y, z]) => {
    const rays = 9 + Math.floor(r() * 4), Ls = 2.4 + r() * 1.6, yaw = r() * 6.28;
    for (let a = 0; a < rays; a++) {
      const ang = yaw + (a / rays) * 6.2832; let px = x, py = y + 0.3, pz = z;
      for (let k = 1; k <= 12; k++) {
        const t = k / 12; tmp.copy(PAL[3]).lerp(PAL[0], t * 0.85);
        const nx = x + Math.cos(ang) * Ls * t, ny = y + 0.3 - 0.6 * t * t, nz = z + Math.sin(ang) * Ls * t;
        push(P, nx, ny, nz, tmp); link(px, py, pz, nx, ny, nz, tmp, tmp); px = nx; py = ny; pz = nz;
      }
    }
  });

  /* 2) arbres du premier plan (pas de sapins) : manguiers/neems à houppier rond en dôme, acacias en parasol, palmiers.
        Chaque arbre est un petit réseau de points reliés : tronc, anneaux du houppier, rayons vers le tronc. */
  const trunkC = new THREE.Color('#5a4a2c');
  const leafCol = (t, dim = 1) => { const c = PAL[2 + Math.floor(r() * 3)].clone().lerp(PAL[0], t * 0.45 + (r() - 0.5) * 0.18).multiplyScalar(0.72 * dim + 0.2 * t); return c; };
  const trunk = (x, z, top) => { let py = GROUND; const n = Math.max(3, Math.round((top - GROUND) / 1.6)); for (let i = 1; i <= n; i++) { const y = GROUND + (top - GROUND) * i / n; push(P, x, y, z, trunkC); link(x, py, z, x, y, z, trunkC, trunkC); py = y; } };
  const dome = (x, z, h) => {                                                       // houppier en dôme : anneaux horizontaux reliés
    const tb = GROUND + h * 0.4, yc = GROUND + h * 0.68, Hc = h * 0.3, Rc = h * (0.3 + r() * 0.1), rings = 7; trunk(x, z, tb);
    let prev = null;
    for (let k = 0; k < rings; k++) {
      const t = k / (rings - 1), y = yc - Hc + 2 * Hc * t, rr = Math.max(0.1 * Rc, Rc * Math.sqrt(Math.max(0, 1 - ((y - yc) / Hc) ** 2))), n = Math.max(7, Math.round(24 * rr / Rc)), ring = [];
      for (let i = 0; i < n; i++) { const an = i / n * 6.2832 + k * 0.5 + (r() - 0.5) * 0.25, q = rr * (0.88 + r() * 0.24), px = x + Math.cos(an) * q, pz = z + Math.sin(an) * q, c = leafCol(t); push(P, px, y, pz, c); ring.push([px, y, pz, c]); }
      ring.forEach((p, i) => { const nx = ring[(i + 1) % ring.length]; link(p[0], p[1], p[2], nx[0], nx[1], nx[2], p[3], nx[3]);
        if (prev) { const j = Math.floor(i * prev.length / ring.length), q = prev[j]; link(p[0], p[1], p[2], q[0], q[1], q[2], p[3], q[3]); }
        if (k === 0 && i % 2 === 0) link(x, tb, z, p[0], p[1], p[2], trunkC, p[3]); });   // charpentières : du tronc vers la base du houppier
      prev = ring;
    }
    for (let i = 0; i < 150; i++) { const u = Math.cbrt(r()), th = r() * 6.2832, ph = Math.acos(2 * r() - 1); push(P, x + u * Rc * Math.sin(ph) * Math.cos(th) * 0.92, yc + u * Hc * Math.cos(ph) * 0.92, z + u * Rc * Math.sin(ph) * Math.sin(th) * 0.92, leafCol(0.5 + 0.5 * u * Math.cos(ph))); }
  };
  const umbrella = (x, z, h) => {                                                   // acacia en parasol : branches rayonnantes et houppier plat
    const tb = GROUND + h * 0.62, Rc = h * (0.55 + r() * 0.2), arms = 9 + Math.floor(r() * 4); trunk(x, z, tb);
    const tiers = [[0.38, 0.0], [0.72, 0.1], [1.0, 0.0]], rings = [];
    tiers.forEach(([f, up], ti) => { const ring = []; for (let i = 0; i < arms; i++) { const an = i / arms * 6.2832 + (r() - 0.5) * 0.2, q = Rc * f * (0.9 + r() * 0.2), y = tb + h * (0.1 + 0.1 * ti) + h * up * (r() - 0.3), px = x + Math.cos(an) * q, pz = z + Math.sin(an) * q, c = leafCol(0.3 + 0.2 * ti); push(P, px, y, pz, c); ring.push([px, y, pz, c]); }
      ring.forEach((p, i) => { const nx = ring[(i + 1) % arms]; link(p[0], p[1], p[2], nx[0], nx[1], nx[2], p[3], nx[3]); const pr = rings[ti - 1]; if (pr) link(p[0], p[1], p[2], pr[i][0], pr[i][1], pr[i][2], p[3], pr[i][3]); else link(x, tb, z, p[0], p[1], p[2], trunkC, p[3]); });
      rings.push(ring); });
    for (let i = 0; i < 220; i++) { const an = r() * 6.2832, q = Rc * Math.sqrt(r()), y = tb + h * (0.08 + r() * 0.2); push(P, x + Math.cos(an) * q, y, z + Math.sin(an) * q, leafCol(0.4 + r() * 0.5)); }
  };
  const palm = (x, z, h) => {                                                       // palmier : stipe légèrement courbe et couronne de palmes
    const top = GROUND + h; let px = x, pz = z, py = GROUND; const lean = (r() - 0.5) * 1.6, la = r() * 6.2832;
    for (let i = 1; i <= 10; i++) { const t = i / 10, nx = x + Math.cos(la) * lean * t * t, nz = z + Math.sin(la) * lean * t * t, ny = GROUND + h * t; push(P, nx, ny, nz, trunkC); link(px, py, pz, nx, ny, nz, trunkC, trunkC); px = nx; py = ny; pz = nz; }
    const fr = 11 + Math.floor(r() * 4), Ls = h * (0.26 + r() * 0.08), yaw = r() * 6.2832;
    for (let a = 0; a < fr; a++) { const ang = yaw + a / fr * 6.2832; let qx = px, qy = py, qz = pz;
      for (let k = 1; k <= 9; k++) { const t = k / 9, nx = px + Math.cos(ang) * Ls * t, ny = py + 0.6 * Ls * Math.sin(t * 2.2) - 0.5 * Ls * t * t, nz = pz + Math.sin(ang) * Ls * t, c = leafCol(t * 0.8); push(P, nx, ny, nz, c); link(qx, qy, qz, nx, ny, nz, c, c); qx = nx; qy = ny; qz = nz; } }
  };
  for (let i = 0; i < 260; i++) { const [x, z] = polar(R - 1, R + 20), u = r(); if (u < 0.5) dome(x, z, 9 + r() * 6); else if (u < 0.82) umbrella(x, z, 8 + r() * 4); else palm(x, z, 12 + r() * 6); }

  /* géométries et matières */
  const mk = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); return g; };
  const uTime = { value: 0 };
  const ptsMat = new THREE.PointsMaterial({ size: 0.18, sizeAttenuation: true, map: sprite(false), alphaTest: 0.4, vertexColors: true });
  ptsMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(uTime * 0.7 + position.x * 0.19 + position.z * 0.13) * 0.22;\ntransformed.z += sin(uTime * 0.6 + position.z * 0.17 - position.x * 0.11) * 0.18;');
  };
  ptsMat.customProgramCacheKey = () => 'nature-pts';
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false });

  const group = new THREE.Group(); group.name = 'NATURE_CODE';
  const pts = new THREE.Points(mk(P), ptsMat); pts.frustumCulled = false; pts.name = 'CANOPEE_POINTS';
  const lines = new THREE.LineSegments(mk(L), lineMat); lines.frustumCulled = false; lines.name = 'CANOPEE_LIENS';
  group.add(pts, lines); ctx.scene.add(group);
  ctx.ticks.push((dt, t) => { uTime.value = t; });
  ctx.skyDusk = duskSky();
  return { group, centre: C, count: { points: P.pos.length / 3, liens: L.pos.length / 6 } };
}
