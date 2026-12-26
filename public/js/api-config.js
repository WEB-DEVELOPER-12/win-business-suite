"use strict";

(function () {
    const API_ORIGIN = "https://win-business-suite.hostless.app";
    const originalFetch = window.fetch.bind(window);

    function isNativeAndroid() {
        return Boolean(
            window.Capacitor &&
            typeof window.Capacitor.isNativePlatform === "function" &&
            window.Capacitor.isNativePlatform()
        );
    }

    window.fetch = function (input, init) {
        if (!isNativeAndroid()) {
            return originalFetch(input, init);
        }

        const sourceUrl = input instanceof Request ? input.url : String(input);

        let parsedUrl;

        try {
            parsedUrl = new URL(sourceUrl, window.location.href);
        } catch {
            return originalFetch(input, init);
        }

        if (!parsedUrl.pathname.startsWith("/api/")) {
            return originalFetch(input, init);
        }

        const targetUrl = new URL(
            parsedUrl.pathname + parsedUrl.search,
            API_ORIGIN
        ).href;

        const requestInput = input instanceof Request
            ? new Request(targetUrl, input)
            : targetUrl;

        return originalFetch(requestInput, {
            ...(init || {}),
            credentials: "include"
        });
    };
})();