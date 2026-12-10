// Révélation « dessin au crayon » : au lancement, le monde apparaît en croquis (papier, traits de crayon, hachures),
// puis les couleurs reviennent petit à petit, en une vague organique qui part du centre de l'écran.
// Deux passes : la scène est rendue dans une cible (couleur + profondeur), puis un shader plein écran en fait un croquis
// (arêtes détectées sur la profondeur et la luminance, hachures croisées selon l'ombre, grain du papier, tremblé de la main)
// et le mélange avec la couleur selon uReveal (0 = tout en crayon, 1 = tout en couleur).
// Une fois la révélation terminée, la passe est coupée : rendu direct, aucun coût.
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */`
precision highp float;
#include <common>
#include <packing>
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uRes; uniform float uReveal, uTime, uNear, uFar, uOrtho, uKeep;
varying vec2 vUv;

float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }

float dist(vec2 uv){
  float d = texture2D(tDepth, uv).x;
  float z = uOrtho > 0.5 ? orthographicDepthToViewZ(d, uNear, uFar) : perspectiveDepthToViewZ(d, uNear, uFar);
  return log(max(-z, 0.05) + 0.2);
}
vec3 display(vec3 lin){ gl_FragColor = vec4(lin, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  return gl_FragColor.rgb; }
float lumOf(vec3 c){ return pow(clamp(dot(c, vec3(0.299, 0.587, 0.114)) * 0.85, 0.0, 1.0), 0.45); }
float stripe(float s, float w){ float d = abs(fract(s) - 0.5) * 2.0; return 1.0 - smoothstep(w - 0.2, w + 0.2, d); }

void main(){
  vec2 px = 1.0 / uRes, P = vUv * uRes;
  float boil = floor(uTime * 6.0);                                         // le trait « bout » ~6 fois par seconde, comme à la main
  vec2 wob = (vec2(vnoise(P / 70.0 + boil * 1.7), vnoise(P / 70.0 + 31.0 + boil * 1.3)) - 0.5) * 3.2 * px;
  vec2 uv = vUv + wob;
  vec3 col = texture2D(tColor, vUv).rgb;
  float depth = texture2D(tDepth, vUv).x;
  bool sky = depth > 0.99995;

  // arêtes : profondeur + luminance (Sobel léger)
  vec2 o = px * 1.15;
  float dc = dist(uv), dN = dist(uv + vec2(0.0, o.y)), dS = dist(uv - vec2(0.0, o.y)), dE = dist(uv + vec2(o.x, 0.0)), dW = dist(uv - vec2(o.x, 0.0));
  float eD = smoothstep(0.10, 0.34, abs(dN - dS) + abs(dE - dW));
  float lc = lumOf(texture2D(tColor, uv).rgb), lN = lumOf(texture2D(tColor, uv + vec2(0.0, o.y)).rgb), lS = lumOf(texture2D(tColor, uv - vec2(0.0, o.y)).rgb),
        lE = lumOf(texture2D(tColor, uv + vec2(o.x, 0.0)).rgb), lW = lumOf(texture2D(tColor, uv - vec2(o.x, 0.0)).rgb);
  float eC = smoothstep(0.07, 0.30, abs(lN - lS) + abs(lE - lW));
  float edge = clamp(max(eD, eC * 0.75), 0.0, 1.0);

  float L = sky ? 1.0 : lumOf(col);
  float grain = fbm(P / 1.6), smudge = fbm(P / 38.0);

  // papier + lavis de graphite
  vec3 paper = vec3(0.953, 0.934, 0.890) * (0.955 + 0.06 * fbm(P / 3.0));
  vec3 graphite = vec3(0.145, 0.145, 0.165);
  vec3 sk = mix(paper, vec3(0.80, 0.79, 0.76), (1.0 - L) * 0.55 * (0.55 + 0.9 * smudge));

  // hachures croisées : plus c'est sombre, plus il y a de couches
  float hp = 0.0, ang = 0.7071, sp = 6.6;
  hp = max(hp, step(L, 0.66) * stripe(dot(P + wob * uRes, vec2(ang, ang)) / sp, 0.22));
  hp = max(hp, step(L, 0.46) * stripe(dot(P + wob * uRes, vec2(ang, -ang)) / sp, 0.22));
  hp = max(hp, step(L, 0.27) * stripe(dot(P, vec2(1.0, 0.0)) / (sp * 0.8) + 0.2 * vnoise(P / 20.0), 0.26));
  if (sky) hp = 0.0;
  sk = mix(sk, graphite, hp * (0.22 + 0.24 * grain));

  // contour au crayon : irrégulier, plus appuyé par endroits
  float press = 0.55 + 0.6 * fbm(P / 22.0 + boil * 0.3);
  float line = edge * clamp(press * (0.62 + 0.7 * grain), 0.0, 1.0);
  sk = mix(sk, graphite, line * 0.92);
  sk += (grain - 0.5) * 0.045;

  // couleur d'arrivée (affichage normal), avec un reste de trait de crayon par-dessus pour garder la main du dessinateur
  vec3 cd = display(col);
  cd = mix(cd, graphite, line * 0.5 * uKeep);

  // vague de révélation : part du centre de l'écran, bord irrégulier
  float asp = uRes.x / uRes.y;
  vec2 q = (vUv - vec2(0.5, 0.52)) * vec2(asp, 1.0);
  float wave = uReveal * 2.15 - length(q) - 0.42 * fbm(P / 130.0 + 3.0) - 0.10 * fbm(P / 14.0);
  float m = smoothstep(0.0, 0.30, wave);
  vec3 outc = mix(sk, cd, m);
  gl_FragColor = vec4(outc, 1.0);
}`;

