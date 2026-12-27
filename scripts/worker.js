const base = self.registration.scope
const prefix = 'alya-money:' + base + ':'
const cacheName = prefix + version
const resources = new Set(files.map((file) => new URL(file, base).href))
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...resources])))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const key = event.request.url === base ? new URL('index.html', base).href : event.request.url
  if (!resources.has(key)) return
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(key)) || fetch(event.request)),
  )
})
