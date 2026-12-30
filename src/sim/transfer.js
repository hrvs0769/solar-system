// 理想地心二体模型。近地点为地表上空 200 km，远地点在月球近侧上空 100 km。
// 输入是从近地点开始的飞行时间占比，不使用电影场景的长度单位。
export function transferState(fraction) {
  const mu = 398600.4418;
  const rp = 6571;
  const ra = 382562.6;
  const a = (rp + ra) / 2;
  const e = (ra - rp) / (ra + rp);
  const f = Math.min(1, Math.max(0, fraction));
  const M = f * Math.PI;

  let lo = 0;
  let hi = Math.PI;
  for (let i = 0; i < 54; i++) {
    const mid = (lo + hi) / 2;
    if (mid - e * Math.sin(mid) < M) lo = mid;
    else hi = mid;
  }
  const E = (lo + hi) / 2;

  const earthKm = a * (1 - e * Math.cos(E));
  const speedKms = Math.sqrt(mu * (2 / earthKm - 1 / a));
  const halfPeriodHours = (Math.PI * Math.sqrt((a * a * a) / mu)) / 3600;
  const hours = f * halfPeriodHours;
  const angle = Math.atan2(
    Math.sqrt(1 - e * e) * Math.sin(E),
    Math.cos(E) - e
  );

  return { earthKm, speedKms, hours, angle };
}
