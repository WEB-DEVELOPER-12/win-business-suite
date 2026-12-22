
"use strict";

/* =========================================
   WIN BUSINESS SUITE — EDIT PRODUCT
   Standalone Edit Product Page
   Existing inventory APIs preserved
========================================= */

document.addEventListener("DOMContentLoaded", initializeEditProduct);

/* =========================================
   ELEMENTS
========================================= */

const elements = {
    form: document.getElementById("edit-product-form"),

    name: document.getElementById("product-name"),
    category: document.getElementById("product-category"),

    stock: document.getElementById("product-stock"),
    alert: document.getElementById("product-alert"),

    buyingPrice: document.getElementById("buying-price"),
    sellingPrice: document.getElementById("selling-price"),

    profit: document.getElementById("profit-per-unit"),
    status: document.getElementById("edit-product-status"),

    stockMinus: document.getElementById("stock-minus"),
    stockPlus: document.getElementById("stock-plus"),

    saveButton: document.querySelector(
        '#edit-product-form button[type="submit"]'
    )
};

/* =========================================
   STATE
========================================= */

const API_BASE = "/api";

let productId = null;
let currentProduct = null;
let categories = [];
let isSaving = false;

/* =========================================
   API REQUEST
========================================= */

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        ...options,

        headers: {
            ...(options.body
                ? { "Content-Type": "application/json" }
                : {}),

            ...(options.headers || {})
        }
    });

    if (response.status === 401) {
        window.location.href = "/login.html";
        throw new Error("Your session has expired.");
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message || "Something went wrong."
        );
    }

    return result;
}

/* =========================================
   STATUS MESSAGE
========================================= */

function showStatus(message, type = "error") {
    if (!elements.status) {
        alert(message);
        return;
    }

    elements.status.textContent = message;
    elements.status.hidden = false;

    elements.status.classList.remove(
        "text-error",
        "text-win-green",
        "text-on-surface-muted"
    );

    if (type === "success") {
        elements.status.classList.add("text-win-green");
    } else if (type === "info") {
        elements.status.classList.add("text-on-surface-muted");
    } else {
        elements.status.classList.add("text-error");
    }
}

function clearStatus() {
    if (!elements.status) return;

    elements.status.hidden = true;
    elements.status.textContent = "";
}

/* =========================================
   LOAD CATEGORIES
========================================= */

async function loadCategories() {
    const result = await apiRequest(`${API_BASE}/categories`);

    categories = Array.isArray(result.categories)
        ? result.categories
        : [];
}

/* =========================================
   CATEGORY HELPERS
========================================= */

function getProductCategoryName(product) {
    if (product.category_name) {
        return String(product.category_name).trim();
    }

    const category = categories.find(item =>
        String(item.id) === String(product.category_id)
    );

    return category?.name
        ? String(category.name).trim()
        : "";
}

async function getCategoryId(categoryName) {
    const name = String(categoryName || "").trim();

    if (!name) {
        throw new Error("Please enter a category.");
    }

    if (name.length > 80) {
        throw new Error(
            "Category name cannot exceed 80 characters."
        );
    }

    const existingCategory = categories.find(category =>
        String(category.name || "").trim().toLowerCase() ===
        name.toLowerCase()
    );

    if (existingCategory) {
        return String(existingCategory.id);
    }

    const result = await apiRequest(`${API_BASE}/categories`, {
        method: "POST",

        body: JSON.stringify({
            name,
            description: "",
            icon: "📁",
            parent_id: null
        })
    });

    if (!result.category || !result.category.id) {
        throw new Error(
            "The new category could not be created."
        );
    }

    categories.push(result.category);

    return String(result.category.id);
}

/* =========================================
   LOAD PRODUCT
========================================= */

async function loadProduct() {
    const result = await apiRequest(`${API_BASE}/inventory`);

    const products = Array.isArray(result.products)
        ? result.products
        : [];

    currentProduct = products.find(product =>
        String(product.id) === String(productId)
    );

    if (!currentProduct) {
        throw new Error("Product not found.");
    }

    populateForm(currentProduct);
}

/* =========================================
   POPULATE FORM
========================================= */

function populateForm(product) {
    elements.name.value = product.product_name || "";

    elements.category.value =
        getProductCategoryName(product);

    elements.stock.value =
        product.stock_quantity ?? 0;

    elements.alert.value =
        product.low_stock_level ?? 5;

    elements.buyingPrice.value =
        product.buying_price ?? 0;

    elements.sellingPrice.value =
        product.selling_price ?? 0;

    updateProfitPreview();
}

/* =========================================
   PROFIT PREVIEW
========================================= */

