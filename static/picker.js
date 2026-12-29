
/* ==========================================
   VISIONVOICE — OBJECT PICKER

   The text box in the finder. Typing filters the
   list; anything else can be typed too.
========================================== */

(() => {

    const input = document.getElementById("targetObject");

    const list = document.getElementById("targetList");

    const count = document.getElementById("targetCount");

    let options = [];
    let active = -1;


    function capitalize(text) {

        return text[0].toUpperCase() + text.slice(1);

    }


    // The text on its own shows everything, so that opening the list again
    // does not show only the current object.

    function render(text) {

        const groups = window.VisionObjects.search(text);

        list.replaceChildren(...groups.map((group, index) => {

            const element = document.createElement("div");

            element.setAttribute("role", "group");
            element.setAttribute("aria-labelledby", `targetGroup${index}`);

            const heading = document.createElement("p");

            heading.id = `targetGroup${index}`;
            heading.className = "picker-group";
            heading.textContent = group.name;

            element.append(heading, ...group.objects.map(object => {

                const option = document.createElement("div");

                option.id = `target-${object.label.replace(/ /g, "-")}`;
                option.className = "picker-option";
                option.setAttribute("role", "option");
                option.setAttribute("aria-selected", "false");
                option.textContent = capitalize(object.name);

                return option;

            }));

            return element;

        }));

        options = [...list.querySelectorAll("[role=option]")];

        setActive(-1);

        // A screen reader hears how many are left after typing.

        setText(
            count,
            options.length
                ? `${options.length} ${options.length === 1 ? "object" : "objects"}`
                : "Not in the list. You can still press Find."
        );

        list.hidden = !options.length;

        input.setAttribute("aria-expanded", String(!list.hidden));

    }


    function open(text = "") {

        render(text);

    }


    function close() {

        list.hidden = true;

        input.setAttribute("aria-expanded", "false");

        setActive(-1);

        setText(count, "");

    }


    function setActive(index) {

        options[active]?.setAttribute("aria-selected", "false");

        active = index;

        const option = options[active];

        if (option) {

            option.setAttribute("aria-selected", "true");

            option.scrollIntoView({ block: "nearest" });

            input.setAttribute("aria-activedescendant", option.id);

        } else {

            input.removeAttribute("aria-activedescendant");

        }

    }


    function choose(option) {

        input.value = option.textContent;

        close();

        input.dispatchEvent(new Event("change"));

    }


    input.addEventListener("focus", () => input.select());

    input.addEventListener("click", () => {

        if (list.hidden) {
            open();
        }

    });

    input.addEventListener("input", () => {

        open(input.value);

        input.dispatchEvent(new Event("change"));

    });

    input.addEventListener("blur", close);


    input.addEventListener("keydown", event => {

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {

            event.preventDefault();

            if (list.hidden) {
                open();
            }

            const step = event.key === "ArrowDown" ? 1 : -1;

            const start = active === -1 && step === -1 ? 0 : active;

            if (options.length) {
                setActive((start + step + options.length) % options.length);
            }

        } else if (event.key === "Enter") {

            event.preventDefault();

            if (options[active] && !list.hidden) {

                choose(options[active]);

            } else {

                close();

                document.getElementById("findObjectBtn").click();

            }

        } else if (event.key === "Escape" && !list.hidden) {

            // Only closes the list. It must not stop speech as well.

            event.preventDefault();

            close();

        }

    });


    // Keeps focus in the box, so "blur" does not close the list first.

    list.addEventListener("mousedown", event => event.preventDefault());

    list.addEventListener("click", event => {

        const option = event.target.closest("[role=option]");

        if (option) {
            choose(option);
        }

    });


    window.VisionPicker = {

        getName() {
            return input.value.trim();
        },

        setName(name) {
            input.value = capitalize(name);
        }

    };

    window.VisionPicker.setName("bottle");

})();
