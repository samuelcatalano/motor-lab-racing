import * as T from 'three/webgpu';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { abs, dot, float, length, mix, positionWorld, reflector, sin, smoothstep, step, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { buildKart } from './kart-view.js';
import { random, surfaceMaps } from './surfaces.js';
import { times } from './conditions.js';
import { createFxPbrController } from './fx-materials.js';

const portalZ = -3.65;
const floorWidth = 13;
const bayDepth = 12.5;
const lookAt = new T.Vector3(0, .83, 0);
const lerp = T.MathUtils.lerp;
// Plano de abertura: deslocamento da câmera em relação ao enquadramento padrão (zero no fim da revelação).
const revealOffset = new T.Vector3(1.4, .7, 2.1);
const easeInOut = t => t * t * (3 - 2 * t);

function standard(color, roughness = .72, metalness = 0) {
  return new T.MeshStandardMaterial({color, roughness, metalness});
}

function paintTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// HDR strip fixtures, doorway and dark workshop walls give the kart coherent reflections.
function workshopEnvironment() {
  const width = 256, height = 128;
  const data = new Uint16Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const elevation = Math.PI * (row / height - .5);
    const y = Math.sin(elevation);
    const horizontal = Math.cos(elevation);
    for (let column = 0; column < width; column++) {
      const turn = (column / width - .5) * 2 * Math.PI;
      const x = horizontal * Math.cos(turn), z = horizontal * Math.sin(turn);
      const ceilingDistance = y > .01 ? 2.95 / y : Infinity;
      const alongStrip = ceilingDistance < 16 && Math.abs(z * ceilingDistance) < 4.3;
      const warmStrip = alongStrip && Math.abs(x * ceilingDistance - 1.5) < .12;
      const coolStrip = alongStrip && Math.abs(x * ceilingDistance + 2.3) < .12;
      const opening = z < -.6 && x > -.34 && y > -.12 && y < .54;
      const warmLed = warmStrip ? 6.5 : 0;
      const coolLed = coolStrip ? 6.2 : 0;
      const outside = opening ? .58 : 0;
      const matte = y > 0 ? .072 + .13 * y : .033;
      const offset = (row * width + column) * 4;
      data[offset] = T.DataUtils.toHalfFloat(matte + warmLed + coolLed * .74 + outside * .72);
      data[offset + 1] = T.DataUtils.toHalfFloat(matte * 1.07 + warmLed * .92 + coolLed * .94 + outside * .87);
      data[offset + 2] = T.DataUtils.toHalfFloat(matte * 1.04 + warmLed * .79 + coolLed + outside);
      data[offset + 3] = T.DataUtils.toHalfFloat(1);
    }
  }
  const map = new T.DataTexture(data, width, height, T.RGBAFormat, T.HalfFloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.LinearSRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

function floorPaint() {
  return paintTexture(1024, 1024, ctx => {
    const rng = random(1729);
    // The floor texture includes the brushed-in markings, joints and rubber left by the kart.
    const px = x => (x / floorWidth + .5) * 1024;
    const py = z => (z - portalZ) / bayDepth * 1024;
    function stripe(x1, z1, x2, z2, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(px(x1), py(z1));
      ctx.lineTo(px(x2), py(z2));
      ctx.stroke();
    }
    for (const x of [-4.1, -2.8, 2.6, 4.1]) stripe(x, portalZ, x, 8.7, '#242927ac', 2);
    for (const z of [-2.1, 1.9, 5.7]) stripe(-6.5, z, 6.5, z, '#22282592', 2);
    const p = '#ffd433e1';
    for (const x of [-1.61, 2.12]) {
      stripe(x, -2.42, x, 2.63, p, 7);
      stripe(x, -2.42, x + (x < 0 ? .6 : -.6), -2.42, p, 7);
    }
    stripe(-1.61, 2.63, -.87, 2.63, p, 7);
    stripe(2.12, 2.63, 1.38, 2.63, p, 7);
    for (let x = -1.69; x < 4.4; x += .29) stripe(x, -3.56, x + .15, -3.32, p, 5);
    ctx.font = '900 64px sans-serif';
    ctx.fillStyle = '#e8ddc6ba';
    ctx.fillText('06', px(.66), py(2.49));
    for (let stroke = 0; stroke < 100; stroke++) {
      const x = (rng() - .48) * 4, z = rng() * 5 - 2;
      ctx.strokeStyle = 'rgba(29, 31, 29,' + (.025 + rng() * .10) + ')';
      ctx.lineWidth = .4 + rng() * 1.2;
      ctx.beginPath();
      ctx.moveTo(px(x), py(z));
      ctx.quadraticCurveTo(px(x + .18), py(z + .32), px(x + .5), py(z + .71));
      ctx.stroke();
    }
    // Soft, irregular rubber scuffs collect where the kart is parked and
    // where its tyres settle into the painted service box.
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (const [x, z, rx, rz, rotation, alpha] of [
      [-.92, -.72, .46, .14, -.20, .21], [-.78, -.62, .30, .09, .16, .15],
      [.91, -.61, .43, .15, .12, .22], [.99, -.48, .26, .08, -.24, .15],
      [-.88, .83, .37, .12, .22, .19], [-.77, .91, .24, .07, -.18, .14],
      [.93, .88, .42, .14, -.15, .22], [1.03, .75, .24, .075, .21, .14],
      [-.30, 1.02, .52, .055, -.32, .11], [.36, -.91, .44, .05, .29, .10],
      [-4.48, -2.09, .47, .30, 0, .30], [-2.55, -1.91, .39, .28, 0, .27],
      [0, -2.15, .78, .25, 0, .26],
    ]) {
      const cx = px(x), cy = py(z), sx = rx * 1024 / floorWidth, sy = rz * 1024 / bayDepth;
      const gradient = ctx.createRadialGradient(cx, cy, sx * .08, cx, cy, sx);
      gradient.addColorStop(0, `rgba(22, 24, 22, ${alpha})`);
      gradient.addColorStop(.55, `rgba(25, 27, 25, ${alpha * .58})`);
      gradient.addColorStop(1, 'rgba(25, 27, 25, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(cx, cy, sx, sy, rotation, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
    // Rastros de pneu saindo do kart: duas linhas finas que vão desvanecendo.
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (const [x, z, dz, bulge, length, alpha] of [[.95, -.6, -.14, .05, 1.5, .15], [.95, .88, .1, -.04, 1.4, .13]]) {
      const gradient = ctx.createLinearGradient(px(x), py(z), px(x + length), py(z + dz));
      gradient.addColorStop(0, `rgba(24, 26, 24, ${alpha})`);
      gradient.addColorStop(1, 'rgba(24, 26, 24, 0)');
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2;
      for (const side of [-.045, .045]) {
        ctx.beginPath();
        ctx.moveTo(px(x), py(z + side));
        ctx.quadraticCurveTo(px(x + length / 2), py(z + dz / 2 + bulge + side), px(x + length), py(z + dz + side));
        ctx.stroke();
      }
    }
    // Pingos de óleo perto do gerador, do macaco e dos galões, com dois rastros afunilados.
    const stain = random(4242);
    const drip = (x, z, r, alpha) => {
      const cx = px(x), cy = py(z), sx = r * 1024 / floorWidth, sy = r * 1024 / bayDepth * (.7 + stain() * .5);
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, sx);
      gradient.addColorStop(0, `rgba(14, 16, 16, ${alpha})`);
      gradient.addColorStop(.6, `rgba(18, 20, 20, ${alpha * .6})`);
      gradient.addColorStop(1, 'rgba(18, 20, 20, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(cx, cy, sx, sy, stain() * Math.PI, 0, 2 * Math.PI);
      ctx.fill();
    };
    for (const [x, z, r, alpha] of [
      [-2.02, -1.31, .045, .26], [-2.31, -1.52, .03, .22], [-2.14, -1.12, .022, .2],
      [-3.33, -1.12, .04, .24], [-3.07, -1.41, .025, .22], [-2.93, -2.31, .035, .24], [-3.25, -2.58, .028, .2],
    ]) drip(x, z, r, alpha);
    for (const [x, z, r, tx, tz, alpha] of [[-2.31, -1.52, .03, .12, .05, .2], [-3.07, -1.41, .025, -.04, .18, .18]]) {
      for (let i = 0; i < 3; i++) {
        const f = i / 3, k = .4 + .6 * f;
        drip(x + tx * (1 - f), z + tz * (1 - f), r * k, alpha * k);
      }
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#0006';
    for (let i = 0; i < 9200; i++) ctx.fillRect(rng() * 1024, rng() * 1024, 1 + rng() * 3, 1 + rng() * 3);
  });
}

function buildWorkshop(scene, renderer) {
  const dark = standard(0x26374b, .68, .32);
  const steel = standard(0x70808b, .67, .48);
  const fastener = standard(0xa0a9ac, .42, .65);
  const enamel = standard(0x244367, .69, .14);
  const ceiling = standard(0x4a5363, .90);
  const plaster = standard(0xa5a094, .88);
  const yellow = standard(0xffd433, .69, .08);
  const fixture = new T.MeshBasicMaterial({color:0xfff0d1, toneMapped:false});
  const faces = new Map();
  function box(material, x, y, z, width, height, depth, angle = 0) {
    if (!faces.has(material)) faces.set(material, []);
    faces.get(material).push([x, y, z, width, height, depth, angle]);
  }
  const anisotropy = Math.min(4, renderer.getMaxAnisotropy());
  const concrete = surfaceMaps([78, 84, 91], 17, 40, anisotropy);
  concrete.map.repeat.set(8, 8);
  concrete.bumpMap.repeat.copy(concrete.map.repeat);
  const floor = standard(0xe0e3e6, .84);
  Object.assign(floor, concrete, {bumpScale:.005});
  box(floor, 0, -.12, portalZ + bayDepth / 2, floorWidth, .24, bayDepth);
  const lanePaint = new T.Mesh(
    new T.PlaneGeometry(floorWidth, bayDepth),
    new T.MeshStandardMaterial({map:floorPaint(), transparent:true, depthWrite:false, roughness:.84}),
  );
  lanePaint.rotation.x = -Math.PI / 2;
  lanePaint.position.set(0, .003, portalZ + bayDepth / 2);
  lanePaint.receiveShadow = true;
  lanePaint.renderOrder = -1; // Antes da poça do portão, que é transparente e fica por cima.
  scene.add(lanePaint);

  box(ceiling, 0, 3.45, .6, 13, .26, 8.5);
  box(plaster, -6.45, 1.72, .6, .23, 3.45, 8.5);
  box(plaster, 6.45, 1.72, .6, .23, 3.45, 8.5);
  box(enamel, -6.31, .59, .6, .07, 1.18, 8.5);
  box(enamel, 6.31, .59, .6, .07, 1.18, 8.5);
  box(plaster, -4.10, 1.7, portalZ, 4.8, 3.4, .26);
  box(plaster, 5.46, 1.70, portalZ, 2.25, 3.4, .26);
  box(enamel, -4.10, .56, portalZ + .15, 4.71, 1.12, .07);
  box(enamel, 5.46, .56, portalZ + .15, 2.2, 1.12, .07);
  box(yellow, -4.10, 1.14, portalZ + .19, 4.71, .034, .025);
  box(yellow, 5.46, 1.14, portalZ + .19, 2.20, .034, .025);
  box(dark, 1.31, 3.02, portalZ, 6.65, .83, .48);
  box(steel, 1.31, 2.60, portalZ + .17, 6.65, .061, .22);
  for (const x of [-1.78, 4.37]) {
    box(dark, x, 1.61, portalZ + .12, .26, 3.22, .37);
    box(steel, x - .017, 1.61, portalZ + .31, .15, 3.11, .036);
    box(yellow, x, .25, portalZ + .43, .17, .50, .19);
    for (let y = .09; y < .46; y += .17) box(dark, x, y, portalZ + .54, .174, .077, .022);
  }
  for (let y = 2.69; y < 3.41; y += .062) box(steel, 1.3, y, portalZ + .247, 5.91, .013, .023);
  for (const z of [-3.26, -.79, 1.66, 4.1]) {
    box(dark, 0, 3.24, z, 12.65, .24, .19);
    box(steel, 0, 3.12, z, 12.65, .033, .25);
  }
  for (const x of [-2.3, 1.52]) {
    box(dark, x, 3.04, -.03, .24, .12, 6.04);
    for (const z of [-2.03, -.04, 1.95]) box(fixture, x, 2.973, z, .105, .024, 1.84);
  }
  box(dark, .48, 2.62, portalZ + .30, 3.9, .068, .14);
  box(fixture, .48, 2.593, portalZ + .36, 3.83, .020, .019);

  box(dark, -2.86, 1.054, -3.24, .33, .031, .31);
  box(steel, -2.86, 1.08, -3.24, .115, .04, .043);
  // Suporte dos pneus reserva: dois montantes com pés e plataforma de esmalte a 26 cm do chão, com borda amarela.
  const rackCenterX = 0, rackCenterZ = -2.15;
  for (const x of [rackCenterX - .70, rackCenterX + .70]) {
    box(steel, x, .212, rackCenterZ, .038, .424, .038);
    box(fastener, x, .424, rackCenterZ, .06, .032, .06);
    box(dark, x, .030, rackCenterZ, .096, .04, .33);
  }
  box(enamel, rackCenterX, .26, rackCenterZ, 1.43, .04, .37);
  box(yellow, rackCenterX, .26, rackCenterZ + .187, 1.43, .042, .012);
  box(enamel, rackCenterX, .102, rackCenterZ - .137, 1.40, .078, .031);
  box(yellow, rackCenterX, .062, rackCenterZ + .197, .21, .030, .009);


  // Placa vertical: a marca em cima e o 06 BOX embaixo, na mesma moldura, fundo, faixa amarela e fontes.
  const boardArt = paintTexture(1024, 1024, ctx => {
    ctx.fillStyle = '#14243b';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#ffd433';
    ctx.fillRect(0, 0, 1024, 25);
    ctx.strokeStyle = '#718096';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, 988, 988);
    ctx.fillStyle = '#d9d3c8';
    for (const x of [39, 985]) for (const y of [40, 984]) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Metade de cima: a marca.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 1024, 512);
    ctx.clip();
    ctx.fillStyle = '#ffd433';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(78 + i * 53, 112);
      ctx.lineTo(112 + i * 53, 112);
      ctx.lineTo(68 + i * 53, 292);
      ctx.lineTo(34 + i * 53, 292);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#f2ead9';
    ctx.font = '900 92px sans-serif';
    ctx.fillText('MOTOR LAB', 246, 231);
    ctx.fillStyle = '#ffd433';
    ctx.font = '900 112px sans-serif';
    ctx.fillText('RACING', 252, 367);
    ctx.fillStyle = '#aeb9c6';
    ctx.font = 'bold 27px monospace';
    ctx.fillText('KARTING  /  VALE DO CEDRO', 256, 429);
    ctx.restore();

    // Divisória dourada entre as metades.
    ctx.fillStyle = 'rgba(255, 212, 51, 0.55)';
    ctx.fillRect(96, 508, 832, 6);

    // Metade de baixo: 06 BOX.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 512, 1024, 512);
    ctx.clip();
    ctx.translate(0, 512);
    ctx.fillStyle = '#f2ead9';
    ctx.font = '900 280px sans-serif';
    ctx.fillText('06', 52, 344);
    ctx.fillStyle = '#ffd433';
    ctx.fillRect(434, 125, 8, 243);
    ctx.font = '900 139px sans-serif';
    ctx.fillText('BOX', 504, 287);
    ctx.fillStyle = '#aeb9c6';
    ctx.font = 'bold 31px monospace';
    ctx.fillText('VALE DO CEDRO', 511, 349);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? '#d9d3c8' : '#14243b';
      ctx.fillRect(52 + i * 32, 464, 32, 16);
      ctx.fillStyle = i % 2 ? '#14243b' : '#d9d3c8';
      ctx.fillRect(52 + i * 32, 480, 32, 16);
    }
    ctx.fillStyle = '#f2ead9';
    ctx.font = 'bold 29px monospace';
    ctx.fillText('MOTOR LAB RACING', 643, 489);
    ctx.restore();
  });
  const logoMount = new T.Mesh(
    new T.BoxGeometry(1.92, 1.92, .08),
    new T.MeshStandardMaterial({color:0x192b44, roughness:.54, metalness:.22}),
  );
  logoMount.position.set(0, 0, 0);
  logoMount.rotation.z = 0;
  const logoBoard = new T.Mesh(
    new T.PlaneGeometry(1.84, 1.84),
    new T.MeshStandardMaterial({map:boardArt, roughness:.78, emissive:0x555653, emissiveMap:boardArt, emissiveIntensity:.27}),
  );
  logoBoard.position.set(0, 0, .06);
  logoBoard.rotation.z = 0;
  const logoMountSpacers = new T.Mesh(
    new T.BoxGeometry(.08, .08, .13),
    new T.MeshStandardMaterial({color:0x778796, roughness:.42, metalness:.68}),
  );
  logoMountSpacers.position.set(0, 0, -.12);
  const spacers = [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]].map(([dx, dy]) => {
    const spacer = logoMountSpacers.clone();
    spacer.position.x += dx;
    spacer.position.y += dy;
    return spacer;
  });
  // Placa da marca e do 06 BOX na parede lateral esquerda (onde estava o 06 BOX); o grupo gira para a face olhar para +X.
  const signRig = new T.Group();
  signRig.position.set(-6.205, 2.1, -2.3);
  signRig.rotation.y = Math.PI / 2;
  signRig.add(logoMount, ...spacers, logoBoard);
  scene.add(signRig);

  // Group the repeated architecture by material and keep the static transforms on the GPU.
  const unit = new T.BoxGeometry(1, 1, 1);
  const transform = new T.Object3D();
  for (const [material, boxes] of faces) {
    const batch = new T.InstancedMesh(unit, material, boxes.length);
    boxes.forEach(([x, y, z, width, height, depth, angle], i) => {
      transform.position.set(x, y, z);
      transform.rotation.z = angle;
      transform.scale.set(width, height, depth);
      transform.updateMatrix();
      batch.setMatrixAt(i, transform.matrix);
    });
    batch.receiveShadow = material !== fixture;
    scene.add(batch);
  }
  return floor;
}

// Poeira no feixe da luz principal: poucas partículas lentas, sempre dentro do cone do spot.
function buildDust(scene, count = 90) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const rng = random(913);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rng() - .5) * 2.2;
    positions[i * 3 + 1] = .35 + rng() * 2.1;
    positions[i * 3 + 2] = (rng() - .5) * 1.8;
    seeds[i] = rng() * Math.PI * 2;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  const material = new T.PointsMaterial({color:0xfff1d6, size:.02, transparent:true, opacity:.5, depthWrite:false, blending:T.AdditiveBlending, toneMapped:false});
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  let time = 0;
  return {
    update(dt, animate) {
      if (!animate) return;
      time += dt;
      const attribute = geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        attribute.setX(i, positions[i * 3] + Math.sin(time * .18 + seeds[i]) * .05);
        attribute.setY(i, positions[i * 3 + 1] + Math.cos(time * .14 + seeds[i]) * .03);
      }
      attribute.needsUpdate = true;
    },
  };
}

