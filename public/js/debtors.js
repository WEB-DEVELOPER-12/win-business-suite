
document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const API_BASE = "/api";

    // =========================================================
    // PAGE ELEMENTS
    // =========================================================

    const userName = document.getElementById("userName");
    const logoutButton = document.getElementById("logoutButton");

    const debtorsTableBody = document.getElementById("debtorsTableBody");
    const debtorListMessage = document.getElementById("debtorListMessage");

    const debtorSearch = document.getElementById("debtorSearch");
    const statusFilter = document.getElementById("statusFilter");

    const totalDebtors = document.getElementById("totalDebtors");
    const totalOutstanding = document.getElementById("totalOutstanding");
    const totalPayments = document.getElementById("totalPayments");
    const totalCustomerCredit = document.getElementById("totalCustomerCredit");

    // PAYMENT MODAL
    const paymentModal = document.getElementById("paymentModal");
    const recordPaymentForm = document.getElementById("recordPaymentForm");
    const paymentDebtId = document.getElementById("paymentDebtId");
    const paymentAmount = document.getElementById("paymentAmount");
    const paymentMethod = document.getElementById("paymentMethod");
    const closePaymentModal = document.getElementById("closePaymentModal");
    const cancelPaymentButton = document.getElementById("cancelPaymentButton");

    // V2 REPORT ELEMENTS - PRESERVED
    const reportPeriod = document.getElementById("reportPeriod");
    const reportDateGroup = document.getElementById("reportDateGroup");
    const reportDate = document.getElementById("reportDate");

    const reportMonthGroup = document.getElementById("reportMonthGroup");
    const reportMonth = document.getElementById("reportMonth");

    const reportYearGroup = document.getElementById("reportYearGroup");
    const reportYear = document.getElementById("reportYear");

    const loadDebtorReportButton = document.getElementById("loadDebtorReportButton");
    const debtorReportMessage = document.getElementById("debtorReportMessage");
    const debtorReportResults = document.getElementById("debtorReportResults");

    const reportTitle = document.getElementById("reportTitle");
    const reportDateRange = document.getElementById("reportDateRange");

    const reportOpeningBalance = document.getElementById("reportOpeningBalance");
    const reportGoodsTaken = document.getElementById("reportGoodsTaken");
    const reportPaymentsReceived = document.getElementById("reportPaymentsReceived");
    const reportClosingBalance = document.getElementById("reportClosingBalance");

    const reportTotalDebtors = document.getElementById("reportTotalDebtors");
    const reportAllTimeGoods = document.getElementById("reportAllTimeGoods");
    const reportAllTimePayments = document.getElementById("reportAllTimePayments");
    const reportOutstandingDebt = document.getElementById("reportOutstandingDebt");
    const reportCustomerCredit = document.getElementById("reportCustomerCredit");

    const reportUnpaidCount = document.getElementById("reportUnpaidCount");
    const reportPartialCount = document.getElementById("reportPartialCount");
    const reportPaidCount = document.getElementById("reportPaidCount");
    const reportCreditCount = document.getElementById("reportCreditCount");
    const reportNoActivityCount = document.getElementById("reportNoActivityCount");

    const reportTopDebtorsBody = document.getElementById("reportTopDebtorsBody");

    let debtors = [];
    let debtorTransactions = [];
    let isLoadingDebtors = false;

    // =========================================================
    // GENERAL HELPERS
    // =========================================================

    function formatMoney(amount) {
        return new Intl.NumberFormat("en-KE", {
            style: "currency",
            currency: "KES",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(Number(amount) || 0);
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return entities[character];
        });
    }

    function showMessage(element, message, type = "") {
        if (!element) return;

        element.textContent = message;
        element.className = "message-box";

        if (type === "error") {
            element.classList.add("message-error");
        } else if (type === "success") {
            element.classList.add("message-success");
        }
    }

    function getLocalDate() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function formatDate(value) {
        if (!value) return "Not available";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return String(value).slice(0, 10);
        }

        return new Intl.DateTimeFormat("en-KE", {
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(date);
    }

    async function apiRequest(endpoint, options = {}) {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...(options.headers || {})
            }
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (response.status === 401) {
            window.location.href = "/login.html";
            throw new Error("Your session has expired. Please log in again.");
        }

        if (!response.ok || result.success === false) {
            throw new Error(result.message || "Something went wrong.");
        }

        return result;
    }

    // =========================================================
    // ACCOUNT
    // =========================================================

    async function loadAccount() {
        if (!userName) return;

        try {
            const result = await apiRequest("/auth/me");

            if (result.user) {
                userName.textContent = result.user.full_name || "Account";
            }
        } catch (error) {
            console.error("Account loading error:", error);
            showMessage(debtorListMessage, error.message, "error");
        }
    }

    async function logout() {
        if (!confirm("Are you sure you want to log out?")) return;

        try {
            await apiRequest("/auth/logout", {
                method: "POST"
            });

            window.location.href = "/login.html";
        } catch (error) {
            alert(error.message || "Unable to log out.");
        }
    }

    // =========================================================
    // CUSTOMER HELPERS
    // =========================================================

    function getCreditLimit(debtor) {
        return Math.max(0, Number(debtor.credit_limit) || 0);
    }

    function getAvailableCredit(debtor) {
        const limit = getCreditLimit(debtor);

        if (limit === 0) return null;

        const balance = Math.max(0, Number(debtor.balance) || 0);

        return Math.max(0, limit - balance);
    }

    function getCreditUsagePercent(debtor) {
        const limit = getCreditLimit(debtor);

        if (limit <= 0) return 0;

        const balance = Math.max(0, Number(debtor.balance) || 0);

        return Math.min(100, Math.max(0, (balance / limit) * 100));
    }

    function getStatusLabel(status) {
        const labels = {
            unpaid: "Unpaid",
            partially_paid: "Partially Paid",
            paid: "Paid",
            customer_credit: "Customer Credit",
            no_activity: "No Activity"
        };

        return labels[status] || "Unpaid";
    }

    function getStatusClass(status) {
        const classes = {
            unpaid: "status-unpaid",
            partially_paid: "status-partial",
            paid: "status-paid",
            customer_credit: "status-credit"
        };

        return classes[status] || "";
    }

    function getCustomerStatus(debtor) {
        if (debtor.status) return debtor.status;

        const debt = Number(debtor.total_debt) || 0;
        const paid = Number(debtor.total_paid) || 0;
        const balance = debt - paid;

        if (debt === 0 && paid === 0) return "no_activity";
        if (balance < 0) return "customer_credit";
        if (balance === 0) return "paid";
        if (paid > 0) return "partially_paid";

        return "unpaid";
    }

    function getInitials(name) {
        const words = String(name || "").trim().split(/\s+/).filter(Boolean);

        if (words.length === 0) return "?";

        return words.length === 1
            ? words[0].slice(0, 2).toUpperCase()
            : `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
    }

    function normaliseKenyanPhone(phone) {
        let digits = String(phone || "").replace(/\D/g, "");

        if (digits.startsWith("0")) {
            digits = `254${digits.slice(1)}`;
        } else if (/^[17]\d{8}$/.test(digits)) {
            digits = `254${digits}`;
        }

        return digits;
    }

    function getWhatsAppUrl(phone) {
        const normalisedPhone = normaliseKenyanPhone(phone);

        return normalisedPhone
            ? `https://wa.me/${normalisedPhone}`
            : "";
    }

    // =========================================================
    // DASHBOARD TOTALS
    // =========================================================

    function updateDashboardTotals() {
        const totals = debtors.reduce((result, debtor) => {
            result.paid += Number(debtor.total_paid) || 0;
            result.balance += Number(debtor.balance) || 0;
            result.credit += Number(debtor.customer_credit) || 0;

            return result;
        }, {
            paid: 0,
            balance: 0,
            credit: 0
        });

        if (totalDebtors) {
            totalDebtors.textContent = debtors.length;
        }

        if (totalOutstanding) {
            totalOutstanding.textContent = formatMoney(totals.balance);
        }

        if (totalPayments) {
            totalPayments.textContent = formatMoney(totals.paid);
        }

        if (totalCustomerCredit) {
            totalCustomerCredit.textContent = formatMoney(totals.credit);
        }
    }

    // =========================================================
    // LOAD CUSTOMER TRANSACTION HISTORIES
    // =========================================================

    async function loadCustomerTransactions(debtor) {
        try {
            const result = await apiRequest(
                `/debtors/${encodeURIComponent(debtor.id)}/history`
            );

            const transactions = Array.isArray(result.transactions)
                ? result.transactions
                : Array.isArray(result.history?.transactions)
                    ? result.history.transactions
                    : [];

            return transactions.map(transaction => ({
                ...transaction,
                customer_id: Number(debtor.id),
                customer_name: debtor.full_name || "Unnamed Customer",
                customer_phone: debtor.phone || "",
                customer_balance: Number(debtor.balance) || 0,
                customer_total_paid: Number(debtor.total_paid) || 0,
                customer_total_debt: Number(debtor.total_debt) || 0,
                customer_status: getCustomerStatus(debtor)
            }));
        } catch (error) {
            console.error(
                `Unable to load transactions for customer ${debtor.id}:`,
                error
            );

            return [];
        }
    }

    async function loadAllTransactions() {
        const results = await Promise.all(
            debtors.map(debtor => loadCustomerTransactions(debtor))
        );

        debtorTransactions = results.flat();
    }

    // =========================================================
    // TRANSACTION CARD HELPERS
    // =========================================================

    function getTransactionItems(transaction) {
        if (Array.isArray(transaction.items)) {
            return transaction.items;
        }

        if (Array.isArray(transaction.products)) {
            return transaction.products;
        }

        return [];
    }

    function renderTransactionProducts(transaction) {
        const items = getTransactionItems(transaction);

        if (items.length === 0) {
            return `
                <div class="transaction-product-row">
                    <span>Product details unavailable</span>
                    <strong>—</strong>
                </div>
            `;
        }

        return items.map(item => {
            const productName = item.product_name ||
                item.productName ||
                item.name ||
                "Product";

            const quantity = Number(item.quantity) || 0;
            const lineTotal = Number(
                item.line_total ??
                item.lineTotal ??
                (Number(item.unit_price || item.selling_price || 0) * quantity)
            ) || 0;

            return `
                <div class="transaction-product-row">
                    <div class="transaction-product-info">
                        <strong>${escapeHTML(productName)}</strong>
                        <span>Qty: ${quantity}</span>
                    </div>

                    <strong>${escapeHTML(formatMoney(lineTotal))}</strong>
                </div>
            `;
        }).join("");
    }

    function getTransactionDate(transaction) {
        return transaction.transaction_date ||
            transaction.created_at ||
            transaction.date ||
            "";
    }

    function getTransactionDueDate(transaction) {
        return transaction.due_date || transaction.dueDate || "";
    }

    function renderTransactionCard(transaction) {
        const customerId = Number(transaction.customer_id);
        const transactionId = Number(transaction.id);

        const customerName = transaction.customer_name || "Unnamed Customer";
        const customerPhone = transaction.customer_phone || "";

        const transactionTotal = Number(transaction.total_amount) || 0;

        const customerBalance = Math.max(
            0,
            Number(transaction.customer_balance) || 0
        );

        const customerPaid = Number(transaction.customer_total_paid) || 0;

        const status = transaction.customer_status || "unpaid";
        const statusLabel = getStatusLabel(status);
        const statusClass = getStatusClass(status);

        const whatsappUrl = getWhatsAppUrl(customerPhone);

        const debtDate = formatDate(getTransactionDate(transaction));
        const dueDateValue = getTransactionDueDate(transaction);
        const dueDate = dueDateValue
            ? formatDate(dueDateValue)
            : "Not set";

        const whatsappAction = whatsappUrl
            ? `
                <a
                    class="whatsapp-button"
                    href="${escapeHTML(whatsappUrl)}"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    WhatsApp
                </a>
            `
            : `
                <span class="whatsapp-button action-disabled">
                    WhatsApp unavailable
                </span>
            `;

        const callAction = customerPhone
            ? `
                <a
                    class="call-button"
                    href="tel:${escapeHTML(customerPhone)}"
                >
                    Call
                </a>
            `
            : "";

        const paymentAction = customerBalance > 0
            ? `
                <button
                    type="button"
                    class="record-payment-button"
                    data-customer-id="${customerId}"
                    data-customer-name="${escapeHTML(customerName)}"
                    data-customer-balance="${customerBalance}"
                >
                    Record Payment
                </button>
            `
            : `
                <button
                    type="button"
                    class="record-payment-button"
                    disabled
                >
                    Fully Paid
                </button>
            `;

        return `
            <article
                class="debtor-card transaction-card"
                data-transaction-id="${transactionId}"
                data-customer-id="${customerId}"
            >
                <button
                    type="button"
                    class="debtor-card-header transaction-card-toggle"
                    aria-expanded="false"
                    aria-label="View debt details for ${escapeHTML(customerName)}"
                >
                    <div class="debtor-card-identity">
                        <h3>${escapeHTML(customerName)}</h3>
                        <p>${escapeHTML(customerPhone || "Phone not provided")}</p>
                    </div>

                    <div class="transaction-card-summary">
                        <strong>${escapeHTML(formatMoney(transactionTotal))}</strong>

                        <span class="status-badge ${escapeHTML(statusClass)}">
                            ${escapeHTML(statusLabel)}
                        </span>
                    </div>

                    <span class="transaction-expand-icon" aria-hidden="true">
                        +
                    </span>
                </button>

                <div class="transaction-card-details" hidden>
                    <div class="transaction-products">
                        ${renderTransactionProducts(transaction)}
                    </div>

                    <div class="debtor-card-financials">
                        <div class="total-field">
                            <span>Total</span>
                            <strong>${escapeHTML(formatMoney(transactionTotal))}</strong>
                        </div>

                        <div class="paid-field">
                            <span>Customer Paid</span>
                            <strong>${escapeHTML(formatMoney(customerPaid))}</strong>
                        </div>

                        <div class="remaining-balance">
                            <span>Customer Remaining Balance</span>
                            <strong>${escapeHTML(formatMoney(customerBalance))}</strong>
                        </div>

                        <div class="debt-date-field">
                            <span>Debt Date</span>
                            <strong>${escapeHTML(debtDate)}</strong>
                        </div>

                        <div class="due-date-field">
                            <span>Due Date</span>
                            <strong>${escapeHTML(dueDate)}</strong>
                        </div>
                    </div>

                    <p class="customer-balance-note">
                        Paid and remaining amounts show this customer's overall
                        account balance, not payment allocation to this individual debt.
                    </p>

                    <div class="debtor-card-actions">
                        ${whatsappAction}
                        ${callAction}
                        ${paymentAction}
                    </div>

                    <div class="transaction-delete-action">
                        <button
                            type="button"
                            class="delete-debt-button"
                            disabled
                            title="Delete will be available in a future version."
                        >
                            Delete
                        </button>
                    </div>
                </div>
            </article>
        `;
    }

    // =========================================================
    // FILTER AND RENDER TRANSACTIONS
    // =========================================================

    function getSelectedFilter() {
        if (!statusFilter) return "all";

        const value = String(statusFilter.value || "all").toLowerCase();

        if (value === "paid") return "paid";
        if (value === "unpaid") return "unpaid";

        return "all";
    }

    function transactionMatchesSearch(transaction, searchTerm) {
        if (!searchTerm) return true;

        const customerName = String(
            transaction.customer_name || ""
        ).toLowerCase();

        const phone = String(
            transaction.customer_phone || ""
        ).toLowerCase();

        const productNames = getTransactionItems(transaction)
            .map(item => String(
                item.product_name ||
                item.productName ||
                item.name ||
                ""
            ).toLowerCase())
            .join(" ");

        return customerName.includes(searchTerm) ||
            phone.includes(searchTerm) ||
            productNames.includes(searchTerm);
    }

    function transactionMatchesFilter(transaction, filter) {
        if (filter === "all") return true;

        const balance = Number(transaction.customer_balance) || 0;

        if (filter === "paid") {
            return balance <= 0;
        }

        if (filter === "unpaid") {
            return balance > 0;
        }

        return true;
    }

    function renderDebtors() {
        if (!debtorsTableBody) return;

        const searchTerm = debtorSearch
            ? debtorSearch.value.trim().toLowerCase()
            : "";

        const selectedFilter = getSelectedFilter();

        const filteredTransactions = debtorTransactions.filter(transaction => {
            return transactionMatchesSearch(transaction, searchTerm) &&
                transactionMatchesFilter(transaction, selectedFilter);
        });

        if (filteredTransactions.length === 0) {
            debtorsTableBody.innerHTML = `
                <div class="table-empty">
                    No debt transactions found.
                </div>
            `;
            return;
        }

        const sortedTransactions = [...filteredTransactions].sort((a, b) => {
            const dateA = new Date(getTransactionDate(a)).getTime() || 0;
            const dateB = new Date(getTransactionDate(b)).getTime() || 0;

            return dateB - dateA;
        });

        debtorsTableBody.innerHTML = sortedTransactions
            .map(renderTransactionCard)
            .join("");
    }

    // =========================================================
    // LOAD DEBTORS AND TRANSACTIONS
    // =========================================================

    async function loadDebtors() {
        if (!debtorsTableBody || isLoadingDebtors) return;

        isLoadingDebtors = true;

        debtorsTableBody.innerHTML = `
            <div class="table-empty">
                Loading debt transactions...
            </div>
        `;

        showMessage(debtorListMessage, "");

        try {
            const result = await apiRequest("/debtors");

            debtors = Array.isArray(result.debtors)
                ? result.debtors
                : [];

            updateDashboardTotals();

            await loadAllTransactions();

            renderDebtors();

        } catch (error) {
            console.error("Debtor loading error:", error);

            debtorsTableBody.innerHTML = `
                <div class="table-empty">
                    Unable to load debt transactions.
                </div>
            `;

            showMessage(debtorListMessage, error.message, "error");

        } finally {
            isLoadingDebtors = false;
        }
    }

    // =========================================================
    // EXPAND AND COLLAPSE TRANSACTION CARDS
    // =========================================================

    function closeAllTransactionCards(exceptCard = null) {
        if (!debtorsTableBody) return;

        debtorsTableBody.querySelectorAll(".transaction-card").forEach(card => {
            if (card === exceptCard) return;

            const details = card.querySelector(".transaction-card-details");
            const toggle = card.querySelector(".transaction-card-toggle");

            if (details) details.hidden = true;

            if (toggle) {
                toggle.setAttribute("aria-expanded", "false");
            }

            const icon = card.querySelector(".transaction-expand-icon");

            if (icon) icon.textContent = "+";
        });
    }

    function toggleTransactionCard(button) {
        const card = button.closest(".transaction-card");

        if (!card) return;

        const details = card.querySelector(".transaction-card-details");
        const icon = card.querySelector(".transaction-expand-icon");

        if (!details) return;

        const shouldOpen = details.hidden;

        closeAllTransactionCards(card);

        details.hidden = !shouldOpen;
        button.setAttribute("aria-expanded", String(shouldOpen));

        if (icon) {
            icon.textContent = shouldOpen ? "−" : "+";
        }
    }

    // =========================================================
    // PAYMENT MODAL
    // =========================================================

    function openPaymentModal(customerId, customerName, balance) {
        if (!paymentModal || !recordPaymentForm) {
            alert("The payment form could not be opened.");
            return;
        }

        if (paymentDebtId) {
            paymentDebtId.value = customerId;
        }

        if (paymentAmount) {
            paymentAmount.value = "";
            paymentAmount.max = String(balance);
        }

        if (paymentMethod) {
            paymentMethod.value = "cash";
        }

        const customerNameElement = paymentModal.querySelector(
            "[data-payment-customer-name]"
        );

        if (customerNameElement) {
            customerNameElement.textContent = customerName;
        }

        const balanceElement = paymentModal.querySelector(
            "[data-payment-customer-balance]"
        );

        if (balanceElement) {
            balanceElement.textContent = formatMoney(balance);
        }

        paymentModal.hidden = false;
        paymentModal.classList.add("active");

        if (paymentAmount) {
            paymentAmount.focus();
        }
    }

    function closePaymentDialog() {
        if (!paymentModal) return;

        paymentModal.classList.remove("active");
        paymentModal.hidden = true;

        if (recordPaymentForm) {
            recordPaymentForm.reset();
        }
    }

    async function submitPayment(event) {
        event.preventDefault();

        if (!recordPaymentForm || !paymentDebtId) return;

        const customerId = Number(paymentDebtId.value);
        const amount = Number(paymentAmount?.value);
        const method = String(paymentMethod?.value || "").trim();

        if (!Number.isInteger(customerId) || customerId <= 0) {
            alert("Invalid customer account.");
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            alert("Please enter a valid payment amount.");
            return;
        }

        if (!method) {
            alert("Please select a payment method.");
            return;
        }

        const debtor = debtors.find(item => Number(item.id) === customerId);

        if (!debtor) {
            alert("Customer account could not be found.");
            return;
        }

        const outstandingBalance = Math.max(
            0,
            Number(debtor.balance) || 0
        );

        if (outstandingBalance <= 0) {
            alert("This customer has no outstanding balance.");
            return;
        }

        if (amount > outstandingBalance) {
            alert(
                `The payment cannot exceed the outstanding balance of ${formatMoney(outstandingBalance)}.`
            );
            return;
        }

        let paymentType = "partial";

        if (amount === outstandingBalance) {
            paymentType = "full";
        }

        const submitButton = recordPaymentForm.querySelector(
            'button[type="submit"], button:not([type])'
        );

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Saving...";
        }

        try {
            await apiRequest(`/debtors/${customerId}/payments`, {
                method: "POST",
                body: JSON.stringify({
                    amount,
                    payment_type: paymentType,
                    payment_method: method,
                    payment_date: getLocalDate()
                })
            });

            closePaymentDialog();

            showMessage(
                debtorListMessage,
                "Payment recorded successfully. Customer balance updated.",
                "success"
            );

            await loadDebtors();

        } catch (error) {
            console.error("Payment recording error:", error);
            alert(error.message || "Unable to record payment.");

        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = "Save Payment";
            }
        }
    }

    // =========================================================
    // V2 REPORT CODE - PRESERVED
    // =========================================================

    function getLocalDateParts() {
        const now = new Date();

        return {
            year: String(now.getFullYear()),
            month: String(now.getMonth() + 1).padStart(2, "0"),
            date: [
                now.getFullYear(),
                String(now.getMonth() + 1).padStart(2, "0"),
                String(now.getDate()).padStart(2, "0")
            ].join("-")
        };
    }

    function initialiseReportFilters() {
        if (!reportPeriod) return;

        const current = getLocalDateParts();

        if (reportDate) reportDate.value = current.date;
        if (reportMonth) reportMonth.value = `${current.year}-${current.month}`;
        if (reportYear) reportYear.value = current.year;

        updateReportFilterVisibility();
    }

    function updateReportFilterVisibility() {
        if (!reportPeriod) return;

        const period = reportPeriod.value;

        if (reportDateGroup) {
            reportDateGroup.hidden = period !== "daily";
        }

        if (reportMonthGroup) {
            reportMonthGroup.hidden = period !== "monthly";
        }

        if (reportYearGroup) {
            reportYearGroup.hidden = period !== "yearly";
        }
    }

    function buildReportEndpoint() {
        const period = reportPeriod.value;
        const params = new URLSearchParams();

        params.set("period", period);

        if (period === "daily") {
            const date = reportDate?.value;

            if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
                throw new Error("Please select a valid report date.");
            }

            params.set("date", date);

        } else if (period === "monthly") {
            const match = /^(\d{4})-(\d{2})$/.exec(reportMonth?.value || "");

            if (!match) {
                throw new Error("Please select a valid report month.");
            }

            params.set("year", match[1]);
            params.set("month", String(Number(match[2])));

        } else if (period === "yearly") {
            const yearValue = String(reportYear?.value || "");

            if (!/^\d{4}$/.test(yearValue) || Number(yearValue) < 2000) {
                throw new Error("Please enter a valid report year.");
            }

            params.set("year", yearValue);

        } else {
            throw new Error("Please select a valid report period.");
        }

        return `/debtors/reports?${params.toString()}`;
    }

    function setReportValue(element, value, money = false) {
        if (!element) return;

        element.textContent = money
            ? formatMoney(value)
            : String(Number(value) || 0);
    }

    function renderTopDebtors(topDebtors) {
        if (!reportTopDebtorsBody) return;

        if (!Array.isArray(topDebtors) || topDebtors.length === 0) {
            reportTopDebtorsBody.innerHTML = `
                <tr>
                    <td colspan="4" class="table-empty">
                        No outstanding debtors for this period.
                    </td>
                </tr>
            `;
            return;
        }

        reportTopDebtorsBody.innerHTML = topDebtors.map((debtor, index) => {
            const name = escapeHTML(debtor.full_name || debtor.name || "Unnamed");
            const phone = escapeHTML(debtor.phone || "Not provided");
            const balance = formatMoney(
                debtor.balance ?? debtor.outstanding ?? 0
            );

            return `
                <tr>
                    <td>${index + 1}</td>
                    <td><strong>${name}</strong></td>
                    <td>${phone}</td>
                    <td><strong>${escapeHTML(balance)}</strong></td>
                </tr>
            `;
        }).join("");
    }

    function renderDebtorReport(report) {
        if (!report) {
            throw new Error("The report data was not returned by the server.");
        }

        const counts = report.debtor_status_counts || {};

        if (reportTitle) {
            reportTitle.textContent =
                `${String(report.period || "Debtor").toUpperCase()} REPORT`;
        }

        if (reportDateRange) {
            const start = report.start_date || "";
            const end = report.end_date_exclusive || "";

            reportDateRange.textContent = end
                ? `${start} to ${end} (end date not included)`
                : start;
        }

        setReportValue(reportOpeningBalance, report.opening_balance, true);
        setReportValue(reportGoodsTaken, report.goods_taken, true);
        setReportValue(reportPaymentsReceived, report.payments_received, true);
        setReportValue(reportClosingBalance, report.closing_balance, true);

        setReportValue(reportTotalDebtors, report.total_debtors);
        setReportValue(reportAllTimeGoods, report.total_goods_taken_all_time, true);
        setReportValue(reportAllTimePayments, report.total_payments_all_time, true);
        setReportValue(reportOutstandingDebt, report.total_outstanding_debt, true);
        setReportValue(reportCustomerCredit, report.total_customer_credit, true);

        setReportValue(reportUnpaidCount, counts.unpaid);
        setReportValue(reportPartialCount, counts.partially_paid);
        setReportValue(reportPaidCount, counts.paid);
        setReportValue(reportCreditCount, counts.customer_credit);
        setReportValue(reportNoActivityCount, counts.no_activity);

        renderTopDebtors(report.top_debtors);
    }

    async function loadDebtorReport() {
        if (!reportPeriod || !loadDebtorReportButton) return;

        showMessage(debtorReportMessage, "");

        loadDebtorReportButton.disabled = true;
        loadDebtorReportButton.textContent = "Loading Report...";

        if (debtorReportResults) {
            debtorReportResults.hidden = true;
        }

        if (reportTopDebtorsBody) {
            reportTopDebtorsBody.innerHTML = "";
        }

        try {
            const endpoint = buildReportEndpoint();
            const result = await apiRequest(endpoint);

            if (!result.report) {
                throw new Error("The server did not return report information.");
            }

            renderDebtorReport(result.report);

            if (debtorReportResults) {
                debtorReportResults.hidden = false;
            }

            showMessage(
                debtorReportMessage,
                "Report generated successfully.",
                "success"
            );

        } catch (error) {
            console.error("Debtor report error:", error);

            showMessage(
                debtorReportMessage,
                error.message || "Unable to generate the report.",
                "error"
            );

        } finally {
            loadDebtorReportButton.disabled = false;
            loadDebtorReportButton.textContent = "Generate Report";
        }
    }

    // =========================================================
    // EVENT LISTENERS
    // =========================================================

    if (debtorSearch) {
        debtorSearch.addEventListener("input", renderDebtors);
    }

    if (statusFilter) {
        statusFilter.addEventListener("change", renderDebtors);
    }

    // Support the visible All / Paid / Unpaid filter tabs.
    document.querySelectorAll("[data-filter]").forEach(button => {
        button.addEventListener("click", () => {
            const filter = button.dataset.filter || "all";

            if (statusFilter) {
                statusFilter.value = filter;
                statusFilter.dispatchEvent(new Event("change"));
            } else {
                document.querySelectorAll("[data-filter]").forEach(tab => {
                    tab.classList.toggle("active", tab === button);
                    tab.setAttribute(
                        "aria-pressed",
                        String(tab === button)
                    );
                });

                renderDebtors();
            }
        });
    });

    if (debtorsTableBody) {
        debtorsTableBody.addEventListener("click", event => {
            const toggleButton = event.target.closest(
                ".transaction-card-toggle"
            );

            const paymentButton = event.target.closest(
                ".record-payment-button"
            );

            if (paymentButton && !paymentButton.disabled) {
                event.preventDefault();

                openPaymentModal(
                    Number(paymentButton.dataset.customerId),
                    paymentButton.dataset.customerName || "Customer",
                    Number(paymentButton.dataset.customerBalance) || 0
                );

                return;
            }

            if (toggleButton) {
                toggleTransactionCard(toggleButton);
            }
        });
    }

    if (recordPaymentForm) {
        recordPaymentForm.addEventListener("submit", submitPayment);
    }

    if (closePaymentModal) {
        closePaymentModal.addEventListener("click", closePaymentDialog);
    }

    if (cancelPaymentButton) {
        cancelPaymentButton.addEventListener("click", closePaymentDialog);
    }

    if (paymentModal) {
        paymentModal.addEventListener("click", event => {
            if (event.target === paymentModal) {
                closePaymentDialog();
            }
        });
    }

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closePaymentDialog();
        }
    });

    if (logoutButton) {
        logoutButton.addEventListener("click", logout);
    }

    if (reportPeriod) {
        reportPeriod.addEventListener("change", updateReportFilterVisibility);
    }

    if (loadDebtorReportButton) {
        loadDebtorReportButton.addEventListener("click", loadDebtorReport);
    }

    // =========================================================
    // PULL TO REFRESH
    // =========================================================

    let refreshStartY = 0;
    let refreshDistance = 0;
    let isRefreshing = false;

    let refreshIndicator = document.getElementById("pullRefreshIndicator");

    if (!refreshIndicator) {
        refreshIndicator = document.createElement("div");
        refreshIndicator.id = "pullRefreshIndicator";
        refreshIndicator.textContent = "↓ Pull to refresh";

        Object.assign(refreshIndicator.style, {
            position: "fixed",
            zIndex: "100",
            top: "8px",
            left: "50%",
            transform: "translate(-50%, -60px)",
            padding: "9px 16px",
            border: "1px solid rgba(0,201,139,.45)",
            borderRadius: "24px",
            background: "#101010",
            color: "#ffffff",
            fontSize: "12px",
            fontWeight: "700",
            boxShadow: "0 4px 14px rgba(0,0,0,.3)",
            transition: "transform .2s ease"
        });

        document.body.appendChild(refreshIndicator);
    }

    function updateRefreshIndicator(message, visible) {
        refreshIndicator.textContent = message;

        refreshIndicator.style.transform = visible
            ? "translate(-50%, 0)"
            : "translate(-50%, -60px)";
    }

    async function refreshDebtorDashboard() {
        if (isRefreshing) return;

        isRefreshing = true;
        updateRefreshIndicator("Refreshing debt transactions...", true);

        try {
            await loadDebtors();
            updateRefreshIndicator("Debt transactions updated", true);
        } finally {
            window.setTimeout(() => {
                updateRefreshIndicator("↓ Pull to refresh", false);
                isRefreshing = false;
            }, 850);
        }
    }

    document.addEventListener("touchstart", event => {
        if (window.scrollY > 0 || isRefreshing) return;

        refreshStartY = event.touches[0].clientY;
        refreshDistance = 0;
    }, { passive: true });

    document.addEventListener("touchmove", event => {
        if (!refreshStartY || window.scrollY > 0 || isRefreshing) return;

        refreshDistance = Math.max(
            0,
            event.touches[0].clientY - refreshStartY
        );

        if (refreshDistance > 0) {
            const visible = Math.min(refreshDistance, 85);

            refreshIndicator.style.transform =
                `translate(-50%, ${Math.max(-60, visible - 60)}px)`;

            refreshIndicator.textContent = refreshDistance >= 75
                ? "Release to refresh"
                : "↓ Pull to refresh";
        }
    }, { passive: true });

    document.addEventListener("touchend", () => {
        if (refreshDistance >= 75 && window.scrollY === 0) {
            refreshDebtorDashboard();
        } else if (!isRefreshing) {
            updateRefreshIndicator("↓ Pull to refresh", false);
        }

        refreshStartY = 0;
        refreshDistance = 0;
    }, { passive: true });

    // =========================================================
    // PAGE INITIALISATION
    // =========================================================

    async function initialisePage() {
        initialiseReportFilters();

        if (!debtorsTableBody) return;

        await loadAccount();
        await loadDebtors();

        const params = new URLSearchParams(window.location.search);

        if (params.get("registered") === "1") {
            showMessage(
                debtorListMessage,
                "Customer registered successfully.",
                "success"
            );

            window.history.replaceState(
                {},
                document.title,
                window.location.pathname
            );
        }
    }

    initialisePage();
});
