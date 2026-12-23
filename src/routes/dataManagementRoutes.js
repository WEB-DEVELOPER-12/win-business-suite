
"use strict";

const express = require("express");
const PDFDocument = require("pdfkit");

const router = express.Router();

const pool = require("../config/postgresDatabase");
const requireAuth = require("../middleware/requireAuth");

router.use(requireAuth);

const BACKUP_TABLE = "business_data_backups";

// ========================================
// BUSINESS ACCESS
// ========================================

function getBusinessId(req) {
    const id = Number(req.session?.user?.business_id);

    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function requireBusinessOwner(req, res, next) {
    if (req.session?.user?.role !== "owner") {
        return res.status(403).json({
            success: false,
            message: "Only the business owner can perform this action."
        });
    }

    if (!getBusinessId(req)) {
        return res.status(400).json({
            success: false,
            message: "Your business account could not be identified."
        });
    }

    next();
}

// ========================================
// HELPERS
// ========================================

function formatBytes(bytes) {
    if (!Number.isFinite(Number(bytes)) || Number(bytes) < 0) {
        return "Unknown";
    }

    const value = Number(bytes);

    if (value < 1024) return `${value} B`;
    if (value < 1024 ** 2) return `${(value / 1024).toFixed(2)} KB`;
    if (value < 1024 ** 3) return `${(value / 1024 ** 2).toFixed(2)} MB`;

    return `${(value / 1024 ** 3).toFixed(2)} GB`;
}

function safeText(value) {
    if (value === null || value === undefined || value === "") {
        return "—";
    }

    if (value instanceof Date) {
        return value.toISOString();
    }

    if (typeof value === "object") {
        return JSON.stringify(value);
    }

    return String(value);
}

function money(value, currency = "KES") {
    const number = Number(value);

    if (!Number.isFinite(number)) return "—";

    return `${currency} ${number.toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

// ========================================
// CREATE PERSISTENT BACKUP STORAGE
// ========================================

async function ensureBackupTable() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS ${BACKUP_TABLE} (
            id BIGSERIAL PRIMARY KEY,
            business_id BIGINT NOT NULL REFERENCES businesses(id)
                ON DELETE CASCADE,
            filename TEXT NOT NULL UNIQUE,
            backup_data JSONB NOT NULL,
            size_bytes BIGINT NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS
        idx_business_data_backups_business_created
        ON ${BACKUP_TABLE} (business_id, created_at DESC)
    `);
}

// ========================================
// DATABASE STORAGE INFORMATION
// ========================================

async function getPostgresStorageInformation() {
    const result = await pool.query(`
        SELECT
            pg_database_size(current_database()) AS total_bytes,
            pg_size_pretty(
                pg_database_size(current_database())
            ) AS total_size
    `);

    return {
        database: "PostgreSQL",
        totalBytes: Number(result.rows[0].total_bytes),
        totalSize: result.rows[0].total_size,
        files: []
    };
}

// ========================================
// COLLECT BUSINESS DATA
// ========================================

