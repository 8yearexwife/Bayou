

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
   POST LINKS AND EMBEDS
========================= */

const bayouPostFeatures = (() => {
    const YOUTUBE_HOSTS = new Set([
        "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
        "youtube-nocookie.com", "www.youtube-nocookie.com"
    ]);

    function createExternalPostLink(url) {
        const link = document.createElement("a");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        return link;
    }

    function trimPostLink(value) {
        const trailing = /[.,!?;:…]+$/u;
        const opening = { ")": "(", "]": "[", "}": "{" };
        value = value.replace(trailing, "");

        while (Object.hasOwn(opening, value.at(-1))) {
            const closing = value.at(-1);
            const matches = [...value].reduce((balance, character) => {
                if (character === opening[closing]) return balance + 1;
                if (character === closing) return balance - 1;
                return balance;
            }, 0);
            if (matches >= 0) break;
            value = value.slice(0, -1).replace(trailing, "");
        }

        return value;
    }

    function appendPostText(caption, content) {
        const previews = new Map();
        const pattern = /(?:https?:\/\/|www\.)[^\s<>"'“”‘’]+/giu;
        let offset = 0;

        for (const match of content.matchAll(pattern)) {
            if (/[\p{L}\p{N}@:/.\x2d_]/u.test(content.charAt(match.index - 1))) continue;

            const text = trimPostLink(match[0]);
            const input = /^www\./i.test(text) ? "https://" + text : text;
            let url;
            try {
                url = new URL(input);
            } catch {
                continue;
            }

            if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) continue;

            const link = createExternalPostLink(url);
            link.className = "post-inline-link";
            link.textContent = text;
            caption.append(content.slice(offset, match.index), link);
            offset = match.index + text.length;
            previews.set(url.href, url);
        }

        caption.append(content.slice(offset));
        return previews.values();
    }

    function getYouTubeVideoId(url) {
        const [, route, id] = url.pathname.split("/");
        let videoId;
        if (url.hostname === "youtu.be") {
            videoId = route;
        } else if (YOUTUBE_HOSTS.has(url.hostname)) {
            if (route === "watch") videoId = url.searchParams.get("v");
            if (["shorts", "live", "embed"].includes(route)) videoId = id;
        }
        return /^[A-Za-z0-9_-]{11}$/.test(videoId ?? "") ? videoId : null;
    }

    function createYouTubePreview(videoId) {
        const play = document.createElement("button");
        play.type = "button";
        play.className = "post-embed-play";
        play.textContent = "▶ Play YouTube video";

        const thumbnail = document.createElement("img");
        thumbnail.alt = "";
        thumbnail.loading = "lazy";
        thumbnail.referrerPolicy = "no-referrer";
        thumbnail.src = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
        thumbnail.addEventListener("error", () => thumbnail.remove(), { once: true });
        play.prepend(thumbnail);

        play.addEventListener("click", () => {
            const frame = document.createElement("iframe");
            frame.className = "post-embed-frame";
            frame.title = "YouTube video player";
            frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
            frame.allowFullscreen = true;
            frame.referrerPolicy = "strict-origin-when-cross-origin";
            frame.src = "https://www.youtube-nocookie.com/embed/" + videoId + "?autoplay=1&playsinline=1";
            frame.restorePreview = () => frame.replaceWith(play);
            play.replaceWith(frame);
            frame.focus();
        });
        return play;
    }

    function createPostLinkPreview(url) {
        const preview = document.createElement("div");
        preview.className = "post-link-preview";
        const destination = createExternalPostLink(url);
        destination.className = "post-link-destination";

        const hostname = document.createElement("strong");
        hostname.textContent = url.hostname;
        const address = document.createElement("span");
        address.textContent = url.href;
        destination.append(hostname, address);

        const videoId = getYouTubeVideoId(url);
        const canEmbedMedia = url.protocol === "https:" && /\.[a-z][a-z0-9-]*$/i.test(url.hostname);
        if (videoId) {
            preview.append(createYouTubePreview(videoId));
            destination.setAttribute("aria-label", "Open video on YouTube");
        } else if (canEmbedMedia && /\.(?:apng|avif|gif|jpe?g|png|webp)$/i.test(url.pathname)) {
            const image = document.createElement("img");
            image.className = "post-embed-image";
            image.alt = "Preview of the linked image";
            image.loading = "lazy";
            image.referrerPolicy = "no-referrer";
            image.src = url.href;
            image.addEventListener("error", () => image.remove(), { once: true });
            preview.append(image);
        } else if (canEmbedMedia && /\.(?:mp4|webm)$/i.test(url.pathname)) {
            const media = document.createElement("video");
            media.className = "post-embed-video";
            media.controls = true;
            media.playsInline = true;
            media.preload = "none";
            media.src = url.href;
            media.setAttribute("aria-label", "Video shared in this post");
            media.addEventListener("error", () => media.remove(), { once: true });
            preview.append(media);
        }

        preview.append(destination);
        return preview;
    }

    /* =========================
       POST DETAILS
    ========================= */

    let postDialog;
    let activePost;

    function restoreFeedPost() {
        if (!activePost) return;
        const { card, placeholder } = activePost;
        card.querySelectorAll(".post-embed-frame").forEach(frame => frame.restorePreview());
        card.querySelectorAll("video").forEach(video => video.pause());
        if (placeholder.isConnected) {
            placeholder.replaceWith(card);
        } else {
            card.remove();
        }
        activePost = null;
    }

    function dismissPostDialog() {
        if (!activePost) return;
        const { card, trigger } = activePost;
        restoreFeedPost();
        postDialog.close();
        const restoredTrigger = trigger?.isConnected
            ? trigger
            : document.getElementById(card.id)?.querySelector(".post-open-link");
        restoredTrigger?.focus({ preventScroll: true });

        if (location.hash !== "#" + card.id) return;
        if (history.state?.bayouPost === card.id) {
            history.back();
        } else {
            const url = new URL(location.href);
            url.hash = "";
            history.replaceState(history.state, "", url);
        }
    }

    function createPostDialog() {
        const dialog = document.createElement("dialog");
        dialog.className = "bayou-post-dialog";
        dialog.setAttribute("aria-labelledby", "bayou-post-dialog-title");
        const header = document.createElement("header");
        const title = document.createElement("h2");
        title.id = "bayou-post-dialog-title";
        title.textContent = "Post";

        const close = document.createElement("button");
        close.type = "button";
        close.className = "bayou-post-close";
        close.setAttribute("aria-label", "Close post");
        close.textContent = "×";
        close.autofocus = true;
        close.addEventListener("click", dismissPostDialog);

        const content = document.createElement("div");
        content.className = "bayou-post-dialog-content";

        header.append(title, close);
        dialog.append(header, content);
        dialog.addEventListener("cancel", event => {
            event.preventDefault();
            dismissPostDialog();
        });
        dialog.addEventListener("click", event => {
            if (event.target === dialog) dismissPostDialog();
        });

        document.body.append(dialog);
        return dialog;
    }

    function displayPostFromLocation(trigger) {
        const id = location.hash.slice(1);
        if (activePost?.card.id === id) return;
        const previousTrigger = activePost?.trigger;
        restoreFeedPost();

        const card = id.startsWith("post-") ? document.getElementById(id) : null;
        if (!card || !masonryGrid?.contains(card)) {
            if (postDialog?.open) postDialog.close();
            previousTrigger?.focus({ preventScroll: true });
            return;
        }

        postDialog ??= createPostDialog();
        const placeholder = document.createElement("div");
        placeholder.className = "post-card-placeholder";
        placeholder.setAttribute("aria-hidden", "true");
        placeholder.style.height = card.getBoundingClientRect().height + "px";
        card.before(placeholder);
        activePost = { card, placeholder, trigger };
        postDialog.querySelector(".bayou-post-dialog-content").replaceChildren(card);
        if (!postDialog.open) postDialog.showModal();
    }

    function enableOpenPost(card, actions) {
        const open = document.createElement("a");
        open.className = "post-open-link";
        open.href = "#" + card.id;
        open.textContent = "Open post";
        actions.append(open);

        card.addEventListener("click", event => {
            if (!masonryGrid.contains(card) || event.defaultPrevented || event.button !== 0) return;
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const control = event.target.closest("a, button, input, video, iframe");
            if (control && control !== open) return;
            if (!control && window.getSelection()?.type === "Range") return;

            event.preventDefault();
            history.pushState({ ...history.state, bayouPost: card.id }, "", open.href);
            displayPostFromLocation(open);
        });
    }

    function enhancePost(card, caption, actions, content) {
        enableOpenPost(card, actions);
        if (!caption) return;

        // Build the enhanced caption separately, so the plain caption remains if it fails.
        const richCaption = caption.cloneNode(false);
        const links = appendPostText(richCaption, content);
        const previews = document.createDocumentFragment();
        for (const url of links) {
            previews.append(createPostLinkPreview(url));
        }
        caption.replaceWith(richCaption, previews);
    }

    window.addEventListener("hashchange", () => displayPostFromLocation());
    window.addEventListener("popstate", () => displayPostFromLocation());

    return { enhancePost, displayPostFromLocation };
})();


