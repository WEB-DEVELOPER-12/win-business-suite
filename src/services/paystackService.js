
"use strict";

const https = require("https");

const PAYSTACK_API_URL = "https://api.paystack.co";
const REQUEST_TIMEOUT = 30000;
const MAX_RESPONSE_SIZE = 1024 * 1024;

function getSecretKey() {
    const key = process.env.PAYSTACK_SECRET_KEY;

    if (
        typeof key !== "string" ||
        !/^sk_(test|live)_[A-Za-z0-9]+$/.test(key.trim())
    ) {
        throw new Error(
            "A valid Paystack Secret Key is not configured."
        );
    }

    return key.trim();
}

function paystackRequest(endpoint, method = "GET", payload = null) {
    return new Promise((resolve, reject) => {
        let secretKey;

        try {
            secretKey = getSecretKey();
        } catch (error) {
            return reject(error);
        }

        const url = new URL(endpoint, PAYSTACK_API_URL);

        if (url.origin !== PAYSTACK_API_URL) {
            return reject(new Error("Invalid Paystack API endpoint."));
        }

        const data = payload === null
            ? null
            : JSON.stringify(payload);

        let responseBody = "";
        let settled = false;

        function fail(error) {
            if (settled) return;

            settled = true;
            reject(error);
        }

        const options = {
            protocol: "https:",
            hostname: url.hostname,
            port: 443,
            path: `${url.pathname}${url.search}`,
            method,
            headers: {
                Authorization: `Bearer ${secretKey}`,
                Accept: "application/json",
                "Content-Type": "application/json",
                ...(data
                    ? {
                        "Content-Length": Buffer.byteLength(data)
                    }
                    : {})
            }
        };

        const request = https.request(options, (response) => {
            response.setEncoding("utf8");

            response.on("data", (chunk) => {
                if (settled) return;

                responseBody += chunk;

                if (
                    Buffer.byteLength(responseBody, "utf8") >
                    MAX_RESPONSE_SIZE
                ) {
                    request.destroy(
                        new Error("Paystack response exceeded the allowed size.")
                    );
                }
            });

            response.on("aborted", () => {
                fail(new Error("Paystack response was interrupted."));
            });

            response.on("error", (error) => {
                fail(error);
            });

            response.on("end", () => {
                if (settled) return;

                let result;

                try {
                    result = JSON.parse(responseBody);
                } catch {
                    return fail(
                        new Error(
                            "Paystack returned an invalid response."
                        )
                    );
                }

                if (
                    !response.statusCode ||
                    response.statusCode < 200 ||
                    response.statusCode >= 300
                ) {
                    const error = new Error(
                        result.message ||
                        `Paystack returned HTTP ${response.statusCode}.`
                    );

                    error.statusCode = response.statusCode;

                    return fail(error);
                }

                if (result.status !== true) {
                    return fail(
                        new Error(
                            result.message ||
                            "Paystack could not process the request."
                        )
                    );
                }

                if (!result.data || typeof result.data !== "object") {
                    return fail(
                        new Error(
                            "Paystack did not return valid payment data."
                        )
                    );
                }

                settled = true;

                // Return the complete Paystack response.
                // The subscription routes expect both status and data.
                resolve(result);
            });
        });

        request.setTimeout(REQUEST_TIMEOUT, () => {
            request.destroy(
                new Error("Paystack request timed out. Please try again.")
            );
        });

        request.on("error", (error) => {
            fail(error);
        });

        if (data) {
            request.write(data);
        }

        request.end();
    });
}

async function initializeTransaction({
    email,
    amount,
    reference,
    callbackUrl,
    metadata = {}
}) {
    if (
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
        throw new Error("A valid customer email is required.");
    }

    const numericAmount = Number(amount);

    if (
        !Number.isFinite(numericAmount) ||
        numericAmount <= 0
    ) {
        throw new Error("A valid payment amount is required.");
    }

    if (
        typeof reference !== "string" ||
        !reference.trim() ||
        reference.length > 100
    ) {
        throw new Error("A valid payment reference is required.");
    }

    let callback;

    try {
        callback = new URL(callbackUrl);
    } catch {
        throw new Error("A valid payment callback URL is required.");
    }

    if (callback.protocol !== "https:") {
        throw new Error("The payment callback URL must use HTTPS.");
    }

    const amountInKobo = Math.round(numericAmount * 100);

    if (!Number.isSafeInteger(amountInKobo) || amountInKobo <= 0) {
        throw new Error("The payment amount is outside the supported range.");
    }

    return paystackRequest(
        "/transaction/initialize",
        "POST",
        {
            email: email.trim(),
            amount: amountInKobo,
            currency: "KES",
            reference: reference.trim(),
            callback_url: callback.toString(),
            metadata
        }
    );
}

async function verifyTransaction(reference) {
    if (
        typeof reference !== "string" ||
        !reference.trim() ||
        reference.length > 100
    ) {
        throw new Error("A valid payment reference is required.");
    }

    return paystackRequest(
        `/transaction/verify/${encodeURIComponent(reference.trim())}`
    );
}

module.exports = {
    initializeTransaction,
    verifyTransaction
};
