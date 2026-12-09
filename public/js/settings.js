
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const API = {
        profile: "/api/settings/profile",
        password: "/api/settings/password",
        business: "/api/business-settings",
        subscription: "/api/subscription",
        dataStatus: "/api/data-management/status",
        storage: "/api/data-management/storage",
        export: "/api/data-management/export",
        backups: "/api/data-management/backups",
        logout: "/api/auth/logout"
    };

    const $ = id => document.getElementById(id);

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...(options.headers || {})
            }
        });

        const contentType = response.headers.get("content-type") || "";
        let data = {};

        if (contentType.includes("application/json")) {
            data = await response.json();
        } else if (!options.download) {
            data.message = await response.text();
        }

        if (response.status === 401) {
            window.location.href = "/login.html";
            throw new Error("Your session has expired. Please log in again.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(data.message || "The request could not be completed.");
        }

        return { response, data };
    }

    function showMessage(message, type = "info") {
        const element = $("settingsMessage");
        if (!element) return;

        element.textContent = message;
        element.className = `settings-message ${type}`;
        element.hidden = false;
    }

    function showFormMessage(elementId, message, type = "info") {
        const element = $(elementId);
        if (!element) return;

        element.textContent = message;
        element.className = `form-message ${type}`;
        element.hidden = false;
    }

    function clearMessage(elementId) {
        const element = $(elementId);
        if (!element) return;

        element.textContent = "";
        element.hidden = true;
    }

    function getPayload(data, keys) {
        for (const key of keys) {
            if (data && data[key] && typeof data[key] === "object") {
                return data[key];
            }
        }

        return data || {};
    }

    function setValue(id, value) {
        const element = $(id);

        if (element && value !== undefined && value !== null) {
            element.value = value;
        }
    }

    function formatDate(value) {
        if (!value) return "Not available";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Not available";
        }

        return date.toLocaleDateString(undefined, {
            year: "numeric",
            month: "long",
            day: "numeric"
        });
    }

    function formatMoney(value, currency = "KES") {
        const amount = Number(value);

        if (!Number.isFinite(amount)) {
            return "Not available";
        }

        return new Intl.NumberFormat(undefined, {
            style: "currency",
            currency,
            maximumFractionDigits: 2
        }).format(amount);
    }

    // SETTINGS HOME AND SECTION NAVIGATION

    const navigationButtons = document.querySelectorAll(
        "[data-settings-page]"
    );

    const sections = document.querySelectorAll(
        '.settings-section[id^="settings-"]'
    );

    const settingsMain = document.querySelector(".settings-main");

    const settingsPages = [
        {
            id: "profile",
            number: "01",
            title: "My Profile",
            description: "Personal account information and profile details."
        },
        {
            id: "business",
            number: "02",
            title: "Business Information",
            description: "Business name, contact details and business information."
        },
        {
            id: "appearance",
            number: "03",
            title: "Appearance",
            description: "Theme and appearance preferences."
        },
        {
            id: "security",
            number: "04",
            title: "Security & Devices",
            description: "Account security and device information."
        },
        {
            id: "subscription",
            number: "05",
            title: "Subscription & Billing",
            description: "Your WIN subscription, plan and billing information."
        },
        {
            id: "help",
            number: "06",
            title: "Help & Support",
            description: "Support information and WhatsApp support."
        },
        {
            id: "about",
            number: "07",
            title: "About WIN",
            description: "WIN Business Suite information and version details."
        },
        {
            id: "data",
            number: "08",
            title: "Data Management",
            description: "Backup, recovery and data management options."
        }
    ];

    let settingsHome = $("settingsHome");

    if (!settingsHome && settingsMain) {
        settingsHome = document.createElement("section");
        settingsHome.id = "settingsHome";
        settingsHome.className = "settings-home";

        settingsHome.innerHTML = `
            <div class="settings-section-heading">
                <span>ACCOUNT PREFERENCES</span>
                <h2>Settings</h2>
                <p>Choose a section to manage your account and business.</p>
            </div>

            <div class="settings-home-list"></div>
        `;

        const settingsMessage = $("settingsMessage");

        if (settingsMessage) {
            settingsMessage.after(settingsHome);
        } else {
            settingsMain.prepend(settingsHome);
        }
    }

    const settingsHomeList = settingsHome?.querySelector(
        ".settings-home-list"
    );

    if (settingsHomeList) {
        settingsPages.forEach(page => {
            const button = document.createElement("button");

            button.type = "button";
            button.className = "settings-home-item";
            button.dataset.settingsPage = page.id;

            const number = document.createElement("span");
            number.className = "settings-home-number";
            number.textContent = page.number;

            const details = document.createElement("span");
            details.className = "settings-home-details";

            const title = document.createElement("strong");
            title.textContent = page.title;

            const description = document.createElement("small");
            description.textContent = page.description;

            details.append(title, description);

            const arrow = document.createElement("span");
            arrow.className = "settings-home-arrow";
            arrow.textContent = "›";

            button.append(number, details, arrow);

            button.addEventListener("click", () => {
                openSettingsPage(page.id);
            });

            settingsHomeList.appendChild(button);
        });
    }

    function showSettingsHome(updateHistory = true) {
        sections.forEach(section => {
            section.hidden = true;
            section.classList.remove("active");
        });

        if (settingsHome) {
            settingsHome.hidden = false;
        }

        navigationButtons.forEach(button => {
            button.classList.remove("active");
            button.setAttribute("aria-current", "false");
        });

        if (updateHistory) {
            try {
                const url = new URL(window.location.href);
                url.hash = "";
                history.replaceState(null, "", url);
            } catch (error) {
                console.warn("Could not update Settings URL:", error);
            }
        }
    }

    function openSettingsPage(page, updateHistory = true) {
        const target = $(`settings-${page}`);

        if (!target) return;

        if (settingsHome) {
            settingsHome.hidden = true;
        }

        sections.forEach(section => {
            const isTarget = section === target;

            section.hidden = !isTarget;
            section.classList.toggle("active", isTarget);
        });

        navigationButtons.forEach(button => {
            const active = button.dataset.settingsPage === page;

            button.classList.toggle("active", active);
            button.setAttribute("aria-current", active ? "page" : "false");
        });

        let backButton = target.querySelector(
            ".settings-section-back"
        );

        if (!backButton) {
            backButton = document.createElement("button");
            backButton.type = "button";
            backButton.className = "settings-section-back";
            backButton.textContent = "← Back to Settings";

            backButton.addEventListener("click", () => {
                showSettingsHome();
            });

            const heading = target.querySelector(
                ".settings-section-heading"
            );

            if (heading) {
                heading.prepend(backButton);
            } else {
                target.prepend(backButton);
            }
        }

        if (updateHistory) {
            try {
                const url = new URL(window.location.href);
                url.hash = page;
                history.replaceState(null, "", url);
            } catch (error) {
                console.warn("Could not update Settings URL:", error);
            }
        }
    }

    navigationButtons.forEach(button => {
        button.addEventListener("click", () => {
            openSettingsPage(button.dataset.settingsPage);
        });
    });

    const initialPage = window.location.hash.replace("#", "");

    const validPages = settingsPages.map(page => page.id);

    if (validPages.includes(initialPage)) {
        openSettingsPage(initialPage, false);
    } else {
        showSettingsHome(false);
    }

    // PROFILE

    async function loadProfile() {
        try {
            const { data } = await apiRequest(API.profile);
            const profile = getPayload(data, ["profile", "user"]);

            setValue("profileFullName", profile.full_name);
            setValue("profileEmail", profile.email);
            setValue("profilePhone", profile.phone);
            setValue("profileRole", profile.role);

            const displayName = $("profileDisplayName");

            if (displayName) {
                displayName.textContent = profile.full_name || "WIN User";
            }

            const displayRole = $("profileDisplayRole");

            if (displayRole) {
                displayRole.textContent = profile.role || "Business User";
            }

            const avatar = $("profileAvatar");

            if (avatar) {
                const name = String(profile.full_name || "W").trim();
                avatar.textContent = name.charAt(0).toUpperCase();
            }

            const createdAt = $("profileCreatedAt");

            if (createdAt) {
                createdAt.textContent = formatDate(profile.created_at);
            }
        } catch (error) {
            showMessage(
                `Could not load your profile: ${error.message}`,
                "error"
            );
        }
    }

    const profileForm = $("profileForm");

    if (profileForm) {
        profileForm.addEventListener("submit", async event => {
            event.preventDefault();
            clearMessage("settingsMessage");

            const submitButton = profileForm.querySelector(
                'button[type="submit"]'
            );

            if (submitButton) submitButton.disabled = true;

            try {
                const body = {
                    full_name: $("profileFullName")?.value.trim() || "",
                    email: $("profileEmail")?.value.trim() || "",
                    phone: $("profilePhone")?.value.trim() || ""
                };

                const { data } = await apiRequest(API.profile, {
                    method: "PUT",
                    body: JSON.stringify(body)
                });

                showMessage(
                    data.message || "Your profile has been updated.",
                    "success"
                );

                await loadProfile();
            } catch (error) {
                showMessage(error.message, "error");
            } finally {
                if (submitButton) submitButton.disabled = false;
            }
        });
    }

    // BUSINESS INFORMATION

    async function loadBusinessInformation() {
        try {
            const { data } = await apiRequest(API.business);
            const business = getPayload(data, ["business"]);

            setValue("businessName", business.business_name);
            setValue("businessType", business.business_type);
            setValue("businessEmail", business.email);
            setValue("businessPhone", business.phone);
            setValue("businessCountry", business.country);
            setValue("businessCurrency", business.currency);
            setValue("businessAddress", business.address);
            setValue(
                "businessRegistration",
                business.registration_number
            );
        } catch (error) {
            showMessage(
                `Could not load business information: ${error.message}`,
                "error"
            );
        }
    }

    const businessForm = $("businessSettingsForm");

    if (businessForm) {
        businessForm.addEventListener("submit", async event => {
            event.preventDefault();
            clearMessage("settingsMessage");

            const submitButton = businessForm.querySelector(
                'button[type="submit"]'
            );

            if (submitButton) submitButton.disabled = true;

            try {
                const body = {
                    business_name: $("businessName")?.value.trim() || "",
                    business_type: $("businessType")?.value.trim() || "",
                    email: $("businessEmail")?.value.trim() || "",
                    phone: $("businessPhone")?.value.trim() || "",
                    country: $("businessCountry")?.value.trim() || "",
                    currency: $("businessCurrency")?.value.trim() || "",
                    address: $("businessAddress")?.value.trim() || "",
                    registration_number:
                        $("businessRegistration")?.value.trim() || ""
                };

                const { data } = await apiRequest(API.business, {
                    method: "PUT",
                    body: JSON.stringify(body)
                });

                showMessage(
                    data.message || "Business information has been updated.",
                    "success"
                );

                await loadBusinessInformation();
            } catch (error) {
                showMessage(error.message, "error");
            } finally {
                if (submitButton) submitButton.disabled = false;
            }
        });
    }

    // APPEARANCE

    const THEME_KEY = "winBusinessTheme";

    function applyTheme(theme) {
        const selectedTheme = ["dark", "light", "system"].includes(theme)
            ? theme
            : "dark";

        const prefersLight = window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: light)").matches;

        const useLight = selectedTheme === "light" ||
            (selectedTheme === "system" && prefersLight);

        document.body.classList.toggle("light-mode", useLight);
        document.documentElement.dataset.theme = selectedTheme;

        const radio = document.querySelector(
            `input[name="theme"][value="${selectedTheme}"]`
        );

        if (radio) radio.checked = true;
    }

    let savedTheme = "dark";

    try {
        savedTheme = localStorage.getItem(THEME_KEY) || "dark";
    } catch (error) {
        console.warn("Theme preference could not be read:", error);
    }

    applyTheme(savedTheme);

    const themeSaveButton = $("saveThemeButton");

    if (themeSaveButton) {
        themeSaveButton.addEventListener("click", () => {
            const selected = document.querySelector(
                'input[name="theme"]:checked'
            );

            if (!selected) {
                showMessage("Please select a theme.", "error");
                return;
            }

            try {
                localStorage.setItem(THEME_KEY, selected.value);
            } catch (error) {
                console.warn("Theme preference could not be saved:", error);
            }

            applyTheme(selected.value);
            showMessage("Appearance preference updated.", "success");
        });
    }

    if (window.matchMedia) {
        window.matchMedia("(prefers-color-scheme: light)")
            .addEventListener?.("change", () => {
                let currentTheme = "dark";

                try {
                    currentTheme = localStorage.getItem(THEME_KEY) || "dark";
                } catch (error) {
                    // Keep the current theme if storage is unavailable.
                }

                if (currentTheme === "system") {
                    applyTheme("system");
                }
            });
    }

    // PASSWORD AND SECURITY

    const passwordForm = $("passwordForm");

    if (passwordForm) {
        passwordForm.addEventListener("submit", async event => {
            event.preventDefault();
            clearMessage("settingsMessage");

            const currentPassword = $("currentPassword")?.value || "";
            const newPassword = $("newPassword")?.value || "";
            const confirmPassword = $("confirmPassword")?.value || "";

            if (newPassword !== confirmPassword) {
                showMessage("The new passwords do not match.", "error");
                return;
            }

            if (newPassword.length < 6 || newPassword.length > 128) {
                showMessage(
                    "Your new password must contain between 6 and 128 characters.",
                    "error"
                );
                return;
            }

            const submitButton = passwordForm.querySelector(
                'button[type="submit"]'
            );

            if (submitButton) submitButton.disabled = true;

            try {
                const { data } = await apiRequest(API.password, {
                    method: "POST",
                    body: JSON.stringify({
                        current_password: currentPassword,
                        new_password: newPassword
                    })
                });

                showMessage(
                    data.message || "Your password has been changed.",
                    "success"
                );

                passwordForm.reset();
            } catch (error) {
                showMessage(error.message, "error");
            } finally {
                if (submitButton) submitButton.disabled = false;
            }
        });
    }

    // SUBSCRIPTION INFORMATION

    async function loadSubscription() {
        const container = $("subscriptionInformation");

        if (!container) return;

        container.textContent = "Loading subscription information...";

        try {
            const { data } = await apiRequest(API.subscription);
            const subscription = getPayload(data, ["subscription"]);

            const status = String(subscription.status || "unknown");
            const plan = subscription.plan_name || "WIN Pro";
            const remaining = Number(subscription.remaining_seconds || 0);

            let remainingText = "";

            if (status === "trial") {
                const days = Math.floor(remaining / 86400);
                const hours = Math.floor((remaining % 86400) / 3600);

                remainingText =
                    `Remaining trial time: ${days} days and ${hours} hours.`;
            } else if (subscription.current_period_end) {
                remainingText =
                    `Current period ends: ${formatDate(subscription.current_period_end)}.`;
            }

            container.textContent =
                `Plan: ${plan}. Status: ${status}. ${remainingText}`;
        } catch (error) {
            container.textContent =
                `Subscription information is unavailable: ${error.message}`;
        }
    }

    // WIN PRO UPGRADE VIA WHATSAPP

    function setupSubscriptionUpgrade() {
        const planCards = document.querySelectorAll(".settings-plan-card");

        const billingCycles = ["monthly", "annual"];

        const whatsappIcon = `
            <svg viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="currentColor"
                aria-hidden="true">
                <path d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.1 4 4.1-1.1A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-2.4.6.6-2.3-.2-.4A8 8 0 1 1 12 20zm4.4-6c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1-.2.2-.6.8-.8 1-.1.2-.3.2-.5.1-.3-.1-1-.4-1.9-1.2-.7-.6-1.2-1.4-1.3-1.6-.1-.2 0-.4.1-.5l.4-.5c.1-.1.2-.3.2-.4.1-.2 0-.3 0-.4l-.7-1.7c-.2-.4-.4-.4-.5-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 3.9 3.4.5.2.9.3 1.2.4.5.2 1 .1 1.4.1.4-.1 1.4-.6 1.6-1.1.2-.5.2-1 .2-1.1-.1-.1-.3-.2-.5-.3z"/>
            </svg>
        `;

        planCards.forEach((card, index) => {
            const billingCycle = billingCycles[index];

            if (
                !billingCycle ||
                card.querySelector(".settings-upgrade-icon-button")
            ) {
                return;
            }

            const button = document.createElement("button");

            button.type = "button";
            button.className = "settings-upgrade-icon-button";
            button.innerHTML = whatsappIcon;
            button.title = `Upgrade to WIN Pro ${billingCycle}`;
            button.setAttribute(
                "aria-label",
                `Request WIN Pro ${billingCycle} upgrade through WhatsApp`
            );

            button.addEventListener("click", async () => {
                let whatsappWindow = null;

                try {
                    // Open a blank tab immediately to avoid popup blocking.
                    whatsappWindow = window.open("about:blank", "_blank");

                    button.disabled = true;
                    button.setAttribute("aria-busy", "true");

                    const { data } = await apiRequest(
                        `${API.subscription}/request`,
                        {
                            method: "POST",
                            body: JSON.stringify({
                                billing_cycle: billingCycle
                            })
                        }
                    );

                    const whatsappUrl = data.whatsapp_url;

                    if (!whatsappUrl) {
                        throw new Error(
                            "The WhatsApp upgrade link was not returned."
                        );
                    }

                    const validatedUrl = new URL(whatsappUrl);

                    if (
                        validatedUrl.protocol !== "https:" ||
                        validatedUrl.hostname !== "wa.me"
                    ) {
                        throw new Error("The WhatsApp link is invalid.");
                    }

                    if (whatsappWindow) {
                        whatsappWindow.location.href = validatedUrl.href;
                    } else {
                        window.location.href = validatedUrl.href;
                    }
                } catch (error) {
                    if (whatsappWindow) {
                        whatsappWindow.close();
                    }

                    showMessage(error.message, "error");
                } finally {
                    button.disabled = false;
                    button.removeAttribute("aria-busy");
                }
            });

            card.appendChild(button);
        });

        // Hide the old text-based upgrade link.
        const oldUpgradeLink = document.querySelector(
            '.settings-information a.settings-primary-button[href*="wa.me"]'
        );

        if (oldUpgradeLink) {
            oldUpgradeLink.hidden = true;
        }
    }

    // DATA MANAGEMENT: SERVER STATUS

    async function loadDataServerStatus() {
        const description = $("dataServerDescription");
        const statusElement = $("dataServerStatus");

        if (description) {
            description.textContent = "Checking server connection...";
        }

        if (statusElement) {
            statusElement.textContent = "Checking...";
        }

        try {
            const { data } = await apiRequest(API.dataStatus);

            if (statusElement) {
                statusElement.textContent = data.status || "Connected";
            }

            if (description) {
                description.textContent =
                    data.message || "The server connection check completed.";
            }
        } catch (error) {
            if (statusElement) {
                statusElement.textContent = "Unavailable";
            }

            if (description) {
                description.textContent = error.message;
            }
        }
    }

    // DATA MANAGEMENT: STORAGE

    async function loadStorageInformation() {
        const description = $("dataStorageDescription");
        const statusElement = $("dataStorageStatus");
        const details = $("dataStorageDetails");

        if (description) {
            description.textContent = "Loading storage information...";
        }

        if (statusElement) {
            statusElement.textContent = "Checking...";
        }

        if (details) {
            details.textContent = "";
        }

        try {
            const { data } = await apiRequest(API.storage);
            const storage = getPayload(data, ["storage"]);

            if (statusElement) {
                statusElement.textContent = data.status || "Available";
            }

            if (description) {
                description.textContent =
                    data.message || "Storage information loaded.";
            }

            if (details) {
                const size = storage.size ||
                    data.size ||
                    storage.database_size;

                details.textContent = size
                    ? `Database size: ${size}`
                    : "Storage information is available.";
            }
        } catch (error) {
            if (statusElement) {
                statusElement.textContent = "Unavailable";
            }

            if (description) {
                description.textContent = error.message;
            }
        }
    }

    // DATA MANAGEMENT: BACKUP LIST

    async function loadBackupList() {
        const list = $("businessBackupList");
        const description = $("backupListDescription");

        if (!list) return;

        list.replaceChildren();

        const loading = document.createElement("p");
        loading.textContent = "Loading backup list...";
        list.appendChild(loading);

        try {
            const { data } = await apiRequest(API.backups);

            const backups = Array.isArray(data.backups)
                ? data.backups
                : Array.isArray(data.files)
                    ? data.files
                    : [];

            list.replaceChildren();

            if (description) {
                description.textContent =
                    data.message || "Your available business backups.";
            }

            if (backups.length === 0) {
                const empty = document.createElement("p");
                empty.textContent = "No backups are available yet.";
                list.appendChild(empty);
                return;
            }

            backups.forEach(backup => {
                const item = document.createElement("div");
                item.className = "backup-list-item";

                const name = document.createElement("strong");

                name.textContent =
                    backup.filename || backup.name || "Business backup";

                const information = document.createElement("p");

                const date = backup.created_at || backup.createdAt;
                const size = backup.size || backup.sizeBytes;

                information.textContent = [
                    date ? formatDate(date) : "",
                    size !== undefined ? `${size} bytes` : ""
                ].filter(Boolean).join(" • ");

                item.append(name, information);
                list.appendChild(item);
            });
        } catch (error) {
            list.replaceChildren();

            const message = document.createElement("p");
            message.textContent =
                `Could not load backups: ${error.message}`;

            list.appendChild(message);
        }
    }

    const refreshStatusButton = $("refreshDataStatusButton");

    if (refreshStatusButton) {
        refreshStatusButton.addEventListener(
            "click",
            loadDataServerStatus
        );
    }

    const refreshStorageButton = $("refreshStorageButton");

    if (refreshStorageButton) {
        refreshStorageButton.addEventListener(
            "click",
            loadStorageInformation
        );
    }

    const refreshBackupButton = $("refreshBackupListButton");

    if (refreshBackupButton) {
        refreshBackupButton.addEventListener(
            "click",
            loadBackupList
        );
    }

    // DATA MANAGEMENT: CREATE BACKUP

    const createBackupButton = $("createBusinessBackupButton");

    if (createBackupButton) {
        createBackupButton.addEventListener("click", async () => {
            const originalText = createBackupButton.textContent;

            createBackupButton.disabled = true;
            createBackupButton.textContent = "Creating backup...";

            showFormMessage(
                "backupManagementMessage",
                "Creating your business backup...",
                "info"
            );

            try {
                const { data } = await apiRequest(API.backups, {
                    method: "POST"
                });

                showFormMessage(
                    "backupManagementMessage",
                    data.message || "Backup created successfully.",
                    "success"
                );

                await loadBackupList();
            } catch (error) {
                showFormMessage(
                    "backupManagementMessage",
                    error.message,
                    "error"
                );
            } finally {
                createBackupButton.disabled = false;
                createBackupButton.textContent = originalText;
            }
        });
    }

    // DATA MANAGEMENT: EXPORT

    const exportButton = $("exportBusinessDataButton");

    if (exportButton) {
        exportButton.addEventListener("click", async () => {
            const originalText = exportButton.textContent;

            exportButton.disabled = true;
            exportButton.textContent = "Preparing export...";

            showFormMessage(
                "dataExportMessage",
                "Preparing your business data export...",
                "info"
            );

            try {
                const response = await fetch(API.export, {
                    method: "GET",
                    credentials: "same-origin"
                });

                if (response.status === 401) {
                    window.location.href = "/login.html";
                    return;
                }

                if (!response.ok) {
                    let message = "Could not export business data.";

                    try {
                        const errorData = await response.json();
                        message = errorData.message || message;
                    } catch (error) {
                        // Keep the fallback message.
                    }

                    throw new Error(message);
                }

                const blob = await response.blob();
                const objectUrl = URL.createObjectURL(blob);
                const link = document.createElement("a");

                link.href = objectUrl;

                link.download = `win-business-export-${new Date()
                    .toISOString()
                    .slice(0, 10)}.json`;

                document.body.appendChild(link);
                link.click();
                link.remove();

                URL.revokeObjectURL(objectUrl);

                showFormMessage(
                    "dataExportMessage",
                    "Your business data export has been prepared.",
                    "success"
                );
            } catch (error) {
                showFormMessage(
                    "dataExportMessage",
                    error.message,
                    "error"
                );
            } finally {
                exportButton.disabled = false;
                exportButton.textContent = originalText;
            }
        });
    }

    // LOG OUT

    const logoutButtons = [
        $("settingsLogoutButton"),
        $("logoutButton")
    ].filter(Boolean);

    logoutButtons.forEach(button => {
        button.addEventListener("click", async () => {
            if (!window.confirm("Are you sure you want to log out?")) {
                return;
            }

            button.disabled = true;

            try {
                await apiRequest(API.logout, {
                    method: "POST"
                });

                window.location.href = "/login.html";
            } catch (error) {
                showMessage(error.message, "error");
                button.disabled = false;
            }
        });
    });

    // INITIAL PAGE DATA

    loadProfile();
    loadBusinessInformation();
    loadSubscription();
    setupSubscriptionUpgrade();
    loadDataServerStatus();
    loadStorageInformation();
    loadBackupList();
});
