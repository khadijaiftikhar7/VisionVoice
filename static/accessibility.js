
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


    // READ SAVED PREFERENCES

    function readPreference(key, fallback) {

        try {
            return localStorage.getItem(key) || fallback;
        } catch {
            return fallback;
        }

    }


    // SAVE PREFERENCES

    function savePreference(key, value) {

        try {
            localStorage.setItem(key, value);

            settingsMessage.textContent =
                "Your preferences are saved automatically.";

        } catch {

            settingsMessage.textContent =
                "Preference applied for this session.";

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

        if (dialog.open) {
            return;
        }

        previousFocus = document.activeElement;

        dialog.showModal();

        closeSettingsBtn.focus();

    }


    // CLOSE ACCESSIBILITY SETTINGS

    function closeSettings() {

        if (dialog.open) {
            dialog.close();
        }

    }


    settingsBtn.addEventListener("click", openSettings);

    topSettingsBtn.addEventListener("click", openSettings);

    closeSettingsBtn.addEventListener("click", closeSettings);

    doneSettingsBtn.addEventListener("click", closeSettings);


    // RESTORE KEYBOARD FOCUS

    dialog.addEventListener("close", () => {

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


    // SIDEBAR NAVIGATION

    const navLinks =
        document.querySelectorAll(".navigation a");

    navLinks.forEach(link => {

        link.addEventListener("click", () => {

            navLinks.forEach(item => {

                item.classList.remove("active");
                item.removeAttribute("aria-current");

            });

            link.classList.add("active");
            link.setAttribute("aria-current", "location");

        });

    });


    // LOAD SAVED SETTINGS

    applyTheme(
        readPreference("visionvoice-theme", "light"),
        false
    );

    applyTextSize(
        readPreference("visionvoice-text-size", "standard"),
        false
    );

})();
