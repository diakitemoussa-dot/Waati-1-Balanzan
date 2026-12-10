// Visite à la première personne : marche au clavier, regard à la souris, collisions contre les murs,
// sol suivi par rayon (estrades, marches, pente de la cour).
import * as THREE from 'three';

const EYE = 1.65, RADIUS = 0.38, STEP = 0.62;
const WALK = 2.3, RUN = 5.2;
const FACADE = { in: 11.3, out: 11.95, door: 2.75 };   // bande des façades vitrées : on ne passe que par la baie de la porte

export class Visite {
  constructor(ctx) {
    this.ctx = ctx;
    this.yaw = Math.PI; this.pitch = 0;
    this.feet = new THREE.Vector3(0, 0, -9);
    this.keys = new Set();
    this.joy = { on: false, x: 0, y: 0 };                 // joystick virtuel (mobile.js) : x = droite, y = avant, de -1 à 1
    this.active = false; this.locked = false; this.dragging = false;
    this.ray = new THREE.Raycaster();
    this.down = new THREE.Vector3(0, -1, 0);
    this.bind();
  }

  bind() {
    const el = this.ctx.canvas;
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (/^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|ShiftLeft|ShiftRight)$/.test(e.code)) { this.keys.add(e.code); e.preventDefault(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.ctx.onLock?.(this.locked); });
    document.addEventListener('mousemove', (e) => {
      if (!this.active || !(this.locked || this.dragging)) return;
      this.look(e.movementX, e.movementY);
    });
    el.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.dragging = true;
      if (e.pointerType === 'mouse') { try { const p = el.requestPointerLock?.(); p?.catch?.(() => {}); } catch (_) { /* repli : glisser */ } }
    });
    addEventListener('pointerup', () => (this.dragging = false));
    // tactile : un doigt = regard, pas de marche automatique
    // (le joystick garde son propre doigt : on suit l'identifiant du doigt qui regarde)
    let lookId = null, last = null;
    el.addEventListener('touchstart', (e) => { if (!this.active) return; if (lookId !== null && ![...e.touches].some((x) => x.identifier === lookId)) lookId = null; if (lookId !== null) return; const t = e.changedTouches[0]; lookId = t.identifier; last = [t.clientX, t.clientY]; }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (!this.active || lookId === null) return;
      for (const t of e.changedTouches) if (t.identifier === lookId) { this.look((t.clientX - last[0]) * 1.4, (t.clientY - last[1]) * 1.4); last = [t.clientX, t.clientY]; }
    }, { passive: true });
    const endLook = (e) => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; };
    el.addEventListener('touchend', endLook, { passive: true }); el.addEventListener('touchcancel', endLook, { passive: true });
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0024;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0024, -1.35, 1.35);
  }

  enable() {
    this.active = true;
    const c = this.ctx.camera; c.fov = 72; c.near = 0.05; c.far = 1500; c.updateProjectionMatrix();
    this.applyCamera();
  }
  disable() {
    this.active = false; this.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  teleport(x, z, lookX, lookZ) {
    this.feet.set(x, this.floorAt(x, z, 8) ?? 0, z);
    if (lookX !== undefined) this.yaw = Math.atan2(-(lookX - x), -(lookZ - z));
    this.pitch = 0; this.applyCamera();
  }

  floorAt(x, z, fromAbove = STEP, y0 = this.feet.y) {
    this.ray.set(new THREE.Vector3(x, y0 + fromAbove, z), this.down);
    this.ray.near = 0; this.ray.far = fromAbove + 6;
    const hit = this.ray.intersectObjects(this.ctx.floors, false)[0];
    return hit ? hit.point.y : null;
  }

  inFacadeBand(x, z) { const ax = Math.abs(x); return ax > FACADE.in && ax < FACADE.out && Math.abs(z) > FACADE.door; }

  blocked(x, z, dx, dz) {
    const len = Math.hypot(dx, dz); if (len < 1e-6) return false;
    if (this.inFacadeBand(x + dx, z + dz) && !this.inFacadeBand(x, z)) return true;
    const dir = new THREE.Vector3(dx / len, 0, dz / len);
    for (const h of [0.35, 1.1]) {
      this.ray.set(new THREE.Vector3(x, this.feet.y + h, z), dir);
      this.ray.near = 0; this.ray.far = len + RADIUS;
      for (const hit of this.ray.intersectObjects(this.ctx.solids, false)) {
        const ax = Math.abs(hit.point.x);
        if (ax > FACADE.in - 0.2 && ax < FACADE.out + 0.2 && Math.abs(hit.point.z) <= FACADE.door) continue;   // baie de la porte : on passe
        return true;
      }
    }
    return false;
  }

  update(dt) {
    if (!this.active) return;
    const k = this.keys, j = this.joy;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let str = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const kb = fwd || str, mag = j.on && !kb ? Math.min(1, Math.hypot(j.x, j.y)) : 1;   // joystick : vitesse proportionnelle à l'inclinaison
    if (j.on && !kb) { fwd = j.y; str = j.x; }
    if (fwd || str) {
      const run = k.has('ShiftLeft') || k.has('ShiftRight') || (j.on && !kb && mag > 0.92);   // poussé à fond = on court
      const sp = (run ? RUN : WALK) * mag * Math.min(dt, 0.05);
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      let dx = (-sy * fwd + cy * str), dz = (-cy * fwd - sy * str);
      const n = Math.hypot(dx, dz) || 1; dx = (dx / n) * sp; dz = (dz / n) * sp;
      const p = this.feet;
      if (!this.blocked(p.x, p.z, dx, 0)) p.x += dx;
      if (!this.blocked(p.x, p.z, 0, dz)) p.z += dz;
      const c = this.ctx.centre, R = this.ctx.rayon;                                                   // le joueur ne s'éloigne pas à plus de R mètres du centre du modèle
      if (c && R) { const ddx = p.x - c.x, ddz = p.z - c.z, dd = Math.hypot(ddx, ddz); if (dd > R) { p.x = c.x + ddx * R / dd; p.z = c.z + ddz * R / dd; } }
    }
    const fy = this.floorAt(this.feet.x, this.feet.z);
    if (fy !== null) this.feet.y += (fy - this.feet.y) * Math.min(1, dt * 14);
    this.applyCamera();
  }

  applyCamera() {
    const c = this.ctx.camera;
    c.position.set(this.feet.x, this.feet.y + EYE, this.feet.z);
    c.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
