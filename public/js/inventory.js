
"use strict";

/* =========================================
   WIN BUSINESS SUITE — INVENTORY
   Black & Green Inventory Design
   Existing APIs and functionality preserved
========================================= */

document.addEventListener("DOMContentLoaded", initializeInventory);

/* =========================================
   ELEMENTS
========================================= */

const elements = {
    search: document.getElementById("inventory-search"),

    categoryContainer: document.getElementById("inventory-category-tabs"),
    categoryTabs: document.getElementById("inventory-category-tablist"),

    productList: document.getElementById("inventory-list"),
    emptyState: document.getElementById("inventory-empty"),

    editPanel: document.getElementById("edit-product-panel"),
    editForm: document.getElementById("edit-product-form"),

    editName: document.getElementById("edit-product-name"),

    categorySelect: document.getElementById("edit-product-category-select"),
    categoryCustomWrap: document.getElementById("edit-product-category-custom-wrap"),
    categoryCustomInput: document.getElementById("edit-product-category"),

    editStock: document.getElementById("edit-product-stock"),
    editAlert: document.getElementById("edit-product-alert"),

    buyingPrice: document.getElementById("edit-buying-price"),
    sellingPrice: document.getElementById("edit-selling-price"),
    profit: document.getElementById("edit-profit-per-unit"),

    closeEdit: document.getElementById("edit-product-close"),
    cancelEdit: document.getElementById("edit-product-cancel"),

    stockMinus: document.getElementById("edit-stock-minus"),
    stockPlus: document.getElementById("edit-stock-plus"),

    saveEdit: document.querySelector(
        '#edit-product-form button[type="submit"]'
    ),

    stockValue: document.getElementById("inventory-stock-value"),
    lowStock: document.getElementById("inventory-low-stock")
};

/* =========================================
   STATE
========================================= */

let products = [];
let categories = [];

let editingProductId = null;
let selectedCategory = "all";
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

    renderCategoryTabs();
}

/* =========================================
   CATEGORY TABS
========================================= */

function renderCategoryTabs() {
    if (!elements.categoryTabs) return;

    if (categories.length === 0) {
        if (elements.categoryContainer) {
            elements.categoryContainer.hidden = true;
        }

        return;
    }

    if (elements.categoryContainer) {
        elements.categoryContainer.hidden = false;
    }

    elements.categoryTabs.innerHTML = `
        <button
            type="button"
            role="tab"
            data-category="all"
            aria-selected="${selectedCategory === "all"}"
            class="px-3 py-2 rounded-md whitespace-nowrap shrink-0 ${
                selectedCategory === "all"
                    ? "bg-win-green-tint text-win-green"
                    : "text-on-surface-muted"
            }">

            <span class="font-label text-label-md">
                All
            </span>

        </button>

        ${categories.map(category => {
            const id = String(category.id);
            const active = selectedCategory === id;

            return `
                <button
                    type="button"
                    role="tab"
                    data-category="${escapeHTML(id)}"
                    aria-selected="${active}"
                    class="px-3 py-2 rounded-md whitespace-nowrap shrink-0 ${
                        active
                            ? "bg-win-green-tint text-win-green"
                            : "text-on-surface-muted"
                    }">

                    <span class="font-label text-label-md">
                        ${escapeHTML(category.name)}
                    </span>

                </button>
            `;
        }).join("")}
    `;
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
        selectedCategory !== "all" &&
        !categories.some(category =>
            String(category.id) === selectedCategory
        )
    ) {
        selectedCategory = "all";
        renderCategoryTabs();
    }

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
            product.category_name || "Uncategorised"
        ).toLowerCase();

        const matchesSearch =
            name.includes(search) ||
            categoryName.includes(search);

        const matchesCategory =
            selectedCategory === "all" ||
            String(product.category_id || "") === selectedCategory;

        return matchesSearch && matchesCategory;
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
                            ${escapeHTML(product.category_name || "Uncategorised")}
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
   CATEGORY DROPDOWN HELPERS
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

function setCustomCategoryVisibility(show) {
    if (!elements.categoryCustomWrap) return;

    elements.categoryCustomWrap.hidden = !show;
}

function setEditCategory(product) {
    const categoryName = getProductCategoryName(product);

    if (!elements.categorySelect) {
        if (elements.categoryCustomInput) {
            elements.categoryCustomInput.value = categoryName;
        }

        return;
    }

    const matchingOption = Array.from(
        elements.categorySelect.options
    ).find(option =>
        option.value !== "__other__" &&
        option.value.trim().toLowerCase() ===
            categoryName.toLowerCase()
    );

    if (matchingOption) {
        elements.categorySelect.value = matchingOption.value;

        if (elements.categoryCustomInput) {
            elements.categoryCustomInput.value = "";
        }

        setCustomCategoryVisibility(false);
        return;
    }

    if (categoryName) {
        const otherOption = Array.from(
            elements.categorySelect.options
        ).find(option => option.value === "__other__");

        if (otherOption) {
            elements.categorySelect.value = "__other__";

            if (elements.categoryCustomInput) {
                elements.categoryCustomInput.value = categoryName;
            }

            setCustomCategoryVisibility(true);
            return;
        }
    }

    elements.categorySelect.value = "";

    if (elements.categoryCustomInput) {
        elements.categoryCustomInput.value = "";
    }

    setCustomCategoryVisibility(false);
}

function getSelectedCategoryName() {
    if (!elements.categorySelect) {
        return String(
            elements.categoryCustomInput?.value || ""
        ).trim();
    }

    const selectedValue = elements.categorySelect.value;

    if (selectedValue === "__other__") {
        return String(
            elements.categoryCustomInput?.value || ""
        ).trim();
    }

    return String(selectedValue || "").trim();
}

