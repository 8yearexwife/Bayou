
const client = window.supabaseClient;
const expressions = window.bayouChatExpressions;

const chatroom = document.querySelector(".chatroom");
const conversationId = new URLSearchParams(window.location.search).get("id");

const conversationTitle = document.getElementById("conversationTitle");
const conversationSubtitle = document.getElementById("conversationSubtitle");
const messageList = document.getElementById("messageList");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const sendMessageButton = document.getElementById("sendMessageButton");
const conversationStatus = document.getElementById("conversationStatus");

const conversationList = document.getElementById("conversationList");
const conversationMembers = document.getElementById("conversationMembers");
const memberCount = document.getElementById("memberCount");

const toggleConversationSidebar = document.getElementById("toggleConversationSidebar");
const toggleMobileConversations = document.getElementById("toggleMobileConversations");
const toggleMembersSidebar = document.getElementById("toggleMembersSidebar");
const closeMembersSidebar = document.getElementById("closeMembersSidebar");
const sidebarBackdrop = document.getElementById("sidebarBackdrop");

let currentUser = null;
let currentProfile = null;
let activeChannel = null;
let memberProfiles = [];
let replyingTo = null;

const replyPreview =
    document.getElementById("replyPreview");

const replyUsername =
    document.getElementById("replyUsername");

const replyContent =
    document.getElementById("replyContent");

const cancelReplyButton =
    document.getElementById("cancelReplyButton");


/* STARTUP */

async function startConversationPage() {
    if (!conversationId) {
        window.location.href = "chat.html";
        return;
    }

    const { data, error } = await client.auth.getUser();

    if (error || !data.user) {
        window.location.href = "index.html";
        return;
    }

    currentUser = data.user;

    const { data: profile } = await client
        .from("profiles")
        .select("id, username, avatar_url")
        .eq("id", currentUser.id)
        .single();

    currentProfile = profile;

    await loadConversation();
await loadConversationSidebar();
await loadMessages();
subscribeToMessages();

setupTypingIndicator().catch(console.error);
}


/* LOAD CURRENT CONVERSATION */

async function loadConversation() {
    const { data: conversation, error } = await client
        .from("conversations")
        .select("id, is_group, title")
        .eq("id", conversationId)
        .single();

    if (error || !conversation) {
        conversationStatus.textContent =
            "We couldn't find this conversation or you don't have access to it.";
        return;
    }

    const { data: members, error: memberError } = await client
        .from("conversation_members")
        .select("user_id")
        .eq("conversation_id", conversationId);

    if (memberError || !members) {
        conversationStatus.textContent = "Couldn't load conversation members.";
        return;
    }

    const memberIds = members.map(member => member.user_id);

    const { data: profiles } = await client
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", memberIds);

    memberProfiles = profiles || [];

    const otherMembers = memberProfiles.filter(
        profile => profile.id !== currentUser.id
    );

    let title = conversation.title;

    if (!title) {
        title = otherMembers
            .map(profile => profile.username)
            .join(", ");
    }

    conversationTitle.textContent = title || "Your conversation";
    conversationSubtitle.textContent =
        `${members.length} ${members.length === 1 ? "member" : "members"} in this conversation`;

    renderMembers(memberProfiles);
}


/* MEMBER LIST */

function renderMembers(profiles) {
    conversationMembers.innerHTML = "";

    memberCount.textContent =
        `${profiles.length} ${profiles.length === 1 ? "member" : "members"}`;

    profiles.forEach(profile => {
        const item = document.createElement("div");
        item.className = "member-card";

        const avatar = document.createElement("div");
        avatar.className = "member-avatar";

        if (profile.avatar_url) {
            const image = document.createElement("img");
            image.src = profile.avatar_url;
            image.alt = "";
            avatar.appendChild(image);
        } else {
            avatar.textContent = profile.username?.charAt(0).toUpperCase() || "?";
        }

        const details = document.createElement("div");
        details.className = "member-details";

        const name = document.createElement("span");
        name.className = "member-name";
        name.textContent = profile.username || "Bayou member";

        const label = document.createElement("span");
        label.className = "member-label";
        label.textContent =
            profile.id === currentUser.id ? "You" : "Member";

        details.append(name, label);
        item.append(avatar, details);
        conversationMembers.appendChild(item);
    });
}


