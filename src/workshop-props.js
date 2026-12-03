import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadBarrierTyres } from './barrier-tyres.js';

// Objetos da oficina: a maior parte vem de tools/blender/workshop-props.py (um GLB só, já nas
// coordenadas da garagem). Carrinho, macaco, gerador, galões e extintor vêm de modelos baixados do
// Sketchfab (ver CREDITS.md), preparados por tools/blender/sketchfab-props.py e posicionados aqui.
// Carrinho na posição original: visível em janelas largas e sem tapar as latas.
const CHEST_AT = { x: -4.43, z: -2.08 };
// Macaco com o cabo para +Z (frente), para não atravessar os galões nem o gerador.
const JACK_AT = { x: -3.2, z: -1.3 };
const GENERATOR_AT = { x: -2.2, z: -1.4 };
const FUEL_CANS_AT = { x: -3.1, z: -2.45 };
// Bancada de madeira do Sketchfab, no lugar da bancada procedural (o modelo traz o painel perfurado).
// Fundo da bancada encostado na parede (z = -3,42): o centro da profundidade (0,56 m) fica em z = -3,14.
const BENCH_AT = { x: -3.76, z: -3.14 };
// Carretel de mangueira do Sketchfab, na parede à direita da bancada. O centro do tambor fica a 0,41 m da base do GLB.
const HOSE_REEL_AT = { x: -2.59, y: 1.25, z: -3.46 };
// Suporte dos pneus reserva (quatro pneus F1 hard/medium/soft em escala de kart), no centro do fundo da garagem.
const SPARE_RACK_AT = { x: 0, z: -2.15 };
// Topo da plataforma do suporte (ver garage-view.js): os pneus reserva apoiam aqui.
const SPARE_DECK_TOP = .28;
// Painel de ferramentas (Sketchfab) na parede do fundo, onde estava a placa MOTOR LAB RACING: face na parede, centro a 2,15 m.
const TOOL_BOARD_AT = { x: -4.1, y: 2.15, z: -3.49 };
// Extintor preso na parede, com a base a 0,85 m do piso (centro a 1,15 m), acima da cabeça do piloto.
const EXTINGUISHER_AT = { x: -1.85, y: .85, z: -3.175 };

// Gerador determinístico (mulberry32): o mesmo pano sai igual a cada carregamento.
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pano sujo de graxa: chapa de tecido amarrotada, com manchas escuras pintadas numa textura de canvas.
function greaseRag(seed) {
  const rng = seeded(seed);
  const geometry = new THREE.PlaneGeometry(.5, .38, 14, 10).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    position.setY(i, .014 + .012 * Math.sin(x * 9 + rng() * 2) * Math.cos(z * 7) + .006 * rng());
  }
  geometry.computeVertexNormals();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5b5e56';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle = `rgba(14, 13, 10, ${.35 + rng() * .55})`;
    ctx.beginPath();
    ctx.ellipse(rng() * 256, rng() * 256, 6 + rng() * 26, 4 + rng() * 18, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sem isto o canvas fica em espaço linear e o pano sai claro demais (a "faixa branca" sob os pneus).
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({map, roughness: .95, side: THREE.DoubleSide});
  return new THREE.Mesh(geometry, material);
}

