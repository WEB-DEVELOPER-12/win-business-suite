
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD SALE
   Single Product Sale
   Existing Backend Integration
   Inventory → Sell Item Integration
========================================= */

document.addEventListener("DOMContentLoaded", initializeNewSale);

const API_BASE = "";

let products = [];
let debtors = [];
let selectedProduct = null;
let selectedPaymentMethod = "cash";
let isSaving = false;

const elements = {};

/* =========================================
   INITIALIZATION
========================================= */

function initializeNewSale() {
    cacheElements();
    setSaleDate();
    bindEvents();
    selectPaymentMethod("cash");
    updateSummary();
    loadSaleData();
}

function cacheElements() {
    elements.form = document.getElementById("new-sale-form");
    elements.product = document.getElementById("sale-product");
    elements.stockHint = document.getElementById("stock-hint");

    elements.quantity = document.getElementById("sale-qty");
    elements.minus = document.getElementById("qty-minus");
    elements.plus = document.getElementById("qty-plus");

    elements.price = document.getElementById("sale-price");

    elements.creditFields = document.getElementById("credit-fields");
    elements.debtor = document.getElementById("sale-debtor");
    elements.paidNow = document.getElementById("sale-paid-now");

    elements.saleDate = document.getElementById("sale-date");
    elements.discount = document.getElementById("sale-discount");

    elements.total = document.getElementById("summary-total");
    elements.profit = document.getElementById("summary-profit");

    elements.banner = document.getElementById("sale-saved-banner");
    elements.bannerText = document.getElementById("sale-saved-text");

    elements.submit = elements.form?.querySelector(
        'button[type="submit"]'
    );
}

/* =========================================
   EVENTS
========================================= */

function bindEvents() {
    elements.product?.addEventListener("change", handleProductChange);

    elements.quantity?.addEventListener("input", updateSummary);
    elements.discount?.addEventListener("input", updateSummary);
    elements.paidNow?.addEventListener("input", updateSummary);

    elements.minus?.addEventListener("click", () => {
        elements.quantity.value = Math.max(1, getQuantity() - 1);
        updateSummary();
    });

    elements.plus?.addEventListener("click", () => {
        const maximum = selectedProduct?.stock ?? 999999;

        elements.quantity.value = Math.min(
            maximum,
            getQuantity() + 1
        );

        updateSummary();
    });

    document.querySelectorAll('[role="tab"][data-method]')
        .forEach(tab => {
            tab.addEventListener("click", () => {
                selectPaymentMethod(tab.dataset.method);
            });
        });

    elements.form?.addEventListener("submit", handleSaleSubmit);

    const backButton = document.querySelector(
        'button[aria-label="Back to Sales"]'
    );

    backButton?.addEventListener("click", () => {
        window.location.href = "/sales.html";
    });
}

/* =========================================
   API REQUEST
========================================= */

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

    if (response.status === 401) {
        window.location.href = "/login.html";
        throw new Error("Your session has expired. Please log in again.");
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message ||
            result.error ||
            "Something went wrong."
        );
    }

    return result;
}

/* =========================================
   LOAD INVENTORY AND DEBTORS
========================================= */

async function loadSaleData() {
    try {
        const [inventoryResult, debtorResult] = await Promise.all([
            apiRequest("/api/inventory"),
            apiRequest("/api/debtors")
        ]);

        products = normalizeProducts(
            inventoryResult.products ||
            inventoryResult.inventory ||
            inventoryResult.items ||
            []
        );

        debtors = normalizeDebtors(
            debtorResult.debtors ||
            debtorResult.customers ||
            debtorResult.items ||
            []
        );

        populateProducts();
        populateDebtors();

        // Automatically select product sent from Inventory
        const requestedProductId = Number(
            new URLSearchParams(window.location.search).get("productId")
        );

        if (requestedProductId > 0) {
            const requestedProduct = products.find(
                product => product.id === requestedProductId
            );

            if (requestedProduct) {
                elements.product.value = String(requestedProductId);
                handleProductChange();
            } else {
                showMessage(
                    "The requested product could not be found. Please select a product.",
                    "error"
                );
            }
        }

    } catch (error) {
        console.error("Add Sale loading error:", error);
        showMessage(error.message, "error");
    }
}

/* =========================================
   NORMALIZE PRODUCTS
========================================= */

function normalizeProducts(items) {
    return items.map(product => ({
        id: Number(product.id),

        name:
            product.product_name ||
            product.name ||
            "Unnamed product",

        category:
            product.category_name ||
            product.category ||
            "",

        price: Number(
            product.selling_price ??
            product.price ??
            0
        ),

        buyingPrice: Number(
            product.buying_price ??
            product.cost_price ??
            0
        ),

        stock: Number(
            product.stock_quantity ??
            product.quantity ??
            0
        )

    })).filter(product =>
        Number.isInteger(product.id) &&
        product.id > 0
    );
}

