"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD EXPENSE
   Connects the Add Expense page to the
   existing Finance API.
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
     DATE — KENYA LOCAL DATE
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

  if (dateInput.type !== "date") {
    dateInput.type = "date";
  }

  dateInput.value = getKenyaDate();

  /* =========================================
     CURRENCY FORMATTING
  ========================================= */

  function formatKES(value) {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: "KES",
      maximumFractionDigits: 2
    }).format(value);
  }

  /* =========================================
     API REQUEST HELPER
  ========================================= */

  async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });

    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok || data.success === false) {
      throw new Error(
        data.message || data.error || "Something went wrong."
      );
    }

    return data;
  }

  /* =========================================
     EXPENSE CATEGORY LOADING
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

  function addCategoryOption(name) {
    if (!name) return;

    const exists = Array.from(categorySelect.options).some(
      (option) =>
        option.value.toLowerCase() === name.toLowerCase()
    );

    if (exists) return;

    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;

    categorySelect.appendChild(option);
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

      predefined.forEach((category) => {
        addCategoryOption(getCategoryName(category));
      });

      custom.forEach((category) => {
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
     CUSTOM CATEGORY — OTHER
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

    methodTabs.forEach((tab) => {
      const isSelected =
        normalizeMethod(tab.dataset.method) === selectedMethod;

      tab.setAttribute(
        "aria-selected",
        isSelected ? "true" : "false"
      );

      tab.classList.toggle(
        "bg-win-green-tint",
        isSelected
      );

      tab.classList.toggle(
        "text-win-green",
        isSelected
      );

      tab.classList.toggle(
        "text-on-surface-muted",
        !isSelected
      );
    });

    if (summaryMethod) {
      summaryMethod.textContent =
        selectedMethod === "mpesa" ? "M-PESA" : "Cash";
    }
  }

  methodTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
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

  amountInput.addEventListener(
    "input",
    updateAmountSummary
  );

  updateAmountSummary();

  /* =========================================
     MESSAGE HELPERS
  ========================================= */

  function showMessage(message, success = true) {
    if (!savedBanner || !savedText) {
      alert(message);
      return;
    }

    savedText.textContent = message;
    savedBanner.hidden = false;

    savedBanner.classList.toggle(
      "bg-win-green-tint",
      success
    );

    savedBanner.classList.toggle(
      "border-win-green",
      success
    );

    savedBanner.classList.toggle(
      "bg-red-950",
      !success
    );

    savedBanner.classList.toggle(
      "border-error",
      !success
    );

    savedText.classList.toggle(
      "text-win-green",
      success
    );

    savedText.classList.toggle(
      "text-error",
      !success
    );

    savedBanner.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  }

  function hideMessage() {
    if (savedBanner) {
      savedBanner.hidden = true;
    }
  }

  /* =========================================
     FORM SUBMISSION
  ========================================= */

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    hideMessage();

    const description = titleInput.value.trim();
    const category = categorySelect.value;
    const amount = Number.parseFloat(amountInput.value);
    const transactionDate = dateInput.value;

    const customCategory =
      customCategoryInput?.value.trim() || "";

    if (!description) {
      showMessage("Please enter the expense name.", false);
      titleInput.focus();
      return;
    }

    if (!category) {
      showMessage("Please select an expense category.", false);
      categorySelect.focus();
      return;
    }

    if (
      category === "Other" &&
      !customCategory
    ) {
      showMessage("Please enter the custom expense category.", false);
      customCategoryInput.focus();
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      showMessage("Please enter a valid amount greater than zero.", false);
      amountInput.focus();
      return;
    }

    if (!transactionDate) {
      showMessage("Please select the expense date.", false);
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

    try {
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.dataset.originalText =
          submitButton.textContent.trim();

        submitButton.textContent = "Saving...";
      }

      const data = await apiRequest(`${API}/expenses`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      showMessage(
        data.message || "Expense recorded successfully.",
        true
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

      showMessage(
        error.message || "Unable to record the expense.",
        false
      );

    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = "Record Expense";
      }
    }
  });

  /* =========================================
     INITIALIZE PAGE
  ========================================= */

  loadCategories();
  setupCustomCategory();

  console.log("WIN Business Suite — Add Expense ready.");
});