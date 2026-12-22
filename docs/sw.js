const CACHE='giotd-v0.3.0';
const FILES=['./','./index.html','./style.css?v=0.3.0','./app.js?v=0.3.0','./core.js?v=0.3.0','./serial.js?v=0.3.0','./i18n.js?v=0.3.0','./catalog.json','./manifest.webmanifest','./assets/icon-192.png','./assets/icon-512.png','./presentation.html'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('giotd-v')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const req=event.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
// An update check must never show an old cached version as current.
if(u.pathname===new URL('./version.json',self.registration.scope).pathname)return;
event.respondWith((async()=>{const cache=await caches.open(CACHE);const versioned=u.search==='?v=0.3.0'&&FILES.some(file=>new URL(file,self.registration.scope).href===u.href);if(versioned){const cached=await cache.match(req);if(cached)return cached}try{const hit=await fetch(req);if(hit.ok&&FILES.some(file=>new URL(file,self.registration.scope).href===u.href))await cache.put(req,hit.clone());return hit}catch{const cached=await cache.match(req);if(cached)return cached;if(req.mode==='navigate'&&u.pathname===new URL('./',self.registration.scope).pathname)return cache.match('./index.html');return Response.error()}})())});
