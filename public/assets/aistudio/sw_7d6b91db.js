const CACHE_NAME = 'ghostecksoft-bot-v1';

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Biarkan fetch berjalan normal (online), jika offline tampilkan pesan
  e.respondWith(
    fetch(e.request).catch(() => new Response('Anda sedang offline', { status: 503 }))
  );
});