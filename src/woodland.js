import * as T from 'three/webgpu';
import {valeLandmarkClearings, inValeLandmarkClearing} from './vale-landmarks.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { random } from './surfaces.js';

// Rectangles in the 512 px RGBA leaf atlas, inset into transparent gutters.
const leaves = [
  [4, 4, 77, 264], [79, 4, 179, 210], [180, 8, 251, 193],
  [258, 15, 339, 193], [350, 4, 422, 217], [4, 316, 93, 510],
  [103, 291, 187, 509], [207, 301, 295, 510],
];

function branch(parts, start, end, lower, upper) {
  const length = start.distanceTo(end);
  const geometry = new T.CylinderGeometry(upper, lower, length, 8, 1, true);
  const axis = end.clone().sub(start).normalize();
  geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis));
  const middle = start.clone().lerp(end, .5);
  geometry.translate(middle.x, middle.y, middle.z);
  parts.push(geometry);
}

function treeGeometry(seed, leafCount, habit, distant) {
  const rng = random(seed), wood = [], tips = [];
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const trunk = [v(0,0,0), v(-.018,.22,.013), v(.025,.41,.004),
    v(.053,.62,-.037), v(.031,.81,-.063), v(.09,.98,-.055)];
  const radii = [.044,.032,.027,.017,.011,.003];
  for (let i = 1; i < trunk.length; i++) {
    branch(wood, trunk[i - 1], trunk[i], radii[i - 1], radii[i]);
  }
  for (let i = 0; i < 13; i++) {
    const tier = Math.floor(i / 4) + 1;
    const origin = trunk[tier].clone().lerp(trunk[tier + 1], .23 + rng() * .31);
    const angle = i * 2.39996 + rng() * .32;
    const reach = (.21 + rng() * .15) * (1 - tier * .105) * habit;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const elbow = origin.clone().add(v(dx * reach * .47, .12 + rng() * .05, dz * reach * .47));
    const end = elbow.clone().add(v(dx * reach * .57, .085 + rng() * .09, dz * reach * .57));
    branch(wood, origin, elbow, .017 - tier * .0027, .010 - tier * .0011);
    branch(wood, elbow, end, .010 - tier * .0011, .0018);
    for (const side of [-1, 1]) {
      const fork = elbow.clone().lerp(end, .38 + rng() * .33);
      const twig = fork.clone().add(v(-dz * side * reach * .39 + dx * reach * .28,
        .064 + rng() * .06, dx * side * reach * .39 + dz * reach * .28));
      if (!distant) branch(wood, fork, twig, .0045, .0012);
      tips.push({point: twig, radius: .071 + rng() * .034});
      tips.push({point: fork, radius: .062 + rng() * .026});
    }
    tips.push({point:end, radius:.079 + rng() * .037});
  }
  tips.push({point:trunk.at(-1),radius:.115});

  const positions = [], colors = [], normals = [], uv = [], indices = [];
  const center = new T.Vector3(), horizontal = new T.Vector3(), vertical = new T.Vector3();
  const vertex = new T.Vector3(), normal = new T.Vector3();
  const corners = [[-1,-1,0,0], [1,-1,1,0], [1,1,1,1], [-1,1,0,1]];
  if (!distant) corners.push([0,0,.5,.5]);
  for (let i = 0; i < leafCount; i++) {
    const {point, radius} = tips[i % tips.length];
    const phi = rng() * Math.PI * 2, lift = rng() * 2 - 1;
    const spread = radius * Math.cbrt(rng());
    const radial = Math.sqrt(1 - lift * lift);
    center.copy(point).add(v(Math.cos(phi) * radial * spread, lift * spread * .94,
      Math.sin(phi) * radial * spread));
    const swing = rng() * Math.PI * 2;
    const tilt = .20 + rng() * 1.18;
    const halfWidth = (.018 + rng() * .014) * (distant ? 1.5 : 1);
    const halfHeight = halfWidth * (1.15 + rng() * .7);
    horizontal.set(Math.cos(swing), 0, Math.sin(swing)).multiplyScalar(halfWidth);
    vertical.set(-Math.sin(swing) * Math.cos(tilt), Math.sin(tilt),
      Math.cos(swing) * Math.cos(tilt)).multiplyScalar(halfHeight);
    normal.crossVectors(horizontal, vertical).normalize();
    const [x0,y0,x1,y1] = leaves[Math.floor(rng() * leaves.length)];
    const u0 = x0 / 512, u1 = x1 / 512, v0 = 1 - y1 / 512, v1 = 1 - y0 / 512;
    // Crown edges receive more sky; leaves nearer the branches retain darker pockets.
    const shade = .48 + rng() * .32 + Math.min(1, Math.max(0, (center.y - .27) * 1.4)) * .24;
    const begin = positions.length / 3;
    for (const [x,y,u,w] of corners) {
      vertex.copy(center).addScaledVector(horizontal, x).addScaledVector(vertical, y);
      if (!x) vertex.addScaledVector(normal, halfWidth * .26);
      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(shade, shade * (.97 + .055 * lift), shade * (.87 + .065 * lift));
      uv.push(T.MathUtils.lerp(u0,u1,u), T.MathUtils.lerp(v0,v1,w));
    }
    if (distant) {
      indices.push(begin, begin + 1, begin + 2, begin, begin + 2, begin + 3);
    } else {
      for (let corner = 0; corner < 4; corner++) {
        indices.push(begin + corner, begin + (corner + 1) % 4, begin + 4);
      }
    }
  }
  const foliage = new T.BufferGeometry();
  foliage.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  foliage.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  foliage.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  foliage.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  foliage.setIndex(indices);
  const branches = mergeGeometries(wood);
  wood.forEach(piece => piece.dispose());
  return {foliage, branches};
}

