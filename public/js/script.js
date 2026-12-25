/* ============================================================
     1. GLOBAL VARIABLES & DOM REFERENCES
  ============================================================ */
const socket = io();

// DOM Elements
const createBtn = document.getElementById("createRoomBtn");
const joinBtn = document.getElementById("joinRoomBtn");
const startGameBtn = document.getElementById("startGameBtn");
const deleteRoomBtn = document.getElementById("deleteRoomBtn");
const exitRoomBtn = document.getElementById("exitRoomBtn");

//Major Divs
const roomDiv = document.querySelector(".room");
const homeDiv = document.querySelector(".home");
const auctionTableDiv = document.querySelector(".auction-table");
const endScreenDiv = document.getElementById('result-screen')
const actresslist = document.getElementById("actress-list")

const roomCodeSpan = document.getElementById("roomCode");
const playersList = document.getElementById("playersList");
const joinForm = document.getElementById("joinForm");
const joinCodeInput = document.getElementById("joinCode");


// Global variables for timer

let bidTimer;
// let initialBidTime = 15;
let timeRemaining;
let currentRoom = null; // Stored and updated by renderUI
let auctionMarkupRoomCode = null;
let lastRevealedLotKey = null;


//Musics
const bgMusic = new Audio('/music/bg.mp3');
bgMusic.loop = true;
bgMusic.volume = 0.15;

const timerMusic = new Audio('/music/timer.mp3');
timerMusic.volume = 0.4;

const bidMusic = new Audio('/music/bid.mp3');
bidMusic.volume = 1;

let musicEnabled = true;

function toggleMusic() {
    musicEnabled = !musicEnabled;

    const musicOption = document.getElementById("music-toggle");
    if (musicOption) {
        musicOption.textContent = musicEnabled
            ? "♫ Music: ON"
            : "♫ Music: OFF";
    }

    if (!musicEnabled) {
        [bgMusic, timerMusic, bidMusic].forEach(audio => {
            audio.pause();
            audio.currentTime = 0;
        });
    } else if (currentRoom?.status === "Playing") {
        bgMusic.play().catch(err => console.log(err));
    }
}



/* ============================================================
     2. SOCKET LISTENERS
  ============================================================ */

// Players update
socket.on("update auction players", (players) => {
    playersList.innerHTML = players.map((p) => `<li>${p}</li>`).join("");
});

// Room deleted
socket.on("room deleted", () => {
    alert("The room was deleted by the creator.");
    location.reload();
});

// Single UI update event
socket.on("update ui", (room) => {
    console.log("Update UI request Recevied")
    renderUI(room);

});


// Creator Sending Timmer Details
socket.on("provide timer", () => {
    if (currentRoom.creator.username === currentUser) {
        socket.emit("provided timer", { roomCode: currentRoom.roomCode, timeLeft: timeRemaining });
        console.log("ending server the time left" + timeRemaining)
    }
});

socket.on("reset timer", (room) => {
    if (currentRoom.creator.username === currentUser) {
        timeRemaining = room.rules.bidTime;
        socket.emit("provided timer", { roomCode: currentRoom.roomCode, timeLeft: timeRemaining });
        console.log("sending server the time left" + timeRemaining)
    }
});

socket.on("timer left", (timeLeft) => {
    if (currentRoom.creator.username != currentUser) {
        console.log("Received the time left starting timer on it.")
        startCountdown(timeLeft)
    }
});



// Auction over
socket.on("auction over", ({ room }) => {
    alert("Auction ended. Thanks for playing!");
    renderEndScreen(room);
    //DeleteRoom(room.roomCode)
});

// Bid ended (server decides, creator triggers next bid)
socket.on("bid ended", (room) => {

    // Everyone sees the result of this lot
    const completedLot = room.lotPool[room.details.bidsDone - 1];

    showLotOutcome({
        actressName: completedLot?.name,
        players: room.players
    });

   // Only creator starts the next lot, after the animation
    if (room.creator.username === currentUser) {
        setTimeout(() => {
            startNextBid(room.roomCode);
        }, 1800);
    }

});

// Single UI update event
socket.on("bid placed", () => {
    if (musicEnabled) {
        timerMusic.pause();
        timerMusic.currentTime = 0;
    
        bgMusic.volume = 0.10;
    
        bidMusic.pause();
        bidMusic.currentTime = 0;
    
        bidMusic.play().catch(err => console.log(err));
    
        bidMusic.onended = () => {
            if (musicEnabled) bgMusic.volume = 0.15;
        };
    }
});


// ----------------------------------------------------------------------
// Mobile Adjust FUNCTIONS
// ----------------------------------------------------------------------

function enforceLandscape() {
    const isAndroid = /Android/i.test(navigator.userAgent);

    if (!isAndroid) return;

    let overlay = document.getElementById("landscape-overlay");

    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "landscape-overlay";

        overlay.innerHTML = `
            <div class="landscape-content">
                <h2>📱 Please Rotate Your Device</h2>
                <p>This game is best played in landscape mode.</p>

                <button id="fullscreen-btn">
                    Enter Full Screen
                </button>
            </div>
        `;

        Object.assign(overlay.style, {
            position: "fixed",
            inset: "0",
            background: "rgba(0,0,0,0.95)",
            color: "#fff",
            zIndex: "999999",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            textAlign: "center",
            padding: "20px"
        });

        document.body.appendChild(overlay);

        document
            .getElementById("fullscreen-btn")
            .addEventListener("click", goFullscreen);
    }

    function checkOrientation() {
        const isPortrait =
            window.innerHeight > window.innerWidth;

        overlay.style.display =
            isPortrait ? "flex" : "none";
    }

    window.addEventListener(
        "resize",
        checkOrientation
    );

    checkOrientation();
}

