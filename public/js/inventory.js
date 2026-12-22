
"use strict";

/* =========================================
   WIN BUSINESS SUITE — INVENTORY
   Black & Green Inventory Design

   V1:
   - View products
   - Display actual stock quantities
   - Search products
   - Expand product details
   - Sell Item
   - Stock Value and Low Stock summaries
   - Pull to refresh

   No Edit or Delete functionality.
========================================= */

document.addEventListener("DOMContentLoaded", initializeInventory);

/* =========================================
   ELEMENTS
========================================= */

const elements = {
    search: document.getElementById("inventory-search"),
    productList: document.getElementById("inventory-list"),
    emptyState: document.getElementById("inventory-empty"),
    template: document.getElementById("inventory-product-template"),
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

function getProductCategoryName(product) {
    if (product.category_name) {
        return String(product.category_name).trim();
    }

    const category = categories.find(item =>
        String(item.id) === String(product.category_id)
    );

    return category?.name
        ? String(category.name).trim()
        : product.category
            ? String(product.category).trim()
            : "";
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

function setText(root, selector, value) {
    const element = root.querySelector(selector);

    if (element) {
        element.textContent = value;
    }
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
   LOAD PRODUCTS
========================================= */

async function loadProducts() {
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
   RENDER PRODUCT CARD
========================================= */

function createProductCard(product) {
    if (!elements.template?.content) {
        throw new Error(
            "Inventory product template was not found."
        );
    }

    const fragment = elements.template.content.cloneNode(true);

    const card = fragment.querySelector("[data-inventory-card]");

    if (!card) {
        throw new Error(
            "The product template is missing data-inventory-card."
        );
    }

    const id = Number(product.id);
    const quantity = Number(product.stock_quantity || 0);
    const buying = Number(product.buying_price || 0);
    const selling = Number(product.selling_price || 0);
    const alertLevel = Number(product.low_stock_level || 0);

    const category =
        getProductCategoryName(product) || "Uncategorised";

    const profit = selling - buying;
    const status = getStockStatus(product);

    const expanded =
        Number(expandedProductId) === id;

    card.dataset.productId = String(id);

    const toggle = card.querySelector(
        "[data-inventory-toggle]"
    );

    if (toggle) {
        toggle.dataset.id = String(id);
        toggle.setAttribute(
            "aria-expanded",
            String(expanded)
        );
    }

    const initial = String(
        product.product_name || "?"
    ).trim().charAt(0).toUpperCase();

    setText(card, "[data-inventory-initial]", initial);

    setText(
        card,
        "[data-inventory-name]",
        product.product_name || "Unnamed product"
    );

    setText(
        card,
        "[data-inventory-meta]",
        category
    );

    // Display actual stock quantity.
    setText(
        card,
        "[data-inventory-quantity]",
        `${formatQuantity(quantity)} units`
    );

    setText(
        card,
        "[data-inventory-price]",
        `KSh ${formatMoney(selling)}`
    );

    const statusLabel = card.querySelector(
        "[data-inventory-status-label]"
    );

    if (statusLabel) {
        statusLabel.textContent = status.label;
        statusLabel.className =
            `${statusLabel.className.replace(
                /text-(error|warning|win-green)/g,
                ""
            )} ${status.className}`;
    }

    const stockBar = card.querySelector(
        "[data-inventory-stock-bar]"
    );

    if (stockBar) {
        stockBar.style.width =
            quantity <= 0
                ? "0%"
                : quantity <= alertLevel
                    ? "50%"
                    : "100%";
    }

    const details = card.querySelector(
        "[data-inventory-details]"
    );

    if (details) {
        details.hidden = !expanded;
        details.classList.toggle("hidden", !expanded);
    }

    setText(
        card,
        "[data-inventory-buying]",
        `KSh ${formatMoney(buying)}`
    );

    setText(
        card,
        "[data-inventory-selling]",
        `KSh ${formatMoney(selling)}`
    );

    setText(
        card,
        "[data-inventory-profit]",
        `KSh ${formatMoney(profit)}`
    );

    setText(
        card,
        "[data-inventory-category]",
        category
    );

    setText(
        card,
        "[data-inventory-alert]",
        alertLevel > 0
            ? `Low stock alert at ${formatQuantity(alertLevel)} units`
            : "No low-stock alert set"
    );

    const sellButton = card.querySelector(
        '[data-action="sell"]'
    );

    if (sellButton) {
        sellButton.dataset.id = String(id);
        sellButton.disabled = quantity <= 0;
    }

    return fragment;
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

        const category = String(
            getProductCategoryName(product) || "Uncategorised"
        ).toLowerCase();

        return name.includes(search) ||
            category.includes(search);
    });

    if (filteredProducts.length === 0) {
        elements.productList.replaceChildren();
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

    const fragment = document.createDocumentFragment();

    filteredProducts.forEach(product => {
        fragment.appendChild(createProductCard(product));
    });

    elements.productList.replaceChildren(fragment);
    elements.productList.hidden = false;

    if (elements.emptyState) {
        elements.emptyState.hidden = true;
    }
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
   PRODUCT EVENTS
========================================= */

function handleProductClick(event) {
    const sellButton = event.target.closest(
        'button[data-action="sell"]'
    );

    if (sellButton) {
        const id = Number(sellButton.dataset.id);

        const product = products.find(item =>
            Number(item.id) === id
        );

        if (!product) return;

        if (Number(product.stock_quantity || 0) <= 0) {
            alert("This product is out of stock.");
            return;
        }

        window.location.href =
            `/sell.html?productId=${encodeURIComponent(id)}`;

        return;
    }

    const toggle = event.target.closest(
        "[data-inventory-toggle]"
    );

    if (!toggle) return;

    const id = Number(toggle.dataset.id);

    if (!id) return;

    expandedProductId =
        Number(expandedProductId) === id
            ? null
            : id;

    renderProducts();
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

/* =========================================
   INVENTORY REFRESH EVENT
========================================= */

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
            elements.productList.replaceChildren();
            elements.productList.hidden = true;
        }

        if (elements.emptyState) {
            elements.emptyState.hidden = false;
            elements.emptyState.textContent = error.message;
        }
    }
}
