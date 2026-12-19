"use strict";

/* =========================================
   WIN BUSINESS SUITE — DEBTORS PAGE
   Connects the redesigned Debtors UI
   to the existing Debtors API.

   V1 RULE:
   Each card represents one debt transaction.
   Payments remain customer-level payments.
========================================= */

const API_BASE = "/api";

let debtors = [];
let debtorTransactions = new Map();
let activeStatus = "all";
let activeSearch = "";
let selectedDebtor = null;
let selectedPaymentMethod = "cash";

/* =========================================
   ELEMENTS
========================================= */

const debtorsSearch = document.getElementById("debtors-search");
const debtorsList = document.getElementById("debtors-list");
const debtorsEmpty = document.getElementById("debtors-empty");

const editPanel = document.getElementById("edit-debtor-panel");
const editForm = document.getElementById("edit-debtor-form");

const paymentPanel = document.getElementById("record-payment-panel");
const paymentForm = document.getElementById("record-payment-form");

/* =========================================
   GENERAL HELPERS
========================================= */

function formatKES(value) {
    const amount = Number(value || 0);

    return new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    }).format(amount);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function getKenyaDate() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Nairobi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());
}

function formatDate(value) {
    if (!value) return "Not set";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return new Intl.DateTimeFormat("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi"
    }).format(date);
}

function normalizePhone(phone) {
    let number = String(phone || "").replace(/\D/g, "");

    if (number.startsWith("0")) {
        number = "254" + number.substring(1);
    } else if (number.length === 9 && /^[17]/.test(number)) {
        number = "254" + number;
    }

    return number;
}

function getDebtorId(debtor) {
    return Number(debtor.customer_id || debtor.id);
}

function getDebtorName(debtor) {
    return debtor.full_name || debtor.customer_name || "Unknown customer";
}

function getBalance(debtor) {
    return Number(debtor.balance || 0);
}

function getTotalPaid(debtor) {
    return Number(debtor.total_paid || 0);
}

function getTotalDebt(debtor) {
    return Number(debtor.total_debt || 0);
}

function getDebtorStatus(debtor) {
    return getBalance(debtor) > 0 ? "unpaid" : "paid";
}

async function apiRequest(url, options = {}) {
    const response = await fetch(`${API_BASE}${url}`, {
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    });

    if (response.status === 401) {
        window.location.href = "/login.html";
        throw new Error("Your session has expired. Please log in again.");
    }

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.message ||
            data.error ||
            "Something went wrong. Please try again."
        );
    }

    return data;
}

/* =========================================
   NOTIFICATIONS
========================================= */

function showNotice(message, type = "error") {
    let notice = document.getElementById("debtors-notice");

    if (!notice) {
        notice = document.createElement("div");
        notice.id = "debtors-notice";

        const main = document.querySelector("main");

        if (main) {
            main.prepend(notice);
        }
    }

    notice.className = `
        mb-3 rounded-md border px-3 py-3 text-sm
        ${type === "success"
            ? "border-win-green bg-win-green-tint text-win-green"
            : "border-error bg-surface-elevated text-error"}
    `;

    notice.textContent = message;
    notice.hidden = false;

    window.clearTimeout(notice.hideTimer);

    notice.hideTimer = window.setTimeout(() => {
        notice.hidden = true;
    }, 4500);
}

/* =========================================
   LOAD DEBTORS
========================================= */

async function loadDebtors() {
    debtorsList.hidden = false;
    debtorsList.innerHTML = `
        <div class="p-5 text-center text-sm text-on-surface-muted">
            Loading debtors...
        </div>
    `;

    debtorsEmpty.hidden = true;

    try {
        const response = await apiRequest("/debtors");

        debtors = Array.isArray(response.debtors)
            ? response.debtors
            : [];

        debtorTransactions.clear();

        await Promise.all(
            debtors.map(async debtor => {
                const debtorId = getDebtorId(debtor);

                try {
                    const history = await apiRequest(
                        `/debtors/${debtorId}/history`
                    );

                    debtorTransactions.set(
                        debtorId,
                        Array.isArray(history.transactions)
                            ? history.transactions
                            : []
                    );
                } catch (error) {
                    console.error(
                        `Could not load history for debtor ${debtorId}:`,
                        error
                    );

                    debtorTransactions.set(debtorId, []);
                }
            })
        );

        updateSummary();
        renderDebtors();

    } catch (error) {
        console.error("Loading debtors failed:", error);

        debtorsList.hidden = true;
        debtorsEmpty.hidden = false;
        debtorsEmpty.textContent = error.message;

        showNotice(error.message);
    }
}

