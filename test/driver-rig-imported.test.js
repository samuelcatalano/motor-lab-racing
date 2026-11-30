import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {Group, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mountDriverRig} from '../src/driver-rig.js';

const assetUrl = new URL('../.local-assets/mixamo-kart-race.glb', import.meta.url);

test('imported driver wrists stay straight and hands stay fixed on the rim through full lock', async () => {
  const bytes = await readFile(assetUrl);
  const loader = new GLTFLoader();
  loader.register(() => ({name:'geometry-only', loadTexture:() => Promise.resolve(null)}));
  const {scene:body} = await loader.parseAsync(bytes.buffer.slice(
    bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const root = new Group();
  root.add(body);
  const wheel = body.getObjectByName('ImportedSteering');
  const pose = mountDriverRig(body, root, wheel);
  const fingers = [];
  body.traverse(node => {
    if (node.isBone && /HandMiddle1$/.test(node.name)) fingers.push(node);
  });
  const points = name => body.getObjectByName(name).getWorldPosition(new Vector3());
  const targets = ['L', 'R'].map(side => wheel.worldToLocal(points('RigHand' + side)));
  const previousForearmRotations = {};
  let worstWristAngle = 0;

  for (const normalizedSteer of [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1]) {
    wheel.quaternion.setFromAxisAngle(
      new Vector3(...wheel.userData.steeringAxis).normalize(), normalizedSteer * .54);
    pose(0, 0, 0);
    root.updateMatrixWorld(true);

    for (const [index, side] of ['L', 'R'].entries()) {
      const hand = points('RigHand' + side);
      const forearm = points('RigForearm' + side);
      const forearmBone = body.getObjectByName('RigForearm' + side);
      const finger = fingers.find(bone => bone.name.includes(side === 'L' ? 'LeftHand' : 'RightHand'));
      const knuckle = finger.getWorldPosition(new Vector3());
      const wristAngle = hand.clone().sub(forearm).normalize()
        .angleTo(knuckle.clone().sub(hand).normalize()) * 180 / Math.PI;
      worstWristAngle = Math.max(worstWristAngle, wristAngle);
      assert.ok((side === 'L' ? forearm.x : -forearm.x) > .08,
        side + " elbow crossed the driver's centreline at " + normalizedSteer);
      if (previousForearmRotations[side]) {
        assert.ok(forearmBone.quaternion.angleTo(previousForearmRotations[side]) < 20 * Math.PI / 180,
          side + ' forearm rotation flipped between steering samples');
      }
      previousForearmRotations[side] = forearmBone.quaternion.clone();
      assert.ok(wheel.worldToLocal(hand.clone()).distanceTo(targets[index]) < 1e-5,
        side + ' hand drifted off its steering target at ' + normalizedSteer);
    }
  }
  assert.ok(worstWristAngle < 20, 'worst wrist bend is ' + worstWristAngle.toFixed(1) + ' degrees');
});
