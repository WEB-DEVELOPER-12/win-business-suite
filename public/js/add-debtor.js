
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD DEBTOR
   Creates customer, debt transaction,
   and optional initial payment.
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    const API = "/api";

    const form = document.getElementById("add-debtor-form");
    const nameInput = document.getElementById("debtor-name");
    const phoneInput = document.getElementById("debtor-phone");
    const dueInput = document.getElementById("debtor-due");

    const productSelect = document.getElementById("debtor-product");
    const stockHint = document.getElementById("debtor-stock-hint");
    const quantityInput = document.getElementById("debtor-qty");
    const unitPriceInput = document.getElementById("debtor-unit-price");

    const totalInput = document.getElementById("debtor-total");
    const paidInput = document.getElementById("debtor-paid");

    const unpaidSummary = document.getElementById("summary-unpaid");
    const paidSummary = document.getElementById("summary-paid");

    const savedBanner = document.getElementById("debtor-saved-banner");
    const savedText = document.getElementById("debtor-saved-text");

    const submitButton = form.querySelector('button[type="submit"]');
    const originalButtonHTML = submitButton.innerHTML;

    const minusButton = document.getElementById("debtor-qty-minus");
    const plusButton = document.getElementById("debtor-qty-plus");

    let products = [];
    let categoriesLoaded = false;

    /* =========================================
       HELPERS
    ========================================= */

    function formatKES(amount) {
        return "KES " + Number(amount || 0).toLocaleString("en-KE", {
            maximumFractionDigits: 2
        });
    }

    function kenyaToday() {
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: "Africa/Nairobi",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).format(new Date());
    }

    function showMessage(message, isError = false) {
        savedBanner.hidden = false;
        savedText.textContent = message;

        savedBanner.classList.toggle("border-win-green", !isError);
        savedBanner.classList.toggle("border-error", isError);
        savedBanner.classList.toggle("bg-win-green-tint", !isError);
    }

    function hideMessage() {
        savedBanner.hidden = true;
    }

    async function apiRequest(url, options = {}) {
        const response = await fetch(`${API}${url}`, {
            credentials: "same-origin",
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {})
            }
        });

        if (response.status === 401) {
            window.location.href = "/login.html";
            throw new Error("Your session has expired. Please log in again.");
        }

        let data = {};

        try {
            data = await response.json();
        } catch {
            data = {};
        }

        if (!response.ok) {
            throw new Error(
                data.message ||
                data.error ||
                "Something went wrong. Please try again."
            );
        }

        return data;
    }

    function getSelectedProduct() {
        const productId = productSelect.value;
        return products.find(product => String(product.id) === String(productId));
    }

    function getNumber(input) {
        const value = Number(input.value);
        return Number.isFinite(value) ? value : 0;
    }

    /* =========================================
       LOAD INVENTORY PRODUCTS
    ========================================= */

    async function loadProducts() {
        productSelect.innerHTML =
            '<option value="">Loading products...</option>';

        try {
            const data = await apiRequest("/inventory");

            products = (data.products || []).map(product => ({
                id: product.id,
                name: product.product_name,
                price: Number(product.selling_price || 0),
                stock: Number(product.stock_quantity || 0)
            }));

            productSelect.innerHTML =
                '<option value="">Select a product...</option>';

            products.forEach(product => {
                const option = document.createElement("option");
                option.value = product.id;
                option.textContent = product.name;
                productSelect.appendChild(option);
            });

            categoriesLoaded = true;
            updateProductDetails();

        } catch (error) {
            productSelect.innerHTML =
                '<option value="">Unable to load products</option>';

            showMessage(error.message, true);
        }
    }

    /* =========================================
       PRODUCT AND AMOUNT CALCULATIONS
    ========================================= */

    function updateProductDetails() {
        const product = getSelectedProduct();

        if (!product) {
            unitPriceInput.value = "0";
            stockHint.textContent = "Select a product to continue.";
            updateTotals();
            return;
        }

        // Use the actual selling price stored in inventory.
        unitPriceInput.value = product.price;

        stockHint.textContent =
            `${product.stock} in stock · ${formatKES(product.price)} per unit`;

        updateTotals();
    }

    function updateTotals() {
        const quantity = Math.max(
            1,
            Math.floor(getNumber(quantityInput))
        );

        const unitPrice = Math.max(0, getNumber(unitPriceInput));

        const total = quantity * unitPrice;
        const paid = Math.max(0, getNumber(paidInput));
        const unpaid = Math.max(0, total - paid);

        // Total debt is calculated, never manually edited.
        totalInput.value = total.toFixed(2);

        unpaidSummary.textContent = formatKES(unpaid);
        paidSummary.textContent = formatKES(paid);
    }

    /* =========================================
       QUANTITY CONTROLS
    ========================================= */

    minusButton.addEventListener("click", () => {
        const quantity = Math.max(
            1,
            Math.floor(getNumber(quantityInput)) - 1
        );

        quantityInput.value = quantity;
        updateTotals();
    });

    plusButton.addEventListener("click", () => {
        const quantity = Math.max(
            1,
            Math.floor(getNumber(quantityInput)) + 1
        );

        quantityInput.value = quantity;
        updateTotals();
    });

    productSelect.addEventListener("change", updateProductDetails);

    quantityInput.addEventListener("input", updateTotals);
    paidInput.addEventListener("input", updateTotals);

    /* =========================================
       TOTAL DEBT IS READ-ONLY
    ========================================= */

    totalInput.readOnly = true;
    totalInput.setAttribute("aria-readonly", "true");

    // The price comes from the saved inventory product.
    unitPriceInput.readOnly = true;
    unitPriceInput.setAttribute("aria-readonly", "true");

    /* =========================================
       DATE INPUT
    ========================================= */

    dueInput.type = "date";
    dueInput.min = kenyaToday();

    /* =========================================
       BACK BUTTON
    ========================================= */

    const backButton = document.querySelector(
        'button[aria-label="Back to Debtors"]'
    );

    if (backButton) {
        backButton.addEventListener("click", () => {
            window.location.href = "/debtors.html";
        });
    }

    /* =========================================
       VALIDATION
    ========================================= */

    function validateForm() {
        const name = nameInput.value.trim();
        const product = getSelectedProduct();

        const quantity = Math.floor(getNumber(quantityInput));
        const total = getNumber(totalInput);
        const paid = getNumber(paidInput);

        if (!name) {
            throw new Error("Please enter the customer's name.");
        }

        if (!product) {
            throw new Error("Please select a product.");
        }

        if (!Number.isInteger(quantity) || quantity < 1) {
            throw new Error("Please enter a valid quantity.");
        }

        if (quantity > product.stock) {
            throw new Error(
                `Only ${product.stock} units of ${product.name} are available.`
            );
        }

        if (total <= 0) {
            throw new Error("The total debt must be greater than zero.");
        }

        if (paid < 0 || paid > total) {
            throw new Error(
                "Paid Now cannot be greater than the total debt."
            );
        }

        if (dueInput.value && dueInput.value < kenyaToday()) {
            throw new Error("Due date cannot be in the past.");
        }

        return {
            name,
            phone: phoneInput.value.trim(),
            product,
            quantity,
            total,
            paid
        };
    }

    /* =========================================
       CREATE DEBTOR
    ========================================= */

    async function createDebtor(details) {
        const data = await apiRequest("/debtors", {
            method: "POST",
            body: JSON.stringify({
                full_name: details.name,
                phone: details.phone || null
            })
        });

        const debtorId =
            data.debtor?.id ||
            data.customer?.id ||
            data.debtor_id ||
            data.customer_id ||
            data.id;

        if (!debtorId) {
            throw new Error(
                "Customer was created, but the server did not return the customer ID. Please check the Debtors list before trying again."
            );
        }

        return debtorId;
    }

    /* =========================================
       CREATE DEBT TRANSACTION
    ========================================= */

    async function createDebtTransaction(debtorId, details) {
        const payload = {
            items: [
                {
                    product_id: details.product.id,
                    quantity: details.quantity
                }
            ]
        };

        if (dueInput.value) {
            payload.due_date = dueInput.value;
        }

        await apiRequest(`/debtors/${debtorId}/transactions`, {
            method: "POST",
            body: JSON.stringify(payload)
        });
    }

    /* =========================================
       RECORD INITIAL PAYMENT
       The current design has no payment-method
       selector, so this uses cash.
    ========================================= */

    async function recordInitialPayment(debtorId, details) {
        if (details.paid <= 0) {
            return;
        }

        const paymentType =
            details.paid === details.total ? "full" : "partial";

        await apiRequest(`/debtors/${debtorId}/payments`, {
            method: "POST",
            body: JSON.stringify({
                amount: details.paid,
                payment_type: paymentType,
                payment_method: "cash",
                payment_date: kenyaToday(),
                notes: "Initial payment recorded when adding debtor."
            })
        });
    }

    /* =========================================
       SUBMIT FORM
    ========================================= */

    form.addEventListener("submit", async event => {
        event.preventDefault();
        hideMessage();

        if (!categoriesLoaded) {
            showMessage("Please wait for products to finish loading.", true);
            return;
        }

        let details;

        try {
            details = validateForm();
        } catch (error) {
            showMessage(error.message, true);
            return;
        }

        submitButton.disabled = true;
        submitButton.classList.add("opacity-60");
        submitButton.innerHTML =
            '<span class="material-symbols-outlined">hourglass_top</span>' +
            '<span>Saving...</span>';

        let debtorId = null;
        let transactionCreated = false;

        try {
            // Step 1: Create the customer.
            debtorId = await createDebtor(details);

            // Step 2: Create the actual product debt.
            await createDebtTransaction(debtorId, details);
            transactionCreated = true;

            // Step 3: Record any payment made immediately.
            try {
                await recordInitialPayment(debtorId, details);
            } catch (paymentError) {
                showMessage(
                    "The debtor and debt were created, but the initial payment could not be recorded: " +
                    paymentError.message +
                    " Open the debtor's profile and record the payment there.",
                    true
                );

                return;
            }

            showMessage(
                `${details.name} added successfully. Total debt: ${formatKES(details.total)}. Unpaid: ${formatKES(details.total - details.paid)}.`
            );

            form.reset();

            quantityInput.value = "1";
            paidInput.value = "0";
            productSelect.value = "";
            unitPriceInput.value = "0";
            stockHint.textContent = "Select a product to continue.";

            updateTotals();

            submitButton.innerHTML =
                '<span class="material-symbols-outlined">check</span>' +
                '<span>Saved Successfully</span>';

            setTimeout(() => {
                window.location.href = "/debtors.html";
            }, 1800);

        } catch (error) {
            if (debtorId && !transactionCreated) {
                showMessage(
                    "The customer was created, but the debt transaction failed: " +
                    error.message +
                    " Check the Debtors list before trying again to avoid creating a duplicate customer.",
                    true
                );
            } else {
                showMessage(error.message, true);
            }

        } finally {
            if (!transactionCreated || getNumber(paidInput) === 0) {
                submitButton.disabled = false;
                submitButton.classList.remove("opacity-60");
                submitButton.innerHTML = originalButtonHTML;
            }
        }
    });

    /* =========================================
       INITIALIZE
    ========================================= */

    updateTotals();
    loadProducts();
});
