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
      redirectTo: window.location.origin + "/reset-password.html"
    });

  if (error) {
    showMessage(error.message);
  } else {
    showMessage("Password reset instructions have been sent.", "success");
  }
});
