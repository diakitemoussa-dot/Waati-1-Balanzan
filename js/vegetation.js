// Arbres : les 4 modèles téléchargés (assets/arbres/*.glb) sont plantés aux repères « arbre geant » de Blender.
// Aucun de ces modèles n'a d'animation : le mouvement est calculé dans le shader de sommets (vent fluide) :
//  - le tronc et la ramure fléchissent selon la hauteur² (rien en bas, le plus en haut), avec rafales lentes ;
//  - le feuillage frémit en plus, à plus haute fréquence ; chaque arbre a sa phase, donc ils ne bougent pas en bloc.
// Si un modèle ne se charge pas, on retombe sur les palmiers générés en code (vegetation_proc.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildProceduralVegetation } from './vegetation_proc.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// espèces : un fichier peut donner plusieurs arbres (split = un arbre par enfant du nœud racine)
const FILES = [
  { f: 'tree_low_poly_lowpoly', split: true, kind: 'feuillu', hMul: 0.78, leaf: 0.5 },
  { f: 'palm_tree_realistic', kind: 'palme', hMul: 0.7, leaf: 0.55 },
  { f: 'tropical_palm_tree', kind: 'palme', hMul: 0.72, leaf: 0.55 },
  { f: 'coconut_palm', kind: 'palme', hMul: 0.7, leaf: 0.55 },
  // « le grand arbre » : un fromager (Ceiba pentandra) compressé au maximum (meshopt + WebP, ~2 Mo au lieu de 169 Mo), un seul exemplaire
  { f: 'ceiba_pentandra', kind: 'geant', hMul: 1, leaf: 0.55, amp: 0.4, alpha: 0.15 },
];
const WIND = new THREE.Vector2(0.86, 0.5);       // direction du vent dans le monde (x, z)

function windify(mat, uniforms, leafStart, amp = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uWind = uniforms.uWind; sh.uniforms.uLeaf = { value: leafStart }; sh.uniforms.uAmp = { value: amp };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uWind;\nuniform float uLeaf;\nuniform float uAmp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 ax = instanceMatrix[0].xyz; float isc = max(length(ax), 1e-4);
  float yc = ax.x / isc, ys = -ax.z / isc;                       // yaw de l'instance, pour garder un vent cohérent dans le monde
  vec2 wl = vec2(yc * uWind.x - ys * uWind.y, ys * uWind.x + yc * uWind.y);
  float ph = instanceMatrix[3].x * 0.173 + instanceMatrix[3].z * 0.231;
  float hh = clamp(position.y, 0.0, 1.0);
  float gust = 0.55 + 0.3 * sin(uTime * 0.41 + ph) + 0.15 * sin(uTime * 0.97 + ph * 1.9);
  float sway = (0.020 + 0.034 * gust) * hh * hh * uAmp;                  // fléchissement (fraction de la hauteur)
  float osc = sin(uTime * (0.9 + 0.25 * gust) + ph * 2.3 + hh * 1.6);
  float lf = smoothstep(uLeaf, 1.0, hh) * (0.3 + gust) * mix(1.0, uAmp, 0.5);          // frémissement du feuillage
  float fl = sin(uTime * 2.6 + ph + position.x * 17.0 + position.z * 13.0 + position.y * 9.0);
  float fl2 = sin(uTime * 3.7 + ph * 1.7 + position.z * 21.0 - position.x * 11.0);
  transformed.x += wl.x * sway * (0.8 + 0.4 * osc) + 0.0075 * lf * fl;
  transformed.z += wl.y * sway * (0.8 + 0.4 * osc) + 0.0075 * lf * fl2;
  transformed.y += 0.004 * lf * fl * fl2 - 0.5 * sway * sway * 4.0;
#endif`);
  };
  mat.customProgramCacheKey = () => 'arbre-vent' + amp;
}

/* les modèles compressés (KHR_mesh_quantization) ont des attributs entiers normalisés : on les repasse en flottants avant tout calcul */
function toFloat(geo) {
  for (const name of ['position', 'normal', 'uv']) {
    const a = geo.attributes[name]; if (!a || a.array instanceof Float32Array) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = [a.getX, a.getY, a.getZ, a.getW][k].call(a, i);
    geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return geo;
}

/* découpe un GLB en variantes : géométries normalisées à 1 m de haut, pied au centre du tronc, à l'origine */
function variantsFrom(gltf, spec) {
  gltf.scene.updateMatrixWorld(true);
  const groups = [];
  if (spec.split) {
    let root = gltf.scene; while (root.children.length === 1) root = root.children[0];
    root.children.forEach((ch) => groups.push(ch));
  } else groups.push(gltf.scene);
  return groups.map((g) => {
    const parts = [];
    g.traverse((o) => { if (o.isMesh) parts.push(o); });
    const box = new THREE.Box3();
    const baked = parts.map((m) => {
      const geo = toFloat(m.geometry.clone()).applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox(); box.union(geo.boundingBox);
      return { geo, mat: m.material };
    });
    const h = box.max.y - box.min.y, lowY = box.min.y + h * 0.04;
    let sx = 0, sz = 0, n = 0;
    baked.forEach(({ geo }) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < lowY) { sx += p.getX(i); sz += p.getZ(i); n++; } });
    const cx = n ? sx / n : (box.min.x + box.max.x) / 2, cz = n ? sz / n : (box.min.z + box.max.z) / 2;
    const k = 1 / h;
    baked.forEach(({ geo }) => { geo.translate(-cx, -box.min.y, -cz); geo.scale(k, k, k); geo.computeBoundingSphere(); });
    return { baked, width: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * k, spec };
  });
}