export async function loadWorkshopProps(manager) {
  // Caminho lido só no carregamento: nos testes do Node, import.meta.env não existe.
  const BASE = import.meta.env.BASE_URL + 'assets/garage/';
  const loader = new GLTFLoader(manager);
  const [workshop, chest, jack, generator, cans, extinguisher, bench, hose, toolBoardGlb] = await Promise.all([
    loader.loadAsync(BASE + 'workshop-props.glb'),
    loader.loadAsync(BASE + 'rolling-tool-chest.glb'),
    loader.loadAsync(BASE + 'trolley-jack.glb'),
    loader.loadAsync(BASE + 'portable-generator.glb'),
    loader.loadAsync(BASE + 'jerry-cans.glb'),
    loader.loadAsync(BASE + 'fire-extinguisher.glb'),
    loader.loadAsync(BASE + 'workbench.glb'),
    loader.loadAsync(BASE + 'garden-hose-reel.glb'),
    loader.loadAsync(BASE + 'knooling-tools.glb'),
  ]);
  const tyres = await loadBarrierTyres(manager);
  const group = new THREE.Group();
  // Os modelos importados chegam com brilhos de estúdio diferentes. Suaviza
  // apenas os acabamentos mais polidos, preservando mapas e variações locais.
  for (const asset of [chest.scene, hose.scene, jack.scene, generator.scene, cans.scene, bench.scene]) {
    asset.traverse(object => {
      if (!object.isMesh) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material && typeof material.roughness === 'number') {
          material.roughness = Math.max(material.roughness, .48);
        }
      }
    });
  }
  bench.scene.position.set(BENCH_AT.x, 0, BENCH_AT.z);
  group.add(bench.scene);
  hose.scene.position.set(HOSE_REEL_AT.x, HOSE_REEL_AT.y - .41, HOSE_REEL_AT.z);
  group.add(hose.scene);
  // Pneus reserva: o pneu F1 tem 0,654 m de diâmetro; cada um é escalado para o diâmetro do suporte
  // e fica de pé (eixo em Z), com o mesmo giro e a mesma altura de antes.
  for (const [offset, diameter, compound] of [[-.51, .323, 'hard'], [-.16, .248, 'medium'], [.16, .248, 'soft'], [.51, .323, 'hard']]) {
    const standing = new THREE.Group();
    standing.rotation.x = Math.PI / 2;
    standing.add(tyres[compound].clone());
    const spare = new THREE.Group();
    spare.rotation.y = .26;
    spare.add(standing);
    spare.scale.setScalar(diameter / .654);
    spare.position.set(SPARE_RACK_AT.x + offset, SPARE_DECK_TOP + diameter / 2, SPARE_RACK_AT.z);
    group.add(spare);
  }
  // O modelo vem deitado: primeiro fica em pé (face para +Z), depois o grupo externo gira para a face olhar para +X.
  const standing = new THREE.Group();
  standing.rotation.x = Math.PI / 2;
  standing.add(toolBoardGlb.scene);
  // Aproxima o painel fotogramétrico da luz e dos materiais frios da oficina.
  toolBoardGlb.scene.traverse(object => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) continue;
      if (material.map?.image) {
        const original = material.map;
        const image = original.image;
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
          const gray = .2126 * pixels.data[i] + .7152 * pixels.data[i + 1] + .0722 * pixels.data[i + 2];
          for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] = gray * .65 + pixels.data[i + channel] * .35;
        }
        context.putImageData(pixels, 0, 0);
        const map = original.clone();
        map.source = new THREE.TextureSource(canvas);
        map.needsUpdate = true;
        material.map = map;
        original.dispose();
      }
      material.color?.multiply(new THREE.Color(0xc5d2dd)).multiplyScalar(.78);
      if (typeof material.roughness === 'number') material.roughness = Math.max(material.roughness, .7);
      if (typeof material.metalness === 'number') material.metalness = Math.min(material.metalness, .35);
    }
  });
  const toolBoard = new THREE.Group();
  toolBoard.position.set(TOOL_BOARD_AT.x, TOOL_BOARD_AT.y, TOOL_BOARD_AT.z);
  toolBoard.add(standing);
  group.add(toolBoard);
  group.add(workshop.scene);
  chest.scene.position.set(CHEST_AT.x, 0, CHEST_AT.z);
  group.add(chest.scene);
  // O cabo do modelo sai para +X; gira -135° em Y (45° para a esquerda da posição anterior, de -90°, vista da câmera da garagem).
  jack.scene.rotation.y = -3 * Math.PI / 4;
  jack.scene.position.set(JACK_AT.x, 0, JACK_AT.z);
  group.add(jack.scene);
  generator.scene.position.set(GENERATOR_AT.x, 0, GENERATOR_AT.z);
  group.add(generator.scene);
  // A fileira de galões do modelo corre em Z; gira 90° para a fileira correr em X.
  cans.scene.rotation.y = Math.PI / 2;
  cans.scene.position.set(FUEL_CANS_AT.x, 0, FUEL_CANS_AT.z);
  group.add(cans.scene);
  extinguisher.scene.position.set(EXTINGUISHER_AT.x, EXTINGUISHER_AT.y, EXTINGUISHER_AT.z);
  group.add(extinguisher.scene);
  // Suporte de parede do extintor (o modelo não traz o suporte).
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(.163, .54, .025),
    new THREE.MeshStandardMaterial({ color: 0x1b2330, roughness: .6 }));
  bracket.position.set(EXTINGUISHER_AT.x, EXTINGUISHER_AT.y + .30, EXTINGUISHER_AT.z - .13);
  group.add(bracket);
  // Um pneu usado perto da bancada, fora da área de circulação do kart.
  const usedTyres = [
    {at: [-5.2, -1.0], compound: 'hard', yaw: .4},
  ];
  let tyreContact;
  for (const used of usedTyres) {
    const scale = .5;
    const mesh = tyres[used.compound].clone();
    mesh.rotation.z = Math.PI / 2;
    const tyre = new THREE.Group();
    tyre.add(mesh);
    tyre.scale.setScalar(scale);
    tyre.position.set(used.at[0], 0, used.at[1]);
    tyre.rotation.y = used.yaw;
    tyre.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(tyre);
    tyre.position.y = -bounds.min.y;
    tyreContact = bounds.getCenter(new THREE.Vector3());
    group.add(tyre);
  }
  // Um pano junto à zona de manutenção, em vez de vários no caminho do kart.
  for (const [x, z, yaw, seed] of [[-4.9, -1.6, .3, 11]]) {
    const rag = greaseRag(seed);
    rag.position.set(x, 0, z);
    rag.rotation.y = yaw;
    group.add(rag);
  }
  // Poças pequenas de óleo: manchas escuras e brilhantes no chão, com borda irregular.
  // Material com iridescência: o reflexo colorido do óleo sobre a água.
  // Em ângulo rasante o Fresnel reflete as tiras de luz do teto e a poça vira uma mancha branca: o reflexo é
  // reduzido e a superfície fica um pouco mais difusa.
  const oil = new THREE.MeshPhysicalMaterial({
    color: 0x050608, roughness: .14, metalness: 0, envMapIntensity: .2,
    iridescence: .6, iridescenceIOR: 1.35,
    iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 700,
  });
  for (const [x, z, radius, seed] of [[-4.2, -.9, .18, 21]]) {
    const geometry = new THREE.CircleGeometry(radius, 24);
    const rng = seeded(seed);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const wobble = 1 + .18 * (rng() - .5);
      position.setXY(i, position.getX(i) * wobble, position.getY(i) * wobble);
    }
    const puddle = new THREE.Mesh(geometry, oil);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(x, .004, z);
    group.add(puddle);
  }
  group.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  // A sombra direcional não resolve o contato pequeno do pneu com o piso.
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 64;
  const shadowContext = shadowCanvas.getContext('2d');
  const shadowGradient = shadowContext.createRadialGradient(32, 32, 2, 32, 32, 31);
  shadowGradient.addColorStop(0, 'rgba(4, 5, 7, .90)');
  shadowGradient.addColorStop(.45, 'rgba(4, 5, 7, .55)');
  shadowGradient.addColorStop(1, 'rgba(10, 12, 14, 0)');
  shadowContext.fillStyle = shadowGradient;
  shadowContext.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(.55, .32),
    new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, toneMapped: false}));
  shadow.rotation.set(-Math.PI / 2, 0, 0);
  shadow.position.set(tyreContact.x, .012, tyreContact.z);
  shadow.renderOrder = 1;
  group.add(shadow);
  return group;
}
