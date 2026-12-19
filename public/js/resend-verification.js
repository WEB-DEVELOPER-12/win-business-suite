
"use strict";

const resendForm = document.getElementById("resendForm");
const emailInput = document.getElementById("email");
const resendButton = document.getElementById("resendButton");
const resendMessage = document.getElementById("resendMessage");

if (resendForm && emailInput && resendButton && resendMessage) {
    resendForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = emailInput.value.trim();

        if (!email) {
            resendMessage.textContent = "Please enter your email address.";
            return;
        }

        resendButton.disabled = true;
        resendButton.textContent = "Sending...";
        resendMessage.textContent = "";

        try {
            const response = await fetch("/api/auth/resend-verification", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email })
            });

            const data = await response.json();

            resendMessage.textContent =
                data.message || "If your account requires verification, an email will be sent.";

            resendMessage.style.color = response.ok ? "#00c98b" : "#ff6b6b";
        } catch (error) {
            console.error("Resend verification error:", error);
            resendMessage.textContent =
                "Unable to connect. Please check your internet connection and try again.";
            resendMessage.style.color = "#ff6b6b";
        } finally {
            resendButton.disabled = false;
            resendButton.textContent = "Resend Verification";
        }
    });
}