export function addWoodland(scene, track, maps) {
  const rng = random(track.seed + 531);
  const clearings = valeLandmarkClearings(track);
  const stands = Array.from({length:5}, () => []);
  const colors = [0xd8d9a8, 0xb5d2ad, 0xd5c591, 0x9faf8f].map(hex => new T.Color(hex));
  const distantColors = [0xa3b8ae, 0x93aaa4, 0xb5b9a6].map(hex => new T.Color(hex));
  function plant(x, z, aroundTrack, distant = false) {
    const {distance, progress} = track.nearest(x,z);
    if (distance < 12 || (aroundTrack && distance > 43)) return;
    if (inValeLandmarkClearing(x, z, clearings)) return;
    // Trechos mais abertos revelam a camada distante entre bosques próximos.
    if (track.id === 'vale-do-cedro-v1' && aroundTrack && distance > 20
        && ((progress > .40 && progress < .51) || (progress > .76 && progress < .86))
        && Math.sin(x * .27 + z * .19) > .25) return;
    const pad = track.paddock;
    if (pad && z > pad.z - 12 && z < pad.z + 21 && x > pad.x - 29 && x < pad.x + 49) return;
    const size = (aroundTrack ? 3.7 : 4.8) + rng() * (aroundTrack ? 4.8 : 6.6);
    const tier = aroundTrack ? (distance < 22 ? 0 : 1) : 2;
    const variety = distant ? 3 + Math.floor(rng() * 2)
      : tier === 0 ? Math.floor(rng() * 3) : 1 + Math.floor(rng() * 3);
    const palette = distant ? distantColors : colors;
    const groveTone = .5 + .25 * (Math.sin(x * .09 + z * .063) + Math.sin(z * .13));
    const hue = Math.min(palette.length - 1, Math.floor((groveTone * .68 + rng() * .32) * palette.length));
    const tint = palette[hue].clone().multiplyScalar(.93 + rng() * .18);
    stands[variety].push({x,z,height:size * (.73 + rng() * .56),width:.58 + rng() * 1.02,
      yaw:rng() * Math.PI * 2, tint});
  }
  for (let i = 0; i < 123; i++) {
    const u = (i + rng() * .9) / 123;
    const grove = u + .015 * Math.sin(u * Math.PI * 16 + .4);
    const side = i % 3 === 0 ? -1 : 1;
    const {point} = track.at(grove, side * (13.1 + rng() ** 1.2 * 31));
    plant(point.x, point.z, true);
  }
  // Compress the angular spacing into groves, with openings between them in each depth band.
  for (let i = 0; i < 232; i++) {
    const angle = (i + rng() * .85) * Math.PI * 2 / 232;
    const grove = angle + .108 * Math.sin(angle * 7 + .6);
    const radius = 114 + rng() * 40 + 9 * Math.sin(angle * 3);
    plant(Math.cos(grove) * radius * 1.17, Math.sin(grove) * radius, false);
  }
  for (let i = 0; i < 184; i++) {
    const angle = (i + rng() * .85) * Math.PI * 2 / 184;
    const grove = angle + .14 * Math.sin(angle * 5 - .4);
    const radius = 158 + rng() * 45 + 12 * Math.sin(angle * 7);
    plant(Math.cos(grove) * radius * 1.12, Math.sin(grove) * radius, false, true);
  }
  const leafMaterial = new T.MeshStandardMaterial({
    map:maps.leaves, alphaTest:.35, side:T.DoubleSide,
    roughness:.93, vertexColors:true, color:0xf3f5e2, envMapIntensity:.66,
    emissive:0x546039, emissiveIntensity:.11,
  });
  maps.bark.wrapS = maps.bark.wrapT = T.RepeatWrapping;
  maps.bark.repeat.set(1, 2.8);
  const barkMaterial = new T.MeshStandardMaterial({map:maps.bark,color:0xa7a18e,roughness:.97});
  const obj = new T.Object3D();
  stands.forEach((trees, i) => {
    if (!trees.length) return;
    const {foliage, branches} = treeGeometry(
      track.seed + i * 93, [2600,2600,1650,650,320][i], [1.42,.74,1.62,1.04,1.34][i], i >= 3,
    );
    const canopy = new T.InstancedMesh(foliage, leafMaterial, trees.length);
    const trunks = new T.InstancedMesh(branches, barkMaterial, trees.length);
    trees.forEach(({x,z,height,width,yaw,tint}, index) => {
      obj.position.set(x, -.035, z);
      obj.rotation.y = yaw;
      obj.scale.set(height * width, height, height * width);
      obj.updateMatrix();
      canopy.setMatrixAt(index,obj.matrix);
      trunks.setMatrixAt(index,obj.matrix);
      canopy.setColorAt(index,tint);
    });
    canopy.castShadow = trunks.castShadow = i < 3;
    canopy.receiveShadow = trunks.receiveShadow = true;
    scene.add(canopy,trunks);
  });
}
