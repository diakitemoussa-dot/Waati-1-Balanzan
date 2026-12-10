// Rideaux des deux façades, simulés comme du vrai tissu (intégration de Verlet) :
// chaque rideau est une grille de particules accrochée à la tringle, qui tombe sous la gravité, ondule dans le souffle d'air,
// s'écarte quand on le touche et se rassemble quand la porte centrale s'ouvre. Les plis sont ceux du tissu (surlongueur).
import * as THREE from 'three';

const HALL_L = 26.9, BAYS = 5, BAY = HALL_L / BAYS;           // 5 baies de 5,38 m, 4 poteaux
const ROD_Y = 3.31, FLOOR_Y = 0.35;                            // tringle et dessus de l'estrade
const TOP_Y = ROD_Y - 0.03, HEM_Y = FLOOR_Y + 0.015, H = TOP_Y - HEM_Y;
const ROWS = 18, PPP = 5;                                       // 18 rangées ; 5 colonnes par pli
const STEP = 1 / 60, G = 9.8, DAMP = 0.985, PLAYER_R = 0.42;

// panneaux aubergine (devant) et voilages crème (derrière, près du vitrage, x = ±11,65)
const LAYERS = {
  panel: { x: 11.36, max: 11.43, color: '#734F7A', sheer: false, full: 1.7, lam: 0.22, wind: 0.5, shape: 0.07 },
  sheer: { x: 11.45, max: 11.56, color: '#F7F1E2', sheer: true, full: 1.25, lam: 0.45, wind: 0.95, shape: 0.05 },
};

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

class Cloth {
  constructor({ side, layer, zc, w, seed, outer = 0, mat }) {
    const L = LAYERS[layer], r = rng(seed);
    Object.assign(this, { side, L, zc, w, outer, c: 1, phase: r() * 6.28, phase2: r() * 6.28, seed: r() * 50 });
    this.n = Math.max(2, Math.round(w / L.lam));                              // nombre de plis
    this.A = (w / this.n) * Math.sqrt(L.full - 1) / Math.PI;                   // amplitude pour que la longueur de tissu = largeur × surlongueur
    this.nx = this.n * PPP; this.ny = ROWS;
    const nx = this.nx, ny = this.ny, N = (nx + 1) * (ny + 1);
    this.N = N;

    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.prev = new Float32Array(N * 3);
    const uv = new Float32Array(N * 2), index = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i; uv[k * 2] = i / nx; uv[k * 2 + 1] = 1 - j / ny; }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;

