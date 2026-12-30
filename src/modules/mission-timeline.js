// —— 电影舞台比例（非 AU，自洽）——
export const RE=1.0, RM=0.27, MD=15.0, PARK=1.35, LUNAR_R=0.6, LUNAR_ORBITS=1;
export const ORDER=['COUNTDOWN','IGNITION','LIFTOFF','STAGE_SEP','SPHERE','EARTH_ORBIT','DEPLOY','TRANSFER','LOI','LUNAR_ORBIT','LANDING','LANDED'];
export const DUR={ COUNTDOWN:4.0, IGNITION:2.0, LIFTOFF:6.5, SPHERE:9, STAGE_SEP:4, EARTH_ORBIT:15, DEPLOY:5.5, TRANSFER:10, LOI:3, LUNAR_ORBIT:11, LANDING:8.5 };
export const PHASE_NAME={ COUNTDOWN:'发射倒计时', IGNITION:'点火', LIFTOFF:'升空', SPHERE:'俯瞰地球', STAGE_SEP:'一级分离', EARTH_ORBIT:'地球轨道', DEPLOY:'上面级分离 · 嫦娥展开', TRANSFER:'地月转移', LOI:'月球制动', LUNAR_ORBIT:'绕月飞行', LANDING:'登月下降', LANDED:'着陆月球' };
export const PHASE_NAME_KID={ COUNTDOWN:'倒计时', IGNITION:'点火', LIFTOFF:'升空', SPHERE:'看看地球', STAGE_SEP:'一级分离', EARTH_ORBIT:'绕地球飞', DEPLOY:'嫦娥出舱啦', TRANSFER:'飞向月球', LOI:'踩刹车', LUNAR_ORBIT:'绕月飞行', LANDING:'准备降落', LANDED:'着陆月球' };
export const WHY={ COUNTDOWN:'一切就绪，等待点火', IGNITION:'火焰 + 导流槽水雾喷涌', LIFTOFF:'突破大气，逐渐摆脱地球引力',
  SPHERE:'升得更高——你看，地球原来是一个球', STAGE_SEP:'一级分离：油箱空了就扔掉，轻装继续飞', EARTH_ORBIT:'抛整流罩(已出大气层) → 绕地球加速入轨',
  DEPLOY:'上面级分离 → 嫦娥展开太阳翼与天线 · 为什么展开？要在太空里晒太阳发电',
  TRANSFER:'上面级分离，嫦娥卫星出舱 · 为什么不是直线飞？借助引力沿弧线飞行', LOI:'为什么必须制动？不减速会飞过月球', LUNAR_ORBIT:'嫦娥绕月探测，寻找落点',
  LANDING:'反推减速 → 缓缓降落', LANDED:'已在月球表面' };
export const WHY_KID={ COUNTDOWN:'数到零，火箭就出发', IGNITION:'点火！屁股后面喷出大火', LIFTOFF:'飞起来啦，越飞越高',
  SPHERE:'看，地球原来是个大圆球', STAGE_SEP:'第一截火箭用完了，掉下去', EARTH_ORBIT:'保护罩没用了就扔掉 · 绕地球飞行',
  DEPLOY:'嫦娥从火箭里出来啦，张开翅膀晒太阳',
  TRANSFER:'离开地球，向月球飞去 · 走弯路反而更省力', LOI:'快到月球了，要踩刹车，不然会飞过头', LUNAR_ORBIT:'绕着月球转圈圈，找地方降落',
  LANDING:'慢慢往下落，别摔着', LANDED:'稳稳地停在月球上' };
