/**
 * Service Worker خفيف وآمن — مختبر البطل أناناس (V9-E)
 * - استراتيجية Network-First لملفات الموقع (HTML / JS / CSS / JSON) حتى تصل التحديثات فورًا دون تعليق الكاش.
 * - تجاهل تام لأي طلب خارجي (وخاصة script.google.com) حتى لا يتدخل في مزامنة Google Sheets أبدًا.
 */
const CACHE_NAME = 'ananas-lab-v9e2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest?v=9e',
  './css/styles.css?v=9e',
  './js/app.js?v=9e',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/images/anas_ready.webp',
  './assets/fonts/noto-naskh-arabic.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Only handle same-origin GET requests; completely ignore POST and external origins (e.g. script.google.com)
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.hostname.includes('script.google.com') || url.hostname.includes('googleusercontent.com')) return;

  const isAppAsset =
    req.mode === 'navigate' ||
    /\.(html|js|css|json|webmanifest)(\?|$)/i.test(url.pathname) ||
    url.pathname.endsWith('/');

  if (isAppAsset) {
    // Network-First: always fetch latest version, fall back to cache only if offline
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Static media (audio/images/icons): Cache-First after first load so lessons feel snappy offline
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
