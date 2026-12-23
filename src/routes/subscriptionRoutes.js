
"use strict";

const express = require("express");
const crypto = require("crypto");
const pool = require("../config/postgresDatabase");
const requireAuth = require("../middleware/requireAuth");

const {
    initializeTransaction,
    verifyTransaction
} = require("../services/paystackService");

const router = express.Router();

router.use(requireAuth);

const PLANS = {
    monthly: 1000,
    annual: 10000
};


// GET CURRENT BUSINESS SUBSCRIPTION
router.get("/", async (req, res) => {
    const businessId = req.session.user.business_id;

    try {
        const result = await pool.query(
            `SELECT
                business_id,
                plan_name,
                status,
                trial_started_at,
                trial_ends_at,
                current_period_start,
                current_period_end,

                CASE
                    WHEN status = 'trial'
                         AND (
                            trial_ends_at IS NULL
                            OR trial_ends_at <= CURRENT_TIMESTAMP
                         )
                    THEN 'expired'

                    WHEN status = 'active'
                         AND (
                            current_period_end IS NULL
                            OR current_period_end <= CURRENT_TIMESTAMP
                         )
                    THEN 'expired'

                    ELSE status
                END AS current_status,

                CASE
                    WHEN status = 'trial'
                         AND trial_ends_at IS NOT NULL
                    THEN GREATEST(
                        0,
                        FLOOR(EXTRACT(EPOCH FROM (
                            trial_ends_at - CURRENT_TIMESTAMP
                        )))::integer
                    )

                    WHEN status = 'active'
                         AND current_period_end IS NOT NULL
                    THEN GREATEST(
                        0,
                        FLOOR(EXTRACT(EPOCH FROM (
                            current_period_end - CURRENT_TIMESTAMP
                        )))::integer
                    )

                    ELSE 0
                END AS remaining_seconds

             FROM subscriptions
             WHERE business_id = $1
             LIMIT 1`,
            [businessId]
        );

        const subscription = result.rows[0];

        if (!subscription) {
            return res.status(404).json({
                success: false,
                message: "No subscription record was found for this business."
            });
        }

        const currentStatus = subscription.current_status;

        return res.json({
            success: true,
            subscription: {
                business_id: subscription.business_id,
                plan_name: subscription.plan_name,
                status: currentStatus,
                is_view_only: currentStatus === "expired",
                trial_started_at: subscription.trial_started_at,
                trial_ends_at: subscription.trial_ends_at,
                current_period_start: subscription.current_period_start,
                current_period_end: subscription.current_period_end,
                remaining_seconds: Number(subscription.remaining_seconds)
            }
        });

    } catch (error) {
        console.error("Subscription lookup error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not load subscription information."
        });
    }
});


// START THE 7-DAY FREE TRIAL
router.post("/start-trial", async (req, res) => {
    const businessId = req.session.user.business_id;

    try {
        const result = await pool.query(
            `UPDATE subscriptions
             SET
                status = 'trial',
                trial_started_at = CURRENT_TIMESTAMP,
                trial_ends_at = CURRENT_TIMESTAMP + INTERVAL '7 days'
             WHERE business_id = $1
               AND status = 'pending'
               AND trial_started_at IS NULL
               AND trial_ends_at IS NULL
             RETURNING business_id`,
            [businessId]
        );

        if (result.rowCount === 0) {
            const lookup = await pool.query(
                `SELECT status, trial_started_at, trial_ends_at
                 FROM subscriptions
                 WHERE business_id = $1`,
                [businessId]
            );

            const subscription = lookup.rows[0];

            if (!subscription) {
                return res.status(404).json({
                    success: false,
                    message: "No subscription record was found."
                });
            }

            return res.status(409).json({
                success: false,
                message: "Your trial cannot be started again.",
                subscription
            });
        }

        return res.json({
            success: true,
            message: "Your 7-day WIN Pro free trial has started.",
            trial_duration_days: 7
        });

    } catch (error) {
        console.error("Trial activation error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not start your free trial."
        });
    }
});