/* =========================================
   SUMMARY CARDS
========================================= */

function updateSummary() {
    const summary = document.querySelector(
        '[aria-label="Debtors Summary"]'
    );

    if (!summary) return;

    const values = summary.querySelectorAll("p");

    const totalPaid = debtors.reduce(
        (total, debtor) => total + getTotalPaid(debtor),
        0
    );

    const totalUnpaid = debtors.reduce(
        (total, debtor) => total + getBalance(debtor),
        0
    );

    if (values[0]) {
        values[0].textContent = formatKES(totalPaid);
    }

    if (values[1]) {
        values[1].textContent = formatKES(totalUnpaid);
    }
}

/* =========================================
   FILTERING
========================================= */

function getFilteredDebtors() {
    return debtors.filter(debtor => {
        const name = getDebtorName(debtor).toLowerCase();
        const phone = String(debtor.phone || "").toLowerCase();

        const matchesSearch =
            !activeSearch ||
            name.includes(activeSearch) ||
            phone.includes(activeSearch);

        const status = getDebtorStatus(debtor);

        const matchesStatus =
            activeStatus === "all" ||
            status === activeStatus.toLowerCase();

        return matchesSearch && matchesStatus;
    });
}

/* =========================================
   RENDER DEBTORS
========================================= */

function renderDebtors() {
    const filtered = getFilteredDebtors();

    debtorsList.innerHTML = "";

    if (filtered.length === 0) {
        debtorsList.hidden = true;
        debtorsEmpty.hidden = false;

        debtorsEmpty.textContent = debtors.length === 0
            ? "No debtors recorded yet."
            : "No debtors match your search.";

        return;
    }

    debtorsList.hidden = false;
    debtorsEmpty.hidden = true;

    filtered.forEach(debtor => {
        const debtorId = getDebtorId(debtor);

        const transactions =
            debtorTransactions.get(debtorId) || [];

        if (transactions.length === 0) {
            debtorsList.insertAdjacentHTML(
                "beforeend",
                renderDebtorCard(debtor, null)
            );

            return;
        }

        transactions.forEach(transaction => {
            debtorsList.insertAdjacentHTML(
                "beforeend",
                renderDebtorCard(debtor, transaction)
            );
        });
    });
}

/* =========================================
   DEBTOR CARD
========================================= */