async function getBusinessData(businessId) {
    const client = await pool.connect();

    try {
        await client.query(
            "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY"
        );

        const businessResult = await client.query(
            `SELECT
                id,
                business_name,
                business_type,
                email,
                phone,
                country,
                currency,
                address,
                registration_number,
                logo_url,
                created_at
             FROM businesses
             WHERE id = $1`,
            [businessId]
        );

        const business = businessResult.rows[0];

        if (!business) {
            throw new Error("Business not found.");
        }

        // Only safe, non-authentication user information is exported.
        const queries = [
            [
                "users",
                `SELECT
                    id, business_id, full_name, email,
                    phone, role, created_at
                 FROM users WHERE business_id = $1`
            ],
            [
                "business_categories",
                `SELECT * FROM business_categories
                 WHERE business_id = $1`
            ],
            [
                "products",
                `SELECT * FROM products WHERE business_id = $1`
            ],
            [
                "customers",
                `SELECT * FROM customers WHERE business_id = $1`
            ],
            [
                "suppliers",
                `SELECT * FROM suppliers WHERE business_id = $1`
            ],
            [
                "purchases",
                `SELECT * FROM purchases WHERE business_id = $1`
            ],
            [
                "purchase_items",
                `SELECT pi.*
                 FROM purchase_items pi
                 INNER JOIN purchases p ON p.id = pi.purchase_id
                 WHERE p.business_id = $1`
            ],
            [
                "supplier_payments",
                `SELECT * FROM supplier_payments
                 WHERE business_id = $1`
            ],
            [
                "supplier_month_closures",
                `SELECT * FROM supplier_month_closures
                 WHERE business_id = $1`
            ],
            [
                "stock_movements",
                `SELECT * FROM stock_movements
                 WHERE business_id = $1`
            ],
            [
                "sales",
                `SELECT * FROM sales WHERE business_id = $1`
            ],
            [
                "sale_items",
                `SELECT si.*
                 FROM sale_items si
                 INNER JOIN sales s ON s.id = si.sale_id
                 WHERE s.business_id = $1`
            ],
            [
                "sale_payments",
                `SELECT * FROM sale_payments
                 WHERE business_id = $1`
            ],
            [
                "debtor_transactions",
                `SELECT * FROM debtor_transactions
                 WHERE business_id = $1`
            ],
            [
                "debtor_transaction_items",
                `SELECT dti.*
                 FROM debtor_transaction_items dti
                 INNER JOIN debtor_transactions dt
                    ON dt.id = dti.transaction_id
                 WHERE dt.business_id = $1`
            ],
            [
                "debtor_payments",
                `SELECT * FROM debtor_payments
                 WHERE business_id = $1`
            ],
            [
                "debtor_payment_allocations",
                `SELECT * FROM debtor_payment_allocations
                 WHERE business_id = $1`
            ],
            [
                "debtor_daily_notebooks",
                `SELECT * FROM debtor_daily_notebooks
                 WHERE business_id = $1`
            ],
            [
                "debtor_monthly_notebooks",
                `SELECT * FROM debtor_monthly_notebooks
                 WHERE business_id = $1`
            ],
            [
                "support_messages",
                `SELECT * FROM support_messages
                 WHERE business_id = $1`
            ]
        ];

        const data = {};

        for (const [name, sql] of queries) {
            // Check table availability instead of failing the entire
            // export when an optional module table is not installed.
            const tableCheck = await client.query(
                "SELECT to_regclass($1) IS NOT NULL AS available",
                [`public.${name}`]
            );

            if (!tableCheck.rows[0].available) {
                data[name] = [];
                continue;
            }

            const result = await client.query(sql, [businessId]);
            data[name] = result.rows;
        }

        await client.query("COMMIT");

        return {
            format: "WIN Business Suite business data",
            formatVersion: 1,
            exportedAt: new Date().toISOString(),
            businessId,
            business,
            data
        };
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        client.release();
    }
}

// ========================================
// PDF REPORT GENERATOR
// ========================================

