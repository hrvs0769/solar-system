import { bus } from './bus.js';
import { dateToJd, jdToDate, MIN_JD, MAX_JD } from './timeutil.js';

export const RATES = [0, 10/1440, 1/24, 0.25, 0.5, 1];
export const RATE_LABELS = ['暂停','1秒=10分钟','1秒=1小时','1秒=6小时','1秒=12小时','1秒=1天'];

export class Clock {
  constructor(){
    this.jd = dateToJd(new Date());
    this.rateIndex = 3;
    this.running = true;
    this._stepDays = 1;
    this._lastNonZero = 3;
    this._locked = false;
    this._lockPrevRunning = null;
    this._ff = null;
    this._emitAcc = 0;
  }

  get rate(){ return RATES[this.rateIndex]; }
  get fastForwarding(){ return !!this._ff; }

  _emit(){
    this._emitAcc = 0;
    bus.emit('clock.changed', this.state());
  }

  _emitThrottled(dt){
    this._emitAcc += dt;
    if(this._emitAcc >= 0.1){
      this._emitAcc = 0;
      bus.emit('clock.changed', this.state());
    }
  }

  tick(dt){
    if(typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) return;
    if(this._locked) return;

    if(this._ff){
      if(!this.running) return;
      const elapsed = (this._ff.elapsed += dt);
      const p = Math.min(Math.max(elapsed / this._ff.duration, 0), 1);
      this.jd = this._ff.startJd + this._ff.total * p;
      this._clamp();

      if(p >= 1-1e-12 || this.jd===MAX_JD){
        const prev = this._ff.prevRunning;
        this._ff = null;
        this.running = prev;
        this._emit();
        bus.emit("toast",{text:"一个月演示完成",level:"ok"});
      }else{
        this._emitThrottled(dt);
      }
      return;
    }

    if(!this.running) return;
    this.jd += this.rate * dt;
    this._clamp();
    this._emitThrottled(dt);
  }

  _clamp(){
    const c = Math.min(Math.max(this.jd, MIN_JD), MAX_JD);
    if(c !== this.jd){
      this.jd = c;
      const now = Date.now();
      if(now - (this._clampWarnAt || 0) > 4000){
        this._clampWarnAt = now;
        bus.emit('toast',{text:'日期已超出支持范围（1900–2100）',level:'warn'});
      }
    }
  }

  _cancelFastForward(){
    if(this._ff){
      const prev = this._ff.prevRunning;
      this._ff = null;
      this.running = prev;
    }
  }

  setRunning(flag){
    if(this._locked) return;
    const val = !!flag;
    if(val && this.rateIndex === 0) this.rateIndex = this._lastNonZero;
    this.running = val;
    this._emit();
  }

  toggle(){
    if(this._locked) return;
    if(this.running){
      this.running = false;
    }else{
      if(this.rateIndex === 0) this.rateIndex = this._lastNonZero;
      this.running = true;
    }
    this._emit();
  }

  setRate(i){
    if(this._locked) return;
    this._cancelFastForward();
    const idx = Math.min(Math.max(0, i|0), RATES.length - 1);
    if(idx === 0){
      if(this.rateIndex !== 0) this._lastNonZero = this.rateIndex;
      this.rateIndex = 0;
      this.running = false;
    }else{
      if(this.rateIndex===0) this.running=true;
      this.rateIndex = idx;
      this._lastNonZero = idx;
    }
    this._emit();
  }

  rateUp(){ this.setRate(this.rateIndex + 1); }
  rateDown(){ this.setRate(this.rateIndex - 1); }

  restore(state){
    if(this._locked) return;
    const s = state || {};
    let idx = this.rateIndex;
    let run = this.running;

    if(s.rateIndex !== undefined){
      idx = Math.min(Math.max(0, s.rateIndex|0), RATES.length - 1);
    }
    if(s.running !== undefined){
      run = !!s.running;
    }

    if(idx === 0){
      if(this.rateIndex !== 0) this._lastNonZero = this.rateIndex;
      run = false;
    }else{
      this._lastNonZero = idx;
    }

    this.rateIndex = idx;
    this.running = run;
    this._emit();
  }

  step(days){
    if(this._locked) return;
    this._cancelFastForward();
    if(!Number.isFinite(days)) return;
    this.jd += days;
    this._clamp();
    this._emit();
  }

  stepBack(){ this.step(-this._stepDays); }
  stepFwd(){ this.step(this._stepDays); }

  jump(jd){
    if(this._locked) return;
    this._cancelFastForward();
    if(!Number.isFinite(jd)) return;
    this.jd = jd;
    this._clamp();
    this._emit();
  }

  jumpToDate(date){ this.jump(dateToJd(date)); }
  backToNow(){ this.jump(dateToJd(new Date())); }

  startMonth(){
    if(this._locked || this._ff) return;
    this._ff = {
      startJd: this.jd,
      elapsed: 0,
      duration: 28,
      total: 29.53,
      prevRunning: this.running
    };
    this.running = true;
    this._emit();
  }

  stopMonth(){
    if(this._locked || !this._ff) return;
    const prev = this._ff.prevRunning;
    this._ff = null;
    this.running = prev;
    this._emit();
  }

  lock(){
    if(this._locked) return;
    this._cancelFastForward();
    this._locked = true;
    this._lockPrevRunning = this.running;
    if(this._ff) this._ff = null;
    this.running = false;
    this._emit();
  }

  unlock(){
    if(!this._locked) return;
    this._locked = false;
    this.running = !!this._lockPrevRunning;
    this._lockPrevRunning = null;
    this._emit();
  }

  state(){ return { jd:this.jd, rateIndex:this.rateIndex, running:this.running }; }
}
