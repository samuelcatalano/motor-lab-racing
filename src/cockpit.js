import * as T from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const helmetLayer = 1;
export const cockpitFov = 78;

function instrument(steering) {
  const mount = new T.Group();
  const neutral = steering.getWorldQuaternion(new T.Quaternion()).invert();
  const normal = new T.Vector3(0, .8, -.6);
  const up = new T.Vector3(0, .6, .8);
  const orientation = new T.Matrix4().makeBasis(new T.Vector3(-1, 0, 0), up, normal);
  mount.quaternion.setFromRotationMatrix(orientation).premultiply(neutral);
  mount.position.copy(up).multiplyScalar(.029).addScaledVector(normal, .031).applyQuaternion(neutral);
  steering.add(mount);

  const molded = new T.MeshStandardMaterial({color:0x202422, roughness:.72, metalness:.16});
  const bezel = new T.MeshStandardMaterial({color:0x0c100e, roughness:.55, metalness:.12});
  const fastener = new T.MeshStandardMaterial({color:0x727a76, roughness:.34, metalness:.58});
  mount.add(new T.Mesh(new RoundedBoxGeometry(.162, .084, .024, 3, .01), molded));
  const surround = new T.Mesh(new RoundedBoxGeometry(.138, .067, .009, 2, .004), bezel);
  surround.position.z = .011;
  mount.add(surround);
  const screw = new T.CylinderGeometry(.0022, .0022, .0014, 8).rotateX(Math.PI / 2);
  const fasteners = new T.InstancedMesh(screw, fastener, 4);
  const fastenerPose = new T.Object3D();
  let index = 0;
  for (const x of [-.071, .071]) {
    for (const y of [-.021, .021]) {
      fastenerPose.position.set(x, y, .012);
      fastenerPose.updateMatrix();
      fasteners.setMatrixAt(index++, fastenerPose.matrix);
    }
  }
  fasteners.instanceMatrix.needsUpdate = true;
  mount.add(fasteners);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 226;
  const ctx = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const lcd = new T.Mesh(new T.PlaneGeometry(.128, .056), new T.MeshPhysicalMaterial({
    map, emissiveMap:map, emissive:0x29291f, emissiveIntensity:.18,
    roughness:.5, metalness:.03, clearcoat:.34, clearcoatRoughness:.22,
  }));
  lcd.position.z = .0162;
  mount.add(lcd);

  let previousSpeed, previousLap, previousBest;
  return {
    mount,
    draw(speed, lap, best) {
      if (speed === previousSpeed && lap === previousLap && best === previousBest) return;
      previousSpeed = speed;
      previousLap = lap;
      previousBest = best;
      ctx.fillStyle = '#111713';
      ctx.fillRect(0, 0, 512, 226);
      ctx.strokeStyle = '#d6b62a';
      ctx.lineWidth = 3;
      ctx.strokeRect(7, 7, 498, 212);
      ctx.beginPath();
      ctx.moveTo(220, 24);
      ctx.lineTo(220, 202);
      ctx.stroke();
      ctx.fillStyle = '#bfc7bc';
      ctx.font = 'bold 25px monospace';
      ctx.fillText('km/h', 20, 48);
      ctx.fillText('VOLTA', 243, 48);
      ctx.fillStyle = '#f0ede2';
      ctx.font = 'bold 112px monospace';
      ctx.fillText(String(speed).padStart(3, '0').slice(-3), 17, 164, 195);
      ctx.fillStyle = '#ffd433';
      ctx.font = 'bold 31px monospace';
      ctx.fillText(lap, 243, 102, 245);
      ctx.fillStyle = '#89958b';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('MELHOR', 243, 145);
      ctx.fillStyle = '#d9ded4';
      ctx.font = 'bold 27px monospace';
      ctx.fillText(best, 243, 181, 245);
      map.needsUpdate = true;
    },
  };
}