function renderDebtorCard(debtor, transaction) {
    const debtorId = getDebtorId(debtor);
    const name = getDebtorName(debtor);
    const phone = debtor.phone || "No phone number";

    const balance = getBalance(debtor);
    const paid = getTotalPaid(debtor);

    const status = getDebtorStatus(debtor);
    const isPaid = status === "paid";

    const transactionTotal = transaction
        ? Number(transaction.total_amount || 0)
        : getTotalDebt(debtor);

    const transactionDate = transaction
        ? formatDate(transaction.transaction_date)
        : formatDate(debtor.created_at);

    const dueDate = transaction?.due_date
        ? formatDate(transaction.due_date)
        : "Not set";

    const transactionNumber = transaction?.transaction_number || "";

    const statusClass = isPaid
        ? "bg-win-green-tint text-win-green"
        : "bg-surface-elevated text-warning";

    const statusLabel = isPaid ? "Paid" : "Unpaid";

    const transactionId = transaction
        ? Number(transaction.id)
        : 0;

    const phoneNumber = normalizePhone(debtor.phone);

    const whatsappLink = phoneNumber
        ? `https://wa.me/${phoneNumber}`
        : "";

    const callLink = phoneNumber
        ? `tel:+${phoneNumber}`
        : "";

    const items = Array.isArray(transaction?.items)
        ? transaction.items
        : [];

    const itemsHTML = items.length
        ? items.map(item => {
            const itemName =
                item.product_name ||
                item.name ||
                "Product";

            const quantity = Number(item.quantity || 0);

            const price = Number(
                item.unit_price ||
                item.selling_price ||
                0
            );

            const lineTotal = Number(
                item.line_total ||
                item.total ||
                (quantity * price)
            );

            return `
                <div class="flex items-center justify-between gap-3 py-2 border-b border-outline-subtle last:border-0">
                    <div class="min-w-0">
                        <p class="text-sm text-on-surface truncate">
                            ${escapeHTML(itemName)}
                        </p>
                        <p class="text-xs text-on-surface-muted">
                            Qty: ${quantity}
                        </p>
                    </div>

                    <span class="text-sm text-on-surface tabular-nums shrink-0">
                        ${formatKES(lineTotal)}
                    </span>
                </div>
            `;
        }).join("")
        : `
            <p class="text-sm text-on-surface-muted py-2">
                No product details available.
            </p>
        `;

    const transactionNote = transaction?.notes
        ? `
            <div class="mt-2">
                <p class="text-xs text-on-surface-muted">Transaction note</p>
                <p class="text-sm text-on-surface">
                    ${escapeHTML(transaction.notes)}
                </p>
            </div>
        `
        : "";

    return `
        <article
            class="p-3 flex flex-col gap-2"
            data-debtor-card
            data-debtor-id="${debtorId}"
            data-transaction-id="${transactionId}"
        >

            <div class="flex items-start justify-between gap-3">

                <div class="min-w-0 flex-1">

                    <div class="flex items-center gap-2 flex-wrap">
                        <h3 class="font-semibold text-sm text-on-surface truncate">
                            ${escapeHTML(name)}
                        </h3>

                        <span class="text-[10px] px-2 py-1 rounded-full ${statusClass}">
                            ${statusLabel}
                        </span>
                    </div>

                    <p class="text-xs text-on-surface-muted mt-1">
                        ${escapeHTML(phone)}
                    </p>

                    <p class="text-xs text-on-surface-subtle mt-1">
                        ${transactionNumber
                            ? `Transaction: ${escapeHTML(transactionNumber)}`
                            : "Customer account"}
                    </p>

                </div>

                <div class="text-right shrink-0">
                    <p class="text-sm font-semibold tabular-nums ${isPaid ? "text-win-green" : "text-warning"}">
                        ${formatKES(transactionTotal)}
                    </p>

                    <p class="text-[10px] text-on-surface-muted mt-1">
                        Debt amount
                    </p>
                </div>

            </div>

            <div class="grid grid-cols-2 gap-2 rounded-md bg-surface-elevated p-2">

                <div>
                    <p class="text-[10px] text-on-surface-muted">
                        Customer balance
                    </p>

                    <p class="text-sm font-semibold tabular-nums ${balance > 0 ? "text-warning" : "text-win-green"}">
                        ${formatKES(balance)}
                    </p>
                </div>

                <div class="text-right">
                    <p class="text-[10px] text-on-surface-muted">
                        Total paid
                    </p>

                    <p class="text-sm font-semibold text-win-green tabular-nums">
                        ${formatKES(paid)}
                    </p>
                </div>

            </div>

            <div class="flex items-center justify-between gap-2">

                <span class="text-xs text-on-surface-muted">
                    ${transactionDate}
                </span>

                <button
                    type="button"
                    data-action="expand"
                    class="inline-flex items-center gap-1 text-xs text-win-green px-2 py-1"
                >
                    Details
                    <span class="material-symbols-outlined text-base">
                        expand_more
                    </span>
                </button>

            </div>

            <div data-card-details hidden class="border-t border-outline-subtle pt-2">

                <div class="flex items-center justify-between gap-2 mb-2">
                    <span class="text-xs text-on-surface-muted">
                        Due date
                    </span>

                    <span class="text-xs text-on-surface">
                        ${escapeHTML(dueDate)}
                    </span>
                </div>

                <p class="text-xs font-semibold text-on-surface mb-1">
                    Items
                </p>

                ${itemsHTML}

                ${transactionNote}

                <p class="text-[11px] text-on-surface-muted mt-3">
                    Paid and balance figures are customer-level totals.
                    They are not allocated to this individual transaction.
                </p>

                <div class="grid grid-cols-2 gap-2 mt-3">

                    <button
                        type="button"
                        data-action="edit"
                        data-debtor-id="${debtorId}"
                        class="rounded-md bg-surface-elevated border border-outline px-3 py-2 text-xs text-on-surface"
                    >
                        <span class="material-symbols-outlined text-sm align-middle">edit</span>
                        Edit
                    </button>

                    <button
                        type="button"
                        data-action="payment"
                        data-debtor-id="${debtorId}"
                        class="rounded-md bg-win-green text-on-win-green px-3 py-2 text-xs font-semibold"
                        ${balance <= 0 ? "disabled" : ""}
                    >
                        <span class="material-symbols-outlined text-sm align-middle">payments</span>
                        Record Payment
                    </button>

                </div>

                <div class="grid grid-cols-2 gap-2 mt-2">

                    ${whatsappLink ? `
                        <a
                            href="${whatsappLink}"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="rounded-md border border-outline px-3 py-2 text-center text-xs text-on-surface"
                        >
                            WhatsApp
                        </a>
                    ` : `
                        <span class="rounded-md border border-outline px-3 py-2 text-center text-xs text-on-surface-muted">
                            No phone
                        </span>
                    `}

                    ${callLink ? `
                        <a
                            href="${callLink}"
                            class="rounded-md border border-outline px-3 py-2 text-center text-xs text-on-surface"
                        >
                            Call
                        </a>
                    ` : `
                        <span class="rounded-md border border-outline px-3 py-2 text-center text-xs text-on-surface-muted">
                            No phone
                        </span>
                    `}

                </div>

            </div>

        </article>
    `;
}

