import assert from 'node:assert/strict';
import test from 'node:test';
import { positionLocal, uniform, vec3 } from 'three/tsl';
import { createAtmosphereColor, createSkyMaterial, duskCurve, duskSeconds } from '../src/track-lighting.js';

test('sky dome material is not blended into scene fog', () => {
  const material = createSkyMaterial();
  assert.equal(material.fog, false);
  assert.equal(material.depthWrite, false);
  assert.equal(material.depthTest, false);
  material.dispose();
});

test('procedural atmosphere can build without a photographic sky', () => {
  const color = createAtmosphereColor(positionLocal, {
    photo: null,
    phase: uniform(0),
    rain: uniform(0),
    clock: uniform(0),
    sun: vec3(0, 1, 0),
  });

  assert.equal(color.isNode, true);
});

test('nightfall follows one smooth curve, with no steps', () => {
  assert.equal(duskCurve(0), 0);
  assert.equal(duskCurve(duskSeconds), 1);
  assert.equal(duskCurve(duskSeconds * 9), 1);
  const early = duskCurve(.1), later = duskCurve(.2);
  assert.ok(early > 0 && later > early && later < 1, 'blend grows every frame');
});


test('floodlight pool never moves a light that is on screen and has the next post lit before the kart arrives', async () => {
  const { PerspectiveCamera } = await import('three/webgpu');
  const { makeTrack, tracks } = await import('../src/track.js');
  const { floodlightPosts, planPool, poolVisibility, poolWindow } = await import('../src/track-lighting.js');
  const track = makeTrack(tracks.find(({id}) => id === 'vale-do-cedro-v1') ?? tracks[0]);
  const lamps = floodlightPosts(track), count = lamps.length;
  const camera = new PerspectiveCamera(56, 1440 / 900, .07, 1800);
  const sight = poolVisibility(camera, lamps.map(({target}) => target));
  const posts = new Array(9).fill(-1);
  let darkNearby = 0, moves = 0;
  // Duas voltas, câmera de perseguição atrás do kart, passos de 0,5 m.
  const steps = Math.ceil(track.length * 2 / .5);
  for (let i = 0; i <= steps; i++) {
    const u = (i * .5 / track.length) % 1;
    const {point, tangent} = track.at(u);
    camera.position.copy(point).addScaledVector(tangent, -4.5).setY(2.1);
    camera.lookAt(point.clone().addScaledVector(tangent, 12));
    sight.update();
    const nearest = lamps.reduce((best, {lamp}, k) =>
      lamp.distanceToSquared(point) < lamps[best].lamp.distanceToSquared(point) ? k : best, 0);
    const before = posts.slice();
    if (i === 0) planPool(posts, poolWindow(nearest, count), () => false);
    else {
      for (const slot of planPool(posts, poolWindow(nearest, count), post => sight.visible(post))) {
        moves++;
        if (before[slot] >= 0) assert.equal(sight.visible(before[slot]), false, 'light left a post on screen');
        assert.equal(sight.visible(posts[slot]), false, 'light arrived at a post on screen');
      }
    }
    // Todo poste a menos de 45 m da câmera e no quadro já tem refletor.
    lamps.forEach(({target}, k) => {
      if (sight.visible(k) && camera.position.distanceTo(target) < 45 && !posts.includes(k)) darkNearby++;
    });
  }
  assert.equal(darkNearby, 0, 'a nearby post on screen was left dark');
  assert.ok(moves >= count, 'the pool keeps following the kart around the lap');
});
