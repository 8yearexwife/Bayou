

/* =========================
   BAYOU DASHBOARD
========================= */

// SUPABASE CONNECTION
const db = window.supabaseClient;

// DASHBOARD ELEMENTS
const masonryGrid = document.getElementById("masonryGrid");
const postContent = document.getElementById("postContent");
const postImage = document.getElementById("postImage");
const createPostButton = document.getElementById("createPost");
const imagePreview = document.getElementById("imagePreview");

// STORAGE BUCKET
// Change this only if your actual bucket has a different name.
const STORAGE_BUCKET = "portfolio";


/* =========================
   LOAD POSTS
========================= */

async function loadPosts() {

    if (!db || !masonryGrid) {
        console.error("Supabase or dashboard feed not found.");
        return;
    }

    masonryGrid.innerHTML = "<p>Loading posts...</p>";

    const { data: posts, error } = await db
        .from("posts")
        .select(`
            id,
            user_id,
            content,
            media_url,
            media_type,
            created_at,
            profiles (
                username,
                avatar_url
            )
        `)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Error loading posts:", error);
        masonryGrid.textContent = "Could not load posts.";
        return;
    }

    masonryGrid.innerHTML = "";

    if (!posts || posts.length === 0) {
        masonryGrid.textContent =
            "No posts yet. Be the first to share!";
        return;
    }

    posts.forEach(post => {

       const card = document.createElement("article");
card.className = "post-card";
card.id = "post-" + post.id;

        // IMAGE OR GIF
        if (post.media_url && post.media_type !== "text") {

            const image = document.createElement("img");

            image.src = post.media_url;
            image.alt = "Artwork shared by an artist";
            image.loading = "lazy";

            card.appendChild(image);
        }

        // POST TEXT
        if (post.content) {

            const caption = document.createElement("p");

            caption.className = "post-caption";
            caption.textContent = post.content;

            card.appendChild(caption);
        }

        // AUTHOR INFORMATION
        const author = document.createElement("div");
        author.className = "post-author";

        const profile = post.profiles;

        // PROFILE PICTURE
        if (profile?.avatar_url) {

            const avatar = document.createElement("img");

            avatar.src = profile.avatar_url;
            avatar.alt = "Profile picture";
            avatar.loading = "lazy";

            author.appendChild(avatar);
        }

        // USERNAME
        const username = document.createElement("a");

        const name = profile?.username || "artist";

        username.textContent = "@" + name;

        username.href = profile?.username
            ? "profile.html?username=" + encodeURIComponent(name)
            : "#";

        author.appendChild(username);
        card.appendChild(author);
        card.appendChild(createLikeButton(post.id));

               masonryGrid.appendChild(card);
    });

    if (window.location.hash.startsWith("#post-")) {

        const target = document.getElementById(
            window.location.hash.slice(1)
        );

        if (target) {

            target.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

        }

    }

}

/* =========================
   CREATE POSTS
========================= */

async function createPost() {

    if (!db) {
        alert("Database connection unavailable.");
        return;
    }

    const content = postContent.value.trim();
    const file = postImage.files[0];

    if (!content && !file) {
        alert("Write something or select an image first.");
        return;
    }

    createPostButton.disabled = true;
    createPostButton.textContent = "Posting...";

    try {

        // GET LOGGED-IN USER
        const { data: { user }, error: userError } =
            await db.auth.getUser();

        if (userError || !user) {
            throw new Error("Please sign in before posting.");
        }

        let mediaUrl = null;
        let mediaPath = null;
        let mediaType = "text";

        // UPLOAD IMAGE OR GIF
        if (file) {

            if (!file.type.startsWith("image/")) {
                throw new Error("Please select an image or GIF.");
            }

            const fileExtension =
                file.name.split(".").pop().toLowerCase();

            const filePath =
                `${user.id}/${Date.now()}.${fileExtension}`;

            const { error: uploadError } = await db.storage
                .from(STORAGE_BUCKET)
                .upload(filePath, file);

            if (uploadError) {
                throw uploadError;
            }

            const { data: publicUrlData } = db.storage
                .from(STORAGE_BUCKET)
                .getPublicUrl(filePath);

            mediaUrl = publicUrlData.publicUrl;
            mediaPath = filePath;

            mediaType = file.type === "image/gif"
                ? "gif"
                : "image";
        }

        // INSERT POST INTO DATABASE
        const { error: insertError } = await db
            .from("posts")
            .insert({
                user_id: user.id,
                content: content || null,
                media_url: mediaUrl,
                media_path: mediaPath,
                media_type: mediaType
            });

        if (insertError) {
            throw insertError;
        }

        // RESET COMPOSER
        postContent.value = "";
        postImage.value = "";
        imagePreview.innerHTML = "";

        // REFRESH FEED
        await loadPosts();

    } catch (error) {

        console.error("Post creation error:", error);
        alert(error.message || "Something went wrong.");

    } finally {

        createPostButton.disabled = false;
        createPostButton.textContent = "Post";
    }
}


