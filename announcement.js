
/* =========================
   BAYOU ANNOUNCEMENT SYSTEM
   NOVEMBER 2026
========================= */

document.addEventListener("DOMContentLoaded", async () => {

    const client = window.supabaseClient;

    const overlay = document.getElementById("announcementOverlay");
    const closeButton = document.getElementById("closeAnnouncement");

    // Make sure everything exists
    if (!client || !overlay || !closeButton) {
        console.error("Bayou announcement: Missing Supabase client or popup HTML.");
        return;
    }

    // Check whether someone is logged in
    const { data, error } = await client.auth.getSession();

    if (error) {
        console.error("Could not check login session:", error.message);
        return;
    }

    const user = data.session?.user;

    // Don't show announcements to logged-out visitors
    if (!user) return;

    // Unique announcement version and user-specific storage key
    const announcementKey =
        `bayou_announcement_november_2026_${user.id}`;

    // Check whether this user has already seen the announcement
    if (localStorage.getItem(announcementKey) === "seen") {
        return;
    }

    // Display the announcement
    overlay.hidden = false;
    document.body.style.overflow = "hidden";

    // Close and remember
    function closeAnnouncement() {

        localStorage.setItem(announcementKey, "seen");

        overlay.hidden = true;
        document.body.style.overflow = "";

    }

    closeButton.addEventListener("click", closeAnnouncement);

    // Allow Escape to close the popup
    document.addEventListener("keydown", function handleEscape(event) {

        if (event.key === "Escape" && !overlay.hidden) {
            closeAnnouncement();
            document.removeEventListener("keydown", handleEscape);
        }

    });

});
