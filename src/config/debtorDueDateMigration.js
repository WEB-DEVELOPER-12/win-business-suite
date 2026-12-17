
"use strict";

const pool = require("./postgresDatabase");

async function migrateDebtorDueDate() {
    await pool.query(`
        ALTER TABLE debtor_transactions
        ADD COLUMN IF NOT EXISTS discount_amount
        NUMERIC(14, 2) NOT NULL DEFAULT 0
    `);

    await pool.query(`
        ALTER TABLE debtor_transactions
        ADD COLUMN IF NOT EXISTS due_date DATE
    `);

    console.log(
        "Debtor transaction discount and due date migration completed."
    );
}

module.exports = migrateDebtorDueDate;
