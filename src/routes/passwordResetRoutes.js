
"use strict";

const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const pool = require("../config/postgresDatabase");

const {
    createEmailToken,
    consumeEmailToken
} = require("../services/emailTokenService");

const { sendEmail } = require("../services/emailService");
const { checkLimit } = require("../services/emailRateLimitService");

const router = express.Router();

const RESET_EXPIRY_MINUTES = 10;
const MAX_PASSWORD_LENGTH = 128;
const MAX_INCORRECT_ATTEMPTS = 10;

async function get(sql, params = []) {
    const result = await pool.query(sql, params);
    return result.rows[0] || null;
}

async function run(sql, params = []) {
    const result = await pool.query(sql, params);

    return {
        changes: result.rowCount,
        rows: result.rows
    };
}

async function recordSecurityEvent(userId, email, eventType, req) {
    try {
        await pool.query(
            `INSERT INTO email_security_events (
                user_id, email, event_type, ip_address, user_agent
            ) VALUES ($1, $2, $3, $4, $5)`,
            [
                userId || null,
                email || null,
                eventType,
                req.ip || null,
                req.get("user-agent") || null
            ]
        );
    } catch (error) {
        console.error("Security event log failed:", error.message);
    }
}

async function checkRequestLimit(identifier, action, settings) {
    return checkLimit({
        identifier,
        action,
        ...settings
    });
}

function getSecret() {
    const secret = process.env.EMAIL_VERIFICATION_SECRET;

    if (!secret || secret.length < 32) {
        throw new Error(
            "EMAIL_VERIFICATION_SECRET must contain at least 32 characters."
        );
    }

    return secret;
}

function hashResetCode(userId, code) {
    return crypto
        .createHmac("sha256", getSecret())
        .update(`${userId}:${code}`)
        .digest("hex");
}

function safeCompareHashes(first, second) {
    if (
        typeof first !== "string" ||
        typeof second !== "string" ||
        !/^[a-f0-9]{64}$/i.test(first) ||
        !/^[a-f0-9]{64}$/i.test(second)
    ) {
        return false;
    }

    const firstBuffer = Buffer.from(first, "hex");
    const secondBuffer = Buffer.from(second, "hex");

    return (
        firstBuffer.length === secondBuffer.length &&
        crypto.timingSafeEqual(firstBuffer, secondBuffer)
    );
}

function escapeHtml(value) {
    const replacements = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    };

    return String(value || "").replace(
        /[&<>"']/g,
        character => replacements[character]
    );
}