// The driver's head and collar move through the eye point under braking.
// Split only those cloth faces onto the existing exterior-only helmet layer.
function hideCollarInCockpit(group) {
  const cloth = [];
  group.traverse(node => {
    if (node.isSkinnedMesh && node.material?.name === 'Racer | yellow race cloth') cloth.push(node);
  });
  for (const mesh of cloth) {
    const {skinIndex, skinWeight} = mesh.geometry.attributes;
    const neckVertices = new Set();
    for (let i = 0; i < skinIndex.count; i++) {
      let weight = 0;
      for (let j = 0; j < 4; j++) {
        const bone = mesh.skeleton.bones[skinIndex.getComponent(i, j)].name;
        if (bone === 'RigHead' || bone === 'mixamorig6Neck') weight += skinWeight.getComponent(i, j);
      }
      if (weight > .5) neckVertices.add(i);
    }
    const index = mesh.geometry.index, body = [], collar = [];
    for (let i = 0; i < index.count; i += 3) {
      const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      (face.some(vertex => neckVertices.has(vertex)) ? collar : body).push(...face);
    }
    if (!collar.length) continue;
    const neck = mesh.clone(false);
    neck.name = mesh.name + '_cockpit_collar';
    neck.geometry = mesh.geometry.clone().setIndex(collar);
    neck.geometry.clearGroups();
    neck.layers.set(helmetLayer);
    mesh.geometry = mesh.geometry.clone().setIndex(body);
    mesh.geometry.clearGroups();
    mesh.parent.add(neck);
  }
}

export function makeCockpit({group, steering}) {
  hideCollarInCockpit(group);
  const helmet = group.getObjectByName('DriverHelmet');
  const head = group.getObjectByName('RigHead');
  const headPoint = new T.Vector3();
  let motionTime = 0;
  let previousSpeed = 0;
  let previousAngle = null;
  let longitudinalLoad = 0;
  let lateralLoad = 0;
  helmet?.traverse(node => node.layers.set(helmetLayer));
  group.traverse(node => {
    const name = node.material?.name;
    if (name === 'Motor Lab Racing | Helmet' || name?.startsWith('Racer | original ')) {
      node.layers.set(helmetLayer);
    }
  });

  const panel = instrument(steering);
  const center = group.worldToLocal(steering.getWorldPosition(new T.Vector3()));
  return {
    show(active, speed, lap, best) {
      panel.mount.visible = active;
      if (active) panel.draw(Math.round(speed * 3.6), lap, best);
    },
    frame(eye, target, narrow, kart, dt) {
      const frameDelta = Math.min(.05, Math.max(0, dt || 0));
      motionTime += frameDelta;
      if (head) {
        head.getWorldPosition(headPoint);
        group.worldToLocal(headPoint);
        eye.copy(headPoint);
        eye.y += .12;
        eye.z -= .08 * narrow;
      } else {
        eye.set(center.x, center.y + .39, center.z - .30 - .08 * narrow);
      }

      const speedValue = Math.abs(kart?.speed ?? 0);
      const speed = T.MathUtils.clamp(speedValue / 20, 0, 1);
      const steer = T.MathUtils.clamp(kart?.steer ?? 0, -1, 1);
      const throttle = T.MathUtils.clamp(kart?.throttle ?? 0, 0, 1);
      const brake = T.MathUtils.clamp(kart?.brake ?? 0, 0, 1);
      if (frameDelta > .001 && kart) {
        const angle = kart.angle ?? previousAngle ?? 0;
        const angleDelta = previousAngle === null ? 0
          : Math.atan2(Math.sin(angle - previousAngle), Math.cos(angle - previousAngle));
        const acceleration = (speedValue - previousSpeed) / frameDelta;
        const lateralAcceleration = angleDelta / frameDelta * speedValue;
        const response = 1 - Math.exp(-9 * frameDelta);
        longitudinalLoad += (T.MathUtils.clamp(acceleration / 9.81, -1, 1) - longitudinalLoad) * response;
        lateralLoad += (T.MathUtils.clamp(lateralAcceleration / 9.81, -1, 1) - lateralLoad) * response;
        previousSpeed = speedValue;
        previousAngle = angle;
      }

      const vibration = .0005 + speed * .0012 + throttle * .0003;
      const roadFrequency = 19 + speed * 1.4;
      eye.x += Math.sin(motionTime * 31) * vibration * .4 + steer * speed * .0025
        + lateralLoad * .004;
      eye.y += Math.sin(motionTime * 47) * vibration + longitudinalLoad * .003
        + Math.sin(motionTime * roadFrequency) * (.00012 + speed * .000012);
      target.set(eye.x + steer * speed * .012,
        eye.y - .56 + longitudinalLoad * .004 + throttle * .006 - brake * .010, eye.z + 1.35);
      group.localToWorld(eye);
      group.localToWorld(target);
    },
  };
}
