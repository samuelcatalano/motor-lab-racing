import * as T from 'three/webgpu';
import {
  abs, dot, equirectUV, float, floor, fract, length, max, mix, normalize,
  positionLocal, pow, smoothstep, sin, step, texture, uniform, vec2, vec3,
} from 'three/tsl';
import { times } from './conditions.js';

export const activeFloodlightCount=10;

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
  const cloudCover=smoothstep(.59,.73,cloud);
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
  const sunDisk=smoothstep(.99982,.99994,sunDot);
  const sunGlow=pow(sunDot,92).mul(.34).add(pow(sunDot,12).mul(.11)).add(sunDisk.mul(7.2));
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

// Postes ao longo da pista, alternando os lados; o refletor mira um ponto um pouco à frente.
export function floodlightPosts(track) {
  const count=Math.ceil(track.length/22);
  return Array.from({length:count},(_,i)=>{
    const u=(i+.40)/count;
    const {point,tangent}=track.at(u,(i % 2 ? -1 : 1)*(track.width/2+5.1));
    return {point,tangent,target:track.at(u+.0105).point,lamp:point.clone().setY(10.8)};
  });
}

// Janela antecipada do pool: o poste mais próximo, 6 à frente e 2 atrás, nessa prioridade.
export function poolWindow(anchor,count,size=activeFloodlightCount) {
  const ahead=Math.min(size,count)-2;
  return [...Array.from({length:ahead},(_,k)=>(anchor+k)%count),
    (anchor-1+count)%count,(anchor-2+count)%count].slice(0,Math.min(size,count));
}

// Reatribui refletores sem nada pular na tela: um refletor só sai do seu poste se esse poste já não
// está visível e saiu da janela, e só vai para um poste da janela que ainda não está visível.
// posts[slot] = poste iluminado (-1 = livre, intensidade zero). Devolve os slots que mudaram.
export function planPool(posts,window,visible) {
  const free=posts.flatMap((post,slot)=>post<0 || (!window.includes(post) && !visible(post)) ? [slot] : []);
  const changed=[];
  for (const post of window) {
    if (!free.length) break;
    if (posts.includes(post) || visible(post)) continue;
    const slot=free.shift();
    posts[slot]=post;
    changed.push(slot);
  }
  return changed;
}

// "Visível" = a área iluminada (esfera em volta do alvo) está no quadro e a menos de 90 m da câmera.
// Mais longe que isso a poça é pequena e some na neblina; é o limite onde uma troca ainda pode ocorrer.
export const poolSightRange=90;
export function poolVisibility(camera,targets) {
  const frustum=new T.Frustum(), sphere=new T.Sphere(), matrix=new T.Matrix4();
  return {
    update() {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    },
    visible(post) {
      sphere.set(targets[post],16);
      return camera.position.distanceTo(targets[post])<poolSightRange+16 && frustum.intersectsSphere(sphere);
    },
  };
}