async function logEmailDelivery(
    user,
    type,
    subject,
    status,
    messageId = null,
    errorMessage = null
) {
    await run(
        `INSERT INTO email_delivery_logs (
            user_id,
            recipient_email,
            email_type,
            subject,
            status,
            provider_message_id,
            error_message
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
            user.id,
            user.email,
            type,
            subject,
            status,
            messageId,
            errorMessage
                ? String(errorMessage).slice(0, 500)
                : null
        ]
    );
}

// SEND SIX-DIGIT PASSWORD RESET CODE
async function sendPasswordResetCodeEmail(user, code) {
    const subject = "Your WIN Business Suite password reset code";
    const safeName = escapeHtml(user.full_name || "there");

    const text = [
        `Hello ${user.full_name || "there"},`,
        "",
        "A password reset was requested for your WIN Business Suite account.",
        "",
        `Your password reset code is: ${code}`,
        "",
        "Enter this six-digit code on the password reset page.",
        "The code expires in 10 minutes and can only be used once.",
        "A maximum of 10 incorrect attempts within 20 minutes is allowed.",
        "",
        "If you did not request this, ignore this email. Your password will not change.",
        "",
        "WIN Business Suite Team",
        "Bori Technologies Group"
    ].join("\n");

    const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Your password reset code</title>
        </head>
        <body style="margin:0;padding:30px 12px;background:#f3f6fb;font-family:Arial,sans-serif;color:#17233c;">
            <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e4eaf2;">
                <div style="background:#101d3a;padding:30px;text-align:center;">
                    <h1 style="margin:0;color:#ffffff;font-size:27px;">
                        WIN <span style="color:#25c4e8;">Business Suite</span>
                    </h1>
                    <p style="margin:10px 0 0;color:#d8e5f7;font-size:13px;">
                        Manage Everything. Grow Smarter.
                    </p>
                </div>

                <div style="padding:32px 28px;">
                    <h2 style="margin-top:0;color:#101d3a;">
                        Reset your password
                    </h2>

                    <p>Hello ${safeName},</p>

                    <p>
                        We received a request to reset your WIN Business Suite
                        account password. Enter this code on the password
                        reset page:
                    </p>

                    <div style="text-align:center;margin:30px 0;padding:22px;background:#f3f6fb;border-radius:10px;">
                        <span style="font-size:34px;font-weight:bold;letter-spacing:9px;color:#101d3a;">
                            ${code}
                        </span>
                    </div>

                    <p style="font-size:13px;color:#58677e;">
                        This code expires in <strong>10 minutes</strong>
                        and can only be used once.
                    </p>

                    <p style="font-size:13px;color:#58677e;">
                        A maximum of <strong>10 incorrect attempts within
                        20 minutes</strong> is allowed.
                    </p>

                    <p style="font-size:13px;color:#58677e;">
                        If you did not request this, ignore this email.
                        Your password will not change.
                    </p>
                </div>

                <div style="background:#f3f6fb;padding:20px;text-align:center;color:#68758a;font-size:12px;">
                    WIN Business Suite Team<br>
                    Bori Technologies Group
                </div>
            </div>
        </body>
        </html>
    `;

    const result = await sendEmail({
        to: user.email,
        subject,
        text,
        html
    });

    if (result.rejected && result.rejected.length > 0) {
        throw new Error("The email provider rejected the recipient.");
    }

    await logEmailDelivery(
        user,
        "password_reset",
        subject,
        "sent",
        result.messageId || null
    );
}

// PASSWORD CHANGED NOTIFICATION
async function sendPasswordChangedNotice(user) {
    const subject = "Your WIN Business Suite password was changed";

    const text = [
        `Hello ${user.full_name},`,
        "",
        "Your WIN Business Suite account password has been changed.",
        "If you made this change, no further action is needed.",
        "If you did not make this change, contact WIN Business Suite support immediately.",
        "",
        "For your security, never share your password or email confirmation codes.",
        "",
        "WIN Business Suite Team"
    ].join("\n");

    const safeName = escapeHtml(user.full_name || "there");

    const html = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Password changed</title>
        </head>
        <body style="margin:0;padding:30px 12px;background:#f3f6fb;font-family:Arial,sans-serif;color:#17233c;">
            <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e4eaf2;">
                <div style="background:#101d3a;padding:30px;text-align:center;">
                    <h1 style="margin:0;color:#ffffff;font-size:27px;">
                        WIN <span style="color:#25c4e8;">Business Suite</span>
                    </h1>
                    <p style="margin:10px 0 0;color:#d8e5f7;font-size:13px;">
                        Manage Everything. Grow Smarter.
                    </p>
                </div>

                <div style="padding:32px 28px;">
                    <h2 style="color:#101d3a;">Password changed</h2>
                    <p>Hello ${safeName},</p>
                    <p>Your WIN Business Suite account password has been changed.</p>
                    <p>If you made this change, no further action is needed.</p>
                    <p style="color:#a33b36;">
                        If you did not make this change, contact WIN Business
                        Suite support immediately.
                    </p>
                    <p>Never share your password or email confirmation codes.</p>
                </div>

                <div style="background:#f3f6fb;padding:20px;text-align:center;color:#68758a;font-size:12px;">
                    WIN Business Suite Team<br>
                    Bori Technologies Group
                </div>
            </div>
        </body>
        </html>
    `;

    const result = await sendEmail({
        to: user.email,
        subject,
        text,
        html
    });

    await logEmailDelivery(
        user,
        "password_changed",
        subject,
        "sent",
        result.messageId || null
    );
}

// REQUEST PASSWORD RESET CODE
router.post("/password-reset/request", async (req, res) => {
    const genericResponse = {
        success: true,
        message: "If a verified account exists for that email, a six-digit password reset code will be sent. The code expires in 10 minutes."
    };

    try {
        const ipResult = await checkRequestLimit(
            req.ip || "unknown",
            "password-reset-request:ip",
            {
                maxRequests: 5,
                windowMinutes: 15,
                blockMinutes: 30
            }
        );

        if (!ipResult.allowed) {
            res.set("Retry-After", String(ipResult.retryAfterSeconds));

            return res.status(429).json({
                success: false,
                message: "Too many reset requests. Please wait before trying again.",
                retryAfterSeconds: ipResult.retryAfterSeconds
            });
        }

        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.json(genericResponse);
        }

        const emailResult = await checkRequestLimit(
            email,
            "password-reset-request:email",
            {
                maxRequests: 3,
                windowMinutes: 15,
                blockMinutes: 30
            }
        );

        if (!emailResult.allowed) {
            res.set("Retry-After", String(emailResult.retryAfterSeconds));

            return res.status(429).json({
                success: false,
                message: "Too many reset requests. Please wait before trying again.",
                retryAfterSeconds: emailResult.retryAfterSeconds
            });
        }

        const user = await get(
            `SELECT id, full_name, email, email_verified
             FROM users
             WHERE email = $1`,
            [email]
        );

        // Do not reveal whether an email address has an account.
        if (!user || Number(user.email_verified) !== 1) {
            return res.json(genericResponse);
        }

        const code = crypto
            .randomInt(100000, 1000000)
            .toString();

        const codeHash = hashResetCode(user.id, code);

        // Invalidate previous unused password-reset codes.
        await run(
            `UPDATE email_tokens
             SET used_at = CURRENT_TIMESTAMP
             WHERE user_id = $1
               AND purpose = 'password_reset'
               AND used_at IS NULL`,
            [user.id]
        );

        // Store only the HMAC hash, never the actual six-digit code.
        await run(
            `INSERT INTO email_tokens (
                user_id,
                token_hash,
                purpose,
                expires_at
            )
            VALUES (
                $1,
                $2,
                'password_reset',
                CURRENT_TIMESTAMP + INTERVAL '10 minutes'
            )`,
            [user.id, codeHash]
        );

        try {
            await sendPasswordResetCodeEmail(user, code);

            await recordSecurityEvent(
                user.id,
                user.email,
                "password_reset_requested",
                req
            );
        } catch (emailError) {
            console.error(
                "Password reset email failed:",
                emailError.message
            );

            // Invalidate the code if email delivery failed.
            await run(
                `UPDATE email_tokens
                 SET used_at = CURRENT_TIMESTAMP
                 WHERE user_id = $1
                   AND token_hash = $2
                   AND purpose = 'password_reset'
                   AND used_at IS NULL`,
                [user.id, codeHash]
            );

            try {
                await logEmailDelivery(
                    user,
                    "password_reset",
                    "Your WIN Business Suite password reset code",
                    "failed",
                    null,
                    emailError.message
                );
            } catch (logError) {
                console.error(
                    "Password reset email log failed:",
                    logError.message
                );
            }
        }

        return res.json(genericResponse);

    } catch (error) {
        console.error(
            "Password reset request error:",
            error.message
        );

        return res.status(503).json({
            success: false,
            message: "Password reset is temporarily unavailable. Please try again later."
        });
    }
});

// VERIFY PASSWORD RESET CODE
router.post("/password-reset/verify-code", async (req, res) => {
    try {
        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const code = typeof req.body.code === "string"
            ? req.body.code.trim()
            : "";

        if (
            !email ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            !/^\d{6}$/.test(code)
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter your email address and the six-digit reset code."
            });
        }

        const ipResult = await checkRequestLimit(
            req.ip || "unknown",
            "password-reset-verify:ip",
            {
                maxRequests: 20,
                windowMinutes: 20,
                blockMinutes: 20
            }
        );

        if (!ipResult.allowed) {
            res.set("Retry-After", String(ipResult.retryAfterSeconds));

            return res.status(429).json({
                success: false,
                message: "Too many verification attempts. Please wait before trying again.",
                retryAfterSeconds: ipResult.retryAfterSeconds
            });
        }

        const emailResult = await checkRequestLimit(
            email,
            "password-reset-verify:email",
            {
                maxRequests: MAX_INCORRECT_ATTEMPTS,
                windowMinutes: 20,
                blockMinutes: 20
            }
        );

        if (!emailResult.allowed) {
            res.set("Retry-After", String(emailResult.retryAfterSeconds));

            return res.status(429).json({
                success: false,
                message: "Too many verification attempts. Please wait 20 minutes before trying again.",
                retryAfterSeconds: emailResult.retryAfterSeconds
            });
        }

        const user = await get(
            `SELECT id, full_name, email, email_verified
             FROM users
             WHERE email = $1`,
            [email]
        );

        if (!user || Number(user.email_verified) !== 1) {
            return res.status(400).json({
                success: false,
                message: "The reset code is invalid or expired. Please request a new code."
            });
        }

        const client = await pool.connect();

        let codeIsValid = false;

        try {
            await client.query("BEGIN");

            const codeResult = await client.query(
                `SELECT id, token_hash, expires_at
                 FROM email_tokens
                 WHERE user_id = $1
                   AND purpose = 'password_reset'
                   AND used_at IS NULL
                 ORDER BY created_at DESC
                 LIMIT 1
                 FOR UPDATE`,
                [user.id]
            );

            if (codeResult.rowCount === 0) {
                await client.query("COMMIT");

                return res.status(400).json({
                    success: false,
                    message: "The reset code is invalid or expired. Please request a new code."
                });
            }

            const savedCode = codeResult.rows[0];

            if (new Date(savedCode.expires_at).getTime() <= Date.now()) {
                await client.query(
                    `UPDATE email_tokens
                     SET used_at = CURRENT_TIMESTAMP
                     WHERE id = $1`,
                    [savedCode.id]
                );

                await client.query("COMMIT");

                return res.status(400).json({
                    success: false,
                    message: "The reset code has expired. Please request a new code."
                });
            }

            const submittedHash = hashResetCode(user.id, code);

            if (!safeCompareHashes(savedCode.token_hash, submittedHash)) {
                await client.query("COMMIT");

                return res.status(400).json({
                    success: false,
                    message: "The reset code is invalid or expired. Please check the code or request a new one."
                });
            }

            // A valid code is consumed before reset authorization is issued.
            await client.query(
                `UPDATE email_tokens
                 SET used_at = CURRENT_TIMESTAMP
                 WHERE id = $1
                   AND used_at IS NULL`,
                [savedCode.id]
            );

            await client.query("COMMIT");

            codeIsValid = true;

        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }

        if (!codeIsValid) {
            return res.status(400).json({
                success: false,
                message: "The reset code is invalid or expired."
            });
        }

        // Issue a separate, high-entropy, one-time authorization token.
        const resetToken = await createEmailToken(
            user.id,
            "password_reset",
            RESET_EXPIRY_MINUTES
        );

        await recordSecurityEvent(
            user.id,
            user.email,
            "password_reset_code_verified",
            req
        );

        return res.json({
            success: true,
            resetToken,
            message: "Your code has been verified. You can now choose a new password."
        });

    } catch (error) {
        console.error(
            "Password reset code verification error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Code verification could not be completed. Please try again."
        });
    }
});

// COMPLETE PASSWORD RESET
router.post("/password-reset/complete", async (req, res) => {
    try {
        const ipResult = await checkRequestLimit(
            req.ip || "unknown",
            "password-reset-complete:ip",
            {
                maxRequests: 10,
                windowMinutes: 15,
                blockMinutes: 15
            }
        );

        if (!ipResult.allowed) {
            res.set("Retry-After", String(ipResult.retryAfterSeconds));

            return res.status(429).json({
                success: false,
                message: "Too many attempts. Please wait before trying again.",
                retryAfterSeconds: ipResult.retryAfterSeconds
            });
        }

        const {
            token,
            password,
            confirmPassword
        } = req.body;

        if (
            typeof token !== "string" ||
            typeof password !== "string" ||
            typeof confirmPassword !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Reset authorization, new password and password confirmation are required."
            });
        }

        if (password.length < 6 || password.length > MAX_PASSWORD_LENGTH) {
            return res.status(400).json({
                success: false,
                message: "Your new password must contain 6 to 128 characters."
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: "Your passwords do not match."
            });
        }

        const userId = await consumeEmailToken(
            token,
            "password_reset"
        );

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "Your reset authorization is invalid, expired, or already used. Please request a new reset code."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const updateResult = await run(
            `UPDATE users
             SET password_hash = $1
             WHERE id = $2
               AND email_verified = 1`,
            [passwordHash, userId]
        );

        if (updateResult.changes !== 1) {
            return res.status(400).json({
                success: false,
                message: "The account could not be updated. Please request a new reset code."
            });
        }

        // Invalidate any remaining password-reset authorizations.
        await run(
            `UPDATE email_tokens
             SET used_at = CURRENT_TIMESTAMP
             WHERE user_id = $1
               AND purpose = 'password_reset'
               AND used_at IS NULL`,
            [userId]
        );

        // Preserve the existing login-confirmation invalidation behavior.
        await run(
            `UPDATE email_tokens
             SET used_at = CURRENT_TIMESTAMP
             WHERE user_id = $1
               AND purpose = 'login_confirmation'
               AND used_at IS NULL`,
            [userId]
        );

        const user = await get(
            `SELECT id, full_name, email
             FROM users
             WHERE id = $1`,
            [userId]
        );

        if (!user) {
            throw new Error("Updated account could not be found.");
        }

        await recordSecurityEvent(
            user.id,
            user.email,
            "password_changed",
            req
        );

        // Password change succeeds even if the notification email fails.
        try {
            await sendPasswordChangedNotice(user);
        } catch (noticeError) {
            console.error(
                "Password-change notification failed:",
                noticeError.message
            );

            try {
                await logEmailDelivery(
                    user,
                    "password_changed",
                    "Your WIN Business Suite password was changed",
                    "failed",
                    null,
                    noticeError.message
                );
            } catch (logError) {
                console.error(
                    "Notification log failed:",
                    logError.message
                );
            }
        }

        return res.json({
            success: true,
            message: "Your password has been changed successfully. You can now log in using your new password."
        });

    } catch (error) {
        console.error(
            "Password reset completion error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Your password could not be changed. Please try again."
        });
    }
});

module.exports = router;
