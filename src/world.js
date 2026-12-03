import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildKart } from './kart-view.js';
import { spawn } from './drive.js';
import { cockpitFov, helmetLayer, makeCockpit } from './cockpit.js';
import { random, surfaceMaps } from './surfaces.js';
import { gravelOuterOffset } from './track-surfaces.js';
import { gridMarkings } from './track-finishes.js';
import { addWoodland } from './woodland.js';
import { addValeLandmarks, valeLandmarkClearings, inValeLandmarkClearing } from './vale-landmarks.js';
import { addPaddock } from './paddock-view.js';
import { addTireTrail } from './tire-trail.js';
import { addTracksideDetails } from './trackside-view.js';
import { addStartGantry } from './start-gantry.js';
import { addTrackLighting, fadeSeconds } from './track-lighting.js';
import { addRain, addWaterBeading, approach } from './weather-effects.js';
import { addCollisionEffects } from './collision-effects.js';
import { times } from './conditions.js';
import { makeContactShadow } from './contact-shadow.js';
import { createTrackGraphicsPipeline } from './track-graphics-pipeline.js';
import { createFxPbrController } from './fx-materials.js';
import {
  abs, attribute, cameraPosition, clamp, dFdx, dFdy, dot, exp, float, floor, fract, fwidth,
  length, materialColor, materialEmissive, materialNormal, materialRoughness, max, mix,
  normalize, positionLocal, pow, smoothstep, sin, texture, uniform, uv, vec2, vec3,
} from 'three/tsl';

const material = (color, roughness = .8, metalness = 0) =>
  new T.MeshStandardMaterial({color, roughness, metalness});
function wetSurface(mat, wetness, tint, colorMix, roughness, roughnessMix) {
  mat.colorNode = materialColor.mul(mix(vec3(1), tint, wetness.mul(colorMix)));
  mat.roughnessNode = mix(materialRoughness, float(roughness), wetness.mul(roughnessMix));
  return mat;
}
const box = (parent, mat, size, position) => {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), mat);
  mesh.position.set(...position);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};
function ribbon(scene, track, mat, a, b, y, from = 0, to = 1, steps = track.count, stripUV = false) {
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= steps; i++) {
    const u = T.MathUtils.lerp(from, to, i / steps);
    for (const edge of [a, b]) {
      // A borda pode ser uma função (progresso, fração do trecho) para contornos irregulares.
      const offset = typeof edge === 'function' ? edge(u, i / steps) : edge;
      const {point} = track.at(u, offset);
      positions.push(point.x, y, point.z);
      if (stripUV) uv.push(edge === a ? 0 : 1, i / steps);
      else uv.push(point.x / 5, point.z / 5);
    }
    if (i < steps) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
function beveledKerb(group, track, mat, curb, steps) {
  const positions = [], uv = [], indices = [];
  // Keep signed offsets ascending on both sides so the ribbon faces upward.
  const offsets = curb.side > 0
    ? [curb.innerOffset, curb.innerOffset + .065, curb.outerOffset - .065, curb.outerOffset]
    : [-curb.outerOffset, -(curb.outerOffset - .065), -(curb.innerOffset + .065), -curb.innerOffset];
  const heights = [.008, .033, .033, .008];
  const metres = (curb.to - curb.from) * track.length;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, progress = T.MathUtils.lerp(curb.from, curb.to, t);
    for (let j = 0; j < offsets.length; j++) {
      const {point} = track.at(progress, offsets[j]);
      positions.push(point.x, heights[j], point.z);
      uv.push(j / (offsets.length - 1), t * metres / 2);
    }
    if (i === steps) continue;
    const row = i * offsets.length;
    for (let j = 0; j < offsets.length - 1; j++) {
      const a = row + j, b = row + j + 1, c = row + offsets.length + j, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, mat);
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
function terrain(scene, track, anisotropy, forest, grassMaps, photoHorizon, wetness) {
  const rng = random(track.seed);
  const groundMaps = grassMaps ?? surfaceMaps([91, 109, 61], track.seed, 45, anisotropy);
  const repeats = grassMaps ? 550 / 1.4 : 112;
  for (const map of Object.values(groundMaps)) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.setScalar(repeats);
    map.anisotropy = anisotropy;
  }
  const grass = wetSurface(new T.MeshStandardNodeMaterial({
    ...groundMaps,
    bumpScale: .055,
    normalScale: new T.Vector2(.62, .62),
    roughness: .98,
    vertexColors: true,
  }), wetness, vec3(.78,.83,.84), .32, .86, .62);
  const meadow = new T.PlaneGeometry(550, 550, 140, 140).rotateX(-Math.PI / 2);
  const meadowPositions = meadow.attributes.position;
  const grassColors = [];
  const patchColor = new T.Color();
  const dryGrass = new T.Color(1.08, .97, .66);
  for (let i = 0; i < meadowPositions.count; i++) {
    const x = meadowPositions.getX(i), z = meadowPositions.getZ(i);
    const patch = .5 + .23 * Math.sin(x * .11 + z * .034)
      + .18 * Math.cos(z * .14 + x * .084) + .09 * Math.cos((x - z) * .19);
    // Manchas secas (palha) e ruído por vértice quebram a repetição do gramado.
    const dry = T.MathUtils.smoothstep(Math.sin(x * .047 - z * .061) * Math.cos(z * .039 + x * .023)
      + .35 * Math.sin((x + z) * .17), .35, .95);
    const jitter = (rng() - .5) * .12;
    patchColor.setRGB(.71 + .29 * patch + jitter, .65 + .35 * patch + jitter, .48 + .39 * patch + jitter * .5);
    patchColor.lerp(dryGrass, dry * .45);
    grassColors.push(patchColor.r, patchColor.g, patchColor.b);
  }
  meadow.setAttribute('color', new T.Float32BufferAttribute(grassColors, 3));
  const ground = new T.Mesh(meadow, grass);
  ground.position.y = -.045;
  ground.receiveShadow = true;
  scene.add(ground);

  if (!photoHorizon) {
    const mountains = new T.PlaneGeometry(1800, 1800, 164, 164);
    mountains.rotateX(-Math.PI / 2);
    const pos = mountains.attributes.position;
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const radius = Math.hypot(x * .85, z);
      const angle = Math.atan2(z, x);
      const edge = T.MathUtils.smoothstep(radius, 153, 420);
      const summit = .5 + .23 * Math.sin(angle * 7 + radius * .012)
        + .16 * Math.cos(angle * 13 - radius * .019);
      const foothills = 23 * Math.exp(-(((radius - 247) / 78) ** 2))
        * (.68 + .32 * Math.sin(angle * 5 - 1));
      const ridge = 147 * summit * Math.exp(-(((radius - 415 - 52 * Math.sin(angle * 3)) / 159) ** 2));
      const gullies = 6.5 * Math.sin((x + z) * .052 + Math.cos(z * .024) * 1.7)
        * Math.cos(x * .065 - z * .035);
      const detail = 1.7 * Math.cos((x - z) * .189) * Math.sin(z * .187 + x * .055);
      pos.setY(i, -.25 + edge * (foothills + ridge * .73 + gullies + detail));
      const climate = T.MathUtils.smoothstep(radius, 180, 460);
      const hue = T.MathUtils.lerp(.242, .337, climate);
      const exposure = .46 + .21 * Math.sin(x * .093 + z * .071) + .13 * Math.cos(z * .16 - x * .034);
      const scrub = .5 + .27 * Math.cos(x * .039 - z * .031) * Math.sin(z * .049);
      const color = patchColor.setHSL(hue + (scrub - .5) * .062,
        .26 + scrub * .19, .079 + summit * .042 + exposure * .029 + scrub * .039 + rng() * .012);
      colors.push(color.r, color.g, color.b);
    }
    mountains.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    mountains.computeVertexNormals();
    scene.add(new T.Mesh(mountains, new T.MeshStandardMaterial({vertexColors:true})));
  }

  if (forest) addWoodland(scene, track, forest);
  else addFallbackTrees(scene, track, rng);

  addVerge(scene, track, rng, wetness);
}

