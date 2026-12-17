
"use strict";

/* =====================================================
   WIN BUSINESS SUITE
   MODULE SWIPE NAVIGATION — V1
   Features:
   - Finger-controlled horizontal movement
   - Smooth slide transitions
   - Subtle scale and fade animation
   - Swipe between the five main modules
   - Preserves vertical scrolling and normal interactions
===================================================== */

(() => {
    /* =========================================
       MODULE ORDER
    ========================================= */

    const MODULES = [
        "/dashboard.html",
        "/sales.html",
        "/inventory.html",
        "/debtors.html",
        "/finance.html"
    ];

    const SETTINGS = {
        swipeThreshold: 85,
        verticalTolerance: 1.2,
        animationDuration: 320,
        resistance: 0.35,
        edgeLimit: 45
    };

    /* =========================================
       CURRENT MODULE
    ========================================= */

    const currentPath = window.location.pathname
        .replace(/\/+$/, "") || "/";

    const currentIndex = MODULES.indexOf(currentPath);

    // Only activate on the five main modules.
    if (currentIndex === -1) {
        return;
    }

    /* =========================================
       STATE
    ========================================= */

    let startX = 0;
    let startY = 0;
    let currentX = 0;

    let tracking = false;
    let horizontalGesture = false;
    let verticalGesture = false;
    let navigating = false;

    let activePointerId = null;

    /* =========================================
       ANIMATION STYLES
    ========================================= */

    const style = document.createElement("style");

    style.textContent = `
        html.win-swipe-active {
            overflow-x: hidden;
        }

        body.win-swipe-page {
            will-change: transform, opacity;
            transform: translate3d(0, 0, 0) scale(1);
            opacity: 1;
            transition:
                transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
                opacity 320ms ease;
        }

        body.win-swipe-dragging {
            transition: none !important;
            user-select: none;
        }

        body.win-swipe-enter-left {
            animation: winSwipeEnterLeft 320ms
                cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        body.win-swipe-enter-right {
            animation: winSwipeEnterRight 320ms
                cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        @keyframes winSwipeEnterLeft {
            from {
                transform: translate3d(12%, 0, 0) scale(0.975);
                opacity: 0.65;
            }

            to {
                transform: translate3d(0, 0, 0) scale(1);
                opacity: 1;
            }
        }

        @keyframes winSwipeEnterRight {
            from {
                transform: translate3d(-12%, 0, 0) scale(0.975);
                opacity: 0.65;
            }

            to {
                transform: translate3d(0, 0, 0) scale(1);
                opacity: 1;
            }
        }

        @media (prefers-reduced-motion: reduce) {
            body.win-swipe-page,
            body.win-swipe-enter-left,
            body.win-swipe-enter-right {
                animation: none !important;
                transition: none !important;
            }
        }
    `;

    document.head.appendChild(style);

    document.documentElement.classList.add("win-swipe-active");
    document.body.classList.add("win-swipe-page");

    /* =========================================
       PAGE ENTRANCE ANIMATION
    ========================================= */

    try {
        const direction = sessionStorage.getItem(
            "winModuleSwipeDirection"
        );

        sessionStorage.removeItem("winModuleSwipeDirection");

        if (direction === "next") {
            document.body.classList.add("win-swipe-enter-left");
        } else if (direction === "previous") {
            document.body.classList.add("win-swipe-enter-right");
        }

    } catch (error) {
        console.warn("Swipe animation storage unavailable:", error);
    }

    /* =========================================
       INTERACTIVE ELEMENT PROTECTION
    ========================================= */

    function isInteractiveElement(target) {
        if (!(target instanceof Element)) {
            return false;
        }

        return Boolean(
            target.closest(`
                a,
                button,
                input,
                textarea,
                select,
                option,
                label,
                [contenteditable="true"],
                [role="button"],
                [role="slider"],
                [data-no-swipe],
                .mobile-bottom-nav,
                .bottom-nav,
                .settings-sidebar,
                .modal,
                .popup,
                .dropdown,
                .drawer
            `)
        );
    }

    /* =========================================
       FIND NEXT MODULE
    ========================================= */

    function getDestination(direction) {
        const destinationIndex = currentIndex + direction;

        if (
            destinationIndex < 0 ||
            destinationIndex >= MODULES.length
        ) {
            return null;
        }

        return MODULES[destinationIndex];
    }

    /* =========================================
       APPLY FINGER MOVEMENT
    ========================================= */

    function updatePageMovement(distance) {
        const width = window.innerWidth || 1;

        let movement = distance;

        // Add resistance at the first and last modules.
        if (
            (currentIndex === 0 && distance > 0) ||
            (
                currentIndex === MODULES.length - 1 &&
                distance < 0
            )
        ) {
            movement *= SETTINGS.resistance;
        }

        const progress = Math.min(
            Math.abs(movement) / width,
            0.12
        );

        const scale = 1 - progress * 0.12;
        const opacity = 1 - progress * 0.8;

        document.body.style.transform =
            `translate3d(${movement}px, 0, 0) scale(${scale})`;

        document.body.style.opacity = String(opacity);
    }

    /* =========================================
       RESET PAGE POSITION
    ========================================= */

    function resetPageMovement() {
        document.body.classList.remove("win-swipe-dragging");

        document.body.style.transform = "";
        document.body.style.opacity = "";

        tracking = false;
        horizontalGesture = false;
        verticalGesture = false;
        activePointerId = null;
    }

    /* =========================================
       NAVIGATION ANIMATION
    ========================================= */

    function navigateWithAnimation(direction) {
        if (navigating) {
            return;
        }

        const destination = getDestination(direction);

        if (!destination) {
            resetPageMovement();
            return;
        }

        navigating = true;

        document.body.classList.remove("win-swipe-dragging");

        try {
            sessionStorage.setItem(
                "winModuleSwipeDirection",
                direction > 0 ? "next" : "previous"
            );
        } catch (error) {
            console.warn("Could not save swipe direction:", error);
        }

        const width = window.innerWidth || 360;
        const distance = Math.min(width * 0.85, 650);

        const exitDirection = direction > 0 ? -1 : 1;

        document.body.style.transition =
            `transform ${SETTINGS.animationDuration}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${SETTINGS.animationDuration}ms ease`;

        document.body.style.transform =
            `translate3d(${exitDirection * distance}px, 0, 0) scale(0.96)`;

        document.body.style.opacity = "0.55";

        window.setTimeout(() => {
            window.location.href = destination;
        }, SETTINGS.animationDuration);
    }

    /* =========================================
       POINTER START
    ========================================= */

    document.addEventListener("pointerdown", event => {
        if (
            navigating ||
            !event.isPrimary ||
            event.button !== 0 ||
            isInteractiveElement(event.target)
        ) {
            return;
        }

        // Only accept a new gesture when no other gesture is active.
        if (tracking) {
            return;
        }

        startX = event.clientX;
        startY = event.clientY;
        currentX = startX;

        tracking = true;
        horizontalGesture = false;
        verticalGesture = false;
        activePointerId = event.pointerId;

    }, { passive: true });

    /* =========================================
       POINTER MOVEMENT
    ========================================= */

    document.addEventListener("pointermove", event => {
        if (
            !tracking ||
            event.pointerId !== activePointerId ||
            navigating
        ) {
            return;
        }

        const deltaX = event.clientX - startX;
        const deltaY = event.clientY - startY;

        const absoluteX = Math.abs(deltaX);
        const absoluteY = Math.abs(deltaY);

        // Wait for enough movement to identify the gesture.
        if (!horizontalGesture && !verticalGesture) {
            if (absoluteX < 8 && absoluteY < 8) {
                return;
            }

            if (
                absoluteY >
                absoluteX * SETTINGS.verticalTolerance
            ) {
                verticalGesture = true;
                tracking = false;
                return;
            }

            horizontalGesture = true;

            document.body.classList.add("win-swipe-dragging");
        }

        if (!horizontalGesture || verticalGesture) {
            return;
        }

        // Do not allow the browser to treat the movement as text selection.
        if (event.cancelable) {
            event.preventDefault();
        }

        currentX = event.clientX;

        const distance = currentX - startX;

        updatePageMovement(distance);

    }, { passive: false });

    /* =========================================
       POINTER RELEASE
    ========================================= */

    function finishGesture(event) {
        if (
            !tracking ||
            event.pointerId !== activePointerId
        ) {
            return;
        }

        const distance = currentX - startX;

        const destinationDirection =
            distance < 0 ? 1 : -1;

        const destination = getDestination(
            destinationDirection
        );

        if (
            horizontalGesture &&
            destination &&
            Math.abs(distance) >= SETTINGS.swipeThreshold
        ) {
            navigateWithAnimation(destinationDirection);
            return;
        }

        resetPageMovement();
    }

    document.addEventListener("pointerup", finishGesture);
    document.addEventListener("pointercancel", resetPageMovement);

    /* =========================================
       PREVENT UNWANTED DRAGGING
    ========================================= */

    document.addEventListener("dragstart", event => {
        if (horizontalGesture) {
            event.preventDefault();
        }
    });

    /* =========================================
       BROWSER HISTORY / PAGE CLEANUP
    ========================================= */

    window.addEventListener("pageshow", () => {
        navigating = false;
        resetPageMovement();
    });

    window.addEventListener("pagehide", () => {
        document.body.classList.remove("win-swipe-dragging");
    });

})();
