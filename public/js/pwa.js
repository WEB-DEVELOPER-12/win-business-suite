"use strict";

// WIN Business Suite PWA Registration
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/service-worker.js", {
        scope: "/"
    }).then((registration) => {
        console.info("WIN PWA service worker registered:", registration.scope);
    }).catch((error) => {
        console.error("WIN PWA service worker registration failed:", error);
    });
}