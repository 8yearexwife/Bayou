
/* =========================
   BAYOU PROFILE
========================= */

const client = window.supabaseClient;

let currentUser = null;
let currentProfile = null;
let isOwnProfile = false;


/* =========================
   LOAD PROFILE
========================= */

async function loadProfile() {

    const { data: authData, error: authError } =
        await client.auth.getUser();

    if (authError || !authData.user) {
        window.location.href = "index.html";
        return;
    }

    currentUser = authData.user;

    // CHECK WHETHER A USERNAME WAS SELECTED
    const params = new URLSearchParams(window.location.search);
    const selectedUsername = params.get("username");

    let profileQuery = client
        .from("profiles")
        .select("id, username, bio, avatar_url, banner_url");

    if (selectedUsername) {
        profileQuery = profileQuery.eq("username", selectedUsername);
    } else {
        profileQuery = profileQuery.eq("id", currentUser.id);
    }

    const { data: profile, error: profileError } =
        await profileQuery.maybeSingle();

    if (profileError || !profile) {

        console.error("Profile error:", profileError);

        document.getElementById("profileUsername").textContent =
            "Profile not found";

        document.getElementById("profileBio").textContent =
            "This user's profile could not be found.";

        document.getElementById("portfolioGallery").textContent =
            "Portfolio unavailable.";

        return;
    }

    currentProfile = profile;

    // CHECK IF THIS IS YOUR OWN PROFILE
    isOwnProfile = currentProfile.id === currentUser.id;

    setupBioEditor();

    // DISPLAY PROFILE INFORMATION
    document.getElementById("profileUsername").textContent =
        "@" + profile.username;

    document.getElementById("profileBio").textContent =
        profile.bio || "No bio added yet.";

    displayProfilePicture(profile.avatar_url);
    displayProfileBanner(profile.banner_url);

    // CHANGE PORTFOLIO HEADING
    const portfolioHeading =
        document.querySelector(".portfolio-heading h2");

    if (portfolioHeading) {
        portfolioHeading.textContent =
            isOwnProfile ? "My Portfolio" : "Portfolio";
    }

    // ONLY SHOW EDITING CONTROLS ON YOUR OWN PROFILE
    const editButton =
        document.getElementById("editProfilePictureButton");

    const bannerButton =
        document.getElementById("editBannerButton");

    const addButton =
        document.getElementById("addPostButton");

    if (editButton) editButton.hidden = !isOwnProfile;
    if (bannerButton) bannerButton.hidden = !isOwnProfile;
    if (addButton) addButton.hidden = !isOwnProfile;
}


/* =========================
   DISPLAY PROFILE PICTURE
========================= */

function displayProfilePicture(imageUrl) {

    const picture =
        document.getElementById("profilePicture");

    if (!picture) return;

    picture.innerHTML = "";

    if (imageUrl) {

        const image = document.createElement("img");

        image.src = imageUrl;
        image.alt = "Profile picture";

        picture.appendChild(image);

    } else {

        const placeholder = document.createElement("span");

        placeholder.textContent = "🐊";

        picture.appendChild(placeholder);
    }
}


/* =========================
   DISPLAY PROFILE BANNER
========================= */

function displayProfileBanner(imageUrl) {

    const bannerImage =
        document.getElementById("profileBannerImage");

    if (!bannerImage) return;

    if (imageUrl) {

        bannerImage.src = imageUrl;
        bannerImage.hidden = false;

    } else {

        bannerImage.removeAttribute("src");
        bannerImage.hidden = true;
    }
}


/* =========================
   UPDATE PROFILE PICTURE
========================= */

const editProfilePictureButton =
    document.getElementById("editProfilePictureButton");

const profilePictureInput =
    document.getElementById("profilePictureInput");

const profilePictureMessage =
    document.getElementById("profilePictureMessage");


editProfilePictureButton?.addEventListener("click", () => {

    if (!isOwnProfile) return;

    profilePictureInput?.click();
});


