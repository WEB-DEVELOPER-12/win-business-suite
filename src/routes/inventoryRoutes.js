
"use strict";

const express = require("express");
const multer = require("multer");
const XLSX = require("xlsx");
const ExcelJS = require("exceljs");

const db = require("../config/postgresRouteDatabase");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

router.use(requireAuth);
router.use(db.middleware);

// IMPORT CONFIGURATION

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024
    },
    fileFilter: (req, file, callback) => {
        if (!/\.xlsx$/i.test(file.originalname)) {
            return callback(
                new Error("Only Excel (.xlsx) files are supported.")
            );
        }

        callback(null, true);
    }
});

const IMPORT_MAX_ROWS = 500;

const IMPORT_HEADERS = [
    "product name",
    "category",
    "buying price",
    "selling price",
    "quantity",
    "low stock alert"
];

// COMMON HELPERS

function getBusinessId(req) {
    return req.session.user.business_id;
}

function getUserId(req) {
    return req.session.user.id;
}

function validId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function validNumber(value) {
    return value !== "" &&
        value !== null &&
        value !== undefined &&
        Number.isFinite(Number(value));
}

function rollback(res, message, status = 500) {
    db.run("ROLLBACK", error => {
        if (error) {
            console.error("Inventory rollback error:", error);
        }

        if (!res.headersSent && !res.destroyed) {
            res.status(status).json({
                success: false,
                message
            });
        }
    });
}

function normalizeHeader(value) {
    return String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ");
}

function cleanCell(value) {
    return String(value ?? "").trim();
}

function normalizeProductName(value) {
    return cleanCell(value).toLowerCase();
}

function parseImportNumber(value) {
    if (
        value === null ||
        value === undefined ||
        String(value).trim() === ""
    ) {
        return null;
    }

    const number = Number(
        String(value).replace(/,/g, "").trim()
    );

    return Number.isFinite(number) ? number : null;
}

function validateImportProduct(row, rowNumber) {
    const errors = [];

    const productName = cleanCell(row.product_name);
    const categoryName = cleanCell(row.category);

    const buyingPrice = parseImportNumber(row.buying_price);
    const sellingPrice = parseImportNumber(row.selling_price);
    const quantity = parseImportNumber(row.quantity);
    const lowStockLevel = parseImportNumber(row.low_stock_level);

    if (!productName) {
        errors.push("Product name is required.");
    }

    if (productName.length > 200) {
        errors.push("Product name must not exceed 200 characters.");
    }

    if (!categoryName) {
        errors.push("Category is required.");
    }

    if (buyingPrice === null || buyingPrice < 0) {
        errors.push("Buying price must be a valid non-negative number.");
    }

    if (sellingPrice === null || sellingPrice < 0) {
        errors.push("Selling price must be a valid non-negative number.");
    }

    if (
        quantity === null ||
        quantity < 0 ||
        !Number.isInteger(quantity)
    ) {
        errors.push("Quantity must be a non-negative whole number.");
    }

    if (
        lowStockLevel === null ||
        lowStockLevel < 0 ||
        !Number.isInteger(lowStockLevel)
    ) {
        errors.push("Low Stock Alert must be a non-negative whole number.");
    }

    return {
        row_number: rowNumber,
        product_name: productName,
        category: categoryName,
        buying_price: buyingPrice,
        selling_price: sellingPrice,
        quantity,
        low_stock_level: lowStockLevel,
        errors
    };
}

// EXCEL IMPORT PARSER

function parseImportFile(buffer) {
    const workbook = XLSX.read(buffer, {
        type: "buffer",
        raw: false
    });

    const sheetName = workbook.SheetNames[0];

    if (!sheetName) {
        throw new Error("The uploaded file does not contain a worksheet.");
    }

    const worksheet = workbook.Sheets[sheetName];

    const matrix = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: "",
        raw: false,
        blankrows: false
    });

    if (!matrix.length) {
        throw new Error("The uploaded file is empty.");
    }

    const headers = matrix[0].map(normalizeHeader);

    const missingHeaders = IMPORT_HEADERS.filter(
        header => !headers.includes(header)
    );

    if (missingHeaders.length) {
        throw new Error(
            "Missing required columns: " + missingHeaders.join(", ")
        );
    }

    const columnIndexes = {};

    IMPORT_HEADERS.forEach(header => {
        columnIndexes[header] = headers.indexOf(header);
    });

    const rows = matrix.slice(1);

    if (rows.length > IMPORT_MAX_ROWS) {
        throw new Error(
            `You can import a maximum of ${IMPORT_MAX_ROWS} products at once.`
        );
    }

    const products = [];

    rows.forEach(cells => {
        const hasProductContent = IMPORT_HEADERS.some(header => {
            const cell = cells[columnIndexes[header]];

            return String(cell ?? "").trim() !== "";
        });

        if (!hasProductContent) return;

        products.push({
            product_name: cells[columnIndexes["product name"]],
            category: cells[columnIndexes["category"]],
            buying_price: cells[columnIndexes["buying price"]],
            selling_price: cells[columnIndexes["selling price"]],
            quantity: cells[columnIndexes["quantity"]],
            low_stock_level: cells[columnIndexes["low stock alert"]]
        });
    });

    if (!products.length) {
        throw new Error("No product rows were found in the uploaded file.");
    }

    if (products.length > IMPORT_MAX_ROWS) {
        throw new Error(
            `You can import a maximum of ${IMPORT_MAX_ROWS} products at once.`
        );
    }

    return products;
}

