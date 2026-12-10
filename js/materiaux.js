// Matières : le GLB exporte les couleurs de base, mais pas les shaders par nœuds de Blender
// (carrelage, pavés, argile, fifalan, terre). On les recrée ici avec des textures dessinées par le code.
import * as THREE from 'three';
import { tileTexture, fifalanTexture, TILE, TILE_BLOCK } from './textures.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function canvasTex(w, h, draw, { srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

function shade(hex, k) {
  const c = new THREE.Color(hex); c.multiplyScalar(k);
  return '#' + c.getHexString();
}

/* Pavé de la cour : damier rose / ocre, pavés de 30 cm (période 0,60 m) */
export function paverCheckerTexture() {
  return canvasTex(512, 512, (g, W, H) => {
    const r = rng(11), n = 2, s = W / n;
    g.fillStyle = '#51423b'; g.fillRect(0, 0, W, H);
    const cols = ['#B8644E', '#C8A472'];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = shade(cols[(i + j) % 2], 0.9 + r() * 0.16);
      g.fillRect(i * s + 4, j * s + 4, s - 8, s - 8);
      // relief « éventail » très léger
      const grd = g.createRadialGradient(i * s + s / 2, j * s + s * 0.9, 4, i * s + s / 2, j * s + s * 0.9, s * 0.8);
      grd.addColorStop(0, 'rgba(255,255,255,0.10)'); grd.addColorStop(1, 'rgba(0,0,0,0.10)');
      g.fillStyle = grd; g.fillRect(i * s + 4, j * s + 4, s - 8, s - 8);
      for (let q = 0; q < 260; q++) {
        g.fillStyle = `rgba(${r() < .5 ? '255,240,220' : '60,40,30'},${0.04 + r() * 0.07})`;
        g.fillRect(i * s + 5 + r() * (s - 10), j * s + 5 + r() * (s - 10), 1 + r() * 2, 1 + r() * 2);
      }
    }
  });
}

/* Pavé gris-beige des pentes (pavés de 20 cm, période 0,80 m) */
export function paverGreyTexture() {
  return canvasTex(512, 512, (g, W, H) => {
    const r = rng(23), n = 4, s = W / n;
    g.fillStyle = '#6d675d'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = shade('#bdb6a8', 0.9 + r() * 0.16);
      g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
      for (let q = 0; q < 70; q++) {
        g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '50,45,40'},${0.04 + r() * 0.06})`;
        g.fillRect(i * s + 4 + r() * (s - 8), j * s + 4 + r() * (s - 8), 1 + r() * 2, 1 + r() * 2);
      }
    }
  });
}

/* Terre battue brun-rouge (période 4 m) */
export function earthTexture() {
  return canvasTex(512, 512, (g, W, H) => {
    const r = rng(5);
    g.fillStyle = '#9b5a3c'; g.fillRect(0, 0, W, H);
    for (let q = 0; q < 700; q++) {
      const x = r() * W, y = r() * H, rad = 6 + r() * 34;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      const dark = r() < .5;
      grd.addColorStop(0, dark ? 'rgba(70,35,22,0.16)' : 'rgba(205,140,100,0.15)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let q = 0; q < 9000; q++) {
      g.fillStyle = `rgba(${r() < .5 ? '60,35,25' : '215,160,120'},${0.08 + r() * 0.16})`;
      g.fillRect(r() * W, r() * H, 1 + r() * 2.2, 1 + r() * 2.2);
    }
  });
}

/* Argile (Ji Daga, TabliCool) */
function clayTexture(base) {
  return canvasTex(256, 256, (g, W, H) => {
    const r = rng(77);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let q = 0; q < 160; q++) {
      const x = r() * W, y = r() * H, rad = 5 + r() * 26;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, r() < .5 ? 'rgba(60,25,10,0.18)' : 'rgba(255,200,150,0.14)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let q = 0; q < 2500; q++) {
      g.fillStyle = `rgba(${r() < .5 ? '60,30,15' : '240,190,140'},${0.05 + r() * 0.1})`;
      g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
    }
  });
}

/* Remplace la couleur d'un matériau par une texture échantillonnée en coordonnées MONDE
   (sol / pavé / carrelage : pas besoin de UV, le motif se raccorde d'un objet à l'autre). */
export function planar(mat, tex, period) {
  mat.map = null; mat.color.set(0xffffff);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPTex = { value: tex };
    sh.uniforms.uPInv = { value: 1 / period };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;\nvWN=normalize(mat3(modelMatrix)*objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;\nuniform sampler2D uPTex;\nuniform float uPInv;')
      .replace('#include <map_fragment>',
        'vec3 an=abs(normalize(vWN));\nvec2 puv=(an.y>0.7)?vWP.xz:((an.x>an.z)?vWP.zy:vWP.xy);\ndiffuseColor.rgb*=texture2D(uPTex,puv*uPInv).rgb;');
  };
  mat.customProgramCacheKey = () => 'planar:' + tex.uuid + ':' + period;
  mat.needsUpdate = true;
}

export function setupMaterials(root, renderer) {
  const tile = tileTexture(), checker = paverCheckerTexture(), grey = paverGreyTexture(), earth = earthTexture();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  [tile, checker, grey, earth].forEach((t) => (t.anisotropy = aniso));

  const mats = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m && mats.set(m.name, m));
  });
  const M = (n) => mats.get(n);
  const set = (n, f) => { const m = M(n); if (m) f(m); };

  // sols
  set('carr_estrade_haut', (m) => { planar(m, tile, TILE * TILE_BLOCK); m.roughness = 0.3; });
  set('carr_contremarche', (m) => { planar(m, tile, TILE * TILE_BLOCK); m.roughness = 0.3; });
  set('estrade', (m) => { planar(m, tile, TILE * TILE_BLOCK); m.roughness = 0.3; });
  set('pave_cour', (m) => { planar(m, checker, 0.6); m.roughness = 0.9; });
  set('pente_pave', (m) => { planar(m, grey, 0.8); m.roughness = 0.92; });
  set('terre_cour', (m) => { planar(m, earth, 4); m.roughness = 1; });
  set('sol_ext', (m) => { m.color.set('#a8855c'); });

  // argile
  set('jd_argile', (m) => { m.map = clayTexture('#C4693F'); m.roughness = 0.72; });
  set('jd_socle', (m) => { m.map = clayTexture('#A8431F'); m.roughness = 0.88; });
  set('tabli_argile', (m) => { m.map = clayTexture('#A85B34'); m.roughness = 0.85; });
  set('tabli_couvercle', (m) => { m.color.set('#7a4a30'); });

  // plafond / toit
  set('fifalan_tresse', (m) => { m.map = fifalanTexture(); m.color.set(0xffffff); m.roughness = 0.85; });
  set('toit_tole', (m) => { m.color.set('#b6bcc0'); m.metalness = 0.45; });
  set('Material_0.001', (m) => { m.metalness = 0; });
  set('', (m) => { m.metalness = 0; });

  // lumière / écrans
  set('lampe_froide', (m) => { m.emissive.set('#eaf4ff'); m.emissiveIntensity = 2.6; });
  set('ventil_lumiere', (m) => { m.emissiveIntensity = 1.2; });
  set('ecran_led', (m) => { m.emissiveMap = m.map; m.emissive.set('#ffffff'); m.emissiveIntensity = 0.9; });

  // verre : on ne masque jamais ce qu'il y a derrière (rideaux)
  ['verre', 'cabine_verre'].forEach((n) => set(n, (m) => { m.transparent = true; m.depthWrite = false; }));

  mats.forEach((m) => { m.envMapIntensity = 0.45; });
}
