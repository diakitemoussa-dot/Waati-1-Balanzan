// Interface mobile : sur un écran tactile, la visite se pilote avec un joystick virtuel (marcher / courir)
// et le glissement d'un doigt (regarder autour) ; la barre du haut se replie dans un menu ⚙ ; le bouton « Viser »
// remplace la touche E de l'outil Mesures. ?touch dans l'adresse force cette interface (pour tester sur ordinateur).
const $ = (s) => document.querySelector(s);

export const isTouch = () =>
  new URLSearchParams(location.search).has('touch') ||
  matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 820);

export class Mobile {
  constructor(ctx) {
    this.ctx = ctx; this.id = null; this.R = 1;
    document.body.classList.add('touch');
    this.base = $('#joy-base'); this.thumb = $('#joy-thumb'); this.zone = $('#joy');
    this.zone.hidden = false;                                       // le joystick n'existe que sur écran tactile (il se montre avec le HUD de visite)
    $('#hint').innerHTML = '<b>Joystick</b> à gauche pour marcher (poussez à fond pour courir) · <b>glissez</b> sur la vue pour regarder autour';
    this.bindJoystick(); this.bindMenu(); this.bindAim();
    ctx.ticks.push(() => this.tick());
  }

  /* ---------- joystick ---------- */
  bindJoystick() {
    const z = this.zone, v = () => this.ctx.visite;
    const move = (e) => {
      const r = this.base.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      this.R = r.width / 2 - 8;
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > this.R) { dx = (dx / d) * this.R; dy = (dy / d) * this.R; }
      this.thumb.style.transform = `translate(${dx}px, ${dy}px)`;
      const j = v().joy; j.on = true; j.x = dx / this.R; j.y = -dy / this.R;
      if (Math.hypot(j.x, j.y) < 0.12) { j.x = 0; j.y = 0; }          // petite zone morte au centre
    };
    z.addEventListener('pointerdown', (e) => { if (this.id !== null) return; this.id = e.pointerId; try { z.setPointerCapture(e.pointerId); } catch (_) { /* pointeur synthétique */ } this.base.classList.add('on'); move(e); e.preventDefault(); });
    z.addEventListener('pointermove', (e) => { if (e.pointerId === this.id) move(e); });
    const end = (e) => { if (e.pointerId !== this.id) return; this.release(); };
    z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end); z.addEventListener('lostpointercapture', end);
  }
  release() {
    this.id = null; this.thumb.style.transform = ''; this.base.classList.remove('on');
    const j = this.ctx.visite?.joy; if (j) { j.on = false; j.x = 0; j.y = 0; }
  }

  /* ---------- barre du haut repliée ---------- */
  bindMenu() {
    const top = $('#top'), b = $('#b-menu');
    b.addEventListener('click', () => { const open = top.classList.toggle('open'); b.setAttribute('aria-expanded', String(open)); });
    $('.modes').addEventListener('click', () => { top.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); });
  }

  /* ---------- Mesures en visite : bouton « Viser » (équivalent de la touche E) ---------- */
  bindAim() {
    $('#b-aim').addEventListener('click', () => { const c = this.ctx.cotes; if (c?.on) c.act(c.pickAt(innerWidth / 2, innerHeight / 2)); });
  }

  tick() {
    const c = this.ctx, visite = c.mode === 'visite';
    if (!visite && this.id !== null) this.release();                  // on quitte la visite pendant que le doigt est posé
    $('#b-aim').hidden = !(visite && c.cotes?.on);
    document.body.classList.toggle('in-visite', visite);
  }
}
