import * as T from 'three/webgpu';

// Pórtico de largada: barra de três lâmpadas presa sob a placa do traçado, na linha de partida.
// Stage 0 apagado; 1 a 3 acendem vermelhas, uma a uma; 4 vira verde (vai).
// A luz cai na barra, na mancha do asfalto e no kart, por isso a contagem vive dentro do mundo 3D.
export const START_GO_STAGE = 4;

const RED = 0xff2b1f;
const GREEN = 0x2dff6e;
const HOUSING_Y = 3.52;
const LAMP_X = [-1.05, 0, 1.05];

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(.22, 'rgba(255, 255, 255, .5)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function addStartGantry(scene, track) {
  const group = new T.Group();
  const {point, tangent} = track.at(0);
  group.position.copy(point);
  group.rotation.y = Math.atan2(tangent.x, tangent.z);
  scene.add(group);

  const glow = glowTexture();
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const housing = new T.MeshStandardMaterial({color: 0x15191b, roughness: .5, metalness: .25});
  const brand = new T.MeshStandardMaterial({color: 0xffd433, roughness: .6});
  const bar = new T.Mesh(new T.BoxGeometry(3.3, .5, .3), housing);
  bar.position.set(0, HOUSING_Y, 0);
  const stripe = new T.Mesh(new T.BoxGeometry(3.32, .035, .31), brand);
  stripe.position.set(0, HOUSING_Y - .26, 0);
  group.add(bar, stripe);
  for (const x of [-1.5, 1.5]) {
    const rod = new T.Mesh(new T.BoxGeometry(.06, .17, .06), housing);
    rod.position.set(x, 3.82, 0);
    group.add(rod);
  }

  const lensGeometry = new T.CylinderGeometry(.19, .19, .05, 28);
  lensGeometry.rotateX(Math.PI / 2);
  const ringGeometry = new T.TorusGeometry(.14, .045, 12, 32);
  const lamps = LAMP_X.map(x => {
    const lensMaterial = new T.MeshStandardMaterial({color: 0x2a0b09, roughness: .12, emissive: RED, emissiveIntensity: 0});
    const ringMaterial = new T.MeshStandardMaterial({color: 0x0b1a10, roughness: .3, emissive: GREEN, emissiveIntensity: 0});
    const lenses = [], rings = [];
    for (const z of [-.16, .16]) {
      const lens = new T.Mesh(lensGeometry, lensMaterial);
      lens.position.set(x, HOUSING_Y, z);
      const ring = new T.Mesh(ringGeometry, ringMaterial);
      ring.position.set(x, HOUSING_Y, z);
      ring.visible = false;
      group.add(lens, ring);
      lenses.push(lens);
      rings.push(ring);
    }
    const halo = new T.Sprite(new T.SpriteMaterial({
      map: glow, color: RED, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
    }));
    halo.position.set(x, HOUSING_Y, .3);
    halo.scale.setScalar(1.6);
    group.add(halo);
    return {lensMaterial, ringMaterial, lenses, rings, halo, level: 0, goal: 0};
  });

  const spill = new T.PointLight(RED, 0, 16, 1.6);
  spill.position.set(0, HOUSING_Y - .4, 0);
  group.add(spill);

  // Mancha de luz no asfalto, logo atrás da barra (no sentido de chegada do kart).
  const pool = new T.Mesh(new T.PlaneGeometry(track.width + 1.5, 4), new T.MeshBasicMaterial({
    map: glow, color: RED, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
  }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, .03, 0);
  group.add(pool);

  // Noite: aura e brilho no chão menores, para a placa e o asfalto continuarem legíveis.
  let night = false;
  function setNight(value) {
    night = value;
    for (const lamp of lamps) lamp.halo.scale.setScalar(night ? 1.1 : 1.6);
  }

  function setStage(stage) {
    const go = stage === START_GO_STAGE;
    const color = go ? GREEN : RED;
    lamps.forEach((lamp, index) => {
      lamp.goal = go || (stage > 0 && index < stage) ? 1 : 0;
      lamp.lensMaterial.emissive.setHex(color);
      lamp.halo.material.color.setHex(color);
      // Vermelho: lente cheia. Verde: anel, então a forma também muda.
      for (const lens of lamp.lenses) lens.visible = !go;
      for (const ring of lamp.rings) ring.visible = go;
    });
    spill.color.setHex(color);
    pool.material.color.setHex(color);
  }

  // Acende em ~100 ms, como lâmpada real, e apaga devagar. Chamado a cada quadro de render.
  function update(dt) {
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 18);
    const dim = night ? .5 : 1;
    let total = 0;
    for (const lamp of lamps) {
      lamp.level += (lamp.goal - lamp.level) * k;
      lamp.lensMaterial.emissiveIntensity = lamp.level * 4;
      lamp.ringMaterial.emissiveIntensity = lamp.level * 4;
      lamp.halo.material.opacity = lamp.level * .9 * dim;
      total += lamp.level;
    }
    const average = total / lamps.length;
    spill.intensity = average * 45 * dim;
    pool.material.opacity = average * .55 * dim;
  }

  return {setStage, setNight, update};
}
