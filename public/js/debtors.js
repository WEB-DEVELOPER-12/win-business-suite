
"use strict";

/* =========================================
   WIN BUSINESS SUITE — DEBTORS PAGE
   Redesigned black-and-green UI

   V1 RULE:
   Each card represents one debt transaction.
   Payments and balances remain customer-level.
   Delete remains inactive in V1.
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
const debtorTemplate = document.getElementById("debtor-row-template");

const editPanel = document.getElementById("edit-debtor-panel");
const editForm = document.getElementById("edit-debtor-form");

const paymentPanel = document.getElementById("record-payment-panel");
const paymentForm = document.getElementById("record-payment-form");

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
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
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

function appendDebtorCard(debtor, transaction) {
    const fragment = debtorTemplate.content.cloneNode(true);

    const card = fragment.querySelector("[data-debtor-row]");

    if (!card) {
        console.error("The debtor template is missing [data-debtor-row].");
        return;
    }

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

    const transactionNumber =
        transaction?.transaction_number || "";

    const transactionId = transaction
        ? Number(transaction.id)
        : 0;

    /* Card identity and filtering attributes */

    card.dataset.status = isPaid ? "Paid" : "Unpaid";
    card.dataset.name = name.toLowerCase();
    card.dataset.debtorId = String(debtorId);
    card.dataset.transactionId = String(transactionId);

    /* Main card information */

    setText(card, "[data-debtor-name]", name);
    setText(card, "[data-debtor-amount]", formatKES(transactionTotal));
    setText(card, "[data-debtor-due]", dueDate);
    setText(card, "[data-debtor-detail-amount]", formatKES(transactionTotal));

    const statusElement = card.querySelector("[data-debtor-status]");

    if (statusElement) {
        statusElement.textContent = isPaid ? "Paid" : "Unpaid";

        statusElement.classList.toggle("bg-win-green-tint", isPaid);
        statusElement.classList.toggle("text-win-green", isPaid);
        statusElement.classList.toggle("text-warning", !isPaid);
    }

    /* Customer-level information in the expanded details */

    const amountElement = card.querySelector("[data-debtor-amount]");

    if (amountElement) {
        amountElement.classList.toggle("text-win-green", isPaid);
        amountElement.classList.toggle("text-warning", !isPaid);
    }

    /* Transaction items */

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

    /* Transaction date and reference */

    const dateElement = card.querySelector("[data-debtor-date]");

    if (dateElement) {
        dateElement.textContent = transactionNumber
            ? `${transactionDate} · ${transactionNumber}`
            : transactionDate;
    }

    /* Customer-level paid and unpaid figures */

    const paidElement = card.querySelector("[data-debtor-paid]");
    const balanceElement = card.querySelector("[data-debtor-balance]");

    if (paidElement) {
        paidElement.textContent = formatKES(paid);
    }

    if (balanceElement) {
        balanceElement.textContent = formatKES(balance);
    }

    /* Transaction note */

    const noteElement = card.querySelector("[data-debtor-note]");

    if (noteElement) {
        if (transaction?.notes) {
            noteElement.hidden = false;
            noteElement.textContent = transaction.notes;
        } else {
            noteElement.hidden = true;
        }
    }

    /* Action buttons */

    setActionData(card, '[data-action="payment"]', debtorId);
    setActionData(card, '[data-action="edit"]', debtorId);
    setActionData(card, '[data-action="whatsapp"]', debtorId);
    setActionData(card, '[data-action="delete"]', debtorId);

    const paymentButton = card.querySelector(
        '[data-action="payment"]'
    );

    if (paymentButton) {
        paymentButton.disabled = balance <= 0;

        if (balance <= 0) {
            paymentButton.setAttribute("aria-disabled", "true");
        } else {
            paymentButton.removeAttribute("aria-disabled");
        }
    }

    /* WhatsApp action */

    const whatsappButton = card.querySelector(
        '[data-action="whatsapp"]'
    );

    const phoneNumber = normalizePhone(debtor.phone);

    if (whatsappButton) {
        whatsappButton.disabled = !phoneNumber;

        if (!phoneNumber) {
            whatsappButton.setAttribute("aria-disabled", "true");
        } else {
            whatsappButton.removeAttribute("aria-disabled");
        }
    }

    /* Delete stays inactive in V1 */

    const deleteButton = card.querySelector(
        '[data-action="delete"]'
    );

    if (deleteButton) {
        deleteButton.disabled = true;
        deleteButton.setAttribute("aria-disabled", "true");
        deleteButton.title = "Delete is not available in V1";
    }

    /* Expandable details */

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
    if (editPanel) editPanel.hidden = true;
    selectedDebtor = null;
}