async function goFullscreen() {

    // Already fullscreen?
    if (
        document.fullscreenElement ||
        document.mozFullScreenElement ||
        document.webkitFullscreenElement ||
        document.msFullscreenElement
    ) {
        console.log("Screen is already in fullscreen mode.");
    } else {

        const el = document.documentElement;

        try {
            if (el.requestFullscreen) {
                await el.requestFullscreen();
            } else if (el.mozRequestFullScreen) {
                await el.mozRequestFullScreen();
            } else if (el.webkitRequestFullscreen) {
                await el.webkitRequestFullscreen();
            } else if (el.msRequestFullscreen) {
                await el.msRequestFullscreen();
            }
        } catch (err) {
            console.warn("Fullscreen failed:", err);
        }
    }

    // Mobile check
    const isMobile =
        /Android|iPhone|iPad|iPod|Mobile/i.test(
            navigator.userAgent
        );

    if (!isMobile) return;

    // If currently portrait, try to lock landscape
    const isPortrait =
        window.innerHeight > window.innerWidth;

    if (
        isPortrait &&
        screen.orientation &&
        screen.orientation.lock
    ) {
        try {
            await screen.orientation.lock("landscape");
            console.log("Orientation locked to landscape");
        } catch (err) {
            console.warn(
                "Orientation lock failed:",
                err
            );
        }
    }
}


// ----------------------------------------------------------------------
// TIMER FUNCTIONS
// ----------------------------------------------------------------------

function startCountdown(timeLeft) {
    // 1. Clear any existing timer
    clearInterval(bidTimer);
    timeRemaining = timeLeft;
    updateTimerDisplay();

    // 2. Start the new countdown
    bidTimer = setInterval(() => {
        timeRemaining--;
        updateTimerDisplay();

        if (timeRemaining < -1) {
            clearInterval(bidTimer);
            bidTimeOver(); // Called without roomCode
        }
    }, 1000);
}

function updateTimerDisplay() {
    const timerElement = document.getElementById("bidTimerDisplay");
    const timerContainer = document.querySelector(".timer");
    if (timerElement) {
        timerElement.textContent = `${timeRemaining}s`;

        if (timeRemaining <= 10) {
            timerElement.style.color = '#ff5252';
            if (timerContainer) timerContainer.classList.add('warning');
            if (timeRemaining <= 0) {
                timerElement.textContent = `Ended`;
            }
            if (timeRemaining < 5 && musicEnabled) {
                timerMusic.play().catch(err => {
                    console.log(err);
                });
                bgMusic.volume = 0.05;

            }
        }
        else {
            timerElement.style.color = '#ef6c00';
            if (timerContainer) timerContainer.classList.remove('warning');
        }
        if (timeRemaining < 1) {
            const bidButton = document.getElementById("submitBidBtn");
            bidButton.disabled = true; // Disable immediately
        }
    }
}

function stopCountdown() {
    clearInterval(bidTimer);
    const timerElement = document.getElementById("bidTimerDisplay");
    const timerContainer = document.querySelector(".timer");
    if (timerElement) {
        timerElement.textContent = "--s";
        timerElement.style.color = '#ef6c00';
        if (timerContainer) timerContainer.classList.remove('warning');
    }
}

// Function called when the timer runs out
function bidTimeOver() {
    timerMusic.pause();
    timerMusic.currentTime = 0;
    bgMusic.volume = 0.15;
    // Access roomCode from the global currentRoom object
    if (currentRoom && currentRoom.creator.username === currentUser) {
        console.log("Timer over. Creator emitting 'end the bid'.");
        // Use the global currentRoom's roomCode
        socket.emit("end the bid", { roomCode: currentRoom.roomCode });
    }
}

/* ============================================================
     3. FUNCTIONS
  ============================================================ */

async function checkAndRejoinRoom() {
    try {
        const res = await fetch("/games/auction/active-room");
        const data = await res.json();
        if (data.success) {
            homeDiv.style.display = "none";
            //updateRoomUI(data.room, currentUser);
            let roomCode = data.room.roomCode
            socket.emit("join auction room", { roomCode, username: currentUser });
            renderUI(data.room)

        }
    } catch (err) {
        console.error("Error during room check:", err);
    }
}



