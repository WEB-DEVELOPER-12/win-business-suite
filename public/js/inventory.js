
"use strict";

/* =========================================
   WIN BUSINESS SUITE — INVENTORY
   Black & Green Inventory Design
   Free-text categories
   Standalone Edit Product page
========================================= */

document.addEventListener("DOMContentLoaded", initializeInventory);

/* =========================================
   ELEMENTS
========================================= */

const elements = {
    search: document.getElementById("inventory-search"),
    productList: document.getElementById("inventory-list"),
    emptyState: document.getElementById("inventory-empty"),
    stockValue: document.getElementById("inventory-stock-value"),
    lowStock: document.getElementById("inventory-low-stock")
};

/* =========================================
   STATE
========================================= */

let products = [];
let categories = [];

let expandedProductId = null;
let inventoryLoading = false;

/* =========================================
   HELPERS
========================================= */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function formatQuantity(value) {
    return Number(value || 0).toLocaleString("en-KE", {
        maximumFractionDigits: 2
    });
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function getProductDate(product) {
    return (
        product.created_at ||
        product.date_added ||
        product.createdAt ||
        product.date_created ||
        null
    );
}

function getStockStatus(product) {
    const quantity = Number(product.stock_quantity || 0);
    const alertLevel = Number(product.low_stock_level || 0);

    if (quantity <= 0) {
        return {
            label: "Out of Stock",
            className: "text-error"
        };
    }

    if (quantity <= alertLevel) {
        return {
            label: "Low Stock",
            className: "text-warning"
        };
    }

    return {
        label: "In Stock",
        className: "text-win-green"
    };
}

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
   LOAD CATEGORIES
========================================= */

async function loadCategories() {
    const result = await apiRequest("/api/categories");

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

/* =========================================
   LOAD PRODUCTS
========================================= */

async function loadProducts() {
    if (elements.productList) {
        elements.productList.hidden = false;

        elements.productList.innerHTML = `
            <p class="p-4 text-center text-on-surface-muted">
                Loading products...
            </p>
        `;
    }

    const result = await apiRequest("/api/inventory");

    products = Array.isArray(result.products)
        ? result.products
        : [];

    if (
        expandedProductId !== null &&
        !products.some(product =>
            Number(product.id) === Number(expandedProductId)
        )
    ) {
        expandedProductId = null;
    }

    renderProducts();
    updateStatistics();
}

/* =========================================
   RENDER PRODUCTS
========================================= */

function renderProducts() {
    if (!elements.productList) return;

    const search = (
        elements.search?.value || ""
    ).trim().toLowerCase();

    const filteredProducts = products.filter(product => {
        const name = String(
            product.product_name || ""
        ).toLowerCase();

        const categoryName = String(
            getProductCategoryName(product) || "Uncategorised"
        ).toLowerCase();

        return name.includes(search) ||
            categoryName.includes(search);
    });

    if (filteredProducts.length === 0) {
        elements.productList.hidden = true;

        if (elements.emptyState) {
            elements.emptyState.hidden = false;

            elements.emptyState.textContent =
                search || products.length > 0
                    ? "No matching products found."
                    : "No products added yet.";
        }

        return;
    }

    elements.productList.hidden = false;

    if (elements.emptyState) {
        elements.emptyState.hidden = true;
    }

    elements.productList.innerHTML = filteredProducts.map(product => {
        const id = Number(product.id);

        const quantity = Number(product.stock_quantity || 0);
        const buying = Number(product.buying_price || 0);
        const selling = Number(product.selling_price || 0);

        const stockValue = quantity * buying;
        const status = getStockStatus(product);

        const expanded =
            Number(expandedProductId) === id;

        return `
            <article
                class="border-b border-outline-subtle last:border-b-0"
                data-product-id="${id}">

                <button
                    type="button"
                    data-action="toggle"
                    data-id="${id}"
                    aria-expanded="${expanded}"
                    class="w-full flex items-center justify-between gap-3 px-3 py-4 text-left active:bg-surface-elevated transition-colors">

                    <div class="min-w-0 flex-1">

                        <h3 class="font-label text-body-md font-semibold text-on-surface truncate">
                            ${escapeHTML(product.product_name)}
                        </h3>

                        <p class="mt-1 font-body text-label-sm text-on-surface-muted truncate">
                            ${escapeHTML(getProductCategoryName(product) || "Uncategorised")}
                        </p>

                    </div>

                    <div class="shrink-0 text-right">

                        <p class="font-metric text-metric-md text-on-surface tabular-nums">
                            ${formatQuantity(quantity)}
                        </p>

                        <p class="font-label text-label-sm ${status.className}">
                            ${status.label}
                        </p>

                    </div>

                    <span class="material-symbols-outlined text-on-surface-muted text-lg">
                        ${expanded ? "expand_less" : "expand_more"}
                    </span>

                </button>

                <div
                    class="px-3 pb-4 ${expanded ? "" : "hidden"}"
                    data-product-details>

                    <div class="grid grid-cols-2 gap-3 rounded-md bg-surface-elevated p-3">

                        <div>
                            <p class="font-label text-label-sm text-on-surface-muted">
                                Buying Price
                            </p>

                            <p class="mt-1 font-metric text-body-md text-on-surface">
                                KSh ${formatMoney(buying)}
                            </p>
                        </div>

                        <div>
                            <p class="font-label text-label-sm text-on-surface-muted">
                                Selling Price
                            </p>

                            <p class="mt-1 font-metric text-body-md text-on-surface">
                                KSh ${formatMoney(selling)}
                            </p>
                        </div>

                        <div>
                            <p class="font-label text-label-sm text-on-surface-muted">
                                Stock Value
                            </p>

                            <p class="mt-1 font-metric text-body-md text-on-surface">
                                KSh ${formatMoney(stockValue)}
                            </p>
                        </div>

                        <div>
                            <p class="font-label text-label-sm text-on-surface-muted">
                                Date Added
                            </p>

                            <p class="mt-1 font-body text-body-md text-on-surface">
                                ${escapeHTML(formatDate(getProductDate(product)))}
                            </p>
                        </div>

                    </div>

                    <div class="flex items-center justify-center gap-8 pt-4">

                        <button
                            type="button"
                            data-action="edit"
                            data-id="${id}"
                            class="inline-flex items-center gap-2 text-win-green font-label text-label-md">

                            <span class="material-symbols-outlined">
                                edit
                            </span>

                            Edit

                        </button>

                        <button
                            type="button"
                            data-action="delete"
                            data-id="${id}"
                            class="inline-flex items-center gap-2 text-error font-label text-label-md">

                            <span class="material-symbols-outlined">
                                delete
                            </span>

                            Delete

                        </button>

                    </div>

                </div>

            </article>
        `;
    }).join("");
}

/* =========================================
   SUMMARY CARDS
========================================= */

function updateStatistics() {
    const stockValue = products.reduce((total, product) => {
        return total +
            Number(product.stock_quantity || 0) *
            Number(product.buying_price || 0);
    }, 0);

    const lowStockCount = products.filter(product => {
        const quantity = Number(product.stock_quantity || 0);
        const alertLevel = Number(product.low_stock_level || 0);

        return quantity <= alertLevel;
    }).length;

    if (elements.stockValue) {
        elements.stockValue.textContent =
            `KES ${formatMoney(stockValue)}`;
    }

    if (elements.lowStock) {
        elements.lowStock.textContent =
            `${lowStockCount} items`;
    }
}

/* =========================================
   DELETE PRODUCT
========================================= */

async function deleteProduct(product, button) {
    const confirmed = confirm(
        `Are you sure you want to delete ${product.product_name}?`
    );

    if (!confirmed) return;

    button.disabled = true;

    try {
        const result = await apiRequest(
            `/api/inventory/${product.id}`,
            {
                method: "DELETE"
            }
        );

        if (
            Number(expandedProductId) ===
            Number(product.id)
        ) {
            expandedProductId = null;
        }

        await loadProducts();

        alert(
            result.message ||
            "Product deleted successfully."
        );

    } catch (error) {
        alert(error.message);

    } finally {
        button.disabled = false;
    }
}

/* =========================================
   PRODUCT EVENTS
========================================= */

function handleProductClick(event) {
    const button = event.target.closest(
        "button[data-action]"
    );

    if (!button) return;

    const action = button.dataset.action;
    const id = Number(button.dataset.id);

    const product = products.find(item =>
        Number(item.id) === id
    );

    if (!product) return;

    if (action === "toggle") {
        expandedProductId =
            Number(expandedProductId) === id
                ? null
                : id;

        renderProducts();
        return;
    }

    if (action === "edit") {
        window.location.href =
            `/edit-product.html?id=${encodeURIComponent(id)}`;

        return;
    }

    if (action === "delete") {
        deleteProduct(product, button);
    }
}

/* =========================================
   REFRESH INVENTORY
========================================= */

async function refreshInventory() {
    if (inventoryLoading) return;

    inventoryLoading = true;

    try {
        await loadCategories();
        await loadProducts();

    } catch (error) {
        console.error(
            "Inventory refresh error:",
            error
        );

        throw error;

    } finally {
        inventoryLoading = false;
    }
}

window.refreshInventory = refreshInventory;

/* Support inventory:refresh event */

document.addEventListener(
    "inventory:refresh",
    () => {
        refreshInventory().catch(error => {
            console.error(
                "Inventory refresh failed:",
                error
            );
        });
    }
);

/* =========================================
   EVENT LISTENERS
========================================= */

function bindEvents() {
    elements.search?.addEventListener(
        "input",
        () => {
            expandedProductId = null;
            renderProducts();
        }
    );

    elements.productList?.addEventListener(
        "click",
        handleProductClick
    );
}

/* =========================================
   INITIALIZE
========================================= */

async function initializeInventory() {
    bindEvents();

    try {
        await loadCategories();
        await loadProducts();

    } catch (error) {
        console.error(
            "Inventory initialization error:",
            error
        );

        if (elements.productList) {
            elements.productList.hidden = false;

            elements.productList.innerHTML = `
                <p class="p-4 text-center text-error">
                    ${escapeHTML(error.message)}
                </p>
            `;
        }
    }
}
