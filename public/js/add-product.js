
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD PRODUCT
   V1: Add a product to existing inventory.
========================================= */

const API_BASE = "/api";

const elements = {};

let availableCategories = [];
let isSaving = false;

/* =========================================
   INITIALIZE PAGE
========================================= */

document.addEventListener("DOMContentLoaded", initializeAddProduct);

function initializeAddProduct() {
    elements.form = document.getElementById("add-product-form");

    elements.name = document.getElementById("product-name");

    elements.categorySelect = document.getElementById("product-category-select");
    elements.categoryCustom = document.getElementById("product-category");
    elements.categoryCustomWrap = document.getElementById("product-category-custom-wrap");

    elements.stock = document.getElementById("product-stock");
    elements.alert = document.getElementById("product-alert");

    elements.buy = document.getElementById("product-buy");
    elements.sell = document.getElementById("product-sell");

    elements.profit = document.getElementById("unit-profit");

    elements.minus = document.getElementById("stock-minus");
    elements.plus = document.getElementById("stock-plus");

    elements.banner = document.getElementById("product-saved-banner");
    elements.bannerText = document.getElementById("product-saved-text");

    elements.submitButton = elements.form?.querySelector(
        'button[type="submit"]'
    );

    if (!elements.form) {
        console.error("Add Product form not found.");
        return;
    }

    /* Stock controls */

    elements.minus?.addEventListener("click", () => {
        const current = getInteger(elements.stock.value);
        elements.stock.value = Math.max(0, current - 1);
    });

    elements.plus?.addEventListener("click", () => {
        const current = getInteger(elements.stock.value);
        elements.stock.value = current + 1;
    });

    /* Live profit calculation */

    elements.buy?.addEventListener("input", updateProfit);
    elements.sell?.addEventListener("input", updateProfit);

    /* Category selection */

    elements.categorySelect?.addEventListener("change", updateCategoryField);

    /* Hide old message when editing */

    elements.form.addEventListener("input", hideMessage);

    /* Save product */

    elements.form.addEventListener("submit", saveProduct);

    updateCategoryField();
    updateProfit();

    loadCategories();
}

