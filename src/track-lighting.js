import * as T from 'three/webgpu';
import {
  abs, dot, equirectUV, float, floor, fract, length, max, mix, normalize,
  positionLocal, pow, smoothstep, sin, step, texture, uniform, vec2, vec3,
} from 'three/tsl';
import { times } from './conditions.js';

export const activeFloodlightCount=9;

export function createSkyMaterial() {
  // The sky dome is background scenery; scene-distance fog belongs on world geometry.
  const material=new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false,depthTest:false});
  material.fog=false;
  return material;
}

export function createAtmosphereColor(ray, {photo, phase, rain, clock, sun}) {
  ray=normalize(ray);
  const rotated=vec3(ray.x.mul(.7518).sub(ray.z.mul(.6594)),ray.y,
    ray.x.mul(.6594).add(ray.z.mul(.7518)));
  const skyUv=equirectUV(rotated);
  const height=smoothstep(-.04,.64,ray.y);
  const dusk=float(1).sub(abs(phase.sub(1)));
  const night=max(0,phase.sub(1));
  let photoColor=mix(vec3(.62,.75,.85),vec3(.13,.30,.60),pow(height,.78));
  if(photo) photoColor=textureNode(photo,skyUv).rgb;

  const gradientHeight=pow(smoothstep(-.02,.72,ray.y),.82);
  const daySky=mix(vec3(.62,.76,.87),vec3(.105,.265,.56),gradientHeight);
  const eveningSky=mix(vec3(.84,.42,.28),vec3(.085,.14,.32),gradientHeight);
  const nightSky=mix(vec3(.034,.061,.112),vec3(.007,.018,.048),height);
  let upperSky=mix(daySky,eveningSky,dusk);
  upperSky=mix(upperSky,nightSky,night);
  // Keep the distant landscape, but replace the washed photographic sky with a time-aware gradient.
  const skyBlend=smoothstep(-.015,.28,ray.y);
  let color=mix(photoColor,upperSky,skyBlend);

  const cloudUv=ray.xz.mul(float(2.4).div(max(.37,ray.y.add(.45))))
    .add(vec2(clock.mul(.0026),clock.mul(.0014)));
  const cloud=noise(cloudUv.mul(.72)).mul(.62)
    .add(noise(cloudUv.mul(2.5)).mul(.27))
    .add(noise(cloudUv.mul(5.5)).mul(.11));
  const cloudCover=smoothstep(.51,.65,cloud);
  const sunDot=max(0,dot(ray,sun));
  const sunlit=smoothstep(.06,.46,sunDot);
  const dayCloud=mix(vec3(.32,.39,.49),vec3(.93,.95,.97),sunlit);
  const eveningCloud=mix(vec3(.27,.22,.25),vec3(.99,.58,.36),sunlit);
  const moon=max(dot(normalize(vec3(.39,.34,-.79)),ray),0);
  const nightCloud=mix(vec3(.018,.028,.052),vec3(.17,.23,.34),pow(moon,12));
  let cloudColor=mix(dayCloud,eveningCloud,dusk);
  cloudColor=mix(cloudColor,nightCloud,night);
  const cloudOpacity=cloudCover.mul(smoothstep(.07,.24,ray.y))
    .mul(float(1).sub(rain)).mul(.82);
  color=mix(color,cloudColor,cloudOpacity);

  // Soften the panorama seam and distant silhouettes with air that changes by weather and time.
  const horizon=float(1).sub(smoothstep(.012,.23,abs(ray.y)));
  const dayAir=vec3(.67,.76,.81);
  const eveningAir=vec3(.78,.52,.39);
  const wetAir=vec3(.39,.48,.55);
  const nightAir=vec3(.018,.031,.052);
  let air=mix(dayAir,eveningAir,dusk);
  air=mix(air,wetAir,rain);
  air=mix(air,nightAir,night);
  const skyMask=smoothstep(.075,.37,ray.y);
  const luma=dot(photoColor,vec3(.213,.715,.072));
  color=color.add(dusk.mul(pow(sunDot,5)).mul(skyMask)
    .mul(vec3(.57,.21,.063)).mul(float(1).sub(height.mul(.57))));
  const overcast=mix(vec3(.091,.121,.147),vec3(.33,.36,.41),smoothstep(.18,.86,cloud));
  const rainValley=mix(vec3(luma).mul(vec3(.46,.53,.59)),overcast,skyMask.mul(.89));
  color=mix(color,rainValley,rain);
  const starField=skyUv.mul(vec2(900,440));
  const stars=step(.994,hash(floor(starField)))
    .mul(float(1).sub(smoothstep(.055,.30,length(fract(starField).sub(.5)))));
  const moonGlow=smoothstep(.99993,.99998,moon).mul(.81).add(pow(moon,210).mul(.039));
  const nightWithStars=nightSky.add(float(1).sub(rain)
    .mul(stars.mul(.49).mul(height).add(moonGlow)).mul(vec3(.77,.86,1)));
  const darkValley=photoColor.mul(vec3(.046,.073,.118));
  color=mix(color,mix(darkValley,nightWithStars.mul(float(1).add(rain.mul(.36).mul(cloud))),skyMask),night);
  // Apply a restrained atmospheric veil after the weather and night layers; the upper sky stays untouched.
  color=mix(color,air,horizon.mul(mix(.055,.18,rain)));
  const sunDisk=smoothstep(.99991,.999975,sunDot);
  const sunGlow=pow(sunDot,100).mul(.29).add(pow(sunDot,13).mul(.097)).add(sunDisk.mul(6.4));
  color=color.add(float(1).sub(rain).mul(float(1).sub(night))
    .mul(mix(vec3(1,.71,.37),vec3(1,.46,.19),dusk)).mul(sunGlow)
    .mul(smoothstep(.06,.155,ray.y)));
  return color;
}