export async function buildVegetation(ctx, empties, trees) {
  try { return await buildFromModels(ctx, empties, trees); }
  catch (e) { console.warn('Arbres : repli sur les palmiers générés en code', e); return buildProceduralVegetation(ctx, empties); }
}

async function buildFromModels(ctx, empties, trees) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltfs = await Promise.all(FILES.map((s) => loader.loadAsync(`./assets/arbres/${s.f}.glb?v=3`)));
  const variants = gltfs.flatMap((g, i) => variantsFrom(g, FILES[i]));
  const uniforms = { uTime: { value: 0 }, uWind: { value: WIND.clone().normalize() } };
  ctx.ticks.push((dt, t) => { uniforms.uTime.value = t; });

  // matières : découpe alpha nette (pas de tri de transparence sur des instances), éclairage de jour, vent dans le shader
  const prepared = new Map();
  const prep = (m, spec) => {
    if (prepared.has(m)) return prepared.get(m);
    const c = m.clone();
    if (c.alphaMode === 'BLEND' || c.transparent) { c.transparent = false; c.alphaTest = spec.alpha ?? 0.4; c.depthWrite = true; }
    if (c.alphaTest > 0) c.alphaTest = Math.max(c.alphaTest, spec.alpha ?? 0.4);
    c.side = THREE.DoubleSide;
    if (c.emissiveMap) { c.emissiveIntensity = 0.3; c.emissive.set(0x5a7a45); }
    if ('clearcoat' in c) c.clearcoat = 0;
    if ('specularIntensity' in c) c.specularIntensity = 0.25;
    c.roughness = Math.max(c.roughness ?? 0.8, 0.7); c.metalness = 0; c.envMapIntensity = 0.5;
    windify(c, uniforms, spec.leaf, spec.amp ?? 1);
    prepared.set(m, c); return c;
  };

  // répartition : une espèce « au hasard » par repère, mais jamais deux fois la même d'affilée dans la liste
  const r = rng(2026), picks = [];
  const order = variants.map((v, i) => (v.spec.kind === 'geant' ? -1 : i)).filter((i) => i >= 0);   // le grand arbre n'entre pas dans la répartition au hasard
  const list = trees && trees.length ? trees : empties.map((e) => { const wp = new THREE.Vector3(); e.getWorldPosition(wp); return { x: wp.x, y: wp.y, z: wp.z, hauteur: e.userData?.hauteur_m ?? e.scale.y * 2, diametre: e.userData?.diametre_m ?? e.scale.x * 2 }; });
  const geants = variants.map((v, i) => (v.spec.kind === 'geant' ? i : -1)).filter((i) => i >= 0);
  list.forEach((e, i) => {
    if (e.grand) {                                                  // « le grand arbre » : un seul gros arbre, à la taille exacte du repère
      const vi = geants[0], v = variants[vi], H = e.hauteur;
      picks.push({ vi, x: e.x, y: e.y, z: e.z, H, sw: e.diametre / (v.width * H), yaw: 0.6, grand: true });
      return;
    }
    const vi = order[(i * 3 + Math.floor(r() * 2)) % order.length];
    const v = variants[vi];
    const H = THREE.MathUtils.clamp(e.hauteur * v.spec.hMul, 10, 21);
    picks.push({ vi, x: e.x, y: e.y, z: e.z, H, sw: 0.88 + r() * 0.28, yaw: r() * Math.PI * 2 });
  });

  const group = new THREE.Group(); group.name = 'VEGETATION_CODE';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  variants.forEach((v, vi) => {
    const mine = picks.filter((pk) => pk.vi === vi);
    if (!mine.length) return;
    v.baked.forEach(({ geo, mat }) => {
      const im = new THREE.InstancedMesh(geo, prep(mat, v.spec), mine.length);
      mine.forEach((pk, i) => {
        q.setFromAxisAngle(up, pk.yaw);
        m4.compose(p.set(pk.x, pk.y, pk.z), q, s.set(pk.H * pk.sw, pk.H, pk.H * pk.sw)); im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      group.add(im);
    });
  });
  ctx.scene.add(group);
  return { group, palms: picks };
}
