// Service worker: the app shell works offline (installed to a phone's home
// screen, opened in a tunnel), the game still needs peers to play.
//
// Network-first for same-origin GETs — a fresh deploy always wins when the
// phone has signal — with the cache as the offline fallback and as the place
// successful responses land. Signaling and game traffic never pass through
// here: they are WebSocket/WebRTC, not fetch.

const CACHE = 'savangadi-shell-v4';

// The first page load finishes before this worker controls it, so a
// network-first cache alone cannot make that first install offline-capable.
// Keep the static runtime graph explicit: there is no build step or asset
// manifest generator in this repository.
const SHELL_ASSETS = [
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './src/app.js',
  './src/invite.js',
  './src/audio.js',
  './src/pointerGestures.js',
  './src/tableGestures.js',
  './src/tableLayout.js',
  './src/i18n.js',
  './src/challenge.js',
  './src/rummy.js',
  './src/rummy-pagat.js',
  './src/client.js',
  './src/verify.js',
  './src/gulamchor.js',
  './src/mendikot.js',
  './src/mongoose.js',
  './src/badamsaat.js',
  './src/host.js',
  './src/protocol.js',
  './src/transport.js',
  './src/history.js',
  './src/cards.js',
  './src/games/index.js',
  './src/games/mongoose-ui.js',
  './src/games/rummy-ui.js',
  './src/games/rummy-pagat-ui.js',
  './src/games/challenge-ui.js',
  './src/games/mendikot-ui.js',
  './src/games/badamSaat-ui.js',
  './src/games/gulamchor-ui.js',
  './vendor/trystero/dist/index.mjs',
  './vendor/@trystero-p2p/torrent/dist/index.mjs',
  './vendor/@trystero-p2p/nostr/dist/index.mjs',
  './vendor/@trystero-p2p/nostr/dist/protocol.mjs',
  './vendor/@trystero-p2p/core/dist/index.mjs',
  './vendor/@trystero-p2p/core/dist/primitives.mjs',
  './vendor/@trystero-p2p/core/dist/relay-manager.mjs',
  './vendor/@trystero-p2p/core/dist/topic-strategy.mjs',
  './vendor/@trystero-p2p/core/dist/action-wire.mjs',
  './vendor/@trystero-p2p/core/dist/authority.mjs',
  './vendor/@trystero-p2p/core/dist/offer-manager.mjs',
  './vendor/@trystero-p2p/core/dist/strategy.mjs',
  './vendor/@trystero-p2p/core/dist/actions.mjs',
  './vendor/@trystero-p2p/core/dist/room.mjs',
  './vendor/@trystero-p2p/core/dist/signal-handler.mjs',
  './vendor/@trystero-p2p/core/dist/peer.mjs',
  './vendor/@trystero-p2p/core/dist/signed-record.mjs',
  './vendor/@trystero-p2p/core/dist/anti-entropy.mjs',
  './vendor/@trystero-p2p/core/dist/crypto.mjs',
  './vendor/@trystero-p2p/core/dist/emitter.mjs',
  './vendor/@trystero-p2p/core/dist/peer-transport.mjs',
  './vendor/@trystero-p2p/core/dist/handshake.mjs',
  './vendor/@trystero-p2p/core/dist/media.mjs',
  './vendor/@trystero-p2p/core/dist/utils.mjs',
  './vendor/@trystero-p2p/core/dist/data-limits.mjs',
  './vendor/@trystero-p2p/core/dist/identity.mjs',
  './vendor/@trystero-p2p/core/dist/state.mjs',
  './vendor/@trystero-p2p/core/dist/identity-idb.mjs',
  './vendor/@trystero-p2p/core/dist/scale/crypto-frame.mjs',
  './vendor/@trystero-p2p/core/dist/scale/data-plane.mjs',
  './vendor/@trystero-p2p/core/dist/scale/descriptors.mjs',
  './vendor/@trystero-p2p/core/dist/scale/index.mjs',
  './vendor/@trystero-p2p/core/dist/scale/topology.mjs',
  './vendor/@trystero-p2p/core/dist/scale/manager.mjs',
  './vendor/@trystero-p2p/core/dist/scale/routing.mjs',
  './vendor/@trystero-p2p/core/dist/scale/seq.mjs',
  './vendor/@noble/secp256k1-index.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL_ASSETS.map((path) => new URL(path, self.registration.scope).href));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Scope-relative: Pages serves under /<repo>/, so '/index.html' would
  // escape the site. self.registration.scope always ends with '/'.
  const scopeUrl = new URL(self.registration.scope);
  const indexUrl = new URL('index.html', scopeUrl).href;
  const indexPath = new URL(indexUrl).pathname;
  if (request.mode === 'navigate') {
    // Only the app shell may replace the offline index. Prototype and other
    // same-origin pages must not poison the navigation fallback.
    const isShellNavigation =
      url.pathname === scopeUrl.pathname ||
      url.pathname === scopeUrl.pathname.slice(0, -1) ||
      url.pathname === indexPath;
    e.respondWith((async () => {
      try {
        const res = await fetch(request);
        if (res.ok && isShellNavigation) {
          const cache = await caches.open(CACHE);
          await cache.put(indexUrl, res.clone());
        }
        return res;
      } catch {
        const cached = await caches.match(indexUrl);
        return cached ?? new Response('Offline', {status: 504, statusText: 'offline'});
      }
    })());
    return;
  }

  e.respondWith(
    (async () => {
      try {
        const res = await fetch(request);
        if (res.ok) {
          const copy = res.clone();
          const cache = await caches.open(CACHE);
          await cache.put(request, copy);
        }
        return res;
      } catch {
        const hit = await caches.match(request, { ignoreSearch: true });
        if (hit) return hit;
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })()
  );
});