// Vapor de aquecimento: poucas baforas brancas saindo do escapamento, quase invisíveis.
const exhaustOutlet = new T.Vector3(.36, .27, -.77), exhaustAnchor = new T.Vector3(), exhaustDir = new T.Vector3();
function buildExhaustVapor(scene, count = 16) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(.5, 'rgba(255,255,255,.4)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(canvas);
  const rng = random(677);
  // Idade negativa = ainda não nasceu; os nascimentos ficam escalonados.
  const puffs = Array.from({length:count}, () => {
    const material = new T.SpriteMaterial({map, color:0xd9e2e6, transparent:true, opacity:0, depthWrite:false, toneMapped:false});
    const sprite = new T.Sprite(material);
    scene.add(sprite);
    return {sprite, material, origin:new T.Vector3(), age:-rng() * 2.4, life:0, seed:rng() * Math.PI * 2};
  });
  return {
    update(dt, animate, anchor, direction) {
      if (!animate) {
        for (const puff of puffs) puff.sprite.visible = false;
        return;
      }
      for (const puff of puffs) {
        puff.age += dt;
        if (puff.age >= puff.life) {
          puff.age = 0;
          puff.life = 1.6 + rng() * .8;
          puff.origin.set(anchor.x + (rng() - .5) * .024, anchor.y + (rng() - .5) * .012, anchor.z + (rng() - .5) * .024);
        }
        const {sprite, material, origin, seed} = puff;
        sprite.visible = puff.age >= 0;
        if (!sprite.visible) continue;
        const t = puff.age / puff.life, drift = .18 * puff.age, wobble = Math.sin(puff.age * 2.1 + seed) * .012;
        sprite.position.set(origin.x + direction.x * drift - direction.z * wobble, origin.y + .12 * puff.age, origin.z + direction.z * drift + direction.x * wobble);
        sprite.scale.setScalar(.05 + .09 * t);
        material.opacity = .16 * Math.sin(Math.PI * t);
      }
    },
    dispose() {
      for (const {material} of puffs) material.dispose();
      map.dispose();
    },
  };
}

