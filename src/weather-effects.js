import * as T from 'three/webgpu';
import {
  attribute, dFdx, dFdy, dot, float, floor, fract, length, materialColor,
  materialNormal, materialRoughness, max, mix, normalize, positionLocal, positionView,
  sin, smoothstep, uniform, uv, vec2, vec3,
} from 'three/tsl';
import { random } from './surfaces.js';
import { fadeSeconds } from './track-lighting.js';

// Leva value até target andando no máximo step (sem passar do alvo).
export function approach(value,target,step) {
  return value<target ? Math.min(target,value+step) : Math.max(target,value-step);
}

export function addRain(scene, trackSeed) {
  const rng=random(trackSeed+747);
  const sprayRng=random(trackSeed+748);
  const rainAmount=uniform(0), nightBrightness=uniform(1);
  const layers=[
    {amount:1120,extent:30,ceiling:15,color:0xa3c2d4,length:[.24,.44],range:[.48,2.2,15,38],opacity:.58},
    {amount:280,extent:9,ceiling:7,color:0xd3e4eb,length:[.48,.64],range:[.13,.72,8,20],opacity:.46},
  ].map(config=>{
    const drops=Array.from({length:config.amount},()=>({
      x:(rng()-.5)*config.extent*2,
      y:rng()*config.ceiling,
      z:(rng()-.5)*config.extent*2,
      speed:8+rng()*8,
      length:config.length[0]+rng()*config.length[1],
    }));
    const geometry=new T.BufferGeometry();
    const positions=new T.Float32BufferAttribute(new Float32Array(config.amount*6),3).setUsage(T.DynamicDrawUsage);
    const tips=new T.Float32BufferAttribute(new Float32Array(config.amount*2).map((_,i)=>i%2),1);
    geometry.setAttribute('position',positions);
    geometry.setAttribute('tip',tips);
    const rainMaterial=new T.LineBasicNodeMaterial({
      color:config.color,
      transparent:true,depthWrite:false,toneMapped:false,
    });
    const tip=attribute('tip');
    const viewDistance=length(positionView);
    rainMaterial.opacityNode=mix(1,.12,tip)
      .mul(smoothstep(config.range[0],config.range[1],viewDistance))
      .mul(float(1).sub(smoothstep(config.range[2],config.range[3],viewDistance)))
      .mul(rainAmount).mul(nightBrightness).mul(config.opacity);
    const rain=new T.LineSegments(geometry,rainMaterial);
    rain.frustumCulled=false;
    rain.renderOrder=6;
    scene.add(rain);
    return {...config,drops,positions,rain,x:undefined,z:undefined};
  });
  const sprayParticles=Array.from({length:84},()=>({
    x:0,y:0,z:0,vx:0,vy:0,vz:0,age:1,life:.4,size:0,quaternion:new T.Quaternion(),
  }));
  const sprayGeometry=new T.PlaneGeometry(1,1);
  const sprayMaterial=new T.MeshBasicNodeMaterial({
    color:0xa7bec8,transparent:true,depthWrite:false,toneMapped:false,
  });
  const sprayUv=uv().sub(.5);
  sprayMaterial.opacityNode=float(.32).mul(float(1).sub(
    smoothstep(.08,.49,length(sprayUv.mul(vec2(1,1.4)))),
  ));
  const sprayMesh=new T.InstancedMesh(sprayGeometry,sprayMaterial,sprayParticles.length);
  sprayMesh.frustumCulled=false;
  sprayMesh.renderOrder=5;
  sprayMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const sprayTransform=new T.Object3D();
  sprayTransform.scale.set(0,0,0);
  sprayTransform.updateMatrix();
  for(let i=0;i<sprayParticles.length;i++) sprayMesh.setMatrixAt(i,sprayTransform.matrix);
  sprayMesh.instanceMatrix.needsUpdate=true;
  sprayMesh.visible=false;
  scene.add(sprayMesh);
  const sprayNormal=new T.Vector3(0,0,1), sprayBack=new T.Vector3(), sprayRotation=new T.Quaternion();
  let sprayCarry=0,sprayCursor=0,sprayLive=0;
  function updateSpray(kart,dt){
    const level=Math.min(T.MathUtils.clamp(kart.spray??0,0,1),rainAmount.value);
    if(level>.005){
      sprayCarry=Math.min(12,sprayCarry+level*82*dt);
      const angle=kart.angle??0;
      const forwardX=Math.cos(angle),forwardZ=Math.sin(angle);
      const sideX=Math.sin(angle),sideZ=-Math.cos(angle);
      const speed=Math.hypot(kart.vx??0,kart.vz??0);
      const travelX=speed>.35?(kart.vx??0)/speed:forwardX;
      const travelZ=speed>.35?(kart.vz??0)/speed:forwardZ;
      sprayBack.set(-travelX,0,-travelZ).normalize();
      sprayRotation.setFromUnitVectors(sprayNormal,sprayBack);
      while(sprayCarry>=1){
        const particle=sprayParticles[sprayCursor];
        const wheel=sprayCursor%2?1:-1;
        const ejection=.32+sprayRng()*1.05;
        const lateral=wheel*(.16+sprayRng()*.62)+(sprayRng()-.5)*.28;
        particle.x=kart.x-forwardX*.43+sideX*wheel*.34;
        particle.y=.12+sprayRng()*.07;
        particle.z=kart.z-forwardZ*.43+sideZ*wheel*.34;
        particle.vx=(kart.vx??0)*.68-travelX*ejection+sideX*lateral;
        particle.vy=.35+sprayRng()*1.35;
        particle.vz=(kart.vz??0)*.68-travelZ*ejection+sideZ*lateral;
        particle.age=0;
        particle.life=.27+sprayRng()*.23;
        particle.size=.035+sprayRng()*.055;
        particle.quaternion.copy(sprayRotation);
        sprayCursor=(sprayCursor+1)%sprayParticles.length;
        sprayCarry-=1;
      }
    }else{
      sprayCarry=0;
    }
    if(level<=.005&&sprayLive===0) return;
    sprayLive=0;
    for(let i=0;i<sprayParticles.length;i++){
      const particle=sprayParticles[i];
      if(particle.age>=particle.life){
        sprayTransform.position.set(0,0,0);
        sprayTransform.scale.set(0,0,0);
      }else{
        particle.age+=dt;
        particle.x+=particle.vx*dt;
        particle.y+=particle.vy*dt;
        particle.z+=particle.vz*dt;
        particle.vy-=3.8*dt;
        if(particle.age>=particle.life){
          sprayTransform.position.set(0,0,0);
          sprayTransform.scale.set(0,0,0);
        }else{
          const fade=Math.max(0,Math.min(1,particle.age/.055,(particle.life-particle.age)/.13));
          sprayTransform.position.set(particle.x,particle.y,particle.z);
          sprayTransform.quaternion.copy(particle.quaternion);
          sprayTransform.scale.set(particle.size*1.9*fade,particle.size*1.65*fade,1);
          sprayLive++;
        }
      }
      sprayTransform.updateMatrix();
      sprayMesh.setMatrixAt(i,sprayTransform.matrix);
    }
    sprayMesh.visible=sprayLive>0;
    if(sprayLive>0) sprayMesh.instanceMatrix.needsUpdate=true;
  }
  const wrap=(value,extent)=>value < -extent ? value+extent*2 : value > extent ? value-extent*2 : value;
  let target=0,brightness=.98,seconds=1;
  return {
    // Só guarda o alvo; fade() leva a intensidade até ele. snap aplica direto (pré-carga).
    set(hour,wet,snap=false){
      target=Number(wet);
      brightness=hour==='night'?.87:.98;
      seconds=fadeSeconds();
      if(snap){rainAmount.value=target;nightBrightness.value=brightness;}
      for(const layer of layers) layer.rain.visible=rainAmount.value>0 || target>0;
    },
    get fading(){ return rainAmount.value!==target || nightBrightness.value!==brightness; },
    prepareCompile(){
      const wasVisible=sprayMesh.visible;
      sprayMesh.visible=true;
      return ()=>{sprayMesh.visible=wasVisible;};
    },
    // Intensidade de 0 a 1 em ritmo constante, partindo do valor atual; some só quando chega a zero.
    fade(dt){
      const step=dt/seconds;
      rainAmount.value=approach(rainAmount.value,target,step);
      nightBrightness.value=approach(nightBrightness.value,brightness,step*.11);
      for(const layer of layers) layer.rain.visible=rainAmount.value>0 || target>0;
    },
    update(kart,dt){
      updateSpray(kart,dt);
      for(const layer of layers){
        if(!layer.rain.visible){layer.x=undefined;layer.z=undefined;continue;}
        const dx=T.MathUtils.clamp(kart.x-(layer.x??kart.x),-layer.extent,layer.extent);
        const dz=T.MathUtils.clamp(kart.z-(layer.z??kart.z),-layer.extent,layer.extent);
        layer.x=kart.x;layer.z=kart.z;
        for(const [i,drop] of layer.drops.entries()){
          drop.x=wrap(drop.x+1.65*dt-dx,layer.extent);
          drop.z=wrap(drop.z-.68*dt-dz,layer.extent);
          drop.y-=drop.speed*dt;
          if(drop.y<.03) drop.y+=layer.ceiling;
          const j=i*2;
          layer.positions.setXYZ(j,kart.x+drop.x,drop.y,kart.z+drop.z);
          layer.positions.setXYZ(j+1,kart.x+drop.x-.14*drop.length,drop.y+drop.length,kart.z+drop.z+.055*drop.length);
        }
        layer.positions.needsUpdate=true;
      }
    },
    dispose(){
      scene.remove(sprayMesh);
      sprayMesh.dispose();
      sprayGeometry.dispose();
      sprayMaterial.dispose();
      for(const layer of layers){
        scene.remove(layer.rain);
        layer.rain.geometry.dispose();
        layer.rain.material.dispose();
      }
    },
  };
}

