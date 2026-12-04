// GLOBAL WATCH 서비스 워커: 화면 파일은 네트워크 우선(오프라인이면 캐시), /api는 네트워크 우선(실패 시 마지막 응답)
const VER = 'gw-v4.0.0';
const SHELL = ['/', '/index.html', '/app.css', '/app.js', '/i18n.js', '/i18n-v3.js', '/i18n-v4.js', '/countries-110m.json', '/icon.svg', '/manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(VER).then(x => x.put(req, c)); } return r; }).catch(() => caches.match(req).then(r => r || Response.json({ error: 'offline' }, { status: 503 }))));
    return;
  }
  const lib = /cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(url.host);
  if (url.origin !== location.origin && !lib) return;
  // 같은 출처(화면 파일): 네트워크 우선 → 새 배포가 바로 보이고, 오프라인이면 캐시
  // 외부 라이브러리(d3·폰트): 캐시 우선
  e.respondWith(caches.open(VER).then(async c => {
    if (lib) { const hit = await c.match(req); if (hit) return hit; }
    try { const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }
    catch (_) { return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? c.match('/index.html') : Response.error()); }
  }));
});