profilePictureInput?.addEventListener("change", async () => {

    const file = profilePictureInput.files[0];

    if (!file) return;

    if (!isOwnProfile) return;

    if (!file.type.startsWith("image/")) {
        profilePictureMessage.textContent =
            "Please select an image.";
        profilePictureInput.value = "";
        return;
    }

  if (file.size > 5 * 1024 * 1024) {
    profilePictureMessage.textContent =
        "Images must be 5 MB or smaller.";
    profilePictureInput.value = "";
    return;
    }

    editProfilePictureButton.disabled = true;
    editProfilePictureButton.textContent = "Uploading...";

    profilePictureMessage.textContent = "";

    try {

        const fileExtension =
            file.name.split(".").pop().toLowerCase();

        const imagePath =
            `${currentUser.id}/avatars/${crypto.randomUUID()}.${fileExtension}`;

        const { error: uploadError } = await client.storage
            .from("portfolio")
            .upload(imagePath, file, {
                upsert: false
            });

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = client.storage
            .from("portfolio")
            .getPublicUrl(imagePath);

        const avatarUrl = publicUrlData.publicUrl;

        const { error: updateError } = await client
            .from("profiles")
            .update({
                avatar_url: avatarUrl
            })
            .eq("id", currentUser.id);

        if (updateError) {

            await client.storage
                .from("portfolio")
                .remove([imagePath]);

            throw updateError;
        }

        displayProfilePicture(avatarUrl);

        profilePictureMessage.textContent =
            "Profile picture updated!";

    } catch (error) {

        console.error("Profile picture error:", error);

        profilePictureMessage.textContent =
            error.message || "Couldn't update profile picture.";

    } finally {

        editProfilePictureButton.disabled = false;
        editProfilePictureButton.textContent =
            "Edit Profile Picture";

        profilePictureInput.value = "";
    }
});


/* =========================
   UPDATE PROFILE BANNER
========================= */

const editBannerButton =
    document.getElementById("editBannerButton");

const bannerImageInput =
    document.getElementById("bannerImageInput");

const bannerMessage =
    document.getElementById("bannerMessage");


editBannerButton?.addEventListener("click", () => {

    if (!isOwnProfile) return;

    bannerImageInput?.click();
});


bannerImageInput?.addEventListener("change", async () => {

    const file = bannerImageInput.files[0];

    if (!file) return;

    if (!isOwnProfile || !currentUser) return;

    if (!file.type.startsWith("image/")) {
        bannerMessage.textContent =
            "Please select an image.";
        bannerImageInput.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        bannerMessage.textContent =
            "Banners must be smaller than 5 MB.";
        bannerImageInput.value = "";
        return;
    }

    editBannerButton.disabled = true;
    editBannerButton.textContent = "Uploading...";
    bannerMessage.textContent = "";

    let imagePath = null;

    try {

        const fileExtension =
            file.name.split(".").pop().toLowerCase();

        imagePath =
            `${currentUser.id}/banners/${crypto.randomUUID()}.${fileExtension}`;

        const { error: uploadError } = await client.storage
            .from("portfolio")
            .upload(imagePath, file, {
                upsert: false
            });

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = client.storage
            .from("portfolio")
            .getPublicUrl(imagePath);

        const bannerUrl = publicUrlData.publicUrl;

        const { error: updateError } = await client
            .from("profiles")
            .update({
                banner_url: bannerUrl
            })
            .eq("id", currentUser.id);

        if (updateError) throw updateError;

        // DISPLAY THE NEW BANNER
        displayProfileBanner(bannerUrl);

        // UPDATE THE LOCAL PROFILE DATA
        currentProfile.banner_url = bannerUrl;

        bannerMessage.textContent =
            "Profile banner updated!";

    } catch (error) {

        console.error("Profile banner error:", error);

        // REMOVE UPLOADED IMAGE IF DATABASE UPDATE FAILED
        if (imagePath) {
            await client.storage
                .from("portfolio")
                .remove([imagePath]);
        }

        bannerMessage.textContent =
            error.message || "Couldn't update profile banner.";

    } finally {

        editBannerButton.disabled = false;
        editBannerButton.textContent = "Change Banner";

        bannerImageInput.value = "";
    }
});


/* =========================
   PORTFOLIO POST FORM
========================= */

const addPostButton =
    document.getElementById("addPostButton");

const portfolioForm =
    document.getElementById("portfolioForm");

addPostButton?.addEventListener("click", () => {

    if (!isOwnProfile) return;

    portfolioForm.hidden = !portfolioForm.hidden;
});


/* =========================
   PUBLISH PORTFOLIO POST
========================= */

const portfolioImage =
    document.getElementById("portfolioImage");

const portfolioCaption =
    document.getElementById("portfolioCaption");

const publishPostButton =
    document.getElementById("publishPostButton");

const portfolioMessage =
    document.getElementById("portfolioMessage");


