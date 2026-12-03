import { Euler, Quaternion, Vector3 } from 'three/webgpu';

const localAxis = new Vector3(0, 1, 0);
const pedalAxis = new Vector3(1, 0, 0);

export function solveElbow(shoulder, wrist, pole, upper, lower, elbow, axis, bend) {
  axis.subVectors(wrist, shoulder);
  const distance = Math.min(upper + lower - .00001,
    Math.max(Math.abs(upper - lower) + .00001, axis.length()));
  axis.normalize();
  bend.subVectors(pole, shoulder).addScaledVector(axis, -bend.dot(axis)).normalize();
  const projection = (upper ** 2 + distance ** 2 - lower ** 2) / (2 * distance);
  const rise = Math.sqrt(Math.max(0, upper ** 2 - projection ** 2));
  return elbow.copy(shoulder).addScaledVector(axis, projection).addScaledVector(bend, rise);
}

function relativeQuaternion(object, root) {
  return root.getWorldQuaternion(new Quaternion()).invert()
    .multiply(object.getWorldQuaternion(new Quaternion()));
}

function aimBone(bone, neutral, joint, target, local, turn) {
  local.copy(target);
  bone.parent.worldToLocal(local);
  local.sub(bone.position).normalize();
  turn.setFromUnitVectors(joint, local);
  bone.quaternion.multiplyQuaternions(turn, neutral);
  bone.updateWorldMatrix(false, true);
}

function racerFingerBones(hand) {
  const bones = new Map();
  hand.traverse(bone => {
    const finger = bone.name.match(/Hand(Index|Middle|Ring|Pinky|Thumb)[1-4]$/);
    if (finger) bones.set(finger[0], bone);
  });
  return bones;
}

function wrapRacerFingers(bones, wheel, normal) {
  const rimRadius = .14175;
  const up = new Vector3(0, 1, 0).addScaledVector(normal, -normal.y).normalize();
  const local = new Vector3(), turn = new Quaternion();
  const worldTarget = target => wheel.localToWorld(target);
  const wheelPosition = bone => wheel.worldToLocal(bone.getWorldPosition(new Vector3()));
  function section(point) {
    const radial = point.clone().addScaledVector(normal, -point.dot(normal)).normalize();
    const depth = .092 * rimRadius * radial.dot(up);
    return {radial, depth};
  }
  function pointJoint(joint, child, target) {
    const rest = joint.quaternion.clone();
    const direction = child.position.clone().applyQuaternion(rest).normalize();
    aimBone(joint, rest, direction, worldTarget(target), local, turn);
  }
  // The padded glove needs extra clearance between its articulated joints.
  for (const [name, baseClearance, clearance, tipClearance = clearance] of [
    ['Index', .026, .030], ['Middle', .031, .033], ['Ring', .031, .033, .043], ['Pinky', .030, .031],
  ]) {
    const chain = [1, 2, 3, 4].map(index => bones.get('Hand' + name + index));
    if (chain.some(bone => !bone)) continue;
    const {radial, depth} = section(wheelPosition(chain[0]));
    for (const [i, gloveClearance] of [baseClearance, clearance, tipClearance].entries()) {
      const joint = chain[i], child = chain[i + 1];
      const point = wheelPosition(joint);
      const across = point.dot(radial) - rimRadius;
      const axial = point.dot(normal) - depth;
      const radius = Math.hypot(across, axial);
      const length = joint.getWorldPosition(new Vector3()).distanceTo(child.getWorldPosition(new Vector3()));
      // Match the segment length while moving its tip around the padded rim.
      const cosine = (radius ** 2 + gloveClearance ** 2 - length ** 2) / (2 * radius * gloveClearance);
      const angle = Math.atan2(axial, across) - Math.acos(Math.max(-1, Math.min(1, cosine)));
      pointJoint(joint, child, radial.clone().multiplyScalar(rimRadius + gloveClearance * Math.cos(angle))
        .addScaledVector(normal, depth + gloveClearance * Math.sin(angle)));
    }
  }
  const thumbRoot = bones.get('HandThumb1'), thumbBase = bones.get('HandThumb2');
  const thumb = bones.get('HandThumb3'), thumbTip = bones.get('HandThumb4');
  if (thumbRoot && thumbBase && thumb && thumbTip) {
    // Oppose the fingers with the thumb pad against the driver's side of the inner rim.
    const {radial, depth} = section(wheelPosition(bones.get('HandMiddle1')));
    pointJoint(thumbRoot, thumbBase, radial.clone().multiplyScalar(rimRadius - .004)
      .addScaledVector(normal, depth + .044).addScaledVector(up, .017));
    pointJoint(thumbBase, thumb, radial.clone().multiplyScalar(rimRadius - .017)
      .addScaledVector(normal, depth + .026).addScaledVector(up, .029));
    pointJoint(thumb, thumbTip, radial.multiplyScalar(rimRadius - .016)
      .addScaledVector(normal, depth + .016).addScaledVector(up, .041));
  }
}

