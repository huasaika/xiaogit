import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const read = p => fs.readFileSync(p);
const text = p => read(p).toString();
const manifest = JSON.parse(text('docs/manifest.webmanifest'));
const scope = 'https://example.github.io/xiaogit/';
const assets = ['index.html', 'pwa.js', 'manifest.webmanifest', 'manifest-v2.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

test('Pages manifest and icons are relative, complete and correctly sized', () => {
  assert.equal(manifest.id, '/xiaogit/');
  const manifestUrl = new URL('manifest-v2.webmanifest', scope);
  const start = new URL(manifest.start_url, manifestUrl);
  assert.equal(new URL(manifest.id, start.origin).href, scope);
  assert.equal(start.href, scope);
  assert.equal(new URL(manifest.scope, manifestUrl).href, scope);
  assert.deepEqual(JSON.parse(text('docs/manifest-v2.webmanifest')), manifest);
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  for (const {src,sizes,type} of manifest.icons) {
    assert.equal(type,'image/png');
    assert.ok(src.startsWith('icons/'));
    const bytes=read('docs/'+src);
    assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),sizes);
  }
  assert(manifest.icons.some(i=>i.purpose==='maskable'));
  for(const asset of assets) assert(fs.existsSync('docs/'+asset),asset);
  assert.match(text('docs/index.html'),/href="\.\/manifest-v2\.webmanifest"/);
  assert.match(text('docs/index.html'),/src="\.\/pwa\.js"/);
  assert.doesNotMatch(text('workbuddy/skills/xiaogit/xiaogit.html'),/pwaInstall|manifest\.webmanifest/);
});
test('build hash depends on every shell asset and worker template',()=>{
 const hash=createHash('sha256');
 for(const p of ['index.html','manifest.webmanifest','manifest-v2.webmanifest','pwa.js',...fs.readdirSync('docs/icons').sort().map(x=>'icons/'+x)]) hash.update(p).update(read('docs/'+p));
 hash.update(text('pwa/sw.js'));
 assert(text('docs/sw.js').includes(hash.digest('hex').slice(0,16)));
 assert(!text('docs/sw.js').includes('__BUILD_HASH__'));
 execFileSync(process.execPath,['--check','docs/sw.js']);
 execFileSync(process.execPath,['--check','docs/pwa.js']);
});
function harness(){
 const listeners = new Map(), entries = new Map(), requests=[];
 const nameList = new Set(['unrelated-cache','xiaogit-pwa:'+scope+':old','xiaogit-pwa:https://example.github.io/other/:old']);
 let claimed=false, waiting=false, activeCache;
 const self={registration:{scope},location:{origin:'https://example.github.io'},addEventListener:(k,v)=>listeners.set(k,v),clients:{claim:async()=>{claimed=true}},skipWaiting:async()=>{waiting=true}};
 const caches={
  open:async name=>{activeCache=name;nameList.add(name);return {
   addAll:async list=> {for(const request of list){requests.push(request);entries.set(request.url,'cached:'+request.url)}},
   match:async url=>entries.get(url),
  }},
  keys:async()=>[...nameList],
  delete:async name=>nameList.delete(name),
 };
 const fetch=async req=>'network:'+req.url;
 vm.runInNewContext(text('docs/sw.js'),{self,caches,URL,Request,fetch});
 const dispatch=async (type,detail={})=>{let result;listeners.get(type)({...detail,waitUntil:p=>result=p,respondWith:p=>result=p});return result};
 const request=(url,opts={})=>({url:new URL(url,scope).href,method:'GET',headers:new Headers(),mode:'cors',...opts});
 return {dispatch,request,entries,requests,nameList,get activeCache(){return activeCache},get claimed(){return claimed},get waiting(){return waiting}};
}
test('install caches exactly the application shell; activation removes only this scope’s previous versions',async()=>{
 const h=harness();
 await h.dispatch('install');
 assert.equal(h.requests.length,assets.length);
 assert.deepEqual(h.requests.map(r=>r.url).sort(),assets.map(p=>new URL(p,scope).href).sort());
 assert(h.requests.every(r=>r.credentials==='omit'&&r.cache==='reload'));
 assert(!h.waiting);
 await h.dispatch('activate');
 assert(h.claimed);
 assert(h.nameList.has('unrelated-cache'));
 assert(h.nameList.has('xiaogit-pwa:https://example.github.io/other/:old'));
 assert(!h.nameList.has('xiaogit-pwa:'+scope+':old'));
 assert(h.nameList.has(h.activeCache));
});
test('offline application shell is served and sensitive/dynamic requests bypass worker',async()=>{
 const h=harness(); await h.dispatch('install');
 assert.equal(await h.dispatch('fetch',{request:h.request('./',{mode:'navigate'})}),'cached:'+scope+'index.html');
 assert.equal(await h.dispatch('fetch',{request:h.request('index.html',{mode:'navigate'})}),'cached:'+scope+'index.html');
 assert.equal(await h.dispatch('fetch',{request:h.request('icons/icon-192.png')}),'cached:'+scope+'icons/icon-192.png');
 assert.equal(await h.dispatch('fetch',{request:h.request('manifest-v2.webmanifest')}),'cached:'+scope+'manifest-v2.webmanifest');
 for(const request of [
  h.request('https://api.github.com/search/repositories?q=private'),
  h.request('https://api.deepseek.com/chat/completions',{method:'POST'}),
  h.request('index.html?secret=private',{mode:'navigate'}),
  h.request('pwa.js',{headers:new Headers({Authorization:'Bearer test'})}),
  h.request('pwa.js',{headers:new Headers({Range:'bytes=0-10'})}),
  h.request('pwa.js',{method:'POST'}),
  h.request('/other/index.html',{mode:'navigate'}),
  h.request('search?q=private'),
 ]) assert.equal(await h.dispatch('fetch',{request}),undefined,request.url);
 h.entries.delete(scope+'pwa.js');
 assert.equal(await h.dispatch('fetch',{request:h.request('pwa.js')}),'network:'+scope+'pwa.js');
});
test('worker activates update only on explicit request',async()=>{
 const h=harness(); await h.dispatch('install');
 assert(!h.waiting);
 await h.dispatch('message',{data:'unknown'});
 assert(!h.waiting);
 await h.dispatch('message',{data:'SKIP_WAITING'});
 assert(h.waiting);
});
test('install and update buttons progressively enhance the existing page', async()=>{
 const makeNode=()=>({hidden:true,disabled:false,textContent:'',listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});
 const install=makeNode(), status=makeNode(), update=makeNode(), events={}, swEvents={};
 let resolveReady, prompted=0,reloaded=0,posted;
 const registration={waiting:{postMessage:m=>posted=m},addEventListener(){},update:async()=>{}};
 const serviceWorker={controller:{},addEventListener:(t,fn)=>swEvents[t]=fn,register:async(path,options)=>{
  assert.equal(path,'./sw.js'); assert.equal(options.scope,'./'); return registration;
 }};
 const navigator={onLine:true,serviceWorker,userAgent:'Android'};
 const window={isSecureContext:true,addEventListener:(t,fn)=>events[t]=fn};
 vm.runInNewContext(text('docs/pwa.js'),{
  document:{querySelector:s=>({'#pwaInstall':install,'#pwaStatus':status,'#pwaUpdate':update})[s]},
  navigator, window, matchMedia:()=>({matches:false,addEventListener(){}}),
  addEventListener:(t,fn)=>events[t]=fn, location:{protocol:'https:',reload:()=>reloaded++},
  alert:()=>{},console
 });
 await Promise.resolve();
 assert.equal(install.hidden,false);
 assert.equal(update.hidden,false);
 assert.equal(status.hidden,true);
 let prevented=false;
 events.beforeinstallprompt({preventDefault(){prevented=true},prompt:async()=>prompted++,userChoice:Promise.resolve({outcome:'accepted'})});
 assert(prevented);
 await install.listeners.click();
 assert.equal(prompted,1);
 events.appinstalled();
 assert(install.hidden);
 navigator.onLine=false;events.offline();assert(!status.hidden);
 update.listeners.click();
 assert.equal(posted,'SKIP_WAITING');
 swEvents.controllerchange();assert.equal(reloaded,1);
});

test('the Pages release clearly identifies itself as an unofficial derivative', () => {
  const html = text('docs/index.html');
  assert.match(html, /class="pwa-unofficial">非官方 PWA/);
  assert.match(html, /这是非官方小Git书 PWA 独立分支，由 huasaika 维护/);
  assert.match(html, /本版本不是原作者的官方发布，也不代表原作者/);
  assert.match(text('README.md'), /非官方 PWA 独立分支/);
  assert.doesNotMatch(text('workbuddy/skills/xiaogit/xiaogit.html'), /class="pwa-unofficial"/);
});
