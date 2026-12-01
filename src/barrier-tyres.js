import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Pneus de corrida (HARD, MEDIUM, SOFT) para as barreiras da pista: só a borracha, centrada na origem e com o eixo
// na vertical. Preparados por tools/blender/f1-tyres-prep.py a partir do pacote F1 Tyres Pack 2022 (ver CREDITS.md).
export async function loadBarrierTyres(manager) {
  // Caminho lido só no carregamento: nos testes do Node, import.meta.env não existe.
  const url = import.meta.env.BASE_URL + 'assets/tyres/f1-tyres.glb';
  const gltf = await new GLTFLoader(manager).loadAsync(url);
  const tyres = {};
  gltf.scene.traverse(object => {
    if (object.isMesh) tyres[object.name.toLowerCase()] = object;
  });
  for (const name of ['hard', 'medium', 'soft']) {
    if (!tyres[name]) throw new Error('Pneu ' + name + ' ausente em f1-tyres.glb');
  }
  return tyres;
}
