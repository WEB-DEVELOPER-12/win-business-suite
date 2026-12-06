
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/notifications";
    const LIMIT = 20;

    const elements = {
        unreadCount: document.getElementById("notificationUnreadCount"),
        dateFilter: document.getElementById("dateRangeFilter"),
        markAll: document.getElementById("markAllNotificationsRead"),
        customRange: document.getElementById("customDateRange"),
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
        pageInfo: document.getElementById("notificationPageInformation")
    };

    if (!elements.list || !elements.loading) {
        console.error("Notifications page elements are missing.");
        return;
    }

    let currentPage = 1;
    let totalPages = 1;
    let dateFrom = "";
    let dateTo = "";
    let expandedNotificationId = null;

    function localDate(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function getDateRange(value) {
        const today = new Date();
        const end = localDate(today);

        if (value === "today") return { from: end, to: end };

        if (value === "yesterday") {
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            const date = localDate(yesterday);
            return { from: date, to: date };
        }

        if (value === "last7") {
            const start = new Date(today);
            start.setDate(start.getDate() - 6);
            return { from: localDate(start), to: end };
        }

        if (value === "last30") {
            const start = new Date(today);
            start.setDate(start.getDate() - 29);
            return { from: localDate(start), to: end };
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

    function showLoading() {
        elements.loading.hidden = false;
        elements.list.replaceChildren();
        if (elements.empty) elements.empty.hidden = true;
        if (elements.error) elements.error.hidden = true;
        if (elements.pagination) elements.pagination.hidden = true;
    }

    function showError(message) {
        elements.loading.hidden = true;
        if (elements.empty) elements.empty.hidden = true;

        if (elements.error) {
            elements.error.textContent = message;
            elements.error.hidden = false;
        } else if (elements.summary) {
            elements.summary.textContent = message;
        }
    }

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
            throw new Error("The server returned an invalid response.");
        }

        if (response.status === 401) {
            window.location.assign("/login.html");
            throw new Error("Please log in again.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(data.message || "The notification request failed.");
        }

        return data;
    }

    function formatDate(value) {
        if (!value) return "";

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "";

        return new Intl.DateTimeFormat(undefined, {
            dateStyle: "medium",
            timeStyle: "short"
        }).format(date);
    }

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

    function createButton(label, className, onClick) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.className = className;
        button.addEventListener("click", onClick);
        return button;
    }

    async function markNotificationRead(notification) {
        if (notification.read_at) return;

        await request(
            `${API}/${encodeURIComponent(notification.id)}/read`,
            { method: "PATCH" }
        );
    }

    function renderNotification(notification) {
        const isRead = Boolean(notification.read_at);
        const isExpanded =
            String(expandedNotificationId) === String(notification.id);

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
                    console.error("Could not mark notification as read:", error);
                }

                await loadNotifications();
            }
        );

        titleButton.setAttribute("aria-expanded", String(isExpanded));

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

        if (isExpanded) {
            const details = document.createElement("div");
            details.className = "notification-details";

            const message = document.createElement("p");
            message.className = "notification-message";
            message.textContent = notification.message || "";

            const actions = document.createElement("div");
            actions.className = "notification-actions";

            if (
                notification.action_url &&
                typeof notification.action_url === "string" &&
                notification.action_url.startsWith("/") &&
                !notification.action_url.startsWith("//")
            ) {
                actions.appendChild(createButton(
                    notification.action_label || "View",
                    "notification-action-button",
                    () => window.location.assign(notification.action_url)
                ));
            }

            const closeButton = createButton(
                "Close",
                "notification-close-button",
                async () => {
                    expandedNotificationId = null;
                    await loadNotifications();
                }
            );

            closeButton.setAttribute("aria-label", "Close notification");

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

    function updatePagination(data) {
        const pagination = data.pagination || {};
        currentPage = Number(pagination.page) || 1;
        totalPages = Math.max(1, Number(pagination.totalPages) || 1);

        if (!elements.pagination) return;

        elements.pagination.hidden = totalPages <= 1;

        const buttons = elements.pagination.querySelectorAll("button");

        if (buttons.length >= 2) {
            buttons[0].disabled = currentPage <= 1;
            buttons[1].disabled = currentPage >= totalPages;

            buttons[0].onclick = () => {
                if (currentPage > 1) {
                    currentPage--;
                    expandedNotificationId = null;
                    loadNotifications();
                }
            };

            buttons[1].onclick = () => {
                if (currentPage < totalPages) {
                    currentPage++;
                    expandedNotificationId = null;
                    loadNotifications();
                }
            };
        }

        if (elements.pageInfo) {
            elements.pageInfo.textContent =
                `Page ${currentPage} of ${totalPages}`;
        }
    }

    async function loadNotifications() {
        showLoading();

        const params = new URLSearchParams({
            page: String(currentPage),
            limit: String(LIMIT)
        });

        if (dateFrom) params.set("dateFrom", dateFrom);
        if (dateTo) params.set("dateTo", dateTo);

        try {
            const data = await request(`${API}?${params.toString()}`);
            elements.loading.hidden = true;

            if (elements.error) elements.error.hidden = true;

            const notifications = Array.isArray(data.notifications)
                ? data.notifications
                : [];

            elements.list.replaceChildren(
                ...notifications.map(renderNotification)
            );

            const counts = data.counts || {};

            if (elements.unreadCount) {
                elements.unreadCount.textContent =
                    String(Number(counts.unread) || 0);
            }

            if (elements.summary) {
                elements.summary.textContent =
                    `${Number(counts.total) || 0} notifications`;
            }

            if (elements.empty) {
                elements.empty.hidden = notifications.length !== 0;
            }

            if (elements.markAll) {
                elements.markAll.disabled =
                    Number(counts.unread) === 0;
            }

            updatePagination(data);
        } catch (error) {
            console.error("Notifications loading failed:", error);
            showError(error.message || "Could not load notifications.");
        }
    }

    async function markAllAsRead() {
        if (!elements.markAll) return;

        elements.markAll.disabled = true;

        try {
            await request(`${API}/read-all`, { method: "POST" });
            expandedNotificationId = null;
            currentPage = 1;
            await loadNotifications();
        } catch (error) {
            elements.markAll.disabled = false;
            showError(error.message);
        }
    }

    if (elements.markAll) {
        elements.markAll.addEventListener("click", markAllAsRead);
    }

    if (elements.dateFilter) {
        elements.dateFilter.addEventListener("change", () => {
            const value = elements.dateFilter.value;

            if (elements.customRange) {
                elements.customRange.hidden = value !== "custom";
            }

            if (value === "custom") return;

            const range = getDateRange(value);
            dateFrom = range.from;
            dateTo = range.to;
            currentPage = 1;
            expandedNotificationId = null;
            loadNotifications();
        });
    }

    if (elements.applyDates) {
        elements.applyDates.addEventListener("click", () => {
            const from = elements.dateFrom?.value || "";
            const to = elements.dateTo?.value || "";

            if (from && to && from > to) {
                showError("The start date cannot be after the end date.");
                return;
            }

            dateFrom = from;
            dateTo = to;
            currentPage = 1;
            expandedNotificationId = null;
            loadNotifications();
        });
    }

    if (elements.clearDates) {
        elements.clearDates.addEventListener("click", () => {
            if (elements.dateFrom) elements.dateFrom.value = "";
            if (elements.dateTo) elements.dateTo.value = "";

            dateFrom = "";
            dateTo = "";
            currentPage = 1;
            expandedNotificationId = null;
            loadNotifications();
        });
    }

    loadNotifications();
});