function loadImportReferenceData(businessId, callback) {
    db.all(
        `SELECT id, name
         FROM business_categories
         WHERE business_id = ?`,
        [businessId],
        (categoryError, categories) => {
            if (categoryError) {
                return callback(categoryError);
            }

            db.all(
                `SELECT product_name
                 FROM products
                 WHERE business_id = ?`,
                [businessId],
                (productError, products) => {
                    if (productError) {
                        return callback(productError);
                    }

                    const categoryMap = new Map();

                    (categories || []).forEach(category => {
                        categoryMap.set(
                            cleanCell(category.name).toLowerCase(),
                            category
                        );
                    });

                    const existingNames = new Set(
                        (products || []).map(product =>
                            normalizeProductName(product.product_name)
                        )
                    );

                    callback(null, {
                        categoryMap,
                        existingNames
                    });
                }
            );
        }
    );
}

function buildImportPreview(rows, references) {
    const seenNames = new Set();
    const preview = [];

    rows.forEach((rawRow, index) => {
        const product = validateImportProduct(rawRow, index + 2);

        const normalizedName = normalizeProductName(
            product.product_name
        );

        const category = references.categoryMap.get(
            cleanCell(product.category).toLowerCase()
        );

        if (
            product.errors.length === 0 &&
            !category
        ) {
            product.errors.push(
                `Category "${product.category}" does not exist in your business.`
            );
        }

        let status = "ready";

        if (product.errors.length > 0) {
            status = "error";
        } else if (
            references.existingNames.has(normalizedName) ||
            seenNames.has(normalizedName)
        ) {
            status = "duplicate";
            product.errors.push(
                "A product with this name already exists or appears more than once in this import."
            );
        }

        if (normalizedName) {
            seenNames.add(normalizedName);
        }

        preview.push({
            ...product,
            category_id: category ? category.id : null,
            status
        });
    });

    return preview;
}

// DOWNLOAD EXCEL TEMPLATE

router.get("/import/template", async (req, res) => {
    try {
        const workbook = new ExcelJS.Workbook();

        workbook.creator = "WIN Business Suite";
        workbook.subject = "Inventory Product Import Template";
        workbook.title = "WIN Inventory Import Template";

        const worksheet = workbook.addWorksheet("Inventory Import");

        worksheet.columns = [
            { header: "Product Name", key: "product_name", width: 30 },
            { header: "Category", key: "category", width: 22 },
            { header: "Buying Price", key: "buying_price", width: 18 },
            { header: "Selling Price", key: "selling_price", width: 18 },
            { header: "Quantity", key: "quantity", width: 15 },
            { header: "Low Stock Alert", key: "low_stock_alert", width: 20 }
        ];

        worksheet.views = [
            { state: "frozen", ySplit: 1 }
        ];

        worksheet.addTable({
            name: "InventoryImportTable",
            ref: "A1",
            headerRow: true,
            totalsRow: false,
            style: {
                theme: "TableStyleMedium4",
                showRowStripes: true,
                showColumnStripes: false
            },
            columns: [
                { name: "Product Name" },
                { name: "Category" },
                { name: "Buying Price" },
                { name: "Selling Price" },
                { name: "Quantity" },
                { name: "Low Stock Alert" }
            ],
            rows: Array.from(
                { length: IMPORT_MAX_ROWS },
                () => ["", "", "", "", "", ""]
            )
        });

        const header = worksheet.getRow(1);

        header.height = 28;

        header.eachCell(cell => {
            cell.font = {
                bold: true,
                color: { argb: "FFFFFFFF" },
                size: 11
            };

            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF00A878" }
            };

            cell.alignment = {
                vertical: "middle",
                horizontal: "left"
            };
        });

        worksheet.eachRow((row, rowNumber) => {
            if (rowNumber > 1) {
                row.height = 22;

                row.eachCell(cell => {
                    cell.alignment = {
                        vertical: "middle"
                    };
                });
            }
        });

        const buffer = Buffer.from(
            await workbook.xlsx.writeBuffer()
        );

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        res.setHeader(
            "Content-Disposition",
            'attachment; filename="WIN_Inventory_Import_Template.xlsx"'
        );

        res.setHeader("Content-Length", buffer.length);

        return res.status(200).send(buffer);
    } catch (error) {
        console.error("Inventory template generation error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not generate the Excel template."
        });
    }
});
// IMPORT PRODUCTS: PREVIEW