function mountGripFlex(bones) {
  const joints = [];
  for (const [finger, travel] of [['Index', .09], ['Ring', .06], ['Pinky', .12]]) {
    const joint = bones.get('Hand' + finger + '2');
    const tip = bones.get('Hand' + finger + '3');
    if (!joint || !tip) continue;
    // Open the middle knuckle in its own bend plane, mirrored by the authored pose.
    const incoming = joint.position.clone().applyQuaternion(joint.quaternion.clone().invert()).normalize();
    const axis = tip.position.clone().normalize().cross(incoming);
    if (axis.lengthSq() > 1e-6) joints.push({joint, rest:joint.quaternion.clone(), axis:axis.normalize(), travel});
  }
  return joints;
}

function limb(upper, lower, end) {
  const start = upper.getWorldPosition(new Vector3());
  const joint = lower.getWorldPosition(new Vector3());
  const tip = end.getWorldPosition(new Vector3());
  return {
    upper, lower, end, joint, tip,
    upperRest: upper.quaternion.clone(), lowerRest: lower.quaternion.clone(),
    upperDirection: lower.position.clone().applyQuaternion(upper.quaternion).normalize(),
    lowerDirection: end.position.clone().applyQuaternion(lower.quaternion).normalize(),
    upperLength: start.distanceTo(joint), lowerLength: joint.distanceTo(tip),
  };
}

function mountLeg(body, root, side) {
  const thigh = body.getObjectByName('RigThigh' + side);
  const shin = body.getObjectByName('RigShin' + side);
  const foot = body.getObjectByName('RigFoot' + side);
  if (!thigh || !shin || !foot) return null;
  const pose = limb(thigh, shin, foot);
  const pedal = body.getObjectByName(side === 'R' ? 'ThrottlePedal' : 'BrakePedal');
  const contact = pedal?.getObjectByName('PedalContact' + side);
  const neutral = root.worldToLocal(pose.tip);
  const offset = contact && neutral.clone().sub(
    pedal.userData.soleAtBind ? new Vector3().fromArray(pedal.userData.soleAtBind) :
      root.worldToLocal(contact.getWorldPosition(new Vector3())));
  return {
    ...pose, side, neutral, contact, pedal, offset,
    pole:root.worldToLocal(pose.joint),
    orientation:relativeQuaternion(foot, root),
    restPedalAngle:pedal?.rotation.x ?? 0,
  };
}

