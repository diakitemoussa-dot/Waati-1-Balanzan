import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setupMaterials } from './materiaux.js';
import { setupDoors } from './portes.js';
import { buildCurtains } from './rideaux.js';
import { buildVegetation } from './vegetation.js';
import { buildJardin } from './jardin.js';
import { buildNature, R_LIMIT, FOG_VISITE, FOG_VUE } from './nature.js?v=4';
import { setupFans, setupLights } from './ventilos.js';
import { Visite } from './visite.js';
import { Plan } from './plan.js';
import { UI } from './ui.js';
import { Cotes } from './cotes.js?v=5';
import { Crayon } from './crayon.js?v=4';
import { Vol } from './vol.js?v=2';
import { Mobile, isTouch } from './mobile.js?v=3';

const MODEL = './assets/pyramide.glb?v=1';
const $ = (s) => document.querySelector(s);

/* ---------- classement des maillages par nom (chemin complet des parents) ---------- */
const RE = {
  roof: /(^|\s)(Toit_|Bardage_)/,
  hutRoof: /(^|\s)Hut_\d_toit/,
  ceil: /(^|\s)(Plafond_|Fifalan_|Ventilateur_)/,
  floor: /(^|\s)(Sol_salle|Estrade|Scene_Sud_haut|Escalier|Marche|Rampe|Terre_|Pave_cour|Pente_|Soubassement|Hut_\d_(sol|socle|marches)|Piece_nord_carrelage|Piece_nord001|Perron(?!_garde))/,
  nonSolid: /(vitrage|battant|poignees|Porte_|Rideau|Toit_|Bardage|Plafond|Fifalan|Ventilateur|Fond_drap|Fond_tringle|Terre_|Pave_cour|Pente_|Sol_salle|Estrade|Marche|Escalier|Rampe|Soubassement|Scene_Sud_haut|Piece_nord_carrelage|Hut_\d_(sol|marches)|Perso_|arbre|Plot_|Linteau|jardin)/,
  noShadow: /(vitrage|Perso_|Fifalan|Plafond_spots)/,
};

const ctx = {
  THREE, canvas: $('#c'), ticks: [], mode: null, flags: { roof: true, curtains: true, fans: true, lights: true, trees: true },
  floors: [], solids: [], groups: { roof: [], hutRoof: [], ceil: [] }, huts: [],
};

/* ---------- rendu ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: ctx.canvas, antialias: true, powerPreference: 'high-performance' });
const TOUCH = isTouch();                                    // écran tactile : interface mobile (joystick) et rendu allégé
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.4 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
ctx.renderer = renderer;
ctx.crayon = new Crayon(renderer);    // révélation « dessin au crayon » au lancement (voir crayon.js)

const scene = new THREE.Scene(); ctx.scene = scene;
scene.fog = new THREE.Fog('#d6e0e6', 220, 900);

function skyTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#6f9bd0'); grd.addColorStop(0.42, '#bcd3e6'); grd.addColorStop(0.5, '#e2e6e4'); grd.addColorStop(0.5001, '#b7a68c'); grd.addColorStop(1, '#9d8a6c');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
scene.background = skyTexture(); ctx.skyDay = scene.background;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#a58b66', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.96; ground.receiveShadow = true; scene.add(ground);   // -0,96 m : l'ancien niveau de Terre_autour (le grand sol le remplace)

scene.add(new THREE.HemisphereLight('#cfe2ff', '#8a6f55', 0.4));
const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
sun.position.set(40, 80, 35); sun.target.position.set(-10, 0, 0);
sun.castShadow = true; sun.shadow.mapSize.set(TOUCH ? 2048 : 4096, TOUCH ? 2048 : 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 5, far: 260 });
scene.add(sun, sun.target);

/* ---------- caméras ---------- */
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1500); ctx.camera = camera;
camera.position.set(34, 46, 66);
const orbit = new OrbitControls(camera, ctx.canvas);
orbit.target.set(-12, 1, 0); orbit.enableDamping = true; orbit.maxPolarAngle = 1.52; orbit.minDistance = 4; orbit.maxDistance = 115;
orbit.enabled = false; ctx.orbit = orbit;
/* entrée en vue orbitale : la caméra s'approche en tournant lentement autour du modèle, jusqu'à la première action du joueur */
const intro = { on: false, t: 0, d0: 0, d1: 0 };
orbit.autoRotateSpeed = 1.3;
orbit.addEventListener('start', () => { orbit.autoRotate = false; intro.on = false; });
ctx.vol = new Vol(ctx, { setActive: (c) => (activeCam = c), applyMode: (m, arrived) => applyMode(m, arrived), applyLook: () => applyLook(), stopIntro: () => { intro.on = false; orbit.autoRotate = false; } });   // vols de caméra (vol.js)
function startIntro() {
  const off = camera.position.clone().sub(orbit.target); intro.d1 = off.length(); intro.d0 = intro.d1 * 1.12; intro.t = 0; intro.on = true;
  off.setLength(intro.d0); camera.position.copy(orbit.target).add(off); orbit.autoRotate = true; orbit.update();
}
let activeCam = camera;

