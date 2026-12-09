
const userName = document.getElementById("userName");
const businessName = document.getElementById("businessName");
const logoutButton = document.getElementById("logoutButton");

const productForm = document.getElementById("productForm");
const saveProductButton = document.getElementById("saveProductButton");
const cancelEditButton = document.getElementById("cancelEditButton");
const formMessage = document.getElementById("formMessage");
const tableMessage = document.getElementById("tableMessage");
const productsTableBody = document.getElementById("productsTableBody");
const productSearch = document.getElementById("productSearch");
const categorySelect = document.getElementById("category_id");

const inventoryHomeView = document.getElementById("inventoryHomeView");
const addProductView = document.getElementById("addProductView");
const openAddProductButton = document.getElementById("openAddProductButton");
const backToInventoryButton = document.getElementById("backToInventoryButton");
const categoryFilters = document.getElementById("categoryFilters");
const stockListCount = document.getElementById("stockListCount");

const pullRefreshIndicator = document.getElementById("pullRefreshIndicator");
const pullRefreshText = document.getElementById("pullRefreshText");

let products = [];
let categories = [];
let editingProductId = null;
let selectedCategory = "all";

let inventoryRefreshing = false;
let touchStartY = 0;
let pullDistance = 0;
let pullRefreshTriggered = false;

const PULL_REFRESH_THRESHOLD = 75;

// ESCAPE HTML
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

// FORMAT MONEY
function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// SWITCH BETWEEN INVENTORY AND PRODUCT FORM SCREENS
function showInventoryScreen() {
    inventoryHomeView.hidden = false;
    addProductView.hidden = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function showProductScreen() {
    inventoryHomeView.hidden = true;
    addProductView.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
}

// OPEN NEW PRODUCT FORM
function openNewProductForm() {
    resetForm();
    document.getElementById("formTitle").textContent = "Add New Product";
    saveProductButton.textContent = "Add Product";
    showProductScreen();
}

// LOAD ACCOUNT
async function loadAccount() {
    const response = await fetch("/api/auth/me");

    if (response.status === 401) {
        window.location.href = "/login.html";
        return false;
    }

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error("Could not load account information.");
    }

    userName.textContent = result.user.full_name;
    businessName.textContent = result.user.business_name;

    return true;
}

// LOAD CATEGORIES
async function loadCategories() {
    const response = await fetch("/api/categories");
    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load categories.");
    }

    categories = result.categories || [];

    categorySelect.innerHTML = `
        <option value="">Uncategorised</option>
        ${categories.map(category => `
            <option value="${category.id}">
                ${escapeHTML(category.name)}
            </option>
        `).join("")}
    `;

    // Keep the selected category if it still exists.
    if (
        selectedCategory !== "all" &&
        !categories.some(category => String(category.id) === selectedCategory)
    ) {
        selectedCategory = "all";
    }

    renderCategoryFilters();
}

// DISPLAY CATEGORY FILTERS
function renderCategoryFilters() {
    categoryFilters.innerHTML = `
        <button
            type="button"
            class="category-filter ${selectedCategory === "all" ? "active" : ""}"
            data-category-filter="all">
            All
        </button>

        ${categories.map(category => `
            <button
                type="button"
                class="category-filter ${selectedCategory === String(category.id) ? "active" : ""}"
                data-category-filter="${category.id}">
                ${escapeHTML(category.name)}
            </button>
        `).join("")}
    `;
}

// LOAD PRODUCTS
async function loadProducts() {
    productsTableBody.innerHTML = `
        <tr>
            <td colspan="6" class="inventory-empty">
                Loading products...
            </td>
        </tr>
    `;

    const response = await fetch("/api/inventory");
    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load products.");
    }

    products = result.products || [];

    renderProducts();
    updateStatistics();
}

