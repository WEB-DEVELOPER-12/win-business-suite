"use strict";

const https = require("https");

const PAYSTACK_API_URL = "https://api.paystack.co";

function getSecretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY;

  if (!key || !key.startsWith("sk_test_") && !key.startsWith("sk_live_")) {
    throw new Error("A valid Paystack Secret Key is not configured.");
  }

  return key;
}

function paystackRequest(endpoint, method = "GET", payload = null) {
  return new Promise((resolve, reject) => {
    let body = "";

    const data = payload ? JSON.stringify(payload) : null;

    const request = https.request(
      `${PAYSTACK_API_URL}${endpoint}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${getSecretKey()}`,
          "Content-Type": "application/json",
          ...(data ? { "Content-Length": Buffer.byteLength(data) } : {})
        },
        timeout: 30000
      },
      (response) => {
        response.setEncoding("utf8");

        response.on("data", (chunk) => {
          body += chunk;
        });

        response.on("end", () => {
          let result;

          try {
            result = JSON.parse(body);
          } catch {
            return reject(new Error("Invalid response received from Paystack."));
          }

          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300 || !result.status) {
            return reject(
              new Error(result.message || "Paystack payment request failed.")
            );
          }

          resolve(result.data);
        });
      }
    );

    request.on("timeout", () => {
      request.destroy(new Error("Paystack request timed out."));
    });

    request.on("error", reject);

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
  if (!email || !amount || !reference || !callbackUrl) {
    throw new Error("Email, amount, reference and callback URL are required.");
  }

  return paystackRequest("/transaction/initialize", "POST", {
    email,
    amount: Math.round(Number(amount) * 100),
    currency: "KES",
    reference,
    callback_url: callbackUrl,
    metadata
  });
}

async function verifyTransaction(reference) {
  if (!reference) {
    throw new Error("Payment reference is required.");
  }

  return paystackRequest(
    `/transaction/verify/${encodeURIComponent(reference)}`
  );
}

module.exports = {
  initializeTransaction,
  verifyTransaction
};