/* =========================
   LOAD POSTS
========================= */

async function loadPosts() {
    if (!masonryGrid) return;

    if (!db) {
        masonryGrid.textContent = "Bayou could not connect. Reload the page to try again.";
        console.error("Bayou’s Supabase client did not load.");
        return;
    }

    masonryGrid.textContent = "Loading posts...";

    try {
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

        if (error) throw error;

        if (posts?.length) {
            renderFeedPosts(posts);
        } else {
            await showEmptyFeed();
        }
    } catch (error) {
        console.error("Error loading posts:", error);
        masonryGrid.textContent = "Could not load posts. Reload the page to try again.";
    }
}

async function showEmptyFeed() {
    masonryGrid.textContent = "No posts yet. Be the first to share!";

    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    if (data.session) return;

    const signIn = document.createElement("a");
    signIn.href = "index.html";
    signIn.textContent = "Sign in to Bayou";
    masonryGrid.replaceChildren("No posts are visible in this session. ", signIn, ".");
}

function renderFeedPosts(posts) {
    const cards = document.createDocumentFragment();

    for (const post of posts) {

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
        let caption = null;
        if (post.content) {
            caption = document.createElement("p");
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
        const actions = createLikeButton(post.id);
        card.appendChild(actions);
        cards.appendChild(card);

        try {
            bayouPostFeatures.enhancePost(card, caption, actions, post.content);
        } catch (error) {
            console.warn("Post display options could not load:", error);
        }
    }

    masonryGrid.replaceChildren(cards);
    bayouPostFeatures.displayPostFromLocation();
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

