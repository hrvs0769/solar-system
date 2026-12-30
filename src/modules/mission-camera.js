import * as THREE from 'three';
import { ease } from './mission-assets.js';
import { RE,RM,MD,DUR } from './mission-timeline.js';

export function camDesired(mission){
    const site=mission._site, up=new THREE.Vector3(0,1,0), pos=new THREE.Vector3(), tgt=new THREE.Vector3();
    const lander=mission.change && mission.change.userData ? mission.change.userData.lander : mission.change;
    const U=up;   // 统一地平线上方向 (+Y), 避免运镜翻滚
    switch(mission.phase){
      case 'COUNTDOWN': case 'IGNITION': {
        // 低角度英雄镜头(拉远看全火箭): 从 -Z 侧仰视火箭+塔架
        pos.set(-0.12, RE+0.05, -0.34); tgt.copy(site).add(new THREE.Vector3(0,0.08,0)); U.set(0,1,0); break; }
      case 'LIFTOFF': {
        // 相机边升边退：始终把发射场留在画面下缘，同时火箭不失去主体地位
        const k=Math.min(mission.pt/DUR.LIFTOFF,1), ke=ease(k);
        pos.set(0.14+ke*0.16, RE+0.05+ke*0.30, -0.40-ke*0.34);
        tgt.copy(mission.rocket.position).lerp(new THREE.Vector3(0,RE+0.12,0), 0.30-ke*0.22); U.set(0,1,0); break; }
      case 'SPHERE': {
        // 敬畏段落：相机随火箭抬高并缓慢后拉，地球弧线从下方展开(揭示"地球是个球")
        const q=Math.min(mission.pt/DUR.SPHERE,1), rq=ease(Math.min(q/0.72,1));
        const rp=mission.rocket.position, rr=0.75+rq*1.35;
        pos.set(rr*0.86, rp.y+0.18+rq*0.58, -rr*0.52);           // 由近及远连续后拉，衔接升空段机位
        tgt.copy(rp).add(new THREE.Vector3(0,-0.18-rq*0.62,0)); U.set(0,1,0); break; }
      case 'STAGE_SEP': {
        pos.copy(mission.rocket.position).add(new THREE.Vector3(0.34,0.40,-0.44)); tgt.copy(mission.rocket.position); U.set(0,1,0); break; }
      case 'EARTH_ORBIT': {
        // 贴近火箭：径向外 + 轨道面切向后退，地球弧线铺满背景（相机始终在地球外）
        { const rp=mission.rocket.position, out=rp.clone().normalize();
          const tan=new THREE.Vector3(0,0,1).cross(out).normalize();
          // 加一个"出轨道面"的 z 分量：箭体在轨道面内，机位偏出平面 → 看到有倾斜的 3/4 侧视
          pos.copy(rp).addScaledVector(out,0.30).addScaledVector(tan,-0.18).add(new THREE.Vector3(0,0,0.62));
          tgt.copy(rp); U.set(0,1,0); }
        break; }
      case 'DEPLOY': {
        // 出舱展开特写：绕着主体自身轴缓慢转过 ~50°，让"翅膀从收拢到展开"从变化的角度看清；
        // 观察方向仍与转移段一致，收尾顺势拉远接上"奔月"大远景
        const k2=Math.min(mission.pt/DUR.DEPLOY,1);
        const axis=new THREE.Vector3(0,1,0).applyQuaternion(mission.change.quaternion);
        const off=new THREE.Vector3(-0.52,0.40,-0.76).normalize().multiplyScalar(0.62-0.10*k2);
        off.applyAxisAngle(axis, -0.30+k2*0.90);
        pos.copy(mission.change.position).add(off);
        tgt.copy(mission.change.position); U.set(0,1,0); break; }
      case 'TRANSFER': {
        // 长推近：开始广(带地球+月球+椭圆参照=空间线), 越近月球越逼近
        const k=Math.min(mission.pt/DUR.TRANSFER,1);
        const r=2.15 - 1.80*Math.pow(k,0.55);   // 大远景(地球+椭圆+月球同框) → 前段更快推近，深空巡航时卫星不至于太小
        pos.copy(mission.change.position).add(new THREE.Vector3(-0.52*r, 0.40*r, -0.76*r));
        tgt.copy(mission.change.position); U.set(0,1,0); break; }
      case 'LOI': {
        const mc=new THREE.Vector3(MD,0,0), out=mission.change.position.clone().sub(mc).normalize();
        pos.copy(mission.change.position).addScaledVector(out,0.50).add(new THREE.Vector3(0,0.30,0));
        tgt.copy(mission.change.position).lerp(mc,0.22); U.set(0,1,0); break; }
      case 'LUNAR_ORBIT': {
        // 机位挂在月心→卫星的径向外侧，并偏出轨道面：卫星绕月时月球留在背后，且是斜侧视角(不再正对)
        const mc=new THREE.Vector3(MD,0,0), out=mission.change.position.clone().sub(mc).normalize();
        pos.copy(mission.change.position).addScaledVector(out,0.40).add(new THREE.Vector3(0,0.22,0.52));
        tgt.copy(mission.change.position).lerp(mc,0.34); U.set(0,1,0); break; }
      case 'LANDING': case 'LANDED': {
        // 月面水平观察视角(同发射前地面机位): 站在月面低角度仰视登月器缓缓降落
        const site2=mission._landSite||new THREE.Vector3(MD-RM-0.045,0,0);
        const upM=mission._landUp||new THREE.Vector3(-1,0,0);
        const tan=mission._landTangent||new THREE.Vector3(0,0,1);
        const landed=(mission.phase==='LANDED');
        pos.copy(site2).addScaledVector(upM, landed?0.045:0.05).addScaledVector(tan, landed?0.22:0.55);   // 站在月面、向阳侧后退
        // 下降段：镜头几乎盯住落点，只留少量跟随 —— 这样着陆器是"从画面上方降到落点"，
        // 而不是被镜头锁死在画面中央(锁死时看起来像没在动)
        tgt.copy(site2).lerp(lander.position, landed?0.12:(0.05+0.30*(1-Math.min(mission.pt/DUR.LANDING,1)))); U.copy(upM); break; }
      default: pos.set(0,2.4,2.0); tgt.set(0,0,0); U.set(0,1,0);
    }
    return {pos,tgt,up};
  }