export class Crayon {
  constructor(renderer) {
    this.r = renderer; this.active = false; this.t = 0; this.reveal = 0; this.hold = 1.0; this.dur = 11; this.rt = null;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uReveal: { value: 0 }, uTime: { value: 0 },
        uNear: { value: 0.1 }, uFar: { value: 1500 }, uOrtho: { value: 0 }, uKeep: { value: 1 } },
    }));
    this.quad.frustumCulled = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scn = new THREE.Scene(); this.scn.add(this.quad);
    // robustesse selon la carte graphique : on essaie d'abord (demi-flottant + 4× MSAA), puis sans MSAA, puis en 8 bits ;
    // si rien ne marche, ou si le shader ne compile pas, on retombe sur le rendu normal (jamais d'écran noir)
    this.level = 0; this.broken = false; this.checked = false;
    const prev = renderer.debug.onShaderError;
    renderer.debug.onShaderError = (...a) => { if (this.active) this.fallback('shader'); prev?.(...a); };
    this.resize();
  }

  fallback(why) { this.broken = true; this.active = false; this.reveal = 1; this.r.setRenderTarget(null); console.warn('[crayon] désactivé :', why); }

  resize(force = false) {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, s.x), h = Math.max(2, s.y);
    if (!force && this.rt && this.rt.width === w && this.rt.height === h) return;
    this.rt?.dispose(); this.rt?.depthTexture?.dispose();
    const opt = [{ type: THREE.HalfFloatType, samples: 4 }, { type: THREE.HalfFloatType, samples: 0 }, { type: THREE.UnsignedByteType, samples: 0 }][Math.min(this.level, 2)];
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...opt, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt.depthTexture = new THREE.DepthTexture(w, h); this.rt.depthTexture.type = THREE.UnsignedIntType;
    this.quad.material.uniforms.uRes.value.set(w, h);
    this.quad.material.uniforms.tColor.value = this.rt.texture; this.quad.material.uniforms.tDepth.value = this.rt.depthTexture;
    this.checked = false;
  }

  /** (re)lance le croquis qui reprend ses couleurs */
  start(hold = 1.0, dur = 11) { if (this.broken) return; this.hold = hold; this.dur = dur; this.t = 0; this.reveal = 0; this.active = true; this.resize(); }
  skip() { this.active = false; this.reveal = 1; }

  render(scene, cam, dt) {
    this.t += dt;
    const k = THREE.MathUtils.clamp((this.t - this.hold) / this.dur, 0, 1);
    this.reveal = k * k * (3 - 2 * k);
    if (k >= 1) { this.active = false; this.r.render(scene, cam); return; }   // terminé : rendu direct, sans surcoût
    this.resize();
    const u = this.quad.material.uniforms, r = this.r;
    u.uReveal.value = this.reveal; u.uTime.value = this.t; u.uNear.value = cam.near; u.uFar.value = cam.far; u.uOrtho.value = cam.isOrthographicCamera ? 1 : 0;
    try {
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
      if (!this.checked) {                                        // la cible est-elle complète sur cette machine ?
        const gl = r.getContext(), st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        if (st !== gl.FRAMEBUFFER_COMPLETE) {
          r.setRenderTarget(null);
          if (this.level < 2) { this.level++; this.resize(true); r.render(scene, cam); return; }
          this.fallback('cible de rendu incomplète'); r.render(scene, cam); return;
        }
        this.checked = true;
      }
      r.setRenderTarget(null); r.render(this.scn, this.cam);
    } catch (e) { this.fallback(e.message || e); r.render(scene, cam); }
  }
}