router.post(
    "/import/preview",
    (req, res, next) => {
        upload.single("file")(req, res, error => {
            if (error) {
                const message =
                    error.code === "LIMIT_FILE_SIZE"
                        ? "The file must not exceed 5 MB."
                        : error.message;

                return res.status(400).json({
                    success: false,
                    message
                });
            }

            next();
        });
    },
    (req, res) => {
        const businessId = getBusinessId(req);

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select an Excel (.xlsx) file."
            });
        }

        let rows;

        try {
            rows = parseImportFile(req.file.buffer);
        } catch (error) {
            return res.status(400).json({
                success: false,
                message: error.message || "Could not read the uploaded file."
            });
        }

        loadImportReferenceData(
            businessId,
            (error, references) => {
                if (error) {
                    console.error("Import preview lookup error:", error);

                    return res.status(500).json({
                        success: false,
                        message: "Could not validate imported products."
                    });
                }

                const preview = buildImportPreview(
                    rows,
                    references
                );

                const readyCount = preview.filter(
                    item => item.status === "ready"
                ).length;

                const skippedCount = preview.length - readyCount;

                res.json({
                    success: true,
                    message: "Import preview created.",
                    filename: req.file.originalname,
                    total_rows: preview.length,
                    ready_count: readyCount,
                    skipped_count: skippedCount,
                    products: preview
                });
            }
        );
    }
);

// IMPORT PRODUCTS: CONFIRM

