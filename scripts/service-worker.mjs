import { readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const paths=(await readdir('dist',{recursive:true,withFileTypes:true}))
  .filter(entry=>entry.isFile() && entry.name!=='sw.js')
  .map(entry=>entry.parentPath.replace(/^dist/,'.')+'/'+entry.name)
  .sort()
const digest=createHash('sha256')
for (const path of paths) digest.update(await readFile('dist/'+path))
await writeFile('dist/sw.js',`
const prefix='harborline:'+self.registration.scope+':';
const cacheName=prefix+${JSON.stringify(digest.digest('hex').slice(0,16))};
const paths=${JSON.stringify(paths)};
self.addEventListener('install', event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(paths)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==cacheName)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||!url.href.startsWith(self.registration.scope)) return;
  if(event.request.mode==='navigate'){
    event.respondWith(caches.open(cacheName).then(cache=>cache.match('./index.html'))
      .then(hit=>hit||fetch(event.request)));
    return;
  }
  const path='./'+url.href.slice(self.registration.scope.length);
  if(paths.includes(path)) event.respondWith(caches.open(cacheName).then(cache=>cache.match(path)).then(hit=>hit||fetch(event.request)));
});
`)