// Halo dos refletores do pátio: um sprite aditivo por luminária, só de noite e mais aberto na chuva.
function buildFloodHalos(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 63);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(.12, 'rgba(255,255,255,.55)');
  glow.addColorStop(.45, 'rgba(255,255,255,.12)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  const map = new T.CanvasTexture(canvas);
  const material = new T.SpriteMaterial({map, color:0xffdcaa, transparent:true, opacity:0, depthWrite:false, blending:T.AdditiveBlending, toneMapped:false, fog:false});
  const sprites = [-15.4, -4.8, 7.2].map(x => {
    const sprite = new T.Sprite(material);
    sprite.position.set(x, 4.1, -14.6);
    scene.add(sprite);
    return sprite;
  });
  return {
    update(night, wetness) {
      material.opacity = night * (.42 + .38 * wetness);
      const size = 1.9 + 1.3 * wetness;
      for (const sprite of sprites) {
        sprite.visible = night > .01;
        sprite.scale.setScalar(size);
      }
    },
    dispose() {
      material.dispose();
      map.dispose();
    },
  };
}

// Calor do fim de tarde no piso: uma faixa quente que entra pelo vão do portão e corta o chão até o kart.
// É um decal aditivo, não uma luz: não ilumina a parede do banner nem projeta sombra, e custa só um plano.
function buildSunBeam(scene) {
  const strength = uniform(0);
  const rel = positionWorld.xz.sub(vec2(1.35, portalZ));
  const along = dot(rel, vec2(-.555, .832)); // eixo do raio, do vão para dentro
  const across = dot(rel, vec2(.832, .555)); // distância perpendicular ao eixo
  const halfWidth = float(.55).add(along.mul(.18));
  const band = float(1).sub(smoothstep(halfWidth.mul(.45), halfWidth, abs(across)));
  const reach = smoothstep(-.2, 1.1, along).mul(float(1).sub(smoothstep(4.6, 7.4, along)));
  const inside = step(portalZ, positionWorld.z);
  const material = new T.MeshBasicNodeMaterial({transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false});
  material.colorNode = vec3(1, .46, .16);
  material.opacityNode = band.mul(reach).mul(inside).mul(strength);
  const geometry = new T.PlaneGeometry(12, 12);
  geometry.rotateX(-Math.PI / 2);
  const beam = new T.Mesh(geometry, material);
  beam.position.set(-1.2, .009, -1);
  scene.add(beam);
  return {
    update(dusk, wetness) { strength.value = dusk * (1 - .7 * wetness) * 1.2; },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// ponytail: intensidade do sol no fim de tarde. Acima de zero, a luz direta descolore o banner azul-marinho
// da parede (testado: 6, 16 e 34 viram bege; zero mantém o azul). Identidade visual vem antes do efeito.
// Para religar, é preciso iluminar o piso sem tocar a parede do banner: ver docs/fase-2/CHECKPOINT.md.
const SUN_PEAK = 0;

// Sol de fim de tarde: luz quente e rasante que entra pelo portão e cruza o piso até o kart.
// Paredes do portão, verga, parede lateral e teto projetam sombra só para ela (camada 1, que a
// câmera e a sombra da key não enxergam); assim a luz vira uma faixa com sombras longas.
function buildSunBand(scene) {
  const sun = new T.DirectionalLight(0xffcf9e, 0);
  sun.target.position.set(-.6, 0, .2);
  sun.position.set(5, 2.6, -8.2);
  sun.castShadow = true;
  sun.shadow.autoUpdate = false; // Só renderiza o mapa enquanto houver fim de tarde (render()).
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left:-9, right:9, top:4.5, bottom:-4.5, near:.5, far:30});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.camera.layers.enable(1);
  sun.shadow.normalBias = .03;
  sun.shadow.bias = -.0005;
  sun.shadow.intensity = .85;
  const unit = new T.BoxGeometry(1, 1, 1);
  const blocker = new T.MeshBasicMaterial({colorWrite:false});
  for (const [x, y, z, width, height, depth] of [
    [-4.13, 1.75, portalZ, 4.95, 3.5, .4],
    [5.42, 1.75, portalZ, 2.36, 3.5, .4],
    [1.35, 3.05, portalZ, 6.7, .9, .4],
    [6.52, 1.75, .6, .3, 3.5, 8.6],
    [0, 3.5, .6, 13.3, .3, 8.6],
  ]) {
    const mesh = new T.Mesh(unit, blocker);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = true;
    mesh.layers.set(1);
    scene.add(mesh);
  }
  scene.add(sun, sun.target);
  return sun;
}

