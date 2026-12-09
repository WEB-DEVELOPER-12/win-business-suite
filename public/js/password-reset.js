
document.addEventListener("DOMContentLoaded", () => {
    const requestForm = document.getElementById("requestResetForm");
    const verifyForm = document.getElementById("verifyCodeForm");
    const completeForm = document.getElementById("completeResetForm");

    const emailInput = document.getElementById("email");
    const codeInput = document.getElementById("verificationCode");
    const newPasswordInput = document.getElementById("newPassword");
    const confirmPasswordInput = document.getElementById("confirmPassword");
    const resetTokenInput = document.getElementById("resetToken");

    const pageTitle = document.getElementById("pageTitle");
    const pageDescription = document.getElementById("pageDescription");
    const message = document.getElementById("resetMessage");

    const requestButton = document.getElementById("requestButton");
    const verifyButton = document.getElementById("verifyButton");
    const resendButton = document.getElementById("resendButton");
    const completeButton = document.getElementById("completeButton");

    let verifiedEmail = "";
    let passwordResetCompleted = false;

    function showMessage(text, type = "error") {
        message.textContent = text;
        message.style.color = type === "success" ? "#16834a" : "#d93636";
    }

    function clearMessage() {
        message.textContent = "";
    }

    function setLoading(button, loading, loadingText, originalText) {
        button.disabled = loading;
        button.textContent = loading ? loadingText : originalText;
    }

    function showStep(step) {
        requestForm.hidden = step !== 1;
        verifyForm.hidden = step !== 2;
        completeForm.hidden = step !== 3;

        document.getElementById("step1").classList.toggle("active", step >= 1);
        document.getElementById("step2").classList.toggle("active", step >= 2);
        document.getElementById("step3").classList.toggle("active", step >= 3);

        if (step === 1) {
            pageTitle.textContent = "Forgot your password?";
            pageDescription.textContent =
                "Enter your registered email address. We will send you a six-digit verification code that expires in 10 minutes.";
        }

        if (step === 2) {
            pageTitle.textContent = "Verify your email";
            pageDescription.textContent =
                "Enter the six-digit verification code sent to your email address.";
            codeInput.focus();
        }

        if (step === 3) {
            pageTitle.textContent = "Create a new password";
            pageDescription.textContent =
                "Your email has been verified. Enter and confirm your new password.";
            newPasswordInput.focus();
        }

        clearMessage();
    }

    async function sendRequest(url, data) {
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data),
            credentials: "same-origin"
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error(
                "The server returned an invalid response. Please try again."
            );
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || "Something went wrong. Please try again."
            );
        }

        return result;
    }

    // STEP 1: REQUEST VERIFICATION CODE
    requestForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();

        const email = emailInput.value.trim().toLowerCase();

        if (!email) {
            showMessage("Please enter your email address.");
            return;
        }

        setLoading(
            requestButton,
            true,
            "Sending Code...",
            "Send Verification Code"
        );

        try {
            const result = await sendRequest(
                "/api/auth/password-reset/request",
                { email }
            );

            verifiedEmail = email;

            showStep(2);

            showMessage(
                result.message ||
                "If a verified account exists, a verification code has been sent to its email address.",
                "success"
            );
        } catch (error) {
            showMessage(error.message);
        } finally {
            setLoading(
                requestButton,
                false,
                "Sending Code...",
                "Send Verification Code"
            );
        }
    });

    // STEP 2: VERIFY CODE
    verifyForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();

        const code = codeInput.value.trim();

        if (!/^\d{6}$/.test(code)) {
            showMessage("Enter a valid six-digit verification code.");
            return;
        }

        if (!verifiedEmail) {
            showMessage("Please request a verification code first.");
            showStep(1);
            return;
        }

        setLoading(
            verifyButton,
            true,
            "Verifying...",
            "Verify Code"
        );

        try {
            const result = await sendRequest(
                "/api/auth/password-reset/verify-code",
                {
                    email: verifiedEmail,
                    code
                }
            );

            if (!result.resetToken) {
                throw new Error(
                    "Verification failed. Please request a new code."
                );
            }

            resetTokenInput.value = result.resetToken;

            showStep(3);

            showMessage(
                result.message || "Email verified successfully.",
                "success"
            );
        } catch (error) {
            showMessage(error.message);
        } finally {
            setLoading(
                verifyButton,
                false,
                "Verifying...",
                "Verify Code"
            );
        }
    });

    // RESEND VERIFICATION CODE
    resendButton.addEventListener("click", async () => {
        clearMessage();

        if (!verifiedEmail) {
            showMessage("Please enter your email address first.");
            showStep(1);
            return;
        }

        setLoading(
            resendButton,
            true,
            "Sending...",
            "Resend Code"
        );

        try {
            const result = await sendRequest(
                "/api/auth/password-reset/request",
                { email: verifiedEmail }
            );

            codeInput.value = "";

            showMessage(
                result.message ||
                "If a verified account exists, a new verification code has been sent.",
                "success"
            );
        } catch (error) {
            showMessage(error.message);
        } finally {
            setLoading(
                resendButton,
                false,
                "Sending...",
                "Resend Code"
            );
        }
    });

    // STEP 3: COMPLETE PASSWORD RESET
    completeForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();

        const password = newPasswordInput.value;
        const confirmPassword = confirmPasswordInput.value;
        const resetToken = resetTokenInput.value;

        if (password.length < 6 || password.length > 128) {
            showMessage(
                "Your password must contain between 6 and 128 characters."
            );
            return;
        }

        if (password !== confirmPassword) {
            showMessage("Your passwords do not match.");
            confirmPasswordInput.focus();
            return;
        }

        if (!resetToken) {
            showMessage(
                "Your verification session is missing. Please start again."
            );
            return;
        }

        setLoading(
            completeButton,
            true,
            "Changing Password...",
            "Change Password"
        );

        try {
            const result = await sendRequest(
                "/api/auth/password-reset/complete",
                {
                    token: resetToken,
                    password,
                    confirmPassword
                }
            );

            passwordResetCompleted = true;

            completeForm.reset();
            resetTokenInput.value = "";

            showMessage(
                result.message ||
                "Your password has been changed successfully. You can now log in.",
                "success"
            );

            completeButton.disabled = true;
            completeButton.textContent = "Password Changed";

            pageTitle.textContent = "Password changed!";
            pageDescription.textContent =
                "Your password has been updated successfully. You can now log in using your new password.";

            document.getElementById("step1").classList.add("active");
            document.getElementById("step2").classList.add("active");
            document.getElementById("step3").classList.add("active");

        } catch (error) {
            showMessage(error.message);
        } finally {
            if (!passwordResetCompleted) {
                setLoading(
                    completeButton,
                    false,
                    "Changing Password...",
                    "Change Password"
                );
            }
        }
    });

    showStep(1);
});
