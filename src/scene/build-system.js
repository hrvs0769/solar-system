// 构建太阳系系统场景（太阳/行星/月球/星场/轨道线/标签），供桌面与手机端复用
import * as THREE from 'three';
import { BODIES, LUNA, KM_PER_AU, SIZE_FACTOR_SUN, SIZE_FACTOR_PLANET } from '../config.js';
import { createSun } from './sun.js';
import { createBodyVisual } from './planet.js';
import { createStarfield } from './starfield.js';
import { createOrbitLine } from './orbits.js';
import { addLabel } from './labels.js';
import { textureStore } from './texture-store.js';

// 就地填充 system：{ scene, root, bodyGroups, sunGroup, starfield, labelObjects }
export async function buildSystem(system, labelRenderer, tier){
  const hint=document.querySelector('#boot-screen .s');
  textureStore.onProgress=({loaded,total})=>{
    if(hint) hint.textContent='加载天体贴图 '+loaded+' / '+total;
  };
  const sunReady=textureStore.surface('sun');
  const visuals=new Map([...BODIES.slice(1),LUNA].map(b=>[
    b.id,createBodyVisual(b,b.radiusKm/KM_PER_AU*b.sizeFactor,tier)
  ]));
  system.scene = system.scene || new THREE.Scene();
  system.scene.background = new THREE.Color(0x05070d);
  system.root = new THREE.Group(); system.scene.add(system.root);
  system.bodyGroups = new Map();
  system.labelObjects = [];

  const sunDef = BODIES[0];
  const sunRadius = sunDef.radiusKm/KM_PER_AU*SIZE_FACTOR_SUN;
  const sunTex = await sunReady;
  const sunGroup = createSun(sunRadius, sunTex);
  sunGroup.userData.body = sunDef; sunGroup.userData.isSun = true;
  system.bodyGroups.set('sun', sunGroup); system.root.add(sunGroup);
  system.sunGroup = sunGroup;

  for(let i=1;i<BODIES.length;i++){
    const b = BODIES[i];
    const group = visuals.get(b.id);
    system.bodyGroups.set(b.id, group); system.root.add(group);
    const orbit = createOrbitLine(b.id, b.color, b.periodDays);
    orbit.userData.bodyId = b.id; system.root.add(orbit);
    system.labelObjects.push(addLabel(group, b.name_zh, b.name_en, b.color));
  }
  const moonGroup = visuals.get('moon');
  system.bodyGroups.set('moon', moonGroup); system.root.add(moonGroup);
  system.labelObjects.push(addLabel(moonGroup,'月球','Moon', LUNA.color));
  system.labelObjects.push(addLabel(sunGroup,'太阳','Sun', sunDef.color));

  system.starfield = createStarfield(tier.stars); system.starfield.name='starfield';
  system.root.add(system.starfield);

  // 运行时切换画质：天体的云层/大气显隐 + 星场重建（数量变化才重建）
  let starCount = tier.stars;
  system.applyTier = (t)=>{
    system.bodyGroups.forEach(g=>g.userData.setTier?.(t));
    if(t.stars !== starCount){
      starCount = t.stars;
      system.root.remove(system.starfield);
      system.starfield.geometry.dispose();
      system.starfield.material.uniforms.uSprite.value.dispose();
      system.starfield.material.dispose();
      system.starfield = createStarfield(t.stars);
      system.starfield.name = 'starfield';
      system.root.add(system.starfield);
    }
  };

  system.ready=Promise.all([...visuals.values()].map(g=>g.userData.ready)).then(()=>{
    textureStore.onProgress=null;
  });
  return system;
}
