import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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
// Extintor preso na parede, com a base a 0,85 m do piso (centro a 1,15 m), acima da cabeça do piloto.
const EXTINGUISHER_AT = { x: -1.85, y: .85, z: -3.175 };

export async function loadWorkshopProps(manager) {
  // Caminho lido só no carregamento: nos testes do Node, import.meta.env não existe.
  const BASE = import.meta.env.BASE_URL + 'assets/garage/';
  const loader = new GLTFLoader(manager);
  const [workshop, chest, jack, generator, cans, extinguisher, bench, hose] = await Promise.all([
    loader.loadAsync(BASE + 'workshop-props.glb'),
    loader.loadAsync(BASE + 'rolling-tool-chest.glb'),
    loader.loadAsync(BASE + 'trolley-jack.glb'),
    loader.loadAsync(BASE + 'portable-generator.glb'),
    loader.loadAsync(BASE + 'jerry-cans.glb'),
    loader.loadAsync(BASE + 'fire-extinguisher.glb'),
    loader.loadAsync(BASE + 'workbench.glb'),
    loader.loadAsync(BASE + 'garden-hose-reel.glb'),
  ]);
  const group = new THREE.Group();
  bench.scene.position.set(BENCH_AT.x, 0, BENCH_AT.z);
  group.add(bench.scene);
  hose.scene.position.set(HOSE_REEL_AT.x, HOSE_REEL_AT.y - .41, HOSE_REEL_AT.z);
  group.add(hose.scene);
  group.add(workshop.scene);
  chest.scene.position.set(CHEST_AT.x, 0, CHEST_AT.z);
  group.add(chest.scene);
  // O cabo do modelo sai para +X; gira -90° em Y para ele apontar para +Z.
  jack.scene.rotation.y = -Math.PI / 2;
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
  group.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return group;
}
