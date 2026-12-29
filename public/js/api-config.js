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

// WIN_ANDROID_BACK_BUTTON_HANDLER
if (
    isNativeAndroid() &&
    typeof window.Capacitor.registerPlugin === "function" &&
    window.Capacitor.getPlatform() === "android"
) {
    const App = window.Capacitor.registerPlugin("App");

    App.addListener("backButton", ({ canGoBack }) => {
        const currentPath = window.location.pathname;

        const rootPaths = new Set([
            "/",
            "/index.html",
            "/dashboard.html",
            "/login.html",
            "/android-welcome.html"
        ]);

        if (canGoBack && window.history.length > 1) {
            window.history.back();
            return;
        }

        if (currentPath === "/offline.html") {
            window.location.replace("/index.html");
            return;
        }

        if (!rootPaths.has(currentPath)) {
            window.location.replace("/dashboard.html");
            return;
        }

        App.exitApp().catch(error => {
            console.error("Unable to exit WIN Business Suite:", error);
        });
    }).catch(error => {
        console.error("Unable to register Android Back button:", error);
    });
}
})();