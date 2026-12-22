// Leads da Beninha — service worker.
// Cache SOMENTE da casca do app (tela, manifest, ícones).
// Nenhuma resposta da API/banco é guardada: lead nunca fica no cache.
const CACHE = 'leads-beninha-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/maskable-192.png', './icons/maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // API: sempre rede
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});

// Notificação de lead novo. O conteúdo vem sem nome/telefone, só o benefício.
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (_) { data = {}; }
  const title = data.title || 'Novo lead chegou 🐱🎀';
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Abra o Leads da Beninha para ver e chamar.',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: 'novo-lead',
    renotify: true,
    data: { url: data.url || '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const client of list) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        client.navigate(target).catch(() => {});
        return client.focus();
      }
    }
    return clients.openWindow(target);
  }));
});
