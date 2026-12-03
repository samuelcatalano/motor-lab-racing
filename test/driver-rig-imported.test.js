import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {Group, Quaternion, Triangle, Vector3} from 'three';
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

test('M10 shoulders follow the pushing hand and the arms return to the seated grip on the straight', async () => {
  const bytes = await readFile(new URL('../public/assets/kart/m10-kart.glb', import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({name:'geometry-only', loadTexture:() => Promise.resolve(null)}));
  const {scene:body} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const root = new Group();
  root.add(body);
  const wheel = body.getObjectByName('ImportedSteering');
  const axis = new Vector3(...wheel.userData.steeringAxis).normalize();
  const pose = mountDriverRig(body, root, wheel);
  function steer(amount) {
    wheel.quaternion.setFromAxisAngle(axis, amount * .54);
    pose(0, 0, 0, 0, 0, amount);
    root.updateMatrixWorld(true);
  }
  const position = bone => wheel.worldToLocal(bone.getWorldPosition(new Vector3()));
  steer(0);
  const worldPoint = bone => bone.getWorldPosition(new Vector3());
  const hands = ['Left', 'Right'].map(side => {
    const finger = name => body.getObjectByName('mixamorig6' + side + 'Hand' + name);
    const anchors = [finger('Thumb4'), finger('Middle4'), body.getObjectByName('RigHand' + side[0])];
    const tips = ['Index4', 'Ring4', 'Pinky4'].map(finger);
    const shoulder = body.getObjectByName('RigUpperArm' + side[0]);
    const elbow = body.getObjectByName('RigForearm' + side[0]);
    return {shoulder, elbow, shoulderRest:worldPoint(shoulder), elbowRest:worldPoint(elbow),
      anchors, tips, anchorRest:anchors.map(position), tipRest:tips.map(position)};
  });
  for (const amount of [-1, -.5, 0, .5, 1, 0]) {
    steer(amount);
    for (const [i, hand] of hands.entries()) {
      const shoulderTravel = worldPoint(hand.shoulder).distanceTo(hand.shoulderRest);
      const elbowTravel = worldPoint(hand.elbow).distanceTo(hand.elbowRest);
      const pushing = (i === 0 ? amount : -amount) > 0;
      if (amount === 0) {
        assert.ok(shoulderTravel < 1e-5 && elbowTravel < 1e-5, 'both joints recover the seated pose');
      } else {
        const travelPerLock = shoulderTravel / Math.abs(amount);
        assert.ok(pushing ? travelPerLock > .015 && travelPerLock < .03 : travelPerLock > .003 && travelPerLock < .015);
        assert.ok(elbowTravel > shoulderTravel && elbowTravel < .19);
      }
      hand.anchors.forEach((bone, j) => assert.ok(position(bone).distanceTo(hand.anchorRest[j]) < 1e-5));
      hand.tips.forEach((bone, j) => {
        const travel = position(bone).distanceTo(hand.tipRest[j]);
        assert.ok(pushing ? travel > .0001 && travel < .009 : travel < 1e-5);
      });
    }
  }
  // Compare the visor and chest in kart space, including the inherited rotations.
  const chest = body.getObjectByName('mixamorig6Spine2'), head = body.getObjectByName('RigHead');
  const neutral = [chest, head].map(bone => bone.getWorldQuaternion(new Quaternion()).invert());
  const facing = (bone, i) => new Vector3(0, 0, 1)
    .applyQuaternion(bone.getWorldQuaternion(new Quaternion()).multiply(neutral[i]));
  for (const direction of [-1, 1]) {
    wheel.quaternion.setFromAxisAngle(axis, direction * .54);
    pose(direction * .062, .125, direction * .168, 0, 1, direction);
    const chestAim = facing(chest, 0), visorAim = facing(head, 1);
    assert.ok(-direction * visorAim.x > .1, 'visor points into the bend');
    assert.ok(chestAim.y < visorAim.y && visorAim.y < 0, 'neck steadies the visor under braking');
    for (const hand of hands) {
      hand.anchors.forEach((bone, j) => assert.ok(position(bone).distanceTo(hand.anchorRest[j]) < 1e-5));
    }
  }
});

test('M10 boots stay on their own moving pedals under throttle and braking', async () => {
  const bytes = await readFile(new URL('../public/assets/kart/m10-kart.glb', import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({name:'geometry-only', loadTexture:() => Promise.resolve(null)}));
  const {scene:body} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const wheel = body.getObjectByName('ImportedSteering');
  const pose = mountDriverRig(body, body, wheel);
  const point = node => node.getWorldPosition(new Vector3());
  let boots;
  body.traverse(node => { if (node.isSkinnedMesh && node.material.name.includes('charcoal gloves')) boots = node; });
  pose(0, 0, 0);
  body.updateMatrixWorld(true);
  const feet = ['R', 'L'].map(side => {
    const pad = body.getObjectByName('PedalContact' + side), knee = body.getObjectByName('RigShin' + side);
    const contact = point(pad), sole = new Vector3();
    let nearest = Infinity, index = -1;
    for (let i = 0; i < boots.geometry.attributes.position.count; i++) {
      boots.localToWorld(boots.getVertexPosition(i, sole));
      const distance = sole.distanceTo(contact);
      if (distance < nearest) { nearest = distance; index = i; }
    }
    assert.ok(nearest < .002);
    const lever = pad.parent.children.find(child => child.isMesh);
    const {index:indices, attributes} = lever.geometry;
    const localContact = lever.worldToLocal(contact.clone());
    const triangle = new Triangle(), closest = new Vector3();
    let clearance = Infinity;
    for (let i = 0; i < indices.count; i += 3) {
      triangle.setFromAttributeAndIndices(attributes.position, indices.getX(i), indices.getX(i + 1), indices.getX(i + 2));
      clearance = Math.min(clearance, triangle.closestPointToPoint(localContact, closest).distanceTo(localContact));
    }
    assert.ok(clearance < .002, 'contact point lies on the moving pedal face: ' + clearance);
    return {pad, knee, contact, kneeRest:point(knee), index};
  });
  for (const [throttle, brake] of [[1, 0], [0, 1], [.45, .72], [0, 0]]) {
    pose(.02, .125 * brake, .05, throttle, brake);
    body.updateMatrixWorld(true);
    feet.forEach(({pad, knee, contact, kneeRest, index}, i) => {
      const press = i ? brake : throttle;
      const sole = boots.localToWorld(boots.getVertexPosition(index, new Vector3()));
      const slip = sole.distanceTo(point(pad));
      assert.ok(slip < .002, 'boot-to-pedal distance ' + slip);
      assert.equal(point(pad).distanceTo(contact) > .004, press > 0);
      assert.equal(point(knee).distanceTo(kneeRest) > .002, press > 0);
    });
  }
});
