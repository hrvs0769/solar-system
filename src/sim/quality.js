// 画质档：pixelRatio / 星场数量 / 细节开关；启动自动选档 + 运行时降档
import { bus } from './bus.js';

export const TIERS = [
  { id:'high', label:'高', pixelRatio:2, stars:15000, clouds:true,  atmosphere:true },
  { id:'mid',  label:'中', pixelRatio:1.5, stars:10000, clouds:true,  atmosphere:true },
  { id:'low',  label:'低', pixelRatio:1,   stars:5000,  clouds:false, atmosphere:true },
];

export class Quality {
  constructor(renderer, onApply){
    this.renderer = renderer;
    this.onApply = onApply || (()=>{});
    this.tierIndex = 0;
    this._autoActive = false;
    this._manual = false;
    this._autoTime = 0;
    this._autoFrames = 0;
    this._watchTime = 0;
    this._watchFrames = 0;
    this._lowStreak = 0;
  }
  get tier(){ return TIERS[this.tierIndex]; }
  _resetWatch(){
    this._watchTime = 0;
    this._watchFrames = 0;
    this._lowStreak = 0;
  }
  _applyTier(i, silent){
    this.tierIndex = Math.min(Math.max(0, i|0), TIERS.length-1);
    const t = this.tier;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, t.pixelRatio));
    this.onApply(t);
    if(!silent) bus.emit('quality.changed', { tier:t });
  }
  setTier(i, silent){
    this._manual = true;
    this._autoActive = false;
    this._resetWatch();
    this._applyTier(i, silent);
  }
  // 启动自动选档：采样 3 秒帧率
  startAutoSelect(fps){
    if(this._manual) return;
    this._autoActive = true;
    this._autoTime = 0;
    this._autoFrames = 0;
    this._resetWatch();
  }
  // 每帧调用；按经过秒数采样；忽略后台暂停帧
  sample(dt){
    if(this.locked) return;
    if(!(dt > 0) || dt > 0.5) return;
    if(this._autoActive){
      this._autoTime += dt;
      this._autoFrames++;
      if(this._autoTime >= 3){
        const avg = this._autoFrames / this._autoTime;
        this._autoActive = false;
        this._resetWatch();
        if(avg < 30-1e-6) this._applyTier(this.tierIndex + 2, true);
        else if(avg < 45-1e-6) this._applyTier(this.tierIndex + 1, true);
        bus.emit('toast', { text:`已自动选择「${this.tier.label}」画质`, level:'info' });
      }
      return;
    }
    this._watchTime += dt;
    this._watchFrames++;
    if(this._watchTime >= 1){
      const avg = this._watchFrames / this._watchTime;
      this._watchTime = 0;
      this._watchFrames = 0;
      if(avg < 30-1e-6 && this.tierIndex<TIERS.length-1){
        this._lowStreak++;
        if(this._lowStreak >= 2 && this.tierIndex < TIERS.length - 1){
          this._lowStreak = 0;
          this._applyTier(this.tierIndex + 1);
          bus.emit('toast', { text:`检测到降帧，已自动降为「${this.tier.label}」画质`, level:'info' });
        }
      } else {
        this._lowStreak = 0;
      }
    }
  }
}
