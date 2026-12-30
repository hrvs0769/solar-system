// 缓存按注册路径隔离，不能清理同源其他项目的缓存。
const SCOPE=new URL(self.registration.scope);
const SCOPE_PATH=SCOPE.pathname;
const PREFIX='solar-system:'+SCOPE.href+'::';
const CACHE=PREFIX+'v4';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  try{
    const ks=await caches.keys();
    await Promise.all(ks.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k).catch(()=>false)));
  }catch{}
  try{await self.clients.claim();}catch{}
})()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const u=new URL(req.url);
  if(u.origin!==self.location.origin||!u.pathname.startsWith(SCOPE_PATH))return;
  e.respondWith((async()=>{
    try{
      const res=await fetch(req);
      if(res&&res.ok){
        try{const c=await caches.open(CACHE);await c.put(req,res.clone());}catch{}
      }
      return res;
    }catch{
      try{
        const c=await caches.open(CACHE);
        const hit=await c.match(req,{ignoreSearch:req.mode==='navigate'});
        if(hit)return hit;
        if(req.mode==='navigate'){
          const root=await c.match(SCOPE.href);
          if(root)return root;
        }
      }catch{}
      return new Response('Offline',{status:503,statusText:'Offline',headers:{'Content-Type':'text/plain;charset=utf-8'}});
    }
  })());
});
