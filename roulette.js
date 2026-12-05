/* ==============================
   BAYOU ROULETTE
============================== */

const client = window.supabaseClient;

const $ = id => document.getElementById(id);

const wheel = $("rouletteWheel");
const spinButton = $("spinButton");
const cancelSearch = $("cancelSearch");
const rouletteStatus = $("rouletteStatus");
const rouletteLobby = $("rouletteLobby");
const rouletteChat = $("rouletteChat");
const messageInput = $("rouletteMessageInput");
const sendButton = $("sendRouletteMessage");
const messages = $("rouletteMessages");
const connectionStatus = $("connectionStatus");
const systemMessage = $("rouletteSystemMessage");
const revealButton = $("revealProfile");
const reportDialog = $("rouletteReportDialog");

let rotation = 0;
let isSearching = false;
let activeSessionId = null;
let searchTimer = null;
let messageTimer = null;
let searchBusy = false;
let pollBusy = false;
let actionBusy = false;
let myConsent = false;
let profileRevealed = false;
let generation = 0;
let lastMessages = "";


/* ==============================
   DATABASE HELPER
============================== */

async function rpc(name, params = {}) {

    const { data, error } =
        await client.rpc(name, params);

    if (error) throw error;

    return data;

}


/* ==============================
   AUTHENTICATION
============================== */

async function initializeRoulette() {

    spinButton.disabled = true;

    try {

        if (!client) {
            throw new Error("Supabase client unavailable");
        }

        const { data, error } =
            await client.auth.getUser();

        if (error || !data.user) {

            window.location.href = "index.html";
            return;

        }

        spinButton.disabled = false;

    } catch (error) {

        console.error(error);

        rouletteStatus.textContent =
            "Unable to connect to Bayou.";

    }

}


/* ==============================
   SPIN THE WHEEL
============================== */

function startSearch() {

    if (isSearching || actionBusy || activeSessionId) return;

    generation++;
    isSearching = true;

    spinButton.disabled = true;
    spinButton.textContent = "Searching...";

    cancelSearch.hidden = false;

    rouletteStatus.textContent =
        "Looking for someone new...";

    rotation += 1800 + Math.floor(Math.random() * 360);

    wheel.style.transform = `rotate(${rotation}deg)`;

    findMatch();

    searchTimer = setInterval(findMatch, 3000);

}


/* ==============================
   FIND A MATCH
============================== */

async function findMatch() {

    if (!isSearching || searchBusy || actionBusy) return;

    searchBusy = true;

    const currentGeneration = generation;

    try {

        const data = await rpc("roulette_matchmake");

        if (
            !isSearching ||
            currentGeneration !== generation
        ) return;

        if (data.status === "matched") {

            openConversation(data.session_id);

        } else if (data.status === "ineligible") {

            resetSearch();

            rouletteStatus.textContent =
                "Roulette is currently limited to approved beta testers.";

        } else {

            rouletteStatus.textContent =
                "Searching for an available participant...";

        }

    } catch (error) {

        console.error(error);

        if (currentGeneration === generation) {

            rouletteStatus.textContent =
                "Connection interrupted. Retrying...";

        }

    } finally {

        searchBusy = false;

    }

}


/* ==============================
   RESET SEARCH
============================== */

function resetSearch() {

    generation++;
    isSearching = false;

    clearInterval(searchTimer);

    searchTimer = null;

    spinButton.disabled = actionBusy;
    spinButton.textContent = "Spin the wheel";

    cancelSearch.hidden = true;

}


/* ==============================
   CANCEL SEARCH
============================== */

async function cancelMatchmaking() {

    if (actionBusy) return;

    actionBusy = true;

    resetSearch();

    try {

        // Wait for any outstanding matchmaking request.

        while (searchBusy) {

            await new Promise(resolve =>
                setTimeout(resolve, 100)
            );

        }

        await rpc("roulette_cancel_search");

        rouletteStatus.textContent =
            "Search cancelled.";

    } catch (error) {

        console.error(error);

        rouletteStatus.textContent =
            "Cancellation could not be confirmed. Try again.";

        cancelSearch.hidden = false;

    } finally {

        actionBusy = false;
        spinButton.disabled = !cancelSearch.hidden;

    }

}


/* ==============================
   OPEN ANONYMOUS CONVERSATION
============================== */