/* LOAD CONVERSATION LIST */

async function loadConversationSidebar() {
    const { data: memberships, error } = await client
        .from("conversation_members")
        .select("conversation_id")
        .eq("user_id", currentUser.id);

    if (error || !memberships) {
        conversationList.textContent = "Couldn't load conversations.";
        return;
    }

    const ids = [...new Set(memberships.map(item => item.conversation_id))];

    if (ids.length === 0) {
        conversationList.textContent = "No conversations yet.";
        return;
    }

    const { data: conversations, error: conversationError } = await client
        .from("conversations")
        .select("id, is_group, title, updated_at")
        .in("id", ids)
        .order("updated_at", { ascending: false });

    if (conversationError || !conversations) {
        conversationList.textContent = "Couldn't load conversations.";
        return;
    }

    const { data: allMembers } = await client
        .from("conversation_members")
        .select("conversation_id, user_id")
        .in("conversation_id", ids);

    const profileIds = [
        ...new Set((allMembers || []).map(member => member.user_id))
    ];

    const { data: profiles } = await client
        .from("profiles")
        .select("id, username")
        .in("id", profileIds);

    conversationList.innerHTML = "";

    conversations.forEach(conversation => {
        const conversationMemberIds = (allMembers || [])
            .filter(member => member.conversation_id === conversation.id)
            .map(member => member.user_id);

        const otherNames = (profiles || [])
            .filter(profile =>
                conversationMemberIds.includes(profile.id) &&
                profile.id !== currentUser.id
            )
            .map(profile => profile.username);

        const title = conversation.title ||
            otherNames.join(", ") ||
            "Your conversation";

        const button = document.createElement("button");
        button.className = "conversation-list-item";

        if (conversation.id === conversationId) {
            button.classList.add("active");
        }

        const name = document.createElement("span");
        name.className = "conversation-list-name";
        name.textContent = title;

        const preview = document.createElement("span");
        preview.className = "conversation-list-preview";
        preview.textContent = conversation.is_group
            ? "Group conversation"
            : "Private conversation";

        button.append(name, preview);

        button.addEventListener("click", () => {
            window.location.href =
                `conversation.html?id=${conversation.id}`;
        });

        conversationList.appendChild(button);
    });
}


/* LOAD MESSAGES */

async function loadMessages() {
    const { data: messages, error } = await client
        .from("messages")
        .select("id, conversation_id, sender_id, content, created_at, edited_at, reply_to_id")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

    if (error) {
        conversationStatus.textContent = "Couldn't load messages.";
        return;
    }

    const senderIds = [...new Set(messages.map(message => message.sender_id))];

    let senderProfiles = [];

    if (senderIds.length > 0) {
        const { data: profiles } = await client
            .from("profiles")
            .select("id, username, avatar_url")
            .in("id", senderIds);

        senderProfiles = profiles || [];
    }

    messageList.innerHTML = "";

    if (messages.length === 0) {
        const welcome = document.createElement("div");
        welcome.className = "chatroom-welcome";

        const gator = document.createElement("div");
        gator.className = "welcome-gator";
        gator.textContent = "🐊";

        const heading = document.createElement("h2");
        heading.textContent = "Welcome to the bayou.";

        const paragraph = document.createElement("p");
        paragraph.textContent = "This is where your conversation begins.";

        welcome.append(gator, heading, paragraph);
        messageList.appendChild(welcome);
        return;
    }

    messages.forEach(message => {
        const sender = senderProfiles.find(
            profile => profile.id === message.sender_id
        );

        renderMessage(message, sender);
    });

    scrollToBottom();
}


/* DISPLAY ONE MESSAGE */


