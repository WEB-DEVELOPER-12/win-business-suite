
"use strict";

/* =========================================
   WIN BUSINESS SUITE — FINANCE DASHBOARD
   API-connected Finance dashboard.
   V1: Existing finance records and calculations
   are preserved.
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/finance";

    const financeList = document.getElementById("finance-list");
    const financeEmpty = document.getElementById("finance-empty");
    const searchInput = document.getElementById("finance-search");
    const tabs = document.querySelectorAll('[role="tab"][data-type]');
    const rowTemplate = document.getElementById("transactions-row-template");

    const incomeElement = document.getElementById("finance-income-total");
    const expensesElement = document.getElementById("finance-expense-total");

    let transactions = [];
    let activeType = "all";
    let searchTerm = "";
    let loading = false;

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

    function formatDate(dateValue) {
        if (!dateValue) return "Date unavailable";

        const date = new Date(
            `${String(dateValue).slice(0, 10)}T00:00:00`
        );

        if (Number.isNaN(date.getTime())) {
            return String(dateValue);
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

    function formatPaymentMethod(method) {
        const methods = {
            cash: "Cash",
            mpesa: "M-PESA",
            bank_transfer: "Bank Transfer",
            other: "Other"
        };

        return methods[String(method || "").toLowerCase()]
            || "Payment method unavailable";
    }

    function showMessage(message) {
        if (financeEmpty) {
            financeEmpty.textContent = message;
            financeEmpty.classList.remove("hidden");
            financeEmpty.hidden = false;
        }

        if (financeList) {
            financeList.classList.add("hidden");
            financeList.hidden = true;
            financeList.innerHTML = "";
        }
    }

    /* =========================================
       FINANCE SUMMARY
    ========================================= */

    async function loadSummary() {
        try {
            const data = await apiRequest(`${API}/summary`);
            const summary = data.summary || {};

            // Total income = sales revenue + additional income.
            const totalIncome =
                Number(summary.sales_revenue || 0) +
                Number(summary.other_income || 0);

            if (incomeElement) {
                incomeElement.textContent = formatKES(totalIncome);
            }

            if (expensesElement) {
                expensesElement.textContent = formatKES(
                    summary.expenses
                );
            }

        } catch (error) {
            console.error("Finance summary error:", error);

            if (incomeElement) {
                incomeElement.textContent = "Unavailable";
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
        if (!financeList || !financeEmpty || loading) return;

        loading = true;
        showMessage("Loading cashflow entries...");

        try {
            const params = new URLSearchParams({
                start_date: "2000-01-01",
                end_date: getKenyaToday(),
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
        } finally {
            loading = false;
        }
    }

    /* =========================================
       FILTER TRANSACTIONS
    ========================================= */

    function getFilteredTransactions() {
        return transactions.filter(transaction => {
            const type = String(
                transaction.type || ""
            ).toLowerCase();

            const matchesType =
                activeType === "all" || type === activeType;

            const searchableText = [
                transaction.category,
                transaction.description,
                transaction.reference,
                transaction.payment_method
            ].join(" ").toLowerCase();

            return matchesType &&
                searchableText.includes(searchTerm.toLowerCase());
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
            financeList.hidden = true;

            financeEmpty.textContent = transactions.length === 0
                ? "No cashflow entries yet."
                : "No matching cashflow entries.";

            financeEmpty.classList.remove("hidden");
            financeEmpty.hidden = false;
            return;
        }

        if (!rowTemplate) {
            console.error("Finance transaction template not found.");
            showMessage("Finance display template is missing.");
            return;
        }

        financeEmpty.classList.add("hidden");
        financeEmpty.hidden = true;

        financeList.classList.remove("hidden");
        financeList.hidden = false;

        filtered.forEach(transaction => {
            const type = String(
                transaction.type || ""
            ).toLowerCase();

            const isIncome = type === "income";
            const amount = Number(transaction.amount) || 0;

            const category = transaction.category || "Uncategorized";
            const description = transaction.description || category;

            const date = formatDate(
                transaction.transaction_date
            );

            const reference = transaction.reference
                ? `Ref: ${transaction.reference}`
                : "";

            const paymentMethod = formatPaymentMethod(
                transaction.payment_method
            );

            const fragment = rowTemplate.content.cloneNode(true);
            const row = fragment.querySelector("[data-transactions-row]");

            if (!row) {
                console.error("Finance transaction row element not found.");
                return;
            }

            // Keep the row's type synchronized with the transaction.
            row.dataset.type = isIncome ? "Income" : "Expense";

            const titleElement = row.querySelector("[data-transactions-title]");
            const typeElement = row.querySelector("[data-transactions-type]");
            const metaElement = row.querySelector("[data-transactions-meta]");
            const amountElement = row.querySelector("[data-transactions-amount]");

            if (titleElement) {
                titleElement.textContent = description;
            }

            if (typeElement) {
                typeElement.textContent = isIncome ? "Income" : "Expense";
                typeElement.classList.toggle("text-win-green", isIncome);
                typeElement.classList.toggle("text-red-400", !isIncome);
            }

            if (metaElement) {
                metaElement.textContent = [
                    category,
                    date,
                    paymentMethod,
                    reference
                ].filter(Boolean).join(" · ");
            }

            if (amountElement) {
                amountElement.textContent =
                    `${isIncome ? "+" : "−"}${formatKES(amount)}`;

                amountElement.classList.toggle("text-win-green", isIncome);
                amountElement.classList.toggle("text-red-400", !isIncome);
            }

            financeList.appendChild(fragment);
        });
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

    function updateTabs() {
        tabs.forEach(tab => {
            const selected =
                String(tab.dataset.type || "all").toLowerCase() === activeType;

            tab.setAttribute(
                "aria-selected",
                selected ? "true" : "false"
            );

            tab.classList.toggle("bg-win-green-tint", selected);
            tab.classList.toggle("text-win-green", selected);
            tab.classList.toggle("text-on-surface-muted", !selected);
        });
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            activeType = String(
                tab.dataset.type || "all"
            ).toLowerCase();

            updateTabs();
            renderTransactions();
        });
    });

    /* =========================================
       REFRESH FUNCTION
       Used by Finance pull-to-refresh.
    ========================================= */

    window.refreshFinance = async function () {
        await Promise.all([
            loadSummary(),
            loadTransactions()
        ]);
    };

    /* =========================================
       INITIALIZE
    ========================================= */

    updateTabs();
    window.refreshFinance();
});