function buildApron(scene, hdr) {
  const high = uniform(new T.Color(0x7b92a5));
  const low = uniform(new T.Color(0xd7dbd4));
  const condition = uniform(0), precipitation = uniform(0);
  const sky = new T.MeshBasicNodeMaterial({fog:false});
  const sunDistance = length(uv().sub(vec2(.535, .64)).mul(vec2(3.6, 1)));
  const sunDisk = float(1).sub(smoothstep(.012, .018, sunDistance));
  const sunHalo = float(1).sub(smoothstep(.035, .15, sunDistance)).mul(.19);
  const sunTint = mix(vec3(1, .82, .43), vec3(1, .51, .25), smoothstep(0, 1, condition));
  const sunVisibility = float(1).sub(smoothstep(.15, .78, precipitation))
    .mul(float(1).sub(smoothstep(1, 1.35, condition)));
  const withSun = color => color.add(sunTint.mul(sunDisk.mul(1.45).add(sunHalo)).mul(sunVisibility));
  sky.colorNode = withSun(mix(low, high, smoothstep(.42, .91, uv().y)));
  const backdrop = new T.Mesh(new T.PlaneGeometry(144, 40), sky);
  backdrop.position.set(-3.5, 12, -46);
  scene.add(backdrop);

  const ranges = [];
  const rng = random(841);
  for (const [z, scale, tint] of [[-41, 1.31, 0x72887d], [-34, .83, 0x4f6b55], [-27, .60, 0x334837]]) {
    const outline = new T.Shape();
    outline.moveTo(-65, -1);
    for (let x = -65; x <= 65; x += .47) {
      const rolling = 2.8 + Math.sin(x * .081 + z) * 1.45 + Math.sin(x * .173 + z) * .8;
      outline.lineTo(x, (rolling + rng() * .65) * scale);
    }
    outline.lineTo(65, -1);
    outline.closePath();
    const material = new T.MeshBasicMaterial({color:tint});
    const mountain = new T.Mesh(new T.ShapeGeometry(outline), material);
    mountain.position.z = z;
    scene.add(mountain);
    ranges.push({mountain, material, base:new T.Color(tint)});
  }

  const aggregate = surfaceMaps([72, 76, 76], 144, 50, 4);
  aggregate.map.repeat.set(18, 10);
  aggregate.bumpMap.repeat.copy(aggregate.map.repeat);
  const pavement = new T.MeshStandardNodeMaterial({...aggregate, bumpScale:.016, roughness:.87});
  const distance = 23;
  const asphalt = new T.Mesh(new T.PlaneGeometry(44, distance), pavement);
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, -.012, portalZ - distance / 2);
  asphalt.receiveShadow = true;
  scene.add(asphalt);

  const reflection = hdr ? reflector({resolutionScale:.33, bounces:false, samples:0}) : null;
  const sheen = uniform(0);
  const wet = new T.MeshBasicNodeMaterial({transparent:true, depthWrite:false});
  wet.colorNode = reflection ? reflection.rgb : vec3(.20, .25, .29);
  // Fora: mesma faixa de antes (forte junto ao portão, some a 12 m). Dentro: só uma poça
  // rasa no vão do portão, de borda ondulada, que nunca chega ao fundo da garagem.
  const out = float(portalZ).sub(positionWorld.z);
  const apron = float(1).sub(smoothstep(3.84, 11.64, out));
  const doorway = smoothstep(-1.65, -1.25, positionWorld.x).mul(float(1).sub(smoothstep(3.85, 4.25, positionWorld.x)));
  const reach = sin(positionWorld.x.mul(2.3)).mul(.2).add(1.7);
  const puddle = doorway.mul(float(1).sub(smoothstep(reach.mul(.3), reach, out.negate()))).mul(1.2);
  wet.opacityNode = sheen.mul(mix(puddle, apron, step(0, out))).mul(.52);
  // O plano avança 1,6 m para dentro; fica 6 mm acima do piso para não sumir sob a pintura (.003).
  const damp = new T.Mesh(new T.PlaneGeometry(26, 13.6), wet);
  damp.rotation.x = -Math.PI / 2;
  damp.position.set(0, .006, portalZ - 5.2);
  if (reflection) damp.add(reflection.target);
  scene.add(damp);

  function box(material, x, y, z, width, height, depth) {
    const mesh = new T.Mesh(new T.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  const concrete = standard(0x77796e);
  const steel = standard(0x555f60, .64, .52);
  const painted = standard(0x856844, .81);
  const glass = new T.MeshBasicMaterial({color:0xffedc7, toneMapped:false});
  for (let x = -23; x <= 10; x += 4.2) {
    box(steel, x, 1.28, -20, .051, 1.88, .051);
    box(Math.floor((x + 23) / 4.2) % 2 ? painted : concrete, x, .21, -19.9, 4.12, .43, .52);
  }
  for (const y of [.84, 1.27, 1.71, 2.16]) box(steel, -6.4, y, -20, 42, .021, .023);
  const line = standard(0xc7c8af);
  box(line, 0, -.008, -5.58, 31, .003, .086);
  box(line, 0, -.008, -9.35, 31, .003, .047);
  for (const x of [-15.4, -4.8, 7.2]) {
    box(steel, x, 2.08, -15.3, .076, 4.16, .076);
    box(steel, x, 4.18, -15.05, .65, .095, .48);
    box(glass, x, 4.179, -14.798, .54, .052, .032);
  }

  const count = 1720;
  const drops = new Float32Array(count * 3);
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(count * 6), 3);
  positions.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  for (let i = 0; i < drops.length; i += 3) {
    drops[i] = rng() * 17 - 11.5;
    drops[i + 1] = rng() * 5;
    drops[i + 2] = -3.9 - rng() * 9.6;
  }
  const streaks = new T.LineBasicMaterial({color:0xb7cbd6, transparent:true, depthWrite:false, toneMapped:false});
  const rain = new T.LineSegments(geometry, streaks);
  rain.frustumCulled = false;
  scene.add(rain);

  const emit = new T.PointLight(0xffe1b5, 0, 14, 2);
  emit.position.set(-4.8, 3.91, -14.9);
  scene.add(emit);
  const fogTint = new T.Color();
  return {
    reflection,
    usePanorama(map) {
      if (!map) return;
      for (const {mountain} of ranges) mountain.visible = false;
      const photo = texture(map, vec2(uv().x.mul(.54).add(.19), uv().y.sub(.20).mul(.35).add(.505))).rgb;
      const dusk = smoothstep(0, 1, condition);
      const night = smoothstep(1, 2, condition);
      const brightness = dot(photo, vec3(.22, .71, .07));
      const cloudy = vec3(.44, .52, .60).mul(brightness).add(vec3(.035, .047, .062));
      const daylight = mix(photo.mul(.61), cloudy, precipitation.mul(.87));
      const sunset = mix(daylight, daylight.mul(vec3(.71, .51, .42)).add(vec3(.056, .026, .016)), dusk);
      sky.colorNode = withSun(mix(sunset, photo.mul(vec3(.03, .045, .085)).add(vec3(.004, .008, .020)), night));
      sky.needsUpdate = true;
    },
    update(delta, wetness, light, animate) {
      high.value.copy(light.skyTop);
      low.value.copy(light.skyBase);
      condition.value = light.phase;
      precipitation.value = wetness;
      const sun = light.outside;
      for (const {material, base} of ranges) {
        fogTint.copy(base).multiplyScalar(.21 + sun * .31);
        material.color.copy(fogTint).lerp(light.skyBase, wetness * .27);
      }
      emit.intensity = 75 * light.night;
      glass.color.copy(light.fixture);
      damp.visible = wetness > .012;
      sheen.value = wetness;
      pavement.roughness = lerp(.87, .34, wetness);
      rain.visible = damp.visible;
      streaks.opacity = wetness * (.19 + light.night * .105);
      if (rain.visible) {
        const vertices = positions.array;
        for (let i = 0, j = 0; i < drops.length; i += 3, j += 6) {
          const x = drops[i], z = drops[i + 2];
          const height = drops[i + 1] - (animate ? delta * (7.6 + i % 5 * .14) : 0);
          const y = drops[i + 1] = (height + 5) % 5;
          const length = .115 + (i % 7) * .013;
          vertices[j] = x;
          vertices[j + 1] = y;
          vertices[j + 2] = z;
          vertices[j + 3] = x + length * .14;
          vertices[j + 4] = y + length;
          vertices[j + 5] = z + length * .08;
        }
        positions.needsUpdate = true;
      }
    },
  };
}