/* =========================================
   API REQUEST
========================================= */

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_BASE}${endpoint}`, {
        credentials: "same-origin",
        ...options,
        headers: {
            ...(options.body
                ? { "Content-Type": "application/json" }
                : {}),
            ...(options.headers || {})
        }
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (response.status === 401) {
        window.location.href = "/login.html";
        throw new Error("Your session has expired. Please log in again.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.message || "Something went wrong. Please try again."
        );
    }

    return data;
}

/* =========================================
   LOAD BUSINESS CATEGORIES
========================================= */

async function loadCategories() {
    try {
        const data = await apiRequest("/categories");

        availableCategories = Array.isArray(data.categories)
            ? data.categories
            : [];

    } catch (error) {
        console.error("Category loading error:", error);

        showMessage(
            "Could not load your business categories. Please refresh and try again.",
            "error"
        );
    }
}

/* =========================================
   CATEGORY FIELD
========================================= */

function updateCategoryField() {
    if (!elements.categorySelect || !elements.categoryCustomWrap) {
        return;
    }

    const isOther = elements.categorySelect.value === "__other__";

    elements.categoryCustomWrap.hidden = !isOther;

    if (isOther) {
        elements.categoryCustom?.focus();
    } else if (elements.categoryCustom) {
        elements.categoryCustom.value = elements.categorySelect.value;
    }
}

function getSelectedCategoryName() {
    const selectedCategory = elements.categorySelect?.value || "";

    if (selectedCategory === "__other__") {
        return elements.categoryCustom?.value.trim() || "";
    }

    return selectedCategory.trim();
}

/* =========================================
   FIND CATEGORY ID
========================================= */

function getCategoryId(categoryName) {
    const cleanName = categoryName.trim();

    if (!cleanName) {
        throw new Error("Please select a product category.");
    }

    const category = availableCategories.find(item =>
        String(item.name || "").trim().toLowerCase() ===
        cleanName.toLowerCase()
    );

    if (!category) {
        throw new Error(
            `"${cleanName}" is not an existing category in your business. Please select an existing category.`
        );
    }

    return Number(category.id);
}

/* =========================================
   LIVE PROFIT CALCULATION
========================================= */

function updateProfit() {
    if (!elements.buy || !elements.sell || !elements.profit) {
        return;
    }

    const buyingPrice = getNumber(elements.buy.value);
    const sellingPrice = getNumber(elements.sell.value);

    const profit = sellingPrice - buyingPrice;

    elements.profit.textContent =
        `${profit >= 0 ? "+" : "-"}KES ${Math.abs(profit).toLocaleString("en-KE", {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        })}`;

    elements.profit.classList.toggle("text-win-green", profit >= 0);
    elements.profit.classList.toggle("text-error", profit < 0);
}

/* =========================================
   VALIDATION HELPERS
========================================= */

function getNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function getInteger(value) {
    const number = Number.parseInt(value, 10);
    return Number.isFinite(number) ? number : 0;
}

function validateNumber(value, label, wholeNumber = false) {
    if (value === "" || value === null || value === undefined) {
        throw new Error(`${label} is required.`);
    }

    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
        throw new Error(
            `${label} must be a valid non-negative number.`
        );
    }

    if (wholeNumber && !Number.isInteger(number)) {
        throw new Error(`${label} must be a whole number.`);
    }

    return number;
}

/* =========================================
   SUCCESS AND ERROR MESSAGES
========================================= */

function showMessage(message, type = "success") {
    if (!elements.banner || !elements.bannerText) {
        return;
    }

    elements.banner.hidden = false;
    elements.bannerText.textContent = message;

    const icon = elements.banner.querySelector(
        ".material-symbols-outlined"
    );

    elements.banner.classList.remove(
        "bg-win-green-tint",
        "border-win-green",
        "bg-surface-elevated",
        "border-error"
    );

    elements.bannerText.classList.remove(
        "text-win-green",
        "text-error"
    );

    if (type === "error") {
        elements.banner.classList.add(
            "bg-surface-elevated",
            "border",
            "border-error"
        );

        elements.bannerText.classList.add("text-error");

        if (icon) {
            icon.textContent = "error";
            icon.classList.remove("text-win-green");
            icon.classList.add("text-error");
        }
    } else {
        elements.banner.classList.add(
            "bg-win-green-tint",
            "border",
            "border-win-green"
        );

        elements.bannerText.classList.add("text-win-green");

        if (icon) {
            icon.textContent = "check_circle";
            icon.classList.remove("text-error");
            icon.classList.add("text-win-green");
        }
    }

    elements.banner.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });
}

function hideMessage() {
    if (elements.banner) {
        elements.banner.hidden = true;
    }
}

/* =========================================
   RESET FORM AFTER SUCCESS
========================================= */

function resetProductForm() {
    elements.form.reset();

    if (elements.stock) elements.stock.value = "0";
    if (elements.alert) elements.alert.value = "0";
    if (elements.buy) elements.buy.value = "0";
    if (elements.sell) elements.sell.value = "0";

    updateCategoryField();
    updateProfit();
}

/* =========================================
   SAVE PRODUCT
========================================= */

async function saveProduct(event) {
    event.preventDefault();

    if (isSaving) {
        return;
    }

    hideMessage();

    try {
        const productName = elements.name.value.trim();

        if (!productName) {
            throw new Error("Product name is required.");
        }

        const categoryName = getSelectedCategoryName();
        const categoryId = getCategoryId(categoryName);

        const stockQuantity = validateNumber(
            elements.stock.value,
            "Opening stock",
            true
        );

        const lowStockLevel = validateNumber(
            elements.alert.value,
            "Low stock alert",
            true
        );

        const buyingPrice = validateNumber(
            elements.buy.value,
            "Buying price"
        );

        const sellingPrice = validateNumber(
            elements.sell.value,
            "Selling price"
        );

        const payload = {
            product_name: productName,
            category_id: categoryId,
            stock_quantity: stockQuantity,
            low_stock_level: lowStockLevel,
            buying_price: buyingPrice,
            selling_price: sellingPrice
        };

        isSaving = true;

        if (elements.submitButton) {
            elements.submitButton.disabled = true;

            elements.submitButton.classList.add(
                "opacity-60",
                "cursor-not-allowed"
            );

            elements.submitButton.innerHTML = `
                <span class="material-symbols-outlined animate-spin" aria-hidden="true">
                    progress_activity
                </span>
                <span>Saving Product...</span>
            `;
        }

        const result = await apiRequest("/inventory", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        showMessage(
            result.message || `${productName} saved to inventory.`,
            "success"
        );

        resetProductForm();

    } catch (error) {
        console.error("Product saving error:", error);

        showMessage(
            error.message || "Could not save product. Please try again.",
            "error"
        );

    } finally {
        isSaving = false;

        if (elements.submitButton) {
            elements.submitButton.disabled = false;

            elements.submitButton.classList.remove(
                "opacity-60",
                "cursor-not-allowed"
            );

            elements.submitButton.innerHTML = `
                <span class="material-symbols-outlined" aria-hidden="true">check</span>
                <span data-design-text-token="label-lg" class="font-label text-label-lg">
                    Save Product
                </span>
            `;
        }
    }
}