function renderUI(room) {
    currentRoom = room; // Update the global room state

    if (musicEnabled && room.status === "Playing" && bgMusic.paused) {
        bgMusic.play().catch(err => {
            console.log(err);
        });
    }
    if (room.status === "Playing") {
        enforceLandscape()
    }

    // --- Lot UI ---
    if (room.status == "Playing" || (room.onTable && room.onTable.name)) {
        if (!room.onTable || !room.onTable.name) {
            console.warn("No onTable found, starting new bidding...");
            startNextBid(room.roomCode)
            return;
        }

        auctionTableDiv.style.display = 'flex';

// Generate auction markup only once per room
if (
    auctionMarkupRoomCode !== room.roomCode ||
    !document.getElementById("lotImage")
) {
    switchToAuctionUI();
    auctionMarkupRoomCode = room.roomCode;
}

// Identify whether this is a new actress lot
const lotRevealKey =
    `${room.roomCode}:${room.details?.bidsDone ?? 0}:${room.onTable.name}`;

const isNewLot = lotRevealKey !== lastRevealedLotKey;

if (isNewLot) {
    lastRevealedLotKey = lotRevealKey;
}
        enforceLandscape()


        document.querySelectorAll(".lotName").forEach(element => {

            let index = room.details.bidsDone + 1;
            let total = room.lotPool.length;
        
            element.textContent =
                room.onTable.name + " (" + index + "/" + total + ")";
        
            if (isNewLot) {
        
                element.classList.remove("lot-title-reveal");
        
                void element.offsetWidth;
        
                element.classList.add("lot-title-reveal");
            }
        });

        document.getElementById("lotBasePrice").textContent = ` (Base : $${room.onTable.price})`;

        const currentBid = room.onTable.currentBid || 0;
        const basePrice = room.onTable.price;
        // Derive star tier from base price
// Your existing lot generation uses actress.star * 5

const starTier = Math.max(
    1,
    Math.min(5, Math.round(basePrice / 5))
);

const starRating = document.getElementById("lotStarRating");

starRating.innerHTML = Array.from(
    { length: 5 },
    (_, i) => `
        <span class="${i < starTier ? "active" : ""}">★</span>
    `
).join("");

starRating.setAttribute(
    "aria-label",
    `${starTier} out of 5 stars`
);
        let imageUrl = room.onTable.image;
        const media = room.onTable.media || [];

        // Unlock next media every 4x base price
        const unlockedIndex = Math.min(
            Math.floor(currentBid / (basePrice * 4)) - 1,
            media.length - 1
        );
        console.log(unlockedIndex)

        // Use unlocked media if available
        if (unlockedIndex >= 0) {
            imageUrl = media[unlockedIndex].link;
        }

      
        const Img = document.getElementById("lotImage");
const revealPanel = document.getElementById("lotReveal");

const imageChanged = Img.dataset.imageUrl !== imageUrl;

if (imageChanged) {

    Img.dataset.imageUrl = imageUrl;
    Img.src = imageUrl;

    // Small transition when additional media unlocks
    if (!isNewLot) {

        Img.classList.remove("media-unlock");

        void Img.offsetWidth;

        Img.classList.add("media-unlock");
    }
}

const newImg = Img.cloneNode(true);
        Img.parentNode.replaceChild(newImg, Img);

// Preserve your existing image viewer behavior
Img.onclick = () => openFullscreenMedia(room.onTable.image);


// Run cinematic reveal only for a new lot
if (isNewLot) {

    revealPanel.classList.remove("is-revealing");

    void revealPanel.offsetWidth;

    revealPanel.classList.add("is-revealing");

    // Remove animation state after spotlight finishes
    revealPanel.addEventListener("animationend", function finishReveal(e) {

        if (e.animationName === "spotlightSweep") {

            revealPanel.classList.remove("is-revealing");

            revealPanel.removeEventListener(
                "animationend",
                finishReveal
            );
        }

    });

    // Reveal base-price and current-bid panel
    const details = document.querySelector(".lot-details");

    details.classList.remove("lot-details-reveal");

    void details.offsetWidth;

    details.classList.add("lot-details-reveal");
}

        
        newImg.addEventListener("click", () => openFullscreenMedia(room.onTable.image));
        document.getElementById("currentBid").textContent = `Current Bid: $${room.onTable.currentBid || 0}`;
        document.getElementById("highestBidder").textContent = `Bidder: ${room.onTable.highestBidder || "None"}`;

        const playersGrid = document.getElementById("playersGrid");
        playersGrid.innerHTML = room.players.map((p, index) => {
            const actressListHTML = p.purchases.length ? p.purchases.map((item) =>
                `<span class="popup-item"><strong>${item.name} </strong> $${item.priceAt}</span>`).join("") :
                `<span class="popup-item" style="font-style: italic;">No actresses owned.</span>`;

            return `
                       <div class="player-card ${p.username === room.onTable.highestBidder ? "highlight" : ""}${room.onTable?.folds?.some(f => f.username === p.username) ? "dull" : ""}"style="position:relative">
                           <strong style="display: flex; width: 100%; justify-content: center; gap: 8px; align-items: flex-end;">
                           ${p.name.split(" ")[0]} ${room.onTable?.folds?.some(f => f.username === p.username) ? `<p id="folded-player">🏳️</p>` : ""}
                           ${p.username == room.creator.username ?
                    `<img src="/images/auctioneer.svg" alt="" width="44px" id="actn-svg" style="position: absolute;top: 0px;right: 0px;">
                            </img>`: ""}
                            <div class="tooltip">Auctioneer</div>
                            <div class="tooltip2">Folded</div>
                           </strong>
                           <p>@${p.username}</p>
                           <p>Money: $${p.money}</p>
                           <p>
                               Actresses: ${p.purchases.length}${room.rules.actressPurchaseLimit != 0 ? `/${room.rules.actressPurchaseLimit}` : ``}
                               <span class="info-wrapper" style="position: relative;">
                                   <span class="info-btn" onclick="togglePopup(${index})">ℹ️</span>
                                   <span class="popup-list" id="popup-${index}">${actressListHTML}</span>
                               </span>
                           </p>
                       </div>`;
        })
            .join("");

        //Bid Input
        let bidInput = document.getElementById("nextBidAmount");
        if (room.onTable.currentBid == null) {
            bidInput.value = room.onTable.price;
        }
        else {
            bidInput.value = room.onTable.currentBid + 5;
        }

        // --- Bid Button Event ---
        const bidBtn = document.getElementById("submitBidBtn");
        const newBidBtn = bidBtn.cloneNode(true);
        bidBtn.parentNode.replaceChild(newBidBtn, bidBtn);
        newBidBtn.addEventListener("click", () => PlaceBid(room.roomCode));

        // --- Fold Button Event ---
        const foldBtn = document.getElementById("foldBidBtn");
        const newFoldBtn = foldBtn.cloneNode(true);
        foldBtn.parentNode.replaceChild(newFoldBtn, foldBtn);
        // Reset previous lot's button state
newBidBtn.style.display = "";
newBidBtn.disabled = false;
        newFoldBtn.addEventListener("click", () => FoldFromBid());

        const hasFolded = room.onTable?.folds?.some(
            fold => fold.username === currentUser
        );

        const isHighestBidder =
            room.onTable?.highestBidder === currentUser;

        const currentPlayer = room.players.find(
            p => p.username === currentUser
        );

        const purchaseLimit = room.rules?.actressPurchaseLimit ?? 0;
        const purchasedCount = currentPlayer?.purchases?.length || 0;

        // --- Bid Button State ---
        if (hasFolded) {
            newBidBtn.disabled = true;
            newBidBtn.style.display = "none";
        }
        else if (purchaseLimit > 0 && purchasedCount >= purchaseLimit) {
            newBidBtn.disabled = true;
            newBidBtn.textContent = "Limit Reached";
        }
        else {
            newBidBtn.disabled = false;
            newBidBtn.innerHTML = `<img src="/images/hammer.svg" width="22px"> Bid`;
        }

        // --- Fold Button State ---
        if (hasFolded) {
            newFoldBtn.disabled = true;
            newFoldBtn.textContent = "🏳️ Folded";
        }
        else if (isHighestBidder) {
            newFoldBtn.disabled = true;
        }
        else {
            newFoldBtn.disabled = false;
            newFoldBtn.textContent = "🏳️ Fold";
        }


        checkTimer()

        updateActressList(currentRoom.lotPool)
    }

    else if (room.status == "Lobby") {
        stopCountdown();
        roomDiv.style.display = 'block';
        homeDiv.style.display = 'none';
        auctionTableDiv.style.display = 'none';
        roomCodeSpan.textContent = room.roomCode;

        const playerNames = room.players.map(p => p.name);
        playersList.innerHTML = playerNames.map(p => `<li>${p}</li>`).join("");

        let isCreator = room.creator.username === currentUser;
        startGameBtn.style.display = isCreator ? 'block' : 'none';
        deleteRoomBtn.style.display = isCreator ? 'block' : 'none';
        exitRoomBtn.style.display = isCreator ? 'none' : 'block';

        // 🟡 Populate Room Details
        const roomType = room.rules?.roomType ?? "Private";
        const moneyPerUser = room.rules?.moneyPerUser ?? 500;
        const bidTime = room.rules?.bidTime ?? 15;
        const actressMultiplier = room.rules?.actressMultiplier ?? 10;
        let actressLimit = room.rules?.actressPurchaseLimit ?? 0;
        if (actressLimit == 0) {
            actressLimit = "No Limit"
        }
        const totalLots = room.lotPool?.length ?? 0;

        const detailSummaryList = document.getElementById("detailSummaryList");
        detailSummaryList.innerHTML = `
        ${room.creator.username === currentUser ? `<li><div class="room-rule"><strong></strong> <span onclick="EditRoomDetail()"><img src="/images/edit.svg" alt=""></span></div></li>` : ``}

        <li><div class="room-rule"><strong>Room Type:</strong> <span id="RoomType">${roomType}</span></div></li>
        <li><div class="room-rule"><strong>Money per Player:</strong> <span id="moneyPerUser">${moneyPerUser}</span></div></li>
        <li><div class="room-rule"><strong>Bid Time (sec):</strong> <span id="bidTime">${bidTime} sec</span></div></li>
        ${room.creator.username === currentUser ? `<li><div class="room-rule"><strong>Actress Lot Multiple (per player):</strong> <span id="actressMultiplier">${actressMultiplier}</span></div></li>` : ``}
        <li><div class="room-rule"><strong>Actress Purchase Limit</strong> <span id="actressLimit">${actressLimit}/player</span></div></li>`

        // 🟣 Actress summary text
        const lotSummaryText = document.getElementById("lotSummaryText");
        lotSummaryText.textContent = `${room.lotPool.length} actresses available`;

        // 🟣 Actress list (hidden until expanded)
        const lotSummaryList = document.getElementById("lotSummaryList");
        lotSummaryList.innerHTML = room.lotPool.map(lot => `<li><strong>${lot.name}</strong> <span>${lot.price}$</span></li>`).join("");

        stopCountdown();
    }

    else if (room.status == "Over") {
        renderEndScreen(room)
    }

}

