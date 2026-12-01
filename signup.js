
const client = window.supabaseClient;

const signupForm = document.getElementById("signupForm");
const message = document.getElementById("message");

signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = document
        .getElementById("username")
        .value.trim();

    const email = document
        .getElementById("email")
        .value.trim();

    const password = document
        .getElementById("password")
        .value;

    const birthdate = document
        .getElementById("birthdate")
        .value;

    message.textContent = "Creating your account...";

    // Check username availability
    const { data: existingUser, error: usernameError } =
        await client
            .from("profiles")
            .select("id")
            .ilike("username", username)
            .maybeSingle();

    if (usernameError) {
        console.error(usernameError);
        message.textContent = "Could not check username. Try again.";
        return;
    }

    if (existingUser) {
        message.textContent = "That username is already taken.";
        return;
    }

    // Create Supabase account
    const { data, error } = await client.auth.signUp({
        email: email,
        password: password,
        options: {
            data: {
                username: username,
                birthdate: birthdate
            }
        }
    });

    if (error) {
        message.textContent = error.message;
        return;
    }

    // Save profile when an authenticated session exists
    if (data.session && data.user) {
        const { error: profileError } = await client
            .from("profiles")
            .insert({
                id: data.user.id,
                username: username
            });

        if (profileError) {
            console.error(profileError);
            message.textContent =
                "Account created, but profile setup failed. Please contact support.";
            return;
        }
    }

    if (!data.session) {
        message.textContent =
            "Account created! Check your email to verify your account.";
        return;
    }

    message.textContent = "Account created! Welcome to Bayou.";

    window.location.href = "chat.html";

});
