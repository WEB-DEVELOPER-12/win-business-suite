
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const API_BASE = "/api/finance";
    const PAGE_LIMIT = 100;

    let transactions = [];
    let currentFilter = "expense";
    let searchTerm = "";
    let expandedTransaction = null;
    let loading = false;
    let searchTimeout = null;

    const $ = id => document.getElementById(id);

    const elements = {
        totalExpenses: $("totalExpenses"),
        grossProfit: $("grossProfit"),
        budgetStatus: $("budgetStatus"),
        budgetStatusIcon: $("budgetStatusIcon"),
        budgetStatusMessage: $("budgetStatusMessage"),
        transactionSearch: $("transactionSearch"),
        transactionList: $("transactionList"),
        transactionEmptyState: $("transactionEmptyState"),
        financeMessage: $("financeMessage"),
        filterButtons: document.querySelectorAll("[data-filter]")
    };

    function money(value) {
        return "KSh " + Number(value || 0).toLocaleString("en-KE", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function getToday() {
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

    function getMonthStart() {
        return `${getToday().slice(0, 7)}-01`;
    }

    function formatDate(value) {
        if (!value) return "Date unavailable";

        const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);

        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleDateString("en-KE", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function showMessage(message, type = "error") {
        if (!elements.financeMessage) return;

        elements.financeMessage.textContent = message;
        elements.financeMessage.className = `finance-message ${type}`;
        elements.financeMessage.style.display = "block";
    }

    function clearMessage() {
        if (!elements.financeMessage) return;

        elements.financeMessage.textContent = "";
        elements.financeMessage.className = "finance-message";
        elements.financeMessage.style.display = "none";
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.headers || {}),
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {})
            }
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an unreadable response.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message ||
                data.error ||
                "The request could not be completed."
            );
        }

        return data;
    }

    // ==========================================
    // FINANCE SUMMARY
    // ==========================================

    async function loadSummary() {
        const params = new URLSearchParams({
            start_date: getMonthStart(),
            end_date: getToday()
        });

        const data = await apiRequest(
            `${API_BASE}/summary?${params.toString()}`
        );

        const summary = data.summary || {};

        const expenses = Number(summary.expenses || 0);
        const grossProfit = Number(summary.gross_profit || 0);

        elements.totalExpenses.textContent = money(expenses);
        elements.grossProfit.textContent = money(grossProfit);

        updateBudgetStatus(expenses, grossProfit);
    }

    function updateBudgetStatus(expenses, grossProfit) {
        if (!elements.budgetStatus || !elements.budgetStatusMessage) {
            return;
        }

        const isGood = expenses <= grossProfit;

        elements.budgetStatus.classList.toggle("good", isGood);
        elements.budgetStatus.classList.toggle("warning", !isGood);

        if (elements.budgetStatusIcon) {
            elements.budgetStatusIcon.textContent = isGood ? "✓" : "!";
        }

        elements.budgetStatusMessage.textContent = isGood
            ? "Your budget is good"
            : "Expense is higher than your profit";
    }

    // ==========================================
    // LOAD TRANSACTIONS
    // ==========================================

    async function loadTransactions() {
        if (loading) return;

        loading = true;
        clearMessage();

        if (elements.transactionList) {
            elements.transactionList.innerHTML =
                '<div class="empty-state">Loading transactions...</div>';
        }

        try {
            const params = new URLSearchParams({
                page: "1",
                limit: String(PAGE_LIMIT),
                status: "active",
                start_date: getMonthStart(),
                end_date: getToday()
            });

            if (searchTerm) {
                params.set("search", searchTerm);
            }

            const data = await apiRequest(
                `${API_BASE}/transactions?${params.toString()}`
            );

            transactions = Array.isArray(data.transactions)
                ? data.transactions
                : [];

            renderTransactions();
        } catch (error) {
            transactions = [];

            if (elements.transactionList) {
                elements.transactionList.innerHTML = "";
            }

            if (elements.transactionEmptyState) {
                elements.transactionEmptyState.style.display = "block";
                elements.transactionEmptyState.textContent =
                    "Unable to load transactions. Please try again.";
            }

            showMessage(error.message);
        } finally {
            loading = false;
        }
    }

    // ==========================================
    // FILTERS
    // ==========================================

    function getFilteredTransactions() {
        return transactions.filter(transaction => {
            return currentFilter === "all" ||
                transaction.type === currentFilter;
        });
    }

    function updateFilterButtons() {
        elements.filterButtons.forEach(button => {
            const active = button.dataset.filter === currentFilter;

            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    // ==========================================
    // RENDER TRANSACTIONS
    // ==========================================

    function renderTransactions() {
        if (!elements.transactionList) return;

        const filtered = getFilteredTransactions();

        elements.transactionList.innerHTML = "";

        if (!filtered.length) {
            if (elements.transactionEmptyState) {
                elements.transactionEmptyState.style.display = "block";
                elements.transactionEmptyState.textContent =
                    searchTerm
                        ? "No transactions match your search."
                        : "No transactions found for this month.";
            }

            return;
        }

        if (elements.transactionEmptyState) {
            elements.transactionEmptyState.style.display = "none";
        }

        filtered.forEach(transaction => {
            elements.transactionList.appendChild(
                createTransactionElement(transaction)
            );
        });
    }

    function createTransactionElement(transaction) {
        const wrapper = document.createElement("div");

        const type = transaction.type === "income" ? "income" : "expense";
        const key = `${type}-${transaction.id}`;
        const isExpanded = expandedTransaction === key;

        wrapper.className = [
            "transaction-card",
            isExpanded ? "expanded" : ""
        ].filter(Boolean).join(" ");

        wrapper.innerHTML = `
            <button
                type="button"
                class="transaction-main"
                aria-expanded="${isExpanded}"
            >
                <span class="transaction-info">
                    <span class="transaction-name">
                        ${escapeHtml(transaction.description || transaction.category || "Transaction")}
                    </span>

                    <span class="transaction-category">
                        ${escapeHtml(transaction.category || "Uncategorized")}
                    </span>
                </span>

                <span class="transaction-amount ${type}">
                    ${type === "income" ? "+" : "-"}${money(transaction.amount)}
                </span>
            </button>

            ${isExpanded ? `
                <div class="transaction-details">
                    <span class="added-date">
                        Added: ${escapeHtml(formatDate(transaction.transaction_date))}
                    </span>

                    <button
                        type="button"
                        class="delete-button"
                        data-action="void"
                        data-id="${Number(transaction.id)}"
                        data-type="${type}"
                    >
                        Delete
                    </button>
                </div>
            ` : ""}
        `;

        const mainButton = wrapper.querySelector(".transaction-main");

        mainButton.addEventListener("click", () => {
            expandedTransaction =
                expandedTransaction === key ? null : key;

            renderTransactions();
        });

        const deleteButton = wrapper.querySelector(".delete-button");

        if (deleteButton) {
            deleteButton.addEventListener("click", () => {
                voidTransaction(
                    Number(deleteButton.dataset.id),
                    deleteButton.dataset.type
                );
            });
        }

        return wrapper;
    }

    // ==========================================
    // DELETE / VOID TRANSACTION
    // ==========================================

    async function voidTransaction(id, type) {
        const label = type === "income" ? "income" : "expense";

        const confirmed = window.confirm(
            `Are you sure you want to delete this ${label} record?\n\n` +
            "The record will be voided and preserved in your financial history."
        );

        if (!confirmed) return;

        const reason = window.prompt(
            "Enter the reason for deleting this record:"
        );

        if (reason === null) return;

        if (!reason.trim()) {
            showMessage("Please enter a reason before continuing.");
            return;
        }

        if (reason.trim().length > 500) {
            showMessage("The reason must not exceed 500 characters.");
            return;
        }

        try {
            clearMessage();

            await apiRequest(
                `${API_BASE}/${type === "income" ? "income" : "expenses"}/${id}/void`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        reason: reason.trim()
                    })
                }
            );

            expandedTransaction = null;

            showMessage(
                `${label.charAt(0).toUpperCase() + label.slice(1)} record deleted successfully.`,
                "success"
            );

            await Promise.all([
                loadTransactions(),
                loadSummary()
            ]);
        } catch (error) {
            showMessage(error.message);
        }
    }

    // ==========================================
    // FILTER EVENTS
    // ==========================================

    elements.filterButtons.forEach(button => {
        button.addEventListener("click", () => {
            const filter = button.dataset.filter;

            if (!["expense", "income", "all"].includes(filter)) {
                return;
            }

            currentFilter = filter;
            expandedTransaction = null;

            updateFilterButtons();
            renderTransactions();
        });
    });

    // ==========================================
    // SEARCH EVENTS
    // ==========================================

    if (elements.transactionSearch) {
        elements.transactionSearch.addEventListener("input", () => {
            clearTimeout(searchTimeout);

            searchTimeout = setTimeout(() => {
                searchTerm = elements.transactionSearch.value.trim();
                expandedTransaction = null;
                loadTransactions();
            }, 300);
        });
    }

    // ==========================================
    // INITIALIZE
    // ==========================================

    async function initializeFinance() {
        updateFilterButtons();

        const results = await Promise.allSettled([
            loadSummary(),
            loadTransactions()
        ]);

        const failed = results.find(result => result.status === "rejected");

        if (failed) {
            showMessage(
                failed.reason?.message ||
                "Some Finance information could not be loaded."
            );
        }
    }

    initializeFinance();
});
