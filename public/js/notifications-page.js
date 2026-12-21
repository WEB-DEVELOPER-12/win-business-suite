
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/notifications";
    const LIMIT = 20;

    const elements = {
        unreadCount: document.getElementById("notificationUnreadCount"),
        markAll: document.getElementById("markAllNotificationsRead"),
        dateFrom: document.getElementById("notificationDateFrom"),
        dateTo: document.getElementById("notificationDateTo"),
        applyDates: document.getElementById("applyNotificationDates"),
        clearDates: document.getElementById("clearNotificationDates"),
        summary: document.getElementById("notificationListSummary"),
        loading: document.getElementById("notificationsLoading"),
        list: document.getElementById("notificationsList"),
        empty: document.getElementById("notificationsEmpty"),
        error: document.getElementById("notificationsError"),
        pagination: document.getElementById("notificationsPagination"),
        pageInfo: document.getElementById("notificationPageInformation"),
        previousPage: document.getElementById("previousNotificationsPage"),
        nextPage: document.getElementById("nextNotificationsPage")
    };

    if (!elements.list || !elements.loading) {
        console.error("Notifications page elements are missing.");
        return;
    }

    const datePresetButtons = document.querySelectorAll(
        "[data-date-preset]"
    );

    let currentPage = 1;
    let totalPages = 1;
    let dateFrom = "";
    let dateTo = "";
    let expandedNotificationId = null;

    // Get a local date in YYYY-MM-DD format.
    function localDate(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    // Calculate date ranges for preset filters.
    function getDateRange(value) {
        const today = new Date();
        const end = localDate(today);

        if (value === "today") {
            return { from: end, to: end };
        }

        if (value === "yesterday") {
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);

            const date = localDate(yesterday);

            return { from: date, to: date };
        }

        if (value === "last7") {
            const start = new Date(today);
            start.setDate(start.getDate() - 6);

            return {
                from: localDate(start),
                to: end
            };
        }

        if (value === "last30") {
            const start = new Date(today);
            start.setDate(start.getDate() - 29);

            return {
                from: localDate(start),
                to: end
            };
        }

        if (value === "month") {
            return {
                from: `${today.getFullYear()}-${String(
                    today.getMonth() + 1
                ).padStart(2, "0")}-01`,
                to: end
            };
        }

        return { from: "", to: "" };
    }

    // Update the selected date preset appearance.
    function updateDatePreset(activePreset) {
        datePresetButtons.forEach(button => {
            const active =
                button.dataset.datePreset === activePreset;

            button.setAttribute("aria-pressed", String(active));

            button.classList.toggle(
                "bg-win-green-tint",
                active
            );

            button.classList.toggle(
                "text-win-green",
                active
            );

            button.classList.toggle(
                "bg-surface-elevated",
                !active
            );

            button.classList.toggle(
                "text-on-surface-muted",
                !active
            );
        });
    }

    // Display loading state.
    function showLoading() {
        elements.loading.hidden = false;
        elements.list.hidden = true;
        elements.list.replaceChildren();

        if (elements.empty) {
            elements.empty.hidden = true;
        }

        if (elements.error) {
            elements.error.hidden = true;
        }

        if (elements.pagination) {
            elements.pagination.hidden = true;
        }
    }

    // Display errors.
    function showError(message) {
        elements.loading.hidden = true;
        elements.list.hidden = true;

        if (elements.empty) {
            elements.empty.hidden = true;
        }

        if (elements.error) {
            elements.error.textContent = message;
            elements.error.hidden = false;
        } else if (elements.summary) {
            elements.summary.textContent = message;
        }
    }

    // API request helper.
    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {})
            }
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error(
                "The server returned an invalid response."
            );
        }

        if (response.status === 401) {
            window.location.assign("/login.html");
            throw new Error("Please log in again.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "The notification request failed."
            );
        }

        return data;
    }

    // Format notification dates.
    function formatDate(value) {
        if (!value) return "";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "";
        }

        return new Intl.DateTimeFormat(undefined, {
            dateStyle: "medium",
            timeStyle: "short"
        }).format(date);
    }

    // Notification category icons.
    function categoryIcon(category) {
        const icons = {
            general: "🔔",
            maintenance: "🛠️",
            welcome: "👋",
            subscription: "📋",
            security: "🔐",
            payment: "💳",
            feature_update: "✨",
            service_status: "📡",
            platform_announcement: "📢",
            policy_update: "📄"
        };

        return icons[category] || "🔔";
    }

    // Create buttons safely.
    function createButton(label, className, onClick) {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = label;
        button.className = className;

        button.addEventListener("click", onClick);

        return button;
    }

    // Mark an individual notification as read.
    async function markNotificationRead(notification) {
        if (notification.read_at) return;

        await request(
            `${API}/${encodeURIComponent(notification.id)}/read`,
            { method: "PATCH" }
        );
    }

    // Render an individual notification.
    function renderNotification(notification) {
        const isRead = Boolean(notification.read_at);

        const isExpanded =
            String(expandedNotificationId) ===
            String(notification.id);

        const card = document.createElement("article");

        card.className = `notification-item ${
            isRead ? "read is-read" : "unread is-unread"
        }${isExpanded ? " is-expanded" : ""}`;

        const icon = document.createElement("div");

        icon.className = "notification-icon";
        icon.textContent = categoryIcon(notification.category);
        icon.setAttribute("aria-hidden", "true");

        const content = document.createElement("div");

        content.className = "notification-content";

        const topRow = document.createElement("div");

        topRow.className = "notification-top-row";

        const titleButton = createButton(
            notification.title || "Notification",
            "notification-title-toggle",
            async () => {
                if (isExpanded) {
                    expandedNotificationId = null;
                    await loadNotifications();
                    return;
                }

                expandedNotificationId = notification.id;

                try {
                    await markNotificationRead(notification);
                } catch (error) {
                    console.error(
                        "Could not mark notification as read:",
                        error
                    );
                }

                await loadNotifications();
            }
        );

        titleButton.setAttribute(
            "aria-expanded",
            String(isExpanded)
        );

        const date = document.createElement("span");

        date.className = "notification-date";
        date.textContent = formatDate(notification.created_at);

        const indicator = document.createElement("span");

        indicator.className = isRead
            ? "notification-read-indicator"
            : "notification-unread-indicator";

        indicator.textContent = isRead ? "Read" : "Unread";

        topRow.append(titleButton, indicator, date);

        content.appendChild(topRow);

        // Expanded notification details.
        if (isExpanded) {
            const details = document.createElement("div");

            details.className = "notification-details";

            const message = document.createElement("p");

            message.className = "notification-message";
            message.textContent = notification.message || "";

            const actions = document.createElement("div");

            actions.className = "notification-actions";

            // Only allow safe local action URLs.
            if (
                notification.action_url &&
                typeof notification.action_url === "string" &&
                notification.action_url.startsWith("/") &&
                !notification.action_url.startsWith("//")
            ) {
                actions.appendChild(
                    createButton(
                        notification.action_label || "View",
                        "notification-action-button",
                        () => {
                            window.location.assign(
                                notification.action_url
                            );
                        }
                    )
                );
            }

            const closeButton = createButton(
                "Close",
                "notification-close-button",
                async () => {
                    expandedNotificationId = null;
                    await loadNotifications();
                }
            );

            closeButton.setAttribute(
                "aria-label",
                "Close notification"
            );

            details.appendChild(message);

            if (actions.childElementCount) {
                details.appendChild(actions);
            }

            details.appendChild(closeButton);

            content.appendChild(details);
        }

        card.append(icon, content);

        return card;
    }

    // Update pagination controls.
    function updatePagination(data) {
        const pagination = data.pagination || {};

        currentPage = Number(pagination.page) || 1;

        totalPages = Math.max(
            1,
            Number(pagination.totalPages) || 1
        );

        if (!elements.pagination) return;

        elements.pagination.hidden = totalPages <= 1;

        if (elements.previousPage) {
            elements.previousPage.disabled = currentPage <= 1;
        }

        if (elements.nextPage) {
            elements.nextPage.disabled =
                currentPage >= totalPages;
        }

        if (elements.pageInfo) {
            elements.pageInfo.textContent =
                `Page ${currentPage} of ${totalPages}`;
        }
    }

    // Load notifications from the server.
    async function loadNotifications() {
        showLoading();

        const params = new URLSearchParams({
            page: String(currentPage),
            limit: String(LIMIT)
        });

        if (dateFrom) {
            params.set("dateFrom", dateFrom);
        }

        if (dateTo) {
            params.set("dateTo", dateTo);
        }

        try {
            const data = await request(
                `${API}?${params.toString()}`
            );

            elements.loading.hidden = true;

            if (elements.error) {
                elements.error.hidden = true;
            }

            const notifications = Array.isArray(data.notifications)
                ? data.notifications
                : [];

            elements.list.replaceChildren(
                ...notifications.map(renderNotification)
            );

            elements.list.hidden = notifications.length === 0;

            const counts = data.counts || {};

            const unread = Number(counts.unread) || 0;
            const total = Number(counts.total) || 0;

            if (elements.unreadCount) {
                elements.unreadCount.textContent =
                    `${unread} unread`;
            }

            if (elements.summary) {
                elements.summary.textContent =
                    `${total} notifications`;
            }

            if (elements.empty) {
                elements.empty.hidden =
                    notifications.length !== 0;
            }

            if (elements.markAll) {
                elements.markAll.disabled = unread === 0;
            }

            updatePagination(data);

        } catch (error) {
            console.error(
                "Notifications loading failed:",
                error
            );

            showError(
                error.message || "Could not load notifications."
            );
        }
    }

    // Mark all notifications as read.
    async function markAllAsRead() {
        if (!elements.markAll) return;

        elements.markAll.disabled = true;

        try {
            await request(
                `${API}/read-all`,
                { method: "POST" }
            );

            expandedNotificationId = null;
            currentPage = 1;

            await loadNotifications();

        } catch (error) {
            elements.markAll.disabled = false;

            showError(error.message);
        }
    }

    // Pagination button events.
    if (elements.previousPage) {
        elements.previousPage.addEventListener("click", () => {
            if (currentPage <= 1) return;

            currentPage--;
            expandedNotificationId = null;

            loadNotifications();
        });
    }

    if (elements.nextPage) {
        elements.nextPage.addEventListener("click", () => {
            if (currentPage >= totalPages) return;

            currentPage++;
            expandedNotificationId = null;

            loadNotifications();
        });
    }

    // Mark all as read.
    if (elements.markAll) {
        elements.markAll.addEventListener(
            "click",
            markAllAsRead
        );
    }

    // Date preset buttons.
    datePresetButtons.forEach(button => {
        button.addEventListener("click", () => {
            const preset = button.dataset.datePreset;

            const presetMap = {
                all: "all",
                today: "today",
                "7d": "last7",
                "30d": "last30"
            };

            const range = getDateRange(
                presetMap[preset] || "all"
            );

            dateFrom = range.from;
            dateTo = range.to;

            if (elements.dateFrom) {
                elements.dateFrom.value = dateFrom;
            }

            if (elements.dateTo) {
                elements.dateTo.value = dateTo;
            }

            updateDatePreset(preset);

            currentPage = 1;
            expandedNotificationId = null;

            loadNotifications();
        });
    });

    // Apply custom date filter.
    if (elements.applyDates) {
        elements.applyDates.addEventListener("click", () => {
            const from = elements.dateFrom?.value || "";
            const to = elements.dateTo?.value || "";

            if (from && to && from > to) {
                showError(
                    "The start date cannot be after the end date."
                );
                return;
            }

            dateFrom = from;
            dateTo = to;

            updateDatePreset("");

            currentPage = 1;
            expandedNotificationId = null;

            loadNotifications();
        });
    }

    // Clear date filters.
    if (elements.clearDates) {
        elements.clearDates.addEventListener("click", () => {
            if (elements.dateFrom) {
                elements.dateFrom.value = "";
            }

            if (elements.dateTo) {
                elements.dateTo.value = "";
            }

            dateFrom = "";
            dateTo = "";

            updateDatePreset("all");

            currentPage = 1;
            expandedNotificationId = null;

            loadNotifications();
        });
    }

    // Initial page load.
    loadNotifications();
});