router.post("/import/confirm", (req, res) => {
    const businessId = getBusinessId(req);
    const userId = getUserId(req);

    const submittedProducts = req.body.products;

    if (
        !Array.isArray(submittedProducts) ||
        submittedProducts.length === 0
    ) {
        return res.status(400).json({
            success: false,
            message: "There are no products to import."
        });
    }

    if (submittedProducts.length > IMPORT_MAX_ROWS) {
        return res.status(400).json({
            success: false,
            message: `You can import a maximum of ${IMPORT_MAX_ROWS} products at once.`
        });
    }

    const products = [];
    const seenNames = new Set();

    for (let index = 0; index < submittedProducts.length; index++) {
        const submitted = submittedProducts[index];

        const product = validateImportProduct(
            submitted,
            submitted.row_number || index + 2
        );

        if (product.errors.length) {
            return res.status(400).json({
                success: false,
                message: `Invalid product on row ${product.row_number}.`,
                errors: product.errors
            });
        }

        const normalizedName = normalizeProductName(
            product.product_name
        );

        if (seenNames.has(normalizedName)) {
            return res.status(409).json({
                success: false,
                message: `Duplicate product "${product.product_name}" in this import.`
            });
        }

        seenNames.add(normalizedName);
        products.push(product);
    }

    loadImportReferenceData(
        businessId,
        (lookupError, references) => {
            if (lookupError) {
                console.error("Import confirmation lookup error:", lookupError);

                return res.status(500).json({
                    success: false,
                    message: "Could not verify products before importing."
                });
            }

            const readyProducts = [];
            const rejectedProducts = [];

            products.forEach(product => {
                const category = references.categoryMap.get(
                    cleanCell(product.category).toLowerCase()
                );

                if (!category) {
                    rejectedProducts.push({
                        product_name: product.product_name,
                        reason: "Category no longer exists."
                    });

                    return;
                }

                if (
                    references.existingNames.has(
                        normalizeProductName(product.product_name)
                    )
                ) {
                    rejectedProducts.push({
                        product_name: product.product_name,
                        reason: "Product already exists."
                    });

                    return;
                }

                readyProducts.push({
                    ...product,
                    category_id: category.id
                });
            });

            if (!readyProducts.length) {
                return res.status(409).json({
                    success: false,
                    message: "No products are eligible for import.",
                    imported_count: 0,
                    skipped_count: rejectedProducts.length,
                    skipped_products: rejectedProducts
                });
            }

            db.run("BEGIN", beginError => {
                if (beginError) {
                    console.error("Import transaction error:", beginError);

                    return res.status(500).json({
                        success: false,
                        message: "Could not start the import."
                    });
                }

                const importedProducts = [];
                let currentIndex = 0;

                function failImport(error, message) {
                    console.error("Product import error:", error);

                    rollback(
                        res,
                        message || "Import failed. No products were imported."
                    );
                }

                function insertNextProduct() {
                    if (currentIndex >= readyProducts.length) {
                        return completeImport();
                    }

                    const product = readyProducts[currentIndex];

                    db.run(
                        `INSERT INTO products (
                            business_id,
                            category_id,
                            product_name,
                            description,
                            selling_price,
                            buying_price,
                            stock_quantity,
                            low_stock_level
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            businessId,
                            product.category_id,
                            product.product_name,
                            "",
                            product.selling_price,
                            product.buying_price,
                            product.quantity,
                            product.low_stock_level
                        ],
                        function (insertError) {
                            if (insertError) {
                                return failImport(
                                    insertError,
                                    "Could not save imported products. The import was cancelled."
                                );
                            }

                            const productId = this.lastID;

                            if (!productId) {
                                return failImport(
                                    new Error("Product insert did not return an ID."),
                                    "Could not identify an imported product. The import was cancelled."
                                );
                            }

                            function finishProduct() {
                                importedProducts.push({
                                    id: productId,
                                    product_name: product.product_name
                                });

                                currentIndex++;
                                insertNextProduct();
                            }

                            if (product.quantity === 0) {
                                return finishProduct();
                            }

                            db.run(
                                `INSERT INTO stock_movements (
                                    business_id,
                                    product_id,
                                    movement_type,
                                    quantity_before,
                                    quantity_changed,
                                    quantity_after,
                                    reason,
                                    reference_type,
                                    reference_id,
                                    created_by
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                                [
                                    businessId,
                                    productId,
                                    "opening_stock",
                                    0,
                                    product.quantity,
                                    product.quantity,
                                    "Opening stock from bulk inventory import",
                                    "inventory_import",
                                    productId,
                                    userId
                                ],
                                movementError => {
                                    if (movementError) {
                                        return failImport(
                                            movementError,
                                            "Could not record opening stock. The import was cancelled."
                                        );
                                    }

                                    finishProduct();
                                }
                            );
                        }
                    );
                }

                function completeImport() {
                    db.run("COMMIT", commitError => {
                        if (commitError) {
                            console.error(
                                "Import commit error:",
                                commitError
                            );

                            return rollback(
                                res,
                                "Could not complete the import."
                            );
                        }

                        res.status(201).json({
                            success: true,
                            message: "Products imported successfully.",
                            imported_count: importedProducts.length,
                            skipped_count: rejectedProducts.length,
                            imported_products: importedProducts,
                            skipped_products: rejectedProducts
                        });
                    });
                }

                insertNextProduct();
            });
        }
    );
});

// GET ALL PRODUCTS

router.get("/", (req, res) => {
    const businessId = getBusinessId(req);

    db.all(
        `SELECT
            p.id,
            p.product_name,
            p.description,
            p.selling_price,
            p.buying_price,
            p.stock_quantity,
            p.low_stock_level,
            p.category_id,
            c.name AS category_name,
            p.created_at
        FROM products p
        LEFT JOIN business_categories c
            ON c.id = p.category_id
            AND c.business_id = p.business_id
        WHERE p.business_id = ?
        ORDER BY
            COALESCE(c.name, 'Uncategorised') ASC,
            p.product_name ASC`,
        [businessId],
        (error, products) => {
            if (error) {
                console.error("Inventory loading error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not load products."
                });
            }

            res.json({
                success: true,
                products
            });
        }
    );
});

// INVENTORY SUMMARY AND VALUATION

router.get("/summary", (req, res) => {
    const businessId = getBusinessId(req);

    db.get(
        `SELECT
            COUNT(*) AS total_products,
            COALESCE(SUM(stock_quantity), 0) AS total_stock_units,
            COALESCE(
                SUM(stock_quantity * buying_price), 0
            ) AS stock_cost_value,
            COALESCE(
                SUM(stock_quantity * selling_price), 0
            ) AS potential_sales_value,
            COALESCE(
                SUM(
                    CASE
                        WHEN stock_quantity <= low_stock_level
                        THEN 1
                        ELSE 0
                    END
                ), 0
            ) AS low_stock_products
        FROM products
        WHERE business_id = ?`,
        [businessId],
        (error, summary) => {
            if (error) {
                console.error("Inventory summary error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not load inventory summary."
                });
            }

            res.json({
                success: true,
                summary
            });
        }
    );
});