function collectResources(root, materials, geometries, textures, objects) {
  root?.traverse(node => {
    if (node.geometry) geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
    if (node.isSkinnedMesh) objects.add(node.skeleton);
    if (node.isInstancedMesh) objects.add(node);
  });
}

const moods = [
  {sky:[0x7898b8, 0xd3e3e6], rim:0xd9edff, outside:2.45, night:0},
  {sky:[0x586887, 0xd6bf83], rim:0xffd681, outside:1.85, night:.42},
  {sky:[0x111c36, 0x455273], rim:0x819fcf, outside:.34, night:1},
];

export function createGaragePreview(renderer, canvas, kartBody, contact, initialHour, initialWet, workshopProps = null, initialGraphics) {
  const target = new T.CanvasTarget(canvas);
  // WebGLBackend has a single context tied to the renderer's original canvas.
  const copyContext = renderer.backend.isWebGLBackend ? canvas.getContext('2d') : null;
  let sizedWebGL = false;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 1, .04, 100);
  scene.background = new T.Color(0x343c40);
  const hdr = renderer.motorLabCapabilities?.hdr !== false;
  scene.environment = hdr ? workshopEnvironment() : null;
  scene.fog = new T.Fog(0x343c40, 18, 70);

  buildWorkshop(scene, renderer);
  if (workshopProps) scene.add(workshopProps);
  const exterior = buildApron(scene, hdr);
  const dust = buildDust(scene);
  const key = new T.SpotLight(0xfff0dc, 143, 16, .66, .62, 2);
  key.position.set(1.55, 3.22, 2.58);
  key.target.position.set(0, .34, -.05);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .022;
  key.shadow.bias = -.00023;
  key.shadow.intensity = .63;
  const bounce = new T.HemisphereLight(0xe3edff, 0x66626b, .67);
  const rim = new T.DirectionalLight();
  rim.position.set(3.25, 2.75, -4.75);
  const benchLight = new T.SpotLight(0xebefff, 15, 10, .77, .76, 2);
  benchLight.position.set(-3.35, 3.04, -.91);
  benchLight.target.position.set(-3.36, 1.4, -3.2);
  // Contraluz atrás do kart: separa o azul do kart da parede azul-marinho.
  const back = new T.SpotLight(0xdde7ff, 40, 9, .55, .7, 2);
  back.position.set(.2, 2.3, -2.4);
  back.target.position.set(0, .6, .4);
  scene.add(key, key.target, bounce, rim, benchLight, benchLight.target, back, back.target);
  const sun = buildSunBand(scene);
  const beam = buildSunBeam(scene);
  // Luz das calhas do teto: duas pontuais sem sombra, uma por fileira (quente e fria, como o mapa
  // de ambiente). Ficam sempre na cena; de dia a intensidade é zero. ponytail: duas e não seis, cada
  // luz a mais pesa em todo fragmento iluminado; se faltar luz nas pontas, suba a distância.
  const ceilingLights = [[1.52, 0xfff0d6], [-2.3, 0xe6eeff]].map(([x, color]) => {
    const lamp = new T.PointLight(color, 0, 9, 2);
    lamp.position.set(x, 2.88, -.04);
    scene.add(lamp);
    return lamp;
  });

  const group = buildKart(scene, kartBody && clone(kartBody), {preserveAuthoredElbows:true});
  const pbr = createFxPbrController(initialGraphics);
  pbr.applyKart(group.group);
  let fx = initialGraphics?.enabled === true;
  const parked = {x:0, z:0, angle:Math.PI / 2 + .40, steer:0, spin:0};
  const idle = {lean:0, pitch:0, look:0};
  group.update(parked, 0, idle);
  contact.position.y = .015;
  contact.rotation.y = Math.PI / 2 - parked.angle;
  scene.add(contact);

  const resourceSets = () => [new Set(), new Set(), new Set(), new Set()];
  const shared = resourceSets();
  collectResources(kartBody, ...shared);
  const owned = resourceSets();
  collectResources(scene, ...owned);
  if (scene.environment) owned[2].add(scene.environment);
  // Criado depois de collectResources: o dispose() abaixo libera estes materiais e a textura.
  const vapor = buildExhaustVapor(scene);
  const halos = buildFloodHalos(scene);

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const showroom = matchMedia('(min-width: 900px) and (pointer: fine)');
  const light = {skyTop:new T.Color(), skyBase:new T.Color(), fixture:new T.Color(), phase:0, night:0, outside:0};
  const stormTop = new T.Color(0x435465), stormBase = new T.Color(0xa0afb4);
  const clearTop = new T.Color(), clearBase = new T.Color();
  const nightFixture = new T.Color(0xffdfa8), dayFixture = new T.Color(0x696354);
  const warmKey = new T.Color(0xfff0dc), nightKey = new T.Color(0xffdaad);
  let desiredPhase = times[initialHour].phase, desiredWet = Number(initialWet);
  let phase = desiredPhase, wetness = desiredWet;
  // Troca de condição: rampa suave de 1,25 s (95% em ~1,08 s); com movimento reduzido, 0,3 s.
  // O sol de fim de tarde tem rampa própria: na troca Dia↔Noite a fase passa por 1, e ele piscaria.
  const duskOf = value => Math.max(0, 1 - Math.abs(value - 1));
  let fromPhase = phase, fromWet = wetness, fade = 1, dusk = duskOf(phase), fromDusk = dusk;
  let width = 0, height = 0, lastFrame = 0, clock = 0;
  let disposed = false, dirty = true, compiled = false, pendingCompile, previousMotion = motion.matches;
  // dolly: aproxima (target 1) ou afasta (target 0) a câmera do kart. reveal: plano de abertura; começa
  // visível sob o carregamento e só corre quando startReveal() é chamado (cena pronta), sem salto.
  let dolly = null;
  let reveal = {t: 0, duration: 2.4, running: false, resolve: () => {}};
  return {
    get pendingCompile() { return pendingCompile; },
    setGraphics(graphics) {
      if (disposed || fx === graphics.enabled) return;
      fx = graphics.enabled;
      pbr.setGraphics(graphics);
      dirty = true;
    },
    setPanorama(map) {
      if (disposed) return;
      exterior.usePanorama(map);
      dirty = true;
    },
    setConditions(hour, wet) {
      dirty = true;
      if (times[hour].phase === desiredPhase && Number(wet) === desiredWet) return; // Não reinicia a rampa.
      fromPhase = phase;
      fromWet = wetness;
      fromDusk = dusk;
      fade = 0;
      desiredPhase = times[hour].phase;
      desiredWet = Number(wet);
      dirty = true;
    },
    enterTrack({duration = .5, depth = .3} = {}) {
      if (disposed) return Promise.resolve();
      dirty = true;
      dolly?.resolve(); // Uma nova aproximação encerra a anterior; o botão já fica ocupado durante a transição.
      return new Promise(resolve => { dolly = {t: 0, target: 1, duration, depth, resolve}; });
    },
    // Volta da pista: a câmera recua do cockpit até o enquadramento padrão.
    returnTrack({duration = 1} = {}) {
      if (disposed) return Promise.resolve();
      dirty = true;
      dolly?.resolve();
      const from = dolly?.t ?? 0;
      return new Promise(resolve => { dolly = {t: from, target: 0, duration, depth: .3, resolve}; });
    },
    // Abertura: a câmera desliza do plano afastado até o enquadramento padrão. Com duration 0, vai direto ao fim.
    startReveal({duration = 2.4} = {}) {
      if (disposed) return Promise.resolve();
      dirty = true;
      reveal?.resolve?.();
      return new Promise(resolve => { reveal = {t: duration > 0 ? 0 : 1, duration, running: true, resolve}; });
    },
    // Pula as animações de câmera para o estado final (clique, tecla ou troca de tela).
    finishCamera() {
      if (disposed) return;
      dirty = true;
      if (dolly) { dolly.t = dolly.target; dolly.resolve(); }
      if (reveal) { reveal.t = 1; reveal.running = true; }
    },
    render(now) {
      if (disposed || (lastFrame && document.hidden)) return;
      const nextWidth = canvas.clientWidth || window.innerWidth;
      const nextHeight = canvas.clientHeight || window.innerHeight;
      const resized = width !== nextWidth || height !== nextHeight;
      const reducedMotion = motion.matches;
      if (!dirty && !resized && reducedMotion === previousMotion &&
          (reducedMotion || now - lastFrame < 1000 / 60 - 1)) return;
      previousMotion = reducedMotion;
      const dt = lastFrame ? Math.min(.065, (now - lastFrame) / 1000) : 0;
      lastFrame = now;
      const animate = !reducedMotion;
      if (fade < 1) {
        fade = Math.min(1, fade + dt / (animate ? 1.25 : .3));
        const eased = fade * fade * (3 - 2 * fade);
        phase = lerp(fromPhase, desiredPhase, eased);
        wetness = lerp(fromWet, desiredWet, eased);
        dusk = lerp(fromDusk, duskOf(desiredPhase), eased);
      }
      light.phase = phase;
      const segment = Math.min(1, Math.floor(phase)), amount = phase - segment;
      const from = moods[segment], to = moods[segment + 1];
      light.outside = lerp(from.outside, to.outside, amount) * (1 - wetness * .42);
      light.night = lerp(from.night, to.night, amount);
      light.fixture.copy(dayFixture).lerp(nightFixture, light.night);
      light.skyTop.set(from.sky[0]).lerp(clearTop.set(to.sky[0]), amount).lerp(stormTop, wetness * (1 - .85 * light.night));
      light.skyBase.set(from.sky[1]).lerp(clearBase.set(to.sky[1]), amount).lerp(stormBase, wetness * (1 - .85 * light.night));
      rim.color.set(from.rim).lerp(clearTop.set(to.rim), amount).lerp(stormBase, wetness * .25);
      rim.intensity = light.outside * .74 + light.night * .47;
      key.color.copy(warmKey).lerp(nightKey, light.night);
      // À noite a luz principal e o ambiente diminuem; as calhas iluminam a oficina.
      key.intensity = (144 - light.night * 27) * (fx ? .92 : 1);
      key.shadow.intensity = fx ? .72 : .63;
      contact.material.opacity = fx ? .92 : 1;
      bounce.intensity = .75 - .55 * light.night + (fx ? .09 : 0) + (hdr ? 0 : .31);
      scene.environmentIntensity = .81 - light.night * .56;
      for (const lamp of ceilingLights) lamp.intensity = 24 * light.night;
      // Sol de fim de tarde: zero de dia e de noite, pico no fim de tarde; a chuva o apaga quase todo.
      sun.intensity = SUN_PEAK * dusk * (1 - .78 * wetness);
      if (sun.intensity > .02) sun.shadow.needsUpdate = true; // A sombra do sol só custa no fim de tarde.
      beam.update(dusk, wetness);
      exterior.update(dt, wetness, light, animate);
      halos.update(light.night, wetness);
      dust.update(dt, animate);
      // Lâmpada da bancada: uma piscada rara, como reator velho; no modo de movimento reduzido fica firme.
      benchLight.intensity = 15 * (animate && Math.sin(clock * 11.7) * Math.sin(clock * 3.1) > .985 ? .8 : 1);
      if (animate) clock += dt;
      idle.lean = animate ? Math.sin(clock * .45) * .018 + Math.sin(clock * 1.61) * .006 : 0;
      idle.pitch = animate ? Math.sin(clock * 1.61 - .65) * .015 : 0;
      idle.look = animate ? Math.sin(clock * .63) * .046 + Math.sin(clock * .31) * .055 : 0;
      parked.steer = animate ? Math.sin(clock * .69) * .035 : 0;
      group.update(parked, resized || !animate ? 0 : dt, idle);
      // Âncora e direção seguem a pose real do kart (matriz do grupo já atualizada pelo update acima).
      group.group.updateWorldMatrix(true, false);
      vapor.update(resized ? 0 : dt, animate, group.group.localToWorld(exhaustAnchor.copy(exhaustOutlet)), exhaustDir.set(0, 0, -1).transformDirection(group.group.matrixWorld));
      const slide = animate ? Math.sin(clock * .29) * .13 : 0;
      camera.position.set(2.36 + slide, 1.23 + slide * .10, 3.57 - slide * .37);
      if (reveal) {
        if (reveal.running) reveal.t = Math.min(1, reveal.t + (resized ? 0 : dt) / Math.max(reveal.duration, 1e-6));
        camera.position.addScaledVector(revealOffset, 1 - easeInOut(reveal.t));
        if (reveal.t >= 1) { reveal.resolve(); reveal = null; }
      }
      if (dolly) {
        // True dolly: moves the camera toward the kart; FOV and view offset stay untouched.
        const step = dt / dolly.duration;
        dolly.t = dolly.target === 1 ? Math.min(1, dolly.t + step) : Math.max(0, dolly.t - step);
        camera.position.lerp(lookAt, easeInOut(dolly.t) * dolly.depth);
        if (dolly.t === dolly.target) dolly.resolve(); // Idempotent; the pose holds until the next move.
      }
      camera.lookAt(lookAt);
      const mainTarget = renderer.getCanvasTarget();
      if (!copyContext) renderer.setCanvasTarget(target);
      try {
        if (resized) {
          width = nextWidth;
          height = nextHeight;
          const ratio = Math.min(window.devicePixelRatio, 1.4, 2600 / width,
            (renderer.motorLabCapabilities?.maxRenderSize ?? Infinity) / Math.max(width, height));
          if (copyContext) {
            // The track subsequently sets its own buffer size; don't resize on each garage frame.
            if (!sizedWebGL) {
              mainTarget.setDrawingBufferSize(width, height, ratio);
              sizedWebGL = true;
            }
          } else target.setDrawingBufferSize(width, height, ratio);
          const wide = T.MathUtils.smoothstep(width / height, 1.8, 2.39);
          camera.fov = showroom.matches ? lerp(29, 27, wide) : lerp(36, 34, wide);
          camera.setViewOffset(width, height, -width * (showroom.matches ? .15 : .173),
            height * (showroom.matches ? .145 : .016), width, height);
        }
        renderer.render(scene, camera);
        if (copyContext) {
          const source = renderer.domElement;
          if (canvas.width !== source.width || canvas.height !== source.height) {
            canvas.width = source.width;
            canvas.height = source.height;
          }
          copyContext.drawImage(source, 0, 0);
        }
        if (!compiled) {
          // Pré-compila em segundo plano o que ainda está oculto (poça, chuva, halos, vapor), para a
          // primeira troca de clima ou hora não travar. A projeção do compileAsync é síncrona, então
          // a visibilidade volta logo depois; render() também a redefine a cada quadro.
          compiled = true;
          const hidden = [];
          scene.traverse(node => { if (!node.visible) { hidden.push(node); node.visible = true; } });
          pendingCompile = renderer.compileAsync(scene, camera)
            .catch(error => console.warn('Pré-compilação da garagem falhou', error))
            .finally(() => { pendingCompile = null; });
          for (const node of hidden) node.visible = false;
        }
      } finally {
        if (!copyContext) renderer.setCanvasTarget(mainTarget);
      }
      // Movimento reduzido para de renderizar quando parado; durante a troca os quadros continuam.
      dirty = reducedMotion && fade < 1;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      dolly?.resolve();
      reveal?.resolve?.();
      exterior.reflection?.dispose();
      key.shadow.dispose();
      sun.shadow.dispose();
      owned.forEach((items, i) => {
        for (const item of items) if (!shared[i].has(item)) item.dispose();
      });
      vapor.dispose();
      halos.dispose();
      beam.dispose();
      scene.clear();
      target.dispose();
      if (canvas.dataset.engine) canvas.getContext('webgpu')?.unconfigure();
    },
  };
}