function atmosphere(scene, panorama) {
  // The HDR environment remains available for reflections, but it is not a sky backdrop.
  const texture = panorama?.photo ?? null;
  const uniforms = {
    valley:{value:texture}, hasValley:{value:Number(Boolean(texture))}, sun:{value:new T.Vector3()},
    phase:{value:0}, rain:{value:0}, clock:{value:0},
  };
  const phase=uniform(0), rain=uniform(0), clock=uniform(0), sun=uniform(new T.Vector3());
  const skyMaterial=createSkyMaterial();
  skyMaterial.colorNode=createAtmosphereColor(positionLocal, {photo:texture,phase,rain,clock,sun});
  const sky = new T.Mesh(new T.SphereGeometry(1320,48,28),skyMaterial);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);
  return {sky, uniforms, nodes:{phase,rain,clock,sun}};
}

function textureNode(map, mapUv) { return texture(map,mapUv); }
function hash(point) { return fract(sin(dot(point,vec2(126.1,311.7))).mul(43758.5453)); }
function noise(point) {
  const cell=floor(point), offset=fract(point);
  const f=offset.mul(offset).mul(vec2(3).sub(offset.mul(2)));
  return mix(mix(hash(cell),hash(cell.add(vec2(1,0))),f.x),
    mix(hash(cell.add(vec2(0,1))),hash(cell.add(vec2(1,1))),f.x),f.y);
}