function addFallbackTrees(scene, track, rng) {
  const trees = [];
  const clearings = valeLandmarkClearings(track);
  for (let i = 0; i < 1750; i++) {
    const x = (rng() - .5) * 560, z = (rng() - .5) * 500;
    if (Math.hypot(x * .85, z) > 167 || track.nearest(x, z).distance < 13) continue;
    if (inValeLandmarkClearing(x, z, clearings)) continue;
    const pad = track.paddock;
    if (pad && Math.abs(z - pad.z) < 24 && x > pad.x - 25 && x < pad.x + 44) continue;
    trees.push({x, z, size: 2.8 + rng() * 5});
  }
  const bark = new T.InstancedMesh(new T.CylinderGeometry(.095, .22, 1, 7),
    material(0x594434), trees.length);
  const crown = new T.IcosahedronGeometry(1, 3);
  const vertices = crown.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const scale = 1 + .13 * Math.sin(x * 9 + z * 4) * Math.cos(y * 10 - z * 7)
      + .04 * Math.sin(z * 25 + y * 12);
    vertices.setXYZ(i, x * scale, y * scale, z * scale);
  }
  crown.computeVertexNormals();
  const normals = crown.attributes.normal;
  const radial = new T.Vector3(), normal = new T.Vector3();
  for (let i = 0; i < vertices.count; i++) {
    radial.fromBufferAttribute(vertices, i).normalize();
    normal.fromBufferAttribute(normals, i).lerp(radial, .68).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  const leaf = new T.InstancedMesh(crown, material(0xffffff), trees.length * 5);
  const obj = new T.Object3D();
  trees.forEach(({x,z,size}, i) => {
    obj.position.set(x, size * .25, z);
    obj.scale.set(size * .35, size * .5, size * .35);
    obj.updateMatrix();
    bark.setMatrixAt(i, obj.matrix);
    for (let j = 0; j < 5; j++) {
      const offset = j ? (.18 + rng() * .10) * size : 0;
      obj.position.set(x + Math.cos(j * 1.57) * offset,
        size * (j ? .57 + rng() * .19 : .82), z + Math.sin(j * 1.57) * offset);
      const radius = size * (j ? .22 + rng() * .07 : .29);
      obj.scale.set(radius, radius * 1.15, radius * .93);
      obj.rotation.y = rng() * 6;
      obj.updateMatrix();
      leaf.setMatrixAt(i * 5 + j, obj.matrix);
      leaf.setColorAt(i * 5 + j, new T.Color().setHSL(.23 + rng() * .045, .29 + rng() * .16, .105 + rng() * .10));
    }
  });
  bark.castShadow = leaf.castShadow = leaf.receiveShadow = true;
  scene.add(bark, leaf);
}

