const CACHE_NAME = 'ghostecksoft-bot-v1';

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/') || /\.(mp4|mp3|webm|ogg|wav)$/i.test(url.pathname)) return;
  if (req.mode !== 'navigate') return;
  e.respondWith(
    fetch(req).catch(() => new Response('Anda sedang offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))
  );
});