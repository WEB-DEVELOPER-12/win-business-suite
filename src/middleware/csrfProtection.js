"use strict";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getHttpOrigin(value) {
    if (typeof value !== "string" || !value.trim()) return null;

    try {
        const parsed = new URL(value.trim());
        if (!["http:", "https:"].includes(parsed.protocol)) return null;
        return parsed.origin;
    } catch {
        return null;
    }
}

function createCsrfProtection() {
    const configuredOrigin = getHttpOrigin(process.env.APP_URL);

    if (!configuredOrigin) {
        throw new Error("CSRF protection requires a valid HTTP or HTTPS APP_URL.");
    }

    const trustedOrigins = new Set([
        configuredOrigin,
        "https://localhost"
    ]);

    return function csrfProtection(req, res, next) {
        if (SAFE_METHODS.has(req.method.toUpperCase())) return next();

        const originHeader = req.get("origin");
        const refererHeader = req.get("referer");

        const requestOrigin = originHeader
            ? getHttpOrigin(originHeader)
            : getHttpOrigin(refererHeader);

        if (!requestOrigin || !trustedOrigins.has(requestOrigin)) {
            return res.status(403).json({
                success: false,
                message: "Request origin could not be verified."
            });
        }

        return next();
    };
}

module.exports = createCsrfProtection;