function addVerge(scene, track, rng, wetness) {
  const obj = new T.Object3D();
  const grassBlades = new T.BufferGeometry();
  const blades = [];
  for (let i = 0; i < 9; i++) {
    const x = (rng() - .5) * .17, z = (rng() - .5) * .17;
    const h = .06 + rng() * .18, sweep = (rng() - .5) * .10;
    const dx = (rng() - .5) * .016, dz = (rng() - .5) * .016;
    const rootL = [x - dx, 0, z - dz], rootR = [x + dx, 0, z + dz];
    const foldL = [x + sweep * .35 - dx * .65, h * .64, z - dz * .65];
    const foldR = [x + sweep * .35 + dx * .65, h * .64, z + dz * .65];
    const tip = [x + sweep, h, z + .035];
    blades.push(...rootL,...rootR,...foldL,...foldL,...rootR,...foldR,...foldL,...foldR,...tip);
  }
  grassBlades.setAttribute('position', new T.Float32BufferAttribute(blades, 3));
  grassBlades.computeVertexNormals();
  const bladeMaterial = wetSurface(new T.MeshStandardNodeMaterial({
    color:0xffffff, side:T.DoubleSide, roughness:1,
  }), wetness, vec3(.76,.82,.82), .24, .9, .5);
  const limit = 4800;
  const verge = new T.InstancedMesh(grassBlades, bladeMaterial, limit);
  const bladeColor = new T.Color();
  let count = 0;
  for (let i = 0; i < limit; i++) {
    const offset = (track.width / 2 + .61 + rng() ** 1.5 * 5) * (i % 2 ? -1 : 1);
    const progress = rng();
    const {point} = track.at(progress, offset);
    const yaw = rng() * Math.PI * 2;
    const runoffDepth = T.MathUtils.clamp((Math.abs(offset) - track.width / 2 - .61) / 5, 0, 1);
    const patch = .5 + .5 * Math.sin(point.x * .35 + point.z * .14) * Math.cos(point.z * .28 - point.x * .19);
    const bladeScale = (.27 + rng() * .45) * (.75 + patch * .55 + runoffDepth * .14);
    bladeColor.setHSL(
      .184 + rng() * .04 + patch * .037,
      .28 + rng() * .16,
      .135 + rng() * .10 + patch * .036,
    );
    if (track.surfaces.classify(progress, offset) !== 'grass') continue;
    obj.position.copy(point);
    obj.rotation.y = yaw;
    obj.scale.set(bladeScale, bladeScale * (.85 + patch * .63), bladeScale);
    obj.updateMatrix();
    verge.setMatrixAt(count, obj.matrix);
    verge.setColorAt(count, bladeColor);
    count++;
  }
  verge.count = count;
  verge.receiveShadow = true;
  scene.add(verge);
}
function tireBarriers(scene, track, tyres) {
  const stacks = track.surfaces.barriers.filter(barrier => barrier.kind === 'tire');
  if (!stacks.length) return;
  // Camada de baixo: pneu hard. Camada de cima: medium e soft alternados por grupo de cinco pilhas.
  tyres.hard.geometry.computeBoundingBox();
  const width = tyres.hard.geometry.boundingBox.max.y * 2;
  const groups = {hard: [], medium: [], soft: []};
  stacks.forEach((barrier, i) => {
    groups.hard.push([barrier.point, width / 2]);
    groups[Math.floor(i / 5) % 2 ? 'soft' : 'medium'].push([barrier.point, width * 1.5]);
  });
  const baseline = new T.Group();
  const culled = new T.Group();
  culled.visible = false;
  scene.add(baseline, culled);
  const obj = new T.Object3D();
  function batch(parent, geometry, material, placements) {
    if (!placements.length) return;
    const barriers = new T.InstancedMesh(geometry, material, placements.length);
    placements.forEach(([point, y], index) => {
      obj.position.set(point.x, y, point.z);
      obj.updateMatrix();
      barriers.setMatrixAt(index, obj.matrix);
    });
    barriers.castShadow = barriers.receiveShadow = true;
    parent.add(barriers);
  }
  for (const [name, placements] of Object.entries(groups)) {
    const {geometry, material} = tyres[name];
    batch(baseline, geometry, material, placements);
    // A track-wide instance batch intersects every camera and shadow frustum.
    // Local batches reuse the exact model and let both passes reject whole sectors.
    const cells = new Map();
    for (const placement of placements) {
      const [point] = placement;
      const key = Math.floor(point.x / 24) + ',' + Math.floor(point.z / 24);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(placement);
    }
    for (const cell of cells.values()) batch(culled, geometry, material, cell);
  }
  return enabled => {
    baseline.visible = !enabled;
    culled.visible = enabled;
  };
}

// A strip in world coordinates keeps the photographed aggregate at a constant size.
function roadHash(point) {
  return fract(sin(dot(point, vec2(91.7, 278.3))).mul(38761.13));
}

function roadNoise(point) {
  const cell = floor(point);
  const offset = fract(point);
  const smoothed = offset.mul(offset).mul(vec2(3).sub(offset.mul(2)));
  const a = mix(roadHash(cell), roadHash(cell.add(vec2(1, 0))), smoothed.x);
  const b = mix(roadHash(cell.add(vec2(0, 1))), roadHash(cell.add(vec2(1, 1))), smoothed.x);
  return mix(a, b, smoothed.y);
}