/* ---------- chargement ---------- */
const barEl = $('#loader-bar'), pctEl = $('#loader-pct'), msgEl = $('#loader-msg');
function progress(p, msg) { barEl.style.width = (p * 100).toFixed(0) + '%'; pctEl.textContent = (p * 100).toFixed(0) + ' %'; if (msg) msgEl.textContent = msg; }
function fail(e) { console.error(e); const el = $('#err'); el.hidden = false; el.textContent = 'Erreur : ' + (e?.message || e); msgEl.textContent = 'Le chargement a échoué.'; }

new GLTFLoader().load(MODEL, onLoaded, (x) => progress(Math.min(0.92, (x.total ? x.loaded / x.total : x.loaded / 21.8e6) * 0.92), 'Chargement du modèle 3D…'), fail);

async function onLoaded(gltf) {
  try {
    progress(0.94, 'Préparation de la salle…');
    const root = gltf.scene; ctx.root = root; scene.add(root);
    // données venues de Blender (arbres, jardin, objets déplacés) : relues à chaque export, sans toucher au GLB
    const donnees = await fetch('./assets/donnees.json').then((r) => r.json()).catch(() => ({ spots: [] }));
    const clean = (n) => n.replace(/\s/g, '_').replace(/[\[\].:/]/g, '');
    const node = (n) => { let f = null; root.traverse((o) => { if (!f && o.name === clean(n)) f = o; }); return f; };
    for (const [nom, d] of Object.entries(donnees.deplacements || {})) { const o = node(nom); if (o) o.position.set(d.x, d.y, d.z); }
    const oldGarden = node('jardin '); if (oldGarden && donnees.jardin) oldGarden.visible = false;   // remplacé par le jardin généré en code
    root.updateMatrixWorld(true);
    setupMaterials(root, renderer);

    const empties = [];
    root.traverse((o) => {
      if (/^arbre_geant/.test(o.name)) empties.push(o);
      if (!o.isMesh) return;
      let path = ''; for (let p = o; p && p !== root; p = p.parent) path += p.name + ' ';
      o.userData.p = path;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const transp = mats.some((m) => m.transparent);
      o.castShadow = !transp && !RE.noShadow.test(path); o.receiveShadow = true;
      if (RE.roof.test(path)) ctx.groups.roof.push(o);
      if (RE.hutRoof.test(path)) ctx.groups.hutRoof.push(o);
      if (RE.ceil.test(path)) ctx.groups.ceil.push(o);
      if (RE.floor.test(path)) ctx.floors.push(o);
      if (!RE.nonSolid.test(path) || /Piece_nord001/.test(path)) ctx.solids.push(o);
    });
    // « Terre_autour » (dalle de 192 x 248 m) est retirée : masquée et non praticable ; le grand sol ci-dessus prend sa place.
    // (Elle reste dans la boîte englobante, donc ctx.centre — le centre du modèle — ne bouge pas.)
    { const ta = root.getObjectByName('Terre_autour'); if (ta) { ta.visible = false; ctx.floors = ctx.floors.filter((o) => o !== ta); } ctx.floors.push(ground); }
    ctx.groups.fans = []; root.traverse((o) => { if (/^Ventilateur_\d+$/.test(o.name)) ctx.groups.fans.push(o); });

    progress(0.96, 'Rideaux, palmiers, ventilateurs…');
    ctx.curtains = buildCurtains(ctx);
    ctx.vegetation = await buildVegetation(ctx, empties, donnees.arbres);
    ctx.garden = buildJardin(ctx, donnees.jardin); ctx.floors.push(...ctx.garden.floors);
    const bb = new THREE.Box3().setFromObject(root); ctx.centre = bb.getCenter(new THREE.Vector3()); ctx.rayon = R_LIMIT;   // centre du modèle : rayon maximal de la caméra
    ctx.nature = buildNature(ctx, ctx.centre);
    ctx.fans = setupFans(ctx);
    ctx.portes = setupDoors(ctx);
    ctx.lights = setupLights(ctx, donnees.spots);

    // repères pour le plan et la mini-carte
    const box = new THREE.Box3(), cen = (n) => { const o = root.getObjectByName(n); if (!o) return null; box.setFromObject(o); return box.getCenter(new THREE.Vector3()); };
    ctx.huts = ['Hut_1_socle', 'Hut_2_socle', 'Hut_3_socle'].map(cen).filter(Boolean).map((c) => [c.x, c.z]);
    const L = (text, name, dx, dz, look, cls) => { const c = cen(name); return c && { text, cls, at: [c.x, c.z], stand: [c.x + dx, c.z + dz], look: [c.x + look[0], c.z + look[1]] }; };
    const labels = [
      { text: 'Grande Salle', cls: 'big', at: [0, -2], stand: [0, -9], look: [0, 13] },
      { text: 'Scène · Fond LED', cls: '', at: [0, 11.8], stand: [0, 5.5], look: [0, 13] },
      L('Ji Daga', 'S2_jarre', 3.6, 0, [-3.6, 0]),
      L('TabliCool 1.0', 'S2_tablicool_1', 3.4, 0, [-3.4, 0]),
      L('TabliCool 2.0', 'S2_tablicool_2', 3.4, 0, [-3.4, 0]),
      L('Portraits & bambous', 'S3_bambous', -3.6, 0, [3.6, 0]),
      L('Cabine technique', 'Cabine_technique_cadre', 0, 3.5, [0, -3.5], 'sm'),
      L('Pièce annexe', 'Piece_nord_carrelage', 0, 8, [0, -3.2], 'sm'),
      L('Hut 1', 'Hut_1_socle', 7, 0, [-7, 0]),
      L('Hut 2', 'Hut_2_socle', 7, 0, [-7, 0]),
      L('Hut 3', 'Hut_3_socle', 7, 0, [-7, 0]),
      { text: 'Jardin', cls: 'big', at: [4, -64], stand: [4, -59.5], look: [4, -72] },
      { text: 'Cour pavée', cls: 'big', at: [-28, 15], stand: [-16.5, 8], look: [-40, 8] },
      { text: 'Entrée nord', cls: 'sm', at: [5.5, -11], stand: [0, -9.5], look: [0, -13] },
    ].filter(Boolean);
    ctx.plan = new Plan(ctx, labels);
    ctx.visite = new Visite(ctx);
    ctx.ui = new UI(ctx);
    if (TOUCH) ctx.mobile = new Mobile(ctx);
    ctx.cotes = new Cotes(ctx);

    renderer.shadowMap.needsUpdate = true;
    progress(1, 'Prêt');
    $('#top').hidden = false;
    setMode(new URLSearchParams(location.search).get('mode') || 'orbit');
    const q = new URLSearchParams(location.search);
    if (q.get('at')) { const [x, z, lx, lz] = q.get('at').split(',').map(Number); setMode('visite'); ctx.visite.teleport(x, z, lx, lz); }
    if (ctx.mode === 'orbit' && !q.get('at') && !q.has('noturn')) startIntro();   // ?noturn coupe la rotation d'entrée
    setTimeout(() => $('#loader').classList.add('done'), 50);
    ctx.ready = true; window.__pyramide = ctx;
    if (!new URLSearchParams(location.search).has('nocrayon')) ctx.crayon.start(1.65, 9.0);   // le croquis est déjà là quand l'écran de chargement s'efface (~0,65 s), puis 1 s de crayon pur et 9 s de retour des couleurs ; ?nocrayon pour couper l'effet
  } catch (e) { fail(e); }
}