portfolioForm?.addEventListener("submit", async (event) => {

    event.preventDefault();

    if (!isOwnProfile || !currentUser) return;

    const file = portfolioImage.files[0];
    const caption = portfolioCaption.value.trim();

    if (!file) {
        portfolioMessage.textContent =
            "Please choose an image.";
        return;
    }

    if (!file.type.startsWith("image/")) {
        portfolioMessage.textContent =
            "Please select an image file.";
        return;
    }

    if (file.size > 20 * 1024 * 1024) {
    portfolioMessage.textContent =
        "Images must be 20 MB or smaller.";
    return;
    }

    publishPostButton.disabled = true;
    publishPostButton.textContent = "Uploading...";

    let imagePath = null;

    try {

        const fileExtension =
            file.name.split(".").pop().toLowerCase();

        imagePath =
            `${currentUser.id}/${crypto.randomUUID()}.${fileExtension}`;

        const { error: uploadError } = await client.storage
            .from("portfolio")
            .upload(imagePath, file, {
                upsert: false
            });

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = client.storage
            .from("portfolio")
            .getPublicUrl(imagePath);

        const { error: postError } = await client
            .from("portfolio_posts")
            .insert({
                user_id: currentUser.id,
                image_url: publicUrlData.publicUrl,
                image_path: imagePath,
                caption: caption
            });

        if (postError) throw postError;

        portfolioMessage.textContent =
            "Your artwork was posted!";

        portfolioForm.reset();

        await loadPortfolioPosts();

    } catch (error) {

        console.error("Portfolio upload error:", error);

        if (imagePath) {
            await client.storage
                .from("portfolio")
                .remove([imagePath]);
        }

        portfolioMessage.textContent =
            error.message || "Couldn't publish your artwork.";

    } finally {

        publishPostButton.disabled = false;
        publishPostButton.textContent = "Publish Post";
    }
});


/* =========================
   LOAD PORTFOLIO POSTS
========================= */

async function loadPortfolioPosts() {

    const gallery =
        document.getElementById("portfolioGallery");

    if (!gallery || !currentProfile) return;

    const { data: posts, error } = await client
        .from("portfolio_posts")
        .select("*")
        .eq("user_id", currentProfile.id)
        .order("created_at", { ascending: false });

    if (error) {

        console.error("Portfolio loading error:", error);

        gallery.textContent =
            "Couldn't load portfolio posts.";

        return;
    }

    gallery.innerHTML = "";

    if (!posts || posts.length === 0) {

        gallery.textContent =
            "No artwork posted yet.";

        return;
    }

    posts.forEach(post => {

        const card = document.createElement("div");
        card.className = "portfolio-post";

        const image = document.createElement("img");

        image.src = post.image_url;
        image.alt = post.caption || "Portfolio artwork";
        image.loading = "lazy";

        const caption = document.createElement("p");

        caption.textContent = post.caption || "";

        card.appendChild(image);
        card.appendChild(caption);

        // ONLY ALLOW THE OWNER TO DELETE ARTWORK
        if (isOwnProfile) {

            const deleteButton =
                document.createElement("button");

            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-post-button";
            deleteButton.type = "button";

            deleteButton.addEventListener("click", () => {
                deletePortfolioPost(post.id, post.image_path);
            });

            card.appendChild(deleteButton);
        }

        gallery.appendChild(card);
    });
}


/* =========================
   DELETE PORTFOLIO POST
========================= */

async function deletePortfolioPost(postId, imagePath) {

    if (!isOwnProfile) return;

    const confirmed = confirm(
        "Are you sure you want to delete this artwork?"
    );

    if (!confirmed) return;

    try {

        const { error: postError } = await client
            .from("portfolio_posts")
            .delete()
            .eq("id", postId);

        if (postError) throw postError;

        if (imagePath) {

            const { error: imageError } = await client.storage
                .from("portfolio")
                .remove([imagePath]);

            if (imageError) {
                console.error("Image cleanup failed:", imageError);
            }
        }

        await loadPortfolioPosts();

    } catch (error) {

        console.error(error);

        alert(
            "Couldn't delete this artwork: " + error.message
        );
    }
}


/* =========================
   INITIALIZE PROFILE
========================= */

async function initializeProfile() {

    await loadProfile();

    if (currentProfile) {

        setupProfileConnections();

        await loadPortfolioPosts();

    }

}

initializeProfile();

/* PROFILE BIO EDITOR */