export function roadMaterial(track, anisotropy, road, roadDetail, wetness, rainClock, reflections, pbr) {
  const maps=road ?? surfaceMaps([62, 62, 60], track.seed + 2, 36, anisotropy);
  for (const map of Object.values(maps)) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.setScalar(2.45);
    map.anisotropy = anisotropy;
  }
  if (roadDetail) for (const map of Object.values(roadDetail)) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = anisotropy;
  }
  const asphalt = new T.MeshStandardNodeMaterial({
    ...maps, bumpScale:.09, color: 0xb8bcb9, roughness: .94,
    normalScale: new T.Vector2(.74, .74), envMapIntensity: .43,
  });
  const uvRoad = uv();
  const lane = abs(attribute('lane'));
  const broad = roadNoise(uvRoad.mul(.34)).mul(.64).add(roadNoise(uvRoad.mul(1.18)).mul(.36));
  const travelled = float(1).sub(smoothstep(.20, .69, lane));
  const polished = travelled.mul(float(.43).add(broad.mul(.50)));
  const shoulder = smoothstep(.77, 1, lane);
  const spots = roadNoise(uvRoad.mul(2.9));
  let colorFactor = float(.86).add(broad.mul(.32)).sub(polished.mul(.24));
  colorFactor = colorFactor.mul(float(1).sub(smoothstep(.75, .93, spots).mul(.13)));
  colorFactor = mix(colorFactor, colorFactor.mul(vec3(1.14, 1.07, .91)), shoulder.mul(.53));

  if (roadDetail) {
    const wornUv = vec2(
      uvRoad.x.mul(.93).add(uvRoad.y.mul(.37)),
      uvRoad.x.mul(-.37).add(uvRoad.y.mul(.93)),
    ).mul(.092);
    const agedSurface = texture(roadDetail.wear, wornUv).rgb;
    const worn = dot(agedSurface, vec3(.2126, .7152, .0722));
    const aggregateUv = uvRoad.mul(1.84).add(vec2(.12, .36));
    const grain = dot(texture(roadDetail.aggregate, aggregateUv).rgb, vec3(.2126, .7152, .0722));
    colorFactor = colorFactor.mul(mix(.70, 1.25, smoothstep(.075, .22, worn)));
    colorFactor = colorFactor.mul(clamp(float(.78).add(grain.mul(10)), .74, 1.30));
  }

  const roadPosition = positionLocal.xz;
  // Agregado: grãos claros e escuros de ~2 cm que somem com a distância para não cintilar.
  const grainTiles = roadPosition.mul(52);
  const grainSeed = roadHash(floor(grainTiles));
  const grainFade = float(1).sub(smoothstep(.35, .9, length(fwidth(grainTiles))));
  const speck = smoothstep(.91, .97, grainSeed).mul(.24)
    .sub(float(1).sub(smoothstep(.03, .10, grainSeed)).mul(.18));
  colorFactor = colorFactor.mul(float(1).add(speck.mul(grainFade)));
  // Manchas de pneu e óleo, mais fortes no trecho mais usado da pista.
  const stain = smoothstep(.58, .82, roadNoise(roadPosition.mul(.11)).mul(.7)
    .add(roadNoise(roadPosition.mul(.53)).mul(.3)));
  colorFactor = colorFactor.mul(float(1).sub(stain.mul(float(.09).add(travelled.mul(.16)))));
  const terrain = vec2(
    roadPosition.x.mul(.82).add(roadPosition.y.mul(.57)),
    roadPosition.x.mul(-.57).add(roadPosition.y.mul(.82)),
  );
  const seep = roadNoise(terrain.mul(vec2(.21, .51))).mul(.67)
    .add(roadNoise(roadPosition.mul(1.12)).mul(.33));
  // Keep a damp sheen across the lane, with sharper, more reflective local puddles.
  const pool = smoothstep(.39, .72, seep.add(shoulder.mul(.10)));
  const wetAmount = clamp(float(.24).add(pool.mul(.64))
    .add(smoothstep(.48, .90, spots).mul(.12)), .24, 1);
  const water = wetness.mul(wetAmount);
  colorFactor = colorFactor.mul(mix(vec3(1), vec3(.49, .55, .61), water));

  const tiles = roadPosition.mul(4);
  const cell = floor(tiles);
  const phase = fract(rainClock.mul(1.76).add(roadHash(cell)));
  const rippleOffset = vec2(
    roadHash(cell.add(vec2(31, 11))),
    roadHash(cell.add(vec2(61, 73))),
  ).mul(.49).add(.26);
  const distance = length(fract(tiles).sub(rippleOffset));
  let ripple = float(1).sub(smoothstep(.011, .044, abs(distance.sub(phase.mul(.28)))))
    .mul(float(1).sub(phase)).mul(pool);
  ripple = ripple.mul(float(1).sub(smoothstep(.045, .18, length(fwidth(tiles)))));

  let sheen = vec3(0);
  const pointOnRoad = vec3(roadPosition.x, .008, roadPosition.y);
  const viewDirection = normalize(cameraPosition.sub(pointOnRoad));
  const mirror = vec3(viewDirection.x.negate(), viewDirection.y, viewDirection.z.negate());
  for (const lamp of reflections.lampPoints.value) {
    const beam = uniform(lamp).sub(pointOnRoad);
    const distanceToLamp = length(beam);
    const source = beam.div(max(distanceToLamp, .001));
    const span = normalize(vec2(source.z, source.x.negate()).add(.00001));
    const sideways = dot(mirror.xz.sub(source.xz), span);
    const vertical = mirror.y.sub(source.y);
    const reflectionGrain = spots.mul(.68).add(ripple.mul(.32));
    let streak = exp(sideways.mul(sideways).mul(float(5700).add(reflectionGrain.mul(6200))).negate()
      .sub(vertical.mul(vertical).mul(float(31).add(reflectionGrain.mul(23)))));
    streak = streak.mul(float(1).sub(smoothstep(27,63,distanceToLamp)));
    sheen = sheen.add(vec3(.56,.69,.92).mul(streak)
      .mul(float(.14).add(reflectionGrain.mul(.28)))
      .mul(float(.38).add(pool.mul(.62))).mul(water).mul(water));
  }
  sheen = sheen.mul(reflections.lampReflectionNode);

  asphalt.colorNode = materialColor.mul(colorFactor);
  asphalt.roughnessNode = mix(
    clamp(materialRoughness.mul(.77).add(.13).add(spots.mul(.09)).sub(polished.mul(.17)), .52, .99),
    float(.105).add(spots.mul(.10)).sub(pool.mul(.035)),
    water.mul(.96),
  );
  asphalt.normalNode = normalize(materialNormal.add(vec3(dFdx(ripple), dFdy(ripple), 0).mul(water).mul(.53)));
  asphalt.emissiveNode = materialEmissive.add(sheen);
  pbr?.apply(asphalt, {surface:'asphalt', wetness:water});
  return asphalt;
}

function cornerWear(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const rng = random(seed + 31);
  // Narrow, irregular streaks overlap, leaving gaps where rubber hasn't built up.
  for (let i = 0; i < 95; i++) {
    const x = 9 + rng() * 46, y = -26 + rng() * 154;
    const width = 1 + rng() * 5, length = 12 + rng() * 55;
    const fade = ctx.createLinearGradient(0,y,0,y+length);
    fade.addColorStop(0,'rgba(18,16,14,0)');
    fade.addColorStop(.35,'rgba(18,16,14,.13)');
    fade.addColorStop(.68,'rgba(18,16,14,.19)');
    fade.addColorStop(1,'rgba(18,16,14,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(x,y,width,length);
  }
  ctx.globalCompositeOperation = 'destination-in';
  const falloff = ctx.createLinearGradient(0,0,0,128);
  falloff.addColorStop(0,'#0000');
  falloff.addColorStop(.24,'#000');
  falloff.addColorStop(.78,'#000');
  falloff.addColorStop(1,'#0000');
  ctx.fillStyle = falloff;
  ctx.fillRect(0,0,64,128);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map, transparent:true, depthWrite:false, roughness:.97 });
}