// ✅ Add toggle function
function togglePopup(index) {
    const popup = document.getElementById(`popup-${index}`);
    const allPopups = document.querySelectorAll(".popup-list");

    // Close any other open popups
    allPopups.forEach(p => {
        if (p.id !== `popup-${index}`) p.style.display = "none";
    });

    // Toggle the current one
    popup.style.display = popup.style.display === "block" ? "none" : "block";
}


document.addEventListener("click", (e) => {
    const summary = e.target.closest("#lotSummaryToggle");
    if (!summary) return;

    summary.classList.toggle("expanded");
});

document.addEventListener("click", (e) => {
    const summary = e.target.closest("#detailSummaryToggle");
    if (!summary) return;

    summary.classList.toggle("expanded");
});


function switchToAuctionUI() {
    homeDiv.style.display = "none";
    roomDiv.style.display = "none";
    auctionTableDiv.style.display = "block";
    auctionTableDiv.innerHTML = `
<div class="auction-layout">
<!-- LEFT SIDE: Auction Lot -->
<div class="lot-panel">
<div class="lot-top">
     <h2 class="lotName">Waiting for lot...</h2>

</div>

<div class="lot-image-container" id="lotReveal">

    <img id="lotImage" src="" alt="Auction Item" />

    <!-- Image darkening / cinematic overlay -->
    <div class="lot-image-vignette"></div>

    <!-- Animated spotlight -->
    <div class="lot-spotlight"></div>

    <!-- Top image information -->
    <div class="lot-reveal-topline">
        <span class="lot-reveal-label">NOW ON THE BLOCK</span>

        <div id="lotStarRating" class="lot-star-rating"></div>
    </div>
    <div id="lot-outcome" class="lot-outcome">
    <div class="outcome-hammer">🔨</div>
    <div class="outcome-label"></div>
</div>

</div>


<div class="lot-details">
    <p> <span id="currentBid">Current Bid: - </span> 
  <span id="lotBasePrice"></span></p>
 
  <p id="highestBidder">Highest Bidder: -</p>
</div>
</div>

<!-- RIGHT SIDE: Players + Bid Controls -->

<div class="players-panel">
<img src="/images/setting.svg" alt="" id="setting-icon" style="z-index:100;" onclick="ShowSettings()" >
<div id="setting-options" class="hidden" >
    <div class="options-menu">
    <div style="padding-left: 8px; padding-top: 3px; padding-bottom: 4px; border-bottom: 1px solid white;">Settings</div>
        <ul class="options-list">
            <li class="options-list-items" onclick="ActressListToggle()" >Actress List</li>
            ${currentRoom.creator.username == currentUser ?
            `<li class="options-list-items" onclick="DeleteRoom()" >Delete Room</li>`
            : `<li class="options-list-items" onclick="ExitRoom()" >Exit Room</li>`}
            <li
    id="music-toggle"
    class="options-list-items"
    onclick="toggleMusic()">
    ♫ Music: ON
</li>
            <li class="options-list-items" onclick="enforceLandscape()" >Full Screen</li>
            
            </ul>

        </div>
    </div>
<h2 class="lotName lotName-2"> Waiting for lot...</h2>
<div class="players-grid" id="playersGrid"></div>

<div class="bid-controls">
  <div style="width:72%;display:flex;gap:4px" >
    <input type="number" id="nextBidAmount" placeholder="Enter your bid"/>
  <button id="submitBidBtn"><img src="/images/hammer.svg" width="22px"  ></img> Bid</button>
   <button id="foldBidBtn">🏳️ Fold</button>
  </div>
  <div class="bid-info">
    <span id="bidTimer">Time Left&nbsp;:&nbsp;<span id="bidTimerDisplay">${currentRoom.rules.bidTime}s</span></span>
  </div>
</div>
</div>
<div id="actress-list-modal" class="hidden" >
<span class="material-icon" id="actress-list-close" onclick="ActressListToggle(0)"> close </span>
    <h3>Actress Lot List</h3>
    <div id="actress-list" class="actress-list"></div>
</div>

</div>
`;
}