function openConversation(sessionId) {

    resetSearch();

    activeSessionId = sessionId;

    myConsent = false;
    profileRevealed = false;
    lastMessages = "";

    rouletteLobby.hidden = true;
    rouletteChat.hidden = false;

    $("anonymousName").textContent = "Anonymous";

    connectionStatus.textContent = "Connected";

    systemMessage.textContent =
        "You are now chatting anonymously. Stay respectful and keep personal information private.";

    messages.replaceChildren();

    messageInput.value = "";
    messageInput.disabled = false;
    sendButton.disabled = false;

    revealButton.disabled = false;
    revealButton.textContent = "Reveal Profile";

    $("blockMatch").disabled = false;
    $("reportMatch").disabled = false;

    clearInterval(messageTimer);

    pollConversation();

    messageTimer = setInterval(
        pollConversation,
        2000
    );

}


/* ==============================
   LIVE MESSAGE DELIVERY
============================== */

async function pollConversation() {

    if (!activeSessionId || pollBusy || actionBusy) return;

    pollBusy = true;

    const sessionId = activeSessionId;

    try {

        const data = await rpc(
            "roulette_get_messages",
            {
                p_session_id: sessionId
            }
        );

        if (sessionId !== activeSessionId) return;

        if (data.status !== "active") {

            conversationEnded();
            return;

        }

        connectionStatus.textContent = "Connected";

        renderMessages(data.messages || []);

        await checkReveal(sessionId);

    } catch (error) {

        console.error(error);

        if (sessionId === activeSessionId) {

            connectionStatus.textContent =
                "Reconnecting...";

        }

    } finally {

        pollBusy = false;

    }

}


/* ==============================
   DISPLAY MESSAGES
============================== */

function renderMessages(items) {

    const snapshot = JSON.stringify(items);

    if (snapshot === lastMessages) return;

    lastMessages = snapshot;

    const nearBottom =
        messages.scrollHeight
        - messages.scrollTop
        - messages.clientHeight < 80;

    const fragment = document.createDocumentFragment();

    items.forEach(message => {

        const bubble = document.createElement("div");

        bubble.className = message.is_mine
            ? "roulette-message sent"
            : "roulette-message received";

        const content = document.createElement("div");

        content.textContent = message.content;

        const time = document.createElement("span");

        time.className = "roulette-message-time";

        time.textContent =
            new Date(message.created_at)
                .toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit"
                });

        bubble.append(content, time);

        fragment.appendChild(bubble);

    });

    messages.replaceChildren(fragment);

    if (nearBottom) {

        messages.scrollTop = messages.scrollHeight;

    }

}


/* ==============================
   SEND MESSAGE
============================== */

async function sendMessage(event) {

    event.preventDefault();

    const content = messageInput.value.trim();

    if (!content || !activeSessionId || actionBusy) return;

    if (sendButton.disabled) return;

    const sessionId = activeSessionId;

    sendButton.disabled = true;

    try {

        const data = await rpc(
            "roulette_send_message",
            {
                p_session_id: sessionId,
                p_content: content
            }
        );

        if (sessionId !== activeSessionId) return;

        if (data.status === "sent") {

            if (messageInput.value.trim() === content) {
                messageInput.value = "";
            }

            await pollConversation();

        } else if (data.status === "rate_limited") {

            systemMessage.textContent =
                "You're sending messages too quickly.";

        } else {

            conversationEnded();

        }

    } catch (error) {

        console.error(error);

        systemMessage.textContent =
            "Message delivery could not be confirmed.";

    } finally {

        if (
            sessionId === activeSessionId &&
            !messageInput.disabled
        ) {

            sendButton.disabled = false;

        }

    }

}


/* ==============================
   MUTUAL PROFILE REVEAL
============================== */

async function revealProfile() {

    if (
        !activeSessionId ||
        profileRevealed ||
        actionBusy ||
        messageInput.disabled
    ) return;

    const sessionId = activeSessionId;

    revealButton.disabled = true;

    try {

        const data = await rpc(
            "roulette_reveal_profile",
            {
                p_session_id: sessionId,
                p_consent: !myConsent
            }
        );

        if (sessionId !== activeSessionId) return;

        if (data.status !== "active") {

            conversationEnded();
            return;

        }

        myConsent = data.consent;

        await checkReveal(sessionId);

    } catch (error) {

        console.error(error);

        systemMessage.textContent =
            "Unable to update reveal consent.";

    } finally {

        if (
            sessionId === activeSessionId &&
            !profileRevealed &&
            !messageInput.disabled
        ) {

            revealButton.disabled = false;

        }

    }

}


