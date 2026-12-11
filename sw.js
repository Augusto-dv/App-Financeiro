/* Service Worker — Finanças do Casal
   Guarda o app (HTML + biblioteca do Supabase) para abrir offline.
   As chamadas ao Supabase (dados e tempo real) nunca passam pelo cache. */
const CACHE = 'financas-casal-v1';
const SUPABASE_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
const SHELL = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL);
    try { await c.add(new Request(SUPABASE_LIB, { mode: 'cors' })); } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Nunca interceptar a API do Supabase
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('supabase.in')) return;

  // Páginas: rede primeiro (pega atualizações), cache se offline
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        const c = await caches.open(CACHE);
        c.put('./index.html', res.clone());
        return res;
      } catch (_) {
        return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // Arquivos do app e biblioteca: cache primeiro, atualiza em segundo plano
  if (url.origin === self.location.origin || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith((async () => {
      const cached = await caches.match(req);
      const net = fetch(req).then(async (res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const c = await caches.open(CACHE);
          c.put(req, res.clone());
        }
        return res;
      }).catch(() => null);
      return cached || (await net) || Response.error();
    })());
  }
});