export function mountDriverRig(body, root, wheel, {preserveAuthoredElbows = false} = {}) {
  const spine = body?.getObjectByName('RigSpine');
  const head = body?.getObjectByName('RigHead');
  if (!spine || !head) return null;
  const rigData = body.getObjectByName('LippiRig')?.userData;
  const racerRig = rigData?.assetSource === 'Adobe Mixamo Racer';
  const authoredGrip = rigData?.cockpitGripAuthored === true ||
    rigData?.garageGripAuthored === true || body.userData.garageGripAuthored === true;
  const detailedRacer = racerRig && !authoredGrip;

  root.updateWorldMatrix(true, true);
  // Distribute rotation along the seated spine. The neck counter-rolls to steady the visor.
  const midBack = body.getObjectByName('mixamorig6Spine1');
  const chest = body.getObjectByName('mixamorig6Spine2');
  const neck = body.getObjectByName('mixamorig6Neck');
  const articulated = rigData?.cockpitGripAuthored && midBack && chest && neck && !preserveAuthoredElbows;
  const segments = articulated ? [
    [spine, .50, .48, .04], [midBack, .40, .35, .10], [chest, .42, .36, .18],
    [neck, -.32, -.34, .38], [head, -.26, -.39, .45],
  ] : [[spine, 1, 1, 0], [head, 0, 0, 1]];
  const upperBody = segments.map(([bone, nod, roll, yaw]) => {
    const frame = relativeQuaternion(bone.parent, root);
    return {bone, nod, roll, yaw, frame, inverse:frame.clone().invert(), rest:bone.quaternion.clone()};
  });

  const arms = ['L', 'R'].map(side => {
    const upper = body.getObjectByName('RigUpperArm' + side);
    const lower = body.getObjectByName('RigForearm' + side);
    const hand = body.getObjectByName('RigHand' + side);
    const twist = body.getObjectByName('RigWristTwist' + side);
    const pose = limb(upper, lower, hand);
    const grip = wheel.worldToLocal(pose.tip);
    const gripOrientation = relativeQuaternion(hand, wheel);
    const fingerBones = racerRig ? racerFingerBones(hand) : null;
    const fingers = detailedRacer ? fingerBones : null;
    const fingerDirection = preserveAuthoredElbows ? null :
      fingerBones?.get('HandMiddle1')?.position.clone().normalize() ?? null;
    let collarMotion;
    if (rigData?.cockpitGripAuthored && !preserveAuthoredElbows) {
      const collar = upper.parent;
      const frame = collar.parent;
      const shoulder = frame.worldToLocal(upper.getWorldPosition(new Vector3()));
      const reach = frame.worldToLocal(hand.getWorldPosition(new Vector3())).sub(shoulder).normalize();
      const lift = localAxis.clone().applyQuaternion(relativeQuaternion(frame, root).invert());
      const axis = shoulder.sub(collar.position).cross(reach.addScaledVector(lift, .55)).normalize();
      collarMotion = {collar, rest:collar.quaternion.clone(), axis};
    }
    let rimNormal;
    if (detailedRacer) {
      // Opposed palms sit at nine and three, with the thumbs on the inner rim.
      const axis = new Vector3().fromArray(wheel.userData.steeringAxis).normalize();
      const turn = new Quaternion().setFromAxisAngle(axis, side === 'L' ? -.08 : .08);
      const middle = fingers.get('HandMiddle1');
      const knuckleOffset = middle &&
        wheel.worldToLocal(middle.getWorldPosition(new Vector3())).sub(grip).applyQuaternion(turn);
      grip.applyQuaternion(turn);
      gripOrientation.premultiply(turn);
      if (knuckleOffset) {
        // Rotate about the knuckles so the wrist straightens without moving the grip off the rim.
        const relax = new Quaternion().setFromAxisAngle(pedalAxis, -.43);
        grip.add(knuckleOffset).sub(knuckleOffset.applyQuaternion(relax));
        gripOrientation.premultiply(relax);
        const roll = new Quaternion().setFromAxisAngle(knuckleOffset.normalize(), side === 'L' ? .48 : -.48);
        gripOrientation.premultiply(roll);
      }
      rimNormal = axis;
      const outward = grip.clone().addScaledVector(rimNormal, -grip.dot(rimNormal)).normalize();
      grip.addScaledVector(outward, -.004);
      // Protract the shoulders so the outside arm can reach the raised grip at full lock.
      const collar = upper.parent;
      const shoulderAxis = localAxis.clone().applyQuaternion(relativeQuaternion(collar.parent, root).invert());
      collar.quaternion.premultiply(new Quaternion().setFromAxisAngle(shoulderAxis, side === 'L' ? -.4 : .4));
    }
    return {
      ...pose, side, collarMotion, gripFlex:rigData?.cockpitGripAuthored && fingerBones ? mountGripFlex(fingerBones) : [],
      twist, twistRest:twist?.quaternion.clone(),
      handRestInverse:pose.end.quaternion.clone().invert(),
      pole:spine.worldToLocal(pose.joint), grip, gripOrientation, fingers, fingerDirection, rimNormal,
    };
  });
  const legs = ['L', 'R'].map(side => mountLeg(body, root, side)).filter(Boolean);

  const delta = new Quaternion(), wheelRotation = new Quaternion(), turn = new Quaternion();
  const wristDelta = new Quaternion(), wristShare = new Quaternion();
  const footRotation = new Quaternion(), kartRotation = new Quaternion();
  const leanAngles = new Euler();
  const start = new Vector3(), tip = new Vector3(), pole = new Vector3(), joint = new Vector3();
  const axis = new Vector3(), bend = new Vector3(), local = new Vector3();
  const handDirection = new Vector3();
  function aimLimb(pose) {
    pose.upper.getWorldPosition(start);
    solveElbow(start, tip, pole, pose.upperLength, pose.lowerLength, joint, axis, bend);
    aimBone(pose.upper, pose.upperRest, pose.upperDirection, joint, local, turn);
    aimBone(pose.lower, pose.lowerRest, pose.lowerDirection, tip, local, turn);
  }

  return (lean, pitch, look, throttle = 0, brake = 0, steer = 0) => {
    for (const segment of upperBody) {
      delta.setFromEuler(leanAngles.set(pitch * segment.nod, -look * segment.yaw, lean * segment.roll));
      segment.bone.quaternion.copy(segment.inverse).multiply(delta).multiply(segment.frame).multiply(segment.rest);
    }
    root.updateWorldMatrix(true, true);
    wheel.getWorldQuaternion(wheelRotation);

    for (const arm of arms) {
      const shoulderLoad = (arm.side === 'L' ? steer : -steer);
      if (arm.collarMotion) {
        const {collar, rest, axis} = arm.collarMotion;
        // Reach with the rising hand and allow a shorter recoil on the pulling side.
        turn.setFromAxisAngle(axis, shoulderLoad * (shoulderLoad > 0 ? .18 : .08));
        collar.quaternion.multiplyQuaternions(turn, rest);
      }
      wheel.localToWorld(tip.copy(arm.grip));
      if (arm.fingerDirection) {
        // Swivel each elbow so the forearm approaches the wheel-aligned hand naturally.
        handDirection.copy(arm.fingerDirection).applyQuaternion(arm.gripOrientation)
          .applyQuaternion(wheelRotation);
        arm.upper.getWorldPosition(start);
        axis.subVectors(tip, start).normalize();
        bend.copy(handDirection).addScaledVector(axis, -handDirection.dot(axis));
        if (bend.lengthSq() > 1e-8) {
          bend.normalize().negate();
          if (arm.collarMotion) {
            // Keep some of the seated elbow flare as the wrist turns with the rim.
            spine.localToWorld(local.copy(arm.pole)).sub(start);
            local.addScaledVector(axis, -local.dot(axis)).normalize();
            bend.lerp(local, .18 * Math.abs(shoulderLoad));
          }
          pole.copy(start).add(bend);
        } else spine.localToWorld(pole.copy(arm.pole));
      } else {
        spine.localToWorld(pole.copy(arm.pole));
      }
      aimLimb(arm);
      arm.lower.getWorldQuaternion(turn).invert();
      arm.end.quaternion.copy(turn).multiply(wheelRotation).multiply(arm.gripOrientation);
      arm.end.updateWorldMatrix(false, true);
      if (arm.twist) {
        // Distribute only steering rotation, preserving the twist bone's own bind pose.
        wristDelta.copy(arm.end.quaternion).multiply(arm.handRestInverse);
        wristShare.identity().slerp(wristDelta, .5);
        arm.twist.quaternion.multiplyQuaternions(wristShare, arm.twistRest);
        arm.twist.updateWorldMatrix(false, false);
      }
      // Ease the pushing hand at turn-in. The thumb and middle finger keep their purchase.
      const release = Math.min(1, Math.max(0, arm.side === 'L' ? steer : -steer));
      for (const {joint, rest, axis, travel} of arm.gripFlex) {
        turn.setFromAxisAngle(axis, travel * release * release * (3 - 2 * release));
        joint.quaternion.multiplyQuaternions(rest, turn);
      }
      if (arm.fingers) {
        wrapRacerFingers(arm.fingers, wheel, arm.rimNormal);
        arm.fingers = null;
      }
    }

    root.getWorldQuaternion(kartRotation);
    for (const leg of legs) {
      const right = leg.side === 'R';
      const press = right ? throttle : brake;
      // The throttle rolls under the boot. Braking uses less ankle travel and more knee extension.
      footRotation.setFromAxisAngle(pedalAxis, press * (right ? .235 : .105));
      if (leg.contact) {
        leg.pedal.rotation.x = leg.restPedalAngle + press * (right ? .32 : .25);
        leg.contact.getWorldPosition(tip);
        root.worldToLocal(tip).add(local.copy(leg.offset).applyQuaternion(footRotation));
      } else {
        tip.copy(leg.neutral);
        tip.z += press * .019;
        tip.y += press * .007;
      }
      root.localToWorld(tip);
      pole.copy(leg.pole);
      if (leg.contact) pole.x += (right ? -1 : 1) * press * (right ? .007 : .012);
      root.localToWorld(pole);
      aimLimb(leg);
      leg.lower.getWorldQuaternion(turn).invert();
      leg.end.quaternion.copy(turn).multiply(kartRotation).multiply(footRotation).multiply(leg.orientation);
      leg.end.updateWorldMatrix(false, true);
    }
  };
}
