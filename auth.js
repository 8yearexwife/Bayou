const supabaseClient = window.supabaseClient;

const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const message = document.getElementById("message");
const googleButton = document.getElementById("googleLogin");
const forgotPassword = document.getElementById("forgotPassword");

function showMessage(text, type = "error") {
  if (!message) return;

  message.textContent = text;
  message.className = `message ${type}`;
}

// Email and password login
loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage("Please enter your email and password.");
    return;
  }

  if (!supabaseClient) {
    showMessage("Supabase connection is not configured yet.");
    return;
  }

  const submitButton = loginForm.querySelector(
    'button[type="submit"]'
  );

  submitButton.disabled = true;
  submitButton.textContent = "Logging in...";

  const { data, error } =
    await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

  submitButton.disabled = false;
  submitButton.textContent = "Log in";

  if (error) {
    showMessage(error.message);
    return;
  }

  showMessage("Welcome back!", "success");

  window.location.href = "chat.html";
});

// Google login
googleButton?.addEventListener("click", async () => {
  if (!supabaseClient) {
    showMessage("Supabase connection is not configured yet.");
    return;
  }

  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin + "/chat.html"
    }
  });

  if (error) {
    showMessage(error.message);
  }
});

// Password recovery
forgotPassword?.addEventListener("click", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();

  if (!email) {
    showMessage("Enter your email address first.");
    emailInput.focus();
    return;
  }

  const { error } =
    await supabaseClient.auth.resetPasswordForEmail(email, {
     redirectTo: window.location.origin + "/"
    });

  if (error) {
    showMessage(error.message);
  } else {
    showMessage("Password reset instructions have been sent.", "success");
  }
});

/* PASSWORD RESET */

const resetForm = document.getElementById("resetPasswordForm");

supabaseClient.auth.onAuthStateChange((event, session) => {

    if (event === "PASSWORD_RECOVERY" && session && resetForm) {

        loginForm.hidden = true;
        resetForm.hidden = false;

        if (googleButton) googleButton.hidden = true;

        showMessage("Enter your new password.", "success");
    }

});

resetForm?.addEventListener("submit", async event => {

    event.preventDefault();

    const password = document.getElementById("newPassword").value;
    const confirm = document.getElementById("confirmPassword").value;

    if (password !== confirm) {
        showMessage("Passwords do not match.");
        return;
    }

    if (password.length < 8) {
        showMessage("Use at least 8 characters.");
        return;
    }

    const button = resetForm.querySelector("button");
    button.disabled = true;

    try {
        const { error } = await supabaseClient.auth.updateUser({
            password: password
        });

        if (error) throw error;

        const { error: logoutError } =
            await supabaseClient.auth.signOut();

        if (logoutError) {
            showMessage("Password updated. Please log out before signing in again.");
            return;
        }

        resetForm.reset();
        resetForm.hidden = true;
        loginForm.hidden = false;

        if (googleButton) googleButton.hidden = false;

        showMessage(
            "Password updated! You can now log in.",
            "success"
        );

    } catch (error) {
        showMessage(error.message);
    } finally {
        button.disabled = false;
    }

});