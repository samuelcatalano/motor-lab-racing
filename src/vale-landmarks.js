import * as T from 'three/webgpu';

// Posições fora das áreas de escape; o raio cobre toda a estrutura.
export function valeLandmarkPlacements(track) {
  if (track.id !== 'vale-do-cedro-v1') return [];
  return [
    {progress:.22, offset:-38, radius:4, kind:'observation'},
    {progress:.34, offset:32, radius:4, kind:'service'},
    {progress:.69, offset:-32, radius:4, kind:'stand'},
  ].map(item => {
    const {point, tangent} = track.at(item.progress, item.offset);
    return {...item, x:point.x, z:point.z, angle:Math.atan2(-tangent.x, -tangent.z)};
  });
}

// Corredores visuais abertos a partir da aproximação, não só ao redor do marco.
export function valeLandmarkClearings(track) {
  return valeLandmarkPlacements(track).map(mark => ({
    ...mark, approach:track.at(mark.progress - .045).point,
  }));
}

export function inValeLandmarkClearing(x, z, clearings) {
  return clearings.some(mark => {
    const dx = mark.x - mark.approach.x, dz = mark.z - mark.approach.z;
    const t = T.MathUtils.clamp(((x - mark.approach.x) * dx + (z - mark.approach.z) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(x - (mark.approach.x + t * dx), z - (mark.approach.z + t * dz)) < mark.radius + 4;
  });
}

export function addValeLandmarks(scene, track) {
  const placements = valeLandmarkPlacements(track);
  if (!placements.length) return;
  const steel = new T.MeshStandardMaterial({color:0x606b6d, roughness:.78, metalness:.25});
  const wall = new T.MeshStandardMaterial({color:0xa9aa96, roughness:.9, emissive:0x77785e, emissiveIntensity:.6});
  const roof = new T.MeshStandardMaterial({color:0x263c53, roughness:.8, metalness:.15});
  const yellow = new T.MeshStandardMaterial({color:0xd8b83d, roughness:.8});
  const geometry = new T.BoxGeometry(1, 1, 1);
  function box(group, material, size, position) {
    const mesh = new T.Mesh(geometry, material);
    mesh.scale.set(...size);
    mesh.position.set(...position);
    mesh.receiveShadow = true;
    mesh.castShadow = material === wall || material === roof;
    group.add(mesh);
  }
  for (const item of placements) {
    const group = new T.Group();
    group.name = 'Vale landmark: ' + item.kind;
    group.position.set(item.x, 0, item.z);
    group.rotation.y = item.angle;
    if (item.kind === 'observation') {
      for (const x of [-1.35,1.35]) for (const z of [-.8,.8]) box(group, steel, [.16,6.4,.16], [x,3.2,z]);
      box(group, steel, [3,.18,1.9], [0,4.85,0]);
      box(group, wall, [2.75,1.15,1.7], [0,5.48,0]);
      box(group, roof, [3.4,.18,2.2], [0,6.5,0]);
      box(group, yellow, [2.85,.16,.09], [0,6.04,.88]);
    } else if (item.kind === 'service') {
      box(group, wall, [4.2,2.5,2.4], [0,1.25,0]);
      box(group, roof, [4.6,.22,2.9], [0,2.6,0]);
      box(group, roof, [1.3,1.8,.08], [0,.9,1.24]);
      box(group, yellow, [4.2,.14,.09], [0,2.15,1.25]);
    } else {
      for (let row=0; row<3; row++) {
        box(group, steel, [5.8,.14,.65], [0,.35+row*.42,-.65+row*.58]);
        for (const x of [-2.5,2.5]) box(group, steel, [.12,.35+row*.42,.12], [x,(.35+row*.42)/2,-.65+row*.58]);
      }
      box(group, roof, [6.4,.20,2.6], [0,3.5,.1]);
      box(group, yellow, [6.3,.14,.10], [0,3.34,1.38]);
      for (const x of [-2.8,2.8]) for (const z of [-1,1.2]) box(group, roof, [.12,3.5,.12], [x,1.75,z]);
    }
    scene.add(group);
  }
}
