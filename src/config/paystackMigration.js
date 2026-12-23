
"use strict";

const pool = require("./postgresDatabase");

async function migratePaystack() {
    await pool.ready;

    await pool.query(`
        CREATE TABLE IF NOT EXISTS paystack_transactions (
            id BIGSERIAL PRIMARY KEY,
            business_id BIGINT NOT NULL,
            user_id BIGINT NOT NULL,
            billing_cycle VARCHAR(20) NOT NULL,
            amount INTEGER NOT NULL,
            currency VARCHAR(3) NOT NULL DEFAULT 'KES',
            reference VARCHAR(100) NOT NULL UNIQUE,
            access_code VARCHAR(100),
            authorization_url TEXT,
            status VARCHAR(20) NOT NULL DEFAULT 'pending',
            gateway_response TEXT,
            paid_at TIMESTAMP WITHOUT TIME ZONE,
            created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS
        idx_paystack_transactions_business
        ON paystack_transactions (business_id);
    `);

    console.log("Paystack transaction migration completed.");
}

module.exports = migratePaystack;