function closePaymentPanel() {
    if (paymentPanel) paymentPanel.hidden = true;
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

        button.classList.toggle("bg-win-green-tint", active);
        button.classList.toggle("text-win-green", active);
        button.classList.toggle("border-win-green", active);

        button.classList.toggle("bg-surface-elevated", !active);
        button.classList.toggle("text-on-surface-muted", !active);
        button.classList.toggle("border-outline", !active);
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

    display.classList.toggle("text-error", remaining < 0);
    display.classList.toggle(
        "text-warning",
        remaining >= 0 && remaining > 0
    );
    display.classList.toggle("text-win-green", remaining === 0);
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
    if (!debtorsList) return;

    debtorsList.addEventListener("click", event => {
        const actionElement = event.target.closest("[data-action]");
        const toggleButton = event.target.closest("[data-debtor-toggle]");

        const card = event.target.closest("[data-debtor-row]");

        if (!card) return;

        const debtorId = Number(card.dataset.debtorId);

        /* Expand / collapse card */

        if (toggleButton) {
            const details = card.querySelector(
                "[data-debtor-details]"
            );

            if (!details) return;

            details.hidden = !details.hidden;

            toggleButton.setAttribute(
                "aria-expanded",
                details.hidden ? "false" : "true"
            );

            const label = toggleButton.querySelector(
                "[data-toggle-label]"
            );

            if (label) {
                label.textContent = details.hidden
                    ? "Details"
                    : "Hide";
            }

            const icon = toggleButton.querySelector(
                ".material-symbols-outlined"
            );

            if (icon) {
                icon.textContent = details.hidden
                    ? "expand_more"
                    : "expand_less";
            }

            return;
        }

        if (!actionElement) return;

        const action = actionElement.dataset.action;

        if (action === "edit") {
            openEditPanel(debtorId);
            return;
        }

        if (action === "payment") {
            if (!actionElement.disabled) {
                openPaymentPanel(debtorId);
            }
            return;
        }

        if (action === "whatsapp") {
            const debtor = debtors.find(
                item => getDebtorId(item) === debtorId
            );

            if (!debtor) return;

            const phoneNumber = normalizePhone(debtor.phone);

            if (phoneNumber) {
                window.open(
                    `https://wa.me/${phoneNumber}`,
                    "_blank",
                    "noopener,noreferrer"
                );
            }

            return;
        }

        if (action === "delete") {
            /* Delete is intentionally inactive in V1. */
            return;
        }
    });
}

/* =========================================
   PANEL BUTTONS
========================================= */

function initializePanelButtons() {
    document.getElementById("edit-debtor-close")
        ?.addEventListener("click", closeEditPanel);

    document.getElementById("edit-debtor-cancel")
        ?.addEventListener("click", closeEditPanel);

    document.getElementById("record-payment-close")
        ?.addEventListener("click", closePaymentPanel);

    document.getElementById("record-payment-cancel")
        ?.addEventListener("click", closePaymentPanel);
}

/* =========================================
   FORM EVENTS
========================================= */

function initializeForms() {
    if (editForm) {
        editForm.addEventListener("submit", saveDebtor);
    }

    if (paymentForm) {
        paymentForm.addEventListener("submit", submitPayment);
    }

    document.getElementById("payment-amount")
        ?.addEventListener("input", updateRemainingBalance);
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

    loadDebtors().catch(() => {
        /* Error is already displayed by loadDebtors(). */
    });
});
