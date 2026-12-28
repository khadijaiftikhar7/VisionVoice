
/* ==========================================
   VISIONVOICE — ACCESSIBILITY CONTROLLER
========================================== */

(() => {

    const root = document.documentElement;

    const dialog =
        document.getElementById("accessibilityDialog");

    const settingsBtn =
        document.getElementById("settingsBtn");

    const topSettingsBtn =
        document.getElementById("topSettingsBtn");

    const closeSettingsBtn =
        document.getElementById("closeSettingsBtn");

    const doneSettingsBtn =
        document.getElementById("doneSettingsBtn");

    const settingsMessage =
        document.getElementById("settingsMessage");

    let previousFocus = null;


    function showMessage(message) {

        if (settingsMessage) {
            settingsMessage.textContent = message;
        }

    }


    // SAVE PREFERENCES

    function savePreference(key, value) {

        try {
            localStorage.setItem(key, value);

            showMessage("Your preferences are saved automatically.");

        } catch {

            showMessage("Preference applied for this session.");

        }

    }


    // APPLY THEME

    function applyTheme(theme, save = true) {

        const validThemes = [
            "light",
            "dark",
            "contrast"
        ];

        if (!validThemes.includes(theme)) {
            theme = "light";
        }

        root.dataset.theme = theme;

        document.querySelectorAll(
            'input[name="theme"]'
        ).forEach(input => {

            input.checked = input.value === theme;

        });

        if (save) {
            savePreference("visionvoice-theme", theme);
        }

    }


    // APPLY TEXT SIZE

    function applyTextSize(size, save = true) {

        const validSizes = [
            "standard",
            "large",
            "extra-large"
        ];

        if (!validSizes.includes(size)) {
            size = "standard";
        }

        root.dataset.textSize = size;

        document.querySelectorAll(
            'input[name="textSize"]'
        ).forEach(input => {

            input.checked = input.value === size;

        });

        if (save) {
            savePreference("visionvoice-text-size", size);
        }

    }


    // OPEN ACCESSIBILITY SETTINGS

    function openSettings() {

        if (!dialog || dialog.open) {
            return;
        }

        previousFocus = document.activeElement;

        dialog.showModal();

        closeSettingsBtn?.focus();

    }


    // CLOSE ACCESSIBILITY SETTINGS

    function closeSettings() {

        if (dialog?.open) {
            dialog.close();
        }

    }


    settingsBtn?.addEventListener("click", openSettings);

    topSettingsBtn?.addEventListener("click", openSettings);

    closeSettingsBtn?.addEventListener("click", closeSettings);

    doneSettingsBtn?.addEventListener("click", closeSettings);


    // RESTORE KEYBOARD FOCUS

    dialog?.addEventListener("close", () => {

        if (previousFocus) {
            previousFocus.focus();
        }

    });


    // THEME SELECTION

    document.querySelectorAll(
        'input[name="theme"]'
    ).forEach(input => {

        input.addEventListener("change", () => {

            if (input.checked) {
                applyTheme(input.value);
            }

        });

    });


    // TEXT SIZE SELECTION

    document.querySelectorAll(
        'input[name="textSize"]'
    ).forEach(input => {

        input.addEventListener("change", () => {

            if (input.checked) {
                applyTextSize(input.value);
            }

        });

    });


    // SPOKEN FEEDBACK SELECTION

    function applySpeechOutput(output, save = true) {

        if (output !== "screen-reader") {
            output = "voice";
        }

        root.dataset.speechOutput = output;

        document.querySelectorAll(
            'input[name="speechOutput"]'
        ).forEach(input => {

            input.checked = input.value === output;

        });

        if (save) {
            savePreference("visionvoice-speech-output", output);
        }

        document.dispatchEvent(
            new Event("visionvoice:speech-output")
        );

    }


    function readPreference(key) {

        try {
            return localStorage.getItem(key);
        } catch {
            return null;
        }

    }


    document.querySelectorAll(
        'input[name="speechOutput"]'
    ).forEach(input => {

        input.addEventListener("change", () => {

            if (input.checked) {
                applySpeechOutput(input.value);
            }

        });

    });


    // CAMERA DIRECTION
    // "user" points at the user and "environment" points away. The user's
    // own choice comes first, then what the browser reports. Laptops
    // often report nothing, and their cameras face the user.

    const FACINGS = ["environment", "user"];

    let chosenFacing = readPreference("visionvoice-camera-facing");

    let reportedFacing = null;


    function isHandheld() {

        return navigator.userAgentData?.mobile ||
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||

            // iPads describe themselves as a Mac.

            (/Macintosh/.test(navigator.userAgent) &&
                navigator.maxTouchPoints > 1);

    }


    function applyCameraFacing() {

        const facing =
            [chosenFacing, reportedFacing].find(
                value => FACINGS.includes(value)
            ) || (isHandheld() ? "environment" : "user");

        document.querySelectorAll(
            'input[name="cameraFacing"]'
        ).forEach(input => {

            input.checked = input.value === facing;

        });

        if (root.dataset.cameraFacing !== facing) {

            root.dataset.cameraFacing = facing;

            document.dispatchEvent(
                new Event("visionvoice:camera-facing")
            );

        }

    }


    document.addEventListener("visionvoice:camera-started", event => {

        reportedFacing = event.detail.facingMode;

        applyCameraFacing();

    });


    document.querySelectorAll(
        'input[name="cameraFacing"]'
    ).forEach(input => {

        input.addEventListener("change", () => {

            if (input.checked) {

                chosenFacing = input.value;

                savePreference("visionvoice-camera-facing", chosenFacing);

                applyCameraFacing();

            }

        });

    });


    // MATCH THE CONTROLS TO THE CURRENT SETTINGS
    // The inline script in _head.html has already applied the saved
    // or system preferences to <html>.

    function syncControls() {

        applyTheme(root.dataset.theme, false);

        applyTextSize(root.dataset.textSize, false);

    }

    syncControls();

    applySpeechOutput(readPreference("visionvoice-speech-output"), false);

    applyCameraFacing();

    window.addEventListener("pageshow", event => {

        if (event.persisted) {
            syncControls();
        }

    });

})();
