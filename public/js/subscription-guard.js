
"use strict";

(() => {
    if (window.__WIN_SUBSCRIPTION_GUARD__) return;
    window.__WIN_SUBSCRIPTION_GUARD__ = true;

    const UPGRADE_URL = "/upgrade.html";
    const CHECK_INTERVAL = 30000;

    let viewOnly = false;
    let modalOpen = false;

    function openUpgrade() {
        window.location.href = UPGRADE_URL;
    }

    function createBanner() {
        if (document.getElementById("win-view-only-banner")) return;

        const banner = document.createElement("div");
        banner.id = "win-view-only-banner";

        banner.innerHTML = `
            <span>View only — recording is disabled</span>
            <button type="button" id="win-view-only-upgrade">
                Upgrade
            </button>
        `;

        document.body.prepend(banner);

        document.getElementById("win-view-only-upgrade")
            .addEventListener("click", openUpgrade);
    }

    function openRecordingModal() {
        if (!viewOnly || modalOpen) return;

        modalOpen = true;

        let modal = document.getElementById("win-recording-disabled-modal");

        if (!modal) {
            modal = document.createElement("div");
            modal.id = "win-recording-disabled-modal";

            modal.innerHTML = `
                <div class="win-recording-modal-card" role="dialog"
                     aria-modal="true"
                     aria-labelledby="win-recording-modal-title">

                    <div class="win-recording-lock" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="34" height="34"
                             fill="none" stroke="currentColor"
                             stroke-width="1.8" stroke-linecap="round"
                             stroke-linejoin="round">
                            <rect x="4" y="10" width="16" height="11" rx="2"/>
                            <path d="M8 10V7a4 4 0 0 1 8 0v3"/>
                            <path d="M12 14v3"/>
                        </svg>
                    </div>

                    <h2 id="win-recording-modal-title">
                        Recording Disabled
                    </h2>

                    <p>
                        You're in view-only mode. Upgrade to start recording
                        new entries.
                    </p>

                    <button type="button" id="win-recording-upgrade">
                        Upgrade to Pro
                    </button>

                    <button type="button" id="win-recording-back">
                        Go back
                    </button>
                </div>
            `;

            document.body.appendChild(modal);

            document.getElementById("win-recording-upgrade")
                .addEventListener("click", openUpgrade);

            document.getElementById("win-recording-back")
                .addEventListener("click", closeRecordingModal);

            modal.addEventListener("click", event => {
                if (event.target === modal) {
                    closeRecordingModal();
                }
            });
        }

        modal.style.display = "flex";
    }

    function closeRecordingModal() {
        const modal = document.getElementById(
            "win-recording-disabled-modal"
        );

        if (modal) modal.style.display = "none";
        modalOpen = false;
    }

    function addStyles() {
        if (document.getElementById("win-subscription-guard-styles")) return;

        const style = document.createElement("style");
        style.id = "win-subscription-guard-styles";

        style.textContent = `
            #win-view-only-banner {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                z-index: 99998;
                min-height: 48px;
                box-sizing: border-box;
                padding: 8px 18px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
                background: #101c35;
                color: #ffffff;
                border-bottom: 1px solid #263c61;
                font-family: inherit;
                font-size: 14px;
                font-weight: 600;
            }

            #win-view-only-banner button {
                border: 0;
                border-radius: 7px;
                padding: 8px 16px;
                background: #16a8e8;
                color: #ffffff;
                font: inherit;
                font-weight: 700;
                cursor: pointer;
                white-space: nowrap;
            }

            #win-view-only-banner button:hover {
                background: #078dca;
            }

            body.win-view-only-active {
                padding-top: 56px !important;
            }

            #win-recording-disabled-modal {
                position: fixed;
                inset: 0;
                z-index: 99999;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 20px;
                box-sizing: border-box;
                background: rgba(5, 12, 25, 0.78);
                backdrop-filter: blur(5px);
                font-family: inherit;
            }

            .win-recording-modal-card {
                width: 100%;
                max-width: 420px;
                padding: 30px 24px;
                box-sizing: border-box;
                text-align: center;
                color: #ffffff;
                background: #111d35;
                border: 1px solid #294568;
                border-radius: 16px;
                box-shadow: 0 20px 70px rgba(0, 0, 0, 0.4);
            }

            .win-recording-lock {
                width: 66px;
                height: 66px;
                margin: 0 auto 18px;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #35b8f2;
                background: rgba(22, 168, 232, 0.12);
                border: 1px solid rgba(53, 184, 242, 0.3);
                border-radius: 50%;
            }

            .win-recording-modal-card h2 {
                margin: 0 0 12px;
                font-size: 23px;
                font-weight: 700;
            }

            .win-recording-modal-card p {
                margin: 0 0 24px;
                color: #c4cede;
                font-size: 14px;
                line-height: 1.6;
            }

            #win-recording-upgrade {
                width: 100%;
                min-height: 45px;
                border: 0;
                border-radius: 8px;
                background: #16a8e8;
                color: #ffffff;
                font: inherit;
                font-weight: 700;
                cursor: pointer;
            }

            #win-recording-back {
                display: block;
                margin: 15px auto 0;
                padding: 7px 14px;
                border: 0;
                background: transparent;
                color: #c4cede;
                font: inherit;
                cursor: pointer;
            }

            @media (max-width: 480px) {
                #win-view-only-banner {
                    padding: 8px 10px;
                    font-size: 12px;
                }

                #win-view-only-banner button {
                    padding: 8px 12px;
                    font-size: 12px;
                }

                .win-recording-modal-card {
                    padding: 26px 20px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function setViewOnly(enabled) {
        viewOnly = Boolean(enabled);

        if (viewOnly) {
            addStyles();
            createBanner();
            document.body.classList.add("win-view-only-active");
        } else {
            const banner = document.getElementById("win-view-only-banner");
            const modal = document.getElementById(
                "win-recording-disabled-modal"
            );

            if (banner) banner.remove();
            if (modal) modal.remove();

            document.body.classList.remove("win-view-only-active");
            modalOpen = false;
        }
    }

    async function checkSubscription() {
        try {
            const response = await originalFetch("/api/subscription", {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            });

            if (!response.ok) return;

            const result = await response.json();

            if (!result.success || !result.subscription) return;

            const status = String(result.subscription.status || "")
                .toLowerCase();

            setViewOnly(status === "expired");
        } catch (error) {
            console.warn(
                "WIN subscription status could not be checked:",
                error.message
            );
        }
    }

    const originalFetch = window.fetch.bind(window);

    window.fetch = async (...args) => {
        const response = await originalFetch(...args);

        if (response.status === 403) {
            try {
                const data = await response.clone().json();

                if (
                    data.code === "SUBSCRIPTION_EXPIRED" ||
                    data.view_only === true
                ) {
                    setViewOnly(true);
                    openRecordingModal();
                }
            } catch (error) {
                // Ignore non-JSON responses.
            }
        }

        return response;
    };

    function start() {
        checkSubscription();
        window.setInterval(checkSubscription, CHECK_INTERVAL);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
        start();
    }
})();
