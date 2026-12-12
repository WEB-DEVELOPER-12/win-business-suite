"use strict";

const pool = require("../config/postgresDatabase");
const requireAuth = require("./requireAuth");

const VIEW_ONLY_MESSAGE =
    "You're in view-only mode. Upgrade to start recording new entries.";

function handleExpiredSubscription(req, res, next) {
    const readOnlyMethods = ["GET", "HEAD", "OPTIONS"];

    if (readOnlyMethods.includes(req.method.toUpperCase())) {
        req.subscriptionViewOnly = true;
        return next();
    }

    return res.status(403).json({
        success: false,
        code: "SUBSCRIPTION_EXPIRED",
        view_only: true,
        message: VIEW_ONLY_MESSAGE
    });
}

function requireSubscription(req, res, next) {
    return requireAuth(req, res, async () => {
        const businessId = req.session?.user?.business_id;

        if (!businessId) {
            return res.status(401).json({
                success: false,
                message: "Please log in to continue."
            });
        }

        try {
            const result = await pool.query(
                `SELECT
                    status,
                    trial_ends_at,
                    current_period_end,
                    COALESCE(
                        trial_ends_at > CURRENT_TIMESTAMP,
                        FALSE
                    ) AS trial_valid,
                    COALESCE(
                        current_period_end > CURRENT_TIMESTAMP,
                        FALSE
                    ) AS subscription_valid
                 FROM subscriptions
                 WHERE business_id = $1
                 LIMIT 1`,
                [businessId]
            );

            const subscription = result.rows[0];

            if (!subscription) {
                return res.status(403).json({
                    success: false,
                    code: "SUBSCRIPTION_REQUIRED",
                    message: "Please start your free trial to access this feature."
                });
            }

            // Founder accounts retain lifetime access.
            if (subscription.status === "founder") {
                return next();
            }

            // Active trial.
            if (subscription.status === "trial") {
                if (subscription.trial_valid) {
                    return next();
                }

                return handleExpiredSubscription(req, res, next);
            }

            // Active paid subscription.
            if (subscription.status === "active") {
                if (subscription.subscription_valid) {
                    return next();
                }

                return handleExpiredSubscription(req, res, next);
            }

            // Pending, cancelled or otherwise inactive subscriptions.
            return res.status(403).json({
                success: false,
                code: "SUBSCRIPTION_REQUIRED",
                message: "Start your free trial or upgrade to access this feature."
            });

        } catch (error) {
            console.error(
                "Subscription authorization error:",
                error.message
            );

            return res.status(500).json({
                success: false,
                message: "Could not verify your subscription."
            });
        }
    });
}

module.exports = requireSubscription;