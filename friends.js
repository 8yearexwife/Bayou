
const supabaseClient = window.supabaseClient;

// PAGE ELEMENTS
const searchForm = document.getElementById("userSearchForm");
const searchInput = document.getElementById("userSearch");
const searchResults = document.getElementById("searchResults");
const searchMessage = document.getElementById("searchMessage");

const friendsList = document.getElementById("friendsList");
const friendCount = document.getElementById("friendCount");

const incomingRequests = document.getElementById("incomingRequests");
const requestCount = document.getElementById("requestCount");

// CREATE CLICKABLE PROFILE USERNAME
function createProfileLink(username) {
    const link = document.createElement("a");

    link.textContent = "@" + username;
    link.href = "profile.html?username=" + encodeURIComponent(username);
    link.className = "profile-username-link";

    return link;
}

// CURRENT USER
async function getCurrentUser() {
    const { data, error } = await supabaseClient.auth.getUser();

    if (error || !data.user) {
        console.error(error);
        return null;
    }

    return data.user;
}


// SEARCH USERS
searchForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = searchInput.value.trim();
    if (!username) return;

    searchMessage.textContent = "Searching...";
    searchResults.innerHTML = "";

    const user = await getCurrentUser();

    if (!user) {
        searchMessage.textContent = "Please log in again.";
        return;
    }

    const { data: users, error } = await supabaseClient
        .from("profiles")
        .select("id, username, bio, avatar_url")
        .ilike("username", `%${username}%`)
        .neq("id", user.id)
        .limit(20);

    if (error) {
        console.error(error);
        searchMessage.textContent = "Couldn't search for users.";
        return;
    }

    if (!users.length) {
        searchMessage.textContent = "No users found.";
        return;
    }

    searchMessage.textContent = `${users.length} user(s) found.`;

    for (const foundUser of users) {
        const card = document.createElement("div");
        card.className = "user-result";

       const name = document.createElement("h3");
name.appendChild(createProfileLink(foundUser.username));

        const bio = document.createElement("p");
        bio.textContent = foundUser.bio || "Bayou member";

        const sendButton = document.createElement("button");
        sendButton.type = "button";
        sendButton.className = "send-friend-button";
        sendButton.textContent = "＋ Add Friend";

        sendButton.addEventListener("click", async () => {
            sendButton.disabled = true;
            sendButton.textContent = "Sending...";

            const { error } = await supabaseClient
                .from("friend_requests")
                .insert({
                    sender_id: user.id,
                    receiver_id: foundUser.id
                });

            if (error) {
                console.error(error);
                searchMessage.textContent =
                    error.code === "23505"
                        ? "A request already exists."
                        : error.message;

                sendButton.disabled = false;
                sendButton.textContent = "＋ Add Friend";
                return;
            }

            sendButton.textContent = "Request Sent ✓";
        });

        card.append(name, bio, sendButton);
        searchResults.appendChild(card);
    }
});