export function addWaterBeading(group, wetness) {
  const replacements=new Map();
  group.traverse(node=>{
    if(!node.isMesh) return;
    const original=Array.isArray(node.material)?node.material:[node.material];
    const converted=original.map(mat=>{
      if(!mat?.isMeshStandardMaterial) return mat;
      if(replacements.has(mat)) return replacements.get(mat);
      const name=mat.name.toLowerCase();
      const fabric=/cloth|glove|woven|pad|suit|lettering/.test(name);
      const coating=new T.MeshStandardNodeMaterial().copy(mat);
      const point=positionLocal;
      const beadNoise = p => {
        const cell=floor(p);
        const jitter=vec2(
          fract(sin(dot(cell,vec2(91.7,238.2))).mul(27345.67)),
          fract(sin(dot(cell,vec2(19.3,143.9))).mul(27345.67)),
        );
        const local=fract(p).sub(vec2(.28).add(jitter.mul(.44))).mul(vec2(1,.82));
        return float(1).sub(smoothstep(.070,.20,length(local)));
      };
      const beading=max(
        beadNoise(point.xz.mul(53)),
        beadNoise(point.zy.add(vec2(.12,.29)).mul(67)).mul(.72),
      );
      const tint=fabric?.24:.12;
      const roughnessTarget=fabric?.59:.31;
      const roughnessMix=fabric?.26:.65;
      const beadMix=fabric?.29:.72;
      coating.colorNode=materialColor.mul(float(1).sub(wetness.mul(float(tint).add(beading.mul(.12)))));
      coating.roughnessNode=mix(
        mix(materialRoughness,roughnessTarget,wetness.mul(roughnessMix)),
        .11,
        beading.mul(wetness).mul(beadMix),
      );
      coating.normalNode=normalize(materialNormal.add(
        vec3(dFdx(beading),dFdy(beading),0).mul(wetness).mul(.23),
      ));
      replacements.set(mat,coating);
      return coating;
    });
    node.material=Array.isArray(node.material)?converted:converted[0];
  });
}