/* =========================================
   NORMALIZE DEBTORS
========================================= */

function normalizeDebtors(items) {
    return items.map(debtor => ({
        id: Number(debtor.customer_id ?? debtor.id),

        name:
            debtor.full_name ||
            debtor.customer_name ||
            debtor.name ||
            "Unnamed customer",

        creditEnabled:
            debtor.credit_enabled === true ||
            debtor.credit_enabled === 1 ||
            debtor.credit_enabled === "1" ||
            debtor.credit_enabled === "true"

    })).filter(debtor =>
        Number.isInteger(debtor.id) &&
        debtor.id > 0
    );
}

/* =========================================
   POPULATE PRODUCT SELECT
========================================= */

function populateProducts() {
    if (!elements.product) return;

    elements.product.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a product...";

    elements.product.appendChild(placeholder);

    products.forEach(product => {
        const option = document.createElement("option");

        option.value = product.id;
        option.textContent = product.name;

        option.dataset.sell = product.price;
        option.dataset.buy = product.buyingPrice;
        option.dataset.stock = product.stock;

        elements.product.appendChild(option);
    });
}

/* =========================================
   POPULATE DEBTOR SELECT
========================================= */

function populateDebtors() {
    if (!elements.debtor) return;

    elements.debtor.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a debtor...";

    elements.debtor.appendChild(placeholder);

    debtors.forEach(debtor => {
        const option = document.createElement("option");

        option.value = debtor.id;
        option.textContent = debtor.name;

        option.dataset.creditEnabled = String(
            debtor.creditEnabled
        );

        elements.debtor.appendChild(option);
    });
}

/* =========================================
   PRODUCT SELECTION
========================================= */

function handleProductChange() {
    const productId = Number(elements.product.value);

    selectedProduct = products.find(
        product => product.id === productId
    ) || null;

    elements.price.readOnly = true;

    if (!selectedProduct) {
        elements.price.value = 0;
        elements.stockHint.textContent =
            "0 in stock · Buy KES 0 per unit";

        elements.quantity.value = 1;

        updateSummary();
        return;
    }

    elements.price.value = selectedProduct.price.toFixed(2);

    elements.stockHint.textContent =
        `${selectedProduct.stock} in stock · Buy ${formatMoney(selectedProduct.buyingPrice)} per unit`;

    elements.quantity.value = 1;
    elements.quantity.max = selectedProduct.stock;

    updateSummary();
}

/* =========================================
   PAYMENT METHOD
========================================= */

function selectPaymentMethod(method) {
    const normalized = String(method || "").toLowerCase();

    if (!["cash", "m-pesa", "credit"].includes(normalized)) {
        return;
    }

    selectedPaymentMethod =
        normalized === "m-pesa" ? "mpesa" : normalized;

    document.querySelectorAll('[role="tab"][data-method]')
        .forEach(tab => {
            const active =
                tab.dataset.method.toLowerCase() === normalized;

            tab.setAttribute("aria-selected", String(active));

            tab.classList.toggle(
                "bg-win-green-tint",
                active
            );

            tab.classList.toggle(
                "text-win-green",
                active
            );

            tab.classList.toggle(
                "text-on-surface-muted",
                !active
            );
        });

    const isCredit = selectedPaymentMethod === "credit";

    if (elements.creditFields) {
        elements.creditFields.hidden = !isCredit;
    }

    if (!isCredit && elements.paidNow) {
        elements.paidNow.value = 0;
    }

    updateSummary();
}

/* =========================================
   SALE CALCULATIONS
========================================= */

function getQuantity() {
    const value = Number(elements.quantity?.value || 1);

    return Number.isFinite(value)
        ? Math.max(1, Math.floor(value))
        : 1;
}

function getDiscount() {
    return Number(elements.discount?.value || 0);
}

function calculateSale() {
    const quantity = getQuantity();

    const price = selectedProduct?.price || 0;
    const buyingPrice = selectedProduct?.buyingPrice || 0;

    const subtotal = price * quantity;
    const discount = getDiscount();

    const total = subtotal - discount;

    const profit =
        (price - buyingPrice) * quantity - discount;

    return {
        quantity,
        subtotal,
        discount,
        total,
        profit
    };
}

function updateSummary() {
    const sale = calculateSale();

    if (elements.total) {
        elements.total.textContent = formatMoney(
            Math.max(0, sale.total)
        );
    }

    if (elements.profit) {
        elements.profit.textContent =
            `+${formatMoney(sale.profit)}`;
    }
}

/* =========================================
   CURRENCY FORMATTING
========================================= */

function formatMoney(amount) {
    return new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        minimumFractionDigits: 2
    }).format(Number(amount || 0));
}

/* =========================================
   SALE DATE
========================================= */

function setSaleDate() {
    if (!elements.saleDate) return;

    const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Nairobi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());

    elements.saleDate.value = today;
    elements.saleDate.readOnly = true;
}

/* =========================================
   RECORD SALE
========================================= */

