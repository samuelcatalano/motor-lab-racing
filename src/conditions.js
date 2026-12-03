export const times = {
  day: { hour:'13:00', sun:[-.61, .58, .53], color:0xffebd1, power:2.8, sky:0xd9eaff, fill:.72, ambient:.55, phase:0, lamps:0 },
  dusk: { hour:'17:30', sun:[.92, .235, .26], color:0xffd073, power:2.65, sky:0xafc7ee, fill:.64, ambient:.35, phase:1, lamps:.14 },
  night: { hour:'21:30', sun:[-.66, -.30, .72], color:0xc4dbff, power:0, sky:0x91b3eb, fill:.49, ambient:.09, phase:2, lamps:1 },
};

const surfaceProfiles = {
  asphalt: {brake:1, brakeWet:.36, grip:10, gripWet:.47, drag:.105, dragWet:.035},
  kerb: {brake:.99, brakeWet:.39, grip:9.2, gripWet:.45, drag:.13, dragWet:.05},
  gravel: {brake:.78, brakeWet:.50, grip:2.8, gripWet:.28, drag:1.18, dragWet:.22},
  grass: {brake:1, brakeWet:.49, grip:4, gripWet:.35, drag:.85, dragWet:.17},
};

export function surfaceWeather(wetness, surface = 'asphalt') {
  if (typeof surface === 'boolean') surface = surface ? 'grass' : 'asphalt';
  const profile = surfaceProfiles[surface] ?? surfaceProfiles.asphalt;
  return {
    // The weather scales each zone's base response without changing the surface order.
    brake:profile.brake - wetness * profile.brakeWet,
    yaw:1 - wetness * .26,
    grip:profile.grip * (1 - wetness * profile.gripWet),
    drag:profile.drag + wetness * profile.dragWet,
  };
}
