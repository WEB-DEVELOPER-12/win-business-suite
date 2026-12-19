
"use strict";

/* =========================================
   WIN BUSINESS SUITE — SALES PAGE
   Connects the Sales UI to existing APIs.
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    initializeSalesPage();
});

async function initializeSalesPage() {
    const API_BASE = "/api";

    const searchInput = document.getElementById("sales-search");
    const categoryTablist = document.getElementById("sales-category-tablist");
    const salesList = document.getElementById("sales-list");
    const salesEmpty = document.getElementById("sales-empty");

    const summarySection = document.querySelector(
        '[aria-label="Sales Summary"]'
    );

    const summaryValues = summarySection
        ? summarySection.querySelectorAll("p")
        : [];

    let searchTimeout = null;
    let currentSearch = "";
    let currentPage = 1;

    const moneyFormatter = new Intl.NumberFormat("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    /* =========================================
       HELPERS
    ========================================= */

    function formatKES(value) {
        const amount = Number(value) || 0;
        return `KES ${moneyFormatter.format(amount)}`;
    }

    function formatDate(value) {
        if (!value) return "Date unavailable";

        const dateText = String(value);
        let date;

        if (/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
            const [year, month, day] = dateText.split("-").map(Number);
            date = new Date(year, month - 1, day);
        } else {
            date = new Date(dateText);
        }

        if (Number.isNaN(date.getTime())) {
            return dateText;
        }

        return new Intl.DateTimeFormat("en-KE", {
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(date);
    }

    async function apiRequest(endpoint) {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            method: "GET",
            credentials: "same-origin",
            headers: {
                Accept: "application/json"
            }
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "Unable to load sales information."
            );
        }

        return data;
    }

    function showMessage(message) {
        if (!salesEmpty) return;

        salesEmpty.textContent = message;
        salesEmpty.hidden = false;

        if (salesList) {
            salesList.hidden = true;
        }
    }

    /* =========================================
       SALES SUMMARY
       GET /api/sales/summary
    ========================================= */

    async function loadSalesSummary() {
        if (summaryValues.length < 2) return;

        try {
            const data = await apiRequest("/sales/summary");
            const summary = data.summary || {};

            summaryValues[0].textContent = formatKES(
                summary.total_revenue
            );

            summaryValues[1].textContent = formatKES(
                summary.gross_profit
            );

        } catch (error) {
            console.error("Sales summary error:", error);

            summaryValues[0].textContent = "Unavailable";
            summaryValues[1].textContent = "Unavailable";
        }
    }

    /* =========================================
       PAYMENT STATUS
    ========================================= */

    function getPaymentStatus(sale) {
        const status = String(
            sale.payment_status || sale.status || ""
        ).toLowerCase().trim().replace(/[\s-]+/g, "_");

        if (status === "paid") {
            return {
                label: "Paid",
                className: "text-win-green"
            };
        }

        if (
            status.includes("partial") ||
            status === "partially_paid"
        ) {
            return {
                label: "Partially paid",
                className: "text-warning"
            };
        }

        if (
            status === "unpaid" ||
            Number(sale.balance_due) > 0
        ) {
            return {
                label: "Unpaid",
                className: "text-warning"
            };
        }

        return {
            label: status
                ? status.replace(/_/g, " ")
                : "Unknown",
            className: "text-on-surface-muted"
        };
    }

    /* =========================================
       CREATE TRANSACTION ELEMENT
    ========================================= */

    function createSaleRow(sale) {
        const row = document.createElement("div");

        const saleNumber = sale.sale_number || `Sale #${sale.id}`;
        const customerName = sale.customer_name || "Walk-in customer";
        const customerPhone = sale.customer_phone || "";
        const amount = formatKES(sale.total_amount);
        const date = formatDate(sale.sale_date);
        const payment = getPaymentStatus(sale);

        const searchableText = [
            saleNumber,
            customerName,
            customerPhone,
            sale.notes || "",
            payment.label
        ].join(" ").toLowerCase();

        row.setAttribute("data-sale-row", "");
        row.setAttribute("data-name", searchableText);
        row.setAttribute("data-category", "");

        row.className =
            "flex items-center justify-between gap-3 px-4 py-4";

        const details = document.createElement("div");
        details.className = "min-w-0 flex-1";

        const title = document.createElement("p");
        title.className =
            "font-label text-label-lg text-on-surface truncate";
        title.textContent = saleNumber;

        const customer = document.createElement("p");
        customer.className =
            "font-body text-body-md text-on-surface-muted truncate mt-1";
        customer.textContent = customerName;

        const dateElement = document.createElement("p");
        dateElement.className =
            "font-body text-label-sm text-on-surface-subtle mt-1";
        dateElement.textContent = date;

        details.appendChild(title);
        details.appendChild(customer);
        details.appendChild(dateElement);

        const amountDetails = document.createElement("div");
        amountDetails.className = "shrink-0 text-right";

        const amountElement = document.createElement("p");
        amountElement.className =
            "font-metric text-metric-md text-on-surface tabular-nums";
        amountElement.textContent = amount;

        const statusElement = document.createElement("p");
        statusElement.className =
            `font-label text-label-sm mt-1 ${payment.className}`;
        statusElement.textContent = payment.label;

        amountDetails.appendChild(amountElement);
        amountDetails.appendChild(statusElement);

        row.appendChild(details);
        row.appendChild(amountDetails);

        return row;
    }

    /* =========================================
       TRANSACTION LIST
       GET /api/sales
    ========================================= */

    async function loadSales() {
        if (!salesList || !salesEmpty) return;

        salesList.hidden = true;
        salesEmpty.hidden = false;
        salesEmpty.textContent = "Loading sales...";

        try {
            const params = new URLSearchParams({
                page: String(currentPage),
                limit: "100"
            });

            if (currentSearch) {
                params.set("search", currentSearch);
            }

            const data = await apiRequest(
                `/sales?${params.toString()}`
            );

            const sales = Array.isArray(data.sales)
                ? data.sales
                : [];

            salesList.replaceChildren();

            if (sales.length === 0) {
                showMessage(
                    currentSearch
                        ? "No matching sales found."
                        : "No sales recorded yet."
                );
                return;
            }

            const fragment = document.createDocumentFragment();

            sales.forEach((sale) => {
                fragment.appendChild(createSaleRow(sale));
            });

            salesList.appendChild(fragment);

            salesEmpty.hidden = true;
            salesList.hidden = false;

        } catch (error) {
            console.error("Sales list error:", error);

            showMessage(
                error.message || "Unable to load sales. Please try again."
            );
        }
    }

    /* =========================================
       CATEGORY TABS
       Current sales endpoint does not return
       product categories, so only All is shown.
    ========================================= */

    function initializeCategoryTabs() {
        if (!categoryTablist) return;

        categoryTablist.replaceChildren();

        const allButton = document.createElement("button");

        allButton.type = "button";
        allButton.setAttribute("role", "tab");
        allButton.setAttribute("data-category", "all");
        allButton.setAttribute("aria-selected", "true");

        allButton.className =
            "px-gutter-md py-gutter-xs rounded-DEFAULT bg-win-green-tint text-win-green whitespace-nowrap shrink-0";

        const label = document.createElement("span");

        label.setAttribute("data-design-text-token", "label-md");
        label.className = "font-label text-label-md";
        label.textContent = "All";

        allButton.appendChild(label);
        categoryTablist.appendChild(allButton);
    }

    /* =========================================
       SEARCH
    ========================================= */

    if (searchInput) {
        searchInput.addEventListener("input", () => {
            window.clearTimeout(searchTimeout);

            searchTimeout = window.setTimeout(() => {
                currentSearch = searchInput.value.trim();
                currentPage = 1;
                loadSales();
            }, 350);
        });
    }

    /* =========================================
       BOTTOM NAVIGATION TRANSITION
    ========================================= */

    const navTabs = document.querySelectorAll(
        '[data-component-id="tabs-with-icon"] [role="tab"]'
    );

    const contentElements = document.querySelectorAll(
        ".win-page-content"
    );

    navTabs.forEach((tab) => {
        tab.addEventListener("click", (event) => {
            const href = tab.getAttribute("href");

            if (
                !href ||
                tab.getAttribute("aria-selected") === "true"
            ) {
                event.preventDefault();
                return;
            }

            event.preventDefault();

            navTabs.forEach((item) => {
                const active = item === tab;

                item.setAttribute(
                    "aria-selected",
                    active ? "true" : "false"
                );

                item.classList.toggle("text-win-green", active);
                item.classList.toggle(
                    "text-on-surface-muted",
                    !active
                );
            });

            contentElements.forEach((element) => {
                element.classList.add("is-leaving");
            });

            window.setTimeout(() => {
                window.location.href = href;
            }, 130);
        });
    });

    /* =========================================
       INITIAL LOAD
    ========================================= */

    initializeCategoryTabs();

    await Promise.all([
        loadSalesSummary(),
        loadSales()
    ]);
}