async function handleSaleSubmit(event) {
    event.preventDefault();

    if (isSaving) return;

    hideMessage();

    if (!selectedProduct) {
        showMessage("Please select a product.", "error");
        return;
    }

    const sale = calculateSale();

    if (selectedProduct.stock <= 0) {
        showMessage("This product is out of stock.", "error");
        return;
    }

    if (sale.quantity > selectedProduct.stock) {
        showMessage(
            `Only ${selectedProduct.stock} units are available.`,
            "error"
        );
        return;
    }

    if (!Number.isFinite(sale.discount) || sale.discount < 0) {
        showMessage("Enter a valid discount.", "error");
        return;
    }

    if (sale.discount > sale.subtotal) {
        showMessage(
            "Discount cannot exceed the subtotal.",
            "error"
        );
        return;
    }

    if (sale.total <= 0) {
        showMessage(
            "Sale total must be greater than zero.",
            "error"
        );
        return;
    }

    const isCredit = selectedPaymentMethod === "credit";

    let customerId = null;
    let amountPaid = sale.total;

    if (isCredit) {
        customerId = Number(elements.debtor?.value || 0) || null;

        amountPaid = Number(elements.paidNow?.value || 0);

        if (!Number.isFinite(amountPaid) || amountPaid < 0) {
            showMessage("Enter a valid amount paid.", "error");
            return;
        }

        if (amountPaid > sale.total) {
            showMessage(
                "Amount paid cannot exceed the sale total.",
                "error"
            );
            return;
        }

        if (amountPaid < sale.total) {
            if (!customerId) {
                showMessage(
                    "Select a registered debtor for an unpaid balance.",
                    "error"
                );
                return;
            }

            const debtor = debtors.find(
                item => item.id === customerId
            );

            if (!debtor || !debtor.creditEnabled) {
                showMessage(
                    "This customer's credit is not enabled. Enable credit or collect full payment.",
                    "error"
                );
                return;
            }
        }
    }

    const paymentMethod = isCredit
        ? "cash"
        : selectedPaymentMethod;

    const payments = amountPaid > 0
        ? [{
            amount: amountPaid,
            payment_method: paymentMethod,
            reference: "",
            notes: ""
        }]
        : [];

    const payload = {
        customer_id: customerId,

        items: [{
            product_id: selectedProduct.id,
            quantity: sale.quantity
        }],

        discount_amount: sale.discount,
        notes: "",
        payments
    };

    try {
        isSaving = true;
        setSavingState(true);

        const result = await apiRequest("/api/sales", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        const saleNumber =
            result.sale?.sale_number || "Recorded";

        showMessage(
            `Sale ${saleNumber} recorded successfully.`,
            "success"
        );

        // Refresh inventory without undoing a successful sale
        try {
            await refreshInventory();
        } catch (refreshError) {
            console.error(
                "Inventory refresh failed:",
                refreshError
            );
        }

        elements.form.reset();

        selectedProduct = null;

        elements.price.value = 0;
        elements.stockHint.textContent =
            "0 in stock · Buy KES 0 per unit";

        elements.quantity.value = 1;
        elements.discount.value = 0;
        elements.paidNow.value = 0;

        selectPaymentMethod("cash");
        setSaleDate();
        updateSummary();

    } catch (error) {
        console.error("Sale recording error:", error);
        showMessage(error.message, "error");

    } finally {
        isSaving = false;
        setSavingState(false);
    }
}

/* =========================================
   REFRESH INVENTORY
========================================= */

async function refreshInventory() {
    const result = await apiRequest("/api/inventory");

    products = normalizeProducts(
        result.products ||
        result.inventory ||
        result.items ||
        []
    );

    populateProducts();
}

/* =========================================
   BUTTON STATE
========================================= */

function setSavingState(saving) {
    if (!elements.submit) return;

    elements.submit.disabled = saving;

    elements.submit.classList.toggle(
        "opacity-60",
        saving
    );

    elements.submit.classList.toggle(
        "cursor-not-allowed",
        saving
    );

    const buttonText = elements.submit.querySelector(
        "span:last-child"
    );

    if (buttonText) {
        buttonText.textContent = saving
            ? "Recording Sale..."
            : "Record Sale";
    }
}

/* =========================================
   MESSAGES
========================================= */

function showMessage(message, type = "error") {
    if (!elements.banner || !elements.bannerText) {
        alert(message);
        return;
    }

    elements.bannerText.textContent = message;

    elements.banner.hidden = false;

    elements.banner.classList.toggle(
        "bg-win-green-tint",
        type === "success"
    );

    elements.banner.classList.toggle(
        "border-win-green",
        type === "success"
    );

    elements.banner.classList.toggle(
        "text-red-400",
        type === "error"
    );

    elements.banner.classList.toggle(
        "text-win-green",
        type === "success"
    );
}

function hideMessage() {
    if (elements.banner) {
        elements.banner.hidden = true;
    }
}