// INITIALIZE PAYSTACK CHECKOUT
router.post("/paystack/initialize", async (req, res) => {
    const businessId = req.session.user.business_id;
    const userId = req.session.user.id;
    const billingCycle = String(
        req.body?.billing_cycle || ""
    ).trim();

    if (!PLANS[billingCycle]) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid billing cycle."
        });
    }

    const amount = PLANS[billingCycle];
    const reference = `WIN-${Date.now()}-${crypto.randomUUID()}`;

    let stage = "request validation";

    try {
        stage = "customer lookup";

        const userResult = await pool.query(
            `SELECT email
             FROM users
             WHERE id = $1
             LIMIT 1`,
            [userId]
        );

        const email = String(
            userResult.rows[0]?.email || ""
        ).trim();

        if (
            !email ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid account email is required for payment."
            });
        }

        stage = "callback URL validation";

        const configuredAppUrl = process.env.APP_URL;

        if (!configuredAppUrl) {
            throw new Error("APP_URL is not configured.");
        }

        let appUrl;

        try {
            appUrl = new URL(configuredAppUrl);
        } catch {
            throw new Error("APP_URL is not a valid URL.");
        }

        if (appUrl.protocol !== "https:") {
            throw new Error("APP_URL must use HTTPS.");
        }

        const callbackUrl = new URL(
            "/subscription.html?payment=paystack",
            appUrl.origin
        ).toString();

        stage = "Paystack initialization";

        const payment = await initializeTransaction({
            email,
            amount,
            reference,
            callbackUrl,
            metadata: {
                business_id: String(businessId),
                user_id: String(userId),
                billing_cycle: billingCycle,
                plan_name: "WIN Pro"
            }
        });

        if (
            !payment ||
            payment.status !== true ||
            !payment.data ||
            typeof payment.data !== "object"
        ) {
            throw new Error(
                "Paystack did not return a valid initialization response."
            );
        }

        const authorizationUrl = payment.data.authorization_url;
        const accessCode = payment.data.access_code;

        if (
            typeof authorizationUrl !== "string" ||
            !authorizationUrl.startsWith("https://")
        ) {
            throw new Error(
                "Paystack did not return a valid secure checkout URL."
            );
        }

        const checkoutUrl = new URL(authorizationUrl);

        if (checkoutUrl.hostname !== "checkout.paystack.com") {
            throw new Error(
                "Paystack returned an unexpected checkout domain."
            );
        }

        stage = "transaction database save";

        await pool.query(
            `INSERT INTO paystack_transactions (
                business_id,
                user_id,
                billing_cycle,
                amount,
                currency,
                reference,
                access_code,
                authorization_url,
                status
            )
            VALUES ($1, $2, $3, $4, 'KES', $5, $6, $7, 'pending')`,
            [
                businessId,
                userId,
                billingCycle,
                amount,
                reference,
                accessCode || null,
                authorizationUrl
            ]
        );

        console.info(
            "Paystack initialization successful:",
            {
                businessId,
                billingCycle,
                reference
            }
        );

        return res.status(201).json({
            success: true,
            message: "Payment initialized successfully.",
            reference,
            authorization_url: authorizationUrl,
            access_code: accessCode || null,
            amount,
            currency: "KES",
            billing_cycle: billingCycle
        });

    } catch (error) {
        console.error(
            "Paystack initialization failed:",
            {
                stage,
                businessId,
                billingCycle,
                error: error.message,
                paystackStatusCode: error.statusCode || null
            }
        );

        let message =
            "Could not initialize your payment. Please try again.";

        if (stage === "callback URL validation") {
            message =
                "The payment callback URL is not configured correctly.";

        } else if (stage === "Paystack initialization") {
            message = error.statusCode === 401
                ? "Paystack rejected the payment credentials. Please check the payment configuration."
                : "Paystack could not initialize your payment. Please check the payment configuration and try again.";

        } else if (stage === "transaction database save") {
            message =
                "Paystack created the payment request, but WIN could not save the transaction. Please contact support before retrying.";
        }

        return res.status(500).json({
            success: false,
            message
        });
    }
});


