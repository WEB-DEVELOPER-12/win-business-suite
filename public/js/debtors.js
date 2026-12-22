
"use strict";

/* =========================================
   WIN BUSINESS SUITE — DEBTORS PAGE

   V1:
   - Each card represents one debt transaction.
   - Payments and balances remain customer-level.
   - Delete permanently removes the debtor.
   - Record Payment opens a separate page.
========================================= */

const API_BASE = "/api";

let debtors = [];
let debtorTransactions = new Map();
let activeStatus = "all";
let activeSearch = "";
let debtorPendingDeletion = null;
let isDeletingDebtor = false;

/* =========================================
   ELEMENTS
========================================= */

const debtorsSearch = document.getElementById("debtors-search");
const debtorsList = document.getElementById("debtors-list");
const debtorsEmpty = document.getElementById("debtors-empty");
const debtorTemplate = document.getElementById("debtor-row-template");

const deleteConfirm = document.getElementById("delete-debtor-confirm");
const deleteTarget = document.getElementById("delete-debtor-target");
const deleteYes = document.getElementById("delete-debtor-yes");
const deleteNo = document.getElementById("delete-debtor-no");

/* =========================================
   GENERAL HELPERS
========================================= */

function formatKES(value) {
    return new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    }).format(Number(value || 0));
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
    return debtor.full_name ||
        debtor.customer_name ||
        "Unknown customer";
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
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    if (response.status === 401) {
        window.location.href = "/login.html";

        throw new Error(
            "Your session has expired. Please log in again."
        );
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
    if (!debtorsList || !debtorsEmpty) return;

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

        throw error;
    }
}

/* =========================================
   PULL TO REFRESH
========================================= */

window.refreshDebtors = async function () {
    await loadDebtors();
};

/* =========================================
   SUMMARY CARDS
========================================= */

function updateSummary() {
    const summary = document.querySelector(
        '[aria-label="Debtors Summary"]'
    );

    if (!summary) return;

    const paidElement = summary.querySelector(
        "div:first-child p"
    );

    const unpaidElement = summary.querySelector(
        "div:last-child p"
    );

    const totalPaid = debtors.reduce(
        (total, debtor) => total + getTotalPaid(debtor),
        0
    );

    const totalUnpaid = debtors.reduce(
        (total, debtor) => total + getBalance(debtor),
        0
    );

    if (paidElement) {
        paidElement.textContent = formatKES(totalPaid);
    }

    if (unpaidElement) {
        unpaidElement.textContent = formatKES(totalUnpaid);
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
            status === activeStatus;

        return matchesSearch && matchesStatus;
    });
}

/* =========================================
   RENDER DEBTORS
========================================= */

function renderDebtors() {
    if (!debtorsList || !debtorsEmpty || !debtorTemplate) {
        console.error("Debtors list or card template is missing.");
        return;
    }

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
            appendDebtorCard(debtor, null);
            return;
        }

        transactions.forEach(transaction => {
            appendDebtorCard(debtor, transaction);
        });
    });
}

/* =========================================
   CARD TEMPLATE HELPERS
========================================= */

function setText(card, selector, value) {
    const element = card.querySelector(selector);

    if (element) {
        element.textContent = value ?? "";
    }
}

function setActionData(card, selector, debtorId) {
    const element = card.querySelector(selector);

    if (element) {
        element.dataset.debtorId = String(debtorId);
    }
}

/* =========================================
   APPEND DEBTOR CARD
========================================= */