function renderMessage(message, sender) {
    const isOwnMessage = message.sender_id === currentUser.id;

    const wrapper = document.createElement("article");
    wrapper.className = isOwnMessage ? "message own-message" : "message";
    wrapper.dataset.messageId = message.id;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";

    if (sender?.avatar_url) {
        const image = document.createElement("img");
        image.src = sender.avatar_url;
        image.alt = "";
        avatar.appendChild(image);
    } else {
        avatar.textContent =
            sender?.username?.charAt(0).toUpperCase() || "?";
    }

    const content = document.createElement("div");
    content.className = "message-content";

    const header = document.createElement("div");
    header.className = "message-meta";

    const username = document.createElement("strong");
    username.textContent = sender?.username || "Bayou member";

    const time = document.createElement("time");
    const date = new Date(message.created_at);

    time.dateTime = message.created_at;
    time.textContent = date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
    });

   const editedLabel = document.createElement("span");
editedLabel.className = "edited-label";
editedLabel.textContent = "· edited";
editedLabel.hidden = !message.edited_at;

header.append(username, time, editedLabel);

    const text = document.createElement("p");
    text.className = "message-text";
    if (expressions) {
        expressions.renderMessageBody(text, message.content);
    } else {
        text.textContent = message.content;
    }

    if (message.reply_to_id) {
    const quote = createReplyQuote(message.reply_to_id);
    content.appendChild(quote);
}

content.append(header, text);

    // Delete button appears only on your own messages.
    if (isOwnMessage) {
        const actions = document.createElement("div");
        actions.className = "message-actions";

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-message-button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteMessage(message.id, wrapper);
        });

        const editButton = document.createElement("button");

editButton.type = "button";
editButton.className = "edit-message-button";
editButton.textContent = "Edit";

editButton.addEventListener("click", () => {
    editMessage(message, wrapper);
});

actions.append(editButton, deleteButton);
        content.appendChild(actions);
    }

    /* REPLY BUTTON */

let replyActions = content.querySelector(".message-actions");

if (!replyActions) {
    replyActions = document.createElement("div");
    replyActions.className = "message-actions";
    content.appendChild(replyActions);
}

const replyButton = document.createElement("button");

replyButton.type = "button";
replyButton.className = "reply-message-button";
replyButton.textContent = "Reply";

replyButton.addEventListener("click", () => {
    selectReply(message, sender);
});

replyActions.prepend(replyButton);
    wrapper.append(avatar, content);
    messageList.appendChild(wrapper);
}


/* SEND MESSAGE */

async function sendConversationMessage(content, draft) {
    if (!content || !currentUser || sendMessageButton.disabled) return false;

    sendMessageButton.disabled = true;
conversationStatus.textContent = "";

const pendingReply = replyingTo;
    try {
        try {
            const { error } = await client
                .from("messages")
               .insert({
                conversation_id: conversationId,
                sender_id: currentUser.id,
                content,
                reply_to_id: pendingReply?.id || null
            });

            if (error) throw error;
        } catch (error) {
            console.error("Message could not be sent:", error);
            conversationStatus.textContent =
                "Your message couldn't be sent. Please try again.";
            return false;
        }

if (replyingTo === pendingReply) {
    clearReply();
}
        if (draft !== undefined && messageInput.value === draft) {
            messageInput.value = "";
            messageInput.style.height = "auto";
        }

        try {
            await loadMessages();
            await client
                .from("conversations")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", conversationId);
        } catch (error) {
            console.error("Message sent, but the conversation could not refresh:", error);
            conversationStatus.textContent = "Message sent. Reload to refresh the conversation.";
        }

        return true;
    } finally {
        sendMessageButton.disabled = false;
    }
}

messageForm.addEventListener("submit", event => {
    event.preventDefault();
    const draft = messageInput.value;
    void sendConversationMessage(draft.trim(), draft);
});

expressions?.setupPicker({
    input: messageInput,
    status: conversationStatus,
    sendSticker: sendConversationMessage
});


/* ENTER TO SEND, SHIFT + ENTER FOR NEW LINE */

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        messageForm.requestSubmit();
    }
});

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height =
        `${Math.min(messageInput.scrollHeight, 130)}px`;
});


/* REALTIME MESSAGE UPDATES */


