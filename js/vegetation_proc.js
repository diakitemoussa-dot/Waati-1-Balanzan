// Palmiers générés en code, plantés aux repères (empties) « arbre geant » exportés de Blender.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* Palme : nervure centrale + folioles, dessinée dans un canvas (alpha) */
function frondTexture() {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
  const r = rng(3);
  // v = 0 au pied de la palme (bas du canvas), 1 à la pointe (haut)
  g.strokeStyle = '#2d4a22'; g.lineWidth = 5; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, 6); g.stroke();
  for (let i = 0; i < 70; i++) {
    const t = i / 70, y = H - 18 - t * (H - 30);
    const len = (W / 2 - 4) * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.92)) * (0.55 + 0.45 * Math.min(1, t * 3));
    for (const s of [-1, 1]) {
      const droop = 14 + r() * 8;
      g.fillStyle = `hsl(${88 + r() * 18}, ${34 + r() * 10}%, ${26 + r() * 10}%)`;
      g.beginPath();
      g.moveTo(W / 2, y);
      g.quadraticCurveTo(W / 2 + s * len * 0.55, y - 4, W / 2 + s * len, y + droop);
      g.quadraticCurveTo(W / 2 + s * len * 0.55, y + 3, W / 2, y + 5);
      g.closePath(); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function barkTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d'); const r = rng(9);
  g.fillStyle = '#8a7358'; g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 9 + r() * 5) { g.fillStyle = `rgba(50,35,20,${0.25 + r() * 0.25})`; g.fillRect(0, y, 128, 2 + r() * 2); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${r() < .5 ? '40,28,16' : '190,165,130'},${0.08 + r() * 0.12})`; g.fillRect(r() * 128, r() * 256, 1 + r() * 3, 2 + r() * 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* Une palme en arc : bande de 1 unité de long le long de +X, qui s'incurve vers le bas */
function frondGeometry() {
  const seg = 12, pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, x = t, y = 0.55 * t - 0.95 * t * t, wHalf = 0.34 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) + 0.02;
    pos.push(x, y, -wHalf, x, y, wHalf);
    uv.push(0, t, 1, t);
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildProceduralVegetation(ctx, empties) {
  const group = new THREE.Group(); group.name = 'VEGETATION_CODE';
  const r = rng(2026);
  const palms = [];
  for (const e of empties) {
    const wp = new THREE.Vector3(); e.getWorldPosition(wp);
    const hBlender = e.userData?.hauteur_m ?? e.scale.y * 2;
    const H = THREE.MathUtils.clamp(hBlender * 0.85, 9, 21);        // hauteur du tronc
    palms.push({ x: wp.x, y: wp.y, z: wp.z, H, lean: (r() - 0.5) * 0.12, fr: 3.4 + H * 0.12 + r() * 0.8, seed: r() * 1000 });
  }

  // --- troncs : un tronc unitaire (cône légèrement courbe) instancié et mis à l'échelle
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 1, 12, 10, true);
  const tp = trunkGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) { const y = tp.getY(i) + 0.5; tp.setX(i, tp.getX(i) + 0.08 * Math.sin(y * 3.14)); }
  trunkGeo.translate(0, 0.5, 0); trunkGeo.computeVertexNormals();
  const barkTex = barkTexture();
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: '#a58f70', roughness: 0.95 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palms.length);
  trunks.castShadow = true; trunks.receiveShadow = true;

  // --- palmes : 17 par palmier, instanciées
  const NF = 17;
  const frondMat = new THREE.MeshStandardMaterial({ map: frondTexture(), color: '#ffffff', alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  const uTime = { value: 0 };
  ctx.ticks.push((dt, t) => { uTime.value = t; });
  frondMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*0.37+instanceMatrix[3].z*0.51;\ntransformed.y+=sin(uTime*1.25+ph+position.x*2.2)*0.07*position.x*position.x;\ntransformed.z+=sin(uTime*0.9+ph*1.3+position.x*1.7)*0.05*position.x;');
  };
  frondMat.customProgramCacheKey = () => 'palme';
  const fronds = new THREE.InstancedMesh(frondGeometry(), frondMat, palms.length * NF);
  fronds.castShadow = true; fronds.frustumCulled = false;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const eul = new THREE.Euler();
  palms.forEach((pm, i) => {
    q.setFromEuler(eul.set(pm.lean, 0, pm.lean * 0.7));
    m4.compose(p.set(pm.x, pm.y, pm.z), q, s.set(1, pm.H, 1)); trunks.setMatrixAt(i, m4);
    const top = new THREE.Vector3(pm.x + Math.sin(pm.lean * 0.7) * pm.H * 0.5, pm.y + pm.H * 0.985, pm.z + Math.sin(pm.lean) * pm.H * 0.5);
    for (let k = 0; k < NF; k++) {
      const yaw = (k / NF) * Math.PI * 2 + pm.seed + (k % 2) * 0.18;
      const ring = k % 3;                                           // 3 couronnes : dressées, étalées, retombantes
      const pitch = [0.55, 0.15, -0.3][ring] + (r() - 0.5) * 0.18;
      const len = pm.fr * (0.8 + r() * 0.4) * [0.8, 1, 1][ring];
      q.setFromEuler(eul.set(0, yaw, pitch, 'YZX'));
      m4.compose(top, q, s.set(len, len, len * 0.9)); fronds.setMatrixAt(i * NF + k, m4);
      fronds.setColorAt(i * NF + k, col.setHSL(0.27 + r() * 0.05, 0.45, 0.75 + r() * 0.25));
    }
  });
  trunks.instanceMatrix.needsUpdate = true; fronds.instanceMatrix.needsUpdate = true;
  if (fronds.instanceColor) fronds.instanceColor.needsUpdate = true;
  group.add(trunks, fronds);
  ctx.scene.add(group);
  return { group, palms };
}
