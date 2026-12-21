
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD PRODUCT
   V1: Add products and create custom categories.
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

    elements.categorySelect?.addEventListener("change", updateCategoryField);

    elements.form.addEventListener("input", hideMessage);
    elements.form.addEventListener("submit", saveProduct);

    updateCategoryField();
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

        populateCategorySelect();

    } catch (error) {
        console.error("Category loading error:", error);

        showMessage(
            "Could not load your business categories. Please refresh and try again.",
            "error"
        );
    }
}

function populateCategorySelect(selectedId = "") {
    if (!elements.categorySelect) return;

    elements.categorySelect.innerHTML = `
        <option value="">Select a category</option>
        ${availableCategories
            .filter(category => category.parent_id === null)
            .map(category => `
                <option value="${escapeHTML(category.name)}"
                    ${String(category.id) === String(selectedId) ? "selected" : ""}>
                    ${escapeHTML(category.name)}
                </option>
            `).join("")}
        <option value="__other__">Other (Create New Category)</option>
    `;
}

/* =========================================
   CATEGORY FIELD
========================================= */

function updateCategoryField() {
    if (!elements.categorySelect || !elements.categoryCustomWrap) return;

    const isOther = elements.categorySelect.value === "__other__";

    elements.categoryCustomWrap.hidden = !isOther;

    if (isOther) {
        elements.categoryCustom?.focus();
    } else if (elements.categoryCustom) {
        elements.categoryCustom.value = "";
    }
}

function getSelectedCategoryName() {
    const selected = elements.categorySelect?.value || "";

    if (selected === "__other__") {
        return elements.categoryCustom?.value.trim() || "";
    }

    return selected.trim();
}

/* =========================================
   CREATE OR FIND CATEGORY
========================================= */

async function getCategoryId(categoryName) {
    const cleanName = categoryName.trim();

    if (!cleanName) {
        throw new Error("Please select or enter a product category.");
    }

    const existing = availableCategories.find(category =>
        String(category.name || "").trim().toLowerCase() ===
        cleanName.toLowerCase() &&
        category.parent_id === null
    );

    if (existing) {
        return Number(existing.id);
    }

    if (elements.categorySelect.value !== "__other__") {
        throw new Error(
            "This category is no longer available. Please refresh and try again."
        );
    }

    if (cleanName.length > 80) {
        throw new Error("Category name must be 80 characters or fewer.");
    }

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
        throw new Error("Category was created, but its ID was not returned.");
    }

    const newCategory = result.category;

    availableCategories.push(newCategory);

    populateCategorySelect(newCategory.id);

    return Number(newCategory.id);
}

/* =========================================
   PROFIT
========================================= */

function updateProfit() {
    if (!elements.buy || !elements.sell || !elements.profit) return;

    const profit = getNumber(elements.sell.value) -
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

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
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

    populateCategorySelect();

    updateCategoryField();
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

        if (!productName) {
            throw new Error("Product name is required.");
        }

        const categoryName = getSelectedCategoryName();

        if (!categoryName) {
            throw new Error("Please select or enter a product category.");
        }

        isSaving = true;
        setSavingState(true);

        // Create a custom category first when "Other" is selected.
        const categoryId = await getCategoryId(categoryName);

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