function subscribeToMessages() {
    if (activeChannel) {
        client.removeChannel(activeChannel);
    }

    activeChannel = client
        .channel(`conversation-${conversationId}`)
        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "messages",
                filter: `conversation_id=eq.${conversationId}`
            },
            (payload) => {
                const message = payload.new;

                // Avoid displaying a message twice.
                if (document.querySelector(`[data-message-id="${message.id}"]`)) {
                    return;
                }

                const sender = memberProfiles.find(
                    profile => profile.id === message.sender_id
                );

                renderMessage(message, sender);
                scrollToBottom();
            }
        )
        .on(
    "postgres_changes",
    {
        event: "UPDATE",
        schema: "public",
        table: "messages",
        filter: `conversation_id=eq.${conversationId}`
    },
    payload => {

        const updatedMessage = payload.new;

        const existingMessage = messageList.querySelector(
            `[data-message-id="${updatedMessage.id}"]`
        );

        if (!existingMessage) return;

        // Preserve an editor that is currently open.
        if (existingMessage.querySelector(".message-edit-box")) {
            return;
        }

        const sender = memberProfiles.find(
            profile => profile.id === updatedMessage.sender_id
        );

        renderMessage(updatedMessage, sender);

        const replacement = messageList.lastElementChild;

        existingMessage.replaceWith(replacement);

    }
)
        .subscribe((status) => {
            if (status === "SUBSCRIBED") {
                console.log("Bayou live messaging connected.");
            } else if (status === "CHANNEL_ERROR") {
                console.error("Bayou messaging connection failed.");
            }
        });
}



/* SIDEBAR CONTROLS */

toggleConversationSidebar.addEventListener("click", () => {
    if (window.innerWidth <= 650) {
        chatroom.classList.remove("mobile-left-open");
    } else {
        chatroom.classList.toggle("left-collapsed");
    }
});

toggleMobileConversations.addEventListener("click", () => {
    chatroom.classList.add("mobile-left-open");
    chatroom.classList.remove("mobile-right-open");
});

toggleMembersSidebar.addEventListener("click", () => {
    if (window.innerWidth <= 650) {
        chatroom.classList.add("mobile-right-open");
        chatroom.classList.remove("mobile-left-open");
    } else {
        chatroom.classList.toggle("right-collapsed");
    }
});

closeMembersSidebar.addEventListener("click", () => {
    if (window.innerWidth <= 650) {
        chatroom.classList.remove("mobile-right-open");
    } else {
        chatroom.classList.add("right-collapsed");
    }
});

sidebarBackdrop.addEventListener("click", () => {
    chatroom.classList.remove("mobile-left-open", "mobile-right-open");
});


/* HELPERS */

function scrollToBottom() {
    messageList.scrollTop = messageList.scrollHeight;
}


/* CLEANUP */

window.addEventListener("beforeunload", () => {
    if (activeChannel) {
        client.removeChannel(activeChannel);
    }
});


startConversationPage();


async function deleteMessage(messageId, messageElement) {
    const confirmed = confirm("Delete this message? This cannot be undone.");

    if (!confirmed) return;

    const { error } = await client
        .from("messages")
        .delete()
        .eq("id", messageId)
        .eq("sender_id", currentUser.id);

    if (error) {
        conversationStatus.textContent = "Couldn't delete that message.";
        return;
    }

    messageElement.remove();
}

/* ==========================================
   BAYOU REALTIME TYPING INDICATORS
========================================== */

const typingIndicator =
    document.getElementById("typingIndicator");

const typingText =
    document.getElementById("typingText");

let typingChannel = null;
let typingConnected = false;
let typingTimer = null;
let lastTypingBroadcast = 0;
let isTyping = false;

const typingUsers = new Map();


/* DISPLAY TYPING USERS */

function renderTypingUsers() {

    const names = [...typingUsers.values()]
        .map(user => user.username);

    typingIndicator.hidden = names.length === 0;

    if (names.length === 0) {
        typingText.textContent = "";
    } else if (names.length === 1) {
        typingText.textContent =
            `@${names[0]} is typing...`;
    } else if (names.length === 2) {
        typingText.textContent =
            `@${names[0]} and @${names[1]} are typing...`;
    } else {
        typingText.textContent =
            `${names.length} people are typing...`;
    }
}


/* REMOVE TYPING USER */

function removeTypingUser(userId) {

    const user = typingUsers.get(userId);

    if (user) {
        clearTimeout(user.timeout);
    }

    typingUsers.delete(userId);

    renderTypingUsers();
}