// VERIFY PAYSTACK PAYMENT AND ACTIVATE WIN PRO
router.post("/paystack/verify", async (req, res) => {
    const reference = String(
        req.body?.reference || ""
    ).trim();

    if (!reference || reference.length > 100) {
        return res.status(400).json({
            success: false,
            message: "A valid payment reference is required."
        });
    }

    try {
        const paymentResult = await pool.query(
            `SELECT *
             FROM paystack_transactions
             WHERE reference = $1
               AND business_id = $2
             LIMIT 1`,
            [reference, req.session.user.business_id]
        );

        const transaction = paymentResult.rows[0];

        if (!transaction) {
            return res.status(404).json({
                success: false,
                message: "Payment transaction could not be found."
            });
        }

        if (transaction.status === "success") {
            return res.json({
                success: true,
                message: "This payment has already been verified.",
                already_verified: true,
                reference
            });
        }

        if (transaction.status !== "pending") {
            return res.status(409).json({
                success: false,
                message: "This payment is no longer pending."
            });
        }

        const verification = await verifyTransaction(reference);

        if (
            !verification ||
            verification.status !== true ||
            !verification.data
        ) {
            return res.status(502).json({
                success: false,
                message: "Could not verify payment with Paystack."
            });
        }

        const verifiedPayment = verification.data;

        const expectedAmount = Number(transaction.amount) * 100;
        const actualAmount = Number(verifiedPayment.amount);

        const paymentIsValid =
            verifiedPayment.status === "success" &&
            verifiedPayment.reference === reference &&
            verifiedPayment.currency === "KES" &&
            actualAmount === expectedAmount;

        if (!paymentIsValid) {
            if (verifiedPayment.status === "failed") {
                await pool.query(
                    `UPDATE paystack_transactions
                     SET
                        status = 'failed',
                        gateway_response = $1,
                        updated_at = CURRENT_TIMESTAMP
                     WHERE reference = $2
                       AND business_id = $3
                       AND status = 'pending'`,
                    [
                        String(
                            verifiedPayment.gateway_response ||
                            "Payment failed"
                        ),
                        reference,
                        req.session.user.business_id
                    ]
                );
            }

            return res.status(400).json({
                success: false,
                message: verifiedPayment.status === "success"
                    ? "Payment details did not match the expected amount or currency."
                    : "Payment has not been completed successfully."
            });
        }

        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const lockedResult = await client.query(
                `SELECT *
                 FROM paystack_transactions
                 WHERE reference = $1
                   AND business_id = $2
                 FOR UPDATE`,
                [reference, req.session.user.business_id]
            );

            const lockedTransaction = lockedResult.rows[0];

            if (!lockedTransaction) {
                await client.query("ROLLBACK");

                return res.status(404).json({
                    success: false,
                    message: "Payment transaction could not be found."
                });
            }

            if (lockedTransaction.status === "success") {
                await client.query("COMMIT");

                return res.json({
                    success: true,
                    message: "This payment has already been verified.",
                    already_verified: true,
                    reference
                });
            }

            if (lockedTransaction.status !== "pending") {
                await client.query("ROLLBACK");

                return res.status(409).json({
                    success: false,
                    message: "This payment is no longer pending."
                });
            }

            const subscriptionResult = await client.query(
                `UPDATE subscriptions
                 SET
                    plan_name = 'WIN Pro',
                    status = 'active',
                    billing_cycle = $1,
                    activation_type = 'paystack',

                    current_period_start = CASE
                        WHEN status = 'active'
                             AND current_period_end > CURRENT_TIMESTAMP
                        THEN current_period_start
                        ELSE CURRENT_TIMESTAMP
                    END,

                    current_period_end =
                        GREATEST(
                            COALESCE(
                                current_period_end,
                                CURRENT_TIMESTAMP
                            ),
                            CURRENT_TIMESTAMP
                        )
                        + CASE
                            WHEN $1 = 'annual'
                            THEN INTERVAL '1 year'
                            ELSE INTERVAL '1 month'
                          END,

                    updated_at = CURRENT_TIMESTAMP

                 WHERE business_id = $2
                 RETURNING
                    business_id,
                    plan_name,
                    status,
                    billing_cycle,
                    current_period_start,
                    current_period_end`,
                [
                    lockedTransaction.billing_cycle,
                    lockedTransaction.business_id
                ]
            );

            if (subscriptionResult.rowCount === 0) {
                throw new Error(
                    "Subscription record was not found."
                );
            }

            await client.query(
                `UPDATE paystack_transactions
                 SET
                    status = 'success',
                    gateway_response = $1,
                    paid_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                 WHERE reference = $2`,
                [
                    String(
                        verifiedPayment.gateway_response ||
                        "Successful"
                    ),
                    reference
                ]
            );

            await client.query("COMMIT");

            return res.json({
                success: true,
                message:
                    "Payment verified. Your WIN Pro subscription is now active.",
                reference,
                subscription: subscriptionResult.rows[0]
            });

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;

        } finally {
            client.release();
        }

    } catch (error) {
        console.error(
            "Paystack verification error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message:
                "Could not verify and activate your subscription."
        });
    }
});


