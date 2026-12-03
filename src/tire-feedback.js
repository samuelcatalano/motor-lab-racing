const unit = value => Math.max(0, Math.min(1, value));

export function tireFeedback(speed, sideSlip, brake, surface = 'asphalt') {
  if (typeof surface === 'boolean') surface = surface ? 'grass' : 'asphalt';
  const moving = unit((speed - 3) / 9);
  const lateral = unit((Math.abs(sideSlip) - .23) / 1.05);
  const braking = unit((brake - .44) / .56) * moving;
  const stress = unit(.8 * lateral + .76 * braking) * moving;
  if (surface === 'gravel') {
    return {squeal:0, smoke:0, dust:unit(stress * 1.05 + moving * .48)};
  }
  if (surface === 'grass') {
    return {squeal:0, smoke:0, dust:unit(stress * .85 + moving * .24)};
  }
  if (surface === 'kerb') {
    return {squeal:stress * .88, smoke:unit((stress - .42) / .70), dust:0};
  }
  return {
    squeal:stress,
    smoke:unit((stress - .38) / .62),
    dust:0,
  };
}