function renderEndScreen(room) {
    if (!endScreenDiv) return;

    homeDiv.style.display = "none";
    roomDiv.style.display = "none";
    auctionTableDiv.style.display = "none";
    endScreenDiv.style.display = "block";

    endScreenDiv.classList.add("results-screen");

    // Helpers
    const escapeHTML = (value) => String(value ?? "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );

    const cash = value =>
        "$" + (Number(value) || 0).toLocaleString();

    // Calculate scores and player statistics
    const rankedPlayers = (room.players || []).map(player => {

        const purchases = player.purchases || [];

        const totalScore = purchases.reduce(
            (sum, item) => sum + (Number(item.basePrice) || 0) / 5,
            0
        );

        const totalSpent = purchases.reduce(
            (sum, item) => sum + (Number(item.priceAt) || 0),
            0
        );

        return {
            name: player.name,
            username: player.username,
            purchases,
            purchaseCount: purchases.length,
            moneyRemaining: Number(player.money) || 0,
            totalScore: Math.round(totalScore),
            totalSpent
        };

    }).sort((a, b) => b.totalScore - a.totalScore);

    const winner = rankedPlayers[0];
    const topScore = winner?.totalScore || 0;

    // Overall auction statistics
    const totalPlayers = rankedPlayers.length;

    const soldCount = rankedPlayers.reduce(
        (sum, player) => sum + player.purchaseCount,
        0
    );

    const totalLots = Number(room.lotPool?.length) || soldCount;
    const unsoldCount = Math.max(totalLots - soldCount, 0);

    const totalSpent = rankedPlayers.reduce(
        (sum, player) => sum + player.totalSpent,
        0
    );

    // Champion section
    const winnerHTML = winner ? `
        <section class="champion-card">

            <div class="champion-glow"></div>

            <div class="champion-content">

                <div class="champion-crown">♛</div>

                <span class="champion-label">
                    AUCTION CHAMPION
                </span>

                <h2>${escapeHTML(winner.name)}</h2>

                <span class="champion-username">
                    @${escapeHTML(winner.username)}
                </span>

                <div class="champion-score">
                    <strong>${winner.totalScore}</strong>
                    <span>TOTAL SCORE</span>
                </div>

                <div class="champion-stats">

                    <div>
                        <strong>${winner.purchaseCount}</strong>
                        <span>Actresses Won</span>
                    </div>

                    <div>
                        <strong>${cash(winner.totalSpent)}</strong>
                        <span>Total Spent</span>
                    </div>

                    <div>
                        <strong>${cash(winner.moneyRemaining)}</strong>
                        <span>Money Left</span>
                    </div>

                </div>

            </div>

        </section>
    ` : `
        <section class="champion-card">
            <div class="champion-content">
                <h2>No results available</h2>
            </div>
        </section>
    `;

    // Runner-up podium
    const runnerUpHTML = rankedPlayers.slice(1, 3).map((player, index) => {

        const rank = index + 2;

        return `
            <div class="runner-card runner-${rank}">

                <div class="runner-rank">
                    ${rank === 2 ? "🥈" : "🥉"} PLACE
                </div>

                <h3>${escapeHTML(player.name)}</h3>

                <span class="runner-score">
                    ${player.totalScore} Points
                </span>

                <div class="runner-stats">
                    <span>${player.purchaseCount} Actresses</span>
                    <span>${cash(player.moneyRemaining)} Left</span>
                </div>

            </div>
        `;

    }).join("");

    // Full leaderboard and individual collections
    const leaderboardHTML = rankedPlayers.map((player, index) => {

        const rank = index + 1;
        const scoreWidth = topScore > 0
            ? (player.totalScore / topScore) * 100
            : 0;

        const purchaseHTML = player.purchases.length

            ? player.purchases.map(item => {

                const name = escapeHTML(item.name);
                const image = item.image
                    ? escapeHTML(item.image)
                    : "";

                return `
                    <div class="result-actress-card">

                        <div class="result-actress-image">

                            ${image
                                ? `<img src="${image}" alt="${name}" loading="lazy">`
                                : `<div class="result-no-image">★</div>`
                            }

                        </div>

                        <div class="result-actress-info">

                            <strong>${name}</strong>

                            <span>
                                Base: ${cash(item.basePrice)}
                            </span>

                            <span class="purchase-price">
                                Paid: ${cash(item.priceAt)}
                            </span>

                        </div>

                    </div>
                `;

            }).join("")

            : `
                <div class="empty-collection">
                    No actresses acquired in this auction.
                </div>
            `;

        return `
            <article class="results-player-card rank-${rank}">

                <div class="results-player-header">

                    <div class="results-rank-number">
                        ${rank === 1 ? "♛" : "#" + rank}
                    </div>

                    <div class="results-player-identity">
                        <strong>${escapeHTML(player.name)}</strong>
                        <span>@${escapeHTML(player.username)}</span>
                    </div>

                    <div class="results-score">
                        <strong>${player.totalScore}</strong>
                        <span>POINTS</span>
                    </div>

                </div>

                <div class="results-score-track">
                    <span style="width: ${scoreWidth}%"></span>
                </div>

                <div class="results-player-stats">

                    <div>
                        <strong>${player.purchaseCount}</strong>
                        <span>Acquired</span>
                    </div>

                    <div>
                        <strong>${cash(player.totalSpent)}</strong>
                        <span>Spent</span>
                    </div>

                    <div>
                        <strong>${cash(player.moneyRemaining)}</strong>
                        <span>Remaining</span>
                    </div>

                </div>

                <details class="portfolio-details">

                    <summary>
                        <span>VIEW COLLECTION</span>
                        <span>${player.purchaseCount} ACTRESSES ▼</span>
                    </summary>

                    <div class="result-collection-grid">
                        ${purchaseHTML}
                    </div>

                </details>

            </article>
        `;

    }).join("");

    // Assemble final board
    endScreenDiv.innerHTML = `

        <header class="results-heading">

            <h1>Auction Night</h1>

            <p>THE FINAL RESULTS</p>

            <div class="results-heading-line"></div>

        </header>

        ${winnerHTML}

        ${runnerUpHTML ? `
            <section class="runner-up-section">
                ${runnerUpHTML}
            </section>
        ` : ""}

        <section class="auction-statistics">

            <div class="auction-stat-card">
                <span>PLAYERS</span>
                <strong>${totalPlayers}</strong>
            </div>

            <div class="auction-stat-card">
                <span>ACTRESSES SOLD</span>
                <strong>${soldCount}</strong>
            </div>

            <div class="auction-stat-card">
                <span>UNSOLD LOTS</span>
                <strong>${unsoldCount}</strong>
            </div>

            <div class="auction-stat-card">
                <span>TOTAL SPENT</span>
                <strong>${cash(totalSpent)}</strong>
            </div>

        </section>

        <section class="results-leaderboard">

            <div class="results-section-heading">

                <div>
                    <span>THE FINAL STANDINGS</span>
                    <h2>Leaderboard</h2>
                </div>

                <span class="results-player-count">
                    ${totalPlayers} PLAYERS
                </span>

            </div>

            <div class="results-player-list">
                ${leaderboardHTML}
            </div>

        </section>

        <footer class="results-actions">

            <div>
                AUCTION NIGHT · FINAL SCOREBOARD
            </div>

            <button
                id="deleteRoomBtn2"
                class="results-delete-btn"
                onclick="DeleteRoom()">
                Delete Room
            </button>

            <button
                id="exitRoomBtn2"
                class="results-exit-btn"
                onclick="ExitRoom()">
                Exit Room
            </button>

        </footer>

    `;

    // Preserve creator / participant actions
    const isCreator =
        room.creator.username === currentUser;

    const deleteButton =
        endScreenDiv.querySelector("#deleteRoomBtn2");

    const exitButton =
        endScreenDiv.querySelector("#exitRoomBtn2");

    deleteButton.style.display =
        isCreator ? "inline-flex" : "none";

    exitButton.style.display =
        isCreator ? "none" : "inline-flex";
}


function updateActressList(lotPool = []) {
    const actressList = document.getElementById("actress-list");
    if (!actressList) return console.error("❌ actress-list element not found");

    // Clear existing content before re-render
    actressList.innerHTML = "";

    // If no actresses left
    if (!lotPool.length) {
        actressList.innerHTML = `<p class="text-gray-500 italic">No actresses remaining.</p>`;
        return;
    }

    // Build each actress card with status check
    lotPool.forEach((lot, index) => {
        let statusText = "Unsold";

        // 🔍 Check if any player purchased this actress
        for (const player of currentRoom.players) {
            const found = player.purchases.find(p => p.name === lot.name);
            if (found) {
                statusText = `Sold to @${player.username}`;
                break;
            }
        }

        // Append the actress card
        actressList.innerHTML += `
    <div class="actress-card">
        <img src="${lot.image}" alt="${lot.name}" class="actress-image" />
        <div class="actress-info">
            <h4 class="actress-name">${index + 1}. ${lot.name}</h4>
            <p class="actress-price">Base: $${lot.price}</p>
            <p class="actress-status" style="font-size:12px;overflow-y: auto;" >
                <span style="color:${statusText === 'Unsold' ? '#ff5252' : '#4caf50'};">${statusText}</span>
            </p>
        </div>
    </div>
`;
    });
}


function showToast(message, color = "#ffcc00") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.style.background = color;
    toast.textContent = message;
    container.appendChild(toast);

    // Auto remove after 3s
    setTimeout(() => {
        toast.remove();
    }, 3000);
}

