import { tireFeedback } from './tire-feedback.js';
import { surfaceWeather } from './conditions.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const WHEEL_CONTACTS = [
  [.56, -.54], [.56, .54], [-.57, -.54], [-.57, .54],
];
const CHASSIS_CORNERS = [
  [.88, -.64], [.88, .64], [-.88, -.64], [-.88, .64],
];

function classifySurface(track, location) {
  if (typeof track.surfaces?.classify === 'function') {
    return track.surfaces.classify(location.progress, location.offset);
  }
  return location.distance > track.width / 2 + .45 ? 'grass' : 'asphalt';
}

function contactSurface(track, x, z, forwardX, forwardZ, longitudinal, lateral) {
  const normalX = -forwardZ, normalZ = forwardX;
  const contactX = x + forwardX * longitudinal + normalX * lateral;
  const contactZ = z + forwardZ * longitudinal + normalZ * lateral;
  const location = track.nearest(contactX, contactZ);
  return classifySurface(track, location);
}

function resolveBarrierCollision(kart, track) {
  if (typeof track.surfaces?.barrierAt !== 'function') return null;
  let impact = null;
  for (let pass = 0; pass < 2; pass++) {
    const fx = Math.cos(kart.angle), fz = Math.sin(kart.angle);
    const nx = -fz, nz = fx;
    let deepest = 0, hit = null;
    for (const [longitudinal, lateral] of CHASSIS_CORNERS) {
      const cornerX = kart.x + fx * longitudinal + nx * lateral;
      const cornerZ = kart.z + fz * longitudinal + nz * lateral;
      const location = track.nearest(cornerX, cornerZ);
      const side = Math.sign(location.offset);
      if (!side) continue;
      const barrier = track.surfaces.barrierAt(location.progress, side);
      if (!barrier) continue;
      const radius = barrier.kind === 'tire' ? .34 : barrier.kind === 'post' ? .10 : .08;
      const penetration = side * location.offset - (side * barrier.offset - radius);
      if (penetration <= deepest) continue;
      const tangent = track.at(location.progress).tangent;
      deepest = penetration;
      hit = {
        normalX: -tangent.z * side,
        normalZ: tangent.x * side,
        longitudinal,
        side,
        pointX: cornerX,
        pointZ: cornerZ,
      };
    }
    if (!hit) break;
    kart.x -= hit.normalX * (deepest + .006);
    kart.z -= hit.normalZ * (deepest + .006);
    const normalSpeed = kart.vx * hit.normalX + kart.vz * hit.normalZ;
    if (normalSpeed > 0) {
      if (!impact || normalSpeed > impact.speed) impact = {...hit, speed:normalSpeed};
      const tangentX = kart.vx - hit.normalX * normalSpeed;
      const tangentZ = kart.vz - hit.normalZ * normalSpeed;
      const reflectedNormal = -normalSpeed * .18;
      kart.vx = tangentX * .84 + hit.normalX * reflectedNormal;
      kart.vz = tangentZ * .84 + hit.normalZ * reflectedNormal;
      kart.angle += clamp(hit.longitudinal * hit.side * normalSpeed * .008, -.055, .055);
    }
  }
  return impact;
}

export function spawn(track) {
  const {point, tangent} = track.at(1 - 14 / track.length);
  return {x: point.x, z: point.z, angle: Math.atan2(tangent.z, tangent.x),
    vx: 0, vz: 0, speed: 0, steer: 0, spin: 0, throttle: 0, brake: 0,
    squeal: 0, smoke: 0, dust: 0, spray: 0, gravel: 0,
    impact:0, impactId:0, impactSide:1, impactSpeed:0};
}

