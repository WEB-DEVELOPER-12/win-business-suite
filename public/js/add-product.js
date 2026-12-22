
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD PRODUCT
   V1: Free-text product categories.
========================================= */

const API_BASE = "/api";

const elements = {};

let availableCategories = [];
let isSaving = false;

/* =========================================
   INITIALIZE
========================================= */

document.addEventListener("DOMContentLoaded", initializeAddProduct);

function initializeAddProduct() {
    elements.form = document.getElementById("add-product-form");
    elements.name = document.getElementById("product-name");
    elements.category = document.getElementById("product-category");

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

    elements.minus?.addEventListener("click", () => {
        elements.stock.value = Math.max(
            0,
            getInteger(elements.stock.value) - 1
        );
    });

    elements.plus?.addEventListener("click", () => {
        elements.stock.value = getInteger(elements.stock.value) + 1;
    });

    elements.buy?.addEventListener("input", updateProfit);
    elements.sell?.addEventListener("input", updateProfit);

    elements.form.addEventListener("input", hideMessage);
    elements.form.addEventListener("submit", saveProduct);

    updateProfit();
    loadCategories();
}

/* =========================================
   API
========================================= */

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_BASE}${endpoint}`, {
        credentials: "same-origin",
        ...options,
        headers: {
            ...(options.body ? { "Content-Type": "application/json" } : {}),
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
    }
}

/* =========================================
   CREATE OR FIND CATEGORY
========================================= */

async function getCategoryId(categoryName) {
    const cleanName = String(categoryName || "").trim();

    if (!cleanName) {
        throw new Error("Please enter a product category.");
    }

    if (cleanName.length > 80) {
        throw new Error("Category name must be 80 characters or fewer.");
    }

    // Reuse an existing category if its name matches.
    const existing = availableCategories.find(category =>
        String(category.name || "").trim().toLowerCase() ===
        cleanName.toLowerCase() &&
        category.parent_id == null
    );

    if (existing) {
        return Number(existing.id);
    }

    // Create a new category automatically.
    const result = await apiRequest("/categories", {
        method: "POST",
        body: JSON.stringify({
            name: cleanName,
            description: "",
            icon: "📁",
            parent_id: null
        })
    });

    if (!result.category || !result.category.id) {
        throw new Error("The category was created, but its ID was not returned.");
    }

    availableCategories.push(result.category);

    return Number(result.category.id);
}

/* =========================================
   PROFIT
========================================= */

function updateProfit() {
    if (!elements.buy || !elements.sell || !elements.profit) return;

    const profit =
        getNumber(elements.sell.value) -
        getNumber(elements.buy.value);

    elements.profit.textContent =
        `${profit >= 0 ? "+" : "-"}KES ${Math.abs(profit).toLocaleString("en-KE", {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        })}`;

    elements.profit.classList.toggle("text-win-green", profit >= 0);
    elements.profit.classList.toggle("text-error", profit < 0);
}

/* =========================================
   VALIDATION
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
        throw new Error(`${label} must be a valid non-negative number.`);
    }

    if (wholeNumber && !Number.isInteger(number)) {
        throw new Error(`${label} must be a whole number.`);
    }

    return number;
}

/* =========================================
   MESSAGES
========================================= */

function showMessage(message, type = "success") {
    if (!elements.banner || !elements.bannerText) return;

    elements.banner.hidden = false;
    elements.bannerText.textContent = message;

    const icon = elements.banner.querySelector(".material-symbols-outlined");

    elements.banner.classList.remove(
        "bg-win-green-tint",
        "border-win-green",
        "bg-surface-elevated",
        "border-error"
    );

    elements.bannerText.classList.remove("text-win-green", "text-error");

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
   RESET
========================================= */

function resetProductForm() {
    elements.form.reset();

    if (elements.stock) elements.stock.value = "0";
    if (elements.alert) elements.alert.value = "0";
    if (elements.buy) elements.buy.value = "0";
    if (elements.sell) elements.sell.value = "0";

    updateProfit();
}

/* =========================================
   SAVE PRODUCT
========================================= */

async function saveProduct(event) {
    event.preventDefault();

    if (isSaving) return;

    hideMessage();

    try {
        const productName = elements.name.value.trim();
        const categoryName = elements.category.value.trim();

        if (!productName) {
            throw new Error("Product name is required.");
        }

        if (!categoryName) {
            throw new Error("Please enter a product category.");
        }

        isSaving = true;
        setSavingState(true);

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

        const categoryId = await getCategoryId(categoryName);

        const payload = {
            product_name: productName,
            category_id: categoryId,
            stock_quantity: stockQuantity,
            low_stock_level: lowStockLevel,
            buying_price: buyingPrice,
            selling_price: sellingPrice
        };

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
        setSavingState(false);
    }
}

/* =========================================
   SUBMIT BUTTON STATE
========================================= */

function setSavingState(saving) {
    if (!elements.submitButton) return;

    elements.submitButton.disabled = saving;

    elements.submitButton.classList.toggle("opacity-60", saving);
    elements.submitButton.classList.toggle("cursor-not-allowed", saving);

    elements.submitButton.innerHTML = saving
        ? `
            <span class="material-symbols-outlined animate-spin" aria-hidden="true">
                progress_activity
            </span>
            <span>Saving Product...</span>
        `
        : `
            <span class="material-symbols-outlined" aria-hidden="true">check</span>
            <span data-design-text-token="label-lg" class="font-label text-label-lg">
                Save Product
            </span>
        `;
}