function appendDebtorCard(debtor, transaction) {
    const fragment = debtorTemplate.content.cloneNode(true);

    const card = fragment.querySelector("[data-debtor-row]");

    if (!card) {
        console.error("The debtor template is missing [data-debtor-row].");
        return;
    }

    const debtorId = getDebtorId(debtor);
    const name = getDebtorName(debtor);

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

    const transactionNumber =
        transaction?.transaction_number || "";

    const transactionId = transaction
        ? Number(transaction.id)
        : 0;

    card.dataset.status = isPaid ? "Paid" : "Unpaid";
    card.dataset.name = name.toLowerCase();
    card.dataset.debtorId = String(debtorId);
    card.dataset.transactionId = String(transactionId);

    setText(card, "[data-debtor-name]", name);
    setText(card, "[data-debtor-amount]", formatKES(transactionTotal));
    setText(card, "[data-debtor-due]", dueDate);
    setText(card, "[data-debtor-detail-amount]", formatKES(transactionTotal));

    setText(
        card,
        "[data-debtor-initial]",
        name.charAt(0).toUpperCase()
    );

    const statusElement = card.querySelector("[data-debtor-status]");

    if (statusElement) {
        statusElement.textContent = isPaid ? "Paid" : "Unpaid";

        statusElement.classList.toggle("bg-win-green-tint", isPaid);
        statusElement.classList.toggle("text-win-green", isPaid);
        statusElement.classList.toggle("text-warning", !isPaid);
    }

    const amountElement = card.querySelector("[data-debtor-amount]");

    if (amountElement) {
        amountElement.classList.toggle("text-win-green", isPaid);
        amountElement.classList.toggle("text-warning", !isPaid);
    }

    const progressLabel = card.querySelector(
        "[data-debtor-progress-label]"
    );

    const progressBar = card.querySelector(
        "[data-debtor-progress-bar]"
    );

    const totalRecorded = getTotalDebt(debtor);

    const paidPercentage = totalRecorded > 0
        ? Math.min(100, Math.max(0, (paid / totalRecorded) * 100))
        : 0;

    if (progressLabel) {
        progressLabel.textContent =
            `${Math.round(paidPercentage)}% paid`;
    }

    if (progressBar) {
        progressBar.style.width = `${paidPercentage}%`;
    }

    const itemsContainer = card.querySelector("[data-debtor-items]");

    if (itemsContainer) {
        const items = Array.isArray(transaction?.items)
            ? transaction.items
            : [];

        if (items.length) {
            itemsContainer.innerHTML = items.map(item => {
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
            }).join("");
        } else {
            itemsContainer.textContent =
                "No product details available.";
        }
    }

    const dateElement = card.querySelector("[data-debtor-date]");

    if (dateElement) {
        dateElement.textContent = transactionNumber
            ? `${transactionDate} · ${transactionNumber}`
            : transactionDate;
    }

    setText(card, "[data-debtor-paid]", formatKES(paid));
    setText(card, "[data-debtor-remaining]", formatKES(balance));
    setText(card, "[data-debtor-balance]", formatKES(balance));

    const noteElement = card.querySelector("[data-debtor-note]");

    if (noteElement) {
        if (transaction?.notes) {
            noteElement.hidden = false;
            noteElement.textContent = transaction.notes;
        } else {
            noteElement.hidden = true;
        }
    }

    /* =====================================
       ACTION BUTTONS
    ===================================== */

    setActionData(card, '[data-action="payment"]', debtorId);
    setActionData(card, '[data-action="call"]', debtorId);
    setActionData(card, '[data-action="whatsapp"]', debtorId);
    setActionData(card, '[data-action="delete"]', debtorId);

    /* Record Payment: always clickable */

    const paymentButton = card.querySelector(
        '[data-action="payment"]'
    );

    if (paymentButton) {
        paymentButton.disabled = false;
        paymentButton.removeAttribute("aria-disabled");
        paymentButton.title = "Record Payment";
    }

    /* Call: enable when a phone number exists */

    const phoneNumber = normalizePhone(debtor.phone);

    const callButton = card.querySelector(
        '[data-action="call"]'
    );

    if (callButton) {
        callButton.disabled = false;
        callButton.removeAttribute("aria-disabled");
        callButton.title = phoneNumber
            ? "Call debtor"
            : "No phone number available";
    }

    /* WhatsApp */

    const whatsappButton = card.querySelector(
        '[data-action="whatsapp"]'
    );

    if (whatsappButton) {
        whatsappButton.disabled = !phoneNumber;

        whatsappButton.setAttribute(
            "aria-disabled",
            phoneNumber ? "false" : "true"
        );
    }

    /* Delete */

    const deleteButton = card.querySelector(
        '[data-action="delete"]'
    );

    if (deleteButton) {
        deleteButton.disabled = false;
        deleteButton.removeAttribute("aria-disabled");
        deleteButton.title = "Delete debtor";
    }

    const details = card.querySelector("[data-debtor-details]");

    if (details) {
        details.hidden = true;
    }

    const toggle = card.querySelector("[data-debtor-toggle]");

    if (toggle) {
        toggle.setAttribute("aria-expanded", "false");
    }

    debtorsList.appendChild(fragment);
}

/* =========================================
   STATUS TABS
========================================= */

