(() => {
    const source = document.currentScript?.src;
    if (!source || document.getElementById("bayou-backdrop-stylesheet")) return;

    function mountBackdrop() {
        if (document.getElementById("bayou-backdrop-layer")) return;

        const layer = document.createElement("div");
        layer.id = "bayou-backdrop-layer";
        layer.className = "bayou-backdrop";
        layer.setAttribute("aria-hidden", "true");

        for (const edge of ["left", "right"]) {
            const panel = document.createElement("span");
            panel.className = "bayou-backdrop-edge bayou-backdrop-" + edge;
            layer.append(panel);
        }

        document.body.prepend(layer);
        document.body.classList.add("bayou-backdrop-enabled");

        // Each centered page uses its own main element as the inside edge.
        // Full-width conversations can use the padding outside their sidebars.
        const frame = document.querySelector("body > .chatroom, body > main, body > [role='main']")
            ?? document.querySelector("main, [role='main']");

        let scheduled = false;

        function updateGutters() {
            scheduled = false;
            const viewport = document.documentElement.clientWidth;

            let left = 8;
            let right = 8;
            if (frame?.getClientRects().length) {
                const bounds = frame.getBoundingClientRect();
                left = bounds.left;
                right = viewport - bounds.right;
                if (frame.matches(".chatroom")) {
                    const room = getComputedStyle(frame);
                    left += parseFloat(room.paddingLeft);
                    right += parseFloat(room.paddingRight);
                }
            }

            layer.style.setProperty("--bayou-gutter-left", Math.max(0, Math.min(480, Math.floor(left))) + "px");
            layer.style.setProperty("--bayou-gutter-right", Math.max(0, Math.min(480, Math.floor(right))) + "px");
            layer.classList.toggle("bayou-backdrop-narrow", left < 40 && right < 40);
        }

        function scheduleUpdate() {
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(updateGutters);
        }

        updateGutters();
        window.addEventListener("resize", scheduleUpdate, { passive: true });

        if (frame && "ResizeObserver" in window) {
            new ResizeObserver(scheduleUpdate).observe(frame);
        }
    }

    const stylesheet = document.createElement("link");
    stylesheet.id = "bayou-backdrop-stylesheet";
    stylesheet.rel = "stylesheet";
    stylesheet.href = new URL("bayou-backdrop.css", source).href;
    stylesheet.addEventListener("load", () => {
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", mountBackdrop, { once: true });
        } else {
            mountBackdrop();
        }
    }, { once: true });
    document.head.append(stylesheet);
})();
