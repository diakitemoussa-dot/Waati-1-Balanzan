// Mesures : l'organisateur (même novice) prélève les dimensions DIRECTEMENT SUR LE MODÈLE.
//  - Dès que l'outil est actif : la silhouette de ville disparaît (le ciel, le feuillage et le sol gardent leurs couleurs) et tout le modèle passe en gris « maquette » ; seule la pièce visée change de couleur.
//      gris = pas sélectionné · vert d'eau = pièce sous le curseur · doré = pièce choisie (clic, ou touche E en visite).
//  - Une fiche en mots simples donne : le nom de la pièce, sa matière (avec sa vraie couleur), longueur, largeur, hauteur, surface, et des
//    repères parlants (« environ 2 fois la taille d'une personne », « environ 36 pas »). Les mêmes mesures sont tracées sur le modèle.
//  - « Voir l'objet entier » : étend à toute la famille de pièces (ex. toute la hut). « Mesurer une distance » : deux points posés sur le modèle.
// Les mesures viennent des sommets du modèle 3D, jamais de valeurs saisies à la main.
import * as THREE from 'three';

const $ = (s) => document.querySelector(s);
const f2 = (v) => v.toFixed(2).replace('.', ',');
const f1 = (v) => v.toFixed(1).replace('.', ',');
const fmt = (v) => (v < 1 ? `${Math.round(v * 100)} cm` : `${f2(v)} m`);           // 0,35 m -> « 35 cm » ; le reste en mètres
const isVis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

/* ---------- noms et matières en français simple ---------- */
const WORDS = { Hut: 'Hut', socle: 'socle (la base)', poteaux: 'poteaux', balcon: 'muret bas', toit: 'toit', sol: 'sol', marches: 'marches', entree: 'entrée',
  Estrade: 'Estrade', Scene: 'Scène', cadre: 'cadre', cadres: 'cadres', fixe: 'fixe', Facade: 'Façade', Mur: 'Mur', Sol: 'Sol', salle: 'de la salle', Plafond: 'Plafond',
  dalle: '(dalles)', spots: 'spots', ventilateurs: 'ventilateurs', Fifalan: 'Fifalan', nuage: 'nuage', baguettes: 'baguettes', Pave: 'Pavé', cour: 'de la cour', Terre: 'Terre',
  Rideau: 'Rideau', Porte: 'Porte', battant: 'battant', verre: 'vitrage', poignee: 'poignée', Cabine: 'Cabine', technique: 'technique', Piece: 'Pièce', nord: 'nord', sud: 'sud',
  Est: 'est', Ouest: 'ouest', Nord: 'nord', Sud: 'sud', Clim: 'Climatiseur', HP: 'Haut-parleur', Fond: 'Fond de scène', ecran: 'écran LED', drap: 'drap', tringle: 'tringle',
  Cloture: 'Clôture', mur: 'mur', plinthe: 'plinthe', garde: 'garde-corps', corps: '', haut: '', retour: 'retour', Escalier: 'Escalier', Marche: 'Marche', Pente: 'Pente',
  Soubassement: 'Soubassement', Linteau: 'Linteau', Toit: 'Toit', Bardage: 'Bardage (tôle des murs)', jardin: 'Jardin', carrelage: 'carrelage', S2: 'Station TabliCool / Ji Daga',
  S3: 'Station portraits et bambous', tablicool: 'TabliCool', jarre: 'Ji Daga (jarres)', tables: 'tables', bambous: 'bambous', portrait: 'portrait', tablettes: 'tablettes',
  jardinieres: 'jardinières', plantes: 'plantes', Perron: 'Perron', Plot: 'Plot', Rampe: 'Rampe', Mesh: 'Pièce', arbre: 'Arbre' };