function initializeStatusTabs() {
    const tabs = document.querySelectorAll(
        '[data-status][role="tab"]'
    );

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

                item.classList.toggle("bg-win-green-tint", active);
                item.classList.toggle("text-win-green", active);
                item.classList.toggle("text-on-surface-muted", !active);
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
   DELETE CONFIRMATION
========================================= */

function openDeleteConfirmation(debtorId) {
    const debtor = debtors.find(
        item => getDebtorId(item) === Number(debtorId)
    );

    if (!debtor) {
        showNotice("Debtor could not be found.");
        return;
    }

    if (!deleteConfirm || !deleteYes || !deleteNo) {
        showNotice("Delete confirmation panel is missing.");
        return;
    }

    debtorPendingDeletion = debtor;

    if (deleteTarget) {
        deleteTarget.textContent = getDebtorName(debtor);
    }

    deleteConfirm.hidden = false;

    deleteConfirm.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

function closeDeleteConfirmation() {
    if (isDeletingDebtor) return;

    if (deleteConfirm) {
        deleteConfirm.hidden = true;
    }

    debtorPendingDeletion = null;
}

/* =========================================
   DELETE DEBTOR
========================================= */

async function confirmDeleteDebtor() {
    if (!debtorPendingDeletion || isDeletingDebtor) {
        return;
    }

    const debtorId = getDebtorId(debtorPendingDeletion);
    const debtorName = getDebtorName(debtorPendingDeletion);

    isDeletingDebtor = true;

    const originalText = deleteYes
        ? deleteYes.textContent
        : "Delete";

    if (deleteYes) {
        deleteYes.disabled = true;
        deleteYes.textContent = "Deleting...";
    }

    if (deleteNo) {
        deleteNo.disabled = true;
    }

    try {
        await apiRequest(`/debtors/${debtorId}`, {
            method: "DELETE"
        });

        debtors = debtors.filter(
            debtor => getDebtorId(debtor) !== debtorId
        );

        debtorTransactions.delete(debtorId);
        debtorPendingDeletion = null;

        if (deleteConfirm) {
            deleteConfirm.hidden = true;
        }

        updateSummary();
        renderDebtors();

        showNotice(
            `${debtorName} was deleted successfully.`,
            "success"
        );

        await loadDebtors();

    } catch (error) {
        console.error("Deleting debtor failed:", error);
        showNotice(error.message || "Could not delete this debtor.");

    } finally {
        isDeletingDebtor = false;

        if (deleteYes) {
            deleteYes.disabled = false;
            deleteYes.textContent = originalText;
        }

        if (deleteNo) {
            deleteNo.disabled = false;
        }
    }
}

function initializeDeleteConfirmation() {
    deleteYes?.addEventListener("click", confirmDeleteDebtor);
    deleteNo?.addEventListener("click", closeDeleteConfirmation);
}

/* =========================================
   CARD ACTIONS
========================================= */

function initializeCardActions() {
    if (!debtorsList) return;

    debtorsList.addEventListener("click", event => {
        const actionElement = event.target.closest("[data-action]");
        const toggleButton = event.target.closest("[data-debtor-toggle]");
        const card = event.target.closest("[data-debtor-row]");

        if (!card) return;

        /* Expand / collapse card */

        if (toggleButton) {
            const details = card.querySelector("[data-debtor-details]");

            if (!details) return;

            details.hidden = !details.hidden;

            toggleButton.setAttribute(
                "aria-expanded",
                details.hidden ? "false" : "true"
            );

            return;
        }

        if (!actionElement || actionElement.disabled) return;

        const action = actionElement.dataset.action;

        const debtorId = Number(
            actionElement.dataset.debtorId ||
            card.dataset.debtorId
        );

        if (!debtorId) {
            showNotice("Could not identify this debtor.");
            return;
        }

        /* Record Payment */

        if (action === "payment") {
            event.preventDefault();
            event.stopPropagation();

            window.location.assign(
                `/record-payment.html?id=${encodeURIComponent(debtorId)}`
            );

            return;
        }

        /* Call */

        if (action === "call") {
            event.preventDefault();
            event.stopPropagation();

            const debtor = debtors.find(
                item => getDebtorId(item) === debtorId
            );

            const phone = String(debtor?.phone || "").trim();
            const dialNumber = phone.replace(/[^\d+]/g, "");

            if (!dialNumber) {
                showNotice("This debtor has no phone number.");
                return;
            }

            window.location.href = `tel:${dialNumber}`;

            return;
        }

        /* WhatsApp */

        if (action === "whatsapp") {
            event.preventDefault();
            event.stopPropagation();

            const debtor = debtors.find(
                item => getDebtorId(item) === debtorId
            );

            const phoneNumber = normalizePhone(debtor?.phone);

            if (phoneNumber) {
                window.open(
                    `https://wa.me/${phoneNumber}`,
                    "_blank",
                    "noopener,noreferrer"
                );
            } else {
                showNotice("This debtor has no valid phone number.");
            }

            return;
        }

        /* Delete */

        if (action === "delete") {
            event.preventDefault();
            event.stopPropagation();

            openDeleteConfirmation(debtorId);
        }
    });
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
    initializeDeleteConfirmation();
    initializeNavigation();

    loadDebtors().catch(() => {
        /* Error is already displayed by loadDebtors(). */
    });
});