// ADD PRODUCT

router.post("/", (req, res) => {
    const businessId = getBusinessId(req);
    const userId = getUserId(req);

    const {
        product_name,
        description,
        selling_price,
        buying_price,
        stock_quantity,
        low_stock_level,
        category_id
    } = req.body;

    if (
        typeof product_name !== "string" ||
        !product_name.trim()
    ) {
        return res.status(400).json({
            success: false,
            message: "Product name is required."
        });
    }

    const sellingPrice = Number(selling_price);
    const buyingPrice = Number(buying_price ?? 0);
    const stockQuantity = Number(stock_quantity ?? 0);
    const lowStockLevel = Number(low_stock_level ?? 5);

    if (
        !Number.isFinite(sellingPrice) ||
        !Number.isFinite(buyingPrice) ||
        !Number.isFinite(stockQuantity) ||
        !Number.isFinite(lowStockLevel) ||
        sellingPrice < 0 ||
        buyingPrice < 0 ||
        stockQuantity < 0 ||
        lowStockLevel < 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Prices and stock values must be valid non-negative numbers."
        });
    }

    const cleanDescription =
        typeof description === "string"
            ? description.trim()
            : "";

    const cleanCategoryId =
        category_id === undefined ||
        category_id === null ||
        category_id === ""
            ? null
            : Number(category_id);

    if (
        cleanCategoryId !== null &&
        (!Number.isInteger(cleanCategoryId) || cleanCategoryId <= 0)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid product category."
        });
    }

    function createProduct() {
        db.run("BEGIN", error => {
            if (error) {
                console.error("Product transaction error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not start product creation."
                });
            }

            db.run(
                `INSERT INTO products (
                    business_id,
                    category_id,
                    product_name,
                    description,
                    selling_price,
                    buying_price,
                    stock_quantity,
                    low_stock_level
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    businessId,
                    cleanCategoryId,
                    product_name.trim(),
                    cleanDescription,
                    sellingPrice,
                    buyingPrice,
                    stockQuantity,
                    lowStockLevel
                ],
                function (insertError) {
                    if (insertError) {
                        console.error("Product creation error:", insertError);

                        return rollback(
                            res,
                            "Could not add product."
                        );
                    }

                    const productId = this.lastID;

                    function completeCreation() {
                        db.run("COMMIT", commitError => {
                            if (commitError) {
                                console.error(
                                    "Product commit error:",
                                    commitError
                                );

                                return rollback(
                                    res,
                                    "Could not complete product creation."
                                );
                            }

                            res.status(201).json({
                                success: true,
                                message: "Product added successfully.",
                                product_id: productId
                            });
                        });
                    }

                    if (stockQuantity === 0) {
                        return completeCreation();
                    }

                    db.run(
                        `INSERT INTO stock_movements (
                            business_id,
                            product_id,
                            movement_type,
                            quantity_before,
                            quantity_changed,
                            quantity_after,
                            reason,
                            reference_type,
                            reference_id,
                            created_by
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            businessId,
                            productId,
                            "opening_stock",
                            0,
                            stockQuantity,
                            stockQuantity,
                            "Opening stock when product was created",
                            "product_creation",
                            productId,
                            userId
                        ],
                        movementError => {
                            if (movementError) {
                                console.error(
                                    "Opening stock recording error:",
                                    movementError
                                );

                                return rollback(
                                    res,
                                    "Could not record opening stock."
                                );
                            }

                            completeCreation();
                        }
                    );
                }
            );
        });
    }

    if (cleanCategoryId === null) {
        return createProduct();
    }

    db.get(
        `SELECT id
         FROM business_categories
         WHERE id = ? AND business_id = ?`,
        [cleanCategoryId, businessId],
        (error, category) => {
            if (error) {
                console.error("Category verification error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not verify product category."
                });
            }

            if (!category) {
                return res.status(400).json({
                    success: false,
                    message: "Category not found in your business."
                });
            }

            createProduct();
        }
    );
});

// UPDATE PRODUCT DETAILS AND CURRENT QUANTITY

