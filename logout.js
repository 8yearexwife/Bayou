
const logoutButton = document.getElementById("logoutButton");

logoutButton?.addEventListener("click", async () => {

    logoutButton.disabled = true;
    logoutButton.textContent = "Logging out...";

    try {
        const { error } = await window.supabaseClient.auth.signOut();

        if (error) throw error;

        window.location.href = "index.html";

    } catch (error) {
        console.error("Logout error:", error);

        logoutButton.disabled = false;
        logoutButton.textContent = "Log out";

        alert("Couldn't log out. Please try again.");
    }
});
