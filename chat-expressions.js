"use strict";

window.bayouChatExpressions = (() => {
    const pack = new Map([
        ["grin", "Big grin"],
        ["heart", "Heart hug"],
        ["laugh", "Laughing"],
        ["cry", "Crying"],
        ["grumpy", "Grumpy"],
        ["sleepy", "Sleepy"],
        ["wave", "Waving"],
        ["party", "Party"],
        ["cool", "Too cool"]
    ]);

    function createImage(name, className, description) {
        const image = document.createElement("img");
        image.src = "/assets/bayou-expressions/" + name + ".png";
        image.className = "bayou-expression-image " + className;
        image.width = 30;
        image.height = 30;
        image.dataset.expression = name;
        image.alt = description;
        image.decoding = "async";
        if (description) {
            image.addEventListener("error", () => image.replaceWith(description), { once: true });
        }
        return image;
    }

    function renderMessageBody(body, value) {
        const content = String(value ?? "");
        const sticker = /^:bayou-sticker-([a-z-]+):$/.exec(content.trim())?.[1];

        if (pack.has(sticker)) {
            body.classList.add("bayou-sticker-message");
            body.append(createImage(sticker, "bayou-sticker", pack.get(sticker) + " sticker"));
            return;
        }

        let offset = 0;
        for (const match of content.matchAll(/:gator-([a-z-]+):/g)) {
            const name = match[1];
            if (!pack.has(name)) continue;
            body.append(
                content.slice(offset, match.index),
                createImage(name, "bayou-inline-emote", pack.get(name) + " emote")
            );
            offset = match.index + match[0].length;
        }
        body.append(content.slice(offset));
    }

    function setupPicker({ input, status, sendSticker }) {
        const trigger = document.getElementById("chatExpressionsToggle");
        const picker = document.getElementById("chatExpressionsPicker");
        if (!trigger || !picker) return;

        const modes = [...picker.querySelectorAll("[data-expression-mode]")];
        const grid = document.getElementById("chatExpressionsGrid");
        const hint = document.getElementById("chatExpressionsHint");
        let selectedMode = "emotes";
        let sending = false;

        function closePicker() {
            picker.hidden = true;
            trigger.setAttribute("aria-expanded", "false");
        }

        function insertEmote(name) {
            const start = input.selectionStart;
            const end = input.selectionEnd;
            const token = ":gator-" + name + ":";
            const following = input.value.charAt(end);
            const separator = following && /\s/.test(following) ? "" : " ";
            const insertion = token + separator;
            if (input.maxLength >= 0 && input.value.length - (end - start) + insertion.length > input.maxLength) {
                status.textContent = "Your draft is too long to add another emote.";
                input.focus();
                closePicker();
                return;
            }

            input.setRangeText(insertion, start, end, "end");
            input.dispatchEvent(new Event("input", { bubbles: true }));
            closePicker();
            input.focus();
        }

        async function chooseExpression(name) {
            if (selectedMode === "emotes") {
                insertEmote(name);
                return;
            }
            if (sending) return;

            sending = true;
            grid.setAttribute("aria-busy", "true");
            try {
                if (await sendSticker(":bayou-sticker-" + name + ":") && !picker.hidden) {
                    closePicker();
                    trigger.focus();
                }
            } finally {
                grid.removeAttribute("aria-busy");
                sending = false;
            }
        }

        function setMode(mode) {
            selectedMode = mode;
            const stickers = mode === "stickers";
            picker.dataset.mode = mode;
            for (const button of modes) {
                button.setAttribute("aria-pressed", String(button.dataset.expressionMode === mode));
            }
            hint.textContent = stickers
                ? "Tap a sticker to send it."
                : "Add an emote to your message.";

            const options = document.createDocumentFragment();
            for (const [name, label] of pack) {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "bayou-expression-option";
                button.setAttribute("aria-label", label + (stickers ? " sticker" : " emote"));
                button.append(createImage(name, "bayou-picker-icon", ""));
                const text = document.createElement("span");
                text.textContent = label;
                button.append(text);
                button.addEventListener("click", () => chooseExpression(name));
                options.append(button);
            }
            grid.replaceChildren(options);
        }

        trigger.addEventListener("click", () => {
            if (!picker.hidden) {
                closePicker();
                return;
            }
            picker.hidden = false;
            trigger.setAttribute("aria-expanded", "true");
            modes.find(button => button.dataset.expressionMode === selectedMode)?.focus();
        });

        picker.addEventListener("keydown", event => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            closePicker();
            trigger.focus();
        });

        document.addEventListener("pointerdown", event => {
            if (!picker.hidden && !picker.contains(event.target) && !trigger.contains(event.target)) {
                closePicker();
            }
        });

        for (const button of modes) {
            button.addEventListener("click", () => setMode(button.dataset.expressionMode));
        }

        setMode("emotes");
    }

    return { renderMessageBody, setupPicker };
})();