/* =========================================
   STATUS TABS
========================================= */

function initializeStatusTabs() {
    const tabs = document.querySelectorAll("[data-status]");

    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            activeStatus = String(
                tab.dataset.status || "all"
            ).toLowerCase();

            tabs.forEach(item => {
                const active = item === tab;

                item.setAttribute(
                    "aria-selected",
                    active ? "true" : "false"
                );

                item.classList.toggle(
                    "bg-win-green-tint",
                    active
                );

                item.classList.toggle(
                    "text-win-green",
                    active
                );

                item.classList.toggle(
                    "text-on-surface-muted",
                    !active
                );
            });

            renderDebtors();
        });
    });
}

/* =========================================
   SEARCH
========================================= */

function initializeSearch() {
    if (!debtorsSearch) return;

    debtorsSearch.addEventListener("input", () => {
        activeSearch = debtorsSearch.value
            .trim()
            .toLowerCase();

        renderDebtors();
    });
}

/* =========================================
   CLOSE PANELS
========================================= */

function closeEditPanel() {
    editPanel.hidden = true;
    selectedDebtor = null;
}

function closePaymentPanel() {
    paymentPanel.hidden = true;
    selectedDebtor = null;
}

function closeAllPanels() {
    closeEditPanel();
    closePaymentPanel();
}

/* =========================================
   EDIT DEBTOR
========================================= */

async function openEditPanel(debtorId) {
    const debtor = debtors.find(
        item => getDebtorId(item) === Number(debtorId)
    );

    if (!debtor) {
        showNotice("Debtor could not be found.");
        return;
    }

    closeAllPanels();

    selectedDebtor = debtor;

    try {
        const response = await apiRequest(
            `/debtors/${debtorId}`
        );

        const details = response.debtor || debtor;

        document.getElementById("edit-debtor-name").value =
            details.full_name || getDebtorName(debtor);

        document.getElementById("edit-debtor-phone").value =
            details.phone || debtor.phone || "";

        document.getElementById("edit-debtor-note").value =
            details.notes || "";

        const dueInput = document.getElementById("edit-debtor-due");
        const totalInput = document.getElementById("edit-debtor-total");
        const paidInput = document.getElementById("edit-debtor-paid");

        dueInput.value = "Transaction-specific";
        totalInput.value = getTotalDebt(debtor);
        paidInput.value = getTotalPaid(debtor);

        /*
          These fields are calculated or transaction-specific.
          The current API does not support editing them.
        */
        dueInput.readOnly = true;
        totalInput.readOnly = true;
        paidInput.readOnly = true;

        dueInput.classList.add("opacity-60");
        totalInput.classList.add("opacity-60");
        paidInput.classList.add("opacity-60");

        document.getElementById("edit-debtor-unpaid").textContent =
            formatKES(getBalance(debtor));

        editPanel.hidden = false;

        editPanel.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

    } catch (error) {
        console.error("Could not open debtor:", error);
        showNotice(error.message);
    }
}

