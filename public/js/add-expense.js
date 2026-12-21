
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD EXPENSE
   Redesigned API-connected Add Expense page.
   Existing Finance API and V1 logic preserved.
========================================= */

document.addEventListener("DOMContentLoaded", () => {
  const API = "/api/finance";

  const form = document.getElementById("add-expense-form");
  const titleInput = document.getElementById("expense-title");
  const categorySelect = document.getElementById("expense-category");
  const amountInput = document.getElementById("expense-amount");
  const dateInput = document.getElementById("expense-date");

  const summaryAmount = document.getElementById("expense-summary-amount");
  const summaryMethod = document.getElementById("expense-summary-method");

  const methodTabs = document.querySelectorAll(
    '[role="tab"][data-method]'
  );

  const savedBanner = document.getElementById("expense-saved-banner");
  const savedText = document.getElementById("expense-saved-text");

  const errorBanner = document.getElementById("expense-error-banner");
  const errorText = document.getElementById("expense-error-text");

  const submitButton = form?.querySelector('button[type="submit"]');

  if (
    !form ||
    !titleInput ||
    !categorySelect ||
    !amountInput ||
    !dateInput
  ) {
    console.error("Add Expense: Required form elements are missing.");
    return;
  }

  let selectedMethod = "cash";
  let customCategoryInput = null;

  /* =========================================
     KENYA DATE
  ========================================= */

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

  dateInput.type = "date";

  if (!dateInput.value) {
    dateInput.value = getKenyaDate();
  }

  /* =========================================
     CURRENCY
  ========================================= */

  function formatKES(value) {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: "KES",
      maximumFractionDigits: 2
    }).format(value);
  }

  /* =========================================
     API REQUEST
  ========================================= */

  async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
      credentials: "include",
      ...options,
      headers: {
        Accept: "application/json",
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

    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok || data.success === false) {
      throw new Error(
        data.message ||
        data.error ||
        "Something went wrong. Please try again."
      );
    }

    return data;
  }

  /* =========================================
     SUCCESS AND ERROR MESSAGES
  ========================================= */

  function hideMessages() {
    if (savedBanner) savedBanner.hidden = true;
    if (errorBanner) errorBanner.hidden = true;
  }

  function showSuccess(message) {
    if (errorBanner) errorBanner.hidden = true;

    if (savedText) {
      savedText.textContent =
        message || "Expense recorded successfully.";
    }

    if (savedBanner) {
      savedBanner.hidden = false;
      savedBanner.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }
  }

  function showError(message) {
    if (savedBanner) savedBanner.hidden = true;

    if (errorText) {
      errorText.textContent =
        message || "Could not record expense. Please try again.";
    }

    if (errorBanner) {
      errorBanner.hidden = false;
      errorBanner.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }
  }

  /* =========================================
     CATEGORY LOADING
  ========================================= */

  function getCategoryName(category) {
    if (typeof category === "string") {
      return category;
    }

    return (
      category?.name ||
      category?.category ||
      category?.title ||
      ""
    );
  }

  function createCategoryPlaceholder() {
    categorySelect.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.disabled = true;
    placeholder.selected = true;
    placeholder.textContent = "Select category";

    categorySelect.appendChild(placeholder);
  }

  function addCategoryOption(name) {
    if (!name) return;

    const exists = Array.from(categorySelect.options).some(
      option =>
        option.value.toLowerCase() === name.toLowerCase()
    );

    if (exists) return;

    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;

    categorySelect.appendChild(option);
  }

  async function loadCategories() {
    try {
      const data = await apiRequest(
        `${API}/categories?type=expense`
      );

      createCategoryPlaceholder();

      const predefined = Array.isArray(data.predefined)
        ? data.predefined
        : [];

      const custom = Array.isArray(data.custom)
        ? data.custom
        : [];

      predefined.forEach(category => {
        addCategoryOption(getCategoryName(category));
      });

      custom.forEach(category => {
        addCategoryOption(getCategoryName(category));
      });

      if (categorySelect.options.length <= 1) {
        throw new Error("No expense categories were returned.");
      }

    } catch (error) {
      console.error("Could not load expense categories:", error);

      if (categorySelect.options.length <= 1) {
        createCategoryPlaceholder();

        [
          "Food",
          "Transport",
          "Utilities",
          "Supplies",
          "Rent",
          "Electricity",
          "Water",
          "Internet",
          "Salaries",
          "Repairs & Maintenance",
          "Marketing",
          "Office Supplies",
          "Bank Charges",
          "Other"
        ].forEach(addCategoryOption);
      }
    }
  }

  /* =========================================
     CUSTOM CATEGORY
  ========================================= */

  function setupCustomCategory() {
    if (customCategoryInput) return;

    customCategoryInput = document.createElement("input");

    customCategoryInput.type = "text";
    customCategoryInput.id = "expense-custom-category";
    customCategoryInput.placeholder = "Enter expense category";
    customCategoryInput.className = categorySelect.className;
    customCategoryInput.hidden = true;

    customCategoryInput.setAttribute(
      "aria-label",
      "Custom expense category"
    );

    categorySelect.parentElement.appendChild(customCategoryInput);
  }

  function handleCategoryChange() {
    setupCustomCategory();

    const isOther = categorySelect.value === "Other";

    customCategoryInput.hidden = !isOther;
    customCategoryInput.required = isOther;

    if (!isOther) {
      customCategoryInput.value = "";
    }
  }

  categorySelect.addEventListener("change", handleCategoryChange);

  /* =========================================
     PAYMENT METHOD
  ========================================= */

  function normalizeMethod(method) {
    const value = String(method || "").toLowerCase();

    if (value === "mpesa" || value === "m-pesa") {
      return "mpesa";
    }

    return "cash";
  }

  function updatePaymentMethod(method) {
    selectedMethod = normalizeMethod(method);

    methodTabs.forEach(tab => {
      const isSelected =
        normalizeMethod(tab.dataset.method) === selectedMethod;

      tab.setAttribute(
        "aria-selected",
        isSelected ? "true" : "false"
      );

      tab.classList.toggle("bg-win-green-tint", isSelected);
      tab.classList.toggle("text-win-green", isSelected);
      tab.classList.toggle("text-on-surface-muted", !isSelected);
    });

    if (summaryMethod) {
      summaryMethod.textContent =
        selectedMethod === "mpesa" ? "M-PESA" : "Cash";
    }
  }

  methodTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      hideMessages();
      updatePaymentMethod(tab.dataset.method);
    });
  });

  updatePaymentMethod("cash");

  /* =========================================
     AMOUNT SUMMARY
  ========================================= */

  function updateAmountSummary() {
    const amount = Math.max(
      0,
      Number.parseFloat(amountInput.value) || 0
    );

    if (summaryAmount) {
      summaryAmount.textContent = `-${formatKES(amount)}`;
    }
  }

  amountInput.addEventListener("input", updateAmountSummary);

  updateAmountSummary();

  /* =========================================
     FORM SUBMISSION
  ========================================= */

  form.addEventListener("submit", async event => {
    event.preventDefault();
    hideMessages();

    if (submitButton?.disabled) return;

    const description = titleInput.value.trim();
    const category = categorySelect.value;
    const amount = Number.parseFloat(amountInput.value);
    const transactionDate = dateInput.value;

    const customCategory =
      customCategoryInput?.value.trim() || "";

    if (!description) {
      showError("Please enter the expense name.");
      titleInput.focus();
      return;
    }

    if (!category) {
      showError("Please select an expense category.");
      categorySelect.focus();
      return;
    }

    if (category === "Other" && !customCategory) {
      showError("Please enter the custom expense category.");
      customCategoryInput.focus();
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      showError("Please enter an amount greater than zero.");
      amountInput.focus();
      return;
    }

    if (!transactionDate) {
      showError("Please select the expense date.");
      dateInput.focus();
      return;
    }

    const payload = {
      description,
      category,
      amount,
      transaction_date: transactionDate,
      payment_method: selectedMethod,
      custom_category: category === "Other"
        ? customCategory
        : null
    };

    const originalButtonHTML = submitButton?.innerHTML;

    try {
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.innerHTML = `
          <span class="material-symbols-outlined" aria-hidden="true">hourglass_empty</span>
          <span>Saving...</span>
        `;
      }

      const data = await apiRequest(`${API}/expenses`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      showSuccess(
        data.message || "Expense recorded successfully."
      );

      form.reset();

      dateInput.value = getKenyaDate();

      if (customCategoryInput) {
        customCategoryInput.value = "";
        customCategoryInput.hidden = true;
        customCategoryInput.required = false;
      }

      updatePaymentMethod("cash");
      updateAmountSummary();

    } catch (error) {
      console.error("Expense submission failed:", error);
      showError(error.message);

    } finally {
      if (submitButton) {
        submitButton.disabled = false;

        if (originalButtonHTML) {
          submitButton.innerHTML = originalButtonHTML;
        }
      }
    }
  });

  /* =========================================
     INITIALIZE
  ========================================= */

  setupCustomCategory();
  loadCategories();

  console.log("WIN Business Suite — Add Expense ready.");
});
