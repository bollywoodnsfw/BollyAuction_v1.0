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
    if (room.creator.username === currentUser) {
        console.log("Starting New Bid")
        startNextBid(room.roomCode);
    }
});


// ----------------------------------------------------------------------
// Mobile Adjust FUNCTIONS
// ----------------------------------------------------------------------


function enforceLandscape() {
    const isAndroid = /Android/i.test(navigator.userAgent);
    if (isAndroid) {
        goFullscreen();
    }
    if (isAndroid && screen.orientation && screen.orientation.lock) {
        screen.orientation.lock("landscape").catch((err) => {
            console.warn("Orientation lock failed:", err);
        });
    } else if (isAndroid) {
        // Fallback: Show a message if in portrait
        function checkOrientation() {
            if (window.innerHeight > window.innerWidth) {
                document.body.innerHTML = `
            <div style="
                display:flex;
                align-items:center;
                justify-content:center;
                height:100vh;
                width:100vw;
                background:black;
                color:white;
                text-align:center;
                padding:20px;
            ">
                <h2>Please rotate your device to landscape mode</h2>
            </div>`;
            } else {
                location.reload(); // reload game once rotated
            }
        }
        window.addEventListener("resize", checkOrientation);
        checkOrientation();
    }

}


function goFullscreen() {
    // Check if an element is already in fullscreen mode
    if (document.fullscreenElement ||
        document.mozFullScreenElement ||
        document.webkitFullscreenElement ||
        document.msFullscreenElement) {

        console.log("Screen is already in fullscreen mode.");
        return; // Exit the function
    }

    const el = document.documentElement;

    // Request fullscreen using the appropriate vendor-prefixed method
    if (el.requestFullscreen) {
        el.requestFullscreen();
    } else if (el.mozRequestFullScreen) {
        // Firefox
        el.mozRequestFullScreen();
    } else if (el.webkitRequestFullscreen) {
        // Chrome, Safari, Opera
        el.webkitRequestFullscreen();
    } else if (el.msRequestFullscreen) {
        // IE/Edge
        el.msRequestFullscreen();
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

    // --- Lot UI ---
    if (room.status == "Playing" || (room.onTable && room.onTable.name)) {
        if (!room.onTable || !room.onTable.name) {
            console.warn("No onTable found, starting new bidding...");
            startNextBid(room.roomCode)
            return;
        }

        auctionTableDiv.style.display = 'flex';
        switchToAuctionUI();
        //enforceLandscape()


        document.querySelectorAll(".lotName").forEach(element => {
            let index = room.details.bidsDone + 1;
            let total = room.lotPool.length;
            element.textContent = room.onTable.name + " (" + index + "/" + total + ")";
        });

        document.getElementById("lotBasePrice").textContent = ` (Base : $${room.onTable.price})`;
        let Img = document.getElementById("lotImage");
        Img.src = room.onTable.image;
        const newImg = Img.cloneNode(true);
        Img.parentNode.replaceChild(newImg, Img);
        newImg.addEventListener("click", () => openFullscreenMedia(room.onTable.image));
        document.getElementById("currentBid").textContent = `Current Bid: $${room.onTable.currentBid || 0}`;
        document.getElementById("highestBidder").textContent = `Bidder: ${room.onTable.highestBidder || "None"}`;

        const playersGrid = document.getElementById("playersGrid");
        playersGrid.innerHTML = room.players.map((p, index) => {
            const actressListHTML = p.purchases.length
                ? p.purchases
                    .map(
                        (item) =>
                            `<span class="popup-item"><strong>${item.name} </strong> $${item.priceAt}</span>`
                    )
                    .join("")
                : `<span class="popup-item" style="font-style: italic;">No actresses owned.</span>`;

            return `
                       <div class="player-card ${p.username === room.onTable.highestBidder ? "highlight" : ""}">
                           <strong>${p.name.split(" ")[0]}</strong>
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

        // --- Bidding Button Event ---
        const bidBtn = document.getElementById("submitBidBtn");
        // Use remove/add or cloning to prevent duplicate listeners
        const newBidBtn = bidBtn.cloneNode(true);
        bidBtn.parentNode.replaceChild(newBidBtn, bidBtn);
        newBidBtn.addEventListener("click", () => PlaceBid(room.roomCode));

        const currentPlayer = room.players.find(p => p.username === currentUser);
        const purchaseLimit = room.rules?.actressPurchaseLimit ?? 0;
        console.log("Purchase Limit:" + purchaseLimit)
        const purchasedCount = currentPlayer.purchases?.length || 0;
        console.log("Purchased COunt :" + purchasedCount)

        if (purchaseLimit > 0 && purchasedCount >= purchaseLimit) {
            console.log("Inside")
            const bidButton = document.getElementById("submitBidBtn");
            bidButton.disabled = true; // Disable immediately
            bidButton.textContent = "Limit Reached";
        }
        else {
            const bidButton = document.getElementById("submitBidBtn");
            bidButton.disabled = false;
            bidButton.textContent = "Place Bid";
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
        const roomType=room.rules?.roomType??"Private";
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
<div class="lot-image-container">
  <img id="lotImage" src="" alt="Auction Item" />
</div>
<div class="lot-details">
    <p> <span id="currentBid">Current Bid: - </span> 
  <span id="lotBasePrice"></span></p>
 
  <p id="highestBidder">Highest Bidder: -</p>
</div>
</div>

<!-- RIGHT SIDE: Players + Bid Controls -->

<div class="players-panel">
<img src="/images/setting.svg" alt="" id="setting-icon" onclick="ShowSettings()" >
<div id="setting-options" class="hidden" >
    <div class="options-menu">
        <ul class="options-list">
            <li class="options-list-items" onclick="ActressListToggle()" >Actress List</li>
            ${currentRoom.creator.username == currentUser ?
            `<li class="options-list-items" onclick="DeleteRoom()" >Delete Room</li>`
            : `<li class="options-list-items" onclick="ExitRoom()" >Exit Room</li>`}
            <li class="options-list-items" onclick="enforceLandscape()" >Full Screen</li>
            
            </ul>

        </div>
    </div>
<h2 class="lotName lotName-2"> Waiting for lot...</h2>
<div class="players-grid" id="playersGrid"></div>

<div class="bid-controls">
  <div style="width:70%;display:flex;justify-content:space-between;" >
    <input type="number" id="nextBidAmount" placeholder="Enter your bid"/>
  <button id="submitBidBtn">Place Bid</button>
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

    // 1. Calculate Score and Rank
    const rankedPlayers = room.players.map(player => {
        const totalScore = player.purchases.reduce((sum, item) => sum + (item.basePrice / 5), 0);
        const totalSpent = player.purchases.reduce((sum, item) => sum + item.priceAt, 0);

        return {
            name: player.name,
            purchases: player.purchases,
            moneyRemaining: player.money,
            totalScore: Math.round(totalScore),
            totalSpent: totalSpent
        };
    }).sort((a, b) => b.totalScore - a.totalScore);

    // 2. Generate HTML Structure
    let rankHTML = `
<h2 style="text-align: center; margin-bottom: 20px;">Final Auction Results</h2>
<div class="ranking-list">
`;

    rankedPlayers.forEach((player, index) => {
        const rank = index + 1;
        const purchaseCount = player.purchases.length;
        const playerId = player.name.replace(/\s/g, '-') + '-' + rank;

        const purchaseDetailsHTML = player.purchases.map(item => `
    <div class="purchase-item">
        <p><strong>${item.name}</strong> - Purchased at: $${item.priceAt}</p>
    </div>
`).join('');

        rankHTML += `
    <div class="player-rank-item" data-rank="${rank}">
        <div class="rank-header">
            <span class="rank-number">#${rank}</span>
            <span class="player-name">${player.name}</span>
            <span class="player-stats">
                Score: <strong>${player.totalScore}</strong> | 
                Spent: $${player.totalSpent} | 
                Remaining: $${player.moneyRemaining}
            </span>
            <button class="toggle-details" data-target="details-${playerId}" ${purchaseCount === 0 ? 'disabled' : ''}>
                ${purchaseCount > 0 ? 'Show Purchases (' + purchaseCount + ')' : 'No Purchases'}
            </button>
        </div>
        <div id="details-${playerId}" class="purchase-details-content">
            ${purchaseDetailsHTML || '<p style="padding-left: 20px; font-style: italic;">No items purchased.</p>'}
        </div>
    </div>
`;
    });

    // Add the action buttons at the end
    rankHTML += `
</div>
<div style="text-align: center; margin-top: 30px;">
    <button id="deleteRoomBtn2" class="btn-secondary" onclick="DeleteRoom()">Delete Room</button>
    <button id="exitRoomBtn2" class="btn-secondary" onclick="ExitRoom()">Exit Room</button>
</div>
`;



    endScreenDiv.innerHTML = rankHTML;

    // 3. Attach Dropdown Event Listeners
    endScreenDiv.querySelectorAll('.toggle-details').forEach(button => {
        const targetId = button.getAttribute('data-target');
        const contentDiv = document.getElementById(targetId);

        if (contentDiv) {
            contentDiv.style.display = 'none';
            button.addEventListener('click', () => {
                const purchaseCount = contentDiv.querySelectorAll('.purchase-item').length;
                if (contentDiv.style.display === 'none') {
                    contentDiv.style.display = 'block';
                    button.textContent = 'Hide Purchases';
                } else {
                    contentDiv.style.display = 'none';
                    button.textContent = 'Show Purchases (' + purchaseCount + ')';
                }
            });
        }
    });

    let isCreator = room.creator.username === currentUser;

    deleteRoomBtn2.style.display = isCreator ? 'block' : 'none';
    exitRoomBtn2.style.display = isCreator ? 'none' : 'block';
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
    const curretRoomType=document.getElementById('RoomType').textContent;
    const currentMoney = document.getElementById('moneyPerUser').textContent;
    const currentBidTime = document.getElementById('bidTime').textContent.replace(' sec', '');
    const currentMultiplier = document.getElementById('actressMultiplier').textContent;
    let currentLimit = document.getElementById('actressLimit').textContent.replace('/player', '');
    if (currentLimit === 'No Limit') {
        currentLimit = 0; // Default to max if no limit, adjust as needed
    }

    document.getElementById("newRoomType").value=curretRoomType;
    document.getElementById('newmoneyPerUser').value = currentMoney;
    document.getElementById('newbidTime').value = currentBidTime;
    document.getElementById('newactressMultiplier').value = currentMultiplier;
    document.getElementById('newactressPurchaseLimit').value = currentLimit;
}

// Handle form submission
document.getElementById('editRoomForm').addEventListener('submit', async function (event) {
    event.preventDefault();

    const roomType=document.getElementById("newRoomType").value;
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
    if(currentUser!=null)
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
function HomePlay(){
    //enforceLandscape()
    if(document.getElementById('home-options-btn').style.display!="none"){
        document.getElementById('home-options-btn').style.display="none"
        document.getElementById('home-room-btn').style.display="block"
    }
}

function HomeHTP(){
    //enforceLandscape()
    if(document.getElementById('how-to-play').style.display=="none"){
        document.getElementById('how-to-play').style.display="block"
    }
    else{
        document.getElementById('how-to-play').style.display="none"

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



