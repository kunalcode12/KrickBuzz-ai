/*
 * The service worker runs beside the page, and even while the app is closed. It opens the app with
 * the last saved scorecard when there is no connection, and it shows an alert when a wicket falls.
 *
 * The page registers it as /sw.js?build=<id>. A new version of the site therefore gets a service
 * worker of its own, with its own copy of the files, and the old copy is thrown away.
 */

const BUILD = new URL(self.location.href).searchParams.get('build');
const FILES = `files-${BUILD}`;
const PAGES = `pages-${BUILD}`;
/** The page saves the live match in here as well (see offline-copy.ts). */
const MATCHES = 'matches';
const MATCHES_KEPT = 15;

const OFFLINE_PAGE = '/offline';
const ALWAYS_SAVED = ['/', '/scorecard', OFFLINE_PAGE];
const MATCH_DATA = /^\/api\/matches(\/[\w-]+)?$/;
/** Scripts, styles and fonts, and the pictures that belong to the site. */
const SITE_FILES = /^\/(_next\/static|icons|teams|players|avatars)\//;

/** If there is a saved copy, a network slower than this counts as no network. */
const PATIENCE_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(saveMainPages().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(deleteOldCaches().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const { origin, pathname } = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith(openPage(event));
  } else if (origin === self.location.origin && SITE_FILES.test(pathname)) {
    event.respondWith(openFile(request));
  } else if (MATCH_DATA.test(pathname)) {
    event.respondWith(freshOrSaved(event, MATCHES));
  }
});

self.addEventListener('push', (event) => {
  const { title, body, tag, url } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      // A newer wicket replaces the older one instead of piling up, but still makes a sound.
      tag,
      renotify: true,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openApp(event.notification.data.url));
});

async function openApp(url) {
  const [tab] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!tab) return self.clients.openWindow(url);
  await tab.focus();
  return tab.navigate(url).catch(() => self.clients.openWindow(url));
}

/** Saves the main pages, and every script, style and font they mention. */
async function saveMainPages() {
  const [pages, files] = await Promise.all([caches.open(PAGES), caches.open(FILES)]);
  const mentioned = new Set();
  await Promise.all(
    ALWAYS_SAVED.map(async (path) => {
      const response = await fetch(path, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`${path} answered with ${response.status}`);
      await pages.put(path, response.clone());
      const html = await response.text();
      for (const [file] of html.matchAll(/\/_next\/static\/[\w./~-]+\.(js|css|woff2)/g)) {
        mentioned.add(file);
      }
    }),
  );
  await files.addAll([...mentioned]);
}

async function deleteOldCaches() {
  const names = await caches.keys();
  const old = names.filter((name) => ![FILES, PAGES, MATCHES].includes(name));
  await Promise.all(old.map((name) => caches.delete(name)));
}

/** Every version of the site has its own copies, so a saved file is never out of date. */
async function openFile(request) {
  const saved = await caches.match(request, { ignoreSearch: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    void caches.open(FILES).then((cache) => cache.put(request, copy));
  }
  return response;
}

async function openPage(event) {
  try {
    return await freshOrSaved(event, PAGES);
  } catch {
    return (await caches.match(OFFLINE_PAGE)) ?? Response.error();
  }
}

/** Asks the network first, and falls back to the copy from last time. */
async function freshOrSaved(event, cacheName) {
  const { request } = event;
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request, { ignoreSearch: true, ignoreVary: true });

  const fresh = fetch(request).then((response) => {
    if (response.ok) event.waitUntil(save(cache, cacheName, request, response.clone()));
    return response;
  });
  if (!saved) return fresh;

  // Keeps the download going after the saved copy has been shown, so that next time it is newer.
  event.waitUntil(fresh.catch(() => {}));
  const outOfPatience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, saved));
  const answer = fresh.then(
    (response) => (response.status < 500 ? response : saved),
    () => saved,
  );
  return Promise.race([answer, outOfPatience]);
}

async function save(cache, cacheName, request, response) {
  if (cacheName !== MATCHES) return cache.put(request, response);

  // Tells the page how old this is, if it ever has to be shown.
  const headers = new Headers(response.headers);
  headers.set('x-saved-at', new Date().toISOString());
  await cache.put(request, new Response(await response.blob(), { headers }));
  const oldest = (await cache.keys()).slice(0, -MATCHES_KEPT);
  await Promise.all(oldest.map((key) => cache.delete(key)));
}
