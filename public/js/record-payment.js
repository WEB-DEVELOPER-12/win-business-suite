
"use strict";

/* =========================================
   WIN BUSINESS SUITE — RECORD PAYMENT

   Uses the existing debtor payment API.
   Does not change backend calculations.
========================================= */

const API_BASE = "/api";

let currentDebtor = null;
let selectedPaymentMethod = "cash";
let isSubmitting = false;

/* =========================================
   ELEMENTS
========================================= */

const paymentForm = document.getElementById("record-payment-form");
const amountInput = document.getElementById("payment-amount");
const noteInput = document.getElementById("payment-note");
const statusElement = document.getElementById("record-payment-status");
const submitButton = paymentForm?.querySelector('button[type="submit"]');

/* =========================================
   HELPERS
========================================= */

function formatKES(value) {
    return new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    }).format(Number(value || 0));
}

function getKenyaDate() {
    const parts = new Intl.DateTimeFormat("en-GB", {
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

function getDebtorId() {
    const params = new URLSearchParams(window.location.search);
    return Number(params.get("id"));
}

function showStatus(message, type = "error") {
    if (!statusElement) return;

    statusElement.textContent = message;
    statusElement.hidden = false;

    statusElement.classList.remove(
        "text-error",
        "text-win-green",
        "text-warning"
    );

    statusElement.classList.add(
        type === "success"
            ? "text-win-green"
            : "text-error"
    );
}

function hideStatus() {
    if (!statusElement) return;

    statusElement.textContent = "";
    statusElement.hidden = true;
}

/* =========================================
   API REQUEST
========================================= */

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
   LOAD DEBTOR
========================================= */

async function loadDebtor() {
    const debtorId = getDebtorId();

    if (!Number.isInteger(debtorId) || debtorId <= 0) {
        showStatus("Invalid debtor ID.");
        if (submitButton) submitButton.disabled = true;
        return;
    }

    try {
        const response = await apiRequest(
            `/debtors/${debtorId}`
        );

        if (!response.debtor) {
            throw new Error("Debtor information could not be loaded.");
        }

        currentDebtor = response.debtor;

        displayDebtor();

        updateRemainingBalance();

    } catch (error) {
        console.error("Loading debtor failed:", error);

        showStatus(error.message);

        if (submitButton) {
            submitButton.disabled = true;
        }
    }
}

/* =========================================
   DISPLAY DEBTOR
========================================= */

function displayDebtor() {
    if (!currentDebtor) return;

    const nameElement = document.getElementById("pay-debtor-name");
    const metaElement = document.getElementById("pay-debtor-meta");
    const unpaidElement = document.getElementById("pay-debtor-unpaid");
    const paidElement = document.getElementById("pay-debtor-paid");

    const balance = Number(currentDebtor.balance || 0);
    const paid = Number(currentDebtor.total_paid || 0);

    if (nameElement) {
        nameElement.textContent =
            currentDebtor.full_name || "Unknown customer";
    }

    if (metaElement) {
        metaElement.textContent =
            currentDebtor.phone || "No phone number";
    }

    if (unpaidElement) {
        unpaidElement.textContent = `Unpaid ${formatKES(balance)}`;
    }

    if (paidElement) {
        paidElement.textContent = `Paid ${formatKES(paid)}`;
    }

    if (balance <= 0) {
        showStatus("This customer has no outstanding balance.", "success");

        if (submitButton) {
            submitButton.disabled = true;
        }
    }
}

/* =========================================
   PAYMENT METHOD
========================================= */

function initializePaymentMethods() {
    const buttons = document.querySelectorAll("[data-method]");

    buttons.forEach(button => {
        button.addEventListener("click", () => {
            const method = String(
                button.dataset.method || ""
            ).toLowerCase();

            if (!["cash", "mpesa"].includes(method)) {
                return;
            }

            selectedPaymentMethod = method;

            updatePaymentMethodButtons();
            hideStatus();
        });
    });

    updatePaymentMethodButtons();
}

function updatePaymentMethodButtons() {
    document.querySelectorAll("[data-method]").forEach(button => {
        const method = String(
            button.dataset.method || ""
        ).toLowerCase();

        const active = method === selectedPaymentMethod;

        button.setAttribute(
            "aria-pressed",
            active ? "true" : "false"
        );

        button.classList.toggle("bg-win-green-tint", active);
        button.classList.toggle("text-win-green", active);
        button.classList.toggle("border-win-green", active);

        button.classList.toggle("bg-surface-elevated", !active);
        button.classList.toggle("border-outline", !active);
    });
}

/* =========================================
   REMAINING BALANCE PREVIEW
========================================= */

function updateRemainingBalance() {
    if (!currentDebtor) return;

    const amount = Number(amountInput?.value || 0);
    const balance = Number(currentDebtor.balance || 0);

    const display = document.getElementById("remaining-balance");

    if (!display) return;

    if (!Number.isFinite(amount) || amount <= 0) {
        display.textContent = formatKES(balance);
        display.classList.remove("text-error", "text-win-green");
        return;
    }

    const remaining = balance - amount;

    if (remaining > 0) {
        display.textContent = formatKES(remaining);
        display.classList.remove("text-error", "text-win-green");
        display.classList.add("text-warning");
    } else if (remaining === 0) {
        display.textContent = formatKES(0);
        display.classList.remove("text-error", "text-warning");
        display.classList.add("text-win-green");
    } else {
        display.textContent =
            `Customer credit: ${formatKES(Math.abs(remaining))}`;

        display.classList.remove("text-warning", "text-win-green");
        display.classList.add("text-error");
    }
}

/* =========================================
   DETERMINE PAYMENT TYPE
========================================= */

function getPaymentType(amount, balance) {
    const roundedAmount = Math.round(amount * 100);
    const roundedBalance = Math.round(balance * 100);

    if (roundedAmount > roundedBalance) {
        return "overpayment";
    }

    if (roundedAmount === roundedBalance) {
        return "full";
    }

    return "partial";
}

/* =========================================
   SUBMIT PAYMENT
========================================= */

async function submitPayment(event) {
    event.preventDefault();

    if (!currentDebtor || isSubmitting) return;

    hideStatus();

    const debtorId = Number(currentDebtor.id);
    const amount = Number(amountInput?.value);
    const balance = Number(currentDebtor.balance || 0);
    const notes = noteInput?.value.trim() || "";

    if (!Number.isFinite(amount) || amount <= 0) {
        showStatus("Enter a valid payment amount.");
        return;
    }

    if (balance <= 0) {
        showStatus("This customer has no outstanding balance.");
        return;
    }

    const paymentType = getPaymentType(amount, balance);

    isSubmitting = true;

    const originalText = submitButton?.textContent || "Confirm Payment";

    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Processing...";
    }

    try {
        const response = await apiRequest(
            `/debtors/${debtorId}/payments`,
            {
                method: "POST",
                body: JSON.stringify({
                    amount,
                    payment_type: paymentType,
                    payment_method: selectedPaymentMethod,
                    payment_date: getKenyaDate(),
                    notes
                })
            }
        );

        if (!response.success) {
            throw new Error(
                response.message || "Payment could not be recorded."
            );
        }

        const payment = response.payment || {};

        const newBalance = Number(
            payment.new_balance ?? Math.max(0, balance - amount)
        );

        currentDebtor.balance = newBalance;
        currentDebtor.total_paid =
            Number(currentDebtor.total_paid || 0) + amount;

        currentDebtor.customer_credit = Number(
            payment.customer_credit || 0
        );

        currentDebtor.net_balance = Number(
            payment.net_balance ?? newBalance
        );

        displayDebtor();

        if (amountInput) {
            amountInput.value = "";
        }

        if (noteInput) {
            noteInput.value = "";
        }

        updateRemainingBalance();

        showStatus(
            response.message || "Payment recorded successfully.",
            "success"
        );

    } catch (error) {
        console.error("Recording payment failed:", error);

        showStatus(error.message || "Could not record payment.");

    } finally {
        isSubmitting = false;

        if (submitButton) {
            submitButton.disabled =
                !currentDebtor || Number(currentDebtor.balance || 0) <= 0;

            submitButton.textContent = originalText;
        }
    }
}

/* =========================================
   FORM EVENTS
========================================= */

function initializeForm() {
    if (!paymentForm) {
        console.error("Record payment form is missing.");
        return;
    }

    paymentForm.addEventListener("submit", submitPayment);

    amountInput?.addEventListener("input", () => {
        updateRemainingBalance();
        hideStatus();
    });

    noteInput?.addEventListener("input", hideStatus);
}

/* =========================================
   INITIALIZE
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    initializePaymentMethods();
    initializeForm();

    loadDebtor();
});
