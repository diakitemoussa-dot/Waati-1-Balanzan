// Ventilateurs de plafond (ils tournent) et éclairage intérieur des spots LED.
import * as THREE from 'three';

export function setupFans(ctx) {
  const fans = [];
  ctx.root.traverse((o) => { if (/^Ventilateur_\d+$/.test(o.name)) fans.push(o); });
  fans.forEach((f, i) => { f.userData.speed = 2.6 + (i % 3) * 0.25; });
  let on = true;
  ctx.ticks.push((dt) => { if (on) for (const f of fans) f.rotation.y += f.userData.speed * dt; });
  return { fans, set: (v) => { on = v; } };
}

export function setupLights(ctx, spots) {
  // spots[i] = [x, y, z] en coordonnées Blender → glTF : (x, z, -y)
  const pts = spots.map(([x, y, z]) => new THREE.Vector3(x, z, -y));
  const xs = [...new Set(pts.map((p) => p.x.toFixed(2)))], zs = [...new Set(pts.map((p) => p.z.toFixed(2)))];
  const group = new THREE.Group(); group.name = 'LUMIERES_SPOTS';
  // une lampe ponctuelle sur deux rangées (12 au lieu de 20) : même rendu, bien moins coûteux
  const picks = pts.filter((p) => zs.indexOf(p.z.toFixed(2)) % 2 === 0 && true);
  const lights = [];
  for (const p of picks.length >= 8 ? picks : pts) {
    const l = new THREE.PointLight('#eef4ff', 6.5, 14, 1.5);
    l.position.set(p.x, p.y - 0.25, p.z);
    group.add(l); lights.push(l);
  }
  ctx.scene.add(group);
  const lampMats = [];
  ctx.root.traverse((o) => { if (o.isMesh && o.material?.name === 'lampe_froide' && !lampMats.includes(o.material)) lampMats.push(o.material); });
  return {
    group, lights,
    set(v) {
      lights.forEach((l) => (l.visible = v));
      lampMats.forEach((m) => (m.emissiveIntensity = v ? 2.6 : 0));
    },
  };
}