function floodlights(scene, track) {
  const count = Math.ceil(track.length / 22);
  const coordinates = [];
  const structure = new T.MeshStandardMaterial({color:0x616969,metalness:.32,roughness:.64});
  const housings = new T.MeshStandardMaterial({color:0x293537,metalness:.36,roughness:.58});
  const bulbs = new T.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:0});
  const footings = new T.InstancedMesh(new T.BoxGeometry(.82,.38,.81), structure, count);
  const masts = new T.InstancedMesh(new T.CylinderGeometry(.077,.151,10.9,9), structure, count);
  const frames = new T.InstancedMesh(new T.BoxGeometry(1.82,.105,.14), structure, count);
  const heads = new T.InstancedMesh(new T.BoxGeometry(.57,.40,.24), housings, count*3);
  // Painéis acesos e apagados em duas malhas: o acendimento um a um só muda o count de cada uma.
  // A malha apagada guarda os painéis em ordem inversa, então count=total-acesos cobre o resto.
  const panelGeometry = new T.BoxGeometry(.50,.32,.029);
  const emitters = new T.InstancedMesh(panelGeometry, bulbs, count*3);
  const darkEmitters = new T.InstancedMesh(panelGeometry, new T.MeshStandardMaterial({color:0xffffff}), count*3);
  emitters.frustumCulled = darkEmitters.frustumCulled = false;
  const panels = count*3;
  const glowPositions = [];
  const transform = new T.Object3D();
  const axis = new T.Vector3(0,1,0);
  for (let i=0; i<count; i++) {
    const u=(i+.40)/count;
    const {point,tangent}=track.at(u,(i % 2 ? -1 : 1)*(track.width/2+5.1));
    const target=track.at(u+.0105).point;
    const lamp=point.clone().setY(10.8);
    coordinates.push({lamp,target,mast:i});
    transform.rotation.set(0,0,0);
    transform.position.copy(point).setY(.16);
    transform.updateMatrix();
    footings.setMatrixAt(i,transform.matrix);
    transform.position.y=5.41;
    transform.updateMatrix();
    masts.setMatrixAt(i,transform.matrix);
    transform.position.copy(lamp);
    transform.rotation.y=Math.atan2(tangent.z,tangent.x)*-1;
    transform.updateMatrix();
    frames.setMatrixAt(i,transform.matrix);
    const direction=target.clone().sub(lamp).normalize();
    const facing=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(direction, new T.Vector3(),axis));
    for (let j=0;j<3;j++) {
      transform.position.copy(lamp).addScaledVector(tangent,(j-1)*.62);
      transform.quaternion.copy(facing);
      transform.updateMatrix();
      heads.setMatrixAt(i*3+j,transform.matrix);
      transform.position.addScaledVector(direction,.139);
      transform.updateMatrix();
      emitters.setMatrixAt(i*3+j,transform.matrix);
      darkEmitters.setMatrixAt(panels-1-(i*3+j),transform.matrix);
      glowPositions.push(transform.position.x,transform.position.y,transform.position.z);
    }
  }
  footings.receiveShadow=true;
  masts.castShadow=true;
  scene.add(footings,masts,frames,heads,emitters,darkEmitters);

  const glowCanvas=document.createElement('canvas');
  glowCanvas.width=glowCanvas.height=64;
  const glowContext=glowCanvas.getContext('2d');
  const glowGradient=glowContext.createRadialGradient(32,32,2,32,32,31);
  glowGradient.addColorStop(0,'rgba(255,255,255,.66)');
  glowGradient.addColorStop(.34,'rgba(255,255,255,.30)');
  glowGradient.addColorStop(1,'rgba(255,255,255,0)');
  glowContext.fillStyle=glowGradient;
  glowContext.fillRect(0,0,64,64);
  const glowMaterial=new T.SpriteNodeMaterial({
    map:new T.CanvasTexture(glowCanvas),color:0xffffff,transparent:true,opacity:0,
    depthWrite:false,blending:T.AdditiveBlending,
  });
  const glowSprites=glowPositions.reduce((sprites,_,i)=>{
    if(i%3!==0) return sprites;
    const sprite=new T.Sprite(glowMaterial);
    sprite.position.fromArray(glowPositions,i*3);
    sprite.scale.setScalar(.72);
    sprite.visible=false;
    scene.add(sprite);
    sprites.push(sprite);
    return sprites;
  },[]);

  const lights=Array.from({length:Math.min(activeFloodlightCount,count)},(_,i)=>{
    const light=new T.SpotLight(0xffffff,0,48,.94,.63,2);
    if(i===0) {
      light.castShadow=true;
      light.shadow.mapSize.set(1024,1024);
      light.shadow.normalBias=.031;
      light.shadow.bias=-.00017;
    }
    scene.add(light,light.target);
    return light;
  });
  const reflections={
    lampPoints:{value:Array.from({length:activeFloodlightCount},()=>new T.Vector3(1e4,10,1e4))},
    lampReflection:{value:0},
    lampReflectionNode:uniform(0),
  };
  let level=0, nearest=-1, lit=panels, wetLook=false, ordered=coordinates.slice(0,lights.length);
  // Cada refletor segue um poste próximo do kart e só acende se o poste já acendeu.
  function aim() {
    lights.forEach((light,i)=>{
      light.intensity=ordered[i].mast*3<lit ? level*713 : 0;
    });
  }
  return {
    reflections,
    panels,
    // Liga ou desliga os refletores uma vez por transição (mudar visible recompila pipelines).
    enable(on) {
      lights.forEach(light=>{ light.visible=on; });
    },
    set(power,wet,litPanels=panels){
      level=power;
      lit=litPanels;
      wetLook=wet;
      reflections.lampReflection.value=wet?power:0;
      reflections.lampReflectionNode.value=wet?power:0;
      bulbs.emissiveIntensity=power*3.4;
      emitters.count=power>0 ? lit : 0;
      darkEmitters.count=panels-emitters.count;
      glowMaterial.opacity=power*.82;
      glowSprites.forEach((sprite,k)=>{
        sprite.visible=power>0 && k<lit;
        sprite.scale.setScalar(wetLook?1.04:.72);
      });
      aim();
    },
    update(kart) {
      if(!level) return;
      let best=Infinity, closest=0;
      for (const [i,{lamp}] of coordinates.entries()) {
        const d=(lamp.x-kart.x)**2+(lamp.z-kart.z)**2;
        if(d<best){best=d;closest=i;}
      }
      if(closest===nearest) return;
      nearest=closest;
      ordered=coordinates.slice().sort(({lamp:a},{lamp:b})=>
        ((a.x-kart.x)**2+(a.z-kart.z)**2)-((b.x-kart.x)**2+(b.z-kart.z)**2));
      lights.forEach((light,i)=>{
        light.position.copy(ordered[i].lamp);
        light.target.position.copy(ordered[i].target);
        reflections.lampPoints.value[i].copy(ordered[i].lamp);
      });
      aim();
    },
  };
}

