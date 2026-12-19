
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const API_BASE = "/api";

    const money = value => {
        const amount = Number(value) || 0;

        return new Intl.NumberFormat("en-KE", {
            style: "currency",
            currency: "KES",
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(amount);
    };

    async function apiRequest(endpoint) {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("Invalid server response.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(data.message || "Could not load dashboard data.");
        }

        return data;
    }

    function updateValue(name, value) {
        const element = document.querySelector(
            `[data-overview-value="${name}"]`
        );

        if (element) {
            element.textContent = money(value);
        }
    }

    function updateStatus(message) {
        const status = document.querySelector(
            "[data-overview-status]"
        );

        if (status) {
            status.textContent = message;
        }
    }

    async function loadSales() {
        try {
            const data = await apiRequest("/sales/summary");

            updateValue(
                "sales",
                data.summary?.total_revenue
            );
        } catch (error) {
            console.error("Overview sales error:", error);
            updateValue("sales", 0);
        }
    }

    async function loadDebt() {
        try {
            const data = await apiRequest("/debtors");

            const debtors = Array.isArray(data.debtors)
                ? data.debtors
                : [];

            const totalOutstanding = debtors.reduce(
                (total, debtor) => {
                    return total + Math.max(
                        0,
                        Number(debtor.balance) || 0
                    );
                },
                0
            );

            updateValue("debt", totalOutstanding);
        } catch (error) {
            console.error("Overview debt error:", error);
            updateValue("debt", 0);
        }
    }

    async function loadFinance() {
        try {
            const data = await apiRequest("/finance/summary");

            updateValue(
                "finance",
                data.summary?.net_profit
            );
        } catch (error) {
            console.error("Overview finance error:", error);
            updateValue("finance", 0);
        }
    }

    async function loadInventory() {
        try {
            const data = await apiRequest("/inventory/summary");

            updateValue(
                "inventory",
                data.summary?.stock_cost_value
            );
        } catch (error) {
            console.error("Overview inventory error:", error);
            updateValue("inventory", 0);
        }
    }

    async function loadOverview() {
        updateStatus("Updating business overview...");

        const results = await Promise.allSettled([
            loadSales(),
            loadDebt(),
            loadFinance(),
            loadInventory()
        ]);

        const failed = results.some(
            result => result.status === "rejected"
        );

        updateStatus(
            failed
                ? "Some information could not be updated."
                : "Business overview updated."
        );
    }

    // Initial dashboard loading
    loadOverview();

    // Refresh when the user returns to the dashboard
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            loadOverview();
        }
    });
});
