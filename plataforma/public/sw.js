// Service worker mínimo: deixa o app instalável e abre a última versão das telas mesmo com sinal fraco.
// Dados (Supabase e API) nunca passam pelo cache. O modo sem sinal das entregas chega na Etapa 6.
const CACHE = 'orkestria-telas-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Telas: tenta a rede primeiro; sem rede, usa a cópia guardada.
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok && (req.mode === 'navigate' || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icone'))) {
        const copia = res.clone();
        caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? '/' : req, copia));
      }
      return res;
    }).catch(() => caches.match(req.mode === 'navigate' ? '/' : req).then(r => r || Response.error()))
  );
});
