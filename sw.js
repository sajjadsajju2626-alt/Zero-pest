// ZERO PEST Kerala — Service Worker (GitHub Pages & PWA / Android TWA)
// Strategy: Network-First for index.html, core pages, and app assets so
// updates go live immediately when online, falling back to cache offline.

const CACHE_VERSION = "v2";
const CACHE_NAME = `zero-pest-kerala-${CACHE_VERSION}`;

// Use relative paths so this works on both custom domains and GitHub Pages subpaths (/repo-name/)
const CORE_PAGES = ["./", "./index.html"];
const OPTIONAL_ASSETS = [
  "./manifest.json",
  "./manifest.webmanifest",
  "./favicon.ico",
  "./icon.svg",
  "./apple-touch-icon.png",
  "./pwa-192x192.png",
  "./pwa-512x512.png"
];

// Never intercept or cache live backend/API requests
const BYPASS_HOSTS = [
  "firestore.googleapis.com",
  "firebase.googleapis.com",
  "firebaseinstallations.googleapis.com",
  "identitytoolkit.googleapis.com",
  "securetoken.googleapis.com"
];

const STATIC_CACHE_HOSTS = [
  "fonts.googleapis.com",
  "fonts.gstatic.com"
];

function isCorePageRequest(request, url) {
  if (request.mode === "navigate") return true;
  const accept = request.headers.get("accept") || "";
  if (accept.includes("text/html")) return true;
  return (
    url.origin === self.location.origin &&
    (url.pathname === "/" ||
      url.pathname.endsWith("/") ||
      url.pathname.endsWith("/index.html") ||
      url.pathname.endsWith(".html"))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Force fresh network fetch on install so cache v2 never copies a stale HTTP-cached page
      await Promise.allSettled(
        CORE_PAGES.map(async (asset) => {
          const response = await fetch(new Request(asset, { cache: "reload" }));
          if (response && response.ok) {
            await cache.put(asset, response.clone());
          }
        })
      );
      await Promise.allSettled(
        OPTIONAL_ASSETS.map(async (asset) => {
          const response = await fetch(asset);
          if (response && response.ok) {
            await cache.put(asset, response.clone());
          }
        })
      );
    })()
  );
  // Activate the updated service worker immediately
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
      // Take control of all open tabs / PWA windows right away
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function networkFirst(request, cacheKeyFallback) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const freshResponse = await fetch(request, { cache: "no-store" });
    if (freshResponse && freshResponse.ok && freshResponse.type !== "opaque") {
      await cache.put(request, freshResponse.clone());
      if (cacheKeyFallback) {
        await cache.put(cacheKeyFallback, freshResponse.clone());
      }
    }
    return freshResponse;
  } catch (_err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (cacheKeyFallback) {
      const fallback = await cache.match(cacheKeyFallback);
      if (fallback) return fallback;
    }
    const rootFallback = (await cache.match("./index.html")) || (await cache.match("./"));
    if (rootFallback) return rootFallback;
    return new Response("Offline — please reconnect to load the latest ZERO PEST Kerala app.", {
      status: 503,
      statusText: "Offline",
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const networkFetch = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === "opaque")) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);
  return cached || networkFetch;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_err) {
    return;
  }

  // Only handle http(s) requests
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Always bypass Firebase / Firestore live endpoints
  if (BYPASS_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) {
    return;
  }

  // Never cache the service worker script itself
  if (url.origin === self.location.origin && url.pathname.endsWith("/sw.js")) {
    return;
  }

  // 1. Network-First for index.html and all core HTML navigations
  if (isCorePageRequest(request, url)) {
    event.respondWith(networkFirst(request, "./index.html"));
    return;
  }

  // 2. Network-First for same-origin code/config/manifest files
  if (
    url.origin === self.location.origin &&
    /\.(?:js|mjs|css|json|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(networkFirst(request));
    return;
  }

  // 3. Stale-While-Revalidate for same-origin images/icons & Google Fonts
  if (url.origin === self.location.origin || STATIC_CACHE_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
