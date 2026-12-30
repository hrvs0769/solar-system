// 进入教学模块时保存全景播放状态，保留老师最后选定的日期。
export function createSwitcher(ctx, modules, onChange) {
  ctx.currentId='orbit-view';
  ctx.current=modules[ctx.currentId];
  let saved;
  function switchModule(id){
    if(!Object.hasOwn(modules,id) || id===ctx.currentId) return;
    if(ctx.lunarMission.active) ctx.lunarMission.cancel();
    if(ctx.currentId==='orbit-view') saved=ctx.clock.state();
    ctx.current.exit();
    ctx.clock.restore(saved);
    document.getElementById('module-overlay').replaceChildren();
    ctx.cameraRig.cancelFlight();
    ctx.cameraRig.controls.enabled=id==='orbit-view';
    ctx.currentId=id;
    ctx.current=modules[id];
    ctx.current.enter();
    onChange(id);
    ctx.bus.emit('module.activated',{moduleId:id});
  }
  ctx.switchModule=switchModule;
  ctx.bus.on('module.switch',({moduleId})=>switchModule(moduleId));
  return switchModule;
}

export function updateScene(ctx,dt,rawDt){
  if(ctx.lunarMission.active){
    ctx.lunarMission.update(Math.min(rawDt,0.3));
  }else{
    ctx.clock.tick(dt);
    ctx.astro.beginFrame(ctx.clock.jd);
    ctx.current.update(dt);
    if(ctx.currentId==='orbit-view') ctx.cameraRig.update(dt);
  }
  ctx.quality.sample(rawDt);
}

// 桌面与手机共用。相机有阻尼，最后一次变化后多渲染一段时间再休眠。
export function startLoop(ctx,onError){
  const {renderer,clock,cameraRig,bus,quality,lunarMission}=ctx;
  let last=performance.now(), activeUntil=last+650, boot=true;
  const wake=()=>{activeUntil=performance.now()+650;};
  for(const event of ['pointerdown','pointermove','wheel','keydown','resize','visibilitychange']){
    window.addEventListener(event,wake,{passive:true});
  }
  for(const topic of ['scene.ready','clock.changed','module.activated','quality.changed','kidmode.changed','mission.end','camera.reset']){
    bus.on(topic,wake);
  }
  document.addEventListener('input',wake);
  document.addEventListener('click',wake);
  cameraRig.controls.addEventListener('change',wake);
  quality.startAutoSelect();
  renderer.setAnimationLoop(now=>{
    const elapsed=Math.max(0,(now-last)/1000);
    last=now;
    if(!boot && !clock.running && !lunarMission.active && !cameraRig._fly && now>activeUntil) return;
    try{
      updateScene(ctx,Math.min(elapsed,0.1),elapsed);
      (lunarMission.active?lunarMission:ctx.current).render();
      if(boot && renderer.info.render.calls>0){
        boot=false;
        document.getElementById('boot-screen')?.remove();
      }
    }catch(error){
      document.getElementById('boot-screen')?.remove();
      onError(error);
    }
  });
}
