// Plan de dessus : caméra orthographique, nord en haut, étiquettes cliquables qui mènent en visite.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class Plan {
  constructor(ctx, labels) {
    this.ctx = ctx; this.labels = labels;
    this.cam = new THREE.OrthographicCamera(-40, 40, 25, -25, 1, 600);
    this.cam.up.set(0, 0, -1);                              // nord (z négatif) en haut de l'écran
    this.cam.position.set(-12, 300, 0); this.cam.lookAt(-12, 0, 0);
    this.controls = new OrbitControls(this.cam, ctx.canvas);
    this.controls.enableRotate = false; this.controls.screenSpacePanning = true;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.target.set(-12, 0, 0); this.controls.minZoom = 0.35; this.controls.maxZoom = 14;
    this.controls.enabled = false;
    this.world = 90;                                         // largeur du monde visible au zoom 1 (m)
    this.host = document.getElementById('labels');
    this.els = labels.map((l) => {
      const e = document.createElement('button');
      e.className = 'lab' + (l.cls ? ' ' + l.cls : ''); e.textContent = l.text; e.type = 'button';
      e.addEventListener('click', () => ctx.goTo(l));
      this.host.appendChild(e); return e;
    });
    this.v = new THREE.Vector3();
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight, asp = w / h, half = this.world / 2;
    this.cam.left = -half; this.cam.right = half; this.cam.top = half / asp; this.cam.bottom = -half / asp;
    this.cam.updateProjectionMatrix();
  }

  enable() { this.controls.enabled = true; this.host.hidden = false; this.resize(); }
  disable() { this.controls.enabled = false; this.host.hidden = true; }

  update() {
    this.controls.update();
    if (!this.controls.enabled) return;
    const W = innerWidth, H = innerHeight;
    this.labels.forEach((l, i) => {
      this.v.set(l.at[0], 0, l.at[1]).project(this.cam);
      const el = this.els[i];
      el.style.left = ((this.v.x + 1) / 2) * W + 'px';
      el.style.top = ((1 - this.v.y) / 2) * H + 'px';
      el.style.display = this.v.x < -1.05 || this.v.x > 1.05 || this.v.y < -1.05 || this.v.y > 1.05 ? 'none' : '';
    });
  }
}
