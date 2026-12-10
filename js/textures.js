// Les deux textures « signature » de la salle, recalculées pixel par pixel d'après les nœuds de matière
// de Blender (carr_estrade_haut et fifalan_tresse) : mêmes formules, mêmes constantes, mêmes couleurs.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const lin2srgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- bruit de Perlin 3D + fBm ---------- */
function makeNoise(seed) {
  const r = rng(seed), p = new Uint8Array(512), base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  return (x, y, z) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u), lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u), lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  };
}
function fbm(noise, x, y, z, octaves, rough) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let i = 0; i < octaves; i++) { sum += amp * noise(x * f, y * f, z * f); norm += amp; amp *= rough; f *= 2; }
  return clamp01(0.5 + 0.5 * (sum / norm) * 1.6);          // ramené dans [0, 1] comme la sortie « Facteur » de Blender
}

function makeTexture(canvas, { srgb = true, flipY = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = flipY; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ================= CARRELAGE (carr_estrade_haut) =================
   Carreaux de 40 cm, joint de 4 mm brun foncé (0,369 0,309 0,262), couleur de chaque carreau =
   rampe beige pilotée par  0,75 × bandes diagonales distordues + 0,35 × bruit (échelle 9, 6 octaves),
   avec un décalage aléatoire par carreau (×53) : chaque carreau a ses propres veines de marbre.
   Le motif est un bloc de 5 × 5 carreaux (2 m) qui se répète sans raccord visible (les joints cachent les bords). */
export const TILE = 0.4, TILE_BLOCK = 5;
export function tileTexture() {
  const N = 1280, tiles = TILE_BLOCK, pxm = (TILE * tiles) / N;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const wnoise = makeNoise(13), nnoise = makeNoise(29), r = rng(42);
  const ramp = [[0, [0.784, 0.733, 0.678]], [0.45, [0.835, 0.788, 0.737]], [0.8, [0.922, 0.894, 0.855]]];
  const rampAt = (f) => {
    f = clamp01(f);
    for (let i = 0; i < ramp.length - 1; i++) {
      const [a, ca] = ramp[i], [b, cb] = ramp[i + 1];
      if (f <= b) { const t = smooth(0, 1, (f - a) / (b - a)); return ca.map((v, k) => v + (cb[k] - v) * t); }
    }
    return ramp[ramp.length - 1][1];
  };
  const grout = [0.369, 0.309, 0.262], half = 0.002, soft = 0.0007;
  for (let ti = 0; ti < tiles; ti++) for (let tj = 0; tj < tiles; tj++) {
    const off = r() * 53;                                     // « Brick Texture.001 × 53 » : décalage propre au carreau
    for (let py = 0; py < N / tiles; py++) for (let px = 0; px < N / tiles; px++) {
      const lx = (px + 0.5) * pxm, ly = (py + 0.5) * pxm;
      const u = lx + off, v = ly + 0.7 * off;
      // bandes diagonales (Wave Texture : échelle 1, distorsion 4,5, détail 2,5, rugosité 0,65)
      const dist = 4.5 * (fbm(wnoise, u, v, 0, 3, 0.65) * 2 - 1);
      const wave = 0.5 + 0.5 * Math.sin((u + v) * 10 + dist - Math.PI / 2);
      const noise = fbm(nnoise, u * 9, v * 9, 0, 6, 0.5);
      const col = rampAt(0.75 * wave + 0.35 * noise);
      // joint : distance au bord du carreau
      const e = Math.min(lx, ly, TILE - lx, TILE - ly);
      const m = smooth(half - soft, half + soft, e);
      const shade = 1 - 0.07 * (1 - smooth(half, half + 0.003, e));      // léger chanfrein sombre au bord
      const o = ((tj * (N / tiles) + py) * N + (ti * (N / tiles) + px)) * 4;
      for (let k = 0; k < 3; k++) d[o + k] = Math.round(255 * (grout[k] + (col[k] * shade - grout[k]) * m));
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return makeTexture(c);
}

/* ================= FIFALAN (fifalan_tresse) =================
   Texture en coordonnées UV : v croît du centre vers le bord de l'éventail.
   Trame de fibres : sin(251·v) et sin(520·u) ; bande bordeaux tressée entre v = 0,62 et 0,755, avec liseré presque noir ;
   bord extérieur brun foncé au-delà de v = 0,965. Les couleurs ci-dessous sont les valeurs linéaires des nœuds. */
export function fifalanTexture() {
  const W = 2048, H = 1024;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const C1a = [0.462, 0.246, 0.04], C1b = [0.723, 0.474, 0.133], C2a = [0.644, 0.413, 0.122], C2b = [0.863, 0.651, 0.27];
  const RIM = [0.209, 0.08, 0.014], ROPEa = [0.102, 0.01, 0.014], ROPEb = [0.462, 0.098, 0.042], EDGE = [0.042, 0.005, 0.007];
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H;                             // convention Blender (le GLB inverse V, texture non retournée)
    const A = 0.5 * (1 + Math.sin(251 * v));
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const B = 0.5 * (1 + Math.sin(520 * u)), f = 0.6 * A + 0.4 * B;
      let col = v > 0.76 ? mix(C2a, C2b, f) : mix(C1a, C1b, f);
      if (v > 0.965) col = RIM;
      if (v > 0.62 && v < 0.755) {                           // bande bordeaux
        col = (v < 0.634 || v > 0.741) ? EDGE : mix(ROPEa, ROPEb, 0.5 + 0.5 * Math.sin(700 * u + 95 * v));
      }
      const o = (y * W + x) * 4;
      d[o] = Math.round(255 * lin2srgb(col[0])); d[o + 1] = Math.round(255 * lin2srgb(col[1])); d[o + 2] = Math.round(255 * lin2srgb(col[2])); d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = makeTexture(c, { flipY: false }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