export function drive(kart, input, track, dt, wetness = 0) {
  const {x, z} = kart;
  const forwardX = Math.cos(kart.angle), forwardZ = Math.sin(kart.angle);
  let brake = 0, yawFactor = 0, steeringFactor = 0, grip = 0, drag = 0;
  let speedLimit = 0, runoffDeceleration = 0, kerbRatio = 0, rearGravel = 0;
  for (const [longitudinal, lateral] of WHEEL_CONTACTS) {
    const surface = contactSurface(track, x, z, forwardX, forwardZ, longitudinal, lateral);
    if (longitudinal < 0 && surface === 'gravel') rearGravel += .5;
    const weather = surfaceWeather(wetness, surface);
    brake += weather.brake * .25;
    yawFactor += weather.yaw * .25;
    steeringFactor += (surface === 'gravel' ? 1.24 : surface === 'grass' ? 1.16
      : surface === 'kerb' ? 1.63 : 1.75) * .25;
    grip += weather.grip * .25;
    drag += weather.drag * .25;
    speedLimit += (surface === 'gravel' ? 14 : surface === 'grass' ? 12 : 26) * .25;
    runoffDeceleration += (surface === 'gravel' ? 18 : surface === 'grass' ? 15 : 4) * .25;
    if (surface === 'kerb') kerbRatio += .25;
  }
  const centerLocation = track.nearest(x, z);
  const centerSurface = classifySurface(track, centerLocation);
  let speed = kart.vx * forwardX + kart.vz * forwardZ;
  let slip = -kart.vx * forwardZ + kart.vz * forwardX;
  const power = 8.9 * (1 - clamp(speed / 30, 0, 1));
  const braking = speed > .55 ? 15 * brake : 3.2;
  speed += (input.throttle * power - braking * input.brake) * dt;
  speed *= Math.exp(-drag * dt);
  speed = Math.min(speed, Math.max(speedLimit, speed - runoffDeceleration * dt));
  speed = Math.max(speed, -4.5);
  if (Math.abs(speed) < .1 && !input.throttle && !input.brake) speed = 0;

  kart.steer += (input.steer - kart.steer) * (1 - Math.exp(-14 * dt));
  const yaw = kart.steer * clamp(speed / 4, -1, 1) * steeringFactor * yawFactor
    / (1 + Math.abs(speed) / 21);
  kart.angle += yaw * dt;
  slip = (slip - speed * yaw * dt) * Math.exp(-grip * dt);
  // Crossing raised zebras adds a faint chassis vibration without changing the racing line.
  slip += Math.sin(kart.spin * 1.7) * kerbRatio * .006 * clamp(Math.abs(speed) / 8, 0, 1);
  const fx = Math.cos(kart.angle), fz = Math.sin(kart.angle);
  kart.vx = fx * speed - fz * slip;
  kart.vz = fz * speed + fx * slip;
  kart.x += kart.vx * dt;
  kart.z += kart.vz * dt;
  const location = track.nearest(kart.x, kart.z);
  const offTrack = location.distance > track.width / 2 + 1.35;
  kart.impact = Math.max(0, (kart.impact ?? 0) - dt * 4.8);
  const collision = resolveBarrierCollision(kart, track);
  if (collision?.speed > 2.35) {
    kart.impact = Math.max(kart.impact, clamp(collision.speed / 8.5, .24, 1));
    kart.impactId = (kart.impactId ?? 0) + 1;
    kart.impactSide = collision.side;
    kart.impactSpeed = collision.speed;
    kart.impactX = collision.pointX;
    kart.impactZ = collision.pointZ;
    kart.impactNormalX = collision.normalX;
    kart.impactNormalZ = collision.normalZ;
  }
  const afterContact = track.nearest(kart.x, kart.z);
  const escapedSide = Math.sign(afterContact.offset);
  const escapedBarrier = escapedSide && typeof track.surfaces?.barrierAt === 'function'
    ? track.surfaces.barrierAt(afterContact.progress, escapedSide) : null;
  const recoveryLimit = escapedBarrier
    ? Math.abs(escapedBarrier.offset) + 1.25 : track.width / 2 + 12.5;
  // Emergency recovery applies only beyond both the visible barrier and the full run-off.
  if (afterContact.distance > track.width / 2 + 1.35
    && Math.abs(afterContact.offset) > recoveryLimit) {
    kart.x = x;
    kart.z = z;
    kart.vx *= -.14;
    kart.vz *= -.14;
  }
  kart.speed = Math.hypot(kart.vx, kart.vz);
  kart.spin += speed * dt / .135;
  const feedback = tireFeedback(Math.max(0, speed), slip, input.brake, centerSurface);
  kart.throttle = input.throttle;
  kart.brake = input.brake;
  kart.squeal = feedback.squeal * (1 - wetness * .72);
  kart.smoke = feedback.smoke * (1 - wetness);
  kart.dust = feedback.dust * (1 - wetness);
  const gravelMotion = clamp((kart.speed - 2) / 10, 0, 1);
  const gravelStress = .22 + clamp(Math.abs(slip) / 1.15, 0, 1) * .52 + input.brake * .26;
  kart.gravel = rearGravel * gravelMotion * gravelStress * (1 - wetness * .35);
  const sprayFactor = centerSurface === 'grass' ? .48 : centerSurface === 'gravel' ? .68 : 1;
  kart.spray = wetness * clamp((kart.speed - 2) / 19, 0, 1) * sprayFactor;
  return {x, z, offTrack};
}