let lotOutcomeTimeout;

function showLotOutcome({ actressName, players }) {
    const outcome = document.getElementById("lot-outcome");
    if (!outcome || !actressName) return;

    let winner = null;

    for (const player of players || []) {
        if ((player.purchases || []).some(p => p.name === actressName)) {
            winner = player.username;
            break;
        }
    }

    const sold = Boolean(winner);

    outcome.className = `lot-outcome ${sold ? "sold" : "unsold"}`;

    outcome.querySelector(".outcome-label").innerHTML =
        sold ? `SOLD <br> @${winner}` : "UNSOLD";

    void outcome.offsetWidth;
    outcome.classList.add("show");

    clearTimeout(lotOutcomeTimeout);

    lotOutcomeTimeout = setTimeout(() => {
        outcome.classList.remove("show");
    }, 1700);
}


async function startNextBid(roomCode) {

    if (currentRoom.creator.username != currentUser) {
        console.log("Failed to Start Next bidding as u r not creator")
        return;

    }
    const res = await fetch(`/games/auction/start-bid/${roomCode}`, {
        method: "POST",
    });
    const data = await res.json();

    if (data.success && data.lot) {
        if (data.creatorUsername === currentUser) {
            socket.emit("new bid start", data.lot);
            startCountdown(data.room.rules.bidTime)

        }
    }
    else if (data.success && !data.lot) {
        if (data.creatorUsername === currentUser) {
            socket.emit("auction over", { roomCode });
        }
    }
}


