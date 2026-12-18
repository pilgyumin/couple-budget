// 앱 화면(정적 파일)만 캐시한다. 가계부 데이터는 Firebase가 기기에 따로 저장한다.
const CACHE = 'couple-budget-v3';
// 서비스 워커가 있는 폴더 기준 경로 (루트든 /저장소이름/ 이든 동작)
const ROOT = new URL('./', self.location).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([ROOT, ROOT + 'manifest.webmanifest', ROOT + 'icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // 화면: 네트워크 우선 → 실패하면 캐시 (항상 최신 버전, 오프라인에서도 열림)
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(ROOT, copy));
        return res;
      }).catch(() => caches.match(ROOT)),
    );
    return;
  }
  // 빌드 파일(이름에 해시 포함): 캐시 우선
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});
