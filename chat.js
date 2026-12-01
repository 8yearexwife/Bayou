
const client = window.supabaseClient;

let currentUser = null;

// ----------------------------------
// LOAD DASHBOARD
// ----------------------------------

async function loadDashboard() {
    const { data, error } = await client.auth.getUser();

    if (error || !data.user) {
        window.location.href = "index.html";
        return;
    }

    currentUser = data.user;

    const { data: profile } = await client
        .from("profiles")
        .select("username")
        .eq("id", currentUser.id)
        .single();

    if (profile) {
        document.getElementById("welcomeMessage").textContent =
            `Welcome, ${profile.username}!`;

        document.getElementById("usernameDisplay").textContent =
            `@${profile.username}`;
    }

    await loadConversations();
}

// ----------------------------------
// LOG OUT
// ----------------------------------

document.getElementById("logoutButton").addEventListener("click", async () => {
    await client.auth.signOut();
    window.location.href = "index.html";
});

// ----------------------------------
// FRIEND SELECTOR
// ----------------------------------

const friendSelector = document.getElementById("friendSelector");
const friendList = document.getElementById("conversationFriendList");
const selectorMessage = document.getElementById("selectorMessage");

document.getElementById("startConversationButton")
    .addEventListener("click", openFriendSelector);

document.getElementById("closeFriendSelector")
    .addEventListener("click", closeFriendSelector);

document.getElementById("cancelConversationButton")
    .addEventListener("click", closeFriendSelector);

function closeFriendSelector() {
    friendSelector.hidden = true;
    selectorMessage.textContent = "";
}

async function openFriendSelector() {
    friendSelector.hidden = false;
    friendList.innerHTML = "<p>Loading your friends...</p>";
    selectorMessage.textContent = "";

    const { data: requests, error } = await client
        .from("friend_requests")
        .select("sender_id, receiver_id")
        .eq("status", "accepted")
        .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);

    if (error) {
        friendList.innerHTML = "<p>Couldn't load your friends.</p>";
        return;
    }

    const friendIds = [...new Set(
        requests.map(request =>
            request.sender_id === currentUser.id
                ? request.receiver_id
                : request.sender_id
        )
    )];

    if (friendIds.length === 0) {
        friendList.innerHTML = "<p>You don't have any friends yet.</p>";
        return;
    }

    const { data: profiles, error: profileError } = await client
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", friendIds)
        .order("username");

    if (profileError) {
        friendList.innerHTML = "<p>Couldn't load friend profiles.</p>";
        return;
    }

    friendList.innerHTML = "";

    profiles.forEach(profile => {
        const label = document.createElement("label");
        label.className = "conversation-friend-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = profile.id;
        checkbox.name = "conversationFriend";

        const avatar = document.createElement("span");
        avatar.className = "conversation-friend-avatar";

        if (profile.avatar_url) {
            const image = document.createElement("img");
            image.src = profile.avatar_url;
            image.alt = "";
            avatar.appendChild(image);
        } else {
            avatar.textContent = "🐊";
        }

        const username = document.createElement("span");
        username.className = "conversation-friend-name";
        username.textContent = `@${profile.username}`;

        label.append(checkbox, avatar, username);
        friendList.appendChild(label);
    });
}

// ----------------------------------
// CREATE CONVERSATION
// ----------------------------------

document.getElementById("confirmConversationButton")
    .addEventListener("click", createConversation);

async function createConversation() {
    const selectedFriends = [
        ...document.querySelectorAll(
            'input[name="conversationFriend"]:checked'
        )
    ].map(checkbox => checkbox.value);

    if (selectedFriends.length === 0) {
        selectorMessage.textContent = "Please select at least one friend.";
        return;
    }

    const confirmButton =
        document.getElementById("confirmConversationButton");

    confirmButton.disabled = true;
    confirmButton.textContent = "Opening...";

    const { data: conversationId, error } = await client.rpc(
        "create_conversation",
        {
            p_member_ids: selectedFriends,
            p_title: null
        }
    );

    confirmButton.disabled = false;
    confirmButton.textContent = "Okay";

    if (error) {
        selectorMessage.textContent = error.message;
        return;
    }

    window.location.href =
        `conversation.html?id=${encodeURIComponent(conversationId)}`;
}

// ----------------------------------
// LOAD EXISTING CONVERSATIONS
// ----------------------------------

async function loadConversations() {
    const inbox = document.getElementById("inboxContent");

    const { data: memberships, error } = await client
        .from("conversation_members")
        .select("conversation_id")
        .eq("user_id", currentUser.id);

    if (error) {
        inbox.textContent = "Couldn't load your conversations.";
        return;
    }

    if (!memberships || memberships.length === 0) {
        return;
    }

    const conversationIds = memberships.map(
        membership => membership.conversation_id
    );

    const { data: conversations, error: conversationError } = await client
        .from("conversations")
        .select("id, title, is_group, updated_at")
        .in("id", conversationIds)
        .order("updated_at", { ascending: false });

    if (conversationError) {
        inbox.textContent = "Couldn't load your conversations.";
        return;
    }

    inbox.innerHTML = "";

    for (const conversation of conversations) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "conversation-card";

        const { data: members } = await client
            .from("conversation_members")
            .select("user_id")
            .eq("conversation_id", conversation.id);

        const otherIds = (members || [])
            .map(member => member.user_id)
            .filter(id => id !== currentUser.id);

        const { data: profiles } = await client
            .from("profiles")
            .select("username")
            .in("id", otherIds);

        const names = (profiles || [])
            .map(profile => `@${profile.username}`)
            .join(", ");

        const title = document.createElement("strong");
        title.textContent = conversation.title ||
            (conversation.is_group ? "Group conversation" : names);

        const subtitle = document.createElement("span");
        subtitle.textContent = names;

        card.append(title, subtitle);

        card.addEventListener("click", () => {
            window.location.href =
                `conversation.html?id=${encodeURIComponent(conversation.id)}`;
        });

        inbox.appendChild(card);
    }
}

// ----------------------------------
// START
// ----------------------------------

loadDashboard();
