// Interface : barre de modes, interrupteurs d'affichage, HUD de visite (mini-carte, lieu courant).
import * as THREE from 'three';

const $ = (s) => document.querySelector(s);

export class UI {
  constructor(ctx) {
    this.ctx = ctx;
    this.mini = $('#mini'); this.mg = this.mini.getContext('2d');
    this.where = $('#where'); this.hint = $('#hint');
    document.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => ctx.setMode(b.dataset.mode)));
    const bind = (id, key) => $(id).addEventListener('change', (e) => ctx.setFlag(key, e.target.checked));
    bind('#t-roof', 'roof'); bind('#t-curtains', 'curtains'); bind('#t-fans', 'fans'); bind('#t-lights', 'lights'); bind('#t-trees', 'trees');
    $('#b-crayon').addEventListener('click', () => (ctx.crayon.active ? ctx.crayon.skip() : ctx.crayon.start(0.8, 9.2)));
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === '1') ctx.setMode('plan'); else if (e.key === '2') ctx.setMode('orbit'); else if (e.key === '3') ctx.setMode('visite');
    });
  }

  setMode(m) {
    document.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    $('#hud').hidden = m !== 'visite';
    if (m === 'visite') {
      this.hint.classList.remove('faded');
      clearTimeout(this._h); this._h = setTimeout(() => this.hint.classList.add('faded'), 9000);
    }
    const tip = $('#tip');
    tip.hidden = m === 'visite';
    tip.textContent = m === 'plan' ? 'Cliquez une étiquette pour entrer dans la zone · molette = zoom · glisser = déplacer'
      : m === 'orbit' ? 'Glisser = tourner · molette = zoom · clic droit = déplacer' : '';
    clearTimeout(this._t); if (m !== 'visite') this._t = setTimeout(() => (tip.hidden = true), 7000);
  }

  zone(x, z) {
    if (Math.abs(x) < 11.5 && Math.abs(z) < 13.45) {
      if (z > 10.45) return 'Grande Salle · Scène';
      if (x > 8.5) return 'Grande Salle · Estrade Est (modèle) — Portraits & bambous';
      if (x < -8.5) return 'Grande Salle · Estrade Ouest (modèle) — TabliCool & Ji Daga';
      return 'Grande Salle · Nef';
    }
    if (x < -11.5) return x < -24 ? 'Cour pavée · Huts' : 'Cour · Parvis';
    return 'Extérieur';
  }

  update() {
    if (this.ctx.mode !== 'visite') return;
    const v = this.ctx.visite, p = v.feet;
    this.where.textContent = this.zone(p.x, p.z);
    const g = this.mg, S = 200, x0 = -52, x1 = 26, z0 = -24, z1 = 24, k = S / (x1 - x0);
    const X = (x) => (x - x0) * k, Z = (z) => S / 2 + z * k;
    g.clearRect(0, 0, S, S);
    g.fillStyle = 'rgba(184,100,78,.35)'; g.fillRect(X(-50.7), Z(-16.4), (22.1 + 50.7) * k, 37 * k);
    g.fillStyle = '#F8F3EA'; g.fillRect(X(-11.5), Z(-13.45), 23 * k, 26.9 * k);
    g.fillStyle = '#55415D'; g.fillRect(X(-11.5), Z(10.45), 23 * k, 3 * k);
    g.fillStyle = '#e6daca';
    (this.ctx.huts || []).forEach((h) => { g.beginPath(); g.arc(X(h[0]), Z(h[1]), 3 * k, 0, 6.283); g.fill(); });
    g.save(); g.translate(X(p.x), Z(p.z)); g.rotate(-v.yaw);
    g.fillStyle = '#F9D58B'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill(); g.restore();
  }
}
