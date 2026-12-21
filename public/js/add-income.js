
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD INCOME
   Connects the Add Income page to the
   existing Finance API.

   V1:
   - Preserve existing income API.
   - Preserve category loading.
   - Save directly to the database.
   - No localStorage transactions.
========================================= */

document.addEventListener("DOMContentLoaded", initializeAddIncome);

function initializeAddIncome() {
    const API = "/api/finance";

    const form = document.getElementById("add-income-form");
    const titleInput = document.getElementById("income-title");
    const categorySelect = document.getElementById("income-category");
    const amountInput = document.getElementById("income-amount");
    const dateInput = document.getElementById("income-date");

    const savedBanner = document.getElementById("income-saved-banner");
    const savedText = document.getElementById("income-saved-text");

    const errorBanner = document.getElementById("income-error-banner");
    const errorText = document.getElementById("income-error-text");

    const summaryAmount = document.getElementById("income-summary-amount");
    const summaryMethod = document.getElementById("income-summary-method");

    const paymentTabs = document.querySelectorAll(
        '[role="tab"][data-method]'
    );

    if (
        !form ||
        !titleInput ||
        !categorySelect ||
        !amountInput ||
        !dateInput
    ) {
        console.error("Add Income: Required HTML elements are missing.");
        return;
    }

    let selectedPaymentMethod = "cash";
    let isSaving = false;

    /* =========================================
       DATE AND CURRENCY HELPERS
    ========================================= */

    function todayInKenya() {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Africa/Nairobi",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(new Date());

        const date = {};

        parts.forEach(part => {
            if (part.type !== "literal") {
                date[part.type] = part.value;
            }
        });

        return `${date.year}-${date.month}-${date.day}`;
    }

    function formatKES(value) {
        return new Intl.NumberFormat("en-KE", {
            style: "currency",
            currency: "KES",
            minimumFractionDigits: 2
        }).format(Number(value) || 0);
    }

    /* =========================================
       API REQUEST
    ========================================= */

    async function apiRequest(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                Accept: "application/json",
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...(options.headers || {})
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
            throw new Error("Invalid response from the server.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "The request failed. Please try again."
            );
        }

        return data;
    }

    /* =========================================
       SUCCESS AND ERROR MESSAGES
    ========================================= */

    function hideMessages() {
        if (savedBanner) {
            savedBanner.hidden = true;
        }

        if (errorBanner) {
            errorBanner.hidden = true;
        }
    }

    function showSuccess(message) {
        if (errorBanner) {
            errorBanner.hidden = true;
        }

        if (savedText) {
            savedText.textContent =
                message || "Income recorded successfully.";
        }

        if (savedBanner) {
            savedBanner.hidden = false;
        }
    }

    function showError(message) {
        if (savedBanner) {
            savedBanner.hidden = true;
        }

        if (errorText) {
            errorText.textContent =
                message || "Could not record income. Please try again.";
        }

        if (errorBanner) {
            errorBanner.hidden = false;
        }
    }

    /* =========================================
       PAYMENT METHOD
    ========================================= */

    function updatePaymentTabs() {
        paymentTabs.forEach(tab => {
            const active =
                tab.dataset.method === selectedPaymentMethod;

            tab.setAttribute(
                "aria-selected",
                active ? "true" : "false"
            );

            tab.classList.toggle("bg-win-green-tint", active);
            tab.classList.toggle("text-win-green", active);

            tab.classList.toggle("text-on-surface-muted", !active);
        });
    }

    function selectPaymentMethod(method) {
        if (!["cash", "mpesa"].includes(method)) {
            return;
        }

        selectedPaymentMethod = method;

        updatePaymentTabs();
        updateSummary();
    }

    paymentTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            hideMessages();
            selectPaymentMethod(tab.dataset.method);
        });
    });

    /* =========================================
       LIVE SUMMARY
    ========================================= */

    function updateSummary() {
        const amount = Number(amountInput.value) || 0;

        if (summaryAmount) {
            summaryAmount.textContent = `+${formatKES(amount)}`;
        }

        if (summaryMethod) {
            const methods = {
                cash: "Cash",
                mpesa: "M-PESA"
            };

            summaryMethod.textContent =
                methods[selectedPaymentMethod] || "Cash";
        }
    }

    amountInput.addEventListener("input", () => {
        hideMessages();
        updateSummary();
    });

    /* =========================================
       CUSTOM CATEGORY
    ========================================= */

    let customCategoryInput = document.getElementById(
        "income-custom-category"
    );

    let customCategoryWrapper = document.getElementById(
        "income-custom-category-wrapper"
    );

    if (!customCategoryInput) {
        customCategoryWrapper = document.createElement("div");

        customCategoryWrapper.id = "income-custom-category-wrapper";

        customCategoryWrapper.className =
            "hidden flex flex-col gap-2 mt-3";

        const label = document.createElement("label");

        label.htmlFor = "income-custom-category";
        label.textContent = "Custom category";

        label.className =
            "font-label text-label-md text-on-surface-muted";

        customCategoryInput = document.createElement("input");

        customCategoryInput.id = "income-custom-category";
        customCategoryInput.type = "text";
        customCategoryInput.placeholder = "Enter category";
        customCategoryInput.maxLength = 100;

        customCategoryInput.className =
            "w-full bg-surface-elevated border border-outline rounded-DEFAULT px-gutter-md py-gutter-sm font-body text-body-md text-on-surface placeholder:text-on-surface-subtle focus:border-win-green focus:ring-0 focus:outline-none";

        customCategoryWrapper.append(label, customCategoryInput);

        categorySelect.insertAdjacentElement(
            "afterend",
            customCategoryWrapper
        );
    }

    function updateCustomCategory() {
        const isOther =
            categorySelect.value.trim().toLowerCase() === "other";

        if (customCategoryWrapper) {
            customCategoryWrapper.classList.toggle("hidden", !isOther);
        }

        if (customCategoryInput) {
            customCategoryInput.required = isOther;

            if (!isOther) {
                customCategoryInput.value = "";
            }
        }
    }

    categorySelect.addEventListener("change", () => {
        hideMessages();
        updateCustomCategory();
    });

    customCategoryInput.addEventListener("input", hideMessages);

    /* =========================================
       LOAD INCOME CATEGORIES
    ========================================= */

    async function loadCategories() {
        try {
            const data = await apiRequest(
                `${API}/categories?type=income`
            );

            const predefined = Array.isArray(data.predefined)
                ? data.predefined
                : [];

            const custom = Array.isArray(data.custom)
                ? data.custom
                : [];

            categorySelect.innerHTML = "";

            const placeholder = document.createElement("option");

            placeholder.value = "";
            placeholder.textContent = "Select category";

            categorySelect.appendChild(placeholder);

            const addedCategories = new Set();

            [...predefined, ...custom].forEach(item => {
                const name = typeof item === "string"
                    ? item
                    : item.name || item.category || item.category_name;

                if (!name) return;

                const normalizedName = String(name).trim();

                if (
                    !normalizedName ||
                    addedCategories.has(normalizedName.toLowerCase())
                ) {
                    return;
                }

                addedCategories.add(normalizedName.toLowerCase());

                const option = document.createElement("option");

                option.value = normalizedName;
                option.textContent = normalizedName;

                categorySelect.appendChild(option);
            });

            updateCustomCategory();

        } catch (error) {
            console.error("Income category loading error:", error);

            showError(
                error.message || "Unable to load income categories."
            );
        }
    }

    /* =========================================
       FORM VALIDATION
    ========================================= */

    function validateForm() {
        const description = titleInput.value.trim();
        const category = categorySelect.value.trim();
        const amount = Number(amountInput.value);
        const transactionDate = dateInput.value;

        if (!description) {
            showError("Enter an income source.");
            titleInput.focus();
            return false;
        }

        if (!category) {
            showError("Select an income category.");
            categorySelect.focus();
            return false;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            showError("Enter an amount greater than zero.");
            amountInput.focus();
            return false;
        }

        if (!transactionDate) {
            showError("Select the income date.");
            dateInput.focus();
            return false;
        }

        if (transactionDate > todayInKenya()) {
            showError("Income date cannot be in the future.");
            dateInput.focus();
            return false;
        }

        if (
            category.toLowerCase() === "other" &&
            !customCategoryInput.value.trim()
        ) {
            showError("Enter your custom income category.");
            customCategoryInput.focus();
            return false;
        }

        return true;
    }

    /* =========================================
       SUBMIT INCOME
    ========================================= */

    form.addEventListener("submit", async event => {
        event.preventDefault();

        if (isSaving) return;

        hideMessages();

        if (!validateForm()) return;

        const description = titleInput.value.trim();
        const category = categorySelect.value.trim();
        const amount = Number(amountInput.value);
        const transactionDate = dateInput.value;
        const customCategory = customCategoryInput.value.trim();

        const payload = {
            description,
            category,
            amount,
            transaction_date: transactionDate,
            payment_method: selectedPaymentMethod
        };

        if (category.toLowerCase() === "other") {
            payload.custom_category = customCategory;
        }

        const submitButton = form.querySelector(
            'button[type="submit"]'
        );

        const originalHTML = submitButton
            ? submitButton.innerHTML
            : "";

        try {
            isSaving = true;

            if (submitButton) {
                submitButton.disabled = true;
                submitButton.classList.add("opacity-60", "cursor-not-allowed");

                submitButton.innerHTML = `
                    <span class="material-symbols-outlined" aria-hidden="true">
                        progress_activity
                    </span>
                    <span class="font-label text-label-lg">Saving...</span>
                `;
            }

            const result = await apiRequest(`${API}/income`, {
                method: "POST",
                body: JSON.stringify(payload)
            });

            showSuccess(
                result.message || "Income recorded successfully."
            );

            // Reset the form only after the server confirms success.
            form.reset();

            dateInput.value = todayInKenya();

            selectedPaymentMethod = "cash";

            updatePaymentTabs();
            updateCustomCategory();
            updateSummary();

        } catch (error) {
            console.error("Saving income error:", error);

            showError(
                error.message || "Unable to record income. Please try again."
            );

        } finally {
            isSaving = false;

            if (submitButton) {
                submitButton.disabled = false;
                submitButton.classList.remove(
                    "opacity-60",
                    "cursor-not-allowed"
                );

                submitButton.innerHTML = originalHTML;
            }
        }
    });

    /* =========================================
       INITIALIZE
    ========================================= */

    dateInput.value = dateInput.value || todayInKenya();

    updatePaymentTabs();
    updateCustomCategory();
    updateSummary();

    loadCategories();
}