/* CONNECT TYPING CHANNEL */

async function setupTypingIndicator() {

    if (
        !currentUser ||
        !conversationId ||
        !typingIndicator ||
        !typingText ||
        !memberProfiles.some(
            profile => profile.id === currentUser.id
        )
    ) return;

    await client.realtime.setAuth();

    typingChannel = client.channel(
        `typing-${conversationId}`,
        {
            config: {
                private: true,
                broadcast: {
                    self: false
                }
            }
        }
    );

    typingChannel.on(
        "broadcast",
        { event: "typing" },
        ({ payload }) => {

            if (
                !payload?.userId ||
                payload.userId === currentUser.id
            ) return;

            const profile = memberProfiles.find(
                member => member.id === payload.userId
            );

            if (!profile) return;

            removeTypingUser(payload.userId);

            if (payload.typing !== true) return;

            const timeout = setTimeout(() => {
                removeTypingUser(payload.userId);
            }, 3000);

            typingUsers.set(payload.userId, {
                username: profile.username || "Bayou member",
                timeout
            });

            renderTypingUsers();
        }
    );

    typingChannel.subscribe(status => {

        typingConnected = status === "SUBSCRIBED";

        if (typingConnected) {
            console.log("Bayou typing connected.");
        } else if (status === "CHANNEL_ERROR") {
            console.error("Bayou typing connection failed.");
        }

    });
}


/* BROADCAST TYPING ACTIVITY */

function broadcastTyping(typing) {

    if (!typingChannel || !typingConnected) return;

    void typingChannel.send({
        type: "broadcast",
        event: "typing",
        payload: {
            userId: currentUser.id,
            typing
        }
    }).catch(console.error);
}


/* STOP TYPING */

function stopTyping() {

    clearTimeout(typingTimer);

    if (isTyping) {
        broadcastTyping(false);
    }

    isTyping = false;
    lastTypingBroadcast = 0;
}


/* DETECT INPUT */

messageInput.addEventListener("input", () => {

    if (!typingConnected) return;

    if (!messageInput.value.trim()) {
        stopTyping();
        return;
    }

    const now = Date.now();

    if (!isTyping || now - lastTypingBroadcast >= 1000) {

        broadcastTyping(true);

        lastTypingBroadcast = now;
        isTyping = true;
    }

    clearTimeout(typingTimer);

    typingTimer = setTimeout(() => {
        stopTyping();
    }, 3000);

});


/* STOP WHEN SENDING OR LEAVING */

messageForm.addEventListener("submit", stopTyping);

messageInput.addEventListener("blur", stopTyping);

window.addEventListener("pagehide", () => {

    stopTyping();

    typingConnected = false;

    if (typingChannel) {
        client.removeChannel(typingChannel);
    }

    typingUsers.forEach(user => {
        clearTimeout(user.timeout);
    });

    typingUsers.clear();

});

/* ==================================
   BAYOU MESSAGE EDITING
================================== */

async function editMessage(message, wrapper) {

    if (message.sender_id !== currentUser.id) return;

    if (wrapper.querySelector(".message-edit-box")) return;

    const messageText = wrapper.querySelector(".message-text");
    const actions = wrapper.querySelector(".message-actions");

    const editor = document.createElement("div");
    editor.className = "message-edit-box";

    const input = document.createElement("textarea");

    input.className = "message-edit-input";
    input.value = message.content;
    input.maxLength = 5000;
    input.rows = 3;

    const buttons = document.createElement("div");
    buttons.className = "message-edit-actions";

    const save = document.createElement("button");
    save.type = "button";
    save.className = "save-edit-button";
    save.textContent = "Save";

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "cancel-edit-button";
    cancel.textContent = "Cancel";

    buttons.append(save, cancel);
    editor.append(input, buttons);

    messageText.hidden = true;
    actions.hidden = true;

    messageText.after(editor);

    input.focus();

    function closeEditor() {
        editor.remove();
        messageText.hidden = false;
        actions.hidden = false;
    }

    cancel.addEventListener("click", closeEditor);

    save.addEventListener("click", async () => {

        const newContent = input.value.trim();

        if (!newContent) {
            input.focus();
            return;
        }

        if (newContent === message.content) {
            closeEditor();
            return;
        }

        save.disabled = true;
        cancel.disabled = true;
        save.textContent = "Saving...";

        const { data, error } = await client
            .from("messages")
            .update({
                content: newContent,
                edited_at: new Date().toISOString()
            })
            .eq("id", message.id)
            .eq("sender_id", currentUser.id)
            .eq("conversation_id", conversationId)
            .select()
            .single();

        if (error || !data) {

            conversationStatus.textContent =
                "Couldn't edit your message.";

            save.disabled = false;
            cancel.disabled = false;
            save.textContent = "Save";

            return;
        }

        Object.assign(message, data);

        messageText.replaceChildren();

        if (expressions) {
            expressions.renderMessageBody(
                messageText,
                data.content
            );
        } else {
            messageText.textContent = data.content;
        }

        wrapper.querySelector(".edited-label").hidden = false;

        conversationStatus.textContent = "";

        closeEditor();

    });

}

