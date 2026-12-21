"use strict";

/* =========================================
   WIN BUSINESS SUITE — VIEW REPORTS
   API-connected reports dashboard.

   Preserves existing finance summary API.
   No localStorage or fabricated report data.
========================================= */

document.addEventListener("DOMContentLoaded", () => {
  const API = "/api/finance";

  const elements = {
    sales: document.getElementById("kpi-sales"),
    gross: document.getElementById("kpi-gross"),
    expenses: document.getElementById("kpi-expenses"),
    net: document.getElementById("kpi-net"),
    income: document.getElementById("kpi-income"),

    moneyInLabel: document.getElementById("bar-in-label"),
    moneyInBar: document.getElementById("bar-in"),
    moneyOutLabel: document.getElementById("bar-out-label"),
    moneyOutBar: document.getElementById("bar-out"),

    topProductsList: document.getElementById("top-products-list"),
    topProductsEmpty: document.getElementById("top-products-empty")
  };

  const periodButtons = document.querySelectorAll(
    '[role="tab"][data-period]'
  );

  let currentPeriod = "today";
  let requestNumber = 0;

  function formatKES(value) {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: "KES",
      maximumFractionDigits: 2
    }).format(Number(value) || 0);
  }

  function getKenyaDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    parts.forEach((part) => {
      values[part.type] = part.value;
    });

    return `${values.year}-${values.month}-${values.day}`;
  }

  function getDateRange(period) {
    const endDate = getKenyaDate();
    const [year, month, day] = endDate.split("-").map(Number);

    const start = new Date(Date.UTC(year, month - 1, day));

    if (period === "week") {
      const weekday = start.getUTCDay();
      const daysSinceMonday = (weekday + 6) % 7;

      start.setUTCDate(start.getUTCDate() - daysSinceMonday);
    }

    if (period === "month") {
      start.setUTCDate(1);
    }

    const startDate = [
      start.getUTCFullYear(),
      String(start.getUTCMonth() + 1).padStart(2, "0"),
      String(start.getUTCDate()).padStart(2, "0")
    ].join("-");

    return {
      start_date: period === "today" ? endDate : startDate,
      end_date: endDate
    };
  }

  async function apiRequest(endpoint) {
    const response = await fetch(endpoint, {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "application/json"
      }
    });

    if (response.status === 401) {
      window.location.href = "/login.html";
      throw new Error("Your session has expired. Please log in again.");
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.success === false) {
      throw new Error(
        data.message || "Unable to load report data."
      );
    }

    return data;
  }

  function setText(element, value) {
    if (element) {
      element.textContent = formatKES(value);
    }
  }

  function updateCashflow(moneyIn, moneyOut) {
    const total = moneyIn + moneyOut;

    const inWidth = total > 0
      ? (moneyIn / total) * 100
      : 0;

    const outWidth = total > 0
      ? (moneyOut / total) * 100
      : 0;

    if (elements.moneyInLabel) {
      elements.moneyInLabel.textContent = formatKES(moneyIn);
    }

    if (elements.moneyOutLabel) {
      elements.moneyOutLabel.textContent = formatKES(moneyOut);
    }

    if (elements.moneyInBar) {
      elements.moneyInBar.style.width = `${inWidth}%`;
    }

    if (elements.moneyOutBar) {
      elements.moneyOutBar.style.width = `${outWidth}%`;
    }
  }

  function showError(message) {
    console.error("WIN Reports:", message);

    const reportContainer = document.querySelector("main");

    if (!reportContainer) return;

    let errorMessage = document.getElementById("reports-error");

    if (!errorMessage) {
      errorMessage = document.createElement("p");
      errorMessage.id = "reports-error";
      errorMessage.className =
        "text-sm text-red-400 text-center mt-4";

      reportContainer.prepend(errorMessage);
    }

    errorMessage.textContent = message;
  }

  function clearError() {
    const errorMessage = document.getElementById("reports-error");

    if (errorMessage) {
      errorMessage.remove();
    }
  }

  function updatePeriodButtons(selectedPeriod) {
    periodButtons.forEach((button) => {
      const isSelected =
        button.dataset.period === selectedPeriod;

      button.setAttribute(
        "aria-selected",
        isSelected ? "true" : "false"
      );

      button.classList.toggle(
        "bg-win-green-tint",
        isSelected
      );

      button.classList.toggle(
        "text-win-green",
        isSelected
      );

      button.classList.toggle(
        "text-on-surface-muted",
        !isSelected
      );
    });
  }

  async function loadReport(period) {
    currentPeriod = period;

    const thisRequest = ++requestNumber;

    const range = getDateRange(period);
    const params = new URLSearchParams(range);

    try {
      const data = await apiRequest(
        `${API}/summary?${params.toString()}`
      );

      // Ignore older requests if the user
      // switches report periods quickly.
      if (thisRequest !== requestNumber) return;

      const summary = data.summary || {};

      const sales = Number(summary.sales_revenue) || 0;
      const grossProfit = Number(summary.gross_profit) || 0;
      const expenses = Number(summary.expenses) || 0;
      const netProfit = Number(summary.net_profit) || 0;
      const otherIncome = Number(summary.other_income) || 0;

      // Main performance figures.
      setText(elements.sales, sales);
      setText(elements.gross, grossProfit);
      setText(elements.expenses, expenses);
      setText(elements.net, netProfit);

      // Recorded income is other income,
      // separate from sales revenue.
      setText(elements.income, otherIncome);

      // Cashflow includes sales revenue
      // and other recorded income.
      updateCashflow(
        sales + otherIncome,
        expenses
      );

      clearError();

    } catch (error) {
      if (thisRequest !== requestNumber) return;

      showError(
        error.message || "Unable to load reports."
      );
    }
  }

  periodButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const period = button.dataset.period;

      if (!["today", "week", "month"].includes(period)) {
        return;
      }

      updatePeriodButtons(period);
      loadReport(period);
    });
  });

  // Top Products remains empty until its
  // real sales reporting endpoint is connected.
  if (elements.topProductsList) {
    elements.topProductsList.classList.add("hidden");
  }

  if (elements.topProductsEmpty) {
    elements.topProductsEmpty.classList.remove("hidden");
  }

  updatePeriodButtons(currentPeriod);
  loadReport(currentPeriod);

  // Allows other WIN pages to refresh reports
  // after a transaction has been recorded.
  window.refreshReports = function () {
    loadReport(currentPeriod);
  };
});