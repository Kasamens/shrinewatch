/* The game moved to shrinewatch.com. This replaces the saved offline copy at the old address with nothing, so that the redirect is always seen. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(n => n.startsWith('shrinewatch-')).map(n => caches.delete(n)))).then(() => self.registration.unregister())));
