document.addEventListener("DOMContentLoaded", () => {
    const API_BASE = "/api";

    // ACCOUNT AND PAGE ELEMENTS
    const userName = document.getElementById("userName");
    const logoutButton = document.getElementById("logoutButton");

    const debtorForm = document.getElementById("debtorForm");
    const saveDebtorButton = document.getElementById("saveDebtorButton");
    const debtorFormMessage = document.getElementById("debtorFormMessage");

    const debtorsTableBody = document.getElementById("debtorsTableBody");
    const debtorListMessage = document.getElementById("debtorListMessage");

    const debtorSearch = document.getElementById("debtorSearch");
    const statusFilter = document.getElementById("statusFilter");

    const totalDebtors = document.getElementById("totalDebtors");
    const totalOutstanding = document.getElementById("totalOutstanding");
    const totalPayments = document.getElementById("totalPayments");
    const totalCustomerCredit = document.getElementById("totalCustomerCredit");

    // EXISTING REPORT ELEMENTS - RESERVED FOR V2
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

    // GENERAL HELPERS
    function formatMoney(amount) {
        const value = Number(amount) || 0;

        return new Intl.NumberFormat("en-KE", {
            style: "currency",
            currency: "KES",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(value);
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

    // ACCOUNT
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
        if (!confirm("Are you sure you want to log out?")) {
            return;
        }

        try {
            await apiRequest("/auth/logout", {
                method: "POST"
            });

            window.location.href = "/login.html";
        } catch (error) {
            alert(error.message || "Unable to log out.");
        }
    }

    // DEBTOR ACCOUNTS
    function getCreditLimit(debtor) {
        return Math.max(0, Number(debtor.credit_limit) || 0);
    }

    function getAvailableCredit(debtor) {
        const limit = getCreditLimit(debtor);

        if (limit === 0) {
            return null;
        }

        const balance = Math.max(0, Number(debtor.balance) || 0);

        return Math.max(0, limit - balance);
    }

    function getCreditUsagePercent(debtor) {
        const limit = getCreditLimit(debtor);

        if (limit <= 0) return 0;

        const balance = Math.max(0, Number(debtor.balance) || 0);
        const percentage = (balance / limit) * 100;

        return Math.min(100, Math.max(0, percentage));
    }

    function getStatusLabel(status) {
        const labels = {
            unpaid: "Unpaid",
            partially_paid: "Partially Paid",
            paid: "Fully Paid",
            customer_credit: "Customer Credit",
            no_activity: "No Activity"
        };

        return labels[status] || "Unknown";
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

        if (!normalisedPhone) return "";

        return `https://wa.me/${normalisedPhone}`;
    }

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

    function closeAllDebtorMenus() {
        if (!debtorsTableBody) return;

        debtorsTableBody.querySelectorAll(".debtor-actions-menu").forEach(menu => {
            menu.hidden = true;
        });

        debtorsTableBody.querySelectorAll(".more-actions-button").forEach(button => {
            button.setAttribute("aria-expanded", "false");
        });
    }

    function renderDebtors() {
        if (!debtorsTableBody) return;

        const searchTerm = debtorSearch
            ? debtorSearch.value.trim().toLowerCase()
            : "";

        const selectedStatus = statusFilter
            ? statusFilter.value
            : "";

        const filteredDebtors = debtors.filter(debtor => {
            const name = String(debtor.full_name || "").toLowerCase();
            const phone = String(debtor.phone || "").toLowerCase();

            const matchesSearch =
                name.includes(searchTerm) || phone.includes(searchTerm);

            const matchesStatus =
                !selectedStatus || debtor.status === selectedStatus;

            return matchesSearch && matchesStatus;
        });

        closeAllDebtorMenus();

        if (filteredDebtors.length === 0) {
            debtorsTableBody.innerHTML = `
                <div class="table-empty">
                    No debtor accounts found.
                </div>
            `;
            return;
        }

        debtorsTableBody.innerHTML = filteredDebtors.map(debtor => {
            const id = Number(debtor.id);
            const name = String(debtor.full_name || "Unnamed Debtor");
            const phone = String(debtor.phone || "");
            const limit = getCreditLimit(debtor);
            const available = getAvailableCredit(debtor);
            const balance = Number(debtor.balance) || 0;
            const totalDebt = Number(debtor.total_debt) || 0;
            const totalPaid = Number(debtor.total_paid) || 0;
            const usage = getCreditUsagePercent(debtor);
            const statusClass = getStatusClass(debtor.status);
            const statusLabel = getStatusLabel(debtor.status);
            const whatsappUrl = getWhatsAppUrl(phone);

            const whatsappButton = whatsappUrl
                ? `
                    <a
                        class="whatsapp-button"
                        href="${escapeHTML(whatsappUrl)}"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Contact ${escapeHTML(name)} on WhatsApp"
                    >
                        <span aria-hidden="true">●</span>
                        WhatsApp
                    </a>
                `
                : `
                    <span class="whatsapp-button action-disabled">
                        WhatsApp unavailable
                    </span>
                `;

            return `
                <article class="debtor-card" data-debtor-id="${id}">
                    <div class="debtor-card-header">
                        <div class="debtor-avatar" aria-hidden="true">
                            ${escapeHTML(getInitials(name))}
                        </div>

                        <div class="debtor-card-identity">
                            <h3>${escapeHTML(name)}</h3>
                            <p>${escapeHTML(phone || "Phone not provided")}</p>
                        </div>

                        <div class="debtor-card-menu">
                            <button
                                type="button"
                                class="more-actions-button"
                                data-debtor-id="${id}"
                                aria-label="More actions for ${escapeHTML(name)}"
                                aria-expanded="false"
                            >
                                &#8942;
                            </button>

                            <div class="debtor-actions-menu" hidden>
                                <button
                                    type="button"
                                    class="view-debtor-button"
                                    data-debtor-id="${id}"
                                >
                                    View Details
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="debtor-card-balance">
                        <span>Outstanding Balance</span>
                        <strong>${escapeHTML(formatMoney(balance))}</strong>
                    </div>

                    <div class="debtor-card-financials">
                        <div>
                            <span>Total Debt</span>
                            <strong>${escapeHTML(formatMoney(totalDebt))}</strong>
                        </div>

                        <div>
                            <span>Total Paid</span>
                            <strong>${escapeHTML(formatMoney(totalPaid))}</strong>
                        </div>
                    </div>

                    <div class="debtor-credit-section">
                        <div class="debtor-credit-details">
                            <span>Credit Limit</span>
                            <strong>
                                ${limit === 0
                                    ? "No fixed limit"
                                    : escapeHTML(formatMoney(limit))}
                            </strong>
                        </div>

                        ${
                            available === null
                                ? ""
                                : `
                                    <div class="debtor-credit-details">
                                        <span>Available Credit</span>
                                        <strong>${escapeHTML(formatMoney(available))}</strong>
                                    </div>

                                    <div
                                        class="debtor-credit-progress"
                                        role="progressbar"
                                        aria-label="Credit usage"
                                        aria-valuemin="0"
                                        aria-valuemax="100"
                                        aria-valuenow="${Math.round(usage)}"
                                    >
                                        <span style="width:${usage}%"></span>
                                    </div>
                                `
                        }
                    </div>

                    <div class="debtor-card-status">
                        <span class="status-badge ${escapeHTML(statusClass)}">
                            ${escapeHTML(statusLabel)}
                        </span>
                    </div>

                    <div class="debtor-card-actions">
                        ${whatsappButton}

                        <a
                            class="record-payment-button"
                            href="/debtor-profile.html?id=${encodeURIComponent(id)}#paymentForm"
                        >
                            Record Payment
                        </a>
                    </div>
                </article>
            `;
        }).join("");
    }

    async function loadDebtors() {
        if (!debtorsTableBody) return;

        debtorsTableBody.innerHTML = `
            <div class="table-empty">
                Loading debtor accounts...
            </div>
        `;

        showMessage(debtorListMessage, "");

        try {
            const result = await apiRequest("/debtors");

            debtors = Array.isArray(result.debtors)
                ? result.debtors
                : [];

            updateDashboardTotals();
            renderDebtors();

        } catch (error) {
            console.error("Debtor loading error:", error);

            debtorsTableBody.innerHTML = `
                <div class="table-empty">
                    Unable to load debtor accounts.
                </div>
            `;

            showMessage(debtorListMessage, error.message, "error");
        }
    }

    // REGISTER NEW DEBTOR
    async function registerDebtor(event) {
        event.preventDefault();

        if (!debtorForm || !saveDebtorButton) return;

        showMessage(debtorFormMessage, "");

        const formData = new FormData(debtorForm);

        const creditLimitValue = String(
            formData.get("creditLimit") || ""
        ).trim();

        const debtorData = {
            full_name: String(formData.get("fullName") || "").trim(),
            phone: String(formData.get("phone") || "").trim(),
            email: String(formData.get("email") || "").trim(),
            address: String(formData.get("address") || "").trim(),
            credit_limit: creditLimitValue === ""
                ? 0
                : Number(creditLimitValue),
            notes: String(formData.get("notes") || "").trim()
        };

        if (!debtorData.full_name) {
            showMessage(
                debtorFormMessage,
                "Please enter the customer or institution name.",
                "error"
            );
            return;
        }

        if (!debtorData.phone) {
            showMessage(
                debtorFormMessage,
                "Please enter the customer's phone number.",
                "error"
            );
            return;
        }

        if (
            !Number.isFinite(debtorData.credit_limit) ||
            debtorData.credit_limit < 0
        ) {
            showMessage(
                debtorFormMessage,
                "Please enter a valid credit limit.",
                "error"
            );
            return;
        }

        saveDebtorButton.disabled = true;
        saveDebtorButton.textContent = "Registering...";

        try {
            const result = await apiRequest("/debtors", {
                method: "POST",
                body: JSON.stringify(debtorData)
            });

            showMessage(
                debtorFormMessage,
                result.message || "Debtor registered successfully.",
                "success"
            );

            debtorForm.reset();
            window.location.href = "/debtors.html?registered=1";

        } catch (error) {
            console.error("Debtor registration error:", error);

            showMessage(
                debtorFormMessage,
                error.message,
                "error"
            );

            saveDebtorButton.disabled = false;
            saveDebtorButton.textContent = "Register Debtor";
        }
    }

    function viewDebtor(debtorId) {
        const debtor = debtors.find(item => Number(item.id) === debtorId);

        if (!debtor) {
            alert("Debtor account could not be found.");
            return;
        }

        window.location.href =
            `/debtor-profile.html?id=${encodeURIComponent(debtorId)}`;
    }

    // EXISTING REPORT CODE - RESERVED FOR V2
    // No new report feature is added to the V1 dashboard.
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

        if (reportDate) {
            reportDate.value = current.date;
        }

        if (reportMonth) {
            reportMonth.value = `${current.year}-${current.month}`;
        }

        if (reportYear) {
            reportYear.value = current.year;
        }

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
            const date = reportDate.value;

            if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
                throw new Error("Please select a valid report date.");
            }

            params.set("date", date);

        } else if (period === "monthly") {
            const monthValue = reportMonth.value;
            const match = /^(\d{4})-(\d{2})$/.exec(monthValue || "");

            if (!match) {
                throw new Error("Please select a valid report month.");
            }

            params.set("year", match[1]);
            params.set("month", String(Number(match[2])));

        } else if (period === "yearly") {
            const yearValue = String(reportYear.value || "");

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
            const balance = formatMoney(debtor.balance ?? debtor.outstanding ?? 0);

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

    // EVENT LISTENERS
    if (debtorForm) {
        debtorForm.addEventListener("submit", registerDebtor);
    }

    if (debtorSearch) {
        debtorSearch.addEventListener("input", renderDebtors);
    }

    if (statusFilter) {
        statusFilter.addEventListener("change", renderDebtors);
    }

    if (debtorsTableBody) {
        debtorsTableBody.addEventListener("click", event => {
            const moreButton = event.target.closest(".more-actions-button");
            const viewButton = event.target.closest(".view-debtor-button");

            if (viewButton) {
                const debtorId = Number(viewButton.dataset.debtorId);

                if (Number.isInteger(debtorId) && debtorId > 0) {
                    viewDebtor(debtorId);
                }

                return;
            }

            if (moreButton) {
                const currentMenu = moreButton.parentElement.querySelector(
                    ".debtor-actions-menu"
                );

                const wasOpen = currentMenu && !currentMenu.hidden;

                closeAllDebtorMenus();

                if (currentMenu && !wasOpen) {
                    currentMenu.hidden = false;
                    moreButton.setAttribute("aria-expanded", "true");
                }

                return;
            }

            if (!event.target.closest(".debtor-card-menu")) {
                closeAllDebtorMenus();
            }
        });
    }

    document.addEventListener("click", event => {
        if (event.target.closest(".debtor-card-menu")) return;
        closeAllDebtorMenus();
    });

    if (logoutButton) {
        logoutButton.addEventListener("click", logout);
    }

    // Existing report listeners remain available for V2.
    if (reportPeriod) {
        reportPeriod.addEventListener("change", updateReportFilterVisibility);
    }

    if (loadDebtorReportButton) {
        loadDebtorReportButton.addEventListener("click", loadDebtorReport);
    }

    // PULL-TO-REFRESH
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
            border: "1px solid rgba(25,197,237,.45)",
            borderRadius: "24px",
            background: "#10243e",
            color: "#ffffff",
            fontSize: "12px",
            fontWeight: "700",
            boxShadow: "0 4px 14px rgba(0,0,0,.2)",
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
        updateRefreshIndicator("Refreshing debtor accounts...", true);

        try {
            await loadDebtors();
            updateRefreshIndicator("Debtor accounts updated", true);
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

            if (refreshDistance >= 75) {
                refreshIndicator.textContent = "Release to refresh";
            } else {
                refreshIndicator.textContent = "↓ Pull to refresh";
            }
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

    // PAGE INITIALISATION
    async function initialisePage() {
        initialiseReportFilters();

        if (debtorsTableBody) {
            await loadAccount();
            await loadDebtors();

            const params = new URLSearchParams(window.location.search);

            if (params.get("registered") === "1") {
                showMessage(
                    debtorListMessage,
                    "Debtor registered successfully.",
                    "success"
                );

                window.history.replaceState(
                    {},
                    document.title,
                    window.location.pathname
                );
            }
        }
    }

    initialisePage();
});