// DISPLAY PRODUCTS
function renderProducts() {
    const search = productSearch.value.trim().toLowerCase();

    const filteredProducts = products.filter(product => {
        const productName = String(product.product_name || "").toLowerCase();
        const categoryName = String(
            product.category_name || "Uncategorised"
        ).toLowerCase();

        const matchesSearch =
            productName.includes(search) || categoryName.includes(search);

        const matchesCategory =
            selectedCategory === "all" ||
            String(product.category_id || "") === selectedCategory;

        return matchesSearch && matchesCategory;
    });

    stockListCount.textContent =
        `${filteredProducts.length} ${filteredProducts.length === 1 ? "Product" : "Products"}`;

    if (filteredProducts.length === 0) {
        productsTableBody.innerHTML = `
            <tr>
                <td colspan="6" class="inventory-empty">
                    No products found.
                </td>
            </tr>
        `;
        return;
    }

    const groupedProducts = {};

    filteredProducts.forEach(product => {
        const categoryName = product.category_name || "Uncategorised";

        if (!groupedProducts[categoryName]) {
            groupedProducts[categoryName] = [];
        }

        groupedProducts[categoryName].push(product);
    });

    productsTableBody.innerHTML = Object.entries(groupedProducts)
        .map(([categoryName, categoryProducts]) => `
            <tr class="category-group-row">
                <td colspan="6">
                    ${escapeHTML(categoryName)}
                    (${categoryProducts.length})
                </td>
            </tr>

            ${categoryProducts.map(product => {
                const isLowStock =
                    Number(product.stock_quantity) <= Number(product.low_stock_level);

                return `
                    <tr>
                        <td>${escapeHTML(product.product_name)}</td>

                        <td>KSh ${formatMoney(product.buying_price)}</td>

                        <td>KSh ${formatMoney(product.selling_price)}</td>

                        <td>${formatMoney(product.stock_quantity)}</td>

                        <td class="${isLowStock ? "stock-low" : "stock-ok"}">
                            ${isLowStock ? "Low Stock" : "In Stock"}
                        </td>

                        <td>
                            <div class="inventory-actions">
                                <button
                                    class="edit-button"
                                    data-action="edit"
                                    data-id="${product.id}">
                                    Edit
                                </button>

                                <button
                                    class="delete-button"
                                    data-action="delete"
                                    data-id="${product.id}">
                                    Delete
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join("")}
        `).join("");
}

// UPDATE SUMMARY CARDS
function updateStatistics() {
    document.getElementById("totalProducts").textContent = products.length;

    const lowStock = products.filter(product =>
        Number(product.stock_quantity) <= Number(product.low_stock_level)
    ).length;

    const stockCostValue = products.reduce(
        (total, product) =>
            total +
            (Number(product.stock_quantity) * Number(product.buying_price)),
        0
    );

    document.getElementById("lowStockProducts").textContent = lowStock;

    document.getElementById("stockCostValue").textContent =
        `KSh ${formatMoney(stockCostValue)}`;
}

// RESET FORM
function resetForm() {
    productForm.reset();
    editingProductId = null;

    categorySelect.value = "";

    document.getElementById("buying_price").value = 0;
    document.getElementById("stock_quantity").value = 0;
    document.getElementById("low_stock_level").value = 5;

    document.getElementById("formTitle").textContent = "Add New Product";
    saveProductButton.textContent = "Add Product";
    cancelEditButton.hidden = true;
    formMessage.textContent = "";
    formMessage.style.color = "";
}

// ADD OR UPDATE PRODUCT
productForm.addEventListener("submit", async event => {
    event.preventDefault();

    const wasEditing = Boolean(editingProductId);

    const productData = {
        product_name: document.getElementById("product_name").value.trim(),
        category_id: categorySelect.value,
        description: document.getElementById("description").value.trim(),
        selling_price: document.getElementById("selling_price").value,
        buying_price: document.getElementById("buying_price").value,
        stock_quantity: document.getElementById("stock_quantity").value,
        low_stock_level: document.getElementById("low_stock_level").value
    };

    saveProductButton.disabled = true;
    saveProductButton.textContent = "Saving...";
    formMessage.textContent = "";

    try {
        const url = editingProductId
            ? `/api/inventory/${editingProductId}`
            : "/api/inventory";

        const method = editingProductId ? "PUT" : "POST";

        const response = await fetch(url, {
            method,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(productData)
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Could not save product.");
        }

        resetForm();

        await loadProducts();

        showInventoryScreen();

        tableMessage.style.color = "green";
        tableMessage.textContent = result.message;

    } catch (error) {
        formMessage.style.color = "red";
        formMessage.textContent = error.message;

    } finally {
        saveProductButton.disabled = false;
        saveProductButton.textContent = wasEditing
            ? "Update Product"
            : "Add Product";
    }
});

// EDIT AND DELETE BUTTONS
productsTableBody.addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const productId = Number(button.dataset.id);
    const product = products.find(item => Number(item.id) === productId);

    if (!product) return;

    if (button.dataset.action === "edit") {
        editingProductId = product.id;

        document.getElementById("product_name").value =
            product.product_name;

        categorySelect.value = product.category_id
            ? String(product.category_id)
            : "";

        document.getElementById("description").value =
            product.description || "";

        document.getElementById("selling_price").value =
            product.selling_price;

        document.getElementById("buying_price").value =
            product.buying_price;

        document.getElementById("stock_quantity").value =
            product.stock_quantity;

        document.getElementById("low_stock_level").value =
            product.low_stock_level;

        document.getElementById("formTitle").textContent = "Edit Product";
        saveProductButton.textContent = "Update Product";
        cancelEditButton.hidden = false;

        formMessage.style.color = "";
        formMessage.textContent = "Editing " + product.product_name;

        showProductScreen();
    }

    if (button.dataset.action === "delete") {
        const confirmed = confirm(
            `Are you sure you want to delete ${product.product_name}?`
        );

        if (!confirmed) return;

        button.disabled = true;

        try {
            const response = await fetch(
                `/api/inventory/${productId}`,
                { method: "DELETE" }
            );

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || "Could not delete product.");
            }

            tableMessage.style.color = "green";
            tableMessage.textContent = result.message;

            await loadProducts();

        } catch (error) {
            tableMessage.style.color = "red";
            tableMessage.textContent = error.message;

        } finally {
            button.disabled = false;
        }
    }
});

// CATEGORY FILTER CLICK
categoryFilters.addEventListener("click", event => {
    const button = event.target.closest("button[data-category-filter]");

    if (!button) return;

    selectedCategory = button.dataset.categoryFilter;

    renderCategoryFilters();
    renderProducts();
});

// OPEN ADD PRODUCT SCREEN
openAddProductButton.addEventListener("click", openNewProductForm);

// BACK TO INVENTORY
backToInventoryButton.addEventListener("click", () => {
    if (editingProductId) {
        resetForm();
    }

    showInventoryScreen();
});

// CANCEL EDIT
cancelEditButton.addEventListener("click", () => {
    resetForm();
    showInventoryScreen();
});

// SEARCH PRODUCTS
productSearch.addEventListener("input", renderProducts);

// LOG OUT
logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    try {
        const response = await fetch("/api/auth/logout", {
            method: "POST"
        });

        const result = await response.json();

        if (response.ok && result.success) {
            window.location.href = "/login.html";
            return;
        }

        alert(result.message || "Could not log out.");

    } catch (error) {
        alert("Unable to connect to the server.");

    } finally {
        logoutButton.disabled = false;
    }
});

// SHOW PULL-TO-REFRESH INDICATOR
function showPullRefreshIndicator(message, refreshing = false) {
    if (!pullRefreshIndicator) return;

    pullRefreshText.textContent = message;
    pullRefreshIndicator.classList.add("visible");

    if (refreshing) {
        pullRefreshIndicator.classList.add("refreshing");
    } else {
        pullRefreshIndicator.classList.remove("refreshing");
    }
}

// HIDE PULL-TO-REFRESH INDICATOR
function hidePullRefreshIndicator() {
    if (!pullRefreshIndicator) return;

    pullRefreshIndicator.classList.remove("visible", "refreshing");
}

// REFRESH INVENTORY DATA
async function refreshInventoryDashboard() {
    if (inventoryRefreshing) return;

    inventoryRefreshing = true;

    showPullRefreshIndicator("Refreshing inventory...", true);

    try {
        await loadCategories();
        await loadProducts();

        tableMessage.style.color = "green";
        tableMessage.textContent = "Inventory updated successfully.";

        showPullRefreshIndicator("Inventory updated successfully.");

    } catch (error) {
        console.error("Inventory refresh error:", error);

        showPullRefreshIndicator("Refresh failed. Please try again.");

        tableMessage.style.color = "red";
        tableMessage.textContent = error.message;

    } finally {
        inventoryRefreshing = false;

        setTimeout(() => {
            hidePullRefreshIndicator();
        }, 1200);
    }
}

// PULL-DOWN-TO-REFRESH: TOUCH START
document.addEventListener("touchstart", event => {
    if (inventoryRefreshing) return;
    if (!inventoryHomeView || inventoryHomeView.hidden) return;
    if (window.scrollY > 0) return;

    const target = event.target;

    if (
        target.closest("input") ||
        target.closest("textarea") ||
        target.closest("select") ||
        target.closest("button") ||
        target.closest(".mobile-bottom-nav")
    ) {
        return;
    }

    touchStartY = event.touches[0].clientY;
    pullDistance = 0;
    pullRefreshTriggered = false;

}, { passive: true });

// PULL-DOWN-TO-REFRESH: TOUCH MOVE
document.addEventListener("touchmove", event => {
    if (!touchStartY || inventoryRefreshing) return;
    if (window.scrollY > 0) return;

    const currentY = event.touches[0].clientY;
    pullDistance = Math.max(0, currentY - touchStartY);

    if (pullDistance > 20 && pullRefreshIndicator) {
        showPullRefreshIndicator(
            pullDistance >= PULL_REFRESH_THRESHOLD
                ? "Release to refresh inventory"
                : "Pull down to refresh inventory"
        );
    }

}, { passive: true });

// PULL-DOWN-TO-REFRESH: TOUCH END
document.addEventListener("touchend", () => {
    if (!touchStartY || inventoryRefreshing) {
        touchStartY = 0;
        return;
    }

    if (pullDistance >= PULL_REFRESH_THRESHOLD && !pullRefreshTriggered) {
        pullRefreshTriggered = true;
        refreshInventoryDashboard();
    } else {
        hidePullRefreshIndicator();
    }

    touchStartY = 0;
    pullDistance = 0;

}, { passive: true });

// RESET GESTURE IF TOUCH IS CANCELLED
document.addEventListener("touchcancel", () => {
    touchStartY = 0;
    pullDistance = 0;
    pullRefreshTriggered = false;
    hidePullRefreshIndicator();
}, { passive: true });

// INITIALIZE INVENTORY
async function initializeInventory() {
    try {
        const authenticated = await loadAccount();

        if (!authenticated) return;

        await loadCategories();
        await loadProducts();

        showInventoryScreen();

    } catch (error) {
        console.error(error);

        productsTableBody.innerHTML = `
            <tr>
                <td colspan="6" class="inventory-empty">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        formMessage.textContent = error.message;
        formMessage.style.color = "red";
    }
}

initializeInventory();
