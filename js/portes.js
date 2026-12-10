// Portes à ouverture automatique : les battants du GLB sont regroupés autour de leur charnière
// (verre et poignées suivent le battant), et s'ouvrent quand le visiteur s'approche, se referment quand il s'éloigne.
import * as THREE from 'three';

const OPEN_AT = 3.4, CLOSE_AT = 4.2, ANGLE = THREE.MathUtils.degToRad(100);

// hinge : arête du battant où se trouve la charnière ; sign : sens de rotation (+ = vers +x pour un battant du côté z croissant)
const DOORS = [
  { id: 'Est', center: [11.63, 1.32], leaves: [
    { n: 'Porte_Est_battant_D', hinge: 'zmin', sign: +1 }, { n: 'Porte_Est_battant_G', hinge: 'zmax', sign: -1 } ] },
  { id: 'Ouest', center: [-11.63, 1.32], leaves: [
    { n: 'Porte_Ouest_battant_D', hinge: 'zmin', sign: -1 }, { n: 'Porte_Ouest_battant_G', hinge: 'zmax', sign: +1 } ] },
  // porte nord : s'ouvre vers l'intérieur de la salle (+z), pour ne pas rentrer dans la pièce annexe
  { id: 'nord', center: [0, -12.9], leaves: [
    { n: 'Porte_nord_battant_D', hinge: 'xmax', sign: +1 }, { n: 'Porte_nord_battant_G', hinge: 'xmin', sign: -1 } ] },
];

export function setupDoors(ctx) {
  const box = new THREE.Box3(), tmp = new THREE.Vector3();
  const doors = [];
  for (const def of DOORS) {
    const pivots = [];
    for (const L of def.leaves) {
      const leaf = ctx.root.getObjectByName(L.n);
      if (!leaf) continue;
      const parts = [leaf, ...['_verre', '_poignee'].map((s) => ctx.root.getObjectByName(L.n + s)).filter(Boolean)];
      ctx.root.updateMatrixWorld(true);
      box.setFromObject(leaf);
      const c = box.getCenter(tmp.clone());
      const p = c.clone();
      if (L.hinge === 'zmin') p.z = box.min.z; else if (L.hinge === 'zmax') p.z = box.max.z;
      else if (L.hinge === 'xmin') p.x = box.min.x; else p.x = box.max.x;
      const parent = leaf.parent, pivot = new THREE.Group();
      pivot.name = L.n + '_pivot';
      parent.add(pivot); pivot.position.copy(parent.worldToLocal(p.clone())); pivot.updateMatrixWorld(true);
      parts.forEach((o) => pivot.attach(o));
      pivots.push({ pivot, sign: L.sign });
    }
    if (pivots.length) doors.push({ def, pivots, a: 0, open: false });
  }

  const set = { on: true };
  ctx.ticks.push((dt) => {
    const feet = ctx.mode === 'visite' && ctx.visite ? ctx.visite.feet : null;
    let moving = false;
    for (const d of doors) {
      if (feet && set.on) {
        const dist = Math.hypot(feet.x - d.def.center[0], feet.z - d.def.center[1]);
        if (!d.open && dist < OPEN_AT) d.open = true; else if (d.open && dist > CLOSE_AT) d.open = false;
      } else d.open = false;
      const target = d.open ? 1 : 0;
      if (Math.abs(target - d.a) > 0.002) {
        d.a += (target - d.a) * (1 - Math.exp(-dt * 3.4));
        if (Math.abs(target - d.a) <= 0.002) d.a = target;
        const e = d.a * d.a * (3 - 2 * d.a);            // départ et arrivée doux
        for (const p of d.pivots) p.pivot.rotation.y = p.sign * ANGLE * e;
        moving = true;
      }
    }
    if (moving) ctx.renderer.shadowMap.needsUpdate = true;
  });
  return { doors, enable(v) { set.on = v; } };
}
