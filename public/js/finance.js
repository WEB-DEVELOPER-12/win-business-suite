"use strict";

/* =========================================
   WIN BUSINESS SUITE — FINANCE DASHBOARD
   Connects Finance UI to existing APIs.
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/finance";

    const financeList = document.getElementById("finance-list");
    const financeEmpty = document.getElementById("finance-empty");
    const searchInput = document.getElementById("finance-search");
    const tabs = document.querySelectorAll('[role="tab"][data-type]');

    const summarySection = document.querySelector(
        '[aria-label="Finance Summary"]'
    );

    const grossProfitElement = summarySection
        ? summarySection.querySelector("div:first-child p")
        : null;

    const expensesElement = summarySection
        ? summarySection.querySelector("div:last-child p")
        : null;

    let transactions = [];
    let activeType = "all";
    let searchTerm = "";

    /* =========================================
       HELPERS
    ========================================= */

    function formatKES(value) {
        return new Intl.NumberFormat("en-KE", {
            style: "currency",
            currency: "KES",
            minimumFractionDigits: 2
        }).format(Number(value) || 0);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return entities[character];
        });
    }

    function formatDate(dateValue) {
        if (!dateValue) return "Date unavailable";

        const date = new Date(`${dateValue}`.slice(0, 10) + "T00:00:00");

        if (Number.isNaN(date.getTime())) {
            return escapeHTML(dateValue);
        }

        return new Intl.DateTimeFormat("en-KE", {
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(date);
    }

    function getKenyaToday() {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Africa/Nairobi",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(new Date());

        const values = {};

        parts.forEach(part => {
            values[part.type] = part.value;
        });

        return `${values.year}-${values.month}-${values.day}`;
    }

    async function apiRequest(endpoint) {
        const response = await fetch(endpoint, {
            method: "GET",
            credentials: "same-origin",
            headers: {
                Accept: "application/json"
            }
        });

        if (response.status === 401) {
            window.location.href = "/login.html";
            throw new Error("Your session has expired. Please log in again.");
        }

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "Unable to load finance information."
            );
        }

        return data;
    }

    function showMessage(message) {
        if (financeEmpty) {
            financeEmpty.textContent = message;
            financeEmpty.classList.remove("hidden");
        }

        if (financeList) {
            financeList.classList.add("hidden");
            financeList.innerHTML = "";
        }
    }

    /* =========================================
       LOAD FINANCE SUMMARY
    ========================================= */

    async function loadSummary() {
        try {
            const data = await apiRequest(`${API}/summary`);

            const summary = data.summary || {};

            if (grossProfitElement) {
                grossProfitElement.textContent = formatKES(
                    summary.gross_profit
                );
            }

            if (expensesElement) {
                expensesElement.textContent = formatKES(
                    summary.expenses
                );
            }

        } catch (error) {
            console.error("Finance summary error:", error);

            if (grossProfitElement) {
                grossProfitElement.textContent = "Unavailable";
            }

            if (expensesElement) {
                expensesElement.textContent = "Unavailable";
            }
        }
    }

    /* =========================================
       LOAD CASHFLOW TRANSACTIONS
    ========================================= */

    async function loadTransactions() {
        if (!financeList || !financeEmpty) return;

        try {
            showMessage("Loading cashflow entries...");

            const today = getKenyaToday();

            const params = new URLSearchParams({
                start_date: "2000-01-01",
                end_date: today,
                page: "1",
                limit: "100",
                status: "active"
            });

            const data = await apiRequest(
                `${API}/transactions?${params.toString()}`
            );

            transactions = Array.isArray(data.transactions)
                ? data.transactions
                : [];

            renderTransactions();

        } catch (error) {
            console.error("Finance transactions error:", error);

            showMessage(
                error.message || "Unable to load cashflow entries."
            );
        }
    }

    /* =========================================
       FILTER TRANSACTIONS
    ========================================= */

    function getFilteredTransactions() {
        return transactions.filter(transaction => {
            const type = String(transaction.type || "").toLowerCase();

            const matchesType =
                activeType === "all" || type === activeType;

            const searchableText = [
                transaction.category,
                transaction.description,
                transaction.reference,
                transaction.payment_method
            ]
                .join(" ")
                .toLowerCase();

            const matchesSearch = searchableText.includes(
                searchTerm.toLowerCase()
            );

            return matchesType && matchesSearch;
        });
    }

    /* =========================================
       RENDER TRANSACTIONS
    ========================================= */

    function renderTransactions() {
        if (!financeList || !financeEmpty) return;

        const filtered = getFilteredTransactions();

        financeList.innerHTML = "";

        if (filtered.length === 0) {
            financeList.classList.add("hidden");
            financeEmpty.textContent = transactions.length === 0
                ? "No cashflow entries yet."
                : "No matching cashflow entries.";

            financeEmpty.classList.remove("hidden");
            return;
        }

        financeEmpty.classList.add("hidden");
        financeList.classList.remove("hidden");

        filtered.forEach(transaction => {
            const type = String(transaction.type || "").toLowerCase();
            const isIncome = type === "income";

            const amount = Number(transaction.amount) || 0;

            const category = escapeHTML(
                transaction.category || "Uncategorized"
            );

            const description = escapeHTML(
                transaction.description || category
            );

            const paymentMethod = escapeHTML(
                formatPaymentMethod(transaction.payment_method)
            );

            const reference = transaction.reference
                ? `<span class="text-xs text-gray-500">Ref: ${escapeHTML(transaction.reference)}</span>`
                : "";

            const date = escapeHTML(
                formatDate(transaction.transaction_date)
            );

            const item = document.createElement("article");

            item.className = [
                "flex",
                "items-center",
                "justify-between",
                "gap-3",
                "rounded-xl",
                "border",
                "border-white/10",
                "bg-[#101010]",
                "p-3",
                "mb-2"
            ].join(" ");

            item.innerHTML = `
                <div class="flex min-w-0 items-center gap-3">

                    <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        isIncome
                            ? "bg-green-500/10 text-green-400"
                            : "bg-red-500/10 text-red-400"
                    }">
                        <span class="text-lg font-bold">
                            ${isIncome ? "+" : "−"}
                        </span>
                    </div>

                    <div class="min-w-0">
                        <p class="truncate text-sm font-semibold text-white">
                            ${description}
                        </p>

                        <p class="mt-1 truncate text-xs text-gray-400">
                            ${category} · ${date}
                        </p>

                        <div class="mt-1 flex flex-wrap items-center gap-2">
                            <span class="text-xs text-gray-500">
                                ${paymentMethod}
                            </span>
                            ${reference}
                        </div>
                    </div>

                </div>

                <div class="shrink-0 text-right">
                    <p class="text-sm font-bold ${
                        isIncome ? "text-green-400" : "text-red-400"
                    }">
                        ${isIncome ? "+" : "−"}${formatKES(amount)}
                    </p>

                    <p class="mt-1 text-xs ${
                        isIncome ? "text-green-400" : "text-red-400"
                    }">
                        ${isIncome ? "Income" : "Expense"}
                    </p>
                </div>
            `;

            financeList.appendChild(item);
        });
    }

    /* =========================================
       PAYMENT METHOD FORMAT
    ========================================= */

    function formatPaymentMethod(method) {
        const methods = {
            cash: "Cash",
            mpesa: "M-PESA",
            bank_transfer: "Bank Transfer",
            other: "Other"
        };

        const key = String(method || "").toLowerCase();

        return methods[key] || "Payment method unavailable";
    }

    /* =========================================
       SEARCH
    ========================================= */

    if (searchInput) {
        searchInput.addEventListener("input", () => {
            searchTerm = searchInput.value.trim();
            renderTransactions();
        });
    }

    /* =========================================
       INCOME / EXPENSE TABS
    ========================================= */

    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            activeType = String(
                tab.dataset.type || "all"
            ).toLowerCase();

            tabs.forEach(otherTab => {
                const selected = otherTab === tab;

                otherTab.setAttribute(
                    "aria-selected",
                    selected ? "true" : "false"
                );

                otherTab.classList.toggle(
                    "bg-white",
                    selected
                );

                otherTab.classList.toggle(
                    "text-black",
                    selected
                );

                otherTab.classList.toggle(
                    "text-gray-400",
                    !selected
                );
            });

            renderTransactions();
        });
    });

    /* =========================================
       INITIALIZE FINANCE DASHBOARD
    ========================================= */

    loadSummary();
    loadTransactions();
});