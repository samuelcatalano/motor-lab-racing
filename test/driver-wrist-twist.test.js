import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Quaternion, Vector3 } from 'three';
import { mountDriverRig } from '../src/driver-rig.js';

function joint(parent, name, x, y, z) {
  const node = new Group();
  node.name = name;
  node.position.copy(parent.worldToLocal(new Vector3(x, y, z)));
  parent.add(node);
  return node;
}

test('wrist twist receives half of the hand rotation relative to its rest pose', () => {
  const root = new Group();
  const wheel = joint(root, 'Steering', 0, .42, .2);
  const spine = joint(root, 'RigSpine', 0, .32, -.2);
  joint(spine, 'RigHead', 0, .7, -.1);
  const hands = ['L', 'R'].map((side, index) => {
    const sign = index === 0 ? 1 : -1;
    const upper = joint(spine, 'RigUpperArm' + side, sign * .16, .54, -.1);
    const forearm = joint(upper, 'RigForearm' + side, sign * .24, .43, .02);
    const hand = joint(forearm, 'RigHand' + side, sign * .17, .48, .2);
    const twist = joint(forearm, 'RigWristTwist' + side, sign * .17, .48, .2);
    hand.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), sign * .31);
    twist.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -sign * .12);
    return {side, hand, twist, handRest:hand.quaternion.clone(), twistRest:twist.quaternion.clone()};
  });
  const pose = mountDriverRig(root, root, wheel);

  for (const normalizedSteer of [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1]) {
    wheel.rotation.z = normalizedSteer * .54;
    pose(0, 0, 0);
    for (const arm of hands) {
      const handDelta = arm.hand.quaternion.clone().multiply(arm.handRest.clone().invert());
      const distributed = new Quaternion().identity().slerp(handDelta, .5);
      const twistDelta = arm.twist.quaternion.clone().multiply(arm.twistRest.clone().invert());
      assert.ok(twistDelta.angleTo(distributed) < 1e-7,
        arm.side + ' twist diverges from the half relative hand rotation');
    }
  }
});
