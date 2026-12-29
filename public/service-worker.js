"use strict";

const CACHE_NAME = "win-static-v2";

const STATIC_FILES = [
    "/css/style.css",
    "/images/icons/icon-192.png",
    "/images/icons/icon-512.png",
    "/offline.html"
];

self.addEventListener("install", (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(STATIC_FILES);
        await self.skipWaiting();
    })());
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const cacheNames = await caches.keys();

        await Promise.all(
            cacheNames
                .filter((name) =>
                    name.startsWith("win-static-") && name !== CACHE_NAME
                )
                .map((name) => caches.delete(name))
        );

        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (event) => {
    const request = event.request;

    if (request.method !== "GET") return;

    const url = new URL(request.url);

    if (url.origin !== self.location.origin) return;

    // Only page navigations receive the offline fallback.
    // API calls and all non-GET requests remain untouched.
    if (request.mode === "navigate") {
        event.respondWith((async () => {
            try {
                return await fetch(request);
            } catch (error) {
                const cache = await caches.open(CACHE_NAME);
                const offlinePage = await cache.match("/offline.html");

                if (!offlinePage) {
                    return new Response(
                        "No internet connection. Please reconnect and try again.",
                        {
                            status: 503,
                            headers: {
                                "Content-Type": "text/plain; charset=utf-8"
                            }
                        }
                    );
                }

                if (url.pathname === "/offline.html") {
                    return offlinePage;
                }

                const fallbackUrl = new URL(
                    "/offline.html",
                    self.location.origin
                );

                fallbackUrl.searchParams.set(
                    "returnTo",
                    url.pathname + url.search
                );

                return Response.redirect(fallbackUrl.href, 302);
            }
        })());

        return;
    }

    // Cache only the approved static assets.
    if (url.search || !STATIC_FILES.includes(url.pathname)) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedResponse = await cache.match(request);

        if (cachedResponse) return cachedResponse;

        const networkResponse = await fetch(request);

        if (networkResponse.ok) {
            await cache.put(request, networkResponse.clone());
        }

        return networkResponse;
    })());
});