router.put("/:id", (req, res) => {
    const businessId = getBusinessId(req);
    const userId = getUserId(req);
    const productId = validId(req.params.id);

    if (!productId) {
        return res.status(400).json({
            success: false,
            message: "Invalid product ID."
        });
    }

    const {
        product_name,
        description,
        selling_price,
        buying_price,
        stock_quantity,
        low_stock_level,
        category_id
    } = req.body;

    if (
        typeof product_name !== "string" ||
        !product_name.trim()
    ) {
        return res.status(400).json({
            success: false,
            message: "Product name is required."
        });
    }

    if (
        !validNumber(selling_price) ||
        !validNumber(buying_price) ||
        !validNumber(stock_quantity) ||
        !validNumber(low_stock_level)
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter valid prices, current quantity and low-stock values."
        });
    }

    const sellingPrice = Number(selling_price);
    const buyingPrice = Number(buying_price);
    const stockQuantity = Number(stock_quantity);
    const lowStockLevel = Number(low_stock_level);

    if (
        sellingPrice < 0 ||
        buyingPrice < 0 ||
        stockQuantity < 0 ||
        lowStockLevel < 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Prices and stock values cannot be negative."
        });
    }

    const cleanCategoryId =
        category_id === undefined ||
        category_id === null ||
        category_id === ""
            ? null
            : Number(category_id);

    if (
        cleanCategoryId !== null &&
        (!Number.isInteger(cleanCategoryId) || cleanCategoryId <= 0)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid product category."
        });
    }

    const cleanDescription =
        typeof description === "string"
            ? description.trim()
            : "";

    function updateProduct() {
        db.run("BEGIN", beginError => {
            if (beginError) {
                console.error("Product update transaction error:", beginError);

                return res.status(500).json({
                    success: false,
                    message: "Could not start product update."
                });
            }

            db.get(
                `SELECT id, stock_quantity
                 FROM products
                 WHERE id = ? AND business_id = ?
                 FOR UPDATE`,
                [productId, businessId],
                (lookupError, product) => {
                    if (lookupError) {
                        console.error("Product update lookup error:", lookupError);

                        return rollback(
                            res,
                            "Could not load the product."
                        );
                    }

                    if (!product) {
                        return rollback(
                            res,
                            "Product not found.",
                            404
                        );
                    }

                    const quantityBefore = Number(product.stock_quantity);
                    const quantityChanged = stockQuantity - quantityBefore;

                    db.run(
                        `UPDATE products SET
                            category_id = ?,
                            product_name = ?,
                            description = ?,
                            selling_price = ?,
                            buying_price = ?,
                            stock_quantity = ?,
                            low_stock_level = ?
                        WHERE id = ?
                          AND business_id = ?
                          AND stock_quantity = ?`,
                        [
                            cleanCategoryId,
                            product_name.trim(),
                            cleanDescription,
                            sellingPrice,
                            buyingPrice,
                            stockQuantity,
                            lowStockLevel,
                            productId,
                            businessId,
                            quantityBefore
                        ],
                        function (updateError) {
                            if (updateError) {
                                console.error("Product update error:", updateError);

                                return rollback(
                                    res,
                                    "Could not update product."
                                );
                            }

                            if (this.changes !== 1) {
                                return rollback(
                                    res,
                                    "Product changed during this operation. Please try again.",
                                    409
                                );
                            }

                            function completeUpdate() {
                                db.run("COMMIT", commitError => {
                                    if (commitError) {
                                        console.error(
                                            "Product update commit error:",
                                            commitError
                                        );

                                        return rollback(
                                            res,
                                            "Could not complete product update."
                                        );
                                    }

                                    res.json({
                                        success: true,
                                        message: "Product and current quantity updated successfully.",
                                        stock: {
                                            quantity_before: quantityBefore,
                                            quantity_changed: quantityChanged,
                                            quantity_after: stockQuantity
                                        }
                                    });
                                });
                            }

                            if (quantityChanged === 0) {
                                return completeUpdate();
                            }

                            db.run(
                                `INSERT INTO stock_movements (
                                    business_id,
                                    product_id,
                                    movement_type,
                                    quantity_before,
                                    quantity_changed,
                                    quantity_after,
                                    reason,
                                    reference_type,
                                    reference_id,
                                    created_by
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                                [
                                    businessId,
                                    productId,
                                    "adjustment",
                                    quantityBefore,
                                    quantityChanged,
                                    stockQuantity,
                                    "Current quantity updated through Edit Product",
                                    "product_edit",
                                    productId,
                                    userId
                                ],
                                movementError => {
                                    if (movementError) {
                                        console.error(
                                            "Product quantity history error:",
                                            movementError
                                        );

                                        return rollback(
                                            res,
                                            "Could not record the quantity change. Product update was cancelled."
                                        );
                                    }

                                    completeUpdate();
                                }
                            );
                        }
                    );
                }
            );
        });
    }

    if (cleanCategoryId === null) {
        return updateProduct();
    }

    db.get(
        `SELECT id
         FROM business_categories
         WHERE id = ? AND business_id = ?`,
        [cleanCategoryId, businessId],
        (error, category) => {
            if (error) {
                console.error("Category verification error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not verify product category."
                });
            }

            if (!category) {
                return res.status(400).json({
                    success: false,
                    message: "Category not found in your business."
                });
            }

            updateProduct();
        }
    );
});

// STOCK ADJUSTMENT ENDPOINT

router.post("/:id/adjustments", (req, res) => {
    const businessId = getBusinessId(req);
    const userId = getUserId(req);
    const productId = validId(req.params.id);

    if (!productId) {
        return res.status(400).json({
            success: false,
            message: "Invalid product ID."
        });
    }

    const quantityChange = Number(req.body.quantity_change);
    const reason =
        typeof req.body.reason === "string"
            ? req.body.reason.trim()
            : "";

    if (
        !Number.isFinite(quantityChange) ||
        quantityChange === 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid stock adjustment quantity."
        });
    }

    if (!reason || reason.length > 250) {
        return res.status(400).json({
            success: false,
            message: "A reason of up to 250 characters is required."
        });
    }

    db.run("BEGIN", error => {
        if (error) {
            console.error("Stock adjustment transaction error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not start stock adjustment."
            });
        }

        db.get(
            `SELECT id, stock_quantity
             FROM products
             WHERE id = ? AND business_id = ?
             FOR UPDATE`,
            [productId, businessId],
            (productError, product) => {
                if (productError) {
                    console.error("Stock product lookup error:", productError);

                    return rollback(
                        res,
                        "Could not load product."
                    );
                }

                if (!product) {
                    return rollback(
                        res,
                        "Product not found.",
                        404
                    );
                }

                const quantityBefore = Number(product.stock_quantity);
                const quantityAfter = quantityBefore + quantityChange;

                if (
                    !Number.isFinite(quantityAfter) ||
                    quantityAfter < 0
                ) {
                    return rollback(
                        res,
                        "This adjustment would make stock negative.",
                        409
                    );
                }

                db.run(
                    `UPDATE products
                     SET stock_quantity = ?
                     WHERE id = ?
                       AND business_id = ?
                       AND stock_quantity = ?`,
                    [
                        quantityAfter,
                        productId,
                        businessId,
                        quantityBefore
                    ],
                    function (updateError) {
                        if (updateError) {
                            console.error(
                                "Stock adjustment update error:",
                                updateError
                            );

                            return rollback(
                                res,
                                "Could not update stock."
                            );
                        }

                        if (this.changes !== 1) {
                            return rollback(
                                res,
                                "Stock changed during this operation. Please try again.",
                                409
                            );
                        }

                        db.run(
                            `INSERT INTO stock_movements (
                                business_id,
                                product_id,
                                movement_type,
                                quantity_before,
                                quantity_changed,
                                quantity_after,
                                reason,
                                reference_type,
                                reference_id,
                                created_by
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                            [
                                businessId,
                                productId,
                                "adjustment",
                                quantityBefore,
                                quantityChange,
                                quantityAfter,
                                reason,
                                "manual_adjustment",
                                productId,
                                userId
                            ],
                            movementError => {
                                if (movementError) {
                                    console.error(
                                        "Stock movement recording error:",
                                        movementError
                                    );

                                    return rollback(
                                        res,
                                        "Could not record stock adjustment."
                                    );
                                }

                                db.run("COMMIT", commitError => {
                                    if (commitError) {
                                        console.error(
                                            "Stock adjustment commit error:",
                                            commitError
                                        );

                                        return rollback(
                                            res,
                                            "Could not complete stock adjustment."
                                        );
                                    }

                                    res.json({
                                        success: true,
                                        message: "Stock adjusted successfully.",
                                        stock: {
                                            quantity_before: quantityBefore,
                                            quantity_changed: quantityChange,
                                            quantity_after: quantityAfter
                                        }
                                    });
                                });
                            }
                        );
                    }
                );
            }
        );
    });
});