export function updateCamera(mission,dt){
    const cam=mission.ctx.camera;
    if(mission._qaLock){ cam.position.copy(mission._cam.pos); cam.up.copy(mission._cam.up).normalize(); cam.lookAt(mission._cam.tgt); return; }
    if(mission._freeCam){ const c=mission.ctx.cameraRig&&mission.ctx.cameraRig.controls; if(c){
      if(mission._freeTargetObj) mission._freeTargetObj.getWorldPosition(c.target); else c.target.copy(mission.rocket.position); c.update(); } return; }   // 用户手动视角
    const d=camDesired(mission);
    // 竖屏(手机)：水平视野窄，按比例把机位往后退，保证主体不被裁掉
    const el=mission.ctx.renderer.domElement, asp=((el&&el.clientWidth)||16)/((el&&el.clientHeight)||9);
    if(asp<1.02){
      // 竖屏水平视野窄：宽场景(发射场/俯瞰地球)需要后退，特写镜头(出舱/绕地球/着陆)后退反而让主体变小
      const wide=(mission.phase==='COUNTDOWN'||mission.phase==='IGNITION'||mission.phase==='LIFTOFF'||mission.phase==='SPHERE');
      const cap=wide?1.75:1.16;
      const f=Math.min(cap, 0.86/asp);
      d.pos.sub(d.tgt).multiplyScalar(f).add(d.tgt);
    }
    // 阶段切换后的 1.1s 内放慢机位过渡(避免每个转场都像"甩镜头")，
    // 其余时间快速跟随；注视点几乎实时跟上，否则快速运动的卫星会被甩出画面。
    mission._camEaseT=(mission._camEaseT||0)+dt;
    // 阶段切换的过渡时长按"机位跳得多远"自适应：小切换 1.1s，大切换(如切到月面)最长 2.6s，
    // 否则大跨度转场会被压缩成一次快甩。
    if(!(mission._camEaseDur>0)) mission._camEaseDur=Math.max(1.0, Math.min(2.0, 0.8+mission._cam.pos.distanceTo(d.pos)*0.40, (DUR[mission.phase]||1)*0.45));
    const tau=mission._camEaseT<mission._camEaseDur ? 0.42 : 0.16;
    mission._cam.pos.lerp(d.pos, Math.min(1, dt/tau));
    mission._cam.tgt.lerp(d.tgt, Math.min(1, dt*18));
    mission._cam.up.lerp(d.up, Math.min(1, dt*6));
    cam.position.copy(mission._cam.pos); cam.up.copy(mission._cam.up).normalize(); cam.lookAt(mission._cam.tgt);
  }