const friendly = (name) => {
  const out = []; (name || 'Pièce').split(/[_\s.]+/).forEach((t) => { if (!t) return; if (/^\d+$/.test(t)) { out.push(String(+t + (/^\d{3}$/.test(t) ? 1 : 0))); return; } const w = WORDS[t]; if (w === '') return; out.push(w || t.toLowerCase()); });
  const s = out.join(' ').replace(/\s+/g, ' ').trim(); return s ? s[0].toUpperCase() + s.slice(1) : 'Pièce';
};
const MATS = [[/carr/, 'carrelage'], [/mur|peint|enduit/, 'peinture / enduit'], [/verre|vitr/, 'verre'], [/tole|toit/, 'tôle'], [/fifalan|tresse|paille/, 'fibre tressée (fifalan)'],
  [/bois|bambou|chene/, 'bois'], [/alu|cabine/, 'aluminium'], [/pave/, 'pavés'], [/terre|argile|brique/, 'terre / argile'], [/creme|ocre|rose|plinthe|soubass/, 'enduit peint'],
  [/noir/, 'noir mat'], [/tissu|rideau|drap|voile/, 'tissu'], [/beton|ciment/, 'béton'], [/plante|feuille|herbe/, 'végétal']];
const matLabel = (n) => { const k = (n || '').toLowerCase(); for (const [re, l] of MATS) if (re.test(k)) return l; return k.replace(/_/g, ' ').replace(/\.\d+$/, '') || 'matière inconnue'; };

const PRESETS = [
  ['Grande salle (volume intérieur)', () => new THREE.Box3(new THREE.Vector3(-11.5, 0, -13.45), new THREE.Vector3(11.5, 3.43, 13.45))],
  ['Estrade — côté est de la salle', /^Estrade_Est_haut$/], ['Estrade — côté ouest de la salle', /^Estrade_Ouest_haut$/], ['Scène (fond de salle)', /^Scene_Sud_haut$/],
  ['Cabine technique', /^Cabine_technique/], ['Portes de la façade est', /^Porte_Est_battant/], ['Portes de la façade ouest', /^Porte_Ouest_battant/],
  ['Porte nord', /^Porte_nord_(cadre|battant)/], ['Plafond', /^Plafond_dalle$/], ['Nuages de fifalan', /^Fifalan_nuage_\d$/],
  ['Hut 1 (entière)', /^Hut_1_/], ['Hut 2 (entière)', /^Hut_2_/], ['Hut 3 (entière)', /^Hut_3_/],
  ['Pavé de la cour', /^Pave_cour$/], ['Terre rouge de la cour', /^Terre_cour$/], ['Pièce annexe (nord)', /^Piece_nord$/],
];