// PRODUCT STOCK MOVEMENT HISTORY

router.get("/:id/movements", (req, res) => {
    const businessId = getBusinessId(req);
    const productId = validId(req.params.id);

    if (!productId) {
        return res.status(400).json({
            success: false,
            message: "Invalid product ID."
        });
    }

    db.get(
        `SELECT id
         FROM products
         WHERE id = ? AND business_id = ?`,
        [productId, businessId],
        (productError, product) => {
            if (productError) {
                return res.status(500).json({
                    success: false,
                    message: "Could not verify product."
                });
            }

            if (!product) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found."
                });
            }

            db.all(
                `SELECT
                    sm.id,
                    sm.movement_type,
                    sm.quantity_before,
                    sm.quantity_changed,
                    sm.quantity_after,
                    sm.reason,
                    sm.reference_type,
                    sm.reference_id,
                    sm.created_at,
                    u.full_name AS created_by_name
                FROM stock_movements sm
                LEFT JOIN users u ON u.id = sm.created_by
                WHERE sm.business_id = ?
                  AND sm.product_id = ?
                ORDER BY sm.created_at DESC, sm.id DESC
                LIMIT 200`,
                [businessId, productId],
                (error, movements) => {
                    if (error) {
                        console.error("Movement history error:", error);

                        return res.status(500).json({
                            success: false,
                            message: "Could not load stock movement history."
                        });
                    }

                    res.json({
                        success: true,
                        movements
                    });
                }
            );
        }
    );
});