function floodlights(scene, track) {
  const count = Math.ceil(track.length / 22);
  const coordinates = [];
  const postList = floodlightPosts(track);
  const structure = new T.MeshStandardMaterial({color:0x616969,metalness:.32,roughness:.64});
  const housings = new T.MeshStandardMaterial({color:0x293537,metalness:.36,roughness:.58});
  const bulbs = new T.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:0});
  const footings = new T.InstancedMesh(new T.BoxGeometry(.82,.38,.81), structure, count);
  const masts = new T.InstancedMesh(new T.CylinderGeometry(.077,.151,10.9,9), structure, count);
  const frames = new T.InstancedMesh(new T.BoxGeometry(1.82,.105,.14), structure, count);
  const heads = new T.InstancedMesh(new T.BoxGeometry(.57,.40,.24), housings, count*3);
  // Uma malha só para todos os painéis: o acendimento muda só emissiveIntensity, nunca count nem visible.
  const emitters = new T.InstancedMesh(new T.BoxGeometry(.50,.32,.029), bulbs, count*3);
  emitters.frustumCulled = false;
  const glowPositions = [];
  const transform = new T.Object3D();
  const axis = new T.Vector3(0,1,0);
  for (let i=0; i<count; i++) {
    const {point,tangent,target,lamp}=postList[i];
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
      glowPositions.push(transform.position.x,transform.position.y,transform.position.z);
    }
  }
  footings.receiveShadow=true;
  masts.castShadow=true;
  scene.add(footings,masts,frames,heads,emitters);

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
  // Um halo por painel (3 por poste); i já é o deslocamento do x no array plano.
  const glowSprites=glowPositions.reduce((sprites,_,i)=>{
    if(i%3!==0) return sprites;
    const sprite=new T.Sprite(glowMaterial);
    sprite.position.fromArray(glowPositions,i);
    sprite.scale.setScalar(.72);
    scene.add(sprite);
    sprites.push(sprite);
    return sprites;
  },[]);

  // Pool de 10 refletores, com sombreamento normal de SpotLight. A janela é
  // antecipada pela ordem dos postes na pista (6 à frente, 2 atrás) e um refletor só troca de poste
  // fora do quadro (planPool): na tela, cada poste aceso fica parado e com intensidade constante.
  const slots=Math.min(activeFloodlightCount,count);
  const lights=Array.from({length:slots},(_,i)=>{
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
    // Reflexo na pista molhada: todos os postes, em posições fixas (nada pula no reflexo).
    lampPoints:{value:coordinates.map(({lamp})=>lamp.clone())},
    lampReflection:{value:0},
    lampReflectionNode:uniform(0),
  };
  const posts=new Array(slots).fill(-1); // poste iluminado por cada refletor
  let anchor=-1, level=0, sight=null;
  const last={x:0,z:0};
  function aim(slot) {
    const post=posts[slot], light=lights[slot];
    // Refletor livre fica zerado; os acesos têm sempre a mesma intensidade.
    light.intensity=post<0 ? 0 : level*713;
    if(post<0) return;
    light.position.copy(coordinates[post].lamp);
    light.target.position.copy(coordinates[post].target);
  }
  // Painéis e halos ficam sempre na cena, de dia com intensidade zero; os refletores nunca mudam
  // visible nem castShadow (isso recompila pipelines), só intensidade e posição.
  return {
    reflections,
    // wet vai de 0 a 1 (chuva já interpolada): reflexo e halo crescem junto com a chuva, sem salto.
    set(power,wet){
      level=power;
      reflections.lampReflection.value=power*wet;
      reflections.lampReflectionNode.value=power*wet;
      bulbs.emissiveIntensity=power*3.4;
      glowMaterial.opacity=power*.82;
      glowSprites.forEach(sprite=>sprite.scale.setScalar(.72+.32*wet));
      posts.forEach((_,slot)=>aim(slot));
    },
    update(kart,camera) {
      let best=Infinity, closest=0;
      for (const [i,{lamp}] of coordinates.entries()) {
        const d=(lamp.x-kart.x)**2+(lamp.z-kart.z)**2;
        if(d<best){best=d;closest=i;}
      }
      sight??=poolVisibility(camera,coordinates.map(({target})=>target));
      sight.update();
      // Início da corrida ou kart reposicionado (andou mais de 15 m num quadro): monta o pool de uma vez.
      const jumped=anchor<0 || Math.hypot(kart.x-last.x,kart.z-last.z)>15;
      last.x=kart.x; last.z=kart.z;
      if(jumped) {
        planPool(posts.fill(-1),poolWindow(closest,count,slots),()=>false);
        anchor=closest;
        posts.forEach((_,slot)=>aim(slot));
        return;
      }
      anchor=closest;
      planPool(posts,poolWindow(anchor,count,slots),post=>sight.visible(post)).forEach(aim);
    },
  };
}

// Céu, neblina e sol seguem esta curva suave; os refletores trocam de uma vez (ver step).
export const duskSeconds=1.1;
export function duskCurve(elapsed,seconds=duskSeconds) {
  const t=Math.min(1,Math.max(0,elapsed/seconds));
  return t*t*(3-2*t);
}
// Com movimento reduzido a troca vira um fade curto (nunca instantâneo). Lido no início de cada troca.
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export function fadeSeconds() { return reducedMotion?.matches ? .3 : duskSeconds; }