    // pose initiale = pose plissée de repos
    const t = new THREE.Vector3();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { this.target(i, j, t); const k = (j * (nx + 1) + i) * 3; this.pos.set([t.x, t.y, t.z], k); }
    this.prev.set(this.pos);
    // longueurs au repos (mesurées sur la pose plissée : tout est satisfait au départ)
    const dist = (a, b) => Math.hypot(this.pos[a * 3] - this.pos[b * 3], this.pos[a * 3 + 1] - this.pos[b * 3 + 1], this.pos[a * 3 + 2] - this.pos[b * 3 + 2]);
    const H_A = [], H_B = [], H_R = [], V_R = new Float32Array(N);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = j * (nx + 1) + i;
      if (i < nx) { H_A.push(a); H_B.push(a + 1); H_R.push(dist(a, a + 1)); }
      if (j < ny) V_R[a] = dist(a, a + nx + 1);
    }
    this.hA = Int32Array.from(H_A); this.hB = Int32Array.from(H_B); this.hR = Float32Array.from(H_R); this.vR = V_R;
    this.zmin = zc - w / 2 - 0.8; this.zmax = zc + w / 2 + 0.8;
    this.geo.computeVertexNormals();
  }

  // position cible (pose de repos plissée) de la particule (i, j) pour un taux de rassemblement c
  target(i, j, out) {
    const { w, zc, outer, side, L, n, A, nx, ny, c } = this;
    const s = i / nx, z0 = zc - w / 2 + s * w, zo = zc + outer * w / 2;
    const z = outer ? zo + (z0 - zo) * c : z0;
    const mul = c < 0.999 ? (c * Math.sqrt(Math.max(0.0001, L.full / c - 1))) / Math.sqrt(L.full - 1) : 1;
    const flare = 0.55 + 0.75 * (j / ny);                                          // plis plus amples vers le bas
    const dd = A * mul * flare * (0.62 * Math.sin(6.2832 * n * s + this.phase) + 0.3 * Math.sin(6.2832 * n * 2.3 * s + this.phase2) + 0.08);
    out.set(side * (L.x - dd), TOP_Y - (j / ny) * H, z);
    return out;
  }

  step(t, feet) {
    const { nx, ny, pos, prev, side, L } = this, W = nx + 1, tmp = new THREE.Vector3();
    const h2 = STEP * STEP, sgn = -side;                                  // le souffle pousse vers l'intérieur de la salle
    // 1) intégration de Verlet + souffle d'air + rappel vers le pli de repos
    for (let j = 1; j <= ny; j++) {
      const free = 0.3 + 0.7 * (j / ny);
      for (let i = 0; i <= nx; i++) {
        const k = (j * W + i) * 3, z = pos[k + 2];
        const gust = (0.5 + 0.5 * Math.sin(t * 0.55 + z * 0.8 + this.seed)) * (0.65 + 0.35 * Math.sin(t * 1.35 + z * 2.1 + this.seed * 1.7)) + 0.12 * Math.sin(t * 3.1 + z * 4.3 + j * 0.5);
        const aw = L.wind * (gust - 0.12) * free;
        const vx = (pos[k] - prev[k]) * DAMP, vy = (pos[k + 1] - prev[k + 1]) * DAMP, vz = (pos[k + 2] - prev[k + 2]) * DAMP;
        prev[k] = pos[k]; prev[k + 1] = pos[k + 1]; prev[k + 2] = pos[k + 2];
        pos[k] += vx + sgn * aw * h2;
        pos[k + 1] += vy - G * h2;
        pos[k + 2] += vz + 0.28 * aw * Math.sin(t * 0.9 + j * 0.4 + this.seed) * h2;
        this.target(i, j, tmp);
        pos[k] += (tmp.x - pos[k]) * L.shape * free; pos[k + 2] += (tmp.z - pos[k + 2]) * L.shape * free;
      }
    }
    // 2) points d'accroche : la rangée du haut suit la tringle
    for (let i = 0; i <= nx; i++) { this.target(i, 0, tmp); const k = i * 3; pos[k] = prev[k] = tmp.x; pos[k + 1] = prev[k + 1] = tmp.y; pos[k + 2] = prev[k + 2] = tmp.z; }
    // 3) contraintes de distance (horizontales) puis longueur inextensible de chaque fil vertical (de haut en bas)
    for (let it = 0; it < 2; it++) {
      for (let q = 0; q < this.hA.length; q++) {
        const a = this.hA[q] * 3, b = this.hB[q] * 3;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6, f = (d - this.hR[q]) / d * 0.5;
        const pa = a < W * 3 ? 0 : 1, pb = b < W * 3 ? 0 : 1, tot = pa + pb || 1;      // la rangée du haut ne bouge pas
        pos[a] += dx * f * 2 * pa / tot; pos[a + 1] += dy * f * 2 * pa / tot; pos[a + 2] += dz * f * 2 * pa / tot;
        pos[b] -= dx * f * 2 * pb / tot; pos[b + 1] -= dy * f * 2 * pb / tot; pos[b + 2] -= dz * f * 2 * pb / tot;
      }
    }
    for (let i = 0; i <= nx; i++) for (let j = 1; j <= ny; j++) {
      const a = ((j - 1) * W + i) * 3, b = (j * W + i) * 3, R = this.vR[(j - 1) * W + i];
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
      const d = Math.hypot(dx, dy, dz) || 1e-6, k = R / d;
      pos[b] = pos[a] + dx * k; pos[b + 1] = pos[a + 1] + dy * k; pos[b + 2] = pos[a + 2] + dz * k;
    }
    // 4) collisions : vitrage derrière, estrade dessous, visiteur
    const px = feet && Math.abs(feet.x * side - 11.4) < 1.1 && feet.z > this.zmin && feet.z < this.zmax;
    for (let j = 1; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = (j * W + i) * 3;
      if (side * pos[k] > L.max) pos[k] = side * L.max;
      if (pos[k + 1] < HEM_Y) pos[k + 1] = HEM_Y;
      if (px && pos[k + 1] > feet.y && pos[k + 1] < feet.y + 1.9) {
        const dx = pos[k] - feet.x, dz = pos[k + 2] - feet.z, d = Math.hypot(dx, dz);
        if (d < PLAYER_R) { const s = (PLAYER_R - d) / (d || 1e-6); pos[k] += dx * s; pos[k + 2] += dz * s; if (side * pos[k] > L.max) pos[k] = side * L.max; }
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

function clothMaterial(L) {
  return new THREE.MeshStandardMaterial({
    color: L.color, roughness: L.sheer ? 0.55 : 0.92, metalness: 0, side: THREE.DoubleSide,
    transparent: !!L.sheer, opacity: L.sheer ? 0.84 : 1, depthWrite: !L.sheer,
  });
}

export function buildCurtains(ctx) {
  const group = new THREE.Group(); group.name = 'RIDEAUX_CODE';
  const mats = { panel: clothMaterial(LAYERS.panel), sheer: clothMaterial(LAYERS.sheer) };
  const cloths = [], doorCloths = [];
  let seed = 100;
  const add = (side, layer, zc, w, opts = {}) => {
    const c = new Cloth({ side, layer, zc, w, seed: seed++, mat: mats[layer], ...opts });
    group.add(c.mesh); cloths.push(c);
    if (opts.outer) doorCloths.push(c);
  };

  for (const side of [1, -1]) {
    // tringle en bambou sur toute la façade
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, HALL_L - 0.1, 10), new THREE.MeshStandardMaterial({ color: '#b58f52', roughness: 0.55 }));
    rod.rotation.x = Math.PI / 2; rod.position.set(side * 11.36, ROD_Y, 0); group.add(rod);

    // voilages : un par baie, deux pans devant la porte centrale (qui se rassemblent vers l'extérieur quand la porte s'ouvre)
    for (let i = 0; i < BAYS; i++) {
      const zc = -HALL_L / 2 + BAY * (i + 0.5);
      if (i === 2) { add(side, 'sheer', zc - 1.32, 2.3, { outer: -1 }); add(side, 'sheer', zc + 1.32, 2.3, { outer: +1 }); }
      else add(side, 'sheer', zc, BAY - 0.5);
    }
    // panneaux aubergine : un de 0,90 m à chaque poteau, 0,65 m aux deux bouts
    for (let i = 1; i < BAYS; i++) add(side, 'panel', -HALL_L / 2 + BAY * i, 0.9);
    for (const e of [-1, 1]) add(side, 'panel', e * (HALL_L / 2 - 0.325), 0.65);
  }
  ctx.scene.add(group);

  let acc = 0;
  ctx.ticks.push((dt, t) => {
    if (!group.visible) return;
    const feet = ctx.mode === 'visite' && ctx.visite ? ctx.visite.feet : null;
    // taux de rassemblement des pans de porte, selon l'ouverture réelle de la porte de leur façade
    for (const cl of doorCloths) {
      const door = ctx.portes?.doors.find((d) => d.def.id === (cl.side > 0 ? 'Est' : 'Ouest'));
      cl.c = 1 - 0.4 * (door ? door.a * door.a * (3 - 2 * door.a) : 0);
    }
    acc = Math.min(acc + dt, STEP * 2);
    while (acc >= STEP) { for (const cl of cloths) cl.step(t, feet); acc -= STEP; }
  });
  return group;
}