// DELETE PRODUCT SAFELY

router.delete("/:id", (req, res) => {
    const businessId = getBusinessId(req);
    const productId = validId(req.params.id);

    if (!productId) {
        return res.status(400).json({
            success: false,
            message: "Invalid product ID."
        });
    }

    db.run("BEGIN", beginError => {
        if (beginError) {
            console.error("Product deletion transaction error:", beginError);

            return res.status(500).json({
                success: false,
                message: "Could not start product deletion."
            });
        }

        db.get(
            `SELECT id, stock_quantity
             FROM products
             WHERE id = ? AND business_id = ?
             FOR UPDATE`,
            [productId, businessId],
            (productError, product) => {
                if (productError) {
                    console.error("Product deletion lookup error:", productError);

                    return rollback(
                        res,
                        "Could not verify product."
                    );
                }

                if (!product) {
                    return rollback(
                        res,
                        "Product not found.",
                        404
                    );
                }

                if (Number(product.stock_quantity) > 0) {
                    return rollback(
                        res,
                        "This product still has stock. Update its current quantity to zero before deleting it.",
                        409
                    );
                }

                db.get(
                    `SELECT
                        EXISTS(
                            SELECT 1 FROM stock_movements
                            WHERE product_id = ?
                        ) AS has_movements,
                        EXISTS(
                            SELECT 1 FROM debtor_transaction_items
                            WHERE product_id = ?
                        ) AS has_debtor_history,
                        EXISTS(
                            SELECT 1 FROM purchase_items
                            WHERE product_id = ?
                        ) AS has_purchase_history`,
                    [productId, productId, productId],
                    (historyError, history) => {
                        if (historyError) {
                            console.error(
                                "Product history check error:",
                                historyError
                            );

                            return rollback(
                                res,
                                "Could not check product history."
                            );
                        }

                        if (
                            history.has_movements ||
                            history.has_debtor_history ||
                            history.has_purchase_history
                        ) {
                            return rollback(
                                res,
                                "This product has historical records and cannot be deleted. Product archiving will be provided separately.",
                                409
                            );
                        }

                        db.run(
                            `DELETE FROM products
                             WHERE id = ? AND business_id = ?`,
                            [productId, businessId],
                            function (deleteError) {
                                if (deleteError) {
                                    console.error(
                                        "Product deletion error:",
                                        deleteError
                                    );

                                    return rollback(
                                        res,
                                        "Could not delete product."
                                    );
                                }

                                if (this.changes === 0) {
                                    return rollback(
                                        res,
                                        "Product not found.",
                                        404
                                    );
                                }

                                db.run("COMMIT", commitError => {
                                    if (commitError) {
                                        console.error(
                                            "Product deletion commit error:",
                                            commitError
                                        );

                                        return rollback(
                                            res,
                                            "Could not complete product deletion."
                                        );
                                    }

                                    res.json({
                                        success: true,
                                        message: "Product deleted successfully."
                                    });
                                });
                            }
                        );
                    }
                );
            }
        );
    });
});

// MULTER ERROR HANDLER

router.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        const message =
            error.code === "LIMIT_FILE_SIZE"
                ? "The file must not exceed 5 MB."
                : error.message;

        return res.status(400).json({
            success: false,
            message
        });
    }

    if (
        error.message &&
        error.message.includes("Only Excel")
    ) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }

    next(error);
});

module.exports = router;
