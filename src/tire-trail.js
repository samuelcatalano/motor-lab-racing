import * as T from 'three/webgpu';
import {attribute, min, mix, step, texture, uv, vec3} from 'three/tsl';
import { random } from './surfaces.js';
import { addSkidMarks } from './skid-marks.js';

const capacity = 80;

function wispMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const rng = random(386);
  for (let i = 0; i < 18; i++) {
    const angle = rng() * 2 * Math.PI;
    const offset = Math.sqrt(rng()) * 16;
    const x = 32 + Math.cos(angle) * offset, y = 32 + Math.sin(angle) * offset;
    const radius = 5 + rng() * 13;
    const gradient = ctx.createRadialGradient(x,y,0,x,y,radius);
    gradient.addColorStop(0,'rgba(255,255,255,.36)');
    gradient.addColorStop(.55,'rgba(255,255,255,.20)');
    gradient.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  return new T.CanvasTexture(canvas);
}

export function addTireTrail(scene, track, rearWheels) {
  const geometry = new T.BufferGeometry();
  const positions=new T.Float32BufferAttribute(new Float32Array(capacity*4*3),3).setUsage(T.DynamicDrawUsage);
  const uvValues=new Float32Array(capacity*4*2);
  const densityAttribute=new T.Float32BufferAttribute(new Float32Array(capacity*4),1).setUsage(T.DynamicDrawUsage);
  const kindAttribute=new T.Float32BufferAttribute(new Float32Array(capacity*4),1);
  const indices=new Uint16Array(capacity*6);
  for(let i=0;i<capacity;i++) {
    const v=i*4, u=i*8;
    uvValues.set([0,0,1,0,0,1,1,1],u);
    indices.set([v,v+2,v+1,v+1,v+2,v+3],i*6);
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('uv',new T.BufferAttribute(uvValues,2));
  geometry.setAttribute('density',densityAttribute);
  geometry.setAttribute('kind',kindAttribute);
  geometry.setIndex(new T.BufferAttribute(indices,1));
  geometry.setDrawRange(0,0);
  const wisp=wispMap();
  const material = new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide});
  const sprite=texture(wisp,uv());
  const smokeTint=mix(vec3(.67,.70,.72),vec3(.55,.43,.29),min(attribute('kind'),1));
  const wetTint=mix(smokeTint,vec3(.58,.72,.81),step(1.5,attribute('kind')));
  material.colorNode=mix(wetTint,vec3(.76,.70,.57),step(2.5,attribute('kind'))).mul(sprite.rgb);
  material.opacityNode=sprite.a.mul(attribute('density'));
  const cloud = new T.Mesh(geometry, material);
  cloud.frustumCulled = false;
  cloud.visible = false;
  cloud.renderOrder = 4;
  scene.add(cloud);

  const marks = addSkidMarks(scene, track, rearWheels.length);
  const contacts = rearWheels.map(() => new T.Vector2());
  const particles = Array.from({length:capacity}, () => ({age:0, life:0}));
  const rng = random(119);
  const center=new T.Vector3(), right=new T.Vector3(), up=new T.Vector3();
  const baseRight=new T.Vector3(1,0,0), baseUp=new T.Vector3(0,1,0);
  const rotatedRight=new T.Vector3(), rotatedUp=new T.Vector3();
  const corners=Array.from({length:4},()=>new T.Vector3());
  let next = 0, carry = 0, gravelCarry = 0;
  function spawn(kart, fx, fz, kind, contact, side) {
    const particle = particles[next];
    next = (next + 1) % capacity;
    const water = kind === 2, gravel = kind === 3;
    Object.assign(particle, {
      age:0, life:gravel ? .24 + rng() * .18 : water ? .22 + rng() * .20 : .46 + rng() * .43,
      x:contact.x,
      z:contact.y,
      y:.14,
      vx:kart.vx * .13 - fx * (gravel ? .55 : .35) - side * fz * (gravel ? 1.05 : .62) + (rng() - .5) * .72,
      vz:kart.vz * .13 - fz * (gravel ? .55 : .35) + side * fx * (gravel ? 1.05 : .62) + (rng() - .5) * .72,
      vy:gravel ? .9 + rng() * 1.25 : water ? .65 + rng() * .75 : .62,
      rotation:gravel ? rng() * Math.PI * 2 : 0,
      kind,
    });
  }
  return {
    reset() {
      for (const particle of particles) particle.life = 0;
      carry = gravelCarry = 0;
      marks.reset();
    },
    update(kart, dt, camera) {
      const {smoke = 0, dust = 0, spray = 0, gravel = 0} = kart;
      const kind = spray > 0 ? 2 : Number(dust > smoke);
      const effectDensity = Math.max(smoke, dust, spray);
      carry += effectDensity * dt * (kind === 2 ? 49 : 34);
      const fx = Math.cos(kart.angle), fz = Math.sin(kart.angle);
      for (let i = 0; i < rearWheels.length; i++) {
        const wheel = rearWheels[i];
        contacts[i].set(kart.x + wheel.z * fx + wheel.x * fz,
          kart.z + wheel.z * fz - wheel.x * fx);
      }
      marks.update(contacts, smoke, dt);
      while (carry >= 1) {
        for (let i = 0; i < contacts.length; i++) {
          spawn(kart, fx, fz, kind, contacts[i], -Math.sign(rearWheels[i].x));
        }
        carry--;
      }
      gravelCarry += gravel * dt * 24;
      while (gravelCarry >= 1) {
        for (let i = 0; i < contacts.length; i++) {
          spawn(kart, fx, fz, 3, contacts[i], -Math.sign(rearWheels[i].x));
        }
        gravelCarry--;
      }
      let count = 0;
      for (const particle of particles) {
        if (particle.age >= particle.life) continue;
        particle.age += dt;
        if (particle.age >= particle.life) continue;
        particle.x += dt * particle.vx;
        particle.z += dt * particle.vz;
        if (particle.kind === 2) particle.vy -= dt * 3.2;
        else if (particle.kind === 3) particle.vy -= dt * 4.2;
        particle.y += dt * particle.vy;
        const phase = particle.age / particle.life;
        const water = particle.kind === 2, gravel = particle.kind === 3;
        const size=gravel ? .10 + phase * .13 : water ? .09 + phase * .24 : .35 + phase * 1.08;
        const width=gravel ? size * .72 : water ? size * .82 : size;
        const height=gravel ? size * 1.38 : water ? size * 1.24 : size;
        const alpha=gravel ? .86 * (1-phase)**1.4
          : Math.min(1,phase*32)*(1-phase)**1.18*(water?.78:.53);
        center.set(particle.x,particle.y,particle.z);
        right.copy(baseRight).applyQuaternion(camera.quaternion);
        up.copy(baseUp).applyQuaternion(camera.quaternion);
        const cosine=Math.cos(particle.rotation), sine=Math.sin(particle.rotation);
        rotatedRight.copy(right).multiplyScalar(cosine).addScaledVector(up,sine).multiplyScalar(width*.5);
        rotatedUp.copy(up).multiplyScalar(cosine).addScaledVector(right,-sine).multiplyScalar(height*.5);
        corners[0].copy(center).sub(rotatedRight).sub(rotatedUp);
        corners[1].copy(center).add(rotatedRight).sub(rotatedUp);
        corners[2].copy(center).sub(rotatedRight).add(rotatedUp);
        corners[3].copy(center).add(rotatedRight).add(rotatedUp);
        for(let corner=0;corner<4;corner++) {
          positions.setXYZ(count*4+corner,corners[corner].x,corners[corner].y,corners[corner].z);
          densityAttribute.setX(count*4+corner,alpha);
          kindAttribute.setX(count*4+corner,particle.kind);
        }
        count++;
      }
      geometry.setDrawRange(0, count*6);
      cloud.visible=count>0;
      if (count) positions.needsUpdate = densityAttribute.needsUpdate = kindAttribute.needsUpdate = true;
    },
  };
}