function wornRoadPaint(seed, anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f9f7ee';
  ctx.fillRect(0,0,128,128);
  const rng = random(seed + 628);
  for (let i = 0; i < 890; i++) {
    ctx.fillStyle = rng() > .25 ? '#4b494522' : '#302e2857';
    ctx.fillRect(rng()*128,rng()*128,.5+rng()*2,.5+rng()*2.8);
  }
  // Desgaste: falhas alongadas onde a tinta saiu e o asfalto aparece.
  for (let i = 0; i < 22; i++) {
    ctx.fillStyle = `rgba(70,68,63,${.18 + rng() * .3})`;
    ctx.beginPath();
    ctx.ellipse(rng()*128, rng()*128, 1 + rng() * 4, 4 + rng() * 14, rng() * .4 - .2, 0, Math.PI * 2);
    ctx.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.setScalar(6);
  map.anisotropy = anisotropy;
  return map;
}

// Zebra: u atravessa a fita, v corre ao longo dela (metade vermelha, metade branca).
function kerbTexture(seed, anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c93428';
  ctx.fillRect(0, 0, 32, 64);
  ctx.fillStyle = '#f6f4ed';
  ctx.fillRect(0, 64, 32, 64);
  // Borda arredondada da zebra fica um pouco mais escura.
  const lip = ctx.createLinearGradient(0, 0, 32, 0);
  lip.addColorStop(0, 'rgba(0,0,0,.28)');
  lip.addColorStop(.18, 'rgba(0,0,0,0)');
  lip.addColorStop(.82, 'rgba(0,0,0,0)');
  lip.addColorStop(1, 'rgba(0,0,0,.28)');
  ctx.fillStyle = lip;
  ctx.fillRect(0, 0, 32, 128);
  const rng = random(seed + 977);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = rng() > .3 ? 'rgba(40,36,32,.17)' : 'rgba(25,22,20,.37)';
    ctx.fillRect(rng() * 32, rng() * 128, .6 + rng() * 1.8, .6 + rng() * 3.5);
  }
  const map = new T.CanvasTexture(canvas);
  const bumpMap = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  bumpMap.colorSpace = T.NoColorSpace;
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = anisotropy;
  }
  return {map, bumpMap};
}