async function PlaceBid(roomCode) {
    const bidButton = document.getElementById("submitBidBtn");
    bidButton.disabled = true; // Disable immediately

    // Re-enable after 1 second
    setTimeout(() => {
        bidButton.disabled = false;
    }, 2000);
    // 1. Get and validate bid input
    const bidInput = document.getElementById("nextBidAmount").value.trim();
    console.log("Bid Input:" + bidInput)
    const bidAmount = Number(bidInput);

    if (isNaN(bidAmount)) {
        return showToast("Please enter a valid bid amount.");
    }

    // 2. Parse current bid from DOM
    const currentBidText = document.getElementById("currentBid").textContent;
    const currentBid = parseInt(currentBidText.replace(/\D/g, "")) || 0;

    // 3. Calculate minimum next bid (server sync)
    const minNextBid = currentBid > 0 ? currentBid + 5 : 5;

    console.log(`Trying to place bid in room: ${roomCode}`);
    console.log(`Entered bid: ${bidAmount}, Current bid: ${currentBid}, Min required: ${minNextBid}`);

    // 4. Client-side validation
    if (bidAmount < minNextBid) {
        return showToast(`Bid must be at least $${minNextBid}.`);
    }

    // 5. Send bid to server
    try {
        const res = await fetch(`/games/auction/place-bid/${roomCode}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ bidAmount, username: currentUser }), // ✅ renamed key
        });

        const data = await res.json();

        if (data.success) {
            socket.emit("bid placed", data.room);
        } else {
            showToast(data.error || "Bid failed.");
        }
    } catch (err) {
        console.error("Error placing bid:", err);
    }
}

async function FoldFromBid() {

    try {
        const bidButton = document.getElementById("submitBidBtn");
        bidButton.disabled = true; // Disable immediately

        const response = await fetch("/games/auction/fold", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ roomCode: currentRoom.roomCode, username: currentUser })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        socket.emit("user fold", { roomCode: currentRoom.roomCode });

        document.getElementById("foldBidBtn").disabled = true;
        document.getElementById("foldBidBtn").textContent = "🏳️ Folded";

    } catch (error) {

        console.error(error);
        alert(error.message);

    }

}


async function DeleteRoom() {
    if (currentRoom.creator.username != currentUser) return;
    if (!confirm("Delete room?")) return;

    const roomCode = currentRoom.roomCode;
    //console.log("Code"+roomCode)
    const res = await fetch(`/games/auction/delete-room/${roomCode}`, {
        method: "DELETE",
    });
    const data = await res.json();
    if (data.success) socket.emit("delete auction room", { roomCode });

}

async function ExitRoom() {
    if (!confirm("Are you sure you want to exit this room?")) return;

    const roomCode = currentRoom.roomCode;
    //console.log("Code"+roomCode)

    const res = await fetch(`/games/auction/exit-room/${roomCode}`, {
        method: "DELETE",
    });

    const data = await res.json();

    if (data.success) {

        socket.emit("player exited room", { roomCode: currentRoom.roomCode })
        alert("You have exited the room.");;
        window.location.reload();
    } else {
        alert(data.error || "Failed to exit the room.");
    }
}

function ShowSettings() {
    console.log("Changing setting view");
    document.getElementById("setting-options").classList.toggle("hidden");
}

function ActressListToggle() {
    const actressListModal = document.getElementById("actress-list-modal");
    const settingOptions = document.getElementById("setting-options");

    // Toggle the actress list modal visibility
    actressListModal.classList.toggle("hidden");

    // Only toggle settings if it's currently visible (i.e. doesn't have "hidden")
    if (!settingOptions.classList.contains("hidden")) {
        settingOptions.classList.toggle("hidden");
    }
}



async function checkTimer() {

    if (currentRoom.creator.username == currentUser) {
        if (timeRemaining == currentRoom.rules.bidTime || !timeRemaining) {
            startCountdown(currentRoom.rules.bidTime);
            socket.emit("provided timer", { roomCode: currentRoom.roomCode, timeLeft: currentRoom.rules.bidTime });
        }
        else {
            //Nothing as timer is already running
        }

    }

    else {
        console.log("Requestung Server the time left")
        socket.emit("send timer left", { roomCode: currentRoom.roomCode });
    }

}

async function EditRoomDetail() {
    const modal = document.getElementById('editRoomModal');
    modal.style.display = 'flex';

    // Prefill form with current values
    const curretRoomType = document.getElementById('RoomType').textContent;
    const currentMoney = document.getElementById('moneyPerUser').textContent;
    const currentBidTime = document.getElementById('bidTime').textContent.replace(' sec', '');
    const currentMultiplier = document.getElementById('actressMultiplier').textContent;
    let currentLimit = document.getElementById('actressLimit').textContent.replace('/player', '');
    if (currentLimit === 'No Limit') {
        currentLimit = 0; // Default to max if no limit, adjust as needed
    }

    document.getElementById("newRoomType").value = curretRoomType;
    document.getElementById('newmoneyPerUser').value = currentMoney;
    document.getElementById('newbidTime').value = currentBidTime;
    document.getElementById('newactressMultiplier').value = currentMultiplier;
    document.getElementById('newactressPurchaseLimit').value = currentLimit;
}

// Handle form submission
document.getElementById('editRoomForm').addEventListener('submit', async function (event) {
    event.preventDefault();

    const roomType = document.getElementById("newRoomType").value;
    const moneyPerUser = parseInt(document.getElementById('newmoneyPerUser').value);
    const bidTime = parseInt(document.getElementById('newbidTime').value);
    const actressMultiplier = parseInt(document.getElementById('newactressMultiplier').value);
    const actressPurchaseLimit = parseInt(document.getElementById('newactressPurchaseLimit').value);


    // Validate purchase limit <= multiplier
    if (actressPurchaseLimit > actressMultiplier) {
        alert('Actress Purchase Limit cannot be more than Actress Lot Multiple.');
        return;
    }

    const updatedRules = {
        roomType,
        moneyPerUser,
        bidTime,
        actressMultiplier,
        actressPurchaseLimit
    };

    try {
        const response = await fetch(`/games/auction/edit-room/${currentRoom.roomCode}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(updatedRules)
        });

        if (response.ok) {
            socket.emit("room changes made", { roomCode: currentRoom.roomCode });
            document.getElementById('editRoomModal').style.display = 'none';
            timeRemaining = bidTime
        } else {
            alert(`Failed to update room details. ${response.error}`);
        }
    } catch (error) {
        console.error('Error updating room details:', error);
        alert('An error occurred while updating.');
    }
});

async function LoadPublicRooms() {
    const container = document.getElementById("public-rooms");
    container.innerHTML = "";

    try {
        const res = await fetch("/games/auction/load-public/rooms");
        const data = await res.json();

        if (!data.rooms || data.rooms.length === 0) {
            container.innerHTML = "<p>No public rooms available</p>";
            return;
        }

        data.rooms.forEach(room => {
            const roomCard = document.createElement("div");
            roomCard.className = "room-card";
            roomCard.innerHTML = `
<div class="room-info">
<span><strong>Code:</strong> ${room.roomCode}</span>
<span><strong>Creator:</strong> ${room.creator}</span>
<span><strong>Members:</strong> ${room.members}/10</span>
</div>
<button class="join-room-btn">Join</button>
`;

            roomCard.querySelector(".join-room-btn")
                .addEventListener("click", () => joinRoom(room.roomCode));

            container.appendChild(roomCard);
        });

    } catch (err) {
        console.error("Failed to load rooms:", err);
        container.innerHTML = "<p>Error loading rooms</p>";
    }
}