/* =========================
   IMAGE PREVIEW
========================= */

if (postImage && imagePreview) {

    postImage.addEventListener("change", () => {

        imagePreview.innerHTML = "";

        const file = postImage.files[0];

        if (!file) return;

        if (!file.type.startsWith("image/")) {
            alert("Please select an image or GIF.");
            postImage.value = "";
            return;
        }

        const preview = document.createElement("img");

        preview.src = URL.createObjectURL(file);
        preview.alt = "Selected image preview";

        imagePreview.appendChild(preview);
    });
}


/* =========================
   EVENT LISTENERS
========================= */

if (createPostButton) {
    createPostButton.addEventListener("click", createPost);
}


/* =========================
   INITIALIZE DASHBOARD
========================= */

loadPosts();

/* BAYOU NOTIFICATIONS */

(async function initializeNotifications() {

    const db = window.supabaseClient;
    const button = document.getElementById("notificationButton");
    const panel = document.getElementById("notificationPanel");
    const list = document.getElementById("notificationList");
    const count = document.getElementById("notificationCount");
    const markRead = document.getElementById("markNotificationsRead");

    if (!db || !button || !panel || !list || !count || !markRead) return;

    const { data: authData, error: authError } =
        await db.auth.getUser();

    if (authError || !authData.user) return;

    const userId = authData.user.id;
    let latestRequest = 0;

    async function loadNotifications() {

        const request = ++latestRequest;

        const [result, unread] = await Promise.all([

            db.from("bayou_notifications")
                .select(`
                    id, kind, post_id, read_at, created_at,
                    actor:profiles!bayou_notifications_actor_id_fkey(username)
                `)
                .eq("recipient_id", userId)
                .order("created_at", { ascending: false })
                .limit(20),

            db.from("bayou_notifications")
                .select("id", { count: "exact", head: true })
                .eq("recipient_id", userId)
                .is("read_at", null)

        ]);

        if (request !== latestRequest) return;

        if (result.error || unread.error) {
            console.error(result.error || unread.error);
            list.textContent = "Couldn't load notifications.";
            return;
        }

        list.replaceChildren();

        const unreadCount = unread.count || 0;

        count.textContent = unreadCount > 99
            ? "99+"
            : unreadCount;

        count.hidden = unreadCount === 0;

        button.setAttribute(
            "aria-label",
            `Notifications, ${unreadCount} unread`
        );

        if (!result.data.length) {
            list.textContent = "No notifications yet. 🐊";
            return;
        }

        for (const notification of result.data) {

            const username = notification.actor?.username;

            const item = document.createElement("a");
            item.className = "notification-item";

            if (!notification.read_at) {
                item.classList.add("unread");
            }

            const name = username
                ? "@" + username
                : "A Bayou member";

            if (notification.kind === "friend_request") {

    item.textContent =
        `👋 ${name} sent you a friend request.`;

    item.href = "friends.html";

} else if (notification.kind === "follow") {

    item.textContent =
        `💚 ${name} started following you.`;

    item.href = username
        ? "profile.html?username=" +
            encodeURIComponent(username)
        : "friends.html";

} else if (notification.kind === "post_like") {

    item.textContent =
        `♥ ${name} liked your post.`;

    item.href = notification.post_id
        ? "dashboard.html#post-" +
            encodeURIComponent(notification.post_id)
        : "dashboard.html";

} else {

    continue;

}

            const time = document.createElement("small");

            time.textContent =
                new Date(notification.created_at).toLocaleString();

            item.appendChild(time);
            list.appendChild(item);
        }
    }

    // OPEN AND CLOSE

    button.addEventListener("click", () => {

        panel.hidden = !panel.hidden;

        button.setAttribute(
            "aria-expanded",
            String(!panel.hidden)
        );

        if (!panel.hidden) loadNotifications();

    });

    document.addEventListener("click", event => {
        if (!panel.contains(event.target) &&
            !button.contains(event.target)) {

            panel.hidden = true;
            button.setAttribute("aria-expanded", "false");
        }
    });

    // MARK ALL AS READ

    markRead.addEventListener("click", async () => {

        markRead.disabled = true;

        try {
            const { error } = await db
                .from("bayou_notifications")
                .update({ read_at: new Date().toISOString() })
                .eq("recipient_id", userId)
                .is("read_at", null);

            if (error) throw error;

            await loadNotifications();

        } catch (error) {
            console.error(error);
            alert("Couldn't mark notifications as read.");
        } finally {
            markRead.disabled = false;
        }

    });

    // REALTIME UPDATES

    db.channel("bayou-notifications-" + userId)
        .on("postgres_changes", {
            event: "INSERT",
            schema: "public",
            table: "bayou_notifications",
            filter: `recipient_id=eq.${userId}`
        }, loadNotifications)
        .on("postgres_changes", {
            event: "UPDATE",
            schema: "public",
            table: "bayou_notifications",
            filter: `recipient_id=eq.${userId}`
        }, loadNotifications)
        .subscribe(status => {
            if (status === "SUBSCRIBED") {
                loadNotifications();
            }
        });

    window.addEventListener("focus", loadNotifications);

    await loadNotifications();

})();