/* ---------- modes ---------- */
function applyVisibility() {
  const plan = ctx.mode === 'plan', f = ctx.flags;
  const roof = f.roof && !plan;
  ctx.groups.roof.forEach((o) => (o.visible = roof));
  ctx.groups.hutRoof.forEach((o) => (o.visible = !plan));
  ctx.groups.ceil.forEach((o) => (o.visible = roof));          // plafond, fifalan et ventilos suivent le toit
  if (ctx.curtains) ctx.curtains.visible = f.curtains;
  if (ctx.vegetation) ctx.vegetation.group.visible = f.trees && !plan;
  if (ctx.garden) ctx.garden.group.visible = f.trees;
  if (ctx.nature) ctx.nature.group.visible = !plan;
  ctx.fans?.set(f.fans); ctx.lights?.set(f.lights);
  renderer.shadowMap.needsUpdate = true;
}
function setFlag(k, v) { ctx.flags[k] = v; applyVisibility(); }
function applyLook() {                                    // ciel, brouillard et sol selon le mode
  const m = ctx.mode; if (!m) return;
  const F = m === 'visite' ? FOG_VISITE : FOG_VUE; scene.fog.color.set(F.color); scene.fog.near = F.near; scene.fog.far = F.far;
  scene.background = m === 'visite' && ctx.skyDusk ? ctx.skyDusk : ctx.skyDay; ground.material.color.set(m === 'visite' ? '#3d3b24' : '#a58b66');   // mode visite : brouillard vert, vue limitée
}
/* changement de mode instantané ; `arrived` = la caméra est déjà à sa place (fin d'un vol) */
function applyMode(m, arrived = false) {
  ctx.plan?.disable(); orbit.enabled = false; orbit.autoRotate = false; intro.on = false; ctx.visite?.disable();
  ctx.mode = m;
  applyLook();
  if (m === 'plan') { ctx.plan.enable(); activeCam = ctx.plan.cam; }
  else if (m === 'orbit') {
    activeCam = camera; camera.fov = 50; camera.near = 0.5; camera.updateProjectionMatrix(); orbit.enabled = true;
    if (!arrived && camera.position.y < 6) camera.position.set(34, 46, 66);
    orbit.update();
  } else { activeCam = camera; ctx.visite.enable(); }
  applyVisibility(); ctx.ui.setMode(m); ctx.cotes?.onMode();
}
/* changement de mode avec vol de caméra : `opts.to` = station où se poser en visite */
function setMode(m, opts = {}) {
  if (!['plan', 'orbit', 'visite'].includes(m)) m = 'orbit';
  ctx.vol.end();                                                       // un vol en cours saute à son arrivée
  if (m === ctx.mode && !opts.to) return;
  if (!ctx.mode || !ctx.ready || !ctx.vol.go(m, opts.to)) {            // instantané : démarrage, ?noflight
    applyMode(m); if (opts.to) ctx.visite.teleport(opts.to.stand[0], opts.to.stand[1], opts.to.look[0], opts.to.look[1]);
  }
}
function goTo(l) { setMode('visite', { to: l }); }
addEventListener('keydown', (e) => { if (ctx.vol.active && !e.repeat) ctx.vol.end(); });
ctx.canvas.addEventListener('pointerdown', () => ctx.vol.end());   // un clic ou une touche saute à l'arrivée du vol
Object.assign(ctx, { setMode, setFlag, goTo, applyLook, applyVisibility });
Object.defineProperty(ctx, 'activeCam', { get: () => activeCam });