// Brita: grãos claros e escuros sobre fundo bege acinzentado; o mesmo canvas serve de relevo.
function gravelMaps(seed, anisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8b8376';
  ctx.fillRect(0, 0, 128, 128);
  const rng = random(seed + 4127);
  const tones = ['#d2cbbd', '#bdb5a6', '#a39b8c', '#6c655b', '#57514a', '#c9b89a'];
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
    ctx.beginPath();
    ctx.ellipse(rng() * 128, rng() * 128, .6 + rng() * 1.3, .5 + rng() * 1.1, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Larger clasts break up the fine grain so the runoff reads clearly at racing speed.
  for (let i = 0; i < 230; i++) {
    ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
    ctx.beginPath();
    ctx.ellipse(rng() * 128, rng() * 128, 1.3 + rng() * 2.5, .7 + rng() * 1.4,
      rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = colorSpace => {
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = colorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.setScalar(3.5);
    map.anisotropy = anisotropy;
    return map;
  };
  return {map: texture(T.SRGBColorSpace), bumpMap: texture(T.NoColorSpace)};
}

function gravelTraps(scene, track, anisotropy, wetness) {
  const mat = wetSurface(new T.MeshStandardNodeMaterial({...gravelMaps(track.seed, anisotropy), bumpScale:.095, roughness:.99}),
    wetness, vec3(.63,.69,.75), .42, .68, .72);
  const group = new T.Group();
  for (const zone of track.surfaces.gravel) {
    const steps = Math.ceil((zone.to - zone.from) * track.length / 1.1);
    const outer = progress => gravelOuterOffset(zone, progress);
    const inner = zone.side * zone.innerOffset;
    if (zone.side < 0) ribbon(group, track, mat, outer, inner, -.02, zone.from, zone.to, steps);
    else ribbon(group, track, mat, inner, outer, -.02, zone.from, zone.to, steps);
  }
  const parts = group.children.map(mesh => mesh.geometry);
  if (!parts.length) return;
  const trap = new T.Mesh(mergeGeometries(parts), mat);
  trap.receiveShadow = true;
  scene.add(trap);
  parts.forEach(geometry => geometry.dispose());
}

function circuit(scene, track, anisotropy, road, roadDetail, wetness, rainClock, reflections, barrierTyres, pbr) {
  const half = track.width / 2;
  const asphalt = ribbon(scene, track,
    roadMaterial(track, anisotropy, road, roadDetail, wetness, rainClock, reflections, pbr), -half, half, .008);
  const lane = new Float32Array(asphalt.geometry.attributes.position.count);
  for (let i = 0; i < lane.length; i++) lane[i] = i % 2 ? 1 : -1;
  asphalt.geometry.setAttribute('lane', new T.BufferAttribute(lane,1));
  const edgeGravel = wetSurface(new T.MeshStandardNodeMaterial({
    ...surfaceMaps([107, 101, 80], track.seed + 59, 45, anisotropy),
    bumpScale: .057, roughness:.98,
  }), wetness, vec3(.63,.69,.75), .34, .76, .60);
  for (const side of [-1, 1]) {
    const a = half * side;
    const b = (half + .23) * side;
    ribbon(scene, track, edgeGravel, Math.min(a,b), Math.max(a,b), -.012);
  }
  gravelTraps(scene, track, anisotropy, wetness);
  const rubber = cornerWear(track.seed);
  const markings = new T.Group();
  const paintWear = wornRoadPaint(track.seed, anisotropy);
  const white = new T.MeshStandardMaterial({color:0xe7e6dd,map:paintWear,roughness:.92});
  for (const side of [-1, 1]) {
    const a = side * (half - .16);
    ribbon(markings, track, white, Math.min(a, a + side * .08),
      Math.max(a, a + side * .08), .018);
  }
  // Zebras só no lado interno das curvas detectadas pela curvatura; uma fita por curva,
  // listras pela textura (1 m vermelho + 1 m branco). polygonOffset evita z-fighting.
  const kerb = wetSurface(new T.MeshStandardNodeMaterial({
    ...kerbTexture(track.seed, anisotropy), roughness:.86, bumpScale:.012,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2,
  }), wetness, vec3(.68,.74,.78), .32, .56, .68);
  for (const curb of track.surfaces.curbs) {
    const metres = (curb.to - curb.from) * track.length;
    beveledKerb(markings, track, kerb, curb, Math.ceil(metres / .6));
  }
  const charcoal = material(0x252629);
  for (let i = 0; i < 16; i++) {
    const a = -half + i * track.width / 16;
    for (let row = 0; row < 2; row++) {
      ribbon(markings, track, (i + row) % 2 ? white : charcoal, a,
        a + track.width / 16, .02, row * .48 / track.length,
        (row + 1) * .48 / track.length, 1);
    }
  }

  // Borracha acumulada no lado interno de cada curva detectada.
  for (const {from, to, side} of track.corners) {
    const lane = side * track.width * .175;
    for (const center of [lane - .50, lane + .50]) {
      ribbon(markings, track, rubber, center - .40, center + .40, .013,
        from, to, 40, true);
    }
  }
  for (const slot of gridMarkings(track.length)) {
    const center = slot.offsetFraction * track.width;
    for (const edge of [center - .88, center + .80]) {
      ribbon(markings, track, white, edge, edge + .08, .019, slot.back, slot.front, 3);
    }
    ribbon(markings, track, white, center - .88, center + .88, .019,
      slot.front - .08 / track.length, slot.front, 1);
  }
  for (const mat of [white, charcoal, rubber, kerb]) {
    const parts = markings.children.filter(mesh => mesh.material === mat).map(mesh => mesh.geometry);
    if (!parts.length) continue;
    const combined = new T.Mesh(mergeGeometries(parts), mat);
    combined.receiveShadow = true;
    scene.add(combined);
    parts.forEach(geometry => geometry.dispose());
  }

  const steel = material(0x646a64, .5, .25);
  const railData = track.surfaces.barriers.filter(barrier => barrier.kind === 'rail');
  const postData = track.surfaces.barriers.filter(barrier => barrier.kind === 'post');
  const posts = new T.InstancedMesh(new T.BoxGeometry(.14, 1.08, .15), steel, postData.length);
  const rails = new T.InstancedMesh(new T.BoxGeometry(1, .21, .14), steel, railData.length);
  const obj = new T.Object3D();
  postData.forEach((barrier, index) => {
    const {point} = track.at(barrier.progress, barrier.offset);
    obj.position.set(point.x, .51, point.z);
    obj.rotation.y = 0;
    obj.scale.set(1, 1, 1);
    obj.updateMatrix();
    posts.setMatrixAt(index, obj.matrix);
  });
  railData.forEach((barrier, index) => {
    const a = track.at(barrier.from, barrier.offset).point;
    const b = track.at(barrier.to, barrier.offset).point;
    obj.position.set((a.x + b.x) * .5, .72, (a.z + b.z) * .5);
    obj.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    obj.scale.x = a.distanceTo(b) + .03;
    obj.updateMatrix();
    rails.setMatrixAt(index, obj.matrix);
  });
  posts.castShadow = rails.castShadow = rails.receiveShadow = true;
  scene.add(posts, rails);
  const setBarrierBatches = tireBarriers(scene, track, barrierTyres);

  const gantry = new T.Group();
  const {point, tangent} = track.at(0);
  gantry.position.copy(point);
  gantry.rotation.y = Math.atan2(tangent.x, tangent.z);
  scene.add(gantry);
  for (const side of [-1, 1]) {
    box(gantry, steel, [.32, 4.5, .42], [side * (half + .8), 2.25, 0]);
    box(gantry, charcoal, [.8, .3, .8], [side * (half + .8), .15, 0]);
  }
  const sign = document.createElement('canvas');
  sign.width = 1024;
  sign.height = 128;
  const ctx = sign.getContext('2d');
  ctx.fillStyle = '#172725';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#ffd433';
  ctx.fillRect(0, 0, 20, 128);
  ctx.fillRect(1004, 0, 20, 128);
  ctx.font = 'bold 68px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(track.name.toUpperCase(), 512, 69);
  const map = new T.CanvasTexture(sign);
  map.colorSpace = T.SRGBColorSpace;
  const face = new T.MeshStandardMaterial({map});
  const board = box(gantry, charcoal, [track.width + 2, 1.15, .34], [0, 4.47, 0]);
  board.material = [charcoal, charcoal, charcoal, charcoal, face, face];

  addPaddock(scene, track);
  addTracksideDetails(scene, track);
  return {asphalt:asphalt.material, setBarrierBatches};
}

export async function createTrackScene([{road, sky: panorama, forest, grass, roadDetail}, kartBody, renderer, barrierTyres], {
  track, canvas, garage, initialHour, initialWet, initialGraphics, onProgress, dispose, isDisposed, registerDisposal, compileScene,
}) {
  garage?.setPanorama(panorama?.photo);
  onProgress({stage:'scene'});
  // Give the scene stage a paint before synchronous geometry construction.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  if (isDisposed()) return null;
  const scene = new T.Scene();
  let renderPipeline, rain, detachResize;
  let pendingGpuSample;
  registerDisposal(() => {
    pendingGpuSample?.(null);
    pendingGpuSample = undefined;
    detachResize?.();
    renderPipeline?.dispose();
    rain?.dispose();
    const resources = new Set();
    if (scene.environment?.isTexture) resources.add(scene.environment);
    scene.traverse(object => {
      if (object.geometry) resources.add(object.geometry);
      if (object.shadow) resources.add(object.shadow);
      if (object.isInstancedMesh) resources.add(object);
      for (const material of [].concat(object.material ?? [])) {
        for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
        resources.add(material);
      }
    });
    for (const resource of resources) resource.dispose();
  });
  let graphics = initialGraphics ?? {enabled:false, tier:'ultra', scale:1};
  const pbr = createFxPbrController(graphics);
  const lighting=addTrackLighting(scene,renderer,track,panorama,graphics);
  const wetness={value:0}, rainClock={value:0};
  const wetnessNode=uniform(0), rainClockNode=uniform(0);
  const anisotropy = Math.min(8, renderer.getMaxAnisotropy());
  terrain(scene, track, anisotropy, forest, grass, Boolean(panorama?.photo), wetnessNode);
  addValeLandmarks(scene, track);
  const {asphalt, setBarrierBatches}=circuit(scene,track,anisotropy,road,roadDetail,wetnessNode,rainClockNode,lighting.reflections,barrierTyres,pbr);
  const startGantry = addStartGantry(scene, track);
  const contact = makeContactShadow();
  scene.add(contact);
  const kartView = buildKart(scene, kartBody);
  const cockpit = makeCockpit(kartView);
  addWaterBeading(kartView.group,wetnessNode);
  pbr.applyKart(kartView.group);
  rain=addRain(scene,track.seed);
  const collisionEffects=addCollisionEffects(scene);
  const tireTrail = addTireTrail(scene, track, kartView.rearWheels);
  const camera = new T.PerspectiveCamera(56, 1, .07, 1800);
  renderPipeline = createTrackGraphicsPipeline(renderer, scene, camera, graphics);
  let pipelineWarmed = false;
  const eye = new T.Vector3(), target = new T.Vector3(), look = new T.Vector3();
  const lastKartPosition = new T.Vector3(), kartMovement = new T.Vector3();
  setBarrierBatches?.(graphics.enabled);
  function resize() {
    const clientWidth = Math.max(1, canvas.clientWidth), clientHeight = Math.max(1, canvas.clientHeight);
    renderPipeline.resize(clientWidth, clientHeight, window.devicePixelRatio);
    camera.aspect = clientWidth / Math.max(1, clientHeight);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  detachResize = () => window.removeEventListener('resize', resize);
  resize();
  const view = {kart:spawn(track), mode:0, lapTime:'—', bestLap:'—'};
  // Umidade só visual: o valor exibido anda até o alvo a cada quadro (a física usa wet direto, em main.js).
  let wetTarget=0, wetSeconds=1;
  function showWetness(value) {
    wetness.value=wetnessNode.value=value;
    asphalt.envMapIntensity=.43+(.81-.43)*value;
    contact.material.opacity=1-(1-.86)*value;
  }
  // Avança só as transições de clima e hora (luz, umidade, chuva), sem mexer em kart, câmera ou gotas.
  function settle(dt) {
    if (wetness.value!==wetTarget) showWetness(approach(wetness.value,wetTarget,dt/wetSeconds));
    lighting.step(dt);
    rain.fade(dt);
  }
  function applyConditions(hour,wet,snap) {
    wetTarget=Number(wet);
    wetSeconds=fadeSeconds();
    if (snap) showWetness(wetTarget);
    lighting.set(hour,wet,snap);
    rain.set(hour,wet,snap);
    startGantry.setNight(hour === 'night');
    cockpit.setConditions(hour, wet);
  }
  // desired = última condição pedida por main.js; foreign = a pré-carga deixou outra condição aplicada.
  let desired={hour:initialHour,wet:initialWet}, foreign=false;
  async function compile(nextView, onProgress = () => {}) {
    updateView(nextView.kart, 0, nextView.mode, true, nextView.lapTime, nextView.bestLap ?? '—');
    onProgress({stage:'pipelines'});
    let active = true;
    // compileAsync só compila o que está no frustum; sem o culling, o cenário fora da câmera
    // também ganha pipelines agora, em vez de surgir aos pedaços quando o kart se move.
    const culled = [];
    scene.traverse(object => {
      if (object.frustumCulled) { culled.push(object); object.frustumCulled = false; }
    });
    const restoreSpray = pipelineWarmed ? null : rain.prepareCompile();
    try {
      await compileScene(scene, camera, null, ({loaded, total}) => {
        if (active && !isDisposed()) onProgress({stage:'pipelines', progress:loaded, total});
      });
    } finally {
      active = false;
      restoreSpray?.();
      culled.forEach(object => { object.frustumCulled = true; });
    }
    if (!isDisposed() && !pipelineWarmed) {
      const device = renderer.backend.isWebGPUBackend ? renderer.backend.device : null;
      if (device) {
        // WebGPU can report an invalid pipeline asynchronously, even when render() returns.
        device.pushErrorScope('validation');
        let validationError;
        try {
          renderPipeline.render();
        } finally {
          validationError = await device.popErrorScope();
        }
        if (validationError) throw new Error('O primeiro quadro WebGPU falhou na validação.', {cause:validationError});
      } else {
        renderPipeline.render();
      }
      pipelineWarmed = true;
    }
  }
  function updateView(kart, dt, mode, snap, lapTime, bestLap, photo) {
    view.kart = kart;
    view.mode = mode;
    view.lapTime = lapTime;
    view.bestLap = bestLap;
    kartView.update(kart, dt);
    tireTrail.update(kart, dt, camera);
    contact.position.set(kart.x, .034, kart.z);
    contact.rotation.y = Math.PI / 2 - kart.angle;
    // Pull back as the viewport narrows so the rear wheels stay in frame.
    const narrow = 1 - T.MathUtils.smoothstep(camera.aspect, .58, 1.28);
    const frontView = mode === 5;
    const pedals = mode === 4;
    const firstPerson = !photo && (mode === 2 || mode === 3);
    const fov = photo ? 44 : pedals ? 48 : mode === 3 ? 57 : firstPerson ? cockpitFov + narrow * 8 + Math.min(Math.abs(kart.speed) / 20, 1) * 2 : 56;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.near = firstPerson ? .028 : .07;
      camera.updateProjectionMatrix();
    }
    cockpit.show(firstPerson, kart.speed, lapTime, bestLap);
    if (photo) {
      const azimuth = kart.angle + Math.PI + photo.orbit;
      const horizontal = Math.cos(photo.height) * photo.distance;
      camera.layers.enable(helmetLayer);
      look.set(kart.x, .47, kart.z);
      camera.position.set(
        kart.x + Math.cos(azimuth) * horizontal,
        look.y + Math.sin(photo.height) * photo.distance,
        kart.z + Math.sin(azimuth) * horizontal,
      );
    } else if (pedals) {
      camera.layers.enable(helmetLayer);
      kartView.group.localToWorld(camera.position.set(0, .16, .85 + narrow * .035));
      kartView.group.localToWorld(look.set(0, .18, .34));
    } else if (frontView) {
      camera.layers.enable(helmetLayer);
      const x = Math.cos(kart.angle), z = Math.sin(kart.angle);
      eye.set(kart.x + x * (4.2 + narrow * 1.25), 1.9 + narrow * .16, kart.z + z * (4.2 + narrow * 1.25));
      target.set(kart.x, .58, kart.z);
      camera.position.copy(eye);
      look.copy(target);
    } else if (firstPerson) {
      camera.layers.disable(helmetLayer);
      cockpit.frame(eye, target, narrow, kart, dt);
      if (mode === 3) {
        kartView.group.localToWorld(eye.set(0, .42, .31));
        kartView.group.localToWorld(target.set(0, .145, .52));
      }
      camera.position.copy(eye);
      look.copy(target);
    } else {
      camera.layers.enable(helmetLayer);
      const x = Math.cos(kart.angle), z = Math.sin(kart.angle);
      const distance = mode === 1 ? 5.05 : 2.67 + narrow * 1.43 + Math.min(kart.speed * .009, .23);
      const height = mode === 1 ? 2.53 : 1.12 + narrow * .25;
      const lookAhead = mode === 1 ? 5.4 : 4.8;
      const lookHeight = mode === 1 ? .73 : .56;
      eye.set(kart.x - x * distance, height, kart.z - z * distance);
      target.set(kart.x + x * lookAhead, lookHeight, kart.z + z * lookAhead);
      // Follow translation immediately and smooth only changes in heading/framing.
      if (!snap) {
        kartMovement.set(kart.x - lastKartPosition.x, 0, kart.z - lastKartPosition.z);
        camera.position.add(kartMovement);
        look.add(kartMovement);
      }
      const blend = snap ? 1 : 1 - Math.exp(-10 * dt);
      camera.position.lerp(eye, blend);
      look.lerp(target, blend);
    }
    lastKartPosition.set(kart.x, 0, kart.z);
    const impact = kart.impact ?? 0;
    if (!photo && impact > .001) {
      const sideX = -Math.sin(kart.angle) * (kart.impactSide || 1);
      const sideZ = Math.cos(kart.angle) * (kart.impactSide || 1);
      camera.position.x += sideX * impact * .055;
      camera.position.y += impact * .04;
      camera.position.z += sideZ * impact * .055;
      look.x += sideX * impact * .022;
      look.z += sideZ * impact * .022;
    }
    camera.lookAt(look);
    rainClock.value+=dt;
    rainClockNode.value=rainClock.value;
    settle(dt);
    lighting.update(kart,camera,dt);
    rain.update(kart,dt);
    collisionEffects.update(kart,dt);
    startGantry.update(dt);
  }
  return {
    setGraphics(next) {
      if (graphics === next) return;
      graphics = next;
      setBarrierBatches?.(graphics.enabled);
      lighting.setGraphics(graphics);
      pbr.setGraphics(graphics);
      renderPipeline.setGraphics(graphics);
    },
    graphicsMetrics() {
      const info = renderer.info.render;
      return {
        path:renderPipeline.path,
        msaaSamples:renderPipeline.msaaSamples,
        internal:[renderPipeline.internalWidth, renderPipeline.internalHeight],
        presentation:[canvas.clientWidth, canvas.clientHeight],
        canvas:[canvas.width, canvas.height],
        drawCalls:info.drawCalls,
        triangles:info.triangles,
      };
    },
    measureGpu() {
      if (!import.meta.env.DEV || !renderer.backend.isWebGPUBackend ||
          !renderer.hasFeature('timestamp-query') || pendingGpuSample) return null;
      return new Promise(resolve => { pendingGpuSample = resolve; });
    },
    // Interpola até a nova condição (~1,1 s); snap aplica direto, sem transição visível.
    setConditions(hour,wet,snap=false){
      desired={hour,wet};
      foreign=false;
      applyConditions(hour,wet,snap);
    },
    // Verdadeiro enquanto luz, umidade ou chuva ainda caminham até o alvo.
    get transitioning() { return lighting.transitioning || rain.fading || wetness.value!==wetTarget; },
    // Avança as transições sem desenhar (main.js usa com o jogo pausado, sem mover o kart).
    settle,
    clearTireTrail() { tireTrail.reset(); },
    setStartStage(stage) { startGantry.setStage(stage); },
    async prepareConditions(hour, wet, onProgress = () => {}, nextView = view) {
      this.setConditions(hour, wet, true);
      await compile(nextView, onProgress);
    },
    // Pré-carga única em segundo plano: compila as seis combinações (hora × clima) aplicadas sem
    // transição e, no fim, volta direto à condição pedida. keepGoing() falso interrompe entre etapas.
    async preloadConditions(keepGoing = () => true) {
      try {
        for (const hour of Object.keys(times)) for (const wet of [false, true]) {
          if (!keepGoing()) return;
          applyConditions(hour, wet, true);
          foreign = true;
          await compile(view);
        }
      } finally {
        if (!isDisposed() && foreign) applyConditions(desired.hour, desired.wet, true);
        foreign = false;
      }
    },
    render(kart, dt, mode, snap = false, lapTime = '—', bestLap = '—', photo = null) {
      // Nunca desenha a combinação da pré-carga: volta à condição pedida antes do quadro.
      if (foreign) {
        applyConditions(desired.hour, desired.wet, true);
        foreign = false;
      }
      updateView(kart, dt, mode, snap, lapTime, bestLap, photo);
      if (import.meta.env.DEV && pendingGpuSample) {
        const resolve = pendingGpuSample;
        pendingGpuSample = undefined;
        const trackTimestamp = renderer.backend.trackTimestamp;
        renderer.backend.trackTimestamp = true;
        try {
          renderPipeline.render();
          renderer.resolveTimestampsAsync().then(resolve, () => resolve(null));
        } catch (error) {
          resolve(null);
          throw error;
        } finally {
          renderer.backend.trackTimestamp = trackTimestamp;
        }
      } else {
        renderPipeline.render();
      }
    },
    // Libera tudo que createWorld criou, para trocar de traçado sem recarregar a página.
    dispose,
  };
}