/* =========================
   BAYOU POST LIKES
========================= */

function createLikeButton(postId) {

    const container = document.createElement("div");
    container.className = "post-actions";

    const button = document.createElement("button");
    button.className = "post-like-button";
    button.type = "button";
    button.disabled = true;
    button.setAttribute("aria-label", "Like post");
    button.setAttribute("aria-pressed", "false");

    const heart = document.createElement("span");
    heart.className = "like-heart";
    heart.textContent = "♡";

    const count = document.createElement("span");
    count.className = "like-count";
    count.textContent = "0";

    button.appendChild(heart);
    button.appendChild(count);
    container.appendChild(button);

    let liked = false;
    let totalLikes = 0;
    let userId = null;

    /* UPDATE BUTTON */

    function updateButton() {

        heart.textContent = liked ? "♥" : "♡";

        count.textContent = totalLikes;

        button.classList.toggle("liked", liked);

        button.setAttribute(
            "aria-pressed",
            String(liked)
        );

        button.setAttribute(
            "aria-label",
            liked ? "Unlike post" : "Like post"
        );

    }

    /* LOAD EXISTING LIKES */

    async function loadLikes() {

        const { data: authData, error: authError } =
            await db.auth.getUser();

        if (authError || !authData.user) {
            return;
        }

        userId = authData.user.id;

        const { count: likeTotal, error: countError } =
            await db
                .from("post_likes")
                .select("*", {
                    count: "exact",
                    head: true
                })
                .eq("post_id", postId);

        const { data: existingLike, error: likeError } =
            await db
                .from("post_likes")
                .select("id")
                .eq("post_id", postId)
                .eq("user_id", userId)
                .maybeSingle();

        if (countError || likeError) {

            console.error(
                "Error loading likes:",
                countError || likeError
            );

            return;
        }

        totalLikes = likeTotal || 0;
        liked = Boolean(existingLike);

        updateButton();

        button.disabled = false;

    }

    /* LIKE OR UNLIKE */

    button.addEventListener("click", async () => {

        if (!userId || button.disabled) return;

        button.disabled = true;

        try {

            let error;

            if (liked) {

                const result = await db
                    .from("post_likes")
                    .delete()
                    .eq("post_id", postId)
                    .eq("user_id", userId);

                error = result.error;

            } else {

                const result = await db
                    .from("post_likes")
                    .insert({
                        post_id: postId,
                        user_id: userId
                    });

                error = result.error;

            }

            if (error) throw error;

        } catch (error) {

            console.error("Like error:", error);

        } finally {

            await loadLikes();

        }

    });

    loadLikes();

    return container;

}