/* =========================================
   EDIT PRODUCT
========================================= */

function openEditPanel(product) {
    if (!elements.editPanel) return;

    editingProductId = Number(product.id);
    expandedProductId = null;

    if (elements.editName) {
        elements.editName.value =
            product.product_name || "";
    }

    setEditCategory(product);

    if (elements.editStock) {
        elements.editStock.value =
            product.stock_quantity ?? 0;
    }

    if (elements.editAlert) {
        elements.editAlert.value =
            product.low_stock_level ?? 5;
    }

    if (elements.buyingPrice) {
        elements.buyingPrice.value =
            product.buying_price ?? 0;
    }

    if (elements.sellingPrice) {
        elements.sellingPrice.value =
            product.selling_price ?? 0;
    }

    updateProfitPreview();

    elements.editPanel.hidden = false;

    elements.editPanel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    renderProducts();
}

function closeEditPanel() {
    editingProductId = null;

    if (elements.editPanel) {
        elements.editPanel.hidden = true;
    }

    elements.editForm?.reset();

    setCustomCategoryVisibility(false);

    updateProfitPreview();
}

function updateProfitPreview() {
    const buying = Number(
        elements.buyingPrice?.value || 0
    );

    const selling = Number(
        elements.sellingPrice?.value || 0
    );

    if (!elements.profit) return;

    elements.profit.textContent =
        `KES ${formatMoney(selling - buying)}`;

    elements.profit.classList.toggle(
        "text-error",
        selling < buying
    );

    elements.profit.classList.toggle(
        "text-win-green",
        selling >= buying
    );
}

function adjustStock(amount) {
    if (!elements.editStock) return;

    const current = Number(
        elements.editStock.value || 0
    );

    elements.editStock.value =
        Math.max(0, current + amount);
}

/* =========================================
   CATEGORY NAME TO CATEGORY ID
========================================= */

function getCategoryId(categoryName) {
    const name = String(
        categoryName || ""
    ).trim();

    if (!name) return "";

    const match = categories.find(category =>
        String(category.name)
            .trim()
            .toLowerCase() === name.toLowerCase()
    );

    return match ? String(match.id) : null;
}

/* =========================================
   SAVE PRODUCT EDIT
========================================= */

async function saveProductChanges(event) {
    event.preventDefault();

    if (!editingProductId) return;

    const product = products.find(item =>
        Number(item.id) === editingProductId
    );

    if (!product) return;

    const productName =
        elements.editName?.value.trim() || "";

    const categoryName = getSelectedCategoryName();

    const categoryId =
        getCategoryId(categoryName);

    if (!productName) {
        alert("Please enter the product name.");
        return;
    }

    if (categoryId === null) {
        alert(
            "Please enter a category that already exists, or leave it blank."
        );
        return;
    }

    const productData = {
        product_name: productName,
        category_id: categoryId,
        description: product.description || "",

        selling_price: elements.sellingPrice?.value,
        buying_price: elements.buyingPrice?.value,

        stock_quantity: elements.editStock?.value,
        low_stock_level: elements.editAlert?.value
    };

    const numericFields = [
        productData.selling_price,
        productData.buying_price,
        productData.stock_quantity,
        productData.low_stock_level
    ];

    if (
        numericFields.some(value =>
            value === undefined ||
            value === "" ||
            !Number.isFinite(Number(value)) ||
            Number(value) < 0
        )
    ) {
        alert(
            "Prices, stock and low stock alert must be valid non-negative numbers."
        );
        return;
    }

    if (elements.saveEdit) {
        elements.saveEdit.disabled = true;
    }

    try {
        const result = await apiRequest(
            `/api/inventory/${editingProductId}`,
            {
                method: "PUT",
                body: JSON.stringify(productData)
            }
        );

        closeEditPanel();

        await loadProducts();

        alert(
            result.message ||
            "Product updated successfully."
        );

    } catch (error) {
        alert(error.message);

    } finally {
        if (elements.saveEdit) {
            elements.saveEdit.disabled = false;
        }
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

        if (
            Number(editingProductId) ===
            Number(product.id)
        ) {
            closeEditPanel();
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
        openEditPanel(product);
        return;
    }

    if (action === "delete") {
        deleteProduct(product, button);
    }
}

/* =========================================
   FILTER EVENTS
========================================= */

function handleCategoryClick(event) {
    const button = event.target.closest(
        "button[data-category]"
    );

    if (!button) return;

    selectedCategory = button.dataset.category;

    expandedProductId = null;

    renderCategoryTabs();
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

/* Make refresh function available to HTML */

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

    elements.categoryTabs?.addEventListener(
        "click",
        handleCategoryClick
    );

    elements.productList?.addEventListener(
        "click",
        handleProductClick
    );

    elements.editForm?.addEventListener(
        "submit",
        saveProductChanges
    );

    elements.closeEdit?.addEventListener(
        "click",
        closeEditPanel
    );

    elements.cancelEdit?.addEventListener(
        "click",
        closeEditPanel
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

    elements.categorySelect?.addEventListener(
        "change",
        () => {
            const isOther =
                elements.categorySelect.value === "__other__";

            setCustomCategoryVisibility(isOther);

            if (!isOther && elements.categoryCustomInput) {
                elements.categoryCustomInput.value = "";
            }
        }
    );
}

/* =========================================
   INITIALIZE
========================================= */

async function initializeInventory() {
    bindEvents();

    if (elements.editPanel) {
        elements.editPanel.hidden = true;
    }

    setCustomCategoryVisibility(false);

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