export function addTrackLighting(scene, renderer, track, panorama, graphics) {
  const {sky,uniforms,nodes}=atmosphere(scene,panorama);
  const hdr = renderer.motorLabCapabilities?.hdr !== false;
  if (panorama && hdr) {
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
  let fx = graphics?.enabled === true;
  // Valores numéricos de um horário; a transição mistura dois deles numa curva contínua.
  function conditionsFor(hour,wet) {
    const preset=times[hour];
    const night=hour==='night';
    const startTangent=track.at(1-14/track.length).tangent;
    const daySun=new T.Vector3(
      startTangent.x*.96-startTangent.z*.08,
      .63,
      startTangent.z*.96+startTangent.x*.08,
    ).normalize();
    return {
      sun:hour==='day' ? daySun : new T.Vector3().fromArray(preset.sun).normalize(),
      phase:preset.phase, rain:Number(wet),
      sky:new T.Color(wet ? (night?0x809cc7:0xb9cbdf) : preset.sky),
      ground:new T.Color(night?0x37465f:wet?0x596878:0x7e775f),
      fill:preset.fill + (wet&&!night ? .10 : 0) + (!hdr && !night ? .38 : 0) +
        (fx ? (night ? (wet ? .12 : 0) : wet ? .04 : .09) : 0),
      sunColor:new T.Color(wet?0xdbe7f0:preset.color),
      sunPower:night ? 0 : preset.power*(wet ? .11 : fx ? .89 : 1),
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
  let current=null, transition=null;
  return {
    reflections:lamps.reflections,
    get transitioning() { return transition!==null; },
    setGraphics(next) {
      const enabled = next.enabled === true;
      if (fx === enabled) return;
      fx = enabled;
      if (current) this.set(current.hour, current.wet, true);
    },
    set(hour,wet,snap=false) {
      // Mesmo alvo: não reinicia a curva (applyConditions repete a condição já aplicada).
      if (current && !snap && current.hour===hour && current.wet===wet) return;
      const target=conditionsFor(hour,wet);
      // Sol e refletores nunca saem da cena nem mudam castShadow: de noite o sol só vai a intensidade zero.
      // Primeira chamada (ou snap, na pré-carga): aplica direto, sem etapas.
      if (!current || snap) {
        apply(target,target,1);
        lamps.set(target.lamps,target.rain);
        current={hour,wet,values:target};
        transition=null;
        return;
      }
      // Parte do ponto exibido agora, mesmo no meio de outra transição: o novo alvo substitui o anterior.
      const from=transition ? transition.shown : current.values;
      transition={from,to:target,elapsed:0,shown:from,seconds:fadeSeconds()};
      current={hour,wet,values:target};
      this.step(0);
    },
    step(dt) {
      if (!transition) return;
      transition.elapsed+=dt;
      const {from,to,elapsed,seconds}=transition;
      const blend=duskCurve(elapsed,seconds);
      apply(from,to,blend);
      // Refletores trocam de uma vez, no meio da transição, com intensidade fixa: nada de subir aos poucos.
      lamps.set(blend>=.5?to.lamps:from.lamps,uniforms.rain.value);
      transition.shown={...to,
        sun:uniforms.sun.value.clone(), phase:uniforms.phase.value, rain:uniforms.rain.value,
        sky:skyLight.color.clone(), ground:skyLight.groundColor.clone(), fill:skyLight.intensity,
        sunColor:sun.color.clone(), sunPower:sun.intensity, ambient:scene.environmentIntensity,
        fog:fog.color.clone(), density:fog.density, exposure:renderer.toneMappingExposure,
        lamps:blend>=.5?to.lamps:from.lamps};
      if (blend>=1) transition=null;
    },
    // A transição avança em step(), chamado pelo mundo antes de update (também com o jogo pausado).
    update(kart,camera,dt) {
      sky.position.copy(camera.position);
      uniforms.clock.value+=dt;
      nodes.clock.value=uniforms.clock.value;
      lamps.update(kart,camera);
      sun.target.position.set(kart.x,0,kart.z);
      sun.position.copy(sun.target.position).addScaledVector(uniforms.sun.value,75);
    },
  };
}
