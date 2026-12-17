"use strict";

document.addEventListener("DOMContentLoaded", () => {

    // API ENDPOINTS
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

    // --------------------------------------------------
    // API REQUEST HANDLER
    // --------------------------------------------------

    async function apiRequest(url, options = {}) {

        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.body
                    ? { "Content-Type": "application/json" }
                    : {}),
                ...(options.headers || {})
            }
        });

        const contentType = response.headers.get("content-type") || "";

        let data = {};

        if (contentType.includes("application/json")) {
            data = await response.json();
        } else {
            data.message = await response.text();
        }

        if (response.status === 401) {
            window.location.href = "/login.html";

            throw new Error(
                "Your session has expired. Please log in again."
            );
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "The request could not be completed."
            );
        }

        return { response, data };
    }


    // --------------------------------------------------
    // MESSAGE HANDLERS
    // --------------------------------------------------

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


    // --------------------------------------------------
    // GENERAL HELPERS
    // --------------------------------------------------

    function getPayload(data, keys) {

        for (const key of keys) {

            if (
                data &&
                data[key] &&
                typeof data[key] === "object"
            ) {
                return data[key];
            }
        }

        return data || {};
    }


    function setValue(id, value) {

        const element = $(id);

        if (
            element &&
            value !== undefined &&
            value !== null
        ) {
            element.value = value;
        }
    }


    function setText(id, value, fallback = "Not available") {

        const element = $(id);

        if (!element) return;

        element.textContent =
            value !== undefined &&
            value !== null &&
            String(value).trim() !== ""
                ? value
                : fallback;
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


    // --------------------------------------------------
    // SETTINGS NAVIGATION
    // --------------------------------------------------

    const navigationButtons = document.querySelectorAll(
        "[data-settings-page]"
    );

    const sections = document.querySelectorAll(
        '.settings-section[id^="settings-"]'
    );

    const validPages = [
        "account",
        "business",
        "appearance",
        "security",
        "subscription",
        "data",
        "about"
    ];


    function openSettingsPage(page, updateHistory = true) {

        if (!validPages.includes(page)) {
            page = "account";
        }

        const target = $(`settings-${page}`);

        if (!target) return;

        // Show only the selected settings section.
        sections.forEach(section => {

            const isTarget = section === target;

            section.hidden = !isTarget;
            section.classList.toggle("active", isTarget);

        });


        // Update sidebar navigation.
        navigationButtons.forEach(button => {

            const active =
                button.dataset.settingsPage === page;

            button.classList.toggle("active", active);

            button.setAttribute(
                "aria-current",
                active ? "page" : "false"
            );

        });


        // Update the page URL.
        if (updateHistory) {

            try {

                const url = new URL(window.location.href);

                url.hash = page;

                history.replaceState(null, "", url);

            } catch (error) {

                console.warn(
                    "Could not update Settings URL:",
                    error
                );
            }
        }
    }


    navigationButtons.forEach(button => {

        button.addEventListener("click", () => {

            openSettingsPage(
                button.dataset.settingsPage
            );

        });

    });


    // Open the selected section or Account by default.
    const initialPage = window.location.hash.replace("#", "");

    openSettingsPage(
        validPages.includes(initialPage)
            ? initialPage
            : "account",
        false
    );


    // Support browser back/forward navigation.
    window.addEventListener("hashchange", () => {

        const page = window.location.hash.replace("#", "");

        openSettingsPage(
            validPages.includes(page)
                ? page
                : "account",
            false
        );

    });


    // --------------------------------------------------
    // ACCOUNT INFORMATION
    // --------------------------------------------------

    async function loadProfile() {

        try {

            const { data } = await apiRequest(API.profile);

            const profile = getPayload(
                data,
                ["profile", "user"]
            );

            // These are text elements in the new HTML.
            setText(
                "profileFullName",
                profile.full_name,
                "Not available"
            );

            setText(
                "profileEmail",
                profile.email,
                "Not available"
            );

            setText(
                "profileDisplayName",
                profile.full_name,
                "WIN User"
            );

            setText(
                "profileDisplayRole",
                profile.role,
                "Business User"
            );


            // Account avatar.
            const avatar = $("profileAvatar");

            if (avatar) {

                const name = String(
                    profile.full_name || "W"
                ).trim();

                avatar.textContent =
                    name.charAt(0).toUpperCase();

            }


            // Account creation date.
            setText(
                "profileCreatedAt",
                formatDate(profile.created_at)
            );

        } catch (error) {

            showMessage(
                `Could not load your account information: ${error.message}`,
                "error"
            );

        }
    }


    // --------------------------------------------------
    // BUSINESS DETAILS
    // --------------------------------------------------

    async function loadBusinessInformation() {

        try {

            const { data } = await apiRequest(API.business);

            const business = getPayload(
                data,
                ["business"]
            );

            setValue(
                "businessName",
                business.business_name
            );

            setValue(
                "businessType",
                business.business_type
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

            if (submitButton) {
                submitButton.disabled = true;
            }


            try {

                // Only send the two fields present in the new form.
                const body = {
                    business_name:
                        $("businessName")?.value.trim() || "",

                    business_type:
                        $("businessType")?.value.trim() || ""
                };


                const { data } = await apiRequest(API.business, {
                    method: "PUT",
                    body: JSON.stringify(body)
                });


                showMessage(
                    data.message ||
                    "Business details have been updated.",
                    "success"
                );


                await loadBusinessInformation();

            } catch (error) {

                showMessage(error.message, "error");

            } finally {

                if (submitButton) {
                    submitButton.disabled = false;
                }
            }

        });
    }


    // --------------------------------------------------
    // APPEARANCE
    // --------------------------------------------------

    const THEME_KEY = "winBusinessTheme";

    const darkModeToggle = $("darkModeToggle");


    function applyTheme(theme) {

        const selectedTheme = [
            "dark",
            "light",
            "system"
        ].includes(theme)
            ? theme
            : "dark";


        const prefersLight = window.matchMedia &&
            window.matchMedia(
                "(prefers-color-scheme: light)"
            ).matches;


        const useLight =
            selectedTheme === "light" ||
            (
                selectedTheme === "system" &&
                prefersLight
            );


        document.body.classList.toggle(
            "light-mode",
            useLight
        );

        document.documentElement.dataset.theme =
            selectedTheme;


        if (darkModeToggle) {

            darkModeToggle.checked = !useLight;

        }

    }


    function getSavedTheme() {

        try {

            return localStorage.getItem(THEME_KEY) || "dark";

        } catch (error) {

            console.warn(
                "Theme preference could not be read:",
                error
            );

            return "dark";
        }
    }


    applyTheme(getSavedTheme());


    // Save the Dark Mode switch preference.
    const themeSaveButton = $("saveThemeButton");

    if (themeSaveButton) {

        themeSaveButton.addEventListener("click", () => {

            const selectedTheme =
                darkModeToggle && darkModeToggle.checked
                    ? "dark"
                    : "light";


            try {

                localStorage.setItem(
                    THEME_KEY,
                    selectedTheme
                );

            } catch (error) {

                console.warn(
                    "Theme preference could not be saved:",
                    error
                );
            }


            applyTheme(selectedTheme);

            showMessage(
                "Appearance preference updated.",
                "success"
            );

        });
    }


    // Update the appearance when the device theme changes,
    // but only when the saved preference is System.
    if (window.matchMedia) {

        const systemThemeQuery = window.matchMedia(
            "(prefers-color-scheme: light)"
        );


        systemThemeQuery.addEventListener?.("change", () => {

            if (getSavedTheme() === "system") {
                applyTheme("system");
            }

        });

    }


    // --------------------------------------------------
    // PASSWORD AND SECURITY
    // --------------------------------------------------

    const passwordForm = $("passwordForm");

    if (passwordForm) {

        passwordForm.addEventListener("submit", async event => {

            event.preventDefault();

            clearMessage("settingsMessage");


            const currentPassword =
                $("currentPassword")?.value || "";

            const newPassword =
                $("newPassword")?.value || "";

            const confirmPassword =
                $("confirmPassword")?.value || "";


            if (newPassword !== confirmPassword) {

                showMessage(
                    "The new passwords do not match.",
                    "error"
                );

                return;
            }


            if (
                newPassword.length < 6 ||
                newPassword.length > 128
            ) {

                showMessage(
                    "Your new password must contain between 6 and 128 characters.",
                    "error"
                );

                return;
            }


            const submitButton = passwordForm.querySelector(
                'button[type="submit"]'
            );

            if (submitButton) {
                submitButton.disabled = true;
            }


            try {

                const { data } = await apiRequest(
                    API.password,
                    {
                        method: "POST",

                        body: JSON.stringify({
                            current_password: currentPassword,
                            new_password: newPassword
                        })
                    }
                );


                showMessage(
                    data.message ||
                    "Your password has been changed.",
                    "success"
                );


                passwordForm.reset();

            } catch (error) {

                showMessage(error.message, "error");

            } finally {

                if (submitButton) {
                    submitButton.disabled = false;
                }
            }

        });
    }


    // --------------------------------------------------
    // SUBSCRIPTION INFORMATION
    // --------------------------------------------------

    async function loadSubscription() {

        const container = $("subscriptionInformation");

        if (!container) return;

        container.textContent =
            "Loading subscription information...";


        try {

            const { data } = await apiRequest(API.subscription);

            const subscription = getPayload(
                data,
                ["subscription"]
            );


            const status = String(
                subscription.status || "unknown"
            );

            const plan =
                subscription.plan_name || "WIN Pro";

            const remaining = Number(
                subscription.remaining_seconds || 0
            );


            let remainingText = "";


            if (status === "trial") {

                const days = Math.floor(
                    remaining / 86400
                );

                const hours = Math.floor(
                    (remaining % 86400) / 3600
                );

                remainingText =
                    ` Remaining trial time: ${days} days and ${hours} hours.`;

            } else if (subscription.current_period_end) {

                remainingText =
                    ` Current period ends: ${formatDate(
                        subscription.current_period_end
                    )}.`;

            }


            container.textContent =
                `Plan: ${plan}. Status: ${status}.${remainingText}`;

        } catch (error) {

            container.textContent =
                `Subscription information is unavailable: ${error.message}`;

        }
    }


    // The WhatsApp subscription button is already in the HTML.
    // No additional upgrade buttons or icons are created here.


    // --------------------------------------------------
    // BUSINESS DATA: SERVER STATUS
    // --------------------------------------------------

    async function loadDataServerStatus() {

        const description = $("dataServerDescription");

        const statusElement = $("dataServerStatus");


        if (description) {
            description.textContent =
                "Checking server connection...";
        }

        if (statusElement) {
            statusElement.textContent = "Checking...";
        }


        try {

            const { data } = await apiRequest(API.dataStatus);


            if (statusElement) {

                statusElement.textContent =
                    data.status || "Connected";

            }


            if (description) {

                description.textContent =
                    data.message ||
                    "The server connection check completed.";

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


    // --------------------------------------------------
    // BUSINESS DATA: STORAGE
    // --------------------------------------------------

    async function loadStorageInformation() {

        const description = $("dataStorageDescription");

        const statusElement = $("dataStorageStatus");

        const details = $("dataStorageDetails");


        if (description) {
            description.textContent =
                "Loading storage information...";
        }

        if (statusElement) {
            statusElement.textContent = "Checking...";
        }

        if (details) {
            details.textContent = "";
        }


        try {

            const { data } = await apiRequest(API.storage);

            const storage = getPayload(
                data,
                ["storage"]
            );


            if (statusElement) {

                statusElement.textContent =
                    data.status || "Available";

            }


            if (description) {

                description.textContent =
                    data.message ||
                    "Storage information loaded.";

            }


            if (details) {

                const size =
                    storage.size ||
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


    // --------------------------------------------------
    // BUSINESS DATA: BACKUP LIST
    // --------------------------------------------------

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
                    data.message ||
                    "Your available business backups.";

            }


            if (backups.length === 0) {

                const empty = document.createElement("p");

                empty.textContent =
                    "No backups are available yet.";

                list.appendChild(empty);

                return;
            }


            backups.forEach(backup => {

                const item = document.createElement("div");

                item.className = "backup-list-item";


                const name = document.createElement("strong");

                name.textContent =
                    backup.filename ||
                    backup.name ||
                    "Business backup";


                const information = document.createElement("p");

                const date =
                    backup.created_at ||
                    backup.createdAt;

                const size =
                    backup.size ||
                    backup.sizeBytes;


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


    // --------------------------------------------------
    // BUSINESS DATA: REFRESH BUTTONS
    // --------------------------------------------------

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


    // --------------------------------------------------
    // BUSINESS DATA: CREATE BACKUP
    // --------------------------------------------------

    const createBackupButton = $("createBusinessBackupButton");

    if (createBackupButton) {

        createBackupButton.addEventListener(
            "click",
            async () => {

                const originalText =
                    createBackupButton.textContent;


                createBackupButton.disabled = true;

                createBackupButton.textContent =
                    "Creating backup...";


                showFormMessage(
                    "backupManagementMessage",
                    "Creating your business backup...",
                    "info"
                );


                try {

                    const { data } = await apiRequest(
                        API.backups,
                        {
                            method: "POST"
                        }
                    );


                    showFormMessage(
                        "backupManagementMessage",
                        data.message ||
                        "Backup created successfully.",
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

                    createBackupButton.textContent =
                        originalText;

                }

            }
        );
    }


    // --------------------------------------------------
    // BUSINESS DATA: EXPORT
    // --------------------------------------------------

    const exportButton = $("exportBusinessDataButton");

    if (exportButton) {

        exportButton.addEventListener(
            "click",
            async () => {

                const originalText =
                    exportButton.textContent;


                exportButton.disabled = true;

                exportButton.textContent =
                    "Preparing export...";


                showFormMessage(
                    "dataExportMessage",
                    "Preparing your business data export...",
                    "info"
                );


                try {

                    const response = await fetch(
                        API.export,
                        {
                            method: "GET",
                            credentials: "same-origin"
                        }
                    );


                    if (response.status === 401) {

                        window.location.href = "/login.html";

                        return;
                    }


                    if (!response.ok) {

                        let message =
                            "Could not export business data.";

                        try {

                            const errorData =
                                await response.json();

                            message =
                                errorData.message || message;

                        } catch (error) {
                            // Use the fallback error message.
                        }

                        throw new Error(message);
                    }


                    const blob = await response.blob();

                    const objectUrl =
                        URL.createObjectURL(blob);

                    const link =
                        document.createElement("a");


                    link.href = objectUrl;

                    link.download =
                        `win-business-export-${new Date()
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

                    exportButton.textContent =
                        originalText;

                }

            }
        );
    }


    // --------------------------------------------------
    // LOG OUT
    // --------------------------------------------------

    const logoutButtons = [
        $("settingsLogoutButton"),
        $("logoutButton")
    ].filter(Boolean);


    logoutButtons.forEach(button => {

        button.addEventListener("click", async () => {

            const confirmed = window.confirm(
                "Are you sure you want to log out?"
            );


            if (!confirmed) return;


            button.disabled = true;


            try {

                await apiRequest(
                    API.logout,
                    {
                        method: "POST"
                    }
                );


                window.location.href = "/login.html";


            } catch (error) {

                showMessage(error.message, "error");

                button.disabled = false;

            }

        });

    });


    // --------------------------------------------------
    // LOAD SETTINGS DATA
    // --------------------------------------------------

    loadProfile();

    loadBusinessInformation();

    loadSubscription();

    loadDataServerStatus();

    loadStorageInformation();

    loadBackupList();

});