async function saveDebtor(event) {
    event.preventDefault();

    if (!selectedDebtor) return;

    const debtorId = getDebtorId(selectedDebtor);

    const name = document.getElementById(
        "edit-debtor-name"
    ).value.trim();

    const phone = document.getElementById(
        "edit-debtor-phone"
    ).value.trim();

    const notes = document.getElementById(
        "edit-debtor-note"
    ).value.trim();

    if (!name) {
        showNotice("Please enter the customer's name.");
        return;
    }

    const submitButton = editForm.querySelector(
        'button[type="submit"]'
    );

    const originalHTML = submitButton.innerHTML;

    submitButton.disabled = true;
    submitButton.textContent = "Saving...";

    try {
        await apiRequest(`/debtors/${debtorId}`, {
            method: "PUT",
            body: JSON.stringify({
                full_name: name,
                phone: phone,
                notes: notes,
                credit_limit: Number(
                    selectedDebtor.credit_limit || 0
                ),
                credit_enabled: Boolean(
                    selectedDebtor.credit_enabled
                )
            })
        });

        closeEditPanel();

        showNotice(
            "Debtor details updated successfully.",
            "success"
        );

        await loadDebtors();

    } catch (error) {
        console.error("Saving debtor failed:", error);
        showNotice(error.message);

    } finally {
        submitButton.disabled = false;
        submitButton.innerHTML = originalHTML;
    }
}

/* =========================================
   RECORD PAYMENT PANEL
========================================= */