/* ---------- boucle ---------- */
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  if (!ctx.ready) return;
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  for (const f of ctx.ticks) f(dt, t);
  ctx.vol.update(dt);
  if (ctx.vol.active) { /* la caméra est pilotée par le vol */ } else {
  if (ctx.mode === 'orbit' && ctx.centre) { const d = camera.position.distanceTo(ctx.centre); if (d > ctx.rayon) { camera.position.sub(ctx.centre).multiplyScalar(ctx.rayon / d).add(ctx.centre); orbit.update(); } }
  if (intro.on && ctx.mode === 'orbit') {                                      // approche douce pendant l'entrée
    intro.t += dt; const k = Math.min(1, intro.t / 8), e = 1 - Math.pow(1 - k, 3);
    const off = camera.position.clone().sub(orbit.target).setLength(intro.d0 + (intro.d1 - intro.d0) * e);
    camera.position.copy(orbit.target).add(off);
    if (k >= 1) intro.on = false;
  }
  if (ctx.mode === 'visite') ctx.visite.update(dt); else if (ctx.mode === 'orbit') orbit.update(); else ctx.plan.update();
  }
  ctx.ui.update();
  ctx.cotes?.update();
  if (ctx.crayon.active) ctx.crayon.render(scene, activeCam, dt); else renderer.render(scene, activeCam);
});

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  ctx.plan?.resize(); ctx.crayon.resize();
});
renderer.setSize(innerWidth, innerHeight, false);
