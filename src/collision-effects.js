import * as T from 'three/webgpu';

const SPARK_COUNT=14;

export function addCollisionEffects(scene) {
  const geometry=new T.BufferGeometry();
  const positions=new T.Float32BufferAttribute(new Float32Array(SPARK_COUNT*6),3)
    .setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  const material=new T.LineBasicMaterial({
    color:0xffc64a,
    transparent:true,
    opacity:0,
    depthWrite:false,
    blending:T.AdditiveBlending,
    toneMapped:false,
  });
  const lines=new T.LineSegments(geometry,material);
  lines.frustumCulled=false;
  lines.renderOrder=8;
  scene.add(lines);

  const sparks=Array.from({length:SPARK_COUNT},()=>({
    position:new T.Vector3(),
    velocity:new T.Vector3(),
    life:0,
    duration:.25,
  }));
  let seen=0;

  function burst(kart) {
    let seed=(kart.impactId*2654435761)>>>0;
    const random=()=>{
      seed=(seed*1664525+1013904223)>>>0;
      return seed/4294967296;
    };
    const normal=new T.Vector3(kart.impactNormalX??0,0,kart.impactNormalZ??1).normalize();
    if(normal.lengthSq()<.01) normal.set(0,0,1);
    const tangent=new T.Vector3(-normal.z,0,normal.x);
    const origin=new T.Vector3(kart.impactX??kart.x,.18,kart.impactZ??kart.z);
    sparks.forEach(spark=>{
      spark.position.copy(origin).addScaledVector(tangent,(random()-.5)*.14);
      const outward=1.5+random()*2.2;
      spark.velocity.set(
        normal.x*outward+tangent.x*(random()-.5)*3.4,
        .8+random()*2.5,
        normal.z*outward+tangent.z*(random()-.5)*3.4,
      );
      spark.duration=.16+random()*.15;
      spark.life=spark.duration;
    });
  }

  return {
    update(kart,dt) {
      if((kart.impactId??0)!==seen){
        seen=kart.impactId??0;
        if((kart.impactSpeed??0)>2.35) burst(kart);
      }
      let opacity=0;
      sparks.forEach((spark,index)=>{
        const a=index*2;
        if(spark.life>0){
          spark.life=Math.max(0,spark.life-dt);
          spark.velocity.y-=8.4*dt;
          spark.position.addScaledVector(spark.velocity,dt);
          opacity=Math.max(opacity,spark.life/spark.duration);
          positions.setXYZ(a,spark.position.x,spark.position.y,spark.position.z);
          positions.setXYZ(a+1,
            spark.position.x-spark.velocity.x*.045,
            spark.position.y-spark.velocity.y*.045,
            spark.position.z-spark.velocity.z*.045,
          );
        }else{
          positions.setXYZ(a,0,-1000,0);
          positions.setXYZ(a+1,0,-1000,0);
        }
      });
      positions.needsUpdate=true;
      material.opacity=opacity*.94;
      lines.visible=opacity>0;
    },
  };
}