function createPdfBuffer(exportData) {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({
                size: "A4",
                margin: 45,
                bufferPages: true,
                info: {
                    Title: "WIN Business Suite - Business Records",
                    Author: "WIN Business Suite",
                    Subject: "Business data export"
                }
            });

            const chunks = [];

            doc.on("data", chunk => chunks.push(chunk));
            doc.on("error", reject);
            doc.on("end", () => resolve(Buffer.concat(chunks)));

            const business = exportData.business;
            const data = exportData.data;
            const currency = business.currency || "KES";

            function heading(title) {
                if (doc.y > 720) doc.addPage();

                doc.moveDown(0.8);
                doc.font("Helvetica-Bold")
                    .fontSize(14)
                    .fillColor("#111111")
                    .text(title);

                doc.moveDown(0.3);

                doc.moveTo(45, doc.y)
                    .lineTo(550, doc.y)
                    .strokeColor("#cccccc")
                    .stroke();

                doc.moveDown(0.5);
            }

            function field(label, value) {
                if (doc.y > 745) doc.addPage();

                doc.font("Helvetica-Bold")
                    .fontSize(9)
                    .fillColor("#333333")
                    .text(`${label}: `, {
                        continued: true
                    });

                doc.font("Helvetica")
                    .text(safeText(value), {
                        width: 500
                    });
            }

            function records(title, rows) {
                heading(`${title} (${rows.length})`);

                if (!rows.length) {
                    doc.font("Helvetica")
                        .fontSize(9)
                        .fillColor("#666666")
                        .text("No records available.");

                    return;
                }

                rows.forEach((row, index) => {
                    if (doc.y > 690) doc.addPage();

                    doc.font("Helvetica-Bold")
                        .fontSize(9)
                        .fillColor("#222222")
                        .text(`Record ${index + 1}`);

                    const entries = Object.entries(row);

                    entries.forEach(([key, value]) => {
                        // Avoid displaying credentials or sensitive tokens.
                        if (
                            /password|token|secret|session|otp|confirmation_code/i
                                .test(key)
                        ) {
                            return;
                        }

                        doc.font("Helvetica")
                            .fontSize(8)
                            .fillColor("#444444")
                            .text(`${key}: ${safeText(value)}`, {
                                width: 500
                            });
                    });

                    doc.moveDown(0.5);
                });
            }

            // COVER AND BUSINESS INFORMATION
            doc.font("Helvetica-Bold")
                .fontSize(25)
                .fillColor("#111111")
                .text("WIN BUSINESS SUITE");

            doc.moveDown(0.3);

            doc.font("Helvetica")
                .fontSize(15)
                .fillColor("#555555")
                .text("Business Records Report");

            doc.moveDown(1.5);

            heading("BUSINESS INFORMATION");

            field("Business name", business.business_name);
            field("Business type", business.business_type);
            field("Email", business.email);
            field("Phone", business.phone);
            field("Country", business.country);
            field("Currency", currency);
            field("Address", business.address);
            field("Registration number", business.registration_number);
            field("Business created", business.created_at);

            doc.moveDown(1);

            field("Report generated", exportData.exportedAt);

            // OVERVIEW
            heading("BUSINESS DATA OVERVIEW");

            const overview = [
                ["Products", data.products.length],
                ["Categories", data.business_categories.length],
                ["Customers", data.customers.length],
                ["Suppliers", data.suppliers.length],
                ["Sales transactions", data.sales.length],
                ["Debtor transactions", data.debtor_transactions.length],
                ["Purchases", data.purchases.length],
                ["Stock movements", data.stock_movements.length],
                ["Supplier payments", data.supplier_payments.length],
                ["Debtor payments", data.debtor_payments.length]
            ];

            overview.forEach(([label, value]) => {
                field(label, value);
            });

            // INVENTORY
            records("INVENTORY - PRODUCTS", data.products);
            records("INVENTORY - CATEGORIES", data.business_categories);
            records("INVENTORY - STOCK MOVEMENTS", data.stock_movements);

            // SALES
            records("SALES - TRANSACTIONS", data.sales);
            records("SALES - ITEMS", data.sale_items);
            records("SALES - PAYMENTS", data.sale_payments);

            // DEBTORS
            records("DEBTORS - TRANSACTIONS", data.debtor_transactions);
            records("DEBTORS - TRANSACTION ITEMS", data.debtor_transaction_items);
            records("DEBTORS - PAYMENTS", data.debtor_payments);
            records("DEBTORS - PAYMENT ALLOCATIONS", data.debtor_payment_allocations);
            records("DEBTORS - DAILY NOTEBOOKS", data.debtor_daily_notebooks);
            records("DEBTORS - MONTHLY NOTEBOOKS", data.debtor_monthly_notebooks);

            // PURCHASES AND SUPPLIERS
            records("PURCHASES", data.purchases);
            records("PURCHASE ITEMS", data.purchase_items);
            records("SUPPLIERS", data.suppliers);
            records("SUPPLIER PAYMENTS", data.supplier_payments);
            records("SUPPLIER MONTH CLOSURES", data.supplier_month_closures);

            // CUSTOMERS AND USERS
            records("CUSTOMERS", data.customers);
            records("BUSINESS USERS", data.users);

            // SUPPORT
            records("SUPPORT MESSAGES", data.support_messages);

            // FOOTERS
            const range = doc.bufferedPageRange();

            for (let i = range.start; i < range.start + range.count; i++) {
                doc.switchToPage(i);

                doc.font("Helvetica")
                    .fontSize(8)
                    .fillColor("#888888")
                    .text(
                        `WIN Business Suite | Page ${i + 1} of ${range.count}`,
                        45,
                        775,
                        {
                            width: 500,
                            align: "center",
                            lineBreak: false
                        }
                    );
            }

            doc.end();
        } catch (error) {
            reject(error);
        }
    });
}

