// Ritmos-alvo fixos em km/h médios. A distância converte o ritmo em tempo por traçado.
const tiers = [
  {id:'bronze', name:'Bronze', dry:45, wet:36},
  {id:'silver', name:'Prata', dry:52, wet:42},
  {id:'gold', name:'Ouro', dry:60, wet:49},
];

export function medalTargets(track, condition) {
  const distance = track.referenceLength ?? track.length;
  if (track.approximate || !Number.isFinite(distance) || distance <= 0 || (condition !== 'dry' && condition !== 'wet')) return [];
  return tiers.map(({id, name, [condition]:pace}) => ({
    id, name, pace, ms:Math.floor(distance * 3600 / pace),
  }));
}

export function medalFor(targets, best) {
  if (!Number.isFinite(best) || best <= 0) return null;
  const ms = Math.round(best * 1000);
  return targets.findLast(target => ms <= target.ms) ?? null;
}
