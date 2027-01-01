"use strict";

const scope = self.registration.scope;

const url = file => new URL(file, scope).href;

const prefix = "superior-finance:" + scope + ":";

const cacheName = prefix + "v9.0-p10";

const publicFiles = [
    "demo.html",
    "assignment.html",
    "offline.html",
    "manifest.webmanifest",
    "pwa-icons/icon-192.png",
    "pwa-icons/icon-512.png"
].map(url);

const navigations = [
    url("./"),
    url("index.html"),
    url("demo.html"),
    url("assignment.html"),
    url("offline.html")
];

self.addEventListener("install", event => {

    event.waitUntil((async () => {

        const cache = await caches.open(cacheName);

        await cache.addAll(
            publicFiles.map(file => new Request(file, {
                cache: "reload",
                credentials: "omit"
            }))
        );

        await self.skipWaiting();

    })());

});

self.addEventListener("activate", event => {

    event.waitUntil((async () => {

        for (const key of await caches.keys()) {

            if (
                key.startsWith(prefix) &&
                key !== cacheName
            ) {
                await caches.delete(key);
            }

        }

        await self.clients.claim();

    })());

});

self.addEventListener("fetch", event => {

    const request = event.request;

    if (request.method !== "GET") return;

    // Navigation requests only.
    // Never cache private financial records.

    if (
        request.mode === "navigate" &&
        navigations.includes(request.url)
    ) {

        event.respondWith((async () => {

            try {

                return await fetch(request, {
                    cache: "no-store"
                });

            } catch {

                const cache = await caches.open(cacheName);

                const fallback =
                    [url("demo.html"),url("assignment.html")].includes(request.url)
                        ? request.url
                        : url("offline.html");

                return await cache.match(fallback)
                    || Response.error();

            }

        })());

    } else if (
        publicFiles.includes(request.url) &&
        !request.url.endsWith(".html")
    ) {

        event.respondWith((async () => {

            const cache = await caches.open(cacheName);

            return await cache.match(request.url)
                || fetch(request);

        })());

    }

});