export class Cotes {
  constructor(ctx) {
    this.ctx = ctx; this.on = false; this.mode = 'piece';
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.pinned = null; this.labels = []; this.pts = []; this.base = null; this.hoverNodes = []; this.pinNodes = [];
    this.group = new THREE.Group(); this.group.name = 'COTES'; this.group.renderOrder = 999; ctx.scene.add(this.group);
    const m = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o });
    this.mPin = m(0xF2A93B); this.mDim = m(0x1d1a16, 0.95); this.mHov = m(0x2aa89a, 0.7); this.mMes = m(0x1f8f7d);
    this.build(); this.bind();
  }

  /* ---------- interface ---------- */
  build() {
    const host = document.createElement('div'); host.id = 'cotes-ui'; host.hidden = true;
    host.innerHTML = `
      <div class="cotes-head"><b>Mesures</b><span id="cotes-sub">Cliquez une pièce pour connaître sa taille</span><button id="cotes-close" type="button" title="Fermer (touche C)">×</button></div>
      <div class="cotes-seg"><button type="button" data-m="piece" class="on">Mesurer une pièce</button><button type="button" data-m="distance">Mesurer une distance</button></div>
      <div class="cotes-legend"><i style="background:#c9c4ba"></i>pas choisi <i style="background:#69d2c2"></i>sous le curseur <i style="background:#F2A93B"></i>choisi</div>
      <select id="cotes-goto" aria-label="Choisir une partie à mesurer"><option value="">Ou choisir une partie dans la liste…</option></select>
      <div id="cotes-card"></div>
      <div class="cotes-btns"><button type="button" id="cotes-grp" hidden>Voir l'objet entier</button><button type="button" id="cotes-copy" hidden>Copier</button><button type="button" id="cotes-clear" hidden>Effacer</button></div>
      <small id="cotes-help"></small>`;
    document.body.appendChild(host);
    const tip = document.createElement('div'); tip.id = 'cote-tip'; tip.hidden = true; document.body.appendChild(tip);
    const labs = document.createElement('div'); labs.id = 'cote-labs'; document.body.appendChild(labs);
    this.host = host; this.tip = tip; this.labsHost = labs; this.card = $('#cotes-card'); this.help = $('#cotes-help');
    const sel = $('#cotes-goto'); PRESETS.forEach(([n], i) => { const o = document.createElement('option'); o.value = i; o.textContent = n; sel.appendChild(o); });
    this.emptyCard();
  }
  emptyCard() {
    this.card.innerHTML = this.mode === 'distance'
      ? '<p class="cotes-empty"><b>1.</b> Cliquez un premier point sur le modèle.<br><b>2.</b> Cliquez un second point : la distance s\'affiche.</p>'
      : '<p class="cotes-empty"><b>1.</b> Passez la souris sur une pièce : elle change de couleur.<br><b>2.</b> Cliquez dessus : sa taille s\'affiche ici et sur le modèle.</p>';
  }

  bind() {
    const ctx = this.ctx, cv = ctx.canvas;
    $('#b-cotes').addEventListener('click', () => this.setOn(!this.on));
    $('#cotes-close').addEventListener('click', () => this.setOn(false));
    this.host.querySelectorAll('.cotes-seg button').forEach((b) => b.addEventListener('click', () => this.setMode2(b.dataset.m)));
    $('#cotes-goto').addEventListener('change', (e) => { if (e.target.value === '') return; this.goPreset(+e.target.value); e.target.value = ''; });
    $('#cotes-grp').addEventListener('click', () => this.pinned && this.pinned.node && this.pinFamily(this.pinned.node));
    $('#cotes-clear').addEventListener('click', () => this.clear());
    $('#cotes-copy').addEventListener('click', () => this.copy());
    let down = null;
    cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    cv.addEventListener('pointerup', (e) => { if (!this.on || ctx.mode === 'visite' || !down) return; const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null; if (moved < 5) this.act(this.pickAt(e.clientX, e.clientY)); });
    let t0 = 0;
    cv.addEventListener('pointermove', (e) => { if (!this.on || ctx.mode === 'visite' || e.buttons) return; const t = performance.now(); if (t - t0 < 45) return; t0 = t; this.preview(this.pickAt(e.clientX, e.clientY), e.clientX, e.clientY); });
    cv.addEventListener('pointerleave', () => { if (ctx.mode !== 'visite') { this.tip.hidden = true; this.setHover(null); } });
    addEventListener('keydown', (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'c' && !e.ctrlKey && !e.metaKey) this.setOn(!this.on);
      else if (this.on && k === 'e' && ctx.mode === 'visite') this.act(this.pickAt(innerWidth / 2, innerHeight / 2));
      else if (this.on && k === 'escape') this.clear();
    });
  }

  setOn(v) {
    const ctx = this.ctx; this.on = v; ctx.cotesOn = v; this.host.hidden = !v; $('#b-cotes').classList.toggle('on', v); $('#b-cotes').setAttribute('aria-pressed', String(v));
    this.group.visible = v; this.labsHost.hidden = !v; if (v) $('#tip').hidden = true;
    if (v) this.clay(true); else { this.tip.hidden = true; this.clear(); this.clay(false); }
    ctx.applyLook?.(); ctx.applyVisibility?.();                      // la silhouette de ville disparaît (ou revient)
    this.refreshHelp();
  }
  setMode2(m) {
    this.mode = m; this.host.querySelectorAll('.cotes-seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    this.clear(); this.refreshHelp();
  }
  refreshHelp() {
    const visite = this.ctx.mode === 'visite', d = this.mode === 'distance';
    $('#cotes-sub').textContent = d ? 'Cliquez deux points pour les séparer d\'une distance' : 'Cliquez une pièce pour connaître sa taille';
    this.help.textContent = visite
      ? 'Visez avec le point blanc au centre de l\'écran, puis appuyez sur la touche E.' + (d ? ' (deux fois)' : '') + ' Échap = effacer.'
      : 'Échap = effacer. Touche C = fermer l\'outil.';
  }

  /* ---------- modèle en gris « maquette » + surbrillance de la pièce ---------- */
  clay(on) {
    const root = this.ctx.root; if (!root) return;
    if (on) {
      if (this.base) return;
      this.base = new Map(); this.neutral = new Map();
      const mk = (m) => { let n = this.neutral.get(m); if (!n) { const tr = !!m.transparent && m.opacity < 0.95; n = new THREE.MeshStandardMaterial({ color: '#cdc8be', roughness: 0.95, metalness: 0, transparent: tr, opacity: tr ? 0.25 : 1, depthWrite: !tr, side: m.side }); this.neutral.set(m, n); } return n; };
      root.traverse((o) => { if (!o.isMesh) return; this.base.set(o, o.material); o.material = Array.isArray(o.material) ? o.material.map(mk) : mk(o.material); });
      this.hovMat = new THREE.MeshStandardMaterial({ color: '#69d2c2', roughness: 0.6, emissive: '#1d6f64', emissiveIntensity: 0.55 });
      this.pinMat = new THREE.MeshStandardMaterial({ color: '#F2A93B', roughness: 0.6, emissive: '#8a5200', emissiveIntensity: 0.5 });
    } else if (this.base) {
      this.base.forEach((m, o) => (o.material = m)); this.base = null; this.hoverNodes = []; this.pinNodes = [];
      this.neutral.forEach((m) => m.dispose()); this.hovMat?.dispose(); this.pinMat?.dispose();
    }
    this.ctx.renderer.shadowMap.needsUpdate = true;
  }
  paint(nodes, mat) {
    if (!this.base) return;
    nodes.forEach((n) => n.traverse((o) => { if (!o.isMesh || !this.base.has(o)) return; const b = this.base.get(o); o.material = mat || (Array.isArray(b) ? b.map((m) => this.neutral.get(m)) : this.neutral.get(b)); }));
  }
  setHover(box, nodes = []) {
    if (this.hoverObj) { this.group.remove(this.hoverObj); this.hoverObj.geometry.dispose(); this.hoverObj = null; }
    const same = nodes.length === this.hoverNodes.length && nodes.every((n, i) => n === this.hoverNodes[i]);
    if (!same) { this.paint(this.hoverNodes, null); this.paint(this.pinNodes, this.pinMat); this.hoverNodes = nodes; if (nodes.length) this.paint(nodes, this.hovMat); }
    if (box && !nodes.length) { this.hoverObj = this.boxLines(box, this.mHov); this.group.add(this.hoverObj); }
  }

  /* ---------- sélection ---------- */
  targets() { const c = this.ctx; return [...c.solids, ...c.floors].filter((o) => o.isMesh && isVis(o)); }
  camera() { return this.ctx.activeCam; }

  pickAt(px, py) {
    this.ndc.set((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera());
    for (const h of this.ray.intersectObjects(this.targets(), false)) {
      const node = this.partOf(h.object), box = this.boxOf(node);
      if (Math.max(box.max.x - box.min.x, box.max.z - box.min.z) > 300) continue;      // le grand sol n'est pas une « pièce »
      return { node, box, point: h.point.clone() };
    }
    return null;
  }
  partOf(mesh) { const root = this.ctx.root; let o = mesh; while (o.parent && o.parent !== root && o.parent !== this.ctx.scene) o = o.parent; return o; }
  boxOf(o) { const b = new THREE.Box3(); o.updateWorldMatrix(true, true); b.setFromObject(o, true); return b; }

  family(node) {
    const t = node.name.split('_'); const pre = t.length > 1 && /^(\d+|Est|Ouest|Nord|Sud)$/.test(t[1]) ? t[0] + '_' + t[1] : t[0];
    const out = []; this.ctx.root.children.forEach((o) => { if (o.name === pre || o.name.startsWith(pre + '_')) out.push(o); });
    return { pre, nodes: out };
  }
  pinFamily(node) {
    const { pre, nodes } = this.family(node); const box = new THREE.Box3();
    nodes.forEach((o) => { o.updateWorldMatrix(true, true); box.expandByObject(o, true); });
    this.pin({ node, nodes, box, title: 'Objet entier : ' + friendly(pre) + ' (' + nodes.length + ' pièce' + (nodes.length > 1 ? 's' : '') + ')' });
  }

  act(hit) {
    if (!hit) return;
    if (this.mode === 'distance') return this.addPoint(hit.point);
    this.pin({ node: hit.node, nodes: [hit.node], box: hit.box, title: friendly(hit.node.name) });
  }
  sizes(b) { const s = b.getSize(new THREE.Vector3()); return { s, len: Math.max(s.x, s.z), wid: Math.min(s.x, s.z), h: s.y, lenIsX: s.x >= s.z }; }
  preview(hit, x, y) {
    if (this.mode === 'distance') { this.setHover(null); if (hit) this.showTip('Cliquez ici pour poser un point', x, y); else this.tip.hidden = true; return; }
    if (!hit) { this.tip.hidden = true; this.setHover(null); return; }
    this.setHover(hit.box, [hit.node]);
    const z = this.sizes(hit.box);
    this.showTip(`${friendly(hit.node.name)} — long ${fmt(z.len)} · large ${fmt(z.wid)} · haut ${fmt(z.h)}`, x, y);
  }
  showTip(text, x, y) { this.tip.textContent = text; this.tip.hidden = false; this.tip.style.left = Math.min(innerWidth - 20, x + 16) + 'px'; this.tip.style.top = Math.min(innerHeight - 20, y + 18) + 'px'; }

  /* ---------- tracés sur le modèle ---------- */
  boxLines(b, mat) {
    const { min: a, max: z } = b, v = (x, y, w) => new THREE.Vector3(x, y, w), p = [];
    const c = [v(a.x, a.y, a.z), v(z.x, a.y, a.z), v(z.x, a.y, z.z), v(a.x, a.y, z.z), v(a.x, z.y, a.z), v(z.x, z.y, a.z), v(z.x, z.y, z.z), v(a.x, z.y, z.z)];
    [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => p.push(c[i], c[j]));
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), mat); l.renderOrder = 999; l.frustumCulled = false; return l;
  }
  dimLine(A, B, text, mat, cls = '') {
    const d = B.clone().sub(A), n = d.clone().normalize(), up = new THREE.Vector3(0, 1, 0);
    const t = (Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(n, up).normalize()).multiplyScalar(0.22);
    const p = [A, B, A.clone().sub(t), A.clone().add(t), B.clone().sub(t), B.clone().add(t)];
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), mat); l.renderOrder = 1000; l.frustumCulled = false; this.group.add(l);
    this.addLabel(A.clone().add(B).multiplyScalar(0.5), text, cls);
  }
  addLabel(pos, text, cls = '') { const e = document.createElement('div'); e.className = 'cote-lab ' + cls; e.textContent = text; this.labsHost.appendChild(e); this.labels.push({ e, pos }); }

  wipe() {
    this.setHover(null);
    [...this.group.children].forEach((o) => { this.group.remove(o); o.geometry?.dispose(); });
    this.labels.forEach((l) => l.e.remove()); this.labels = [];
  }

  matsOf(nodes) {                                           // matières réelles (avant le passage en gris) avec leur couleur
    const seen = new Map();
    nodes.forEach((n) => n.traverse((o) => { if (!o.isMesh) return; const b = this.base?.get(o) ?? o.material; (Array.isArray(b) ? b : [b]).forEach((m) => { if (m && !seen.has(m.uuid)) seen.set(m.uuid, m); }); }));
    return [...seen.values()].slice(0, 4).map((m) => ({ name: matLabel(m.name), hex: m.color ? '#' + m.color.getHexString() : '#999999' }));
  }

  pin(sel) {
    this.wipe(); this.pts = []; this.pinned = sel;
    this.paint(this.pinNodes, null); this.pinNodes = sel.nodes || []; this.paint(this.pinNodes, this.pinMat);
    const b = sel.box, z = this.sizes(b), s = z.s, c = b.getCenter(new THREE.Vector3()), off = 0.35 + Math.max(s.x, s.z) * 0.01, v = (x, y, w) => new THREE.Vector3(x, y, w);
    this.group.add(this.boxLines(b, this.mPin));
    const nameX = z.lenIsX ? 'Longueur' : 'Largeur', nameZ = z.lenIsX ? 'Largeur' : 'Longueur';
    if (s.x > 0.01) this.dimLine(v(b.min.x, b.min.y, b.max.z + off), v(b.max.x, b.min.y, b.max.z + off), `${nameX} ${fmt(s.x)}`, this.mDim);
    if (s.z > 0.01) this.dimLine(v(b.max.x + off, b.min.y, b.min.z), v(b.max.x + off, b.min.y, b.max.z), `${nameZ} ${fmt(s.z)}`, this.mDim);
    if (s.y > 0.01) this.dimLine(v(b.max.x + off, b.min.y, b.max.z + off), v(b.max.x + off, b.max.y, b.max.z + off), `Hauteur ${fmt(s.y)}`, this.mDim);
    const mats = this.matsOf(sel.nodes || []), zone = this.ctx.ui?.zone ? this.ctx.ui.zone(c.x, c.z) : '';
    const people = s.y / 1.75, steps = z.len / 0.75, area = s.x * s.z;
    const heightNote = people >= 1.2 ? `environ ${f1(people)} fois la taille d'une personne` : (s.y < 0.6 ? 'à peu près la hauteur d\'une marche ou d\'un genou' : 'à peu près la taille d\'une personne');
    const base = b.min.y;
    this.card.innerHTML = `<h4>${sel.title}</h4>
      ${mats.length ? `<div class="cote-mats">${mats.map((m) => `<span><i style="background:${m.hex}"></i>${m.name}</span>`).join('')}</div>` : ''}
      <table>
        <tr><td>Longueur (le plus long côté)</td><td>${fmt(z.len)}</td></tr>
        <tr><td>Largeur (l'autre côté)</td><td>${fmt(z.wid)}</td></tr>
        <tr><td>Hauteur</td><td>${fmt(z.h)}</td></tr>
        <tr><td>Surface au sol</td><td>${f1(area)} m²</td></tr>
        <tr><td>Posé à</td><td>${Math.abs(base) < 0.05 ? 'ras du sol' : (base > 0 ? fmt(base) + ' au-dessus du sol' : fmt(-base) + ' sous le niveau du sol')}</td></tr>
      </table>
      <p class="cote-compare">Pour vous repérer : la hauteur fait ${heightNote} ; il faut environ ${Math.max(1, Math.round(steps))} pas pour parcourir la longueur.</p>
      ${zone ? `<small>Emplacement : ${zone}</small>` : ''}
      <small>Les mesures sont celles du plus petit rectangle qui entoure la pièce.</small>`;
    ['grp', 'copy', 'clear'].forEach((k) => ($('#cotes-' + k).hidden = false));
    $('#cotes-grp').hidden = !(sel.node && sel.node !== this.ctx.root) || (sel.nodes || []).length > 1;
    this.text = `${sel.title}\nMatière : ${mats.map((m) => m.name).join(', ') || '—'}\nLongueur : ${fmt(z.len)}\nLargeur : ${fmt(z.wid)}\nHauteur : ${fmt(z.h)}\nSurface au sol : ${f1(area)} m²`;
  }

  /* ---------- distance ---------- */
  addPoint(p) {
    if (this.pts.length >= 2) this.clear();
    this.pts.push(p.clone());
    const dot = new THREE.Points(new THREE.BufferGeometry().setFromPoints([p]), new THREE.PointsMaterial({ color: 0x1f8f7d, size: 12, sizeAttenuation: false, depthTest: false })); dot.renderOrder = 1001; dot.frustumCulled = false; this.group.add(dot);
    if (this.pts.length === 1) { this.card.innerHTML = '<p class="cotes-empty">Premier point posé. <b>Cliquez maintenant le second point.</b></p>'; return; }
    const [a, b] = this.pts, d = a.distanceTo(b), h = Math.hypot(b.x - a.x, b.z - a.z), dy = Math.abs(b.y - a.y);
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([a, b]), this.mMes); l.renderOrder = 1000; l.frustumCulled = false; this.group.add(l);
    this.addLabel(a.clone().add(b).multiplyScalar(0.5), fmt(d), 'mes');
    this.card.innerHTML = `<h4>Distance entre vos deux points</h4><table>
      <tr><td>En ligne droite</td><td>${fmt(d)}</td></tr><tr><td>À plat (au sol)</td><td>${fmt(h)}</td></tr><tr><td>En hauteur</td><td>${fmt(dy)}</td></tr></table>
      <p class="cote-compare">Pour vous repérer : environ ${Math.max(1, Math.round(h / 0.75))} pas à plat.</p>`;
    this.text = `Distance en ligne droite : ${fmt(d)}\nÀ plat : ${fmt(h)}\nEn hauteur : ${fmt(dy)}`;
    ['copy', 'clear'].forEach((k) => ($('#cotes-' + k).hidden = false));
  }

  clear() {
    this.wipe(); this.paint(this.pinNodes, null); this.pinNodes = []; this.pinned = null; this.pts = []; this.emptyCard();
    ['grp', 'copy', 'clear'].forEach((k) => ($('#cotes-' + k).hidden = true));
  }
  copy() { if (this.text) navigator.clipboard?.writeText(this.text).then(() => { const b = $('#cotes-copy'); b.textContent = 'Copié ✓'; setTimeout(() => (b.textContent = 'Copier'), 1400); }); }

  /* ---------- parties courantes ---------- */
  goPreset(i) {
    const [name, def] = PRESETS[i]; let box, nodes = [];
    if (typeof def === 'function') box = def();
    else { box = new THREE.Box3(); this.ctx.root.traverse((o) => { if (def.test(o.name) && !(o.parent && def.test(o.parent.name))) { o.updateWorldMatrix(true, true); box.expandByObject(o, true); nodes.push(o); } }); if (!nodes.length || box.isEmpty()) { this.card.innerHTML = '<p class="cotes-empty">Cette partie n\'est pas dans le modèle chargé.</p>'; return; } }
    this.setMode2('piece'); this.pin({ node: nodes[0] || this.ctx.root, nodes, box, title: name }); this.flyTo(box);
  }
  flyTo(box) {
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), m = Math.max(s.x, s.z, s.y), ctx = this.ctx;
    if (ctx.mode === 'orbit') { const d = m * 1.2 + 10; ctx.orbit.target.copy(c); ctx.camera.position.set(c.x + d * 0.7, c.y + d * 0.65, c.z + d * 0.9); ctx.orbit.update(); }
    else if (ctx.mode === 'plan') { const p = ctx.plan; p.controls.target.set(c.x, 0, c.z); p.cam.position.set(c.x, 300, c.z); p.cam.zoom = THREE.MathUtils.clamp(80 / (Math.max(s.x, s.z) * 1.6 + 6), 0.5, 14); p.cam.updateProjectionMatrix(); p.controls.update(); }
  }

  /* ---------- à chaque image ---------- */
  update() {
    if (!this.on) return;
    const cam = this.camera(), W = innerWidth, H = innerHeight, v = new THREE.Vector3(), cp = cam.position, visite = this.ctx.mode === 'visite';
    for (const l of this.labels) {
      v.copy(l.pos).project(cam);
      const out = v.z > 1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05 || (visite && cp.distanceTo(l.pos) > 45);
      l.e.style.display = out ? 'none' : ''; if (!out) { l.e.style.left = ((v.x + 1) / 2) * W + 'px'; l.e.style.top = ((1 - v.y) / 2) * H + 'px'; }
    }
    if (visite && performance.now() - (this._vt || 0) > 120) {                // en visite : la pièce visée au centre change de couleur en direct
      this._vt = performance.now(); const hit = this.pickAt(W / 2, H / 2);
      if (this.mode === 'distance') { this.setHover(null); if (hit) this.showTip('Appuyez sur E pour poser un point ici', W / 2, H / 2 + 24); else this.tip.hidden = true; }
      else this.preview(hit, W / 2, H / 2 + 24);
    }
  }
  onMode() { if (this.ctx.mode !== 'visite') this.tip.hidden = true; this.setHover(null); this.refreshHelp(); }
}
