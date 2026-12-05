
document.addEventListener("DOMContentLoaded", async () => {
    const client = window.supabaseClient;
    const overlay = document.getElementById("announcementOverlay");
    const closeButton = document.getElementById("closeAnnouncement");

    if (!client || !overlay || !closeButton) {
        console.error("Bayou announcement: Missing required elements.");
        return;
    }

    const { data, error } = await client.auth.getSession();

    if (error) {
        console.error("Session error:", error.message);
        return;
    }

    const user = data.session?.user;

    if (!user) return;

    const key = `bayou_announcement_november_2026_${user.id}`;

    if (localStorage.getItem(key) === "seen") return;

    overlay.hidden = false;
    document.body.style.overflow = "hidden";

    function closePopup() {
        localStorage.setItem(key, "seen");
        overlay.hidden = true;
        document.body.style.overflow = "";
    }

    closeButton.addEventListener("click", closePopup);

    document.addEventListener("keydown", function handleEscape(event) {
        if (event.key === "Escape" && !overlay.hidden) {
            closePopup();
            document.removeEventListener("keydown", handleEscape);
        }
    });
});