function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function updateProfitPreview() {
    if (!elements.profit) return;

    const buying = Number(elements.buyingPrice.value || 0);
    const selling = Number(elements.sellingPrice.value || 0);

    const profit = selling - buying;

    elements.profit.textContent =
        `KES ${formatMoney(profit)}`;

    elements.profit.classList.toggle(
        "text-error",
        profit < 0
    );

    elements.profit.classList.toggle(
        "text-win-green",
        profit >= 0
    );
}

/* =========================================
   STOCK CONTROLS
========================================= */

function adjustStock(amount) {
    const current = Number(elements.stock.value || 0);

    if (!Number.isFinite(current)) return;

    elements.stock.value = Math.max(
        0,
        current + amount
    );
}

/* =========================================
   VALIDATION
========================================= */

function validateForm() {
    const productName = String(
        elements.name.value || ""
    ).trim();

    const categoryName = String(
        elements.category.value || ""
    ).trim();

    if (!productName) {
        throw new Error("Please enter the product name.");
    }

    if (productName.length > 150) {
        throw new Error(
            "Product name cannot exceed 150 characters."
        );
    }

    if (!categoryName) {
        throw new Error("Please enter a category.");
    }

    const values = {
        selling_price: elements.sellingPrice.value,
        buying_price: elements.buyingPrice.value,
        stock_quantity: elements.stock.value,
        low_stock_level: elements.alert.value
    };

    for (const [field, value] of Object.entries(values)) {
        if (
            value === "" ||
            value === undefined ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0
        ) {
            throw new Error(
                "Prices, stock and low stock alert must be valid non-negative numbers."
            );
        }
    }

    return {
        product_name: productName,
        category_name: categoryName,
        selling_price: Number(values.selling_price),
        buying_price: Number(values.buying_price),
        stock_quantity: Number(values.stock_quantity),
        low_stock_level: Number(values.low_stock_level)
    };
}

/* =========================================
   SAVE PRODUCT
========================================= */

async function saveProduct(event) {
    event.preventDefault();

    if (isSaving || !currentProduct || !productId) {
        return;
    }

    clearStatus();

    let formData;

    try {
        formData = validateForm();
    } catch (error) {
        showStatus(error.message);
        return;
    }

    isSaving = true;

    if (elements.saveButton) {
        elements.saveButton.disabled = true;
    }

    showStatus("Saving product changes...", "info");

    try {
        const categoryId = await getCategoryId(
            formData.category_name
        );

        const productData = {
            product_name: formData.product_name,

            // Preserve the existing description.
            description: currentProduct.description || "",

            selling_price: formData.selling_price,
            buying_price: formData.buying_price,

            stock_quantity: formData.stock_quantity,
            low_stock_level: formData.low_stock_level,

            category_id: categoryId
        };

        const result = await apiRequest(
            `${API_BASE}/inventory/${encodeURIComponent(productId)}`,
            {
                method: "PUT",
                body: JSON.stringify(productData)
            }
        );

        showStatus(
            result.message || "Product updated successfully.",
            "success"
        );

        // Update local product data after successful save.
        currentProduct = {
            ...currentProduct,
            ...productData,
            category_name: formData.category_name
        };

    } catch (error) {
        showStatus(error.message);

    } finally {
        isSaving = false;

        if (elements.saveButton) {
            elements.saveButton.disabled = false;
        }
    }
}

/* =========================================
   EVENT LISTENERS
========================================= */

function bindEvents() {
    elements.form?.addEventListener(
        "submit",
        saveProduct
    );

    elements.stockMinus?.addEventListener(
        "click",
        () => adjustStock(-1)
    );

    elements.stockPlus?.addEventListener(
        "click",
        () => adjustStock(1)
    );

    elements.buyingPrice?.addEventListener(
        "input",
        updateProfitPreview
    );

    elements.sellingPrice?.addEventListener(
        "input",
        updateProfitPreview
    );

    elements.form?.addEventListener(
        "input",
        clearStatus
    );
}

/* =========================================
   INITIALIZE
========================================= */

async function initializeEditProduct() {
    bindEvents();

    const params = new URLSearchParams(
        window.location.search
    );

    productId = params.get("id");

    if (!productId || !/^\d+$/.test(productId)) {
        showStatus("Invalid product ID.");
        if (elements.saveButton) {
            elements.saveButton.disabled = true;
        }
        return;
    }

    try {
        showStatus("Loading product details...", "info");

        await loadCategories();
        await loadProduct();

        clearStatus();

    } catch (error) {
        showStatus(error.message);

        if (elements.saveButton) {
            elements.saveButton.disabled = true;
        }
    }
}