// LOAD FRIENDS
async function loadFriends() {
    const user = await getCurrentUser();
    if (!user || !friendsList) return;

    const { data: requests, error } = await supabaseClient
        .from("friend_requests")
        .select("id, sender_id, receiver_id")
        .eq("status", "accepted")
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`);

    if (error) {
        console.error(error);
        friendsList.textContent = "Couldn't load your mutuals.";
        return;
    }

    const friendIds = requests.map(request =>
        request.sender_id === user.id
            ? request.receiver_id
            : request.sender_id
    );

    friendCount.textContent = friendIds.length;
    friendsList.innerHTML = "";

    if (!friendIds.length) {
        friendsList.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">🐊</span>
                <p>Once you make some connections, they'll show up here.</p>
            </div>
        `;
        return;
    }

    const { data: profiles, error: profileError } =
        await supabaseClient
            .from("profiles")
            .select("id, username, bio, avatar_url")
            .in("id", friendIds);

    if (profileError) {
        console.error(profileError);
        friendsList.textContent = "Couldn't load friend profiles.";
        return;
    }

    for (const profile of profiles) {
        const card = document.createElement("div");
        card.className = "friend-card";

       const name = document.createElement("h3");
name.appendChild(createProfileLink(profile.username));

        const bio = document.createElement("p");
        bio.textContent = profile.bio || "Creative on Bayou";

        const actions = document.createElement("div");
        actions.className = "friend-actions";

        const unfriendButton = document.createElement("button");
        unfriendButton.textContent = "Unfriend";
        unfriendButton.className = "unfriend-button";

        unfriendButton.addEventListener("click", async () => {
            if (!confirm(`Unfriend @${profile.username}?`)) return;

            const { error } = await supabaseClient
                .from("friend_requests")
                .delete()
                .eq("status", "accepted")
                .or(
                    `and(sender_id.eq.${user.id},receiver_id.eq.${profile.id}),and(sender_id.eq.${profile.id},receiver_id.eq.${user.id})`
                );

            if (error) {
                console.error(error);
                alert("Couldn't remove friend: " + error.message);
                return;
            }

            await loadFriends();
        });

        const blockButton = document.createElement("button");
        blockButton.textContent = "Block";
        blockButton.className = "block-button";

        blockButton.addEventListener("click", async () => {
            if (!confirm(`Block @${profile.username}?`)) return;

            const { error } = await supabaseClient
                .from("user_blocks")
                .insert({
                    blocker_id: user.id,
                    blocked_id: profile.id
                });

            if (error) {
                console.error(error);
                alert("Couldn't block user: " + error.message);
                return;
            }

            const { error: friendshipError } = await supabaseClient
                .from("friend_requests")
                .delete()
                .eq("status", "accepted")
                .or(
                    `and(sender_id.eq.${user.id},receiver_id.eq.${profile.id}),and(sender_id.eq.${profile.id},receiver_id.eq.${user.id})`
                );

            if (friendshipError) {
                console.error(friendshipError);
                alert("User blocked, but the friendship couldn't be removed.");
            }

            await loadFriends();
        });

        const reportButton = document.createElement("button");
        reportButton.textContent = "Report";
        reportButton.className = "report-button";

        reportButton.addEventListener("click", async () => {
            const reason = prompt(
                "Why are you reporting this user?\n\nEnter a reason:"
            );

            if (!reason || !reason.trim()) return;

            const details = prompt("Additional details (optional):") || "";

            const { error } = await supabaseClient
                .from("user_reports")
                .insert({
                    reporter_id: user.id,
                    reported_user_id: profile.id,
                    reason: reason.trim(),
                    details: details.trim()
                });

            if (error) {
                console.error(error);
                alert("Couldn't submit report: " + error.message);
                return;
            }

            alert("Report submitted. Thank you.");
        });

        actions.append(unfriendButton, blockButton, reportButton);
        card.append(name, bio, actions);
        friendsList.appendChild(card);
    }
}


// LOAD INCOMING REQUESTS
async function loadIncomingRequests() {
    const user = await getCurrentUser();
    if (!user || !incomingRequests) return;

    const { data: requests, error } = await supabaseClient
        .from("friend_requests")
        .select("id, sender_id")
        .eq("receiver_id", user.id)
        .eq("status", "pending");

    if (error) {
        console.error(error);
        incomingRequests.textContent = "Couldn't load requests.";
        return;
    }

    requestCount.textContent = requests.length;
    incomingRequests.innerHTML = "";

    if (!requests.length) {
        incomingRequests.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">💌</span>
                <p>No incoming requests just yet.</p>
            </div>
        `;
        return;
    }

    for (const request of requests) {
        const { data: profile, error: profileError } =
            await supabaseClient
                .from("profiles")
                .select("username, bio")
                .eq("id", request.sender_id)
                .single();

        if (profileError) {
            console.error(profileError);
            continue;
        }

        const card = document.createElement("div");
        card.className = "request-card";

        const name = document.createElement("h3");
name.appendChild(createProfileLink(profile.username));

        const bio = document.createElement("p");
        bio.textContent = profile.bio || "Creative on Bayou";

        const actions = document.createElement("div");
        actions.className = "request-actions";

        const accept = document.createElement("button");
        accept.textContent = "Accept";
        accept.addEventListener("click", () => {
            respondToRequest(request.id, "accepted");
        });

        const decline = document.createElement("button");
        decline.textContent = "Decline";
        decline.addEventListener("click", () => {
            respondToRequest(request.id, "declined");
        });

        actions.append(accept, decline);
        card.append(name, bio, actions);
        incomingRequests.appendChild(card);
    }
}


// ACCEPT OR DECLINE
async function respondToRequest(requestId, status) {
    const { error } = await supabaseClient
        .from("friend_requests")
        .update({ status })
        .eq("id", requestId);

    if (error) {
        console.error(error);
        alert("Couldn't update request: " + error.message);
        return;
    }

    await loadIncomingRequests();
    await loadFriends();
}


// INITIALIZE
async function initializeFriendsPage() {
    if (!supabaseClient) {
        console.error("Supabase client not found.");
        return;
    }

    await loadFriends();
    await loadIncomingRequests();
}

initializeFriendsPage();

