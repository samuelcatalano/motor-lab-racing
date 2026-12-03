import { clamp, float, max, mix, uniform } from 'three/tsl';

const dryAsphaltFloor = .72;
const wetAsphaltFloor = .16;

// These edits are deliberately limited to authored M10 materials whose names describe the finish.
// Tread rubber and turned metal lips keep their source factors and maps.
const kartMaterialRules = new Map([
  ['c / original painted number shell', {surface:'paint', roughnessScale:.96}],
  ['competition 6 | lacquered rear guard', {surface:'paint', roughnessScale:.96}],
  ['competition 6 | lacquered sidepod', {surface:'paint', roughnessScale:.96}],
  ['racer | original amaranth shell #9f2b68', {surface:'paint', roughnessScale:.96}],
  ['racer | yellow race cloth', {surface:'fabric', roughnessFloor:.98}],
  ['racer | charcoal gloves and boots', {surface:'fabric', roughnessFloor:.98}],
]);

export function createFxPbrController(initialGraphics = {enabled:false}) {
  const materials = new Map();
  let graphics = initialGraphics;

  function applyCurrent(entry) {
    if (entry.asphalt) {
      const enabled = Boolean(graphics?.enabled);
      entry.dryFloor.value = enabled ? dryAsphaltFloor : 0;
      entry.wetFloor.value = enabled ? wetAsphaltFloor : 0;
      return;
    }

    if (typeof entry.material.roughness !== 'number') return;
    entry.material.roughness = !graphics?.enabled
      ? entry.roughness
      : entry.roughnessFloor === undefined
        ? entry.roughness * entry.roughnessScale
        : Math.max(entry.roughness, entry.roughnessFloor);
  }

  function apply(materialOrMaterials, {surface, wetness, roughnessScale = 1, roughnessFloor} = {}) {
    if (Array.isArray(materialOrMaterials)) {
      materialOrMaterials.forEach(material => apply(material, {surface, wetness, roughnessScale, roughnessFloor}));
      return materialOrMaterials;
    }
    const material = materialOrMaterials;
    if (!material?.isMaterial) return material;

    let entry = materials.get(material);
    if (!entry) {
      entry = {material, roughness:material.roughness, roughnessNode:material.roughnessNode};
      materials.set(material, entry);
    }
    entry.roughnessScale = roughnessScale;
    entry.roughnessFloor = roughnessFloor;
    entry.asphalt = surface === 'asphalt';

    if (entry.asphalt && !entry.dryFloor) {
      entry.dryFloor = uniform(0);
      entry.wetFloor = uniform(0);
      const localWetness = wetness?.isNode ? wetness : float(wetness ?? 0);
      const base = entry.roughnessNode ?? float(entry.roughness ?? 1);
      material.roughnessNode = max(base, mix(entry.dryFloor, entry.wetFloor, clamp(localWetness, 0, 1)));
      // Install the graph before the first scene compile. Profile changes later only update uniforms.
      material.needsUpdate = true;
    }
    applyCurrent(entry);
    return material;
  }

  function applyKart(root) {
    let changed = 0;
    root?.traverse?.(node => {
      if (!node.isMesh) return;
      const meshes = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of meshes) {
        const name = material?.name?.trim().toLowerCase().replace(/\.\d{3}$/, '');
        const rule = kartMaterialRules.get(name);
        if (!rule) continue;
        apply(material, rule);
        changed++;
      }
    });
    return changed;
  }

  function setGraphics(next) {
    graphics = next ?? {enabled:false};
    for (const entry of materials.values()) applyCurrent(entry);
  }

  return {apply, applyKart, setGraphics};
}