async function checkReveal(sessionId) {

    const data = await rpc(
        "roulette_get_reveal",
        {
            p_session_id: sessionId
        }
    );

    if (sessionId !== activeSessionId) return;

    if (data.status === "revealed" && data.username) {

        profileRevealed = true;

        const link = document.createElement("a");

        link.textContent = data.username;

        link.href =
            "profile.html?username=" +
            encodeURIComponent(data.username);

        link.target = "_blank";
        link.rel = "noopener noreferrer";

        $("anonymousName").replaceChildren(link);

        revealButton.textContent = "Profile Revealed";
        revealButton.disabled = true;

        systemMessage.textContent =
            "Both participants agreed to reveal their profiles.";

    } else if (data.status === "anonymous") {

        myConsent = data.my_consent;

        if (!profileRevealed) {

            revealButton.textContent = myConsent
                ? "Withdraw Consent"
                : "Reveal Profile";

            if (myConsent) {

                systemMessage.textContent =
                    "Waiting for mutual consent.";

            }

        }

    } else if (data.status !== "revealed") {

        conversationEnded();

    }

}


/* ==============================
   CONVERSATION ENDED
============================== */

function conversationEnded() {

    clearInterval(messageTimer);

    connectionStatus.textContent = "Disconnected";

    messageInput.disabled = true;
    sendButton.disabled = true;
    revealButton.disabled = true;

    systemMessage.textContent =
        "This conversation has ended.";

    // Retain session ID so reporting and blocking
    // remain available after disconnection.

}


/* ==============================
   RETURN TO LOBBY
============================== */

function returnToLobby(text) {

    clearInterval(messageTimer);

    activeSessionId = null;

    rouletteChat.hidden = true;
    rouletteLobby.hidden = false;

    messageInput.disabled = true;
    sendButton.disabled = true;

    messages.replaceChildren();

    messageInput.value = "";

    resetSearch();

    rouletteStatus.textContent =
        text || "Ready to meet someone new?";

}


/* ==============================
   LEAVE OR SKIP
============================== */

async function endConversation(reason) {

    if (!activeSessionId || actionBusy) return;

    actionBusy = true;

    try {

        await rpc(
            "roulette_end_session",
            {
                p_session_id: activeSessionId,
                p_reason: reason
            }
        );

        returnToLobby("Conversation ended.");

        actionBusy = false;
        spinButton.disabled = false;

        if (reason === "skipped") {

            startSearch();

        }

    } catch (error) {

        console.error(error);

        systemMessage.textContent =
            "Unable to end the conversation. Try again.";

    } finally {

        actionBusy = false;

    }

}


/* ==============================
   BLOCK PARTICIPANT
============================== */

async function blockParticipant() {

    if (!activeSessionId || actionBusy) return;

    if (!confirm(
        "Block this participant and end the conversation?"
    )) return;

    actionBusy = true;

    try {

        await rpc(
            "roulette_block_user",
            {
                p_session_id: activeSessionId
            }
        );

        returnToLobby("Participant blocked.");

    } catch (error) {

        console.error(error);

        systemMessage.textContent =
            "Unable to block participant. Try again.";

    } finally {

        actionBusy = false;
        spinButton.disabled = false;

    }

}


/* ==============================
   REPORT PARTICIPANT
============================== */

async function submitReport(event) {

    event.preventDefault();

    if (!activeSessionId || actionBusy) return;

    const reason = $("reportReason").value;
    const details = $("reportDetails").value.trim();

    if (!reason) return;

    actionBusy = true;

    try {

        await rpc(
            "roulette_report_user",
            {
                p_session_id: activeSessionId,
                p_reason: reason,
                p_details: details || null
            }
        );

        reportDialog.close();

        $("rouletteReportForm").reset();

        returnToLobby(
            "Report submitted. Participant blocked."
        );

    } catch (error) {

        console.error(error);

        alert("Unable to submit report. Please try again.");

    } finally {

        actionBusy = false;
        spinButton.disabled = false;

    }

}


/* ==============================
   EVENT LISTENERS
============================== */

spinButton.addEventListener(
    "click",
    startSearch
);

cancelSearch.addEventListener(
    "click",
    cancelMatchmaking
);

$("leaveChat").addEventListener(
    "click",
    () => endConversation("ended")
);

$("skipMatch").addEventListener(
    "click",
    () => endConversation("skipped")
);

$("rouletteMessageForm").addEventListener(
    "submit",
    sendMessage
);

revealButton.addEventListener(
    "click",
    revealProfile
);

$("blockMatch").addEventListener(
    "click",
    blockParticipant
);

$("reportMatch").addEventListener(
    "click",
    () => {

        if (activeSessionId && !actionBusy) {

            reportDialog.showModal();

        }

    }
);

$("cancelReport").addEventListener(
    "click",
    () => reportDialog.close()
);

$("rouletteReportForm").addEventListener(
    "submit",
    submitReport
);


/* ==============================
   INITIALIZE
============================== */

initializeRoulette();

