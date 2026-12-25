
"use strict";

(() => {
    if (window.__WIN_SUBSCRIPTION_GUARD__) return;
    window.__WIN_SUBSCRIPTION_GUARD__ = true;

    const EXPIRED_SCREEN = "/subscription-expired.html";
    const SUBSCRIPTION_API = "/api/subscription";
    const CHECK_INTERVAL = 30000;

    let viewOnly = false;
    let statusChecked = false;
    let checkPromise = null;

    // Pages that create, edit, import or record business data.
    const RESTRICTED_PAGES = new Set([
        "/sell.html",
        "/add-product.html",
        "/edit-product.html",
        "/import-products.html",
        "/add-debtor.html",
        "/register-debtor.html",
        "/add-income.html",
        "/add-expense.html",
        "/record-payment.html"
    ]);

    const EXEMPT_PAGES = new Set([
        "/subscription.html",
        "/subscription-expired.html",
        "/upgrade-whatsapp.html",
        "/login.html",
        "/register.html",
        "/confirm-login.html",
        "/password-reset.html",
        "/verify-email.html",
        "/resend-verification.html",
        "/android-welcome.html",
        "/business-details.html",
        "/index.html"
    ]);

    const originalFetch = window.fetch.bind(window);

    function getCurrentPath() {
        return window.location.pathname.toLowerCase();
    }

    function isExemptPage() {
        return EXEMPT_PAGES.has(getCurrentPath());
    }

    function openExpiredScreen() {
        if (getCurrentPath() === EXPIRED_SCREEN) return;

        const returnTo =
            window.location.pathname +
            window.location.search;

        window.location.assign(
            EXPIRED_SCREEN +
            "?reason=expired&from=" +
            encodeURIComponent(returnTo)
        );
    }

    function isRestrictedPage(url) {
        try {
            const parsed = new URL(url, window.location.origin);

            if (parsed.origin !== window.location.origin) {
                return false;
            }

            return RESTRICTED_PAGES.has(
                parsed.pathname.toLowerCase()
            );
        } catch {
            return false;
        }
    }

    async function checkSubscription() {
        if (checkPromise) return checkPromise;

        checkPromise = (async () => {
            try {
                const response = await originalFetch(
                    SUBSCRIPTION_API,
                    {
                        method: "GET",
                        credentials: "same-origin",
                        headers: {
                            Accept: "application/json"
                        },
                        cache: "no-store"
                    }
                );

                if (!response.ok) return false;

                const result = await response.json();

                if (
                    !result.success ||
                    !result.subscription
                ) {
                    return false;
                }

                const subscription = result.subscription;

                const status = String(
                    subscription.status || ""
                ).toLowerCase();

                viewOnly =
                    status === "expired" ||
                    subscription.is_view_only === true;

                statusChecked = true;

                return true;

            } catch (error) {
                console.warn(
                    "WIN subscription check failed:",
                    error.message
                );

                return false;

            } finally {
                checkPromise = null;
            }
        })();

        return checkPromise;
    }

    async function ensureSubscriptionAccess() {
        if (!statusChecked) {
            await checkSubscription();
        }

        return !viewOnly;
    }

    // Prevent direct access to restricted form pages.
    async function protectCurrentPage() {
        if (isExemptPage()) return;

        if (!RESTRICTED_PAGES.has(getCurrentPath())) {
            return;
        }

        const allowed = await ensureSubscriptionAccess();

        if (!allowed && viewOnly) {
            openExpiredScreen();
        }
    }

    // Intercept links leading to restricted pages.
    document.addEventListener(
        "click",
        async event => {
            const link = event.target.closest("a[href]");

            if (!link) return;

            if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey ||
                link.target === "_blank" ||
                link.hasAttribute("download")
            ) {
                return;
            }

            if (!isRestrictedPage(link.href)) return;

            event.preventDefault();

            const allowed = await ensureSubscriptionAccess();

            if (!allowed && viewOnly) {
                openExpiredScreen();
                return;
            }

            window.location.assign(link.href);
        },
        true
    );

    // Protect form submissions on restricted pages.
    const bypassedForms = new WeakSet();

    document.addEventListener(
        "submit",
        async event => {
            const form = event.target;

            if (!(form instanceof HTMLFormElement)) return;

            if (bypassedForms.has(form)) {
                bypassedForms.delete(form);
                return;
            }

            if (isExemptPage()) return;

            const currentPage = getCurrentPath();

            const formAction =
                form.getAttribute("action") ||
                window.location.href;

            const restricted =
                RESTRICTED_PAGES.has(currentPage) ||
                isRestrictedPage(formAction);

            if (!restricted) return;

            event.preventDefault();
            event.stopImmediatePropagation();

            const allowed = await ensureSubscriptionAccess();

            if (!allowed && viewOnly) {
                openExpiredScreen();
                return;
            }

            bypassedForms.add(form);

            if (typeof form.requestSubmit === "function") {
                const submitter = event.submitter;

                if (
                    submitter &&
                    submitter.form === form
                ) {
                    form.requestSubmit(submitter);
                } else {
                    form.requestSubmit();
                }
            } else {
                bypassedForms.delete(form);
                form.submit();
            }
        },
        true
    );

    // Detect backend subscription restrictions.
    window.fetch = async (...args) => {
        const response = await originalFetch(...args);

        if (response.status === 403) {
            try {
                const data = await response.clone().json();

                if (
                    data.code === "SUBSCRIPTION_EXPIRED" ||
                    data.view_only === true
                ) {
                    viewOnly = true;
                    statusChecked = true;

                    openExpiredScreen();
                }
            } catch {
                // Ignore non-JSON responses.
            }
        }

        return response;
    };

    async function start() {
        if (isExemptPage()) return;

        await checkSubscription();

        if (viewOnly) {
            protectCurrentPage();
        }

        window.setInterval(async () => {
            await checkSubscription();

            if (viewOnly) {
                protectCurrentPage();
            }
        }, CHECK_INTERVAL);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            start,
            { once: true }
        );
    } else {
        start();
    }
})();
