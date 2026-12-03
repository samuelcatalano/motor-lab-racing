import { medalFor, medalTargets } from './medals.js';
import { roundedSector } from './track-list.js';

export function summarizeLap(track, condition, hour, lap, previousBest) {
  const ms = Math.round(lap.time * 1000);
  const reference = !track.approximate && Number.isFinite(previousBest) && previousBest > 0
    ? Math.round(previousBest * 1000) : null;
  const targets = medalTargets(track, condition);
  const medal = medalFor(targets, lap.time);
  const previousMedal = medalFor(targets, previousBest);
  const sectors = lap.sectorEnds.map((seconds, index, ends) =>
    roundedSector(index === ends.length - 1 ? lap.time : seconds, ends[index - 1] ?? 0));
  return {
    trackName:track.name, condition, hour, ms, reference, sectors, medal,
    provisional:Boolean(track.approximate),
    delta:reference === null ? null : ms - reference,
    newMedal:Boolean(medal && medal.id !== previousMedal?.id && (reference === null || ms < reference)),
  };
}
