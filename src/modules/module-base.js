// 模块生命周期基类
export class ModuleBase {
  constructor(ctx){ this.ctx = ctx; this._disposables = []; }
  enter(){}
  exit(){}
  update(dt){}
  render(){}
  // 记录待释放资源
  track(obj){ if(obj) this._disposables.push(obj); return obj; }
  disposeResources(){
    this._disposables?.forEach(o=>{ if(o&&o.dispose) { try{o.dispose();}catch(e){} } });
    this._disposables = [];
  }
  // 释放场景的几何/材质（贴图由 texture-store 缓存统一持有，不在此释放）
  disposeScene(scene){
    if(!scene) return;
    const owned=new Set();
    scene.traverse(o=>{
      if(o.geometry) owned.add(o.geometry);
      if(o.material){
        for(const mat of [o.material].flat()){
          if(mat.map?.userData?.ownedByScene) owned.add(mat.map);
          owned.add(mat);
        }
      }
    });
    owned.forEach(o=>o.dispose());
  }
}
