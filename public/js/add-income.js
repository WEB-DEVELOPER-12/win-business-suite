
"use strict";

/* =========================================
   WIN BUSINESS SUITE — ADD INCOME
   Connects the new Add Income page to
   the existing Finance API.
========================================= */

document.addEventListener("DOMContentLoaded", initializeAddIncome);

function initializeAddIncome() {
  const API = "/api/finance";

  const form = document.getElementById("add-income-form");
  const titleInput = document.getElementById("income-title");
  const categorySelect = document.getElementById("income-category");
  const amountInput = document.getElementById("income-amount");
  const dateInput = document.getElementById("income-date");

  const savedBanner = document.getElementById("income-saved-banner");
  const savedText = document.getElementById("income-saved-text");
  const summaryAmount = document.getElementById("income-summary-amount");
  const summaryMethod = document.getElementById("income-summary-method");

  if (!form || !titleInput || !categorySelect || !amountInput || !dateInput) {
    console.error("Add Income: Required HTML elements are missing.");
    return;
  }

  let selectedPaymentMethod = "cash";
  let isSaving = false;

  function todayInKenya() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());

    const date = {};
    parts.forEach(part => {
      if (part.type !== "literal") date[part.type] = part.value;
    });

    return `${date.year}-${date.month}-${date.day}`;
  }

  function formatKES(value) {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: "KES",
      minimumFractionDigits: 2
    }).format(Number(value) || 0);
  }

  async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
      credentials: "include",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Invalid response from the server.");
    }

    if (!response.ok || data.success === false) {
      throw new Error(data.message || "The request failed.");
    }

    return data;
  }

  function showMessage(message, type = "success") {
    if (savedText) savedText.textContent = message;

    if (savedBanner) {
      savedBanner.classList.remove("hidden", "text-green-400", "text-red-400");
      savedBanner.classList.add(
        type === "success" ? "text-green-400" : "text-red-400"
      );
      savedBanner.setAttribute("role", "alert");
    }
  }

  function hideMessage() {
    savedBanner?.classList.add("hidden");
  }

  function updateSummary() {
    if (summaryAmount) {
      summaryAmount.textContent = formatKES(amountInput.value);
    }

    if (summaryMethod) {
      const labels = {
        cash: "Cash",
        mpesa: "M-PESA",
        bank_transfer: "Bank Transfer",
        other: "Other"
      };

      summaryMethod.textContent = labels[selectedPaymentMethod] || "Cash";
    }
  }

  // Load supported income categories.
  async function loadCategories() {
    try {
      const data = await apiRequest(`${API}/categories?type=income`);

      const predefined = Array.isArray(data.predefined) ? data.predefined : [];
      const custom = Array.isArray(data.custom) ? data.custom : [];

      categorySelect.innerHTML = "";

      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Select category";
      categorySelect.appendChild(placeholder);

      [...predefined, ...custom].forEach(item => {
        const name = typeof item === "string"
          ? item
          : item.name || item.category || item.category_name;

        if (!name) return;

        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        categorySelect.appendChild(option);
      });

      updateCustomCategory();
    } catch (error) {
      console.error("Category loading error:", error);
      showMessage(error.message, "error");
    }
  }

  // Create the custom category field when required.
  let customCategoryInput = document.getElementById("income-custom-category");

  if (!customCategoryInput) {
    const wrapper = document.createElement("div");
    wrapper.id = "income-custom-category-wrapper";
    wrapper.className = "hidden mt-3";

    const label = document.createElement("label");
    label.htmlFor = "income-custom-category";
    label.textContent = "Custom category";
    label.className = "block text-sm mb-2";

    customCategoryInput = document.createElement("input");
    customCategoryInput.id = "income-custom-category";
    customCategoryInput.type = "text";
    customCategoryInput.placeholder = "Enter category";
    customCategoryInput.className =
      "w-full rounded-xl bg-[#101010] border border-white/10 text-white p-3";

    wrapper.append(label, customCategoryInput);
    categorySelect.insertAdjacentElement("afterend", wrapper);
  }

  function updateCustomCategory() {
    const isOther = categorySelect.value.trim().toLowerCase() === "other";
    const wrapper = document.getElementById("income-custom-category-wrapper");

    wrapper?.classList.toggle("hidden", !isOther);

    if (customCategoryInput) {
      customCategoryInput.required = isOther;

      if (!isOther) customCategoryInput.value = "";
    }
  }

  categorySelect.addEventListener("change", () => {
    hideMessage();
    updateCustomCategory();
  });

  // Handle payment method buttons.
  function selectPaymentMethod(method, clickedButton) {
    if (!["cash", "mpesa", "bank_transfer", "other"].includes(method)) return;

    selectedPaymentMethod = method;

    document.querySelectorAll(
      "[data-payment-method], [data-method]"
    ).forEach(button => {
      const buttonMethod =
        button.dataset.paymentMethod || button.dataset.method;

      const active = buttonMethod === method;

      button.classList.toggle("border-green-500", active);
      button.classList.toggle("bg-green-500/10", active);
      button.classList.toggle("text-green-400", active);
      button.classList.toggle("border-white/10", !active);
    });

    if (clickedButton) {
      clickedButton.setAttribute("aria-pressed", "true");
    }

    updateSummary();
  }

  document.querySelectorAll(
    "[data-payment-method], [data-method]"
  ).forEach(button => {
    button.addEventListener("click", () => {
      const method =
        button.dataset.paymentMethod || button.dataset.method;

      selectPaymentMethod(method, button);
    });
  });

  // Support payment method radio inputs.
  document.querySelectorAll('input[name="payment_method"]').forEach(input => {
    input.addEventListener("change", () => {
      if (input.checked) selectPaymentMethod(input.value, input);
    });
  });

  amountInput.addEventListener("input", updateSummary);

  dateInput.value = dateInput.value || todayInKenya();

  // Submit income.
  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (isSaving) return;

    hideMessage();

    const description = titleInput.value.trim();
    const category = categorySelect.value.trim();
    const amount = Number(amountInput.value);
    const transactionDate = dateInput.value || todayInKenya();
    const customCategory = customCategoryInput.value.trim();

    if (!description) {
      showMessage("Enter an income description.", "error");
      titleInput.focus();
      return;
    }

    if (!category) {
      showMessage("Select an income category.", "error");
      categorySelect.focus();
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      showMessage("Enter an amount greater than zero.", "error");
      amountInput.focus();
      return;
    }

    if (category.toLowerCase() === "other" && !customCategory) {
      showMessage("Enter your custom income category.", "error");
      customCategoryInput.focus();
      return;
    }

    const payload = {
      description,
      category,
      amount,
      transaction_date: transactionDate,
      payment_method: selectedPaymentMethod
    };

    if (category.toLowerCase() === "other") {
      payload.custom_category = customCategory;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    const originalText = submitButton?.textContent;

    try {
      isSaving = true;

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Saving...";
      }

      const result = await apiRequest(`${API}/income`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      showMessage(result.message || "Income saved successfully.");

      form.reset();
      dateInput.value = todayInKenya();
      selectedPaymentMethod = "cash";

      updateCustomCategory();
      updateSummary();

      const cashButton = document.querySelector(
        '[data-payment-method="cash"], [data-method="cash"]'
      );

      if (cashButton) {
        selectPaymentMethod("cash", cashButton);
      }

    } catch (error) {
      console.error("Saving income error:", error);
      showMessage(error.message || "Unable to save income.", "error");
    } finally {
      isSaving = false;

      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalText || "Save Income";
      }
    }
  });

  loadCategories();
  updateSummary();
}