function setupBioEditor() {

    const edit = document.getElementById("editBioButton");
    const form = document.getElementById("bioForm");
    const input = document.getElementById("bioInput");
    const counter = document.getElementById("bioCounter");
    const message = document.getElementById("bioMessage");
    const cancel = document.getElementById("cancelBioButton");


if (!edit || !form || !input || !counter || !message || !cancel) {
    return;
}
    edit.hidden = !isOwnProfile;
    form.hidden = true;

    if (!isOwnProfile) return;

    edit.onclick = () => {
        input.value = currentProfile.bio || "";
        counter.textContent = `${input.value.length}/200`;
        message.textContent = "";
        form.hidden = false;
        edit.hidden = true;
        input.focus();
    };

    input.oninput = () => {
        counter.textContent = `${input.value.length}/200`;
    };

    cancel.onclick = () => {
        form.hidden = true;
        edit.hidden = false;
    };

    form.onsubmit = async event => {

        event.preventDefault();

        if (!isOwnProfile || !currentUser) return;

        const bio = input.value.trim();
        const button = form.querySelector('[type="submit"]');

        if (bio.length > 200) return;

        button.disabled = true;
        message.textContent = "Saving...";

        try {
            const { data, error } = await client
                .from("profiles")
                .update({ bio })
                .eq("id", currentUser.id)
                .select("bio")
                .single();

            if (error) throw error;

            currentProfile.bio = data.bio;

            document.getElementById("profileBio").textContent =
                data.bio || "No bio added yet.";

            form.hidden = true;
            edit.hidden = false;

        } catch (error) {
            console.error("Bio error:", error);
            message.textContent = "Couldn't save your bio.";
        } finally {
            button.disabled = false;
        }
    };
}

/* PROFILE CONNECTIONS */

async function setupProfileConnections() {

    const actions = document.getElementById("profileConnections");
    const friend = document.getElementById("addFriendButton");
    const follow = document.getElementById("followButton");
    const message = document.getElementById("connectionMessage");

    if (!actions || !friend || !follow || !message) return;

    actions.hidden = true;

    if (isOwnProfile || !currentUser || !currentProfile) return;

    const myId = currentUser.id;
    const theirId = currentProfile.id;

    let isFollowing = false;

    try {

        const { data: allowed, error: blockError } =
            await client.rpc("bayou_can_connect", {
                target_id: theirId
            });

        if (blockError) throw blockError;
        if (!allowed) return;

        actions.hidden = false;

        // CHECK FRIENDSHIP

        const { data: requests, error: friendError } =
            await client
                .from("friend_requests")
                .select("sender_id, receiver_id, status")
                .or(
                    `and(sender_id.eq.${myId},receiver_id.eq.${theirId}),and(sender_id.eq.${theirId},receiver_id.eq.${myId})`
                );

        if (friendError) throw friendError;

        const accepted = requests.find(
            request => request.status === "accepted"
        );

        const pending = requests.find(
            request => request.status === "pending"
        );

        if (accepted) {

            friend.textContent = "✓ Friends";

        } else if (pending) {

            friend.textContent =
                pending.sender_id === myId
                    ? "✓ Request Sent"
                    : "Request Received";

        } else if (requests.length) {

            friend.textContent = "Request Unavailable";

        } else {

            friend.textContent = "+ Add Friend";
            friend.disabled = false;

        }

        // CHECK FOLLOW STATUS

        const { data: existingFollow, error: followError } =
            await client
                .from("profile_follows")
                .select("follower_id")
                .eq("follower_id", myId)
                .eq("following_id", theirId)
                .maybeSingle();

        if (followError) throw followError;

        isFollowing = !!existingFollow;

        updateFollowButton();
        follow.disabled = false;

    } catch (error) {

        console.error("Connection error:", error);
        actions.hidden = false;
        friend.disabled = true;
        follow.disabled = true;
        message.textContent = "Couldn't load connections.";
        return;

    }

    // SEND FRIEND REQUEST

    friend.onclick = async () => {

        friend.disabled = true;
        friend.textContent = "Sending...";
        message.textContent = "";

        const { error } = await client
            .from("friend_requests")
            .insert({
                sender_id: myId,
                receiver_id: theirId
            });

        if (error) {

            console.error(error);

            if (error.code === "23505") {
                friend.textContent = "Request Already Exists";
                return;
            }

            message.textContent = "Couldn't send request.";
            friend.textContent = "+ Add Friend";
            friend.disabled = false;
            return;

        }

        friend.textContent = "✓ Request Sent";

    };

    // FOLLOW / UNFOLLOW

    follow.onclick = async () => {

        follow.disabled = true;
        message.textContent = "";

        try {

            const result = isFollowing
                ? await client
                    .from("profile_follows")
                    .delete()
                    .eq("follower_id", myId)
                    .eq("following_id", theirId)

                : await client
                    .from("profile_follows")
                    .insert({
                        follower_id: myId,
                        following_id: theirId
                    });

            if (result.error) throw result.error;

            isFollowing = !isFollowing;
            updateFollowButton();

        } catch (error) {

            console.error(error);
            message.textContent = "Couldn't update follow.";

        } finally {

            follow.disabled = false;

        }

    };

    function updateFollowButton() {

        follow.textContent = isFollowing
            ? "✓ Following"
            : "+ Follow";

        follow.classList.toggle("following", isFollowing);
        follow.setAttribute("aria-pressed", String(isFollowing));

    }

}