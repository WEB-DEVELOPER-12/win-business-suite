
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const API_BASE = "/api";

    // ==========================================
    // PAGE ELEMENTS
    // ==========================================

    const productSearch = document.getElementById("productSearch");
    const productList = document.getElementById("productList");

    const addDebtForm = document.getElementById("addDebtForm");
    const selectedCard = document.getElementById("selectedCard");
    const selectedProducts = document.getElementById("selectedProducts");

    const customerName = document.getElementById("customerName");
    const customerPhone = document.getElementById("customerPhone");
    const dueDate = document.getElementById("dueDate");

    const debtDiscount = document.getElementById("debtDiscount");
    const debtBottomActions = document.getElementById("debtBottomActions");
    const debtTotal = document.getElementById("debtTotal");

    const recordDebtButton = document.getElementById("recordDebtButton");
    const debtFormMessage = document.getElementById("debtFormMessage");

    // ==========================================
    // STATE
    // ==========================================

    let inventoryProducts = [];
    let selectedItems = [];

    // ==========================================
    // HELPERS
    // ==========================================

    function formatCurrency(amount) {
        return new Intl.NumberFormat("en-KE", {
            style: "currency",
            currency: "KES",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(Number(amount) || 0);
    }

    function showMessage(message, type = "error") {
        if (!debtFormMessage) return;

        debtFormMessage.textContent = message;
        debtFormMessage.style.color =
            type === "success" ? "#00c98b" : "#ff5555";
    }

    function clearMessage() {
        if (debtFormMessage) {
            debtFormMessage.textContent = "";
        }
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(`${API_BASE}${url}`, {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...(options.headers || {})
            }
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || "Something went wrong. Please try again."
            );
        }

        return result;
    }

    function getProductId(product) {
        return Number(product.id);
    }

    function getProductName(product) {
        return product.product_name || product.name || "Unnamed Product";
    }

    function getSellingPrice(product) {
        return Number(product.selling_price) || 0;
    }

    function getStock(product) {
        return Number(product.stock_quantity) || 0;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => {
            const replacements = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return replacements[character];
        });
    }

    // ==========================================
    // LOAD INVENTORY
    // ==========================================

    async function loadProducts() {
        productList.innerHTML = `
            <p class="loading-message">Loading products...</p>
        `;

        try {
            const result = await apiRequest("/inventory");

            inventoryProducts = Array.isArray(result)
                ? result
                : result.products || result.inventory || [];

            renderProducts(inventoryProducts);

        } catch (error) {
            productList.innerHTML = `
                <p class="empty-message">
                    ${escapeHTML(error.message)}
                </p>
            `;
        }
    }

    // ==========================================
    // DISPLAY PRODUCT LIST
    // ==========================================

    function renderProducts(products) {
        if (!products.length) {
            productList.innerHTML = `
                <p class="empty-message">No products found.</p>
            `;
            return;
        }

        productList.innerHTML = products.map(product => {
            const id = getProductId(product);
            const name = getProductName(product);
            const price = getSellingPrice(product);
            const stock = getStock(product);

            const alreadySelected = selectedItems.some(
                item => getProductId(item.product) === id
            );

            const unavailable = stock <= 0;

            return `
                <div class="product-card">
                    <div class="product-info">
                        <div class="product-name">
                            ${escapeHTML(name)}
                        </div>

                        <div class="product-meta">
                            ${formatCurrency(price)}
                            <span> · </span>
                            Stock: ${stock}
                        </div>
                    </div>

                    <button
                        type="button"
                        class="add-product-button"
                        data-product-id="${id}"
                        ${unavailable || alreadySelected ? "disabled" : ""}
                        aria-label="Add ${escapeHTML(name)}"
                    >
                        ${alreadySelected ? "✓" : "+"}
                    </button>
                </div>
            `;
        }).join("");
    }

    // ==========================================
    // PRODUCT SEARCH
    // ==========================================

    productSearch.addEventListener("input", () => {
        const searchTerm = productSearch.value
            .trim()
            .toLowerCase();

        const filteredProducts = inventoryProducts.filter(product => {
            const name = getProductName(product).toLowerCase();
            const category = String(
                product.category_name || ""
            ).toLowerCase();

            return name.includes(searchTerm) ||
                category.includes(searchTerm);
        });

        renderProducts(filteredProducts);
    });

    // ==========================================
    // ADD PRODUCT
    // ==========================================

    productList.addEventListener("click", event => {
        const button = event.target.closest(".add-product-button");

        if (!button || button.disabled) return;

        const productId = Number(button.dataset.productId);

        const product = inventoryProducts.find(
            item => getProductId(item) === productId
        );

        if (!product) return;

        if (getStock(product) <= 0) {
            showMessage("This product is out of stock.");
            return;
        }

        const alreadySelected = selectedItems.some(
            item => getProductId(item.product) === productId
        );

        if (alreadySelected) return;

        selectedItems.push({
            product,
            quantity: 1
        });

        clearMessage();
        renderSelectedProducts();

        renderProducts(
            inventoryProducts.filter(product => {
                const searchTerm = productSearch.value
                    .trim()
                    .toLowerCase();

                return getProductName(product)
                    .toLowerCase()
                    .includes(searchTerm) ||
                    String(product.category_name || "")
                        .toLowerCase()
                        .includes(searchTerm);
            })
        );
    });

    // ==========================================
    // SELECTED PRODUCTS
    // ==========================================

    function renderSelectedProducts() {
        const hasProducts = selectedItems.length > 0;

        selectedCard.hidden = !hasProducts;
        debtBottomActions.hidden = !hasProducts;

        if (!hasProducts) {
            selectedProducts.innerHTML = "";
            updateTotal();
            return;
        }

        selectedProducts.innerHTML = selectedItems.map((item, index) => {
            const product = item.product;
            const name = getProductName(product);
            const price = getSellingPrice(product);

            return `
                <div class="selected-product">
                    <div class="selected-product-info">
                        <div class="selected-product-name">
                            ${escapeHTML(name)}
                        </div>

                        <div class="selected-product-meta">
                            ${formatCurrency(price)} each
                        </div>
                    </div>

                    <div class="quantity-controls">
                        <button
                            type="button"
                            class="quantity-button"
                            data-action="decrease"
                            data-index="${index}"
                            aria-label="Decrease quantity"
                        >
                            −
                        </button>

                        <span class="quantity-value">
                            ${item.quantity}
                        </span>

                        <button
                            type="button"
                            class="quantity-button"
                            data-action="increase"
                            data-index="${index}"
                            aria-label="Increase quantity"
                        >
                            +
                        </button>

                        <button
                            type="button"
                            class="quantity-button remove-product-button"
                            data-action="remove"
                            data-index="${index}"
                            aria-label="Remove product"
                        >
                            ×
                        </button>
                    </div>
                </div>
            `;
        }).join("");

        updateTotal();
    }

    // ==========================================
    // QUANTITY AND REMOVE BUTTONS
    // ==========================================

    selectedProducts.addEventListener("click", event => {
        const button = event.target.closest(".quantity-button");

        if (!button) return;

        const index = Number(button.dataset.index);
        const action = button.dataset.action;

        const item = selectedItems[index];

        if (!item) return;

        if (action === "increase") {
            if (item.quantity >= getStock(item.product)) {
                showMessage("You cannot exceed the available stock.");
                return;
            }

            item.quantity++;
        }

        if (action === "decrease") {
            if (item.quantity > 1) {
                item.quantity--;
            }
        }

        if (action === "remove") {
            selectedItems.splice(index, 1);
        }

        clearMessage();
        renderSelectedProducts();

        const searchTerm = productSearch.value.trim().toLowerCase();

        renderProducts(inventoryProducts.filter(product => {
            return getProductName(product)
                .toLowerCase()
                .includes(searchTerm) ||
                String(product.category_name || "")
                    .toLowerCase()
                    .includes(searchTerm);
        }));
    });

    // ==========================================
    // TOTAL AND DISCOUNT CALCULATION
    // ==========================================

    function calculateSubtotal() {
        return selectedItems.reduce((total, item) => {
            return total +
                (getSellingPrice(item.product) * item.quantity);
        }, 0);
    }

    function calculateDiscount() {
        const rawValue = debtDiscount.value.trim();

        if (rawValue === "") return 0;

        return Number(rawValue);
    }

    function calculateFinalTotal() {
        return calculateSubtotal() - calculateDiscount();
    }

    function updateTotal() {
        const subtotal = calculateSubtotal();
        const discount = calculateDiscount();
        const total = subtotal - discount;

        debtTotal.textContent = formatCurrency(
            Number.isFinite(total) ? Math.max(0, total) : 0
        );

        if (
            !Number.isFinite(discount) ||
            discount < 0 ||
            discount > subtotal
        ) {
            debtTotal.style.color = "#ff5555";
        } else {
            debtTotal.style.color = "#00c98b";
        }
    }

    debtDiscount.addEventListener("input", () => {
        clearMessage();
        updateTotal();
    });

    // ==========================================
    // CUSTOMER LOOKUP
    // ==========================================

    function normalizePhone(phone) {
        return String(phone || "").replace(/\D/g, "");
    }

    async function findOrCreateCustomer() {
        const name = customerName.value.trim();
        const phone = customerPhone.value.trim();

        const result = await apiRequest("/debtors");

        const debtors = Array.isArray(result)
            ? result
            : result.debtors || [];

        const normalizedPhone = normalizePhone(phone);

        const existingCustomer = debtors.find(debtor => {
            return normalizePhone(debtor.phone) === normalizedPhone;
        });

        if (existingCustomer) {
            return existingCustomer.id;
        }

        const created = await apiRequest("/debtors", {
            method: "POST",
            body: JSON.stringify({
                full_name: name,
                phone: phone
            })
        });

        if (!created.debtor_id) {
            throw new Error(
                "Customer was created, but the server did not return a customer ID."
            );
        }

        return created.debtor_id;
    }

    // ==========================================
    // RECORD DEBT
    // ==========================================

    addDebtForm.addEventListener("submit", async event => {
        event.preventDefault();
        clearMessage();

        if (!selectedItems.length) {
            showMessage("Please add at least one product.");
            return;
        }

        const name = customerName.value.trim();
        const phone = customerPhone.value.trim();

        if (!name || !phone) {
            showMessage("Please enter the customer's name and phone number.");
            return;
        }

        if (selectedItems.some(item =>
            item.quantity > getStock(item.product)
        )) {
            showMessage("One or more products exceed the available stock.");
            return;
        }

        const subtotal = calculateSubtotal();
        const discount = calculateDiscount();
        const total = calculateFinalTotal();

        if (!Number.isFinite(discount) || discount < 0) {
            showMessage("Please enter a valid discount amount.");
            return;
        }

        if (discount > subtotal) {
            showMessage("Discount cannot be greater than the products total.");
            return;
        }

        if (total <= 0) {
            showMessage("The debt total must be greater than zero.");
            return;
        }

        const selectedDueDate = dueDate.value || null;

        recordDebtButton.disabled = true;
        recordDebtButton.textContent = "Recording...";

        try {
            const customerId = await findOrCreateCustomer();

            const transactionItems = selectedItems.map(item => ({
                product_id: getProductId(item.product),
                quantity: item.quantity
            }));

            const transactionResult = await apiRequest(
                `/debtors/${customerId}/transactions`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        items: transactionItems,
                        discount_amount: discount,
                        due_date: selectedDueDate,
                        notes: "Debt recorded through Add Debt page."
                    })
                }
            );

            showMessage(
                transactionResult.message || "Debt recorded successfully.",
                "success"
            );

            addDebtForm.reset();
            selectedItems = [];

            renderSelectedProducts();
            renderProducts(inventoryProducts);

            setTimeout(() => {
                window.location.href = "/debtors.html";
            }, 1200);

        } catch (error) {
            showMessage(error.message);
        } finally {
            recordDebtButton.disabled = false;
            recordDebtButton.textContent = "Record Debt";
        }
    });

    // ==========================================
    // INITIALIZE PAGE
    // ==========================================

    loadProducts();
    renderSelectedProducts();
});