// ========================================
// SERVER AND DATABASE STATUS
// ========================================

router.get("/status", async (req, res) => {
    try {
        await pool.query("SELECT 1 AS connected");

        return res.json({
            success: true,
            status: "connected",
            server: "online",
            database: "connected",
            databaseType: "PostgreSQL",
            checkedAt: new Date().toISOString()
        });
    } catch (error) {
        console.error("Data management status error:", error);

        return res.status(503).json({
            success: false,
            status: "unavailable",
            server: "online",
            database: "unavailable",
            message: "The database connection could not be verified."
        });
    }
});

// ========================================
// DATABASE STORAGE INFORMATION
// ========================================

router.get("/storage", async (req, res) => {
    try {
        const storage = await getPostgresStorageInformation();

        return res.json({
            success: true,
            storage
        });
    } catch (error) {
        console.error("Storage information error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not read database storage information."
        });
    }
});

// ========================================
// EXPORT BUSINESS DATA AS PDF
// ========================================

router.get(
    "/export",
    requireBusinessOwner,
    async (req, res) => {
        try {
            const businessId = getBusinessId(req);
            const exportData = await getBusinessData(businessId);
            const pdfBuffer = await createPdfBuffer(exportData);

            const filename =
                `WIN-Business-Report-${businessId}-${Date.now()}.pdf`;

            res.setHeader("Content-Type", "application/pdf");
            res.setHeader(
                "Content-Disposition",
                `attachment; filename="${filename}"`
            );
            res.setHeader("Content-Length", pdfBuffer.length);

            return res.end(pdfBuffer);
        } catch (error) {
            console.error("Business PDF export error:", error);

            if (!res.headersSent) {
                return res.status(500).json({
                    success: false,
                    message: "Could not generate the business PDF report."
                });
            }
        }
    }
);

// ========================================
// CREATE BUSINESS BACKUP
// ========================================

router.post(
    "/backups",
    requireBusinessOwner,
    async (req, res) => {
        try {
            await ensureBackupTable();

            const businessId = getBusinessId(req);
            const backupData = await getBusinessData(businessId);

            const filename =
                `business-${businessId}-backup-${Date.now()}.json`;

            const backupJson = JSON.stringify(backupData);
            const sizeBytes = Buffer.byteLength(backupJson, "utf8");

            const result = await pool.query(
                `INSERT INTO ${BACKUP_TABLE}
                    (business_id, filename, backup_data, size_bytes)
                 VALUES ($1, $2, $3::jsonb, $4)
                 RETURNING id, filename, created_at, size_bytes`,
                [businessId, filename, backupJson, sizeBytes]
            );

            const backup = result.rows[0];

            return res.status(201).json({
                success: true,
                message: "Business backup created successfully.",
                backup: {
                    id: backup.id,
                    filename: backup.filename,
                    createdAt: backup.created_at,
                    size: formatBytes(Number(backup.size_bytes)),
                    sizeBytes: Number(backup.size_bytes)
                }
            });
        } catch (error) {
            console.error("Business backup creation error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not create a business backup.",
                error: process.env.NODE_ENV === "development"
                    ? error.message
                    : undefined
            });
        }
    }
);

// ========================================
// LIST BUSINESS BACKUPS
// ========================================

router.get(
    "/backups",
    requireBusinessOwner,
    async (req, res) => {
        try {
            await ensureBackupTable();

            const businessId = getBusinessId(req);

            const result = await pool.query(
                `SELECT
                    id,
                    filename,
                    created_at,
                    size_bytes
                 FROM ${BACKUP_TABLE}
                 WHERE business_id = $1
                 ORDER BY created_at DESC`,
                [businessId]
            );

            const backups = result.rows.map(row => ({
                id: row.id,
                filename: row.filename,
                createdAt: row.created_at,
                size: formatBytes(Number(row.size_bytes)),
                sizeBytes: Number(row.size_bytes)
            }));

            return res.json({
                success: true,
                backups
            });
        } catch (error) {
            console.error("Business backup list error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not load business backups.",
                error: process.env.NODE_ENV === "development"
                    ? error.message
                    : undefined
            });
        }
    }
);

module.exports = router;
