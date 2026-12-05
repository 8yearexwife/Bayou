/* ==============================
   BAYOU MUSIC ENGINE
============================== */

(() => {

    const audio = document.getElementById("bayouAudio");
    const player = document.getElementById("musicPlayer");
    const expanded = document.getElementById("musicExpanded");

    if (!audio || !player) return;

    const fileInput = document.getElementById("musicFileInput");
    const addButton = document.getElementById("addMusicButton");
    const trackList = document.getElementById("musicTrackList");
    const trackCount = document.getElementById("trackCount");
    const trackName = document.getElementById("currentTrackName");

    const playButton = document.getElementById("playPauseMusic");
    const nextButton = document.getElementById("nextTrack");
    const previousButton = document.getElementById("previousTrack");

    const shuffleButton = document.getElementById("shuffleMusic");
    const repeatButton = document.getElementById("repeatMusic");
    const minimizeButton = document.getElementById("minimizeMusic");

    const progress = document.getElementById("musicProgress");
    const volume = document.getElementById("musicVolume");

    const currentTime = document.getElementById("currentMusicTime");
    const totalTime = document.getElementById("totalMusicTime");

    let tracks = [];
    let currentIndex = -1;
    let shuffle = false;
    let repeat = false;

    audio.volume = Number(volume.value);

    /* =========================
   BAYOU MUSIC DATABASE
========================= */

const musicDB = new Promise((resolve, reject) => {

    const request = indexedDB.open("BayouMusic", 1);

    request.onupgradeneeded = () => {

        const db = request.result;

        if (!db.objectStoreNames.contains("tracks")) {

            db.createObjectStore("tracks", {
                keyPath: "id",
                autoIncrement: true
            });

        }

    };

    request.onsuccess = () => {
        resolve(request.result);
    };

    request.onerror = () => {
        reject(request.error);
    };

});

/* SAVE TRACK */

async function saveMusicFile(file) {

    const db = await musicDB;

    return new Promise((resolve, reject) => {

        const transaction =
            db.transaction("tracks", "readwrite");

        const store =
            transaction.objectStore("tracks");

        store.add({
            name: file.name.replace(/\.mp3$/i, ""),
            file: file
        });

        transaction.oncomplete = () => resolve();

        transaction.onerror = () =>
            reject(transaction.error);

        transaction.onabort = () =>
            reject(transaction.error);

    });

}

/* RESTORE SAVED MUSIC */

async function restoreMusic() {

    const db = await musicDB;

    const savedTracks = await new Promise((resolve, reject) => {

        const transaction =
            db.transaction("tracks", "readonly");

        const request =
            transaction.objectStore("tracks").getAll();

        request.onsuccess = () =>
            resolve(request.result);

        request.onerror = () =>
            reject(request.error);

    });

    tracks = savedTracks.map(track => ({

        id: track.id,
        name: track.name,
        file: track.file,
        url: URL.createObjectURL(track.file)

    }));

    renderTracks();

    if (tracks.length) {
        loadTrack(0, false);
    }

}

    /* =========================
       IMPORT MUSIC
    ========================= */
/* =========================
   IMPORT MUSIC
========================= */

addButton.addEventListener("click", () => {
    fileInput.click();
});

fileInput.addEventListener("change", async () => {

    const files = Array.from(fileInput.files);

    addButton.disabled = true;
    addButton.textContent = "Saving...";

    try {

        for (const file of files) {

            if (!file.name.toLowerCase().endsWith(".mp3")) {
                continue;
            }

            await saveMusicFile(file);

            tracks.push({
                name: file.name.replace(/\.mp3$/i, ""),
                url: URL.createObjectURL(file),
                file: file
            });

        }

    } catch (error) {

        console.error("Music storage error:", error);

        alert("Couldn't save all music files. Check your available storage.");

    } finally {

        renderTracks();

        if (currentIndex === -1 && tracks.length) {
            loadTrack(0, false);
        }

        addButton.disabled = false;
        addButton.textContent = "+ Add Music";

        fileInput.value = "";

    }

});

    /* =========================
       DISPLAY TRACK LIST
    ========================= */

    function renderTracks() {

        trackList.replaceChildren();

        trackCount.textContent =
            `${tracks.length} ${tracks.length === 1 ? "track" : "tracks"}`;

        if (!tracks.length) {

            const empty = document.createElement("p");

            empty.textContent = "Your playlist is empty.";

            trackList.appendChild(empty);

            return;
        }

        tracks.forEach((track, index) => {

            const item = document.createElement("button");

            item.type = "button";
            item.className = "music-track";

            item.style.width = "100%";
            item.style.border = "none";
            item.style.fontFamily = "inherit";
            item.style.textAlign = "left";

            item.textContent = `${index + 1}. ${track.name}`;

            if (index === currentIndex) {
                item.classList.add("active");
            } else {
                item.style.background = "transparent";
                item.style.color = "inherit";
            }

            item.addEventListener("click", () => {
                loadTrack(index, true);
            });

            trackList.appendChild(item);

        });

    }

    /* =========================
       LOAD TRACK
    ========================= */

    function loadTrack(index, autoplay = true) {

        if (index < 0 || index >= tracks.length) return;

        currentIndex = index;

        audio.src = tracks[index].url;

        trackName.textContent = tracks[index].name;

        progress.value = 0;
        currentTime.textContent = "0:00";
        totalTime.textContent = "0:00";

        renderTracks();

        if (autoplay) {
            playAudio();
        }

    }

    /* =========================
       PLAY AND PAUSE
    ========================= */

    async function playAudio() {

        try {

            await audio.play();

        } catch (error) {

            console.error("Music playback error:", error);

            alert("Couldn't play this audio file.");

        }

    }

    playButton.addEventListener("click", () => {

        if (!tracks.length) return;

        if (currentIndex === -1) {
            loadTrack(0, true);
            return;
        }

        if (audio.paused) {
            playAudio();
        } else {
            audio.pause();
        }

    });

    audio.addEventListener("play", () => {

        playButton.textContent = "⏸";
        playButton.setAttribute("aria-label", "Pause");

    });

    audio.addEventListener("pause", () => {

        playButton.textContent = "▶";
        playButton.setAttribute("aria-label", "Play");

    });

    /* =========================
       NEXT AND PREVIOUS
    ========================= */

    function nextTrack() {

        if (!tracks.length) return;

        let nextIndex;

        if (shuffle && tracks.length > 1) {

            do {

                nextIndex = Math.floor(
                    Math.random() * tracks.length
                );

            } while (nextIndex === currentIndex);

        } else {

            nextIndex =
                (currentIndex + 1) % tracks.length;

        }

        loadTrack(nextIndex, true);

    }

    nextButton.addEventListener("click", nextTrack);

    previousButton.addEventListener("click", () => {

        if (!tracks.length) return;

        if (audio.currentTime > 3) {

            audio.currentTime = 0;

            return;
        }

        const previousIndex =
            (currentIndex - 1 + tracks.length) % tracks.length;

        loadTrack(previousIndex, true);

    });

    /* =========================
       SHUFFLE AND REPEAT
    ========================= */

    shuffleButton.addEventListener("click", () => {

        shuffle = !shuffle;

        shuffleButton.classList.toggle("active", shuffle);

        shuffleButton.setAttribute(
            "aria-pressed",
            String(shuffle)
        );

    });

    repeatButton.addEventListener("click", () => {

        repeat = !repeat;

        audio.loop = repeat;

        repeatButton.classList.toggle("active", repeat);

        repeatButton.setAttribute(
            "aria-pressed",
            String(repeat)
        );

    });

    audio.addEventListener("ended", () => {

        if (repeat) return;

        if (shuffle || currentIndex < tracks.length - 1) {

            nextTrack();

        } else {

            playButton.textContent = "▶";
            playButton.setAttribute("aria-label", "Play");

        }

    });

    /* =========================
       PLAYBACK PROGRESS
    ========================= */

    function formatTime(seconds) {

        if (!Number.isFinite(seconds)) return "0:00";

        const minutes = Math.floor(seconds / 60);

        const remaining = Math.floor(seconds % 60);

        return `${minutes}:${String(remaining).padStart(2, "0")}`;

    }

    audio.addEventListener("loadedmetadata", () => {

        totalTime.textContent = formatTime(audio.duration);

    });

    audio.addEventListener("timeupdate", () => {

        if (!Number.isFinite(audio.duration) || !audio.duration) {
            return;
        }

        progress.value =
            (audio.currentTime / audio.duration) * 100;

        currentTime.textContent =
            formatTime(audio.currentTime);

    });

    progress.addEventListener("input", () => {

        if (!Number.isFinite(audio.duration)) return;

        audio.currentTime =
            (Number(progress.value) / 100) * audio.duration;

    });

    /* =========================
       VOLUME
    ========================= */

    volume.addEventListener("input", () => {

        audio.volume = Number(volume.value);

    });

    /* =========================
       MINIMIZE PLAYER
    ========================= */

    minimizeButton.addEventListener("click", () => {

        const minimized =
            player.classList.toggle("minimized");

        expanded.hidden = minimized;

        minimizeButton.textContent =
            minimized ? "+" : "−";

        minimizeButton.setAttribute(
            "aria-expanded",
            String(!minimized)
        );

        minimizeButton.setAttribute(
            "aria-label",
            minimized
                ? "Expand music player"
                : "Minimize music player"
        );

    });

    addButton.disabled = true;

    restoreMusic()
        .catch(error => {

            console.error("Music restoration error:", error);

            renderTracks();

        })
        .finally(() => {

            addButton.disabled = false;

        });

})();

