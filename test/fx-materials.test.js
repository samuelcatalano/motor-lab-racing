import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { createFxPbrController } from '../src/fx-materials.js';

test('FX profile toggles update road uniforms without swapping or recompiling its material', () => {
  const off = {enabled:false, tier:'ultra', scale:1};
  const road = new T.MeshStandardNodeMaterial({roughness:.94});
  const water = uniform(0);
  const pbr = createFxPbrController(off);
  pbr.apply(road, {surface:'asphalt', wetness:water});

  const roughnessNode = road.roughnessNode;
  const version = road.version;
  pbr.setGraphics({enabled:true, tier:'high', scale:.85});
  assert.equal(road.roughnessNode, roughnessNode);
  assert.equal(road.version, version);
  pbr.setGraphics(off);
  assert.equal(road.roughnessNode, roughnessNode);
  assert.equal(road.version, version);
  assert.equal(road.roughness, .94);
});

test('FX Off restores authored kart roughness and leaves fallback materials untouched', () => {
  const paint = new T.MeshStandardMaterial({roughness:1});
  paint.name = 'Competition 6 | lacquered sidepod';
  const roughnessMap = new T.Texture();
  paint.roughnessMap = roughnessMap;
  const fallback = new T.MeshStandardMaterial({roughness:.7});
  fallback.name = 'fallback kart paint';
  const root = new T.Group();
  root.add(new T.Mesh(new T.BoxGeometry(1,1,1), paint));
  root.add(new T.Mesh(new T.BoxGeometry(1,1,1), fallback));
  const pbr = createFxPbrController({enabled:false, tier:'ultra', scale:1});

  pbr.applyKart(root);
  pbr.setGraphics({enabled:true, tier:'high', scale:.85});
  assert.equal(paint.roughness, .96);
  assert.equal(paint.roughnessMap, roughnessMap);
  assert.equal(fallback.roughness, .7);
  pbr.setGraphics({enabled:false, tier:'ultra', scale:1});
  assert.equal(paint.roughness, 1);
});
