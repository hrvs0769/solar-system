import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('只清理当前站点路径的旧版本，断网可读缓存',async()=>{
  const scope='https://example.org/solar-system/';
  const handlers={}, removed=[], saved=new Map();
  const old='solar-system:'+scope+'::v2';
  const self={registration:{scope},location:new URL(scope),clients:{claim:async()=>{}},
    addEventListener(type,handler){handlers[type]=handler;}};
  const caches={
    keys:async()=>[old,'ss-v3','other','solar-system:https://example.org/another/::v3'],
    delete:async key=>removed.push(key),
    open:async()=>({put:async(req,res)=>saved.set(req.url,res),match:async req=>saved.get(req.url)})
  };
  let online=true;
  const fetch=async()=>{if(!online)throw Error();return new Response('cached');};
  runInNewContext(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),{self,URL,caches,fetch,Response});
  let work;
  handlers.activate({waitUntil(p){work=p;}});
  await work;
  assert.deepEqual(removed,[old]);
  function request(url){
    let result;
    handlers.fetch({request:{url,method:'GET'},respondWith(p){result=p;}});
    return result;
  }
  assert.equal(request('https://example.org/another/index.html'),undefined);
  await request(scope+'mobile.html');
  online=false;
  assert.equal(await (await request(scope+'mobile.html')).text(),'cached');
  assert.equal((await request(scope+'missing.jpg')).status,503);
});