function openPaymentPanel(debtorId) {
    const debtor = debtors.find(
        item => getDebtorId(item) === Number(debtorId)
    );

    if (!debtor) {
        showNotice("Debtor could not be found.");
        return;
    }

    if (getBalance(debtor) <= 0) {
        showNotice("This customer has no outstanding balance.");
        return;
    }

    closeAllPanels();

    selectedDebtor = debtor;
    selectedPaymentMethod = "cash";

    document.getElementById("pay-debtor-name").textContent =
        getDebtorName(debtor);

    document.getElementById("pay-debtor-meta").textContent =
        debtor.phone || "No phone number";

    document.getElementById("pay-debtor-unpaid").textContent =
        `Unpaid ${formatKES(getBalance(debtor))}`;

    document.getElementById("pay-debtor-paid").textContent =
        `Paid ${formatKES(getTotalPaid(debtor))}`;

    document.getElementById("payment-amount").value = "0";
    document.getElementById("payment-note").value = "";

    updateRemainingBalance();
    updatePaymentMethodButtons();

    paymentPanel.hidden = false;

    paymentPanel.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

/* =========================================
   PAYMENT METHOD BUTTONS
========================================= */

function updatePaymentMethodButtons() {
    document.querySelectorAll("[data-pay-method]").forEach(button => {
        const method = button.dataset.payMethod === "M-Pesa"
            ? "mpesa"
            : "cash";

        const active = method === selectedPaymentMethod;

        button.setAttribute(
            "aria-pressed",
            active ? "true" : "false"
        );

        button.classList.toggle(
            "bg-win-green-tint",
            active
        );

        button.classList.toggle(
            "text-win-green",
            active
        );

        button.classList.toggle(
            "border-win-green",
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

        button.classList.toggle(
            "border-outline",
            !active
        );
    });
}

function initializePaymentMethods() {
    document.querySelectorAll("[data-pay-method]").forEach(button => {
        button.addEventListener("click", () => {
            selectedPaymentMethod =
                button.dataset.payMethod === "M-Pesa"
                    ? "mpesa"
                    : "cash";

            updatePaymentMethodButtons();
        });
    });
}

/* =========================================
   REMAINING BALANCE PREVIEW
========================================= */

function updateRemainingBalance() {
    if (!selectedDebtor) return;

    const amount = Number(
        document.getElementById("payment-amount").value || 0
    );

    const balance = getBalance(selectedDebtor);
    const remaining = balance - amount;

    const display = document.getElementById(
        "remaining-balance"
    );

    display.textContent = formatKES(remaining);

    display.classList.toggle(
        "text-error",
        remaining < 0
    );

    display.classList.toggle(
        "text-warning",
        remaining >= 0 && remaining > 0
    );

    display.classList.toggle(
        "text-win-green",
        remaining === 0
    );
}

/* =========================================
   SUBMIT PAYMENT
========================================= */

async function submitPayment(event) {
    event.preventDefault();

    if (!selectedDebtor) return;

    const debtorId = getDebtorId(selectedDebtor);

    const amount = Number(
        document.getElementById("payment-amount").value
    );

    const balance = getBalance(selectedDebtor);

    const notes = document.getElementById(
        "payment-note"
    ).value.trim();

    if (!Number.isFinite(amount) || amount <= 0) {
        showNotice("Enter a valid payment amount.");
        return;
    }

    if (amount > balance) {
        showNotice(
            "Payment cannot be greater than the outstanding balance."
        );
        return;
    }

    const paymentType = Math.abs(amount - balance) < 0.01
        ? "full"
        : "partial";

    const submitButton = paymentForm.querySelector(
        'button[type="submit"]'
    );

    const originalHTML = submitButton.innerHTML;

    submitButton.disabled = true;
    submitButton.textContent = "Processing...";

    try {
        await apiRequest(
            `/debtors/${debtorId}/payments`,
            {
                method: "POST",
                body: JSON.stringify({
                    amount: amount,
                    payment_type: paymentType,
                    payment_method: selectedPaymentMethod,
                    payment_date: getKenyaDate(),
                    notes: notes
                })
            }
        );

        closePaymentPanel();

        showNotice(
            "Payment recorded successfully.",
            "success"
        );

        await loadDebtors();

    } catch (error) {
        console.error("Recording payment failed:", error);
        showNotice(error.message);

    } finally {
        submitButton.disabled = false;
        submitButton.innerHTML = originalHTML;
    }
}

/* =========================================
   CARD ACTIONS
========================================= */

function initializeCardActions() {
    debtorsList.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const action = button.dataset.action;

        const card = button.closest("[data-debtor-card]");

        if (!card) return;

        const debtorId = Number(card.dataset.debtorId);

        if (action === "expand") {
            const details = card.querySelector(
                "[data-card-details]"
            );

            if (!details) return;

            details.hidden = !details.hidden;

            button.innerHTML = details.hidden
                ? `
                    Details
                    <span class="material-symbols-outlined text-base">
                        expand_more
                    </span>
                `
                : `
                    Hide
                    <span class="material-symbols-outlined text-base">
                        expand_less
                    </span>
                `;

            return;
        }

        if (action === "edit") {
            openEditPanel(debtorId);
            return;
        }

        if (action === "payment") {
            openPaymentPanel(debtorId);
        }
    });
}

/* =========================================
   PANEL BUTTONS
========================================= */

function initializePanelButtons() {
    document.getElementById("edit-debtor-close")
        .addEventListener("click", closeEditPanel);

    document.getElementById("edit-debtor-cancel")
        .addEventListener("click", closeEditPanel);

    document.getElementById("record-payment-close")
        .addEventListener("click", closePaymentPanel);

    document.getElementById("record-payment-cancel")
        .addEventListener("click", closePaymentPanel);
}

/* =========================================
   FORM EVENTS
========================================= */

function initializeForms() {
    editForm.addEventListener("submit", saveDebtor);

    paymentForm.addEventListener("submit", submitPayment);

    document.getElementById("payment-amount")
        .addEventListener("input", updateRemainingBalance);
}

/* =========================================
   BOTTOM NAVIGATION
========================================= */

function initializeNavigation() {
    document.querySelectorAll(
        'nav[aria-label="Primary modules"] a[role="tab"]'
    ).forEach(link => {
        link.addEventListener("click", event => {
            const destination = link.getAttribute("href");

            if (!destination) return;

            event.preventDefault();

            document.body.classList.add("is-leaving");

            window.setTimeout(() => {
                window.location.href = destination;
            }, 120);
        });
    });
}

/* =========================================
   INITIALIZE PAGE
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    initializeStatusTabs();
    initializeSearch();
    initializeCardActions();
    initializePaymentMethods();
    initializePanelButtons();
    initializeForms();
    initializeNavigation();

    loadDebtors();
});