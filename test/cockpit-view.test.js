import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PerspectiveCamera, Raycaster, Scene, Vector2, Vector3} from 'three/webgpu';
import {buildKart} from '../src/kart-view.js';
import {cockpitFov, makeCockpit} from '../src/cockpit.js';
import {installCanvasDocument} from './canvas-fixture.js';

test('cockpit shows the road ahead and the whole steering rim together', async () => {
  const bytes = await readFile(new URL('../.local-assets/mixamo-kart-race.glb', import.meta.url));
  const loader = new GLTFLoader();
  loader.register(() => ({name:'geometry-only', loadTexture:() => Promise.resolve(null)}));
  const {scene:body} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const restoreDocument = installCanvasDocument();
  let scene, kart, cockpit;
  try {
    scene = new Scene();
    kart = buildKart(scene, body);
    kart.update({x:0,z:0,angle:Math.PI/2,steer:0,spin:0}, 0);
    scene.updateMatrixWorld(true);
    cockpit = makeCockpit(kart);
  } finally {
    restoreDocument();
  }
  const triangleCount = () => {
    let count = 0;
    body.traverse(mesh => { if (mesh.isSkinnedMesh) count += mesh.geometry.index.count / 3; });
    return count;
  };
  const originalTriangles = triangleCount();
  assert.equal(triangleCount(), originalTriangles, 'external views retain all driver triangles');
  const collar = [];
  body.traverse(mesh => { if (mesh.name.endsWith('_cockpit_collar')) collar.push(mesh); });
  assert.ok(collar.length > 0);
  assert.ok(collar.every(mesh => mesh.layers.isEnabled(1) && !mesh.layers.isEnabled(0)),
    'collar remains available to external cameras');
  const eye = new Vector3(), target = new Vector3();
  const camera = new PerspectiveCamera(cockpitFov, 1728/963, .028, 200);
  const positions = kart.steering.geometry.attributes.position;
  for (const speed of [0, 17]) {
    camera.fov = cockpitFov + Math.min(speed / 20, 1) * 2;
    camera.updateProjectionMatrix();
    for (const steer of [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1]) {
      const frame = {x:0,z:0,angle:Math.PI/2,steer,spin:0,speed,brake:1};
      kart.update(frame, 0);
      scene.updateMatrixWorld(true);
      cockpit.frame(eye, target, 0, frame, 1/60);
      camera.position.copy(eye);
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
      for (const distance of [30, 80]) {
        const road = new Vector3(0, .03, distance).project(camera);
        assert.ok(road.y > 0 && road.y < .75, 'distant road must be visible above the screen centre');
      }
      for (let i = 0; i < positions.count; i++) {
        const rim = kart.steering.localToWorld(new Vector3().fromBufferAttribute(positions, i)).project(camera);
        assert.ok(rim.y > -1 && rim.y < 0,
          'whole steering wheel must remain in the lower half at ' + steer + ', speed ' + speed);
      }
      for (const x of [-.2, 0, .2]) {
        for (const y of [-.4, -.2, 0, .2]) {
          const ray = new Raycaster();
          ray.setFromCamera(new Vector2(x, y), camera);
          const hits = ray.intersectObject(scene, true).filter(hit => hit.distance > camera.near);
          assert.ok(!hits.length || hits[0].distance > .16,
            'driver collar must not cross the cockpit camera while braking and turning');
        }
      }
    }
  }

});