/* ==========================================
   BAYOU MESSAGE REPLIES
========================================== */


/* SELECT MESSAGE TO REPLY TO */

function selectReply(message, sender) {

    replyingTo = {
        id: message.id,
        username: sender?.username || "Bayou member",
        content: message.content
    };

    replyUsername.textContent =
        `Replying to @${replyingTo.username}`;

    renderReplyPreview(
        replyContent,
        replyingTo.content
    );

    replyPreview.hidden = false;

    messageInput.placeholder = "Write a reply...";

    messageInput.focus();

}


/* RENDER PREVIEW */

function renderReplyPreview(element, content) {

    element.replaceChildren();

    if (expressions) {
        expressions.renderMessageBody(
            element,
            content || ""
        );
    } else {
        element.textContent = content || "";
    }

}


/* CANCEL REPLY */

function clearReply() {

    replyingTo = null;

    replyPreview.hidden = true;

    replyUsername.textContent = "";

    replyContent.replaceChildren();

    messageInput.placeholder = "Write a message...";

}

cancelReplyButton.addEventListener(
    "click",
    clearReply
);


/* PRESS ESCAPE TO CANCEL */

messageInput.addEventListener("keydown", event => {

    if (event.key === "Escape" && replyingTo) {

        event.preventDefault();

        clearReply();

    }

});


/* CREATE QUOTED MESSAGE */

function createReplyQuote(messageId) {

    const quote = document.createElement("button");

    quote.type = "button";
    quote.className = "message-reply-quote";
    quote.dataset.replyTo = messageId;

    const username = document.createElement("strong");
    username.className = "reply-quote-username";
    username.textContent = "Loading reply...";

    const preview = document.createElement("div");
    preview.className = "reply-quote-content";

    quote.append(username, preview);

    quote.addEventListener("click", () => {

        jumpToMessage(messageId);

    });

    void loadReplyQuote(
        messageId,
        username,
        preview
    );

    return quote;

}


/* LOAD ORIGINAL MESSAGE */

async function loadReplyQuote(
    messageId,
    username,
    preview
) {

    const { data: original, error } = await client
        .from("messages")
        .select("id, sender_id, content")
        .eq("id", messageId)
        .eq("conversation_id", conversationId)
        .maybeSingle();

    if (error || !original) {

        username.textContent =
            "Message unavailable";

        preview.textContent =
            "The original message could not be loaded.";

        return;

    }

    const sender = memberProfiles.find(
        profile => profile.id === original.sender_id
    );

    username.textContent =
        `@${sender?.username || "Bayou member"}`;

    renderReplyPreview(
        preview,
        original.content
    );

}


/* JUMP TO ORIGINAL MESSAGE */

function jumpToMessage(messageId) {

    const original = messageList.querySelector(
        `[data-message-id="${CSS.escape(String(messageId))}"]`
    );

    if (!original) {

        conversationStatus.textContent =
            "The original message is no longer available here.";

        return;

    }

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    original.scrollIntoView({
        behavior: reducedMotion ? "instant" : "smooth",
        block: "center"
    });

    original.classList.add("message-highlight");

    setTimeout(() => {

        original.classList.remove(
            "message-highlight"
        );

    }, 2000);

}