// Anoitecer em etapas: céu, neblina e luz mudam em degraus visíveis (não suaves),
// e os painéis acendem (ou apagam) um a um com um pequeno atraso entre eles.
export const duskSteps={count:5, seconds:.55, lampSweep:4};
export function duskSchedule(elapsed, fromLamps, toLamps, panels) {
  const step=Math.min(duskSteps.count, Math.floor(elapsed/duskSteps.seconds)+1);
  const blend=step/duskSteps.count;
  const delay=Math.min(.12, duskSteps.lampSweep/panels);
  const switched=Math.min(panels, Math.floor(elapsed/delay)+1);
  const done=blend>=1 && switched>=panels;
  if (fromLamps>0 && toLamps>0) return {blend, power:fromLamps+(toLamps-fromLamps)*blend, lit:panels, done:blend>=1};
  if (toLamps>0) return {blend, power:toLamps, lit:switched, done};
  if (fromLamps>0) return {blend, power:fromLamps, lit:panels-switched, done};
  return {blend, power:0, lit:panels, done:blend>=1};
}

export function addTrackLighting(scene, renderer, track, panorama) {
  const {sky,uniforms,nodes}=atmosphere(scene,panorama);
  if (panorama) {
    scene.environment=panorama.lighting;
    scene.environmentRotation.y=panorama.sameExposure ? .72 : -.85;
  }
  const skyLight=new T.HemisphereLight(0xd6e5ff,0x7e775f,.68);
  const sun=new T.DirectionalLight(0xffe6c8,2.55);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:2,far:160});
  sun.shadow.normalBias=.027;
  sun.shadow.bias=-.00011;
  scene.add(skyLight,sun,sun.target);
  const lamps=floodlights(scene,track);
  const fog=scene.fog=new T.FogExp2(0xbecacc,.0012);
  // Valores numéricos de um horário; a transição mistura dois deles em degraus.
  function conditionsFor(hour,wet) {
    const preset=times[hour];
    const night=hour==='night';
    return {
      sun:new T.Vector3().fromArray(preset.sun).normalize(),
      phase:preset.phase, rain:Number(wet),
      sky:new T.Color(wet ? (night?0x809cc7:0xb9cbdf) : preset.sky),
      ground:new T.Color(night?0x37465f:wet?0x596878:0x7e775f),
      fill:preset.fill + (wet&&!night ? .10 : 0),
      sunColor:new T.Color(wet?0xdbe7f0:preset.color),
      sunPower:night ? 0 : preset.power*(wet?.11:1),
      ambient:preset.ambient*(wet?.74:1),
      fog:new T.Color(night ? (wet?0x202d43:0x162235) : wet?0x687b88:hour==='dusk'?0x9d9696:0xbecacc),
      density:(night?.0039:wet?.0082:hour==='dusk'?.00205:.00115)*(night&&wet?1.73:1),
      exposure:night?1.11:wet?1.08:1.06,
      lamps:night?1:wet?.38:preset.lamps,
    };
  }
  function apply(from,to,blend) {
    const mixed=(a,b)=>a+(b-a)*blend;
    uniforms.sun.value.lerpVectors(from.sun,to.sun,blend).normalize();
    uniforms.phase.value=mixed(from.phase,to.phase);
    uniforms.rain.value=mixed(from.rain,to.rain);
    nodes.sun.value.copy(uniforms.sun.value);
    nodes.phase.value=uniforms.phase.value;
    nodes.rain.value=uniforms.rain.value;
    skyLight.color.lerpColors(from.sky,to.sky,blend);
    skyLight.groundColor.lerpColors(from.ground,to.ground,blend);
    skyLight.intensity=mixed(from.fill,to.fill);
    sun.color.lerpColors(from.sunColor,to.sunColor,blend);
    sun.intensity=mixed(from.sunPower,to.sunPower);
    scene.environmentIntensity=mixed(from.ambient,to.ambient);
    fog.color.lerpColors(from.fog,to.fog,blend);
    fog.density=mixed(from.density,to.density);
    renderer.toneMappingExposure=mixed(from.exposure,to.exposure);
  }
  let current=null, transition=null, wetLook=false;
  return {
    reflections:lamps.reflections,
    set(hour,wet) {
      const target=conditionsFor(hour,wet), night=hour==='night';
      wetLook=wet;
      // Flags que recompilam pipelines mudam uma vez, já no estado final,
      // para o prepareConditions compilar exatamente o que será desenhado.
      sun.visible=!night;
      sun.castShadow=!wet&&!night;
      lamps.enable(target.lamps>0);
      // Primeira chamada (ou só a chuva mudou): aplica direto, sem etapas.
      if (!current || current.hour===hour) {
        apply(target,target,1);
        lamps.set(target.lamps,wet);
        current={hour,values:target};
        transition=null;
        return;
      }
      // Parte do ponto exibido agora, mesmo no meio de outra transição.
      const from=transition ? transition.shown : current.values;
      transition={from,to:target,elapsed:0,shown:from};
      current={hour,values:target};
      this.step(0);
    },
    step(dt) {
      if (!transition) return;
      transition.elapsed+=dt;
      const {from,to,elapsed}=transition;
      const stage=duskSchedule(elapsed,from.lamps,to.lamps,lamps.panels);
      apply(from,to,stage.blend);
      lamps.set(stage.power,wetLook,stage.lit);
      transition.shown={...to,
        sun:uniforms.sun.value.clone(), phase:uniforms.phase.value, rain:uniforms.rain.value,
        sky:skyLight.color.clone(), ground:skyLight.groundColor.clone(), fill:skyLight.intensity,
        sunColor:sun.color.clone(), sunPower:sun.intensity, ambient:scene.environmentIntensity,
        fog:fog.color.clone(), density:fog.density, exposure:renderer.toneMappingExposure,
        lamps:stage.power};
      if (stage.done) transition=null;
    },
    update(kart,camera,dt) {
      this.step(dt);
      sky.position.copy(camera.position);
      uniforms.clock.value+=dt;
      nodes.clock.value=uniforms.clock.value;
      sun.target.position.set(kart.x,0,kart.z);
      sun.position.copy(sun.target.position).addScaledVector(uniforms.sun.value,75);
      lamps.update(kart);
    },
  };
}
