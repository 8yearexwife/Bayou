
const themeToggle = document.getElementById("themeToggle");

// Restore the saved theme
let currentTheme = localStorage.getItem("bayou-theme") || "light";

function applyTheme(theme) {
    currentTheme = theme;

    document.documentElement.dataset.theme = theme;

    if (themeToggle) {
        themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";

        themeToggle.setAttribute(
            "aria-label",
            theme === "dark"
                ? "Switch to light mode"
                : "Switch to dark mode"
        );
    }

    localStorage.setItem("bayou-theme", theme);
}

// Apply saved theme
applyTheme(currentTheme);

// Toggle between themes
themeToggle?.addEventListener("click", () => {
    const newTheme = currentTheme === "light" ? "dark" : "light";
    applyTheme(newTheme);
});
