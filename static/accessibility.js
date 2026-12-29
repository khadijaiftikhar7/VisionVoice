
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

        // A screen reader cannot reach the page behind an open dialog, so
        // in that mode the beacon example is announced from the dialog.

        document.getElementById("beaconExampleText").setAttribute(
            "aria-live",
            output === "screen-reader" ? "polite" : "off"
        );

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


    // FINDER GUIDANCE

    function applyGuidance(guidance, save = true) {

        if (!["voice", "beacon", "both"].includes(guidance)) {
            guidance = "both";
        }

        root.dataset.guidance = guidance;

        document.querySelectorAll(
            'input[name="guidance"]'
        ).forEach(input => {

            input.checked = input.value === guidance;

        });

        if (save) {
            savePreference("visionvoice-guidance", guidance);
        }

        document.dispatchEvent(
            new Event("visionvoice:guidance")
        );

    }


    document.querySelectorAll(
        'input[name="guidance"]'
    ).forEach(input => {

        input.addEventListener("change", () => {

            if (input.checked) {
                applyGuidance(input.value);
            }

        });

    });


    // SETTINGS WITH A FEW CHOICES
    // Each is a group of radio buttons called "name". The choice is kept in
    // the browser and in <html data-...>. The first value is the default.

    function addChoice(name, key, values) {

        const inputs = document.querySelectorAll(`input[name="${name}"]`);

        function apply(value, save = true) {

            if (!values.includes(value)) {
                value = values[0];
            }

            root.dataset[name] = value;

            inputs.forEach(input => {
                input.checked = input.value === value;
            });

            if (save) {
                savePreference(key, value);
            }

            document.dispatchEvent(new Event(`visionvoice:${name}`));

        }

        inputs.forEach(input => {

            input.addEventListener("change", () => {

                if (input.checked) {
                    apply(input.value);
                }

            });

        });

        apply(readPreference(key), false);

    }

    addChoice("cameraTips", "visionvoice-camera-tips", ["on", "off"]);

    addChoice("cameraView", "visionvoice-camera-view", ["level", "down"]);

    addChoice("askGemini", "visionvoice-ask-gemini", ["ask", "always", "never"]);

    addChoice("language", "visionvoice-language", ["en", "ur"]);


    // BEACON VOLUME

    const beaconVolume =
        document.getElementById("beaconVolume");

    const beaconVolumeValue =
        document.getElementById("beaconVolumeValue");


    function applyBeaconVolume() {

        beaconVolumeValue.textContent = `${beaconVolume.value}%`;

        window.VisionBeacon.setVolume(beaconVolume.value / 100);

    }


    beaconVolume.addEventListener("input", applyBeaconVolume);

    beaconVolume.addEventListener("change", () => {

        savePreference("visionvoice-beacon-volume", beaconVolume.value);

    });


    // BEACON EXAMPLE

    const beaconExampleBtn =
        document.getElementById("beaconExampleBtn");

    const beaconExampleLabel =
        document.getElementById("beaconExampleLabel");

    const beaconExampleText =
        document.getElementById("beaconExampleText");


    beaconExampleBtn.addEventListener("click", async () => {

        if (window.VisionBeacon.isExamplePlaying()) {

            stopBeaconExample();

            return;

        }

        beaconExampleLabel.textContent = "Stop example";

        await window.VisionBeacon.playExample(text => {
            beaconExampleText.textContent = text;
        });

        if (!window.VisionBeacon.isExamplePlaying()) {
            resetBeaconExample();
        }

    });


    function stopBeaconExample() {

        if (window.VisionBeacon.isExamplePlaying()) {

            window.VisionBeacon.stopExample();

            window.VisionVoice.stopSpeaking();

            resetBeaconExample();

        }

    }


    function resetBeaconExample() {

        beaconExampleLabel.textContent = "Play example";

        beaconExampleText.textContent = "";

    }


    dialog?.addEventListener("close", stopBeaconExample);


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

    applyGuidance(readPreference("visionvoice-guidance"), false);

    const savedVolume = Number(readPreference("visionvoice-beacon-volume"));

    if (savedVolume >= 10 && savedVolume <= 100) {
        beaconVolume.value = savedVolume;
    }

    applyBeaconVolume();

    window.addEventListener("pageshow", event => {

        if (event.persisted) {
            syncControls();
        }

    });

})();