async function joinRoom(roomCode) {
    const res = await fetch(`/games/auction/join-room`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode }),
    });

    const data = await res.json();

    if (data.success) {
        socket.emit("join auction room", {
            roomCode,
            username: currentUser
        });
    } else {
        alert(data.error);
    }
}






/* ============================================================
     4.EVENT LISTENERS
  ============================================================ */

document.addEventListener("DOMContentLoaded", () => {
    if (currentUser != null)
        checkAndRejoinRoom()
})



if (createBtn) {
    createBtn.addEventListener("click", async () => {
        const res = await fetch("/games/auction/create-room", {
            method: "POST",
        });

        const data = await res.json();

        if (data.success) {
            homeDiv.style.display = "none";
            const roomCode = data.room.roomCode;

            socket.emit("join auction room", {
                roomCode,
                username: currentUser
            });
        }
        else {
            alert(data.error);
        }
    });
}

joinBtn.addEventListener("click", () => {
    joinForm.style.display = "flex";
    LoadPublicRooms();
});


document.getElementById("submitJoin").addEventListener("click", async () => {
    const roomCode = joinCodeInput.value.trim();
    if (!roomCode) return alert("Enter a room code");

    const res = await fetch(`/games/auction/join-room`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode }),
    });

    const data = await res.json();
    if (data.success) {
        socket.emit("join auction room", { roomCode, username: currentUser });
    } else {
        alert(data.error);
    }
});







startGameBtn.addEventListener("click", async () => {
    const roomCode = roomCodeSpan.textContent;
    const res = await fetch(`/games/auction/start-game`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomCode }),
    });
    const data = await res.json();
    if (data.success) {
        enforceLandscape()
        // socket.emit("starting", { roomCode });
        await startNextBid(roomCode);
    } else {
        alert(data.error);
    }
});
//Further More Function
function HomePlay() {
    //enforceLandscape()
    if (document.getElementById('home-options-btn').style.display != "none") {
        document.getElementById('home-options-btn').style.display = "none"
        document.getElementById('home-room-btn').style.display = "block"
    }
}

function HomeHTP() {
    //enforceLandscape()
    if (document.getElementById('how-to-play').style.display == "none") {
        document.getElementById('how-to-play').style.display = "block"
    }
    else {
        document.getElementById('how-to-play').style.display = "none"

    }

}


//Full Screen Image View
// FULLSCREEN IMAGE HANDLING

const fullScreenImageContainer = document.getElementById("fullScreenImageContainer");
const fullScreenImage = document.getElementById("fullScreenImage");

// CONFIG
const MIN_SCALE = 1;
const MAX_SCALE = 5;
const WHEEL_SENSITIVITY = 0.001;
const PINCH_SENSITIVITY = 300;

// STATE
let scale = 1;
let offsetX = 0;
let offsetY = 0;
let isPanning = false;
let lastX = 0;
let lastY = 0;

let pointers = {};
let startDist = 0;

// UTIL
function clamp(v, min = MIN_SCALE, max = MAX_SCALE) {
    return Math.min(Math.max(min, v), max);
}
function applyTransform() {
    fullScreenImage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
}

// DESKTOP: Ctrl + wheel to zoom
fullScreenImageContainer.addEventListener("wheel", e => {
    if (e.ctrlKey) {
        e.preventDefault();
        scale = clamp(scale - e.deltaY * WHEEL_SENSITIVITY);
        applyTransform();
    }
}, { passive: false });


// POINTER DOWN: track pointers & maybe start pan
fullScreenImageContainer.addEventListener("pointerdown", e => {
    pointers[e.pointerId] = e;

    // if already zoomed-in and only one pointer, start panning
    if (scale > 1 && Object.keys(pointers).length === 1) {
        isPanning = true;
        lastX = e.clientX;
        lastY = e.clientY;
    }
});

// POINTER MOVE: handle pan OR pinch
fullScreenImageContainer.addEventListener("pointermove", e => {
    if (!(e.pointerId in pointers)) return;
    pointers[e.pointerId] = e;

    const ids = Object.keys(pointers);

    // ——— PAN (single‐finger / mouse drag) ———
    if (isPanning && ids.length === 1) {
        e.preventDefault();
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        // update & clamp offsets
        const maxX = (scale - 1) * fullScreenImage.clientWidth / 2;
        const maxY = (scale - 1) * fullScreenImage.clientHeight / 2;
        offsetX = clamp(offsetX + dx, -maxX, maxX);
        offsetY = clamp(offsetY + dy, -maxY, maxY);

        applyTransform();
        return;
    }

    // ——— PINCH (two‐finger) ———
    if (ids.length === 2) {
        const [p1, p2] = ids.map(id => pointers[id]);
        const curDist = Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY);

        if (!startDist) startDist = curDist;
        e.preventDefault();

        const delta = (curDist - startDist) / PINCH_SENSITIVITY;
        scale = clamp(scale + delta);
        startDist = curDist;

        applyTransform();
    }
}, { passive: false });

// POINTER UP / CANCEL / LEAVE / OUT: cleanup pointers & state
function removePointer(id) {
    delete pointers[id];
    if (Object.keys(pointers).length < 2) startDist = 0;
    if (Object.keys(pointers).length === 0) isPanning = false;
}
["pointerup", "pointercancel", "pointerleave", "pointerout"].forEach(evt => {
    fullScreenImageContainer.addEventListener(evt, e => removePointer(e.pointerId));
});


// YOUR ORIGINAL FUNCTIONS, now reset pan+zoom too:

function openFullscreenMedia(src) {
    console.log("Trying")

    if (fullScreenImage && fullScreenImageContainer) {
        fullScreenImage.src = src;
        fullScreenImageContainer.style.display = "flex";

        // reset state
        scale = 1;
        offsetX = 0;
        offsetY = 0;
        startDist = 0;
        pointers = {};
        isPanning = false;
        fullScreenImage.style.transform = "";
    }
}

function closeFullscreenMedia() {
    console.log("Closing")
    if (fullScreenImageContainer) {
        fullScreenImageContainer.style.display = "none";
    }

    // reset state
    scale = 1;
    offsetX = 0;
    offsetY = 0;
    startDist = 0;
    pointers = {};
    isPanning = false;
    fullScreenImage.style.transform = "";
}

// (Optional) close on Escape key
fullScreenImageContainer.addEventListener("keydown", e => {
    if (e.key === "Escape") closeFullscreenMedia();
});



