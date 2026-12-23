
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/inventory";

    const fileInput = document.getElementById("import-file-input");
    const selectedFileRow = document.getElementById("selected-file-row");
    const selectedFileName = document.getElementById("selected-file-name");
    const selectedFileMeta = document.getElementById("selected-file-meta");
    const clearFileButton = document.getElementById("clear-file-btn");

    const previewSection = document.getElementById("import-preview-section");
    const previewList = document.getElementById("import-preview-list");
    const previewTemplate = document.getElementById("import-preview-row-template");

    const readyCount = document.getElementById("import-ready-count");
    const skippedCount = document.getElementById("import-skipped-count");
    const emptyState = document.getElementById("import-empty");

    const confirmButton = document.getElementById("confirm-import-btn");
    const confirmLabel = document.getElementById("confirm-import-label");

    const downloadTemplateButton = document.getElementById(
        "download-template-btn"
    );

    let previewProducts = [];
    let isBusy = false;

    function showMessage(message, type = "error") {
        let notice = document.getElementById("import-notice");

        if (!notice) {
            notice = document.createElement("div");
            notice.id = "import-notice";
            notice.className = "mb-4 rounded-xl p-3 text-sm";

            const target = previewSection || fileInput?.parentElement;

            if (target) {
                target.parentNode.insertBefore(notice, target);
            } else {
                document.querySelector("main")?.prepend(notice);
            }
        }

        if (!notice) return;

        notice.textContent = message;

        notice.className =
            "mb-4 rounded-xl p-3 text-sm " +
            (type === "success"
                ? "bg-green-500/10 text-green-400"
                : "bg-red-500/10 text-red-400");
    }

    function clearMessage() {
        document.getElementById("import-notice")?.remove();
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: "same-origin",
            ...options
        });

        const contentType = response.headers.get("content-type") || "";
        const responseText = await response.text();

        if (!contentType.toLowerCase().includes("application/json")) {
            throw new Error(
                response.status === 401
                    ? "Your session has expired. Please log in again."
                    : "The server returned an unexpected response."
            );
        }

        let data;

        try {
            data = JSON.parse(responseText);
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (!response.ok || !data.success) {
            throw new Error(
                data.message || "Something went wrong. Please try again."
            );
        }

        return data;
    }

    function setBusy(busy, label = "Import Products") {
        isBusy = busy;

        if (confirmButton) {
            confirmButton.disabled = busy || !previewProducts.some(
                product => product.status === "ready"
            );
        }

        if (confirmLabel) {
            confirmLabel.textContent = busy ? label : "Import Products";
        }
    }

    function resetPreview() {
        previewProducts = [];

        if (previewList) previewList.innerHTML = "";

        if (previewSection) {
            previewSection.classList.add("hidden");
        }

        if (emptyState) {
            emptyState.classList.remove("hidden");
        }

        if (readyCount) readyCount.textContent = "0";
        if (skippedCount) skippedCount.textContent = "0";

        if (confirmButton) confirmButton.disabled = true;
    }

    function formatMoney(value) {
        return new Intl.NumberFormat("en-KE", {
            style: "currency",
            currency: "KES",
            maximumFractionDigits: 2
        }).format(Number(value) || 0);
    }

    function renderPreview(products) {
        if (!previewList || !previewTemplate) {
            showMessage("The preview layout could not be found.");
            return;
        }

        previewList.innerHTML = "";

        products.forEach(product => {
            const fragment = previewTemplate.content.cloneNode(true);

            const row = fragment.querySelector("[data-import-row]");
            const name = fragment.querySelector("[data-import-name]");
            const badge = fragment.querySelector("[data-import-badge]");
            const meta = fragment.querySelector("[data-import-meta]");
            const price = fragment.querySelector("[data-import-price]");

            if (name) {
                name.textContent = product.product_name || "Unnamed product";
            }

            if (badge) {
                badge.textContent =
                    product.status === "ready"
                        ? "Ready"
                        : product.status === "duplicate"
                            ? "Duplicate"
                            : "Needs attention";

                badge.classList.remove(
                    "text-green-400",
                    "text-red-400",
                    "text-yellow-400"
                );

                badge.classList.add(
                    product.status === "ready"
                        ? "text-green-400"
                        : product.status === "duplicate"
                            ? "text-yellow-400"
                            : "text-red-400"
                );
            }

            if (meta) {
                const details = [
                    product.category || "No category",
                    `Qty: ${product.quantity ?? "—"}`,
                    product.errors?.length
                        ? product.errors.join(" ")
                        : "Valid product"
                ];

                meta.textContent = details.join(" • ");
            }

            if (price) {
                price.textContent =
                    product.selling_price === null
                        ? "Invalid price"
                        : formatMoney(product.selling_price);
            }

            if (row) row.dataset.status = product.status;

            previewList.appendChild(fragment);
        });

        const ready = products.filter(
            product => product.status === "ready"
        ).length;

        const skipped = products.length - ready;

        if (readyCount) readyCount.textContent = String(ready);
        if (skippedCount) skippedCount.textContent = String(skipped);

        if (previewSection) {
            previewSection.classList.remove("hidden");
        }

        if (emptyState) {
            emptyState.classList.add("hidden");
        }

        if (confirmButton) confirmButton.disabled = ready === 0;
    }

    async function previewFile(file) {
        clearMessage();
        resetPreview();

        if (!file) return;

        const extension = file.name.split(".").pop().toLowerCase();

        if (!["csv", "xlsx"].includes(extension)) {
            showMessage("Please select a CSV or XLSX file.");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showMessage("The file must not exceed 5 MB.");
            return;
        }

        if (selectedFileName) {
            selectedFileName.textContent = file.name;
        }

        if (selectedFileMeta) {
            selectedFileMeta.textContent =
                `${(file.size / 1024).toFixed(1)} KB`;
        }

        if (selectedFileRow) {
            selectedFileRow.classList.remove("hidden");
        }

        const formData = new FormData();
        formData.append("file", file);

        try {
            if (confirmLabel) {
                confirmLabel.textContent = "Checking file...";
            }

            const data = await request(
                `${API}/import/preview`,
                {
                    method: "POST",
                    body: formData
                }
            );

            previewProducts = data.products || [];

            renderPreview(previewProducts);

            showMessage(
                `Preview ready: ${data.ready_count} products ready and ${data.skipped_count} skipped.`,
                "success"
            );
        } catch (error) {
            showMessage(error.message);
            resetPreview();
        } finally {
            if (confirmLabel) {
                confirmLabel.textContent = "Import Products";
            }

            if (confirmButton) {
                confirmButton.disabled = !previewProducts.some(
                    product => product.status === "ready"
                );
            }
        }
    }

    // Select and preview an inventory file.
    if (fileInput) {
        fileInput.addEventListener("change", event => {
            previewFile(event.target.files?.[0]);
        });
    }

    // Remove the selected file.
    if (clearFileButton) {
        clearFileButton.addEventListener("click", () => {
            if (fileInput) fileInput.value = "";

            if (selectedFileRow) {
                selectedFileRow.classList.add("hidden");
            }

            clearMessage();
            resetPreview();
        });
    }

    // Confirm inventory import.
    if (confirmButton) {
        confirmButton.addEventListener("click", async () => {
            if (isBusy) return;

            const readyProducts = previewProducts.filter(
                product => product.status === "ready"
            );

            if (!readyProducts.length) {
                showMessage("There are no valid products to import.");
                return;
            }

            const confirmed = window.confirm(
                `Import ${readyProducts.length} products into your Inventory?`
            );

            if (!confirmed) return;

            clearMessage();
            setBusy(true, "Importing products...");

            try {
                const products = readyProducts.map(product => ({
                    row_number: product.row_number,
                    product_name: product.product_name,
                    category: product.category,
                    buying_price: product.buying_price,
                    selling_price: product.selling_price,
                    quantity: product.quantity,
                    low_stock_level: product.low_stock_level
                }));

                const data = await request(
                    `${API}/import/confirm`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ products })
                    }
                );

                showMessage(
                    `${data.imported_count} products imported successfully. ${data.skipped_count} skipped.`,
                    "success"
                );

                previewProducts = [];

                if (confirmButton) confirmButton.disabled = true;
                if (readyCount) readyCount.textContent = "0";

                if (skippedCount) {
                    skippedCount.textContent = String(data.skipped_count);
                }

                if (typeof window.loadInventory === "function") {
                    window.loadInventory();
                }

                setTimeout(() => {
                    window.location.href = "/inventory.html";
                }, 1800);
            } catch (error) {
                showMessage(error.message);
                setBusy(false);
            }
        });
    }

    // Download the WIN Inventory CSV template.
    if (downloadTemplateButton) {
        downloadTemplateButton.addEventListener("click", () => {
            if (downloadTemplateButton.disabled) return;

            const label = downloadTemplateButton.querySelector(
                "span:last-child"
            );

            const originalLabel = label?.textContent || "Download";

            let downloadUrl = null;

            try {
                clearMessage();

                downloadTemplateButton.disabled = true;

                if (label) {
                    label.textContent = "Downloading...";
                }

                const headers = [
                    "S/No",
                    "Product Name",
                    "Category",
                    "Buying Price",
                    "Selling Price",
                    "Quantity",
                    "Low Stock Alert"
                ];

                const rows = [headers];

                for (let i = 1; i <= 200; i++) {
                    rows.push([i, "", "", "", "", "", ""]);
                }

                const csv = rows
                    .map(row =>
                        row.map(value =>
                            `"${String(value).replace(/"/g, '""')}"`
                        ).join(",")
                    )
                    .join("\r\n");

                const blob = new Blob(
                    ["\uFEFF", csv],
                    { type: "text/csv;charset=utf-8;" }
                );

                downloadUrl = URL.createObjectURL(blob);

                const link = document.createElement("a");

                link.href = downloadUrl;
                link.download = "WIN_Inventory_Import_Template.csv";
                link.style.display = "none";

                document.body.appendChild(link);
                link.click();
                link.remove();

                showMessage(
                    "Your WIN Inventory CSV template download has started successfully.",
                    "success"
                );

            } catch (error) {
                console.error("Template download error:", error);

                showMessage(
                    "Unable to download the CSV template. Please try again.",
                    "error"
                );

            } finally {
                if (downloadUrl) {
                    setTimeout(() => {
                        URL.revokeObjectURL(downloadUrl);
                    }, 2000);
                }

                downloadTemplateButton.disabled = false;

                if (label) {
                    label.textContent = originalLabel;
                }
            }
        });
    }
});
