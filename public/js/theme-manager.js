(function () {
    "use strict";

    const THEME_KEY = "winBusinessTheme";
    const VALID_THEMES = ["dark", "light", "system"];
    const LIGHT_STYLE_ID = "win-shared-light-theme";

    function getSavedTheme() {
        try {
            const saved = localStorage.getItem(THEME_KEY);
            return VALID_THEMES.includes(saved) ? saved : "dark";
        } catch (error) {
            console.warn("WIN theme preference could not be read:", error);
            return "dark";
        }
    }

    function prefersLightMode() {
        return !!(window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: light)").matches);
    }

    function isLightTheme(theme) {
        return theme === "light" ||
            (theme === "system" && prefersLightMode());
    }

    function installLightStyles() {
        if (document.getElementById(LIGHT_STYLE_ID)) return;

        const style = document.createElement("style");
        style.id = LIGHT_STYLE_ID;
        style.textContent = `
            body.light-mode {
                background-color: #f5f7fa !important;
                color: #17212b !important;
                color-scheme: light;
            }

            body.light-mode .bg-background {
                background-color: #f5f7fa !important;
            }

            body.light-mode .bg-surface {
                background-color: #ffffff !important;
            }

            body.light-mode .bg-surface-elevated {
                background-color: #f1f5f9 !important;
            }

            body.light-mode .bg-surface-inactive {
                background-color: #edf1f5 !important;
            }

            body.light-mode .text-on-background,
            body.light-mode .text-on-surface {
                color: #17212b !important;
            }

            body.light-mode .text-on-surface-muted {
                color: #64748b !important;
            }

            body.light-mode .text-on-surface-subtle {
                color: #64748b !important;
            }

            body.light-mode .border-outline {
                border-color: #cbd5e1 !important;
            }

            body.light-mode .border-outline-subtle {
                border-color: #e2e8f0 !important;
            }

            body.light-mode .divide-outline-subtle > :not([hidden]) ~ :not([hidden]) {
                border-color: #e2e8f0 !important;
            }

            body.light-mode input,
            body.light-mode select,
            body.light-mode textarea {
                color-scheme: light;
            }

            body.light-mode input::placeholder,
            body.light-mode textarea::placeholder {
                color: #94a3b8;
            }
        `;

        (document.head || document.documentElement).appendChild(style);
    }

    function applyTheme(theme) {
        const selectedTheme = VALID_THEMES.includes(theme) ? theme : "dark";
        const useLight = isLightTheme(selectedTheme);

        document.documentElement.dataset.theme = selectedTheme;
        document.documentElement.classList.toggle("dark", !useLight);
        document.documentElement.classList.toggle("light-mode", useLight);

        if (useLight) {
            installLightStyles();
        }

        function updatePage() {
            if (!document.body) return;

            document.body.classList.toggle("light-mode", useLight);
            document.body.classList.toggle("dark-mode", !useLight);

            document.querySelectorAll(".win-dashboard").forEach(element => {
                element.classList.toggle("light-mode", useLight);
                element.classList.toggle("dark-mode", !useLight);
            });
        }

        if (document.body) {
            updatePage();
        } else {
            document.addEventListener("DOMContentLoaded", updatePage, {
                once: true
            });
        }

        return useLight;
    }

    function setTheme(theme) {
        const selectedTheme = VALID_THEMES.includes(theme) ? theme : "dark";

        try {
            localStorage.setItem(THEME_KEY, selectedTheme);
        } catch (error) {
            console.warn("WIN theme preference could not be saved:", error);
        }

        applyTheme(selectedTheme);
        return selectedTheme;
    }

    window.WINTheme = {
        get: getSavedTheme,
        apply: applyTheme,
        set: setTheme,
        isLight: isLightTheme
    };

    applyTheme(getSavedTheme());

    window.addEventListener("storage", function (event) {
        if (event.key === THEME_KEY) {
            applyTheme(getSavedTheme());
        }
    });

    if (window.matchMedia) {
        const systemTheme = window.matchMedia("(prefers-color-scheme: light)");

        systemTheme.addEventListener?.("change", function () {
            if (getSavedTheme() === "system") {
                applyTheme("system");
            }
        });
    }
})();
