// Vols de caméra : à chaque changement de mode (Plan / Orbite / Visite), de station ou de pièce choisie dans l'outil Mesures,
// la caméra GLISSE jusqu'à sa destination au lieu de sauter. Entrer en visite plonge vers l'intérieur de la salle,
// pour qu'on comprenne qu'on est dedans. Un clic ou une touche pendant le vol saute directement à l'arrivée.
// ?noflight dans l'adresse coupe les vols (changement instantané).
import * as THREE from 'three';

const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);   // départ et arrivée doux
const V3 = THREE.Vector3;
const DEFAULT_ORBIT = { pos: new V3(34, 46, 66), target: new V3(-12, 1, 0) };

export class Vol {
  /** h = { setActive(cam), applyMode(m, arrived), applyLook(), stopIntro() } fournis par app.js */
  constructor(ctx, h) {
    this.ctx = ctx; this.h = h; this.f = null; this.anim = null; this.lastOrbit = null;
    this.off = new URLSearchParams(location.search).has('noflight');
    this.tmp = new THREE.PerspectiveCamera();
  }

  /* ---------- poses ---------- */
  pose(pos, target, fov, up) {
    const t = this.tmp; t.up.copy(up || new V3(0, 1, 0)); t.position.copy(pos); t.lookAt(target); t.updateMatrixWorld();
    return { pos: pos.clone(), quat: t.quaternion.clone(), fov, target: target.clone() };
  }
  planPose() {                                   // vue du plan, vue comme une caméra perspective très haute (nord en haut)
    const p = this.ctx.plan, fov = 50, W = (p.cam.right - p.cam.left) / p.cam.zoom, asp = innerWidth / innerHeight;
    const h = W / 2 / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * asp), x = p.cam.position.x, z = p.cam.position.z;
    return this.pose(new V3(x, h, z), new V3(x, 0, z), fov, new V3(0, 0, -1));
  }
  orbitPose() { const o = this.lastOrbit || DEFAULT_ORBIT; return this.pose(o.pos, o.target, 50); }
  visitePose(to) {                               // l'arrivée en visite, calculée sans bouger la caméra pour de bon
    const c = this.ctx, v = c.visite, cam = c.camera, keep = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov };
    if (to) v.teleport(to.stand[0], to.stand[1], to.look[0], to.look[1]); else v.applyCamera();
    const pose = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: 72 };
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.f;
    return pose;
  }
  poseNow() {
    const c = this.ctx; if (c.mode === 'plan') return this.planPose();
    c.camera.updateMatrixWorld(); return { pos: c.camera.position.clone(), quat: c.camera.quaternion.clone(), fov: c.camera.fov };
  }
  setPose(p) { const cam = this.ctx.camera; cam.position.copy(p.pos); cam.quaternion.copy(p.quat); cam.fov = p.fov; cam.updateProjectionMatrix(); }

  get active() { return !!this.f; }

  /* ---------- changement de mode ---------- */
  go(m, to) {
    if (this.off) return false;
    const c = this.ctx, src = c.mode, from = this.poseNow();
    if (m === 'visite' && !to) { const f = c.visite.feet; if (Math.abs(f.x) > 11.5 || Math.abs(f.z) > 13.4) to = { stand: [0, -9], look: [0, 13] }; }   // le bouton Visite mène toujours DANS la salle (entrée sud, face à la scène)
    if (src === 'orbit') this.lastOrbit = { pos: c.camera.position.clone(), target: c.orbit.target.clone() };
    const pose = m === 'visite' ? this.visitePose(to) : m === 'orbit' ? this.orbitPose() : this.planPose();
    const dur = src === m ? 1.5 : (m === 'visite' || src === 'visite' ? 2.6 : 2.0);
    c.mode = m; c.ui.setMode(m);                 // les boutons suivent tout de suite
    this.start(from, pose, dur, src, m, () => { if (m === 'orbit') c.orbit.target.copy(pose.target); this.h.applyMode(m, true); });
    return true;
  }

  /** glisse jusqu'à une pose sans changer de mode (Mesures : pièce choisie) */
  glide(pose, onEnd, from) {
    const c = this.ctx; if (this.off || !c.ready) return false;
    this.end(); this.start(from || this.poseNow(), pose, 1.6, c.mode, c.mode, onEnd); return true;
  }

  /** la caméra va vers une boîte (pièce ou ensemble de pièces) ; renvoie false si le vol est coupé */
  glideBox(box) {
    const c = this.ctx, ctr = box.getCenter(new V3), s = box.getSize(new V3), m = Math.max(s.x, s.y, s.z);
    if (this.off || !c.ready) return false;
    if (c.mode === 'orbit') {
      const d = m * 1.2 + 10, pose = this.pose(new V3(ctr.x + d * 0.7, ctr.y + d * 0.65, ctr.z + d * 0.9), ctr, 50);
      return this.glide(pose, () => { c.orbit.target.copy(ctr); this.h.applyMode('orbit', true); });
    }
    if (c.mode === 'plan') {                     // glissement du plan : déplacement + zoom progressif
      const p = c.plan, x0 = p.cam.position.x, z0 = p.cam.position.z, z1 = THREE.MathUtils.clamp(80 / (Math.max(s.x, s.z) * 1.6 + 6), 0.5, 14), z0m = p.cam.zoom;
      this.anim = { t: 0, dur: 1.4, fn: (e) => {
        const x = x0 + (ctr.x - x0) * e, z = z0 + (ctr.z - z0) * e;
        p.controls.target.set(x, 0, z); p.cam.position.set(x, 300, z); p.cam.zoom = z0m * Math.pow(z1 / z0m, e); p.cam.updateProjectionMatrix(); p.controls.update();
      } };
      return true;
    }
    // visite : on se place à quelques mètres de la pièce, en la regardant
    const v = c.visite, from = this.poseNow(), cur = c.camera.position;
    let dx = cur.x - ctr.x, dz = cur.z - ctr.z; const dl = Math.hypot(dx, dz) || 1, d = Math.max(s.x, s.z) * 1.1 + 3.5;
    v.teleport(ctr.x + (dx / dl) * d, ctr.z + (dz / dl) * d, ctr.x, ctr.z);
    v.pitch = THREE.MathUtils.clamp(Math.atan2(ctr.y - (v.feet.y + 1.65), d), -1.0, 1.0); v.applyCamera();
    const pose = { pos: c.camera.position.clone(), quat: c.camera.quaternion.clone(), fov: 72 };
    return this.glide(pose, () => this.h.applyMode('visite', true), from);
  }

  /* ---------- le vol ---------- */
  start(from, to, dur, src, dst, onEnd) {
    const c = this.ctx, cam = c.camera;
    this.f = { t: 0, dur, from, to, src, dst, onEnd, mid: false, roof: null };
    this.h.setActive(cam); cam.near = 0.1; cam.far = 1500;
    c.orbit.enabled = false; this.h.stopIntro(); c.visite.disable(); c.plan.disable();
    this.setPose(from);
  }

  end() {
    const f = this.f; if (!f) return;
    this.f = null; this.setPose(f.to); f.onEnd?.();
  }

  update(dt) {
    if (this.anim) { const a = this.anim; a.t += dt; const p = Math.min(1, a.t / a.dur); a.fn(ease(p)); if (p >= 1) this.anim = null; }
    const f = this.f; if (!f) return;
    f.t += dt; const p = Math.min(1, f.t / f.dur), e = ease(p), cam = this.ctx.camera;
    cam.position.lerpVectors(f.from.pos, f.to.pos, e);
    cam.quaternion.copy(f.from.quat).slerp(f.to.quat, e);
    cam.fov = f.from.fov + (f.to.fov - f.from.fov) * e; cam.updateProjectionMatrix();
    if (!f.mid && p > 0.5) { f.mid = true; if (f.src !== f.dst) this.h.applyLook(); }   // ciel et brouillard changent en plein vol
    this.visibility(f, p);
    if (p >= 1) this.end();
  }

  /** pendant le vol : le toit s'écarte quand la caméra passe au-dessus de la salle, le plan masque toit et végétation à mi-course */
  visibility(f, p) {
    const c = this.ctx, g = c.groups, fl = c.flags, cp = c.camera.position;
    const planish = (f.src === 'plan' && p < 0.4) || (f.dst === 'plan' && p >= 0.6);
    let roof = fl.roof && !planish;
    if (f.src === 'visite' || f.dst === 'visite') roof = roof && !(cp.y > 3.2 && Math.abs(cp.x) < 13 && Math.abs(cp.z) < 15);
    g.roof.forEach((o) => (o.visible = roof)); g.ceil.forEach((o) => (o.visible = roof)); g.hutRoof.forEach((o) => (o.visible = !planish));
    if (c.vegetation) c.vegetation.group.visible = fl.trees && !planish;
    if (c.nature) c.nature.group.visible = !planish;
    if (f.roof !== roof) { f.roof = roof; c.renderer.shadowMap.needsUpdate = true; }
  }
}