// LOAD COMPLETE UPGRADE REQUEST DETAILS
async function returnUpgradeRequest(
    res,
    requestId,
    businessId,
    alreadyExists
) {
    try {
        const result = await pool.query(
            `SELECT
                sp.id AS request_id,
                sp.business_id,
                sp.user_id,
                sp.plan_name,
                sp.billing_cycle,
                sp.amount,
                sp.currency,
                sp.status AS payment_status,
                sp.submitted_at,
                u.full_name AS customer_name,
                u.email AS customer_email,
                b.business_name,
                b.business_type,
                b.email AS business_email,
                b.phone AS business_phone,
                b.country AS business_country

             FROM subscription_payments sp

             INNER JOIN users u
                ON sp.user_id = u.id

             INNER JOIN businesses b
                ON sp.business_id = b.id

             WHERE sp.id = $1
               AND sp.business_id = $2`,
            [requestId, businessId]
        );

        const request = result.rows[0];

        if (!request) {
            return res.status(404).json({
                success: false,
                message: "Upgrade request details could not be found."
            });
        }

        const billingLabel =
            request.billing_cycle === "annual"
                ? "Yearly"
                : "Monthly";

        const whatsappMessage = [
            "Hello WIN Business Suite team.",
            "",
            "I would like to upgrade my business subscription to WIN Pro.",
            "",
            `Business: ${request.business_name}`,
            `Customer: ${request.customer_name}`,
            `Plan: ${request.plan_name}`,
            `Billing: ${billingLabel}`,
            `Amount: ${request.currency} ${Number(
                request.amount
            ).toLocaleString("en-KE")}`,
            `Request Reference: ${request.request_id}`,
            "",
            "Please guide me through the upgrade process."
        ].join("\n");

        const whatsappUrl =
            `https://wa.me/254788819909?text=${encodeURIComponent(
                whatsappMessage
            )}`;

        return res.status(alreadyExists ? 200 : 201).json({
            success: true,
            already_exists: alreadyExists,
            message: alreadyExists
                ? "Your existing upgrade request is ready to continue on WhatsApp."
                : "Your upgrade request has been saved. Continue on WhatsApp.",
            request,
            whatsapp_url: whatsappUrl
        });

    } catch (error) {
        console.error(
            "Upgrade request details error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message:
                "The request was saved, but its details could not be loaded."
        });
    }
}


// CREATE OR REUSE WIN PRO UPGRADE REQUEST
router.post("/request", async (req, res) => {
    const businessId = req.session.user.business_id;
    const userId = req.session.user.id;
    const billingCycle = req.body.billing_cycle;

    if (!PLANS[billingCycle]) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid billing cycle."
        });
    }

    const amount = PLANS[billingCycle];
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        await client.query(
            "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))",
            [String(businessId), billingCycle]
        );

        const existingResult = await client.query(
            `SELECT id
             FROM subscription_payments
             WHERE business_id = $1
               AND billing_cycle = $2
               AND status = 'pending'
             ORDER BY id DESC
             LIMIT 1`,
            [businessId, billingCycle]
        );

        if (existingResult.rows.length > 0) {
            const existingRequestId = existingResult.rows[0].id;

            await client.query("COMMIT");
            client.release();

            return returnUpgradeRequest(
                res,
                existingRequestId,
                businessId,
                true
            );
        }

        const insertResult = await client.query(
            `INSERT INTO subscription_payments (
                business_id,
                user_id,
                plan_name,
                billing_cycle,
                amount,
                currency,
                status
            )
            VALUES (
                $1, $2, 'WIN Pro', $3, $4, 'KES', 'pending'
            )
            RETURNING id`,
            [businessId, userId, billingCycle, amount]
        );

        const requestId = insertResult.rows[0].id;

        await client.query("COMMIT");
        client.release();

        return returnUpgradeRequest(
            res,
            requestId,
            businessId,
            false
        );

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error(
                "Upgrade request rollback error:",
                rollbackError.message
            );
        }

        client.release();

        console.error(
            "Upgrade request creation error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Could not save your upgrade request."
        });
    }
});


// SAVE A SUPPORT MESSAGE
router.post("/support", async (req, res) => {
    const businessId = req.session.user.business_id;
    const userId = req.session.user.id;

    const subject = String(req.body.subject || "").trim();
    const message = String(req.body.message || "").trim();

    if (!subject || !message) {
        return res.status(400).json({
            success: false,
            message: "Please provide both a subject and a message."
        });
    }

    if (subject.length > 150 || message.length > 5000) {
        return res.status(400).json({
            success: false,
            message: "Your subject or message is too long."
        });
    }

    try {
        const result = await pool.query(
            `INSERT INTO support_messages (
                business_id,
                user_id,
                subject,
                message,
                status
            )
            VALUES ($1, $2, $3, $4, 'open')
            RETURNING id`,
            [businessId, userId, subject, message]
        );

        return res.status(201).json({
            success: true,
            message: "Your support message has been received.",
            message_id: result.rows[0].id
        });

    } catch (error) {
        console.error(
            "Support message error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Could not send your support message."
        });
    }
});

module.exports = router;
