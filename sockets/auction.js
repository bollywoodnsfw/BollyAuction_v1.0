const mongoose = require("mongoose");
const AuctionRoom = require("../models/AuctionRoom");

const auctionUsers = new Map(); // roomCode -> Map(username -> socketId)
const lastBids = [];
const endingRooms = new Set();
const pendingForcedEnds = new Set();

async function onJoinAuctionRoom(io, socket, { roomCode,username }) {
    socket.join(roomCode);
    socket.username = username;
    socket.roomCode = roomCode;

    if (!auctionUsers.has(roomCode)) auctionUsers.set(roomCode, new Map());
    auctionUsers.get(roomCode).set(username, socket.id);
    
    try {
        await AuctionRoom.findOneAndUpdate(
            { roomCode, "players.username": username },
            { $set: { "players.$.socketId": socket.id } },
            { new: true } 
        );
    } catch (error) {
        console.error(`Error updating socketId for ${username} in ${roomCode}:`, error);
    }

    const room = await AuctionRoom.findOne({ roomCode });

    if (room) {
        console.log("Sending to all client, user joined in room :"+roomCode)
        io.to(roomCode).emit("update ui", room);
    }
}

function onDeleteAuctionRoom(io, socket, { roomCode }) {
    io.to(roomCode).emit("room deleted");
    auctionUsers.delete(roomCode);
}

function onStarting(io, socket, { roomCode }) {
    io.to(roomCode).emit("game started", { message: "The auction is officially starting!" });
}

async function onNewBidStart(io, socket, bidData) {
    const room = await AuctionRoom.findOne({ roomCode: bidData.roomCode });

    if (room) {
        io.to(bidData.roomCode).emit("update ui", room);
    }
}

function onBidPlaced(io, socket, fullRoom) {
    const roomCode = fullRoom.roomCode;
  
    io.to(roomCode).emit("update ui", fullRoom);
    io.to(roomCode).emit("reset timer",fullRoom);
    io.to(roomCode).emit("bid placed",fullRoom);

    const existing = lastBids.find(b => b.roomCode === roomCode);
    if (existing) {
        existing.lastTime = Date.now();
    } else {
        lastBids.push({ roomCode, lastTime: Date.now() });
    }

  }

  async function handleBidEnded(roomCode, io, force = false) {

      // Prevent duplicate settlement
      if (endingRooms.has(roomCode)) {
        if (force) pendingForcedEnds.add(roomCode);
        return;
    }

    try {

         // --- Get last bid record for this room ---
         const lastBidEntry = lastBids.find(b => b.roomCode === roomCode);
         if (!force && lastBidEntry) {
             const diffSeconds = (Date.now() - lastBidEntry.lastTime) / 1000;
 
             if (diffSeconds < 14) {
                 const remaining = Math.max(15 - diffSeconds, 1); // at least 1s
                 console.log(`Bid ended early in ${roomCode}, resetting timer.`);
                 io.to(roomCode).emit("reset timer");
                 return; // stop the rest of the bid-ending logic
             }
         }


        const room = await AuctionRoom.findOne({ roomCode });
        
        // Safety check for room existence
        if (!room || !room.onTable ||!room.onTable.name) {
            console.warn(`handleBidEnded called but room or onTable is missing for roomCode: ${roomCode}`);
            return;
        }
        
        // Check if the lot was SOLD (highestBidder exists)
        if (room.onTable.highestBidder) {
            // --- LOGIC FOR SOLD LOT ---
            const highestBidder = room.onTable.highestBidder;
            const currentBid = room.onTable.currentBid;
            
            // 1. Prepare the item details
            const item = {
                name: room.onTable.name,
                image: room.onTable.image,
                basePrice:room.onTable.price,
                priceAt: currentBid
            };

            // 2. Find the player and process the transaction
            const player = room.players.find(p => p.username === highestBidder);
            if (player) {
                player.money -= currentBid;
                player.purchases.push(item);

                // // 3. Record the sold lot
                // room.soldLot.push({
                //     name: item.name,
                //     image: item.image,
                //     price: currentBid,
                //     owner: highestBidder
                // });
            }

            console.log(`Lot ${item.name} in room ${roomCode} SOLD to ${highestBidder} for $${currentBid}.`);

        } else {
            // --- LOGIC FOR UNSOLD LOT ---
            console.log(`Lot ${room.onTable.name} in room ${roomCode} went UNSOLD.`);
            // No action needed here other than logging, as we proceed to clear the table.
        }

        // --- COMMON CLOSING STEPS (Executed regardless of Sold or Unsold) ---

        // Clear the lot from the table
        room.onTable = {};

        // Increment the bid counter
        if (!room.details) room.details = {};
        room.details.bidsDone = (room.details.bidsDone || 0) + 1;

        // Save the updated room state
        const updatedroom = await room.save();

        // Remove previous lot's bid timestamp
const lastBidIndex = lastBids.findIndex(
    b => b.roomCode === roomCode
);

if (lastBidIndex !== -1) {
    lastBids.splice(lastBidIndex, 1);
}

        // Emit the "bid ended" event to the client to trigger next bid logic
        io.to(roomCode).emit("bid ended", updatedroom);

    } catch (err) {
        console.error("Error in handleBidEnded:", err);
    }
    finally {
        endingRooms.delete(roomCode);
        // Process a forced ending that arrived while settlement was running
        if (pendingForcedEnds.delete(roomCode)) {
            void handleBidEnded(roomCode, io, true);
        }
    }
}

async function onDisconnect(io, socket) {
    const { username, roomCode } = socket;
    if (roomCode && auctionUsers.has(roomCode)) {
        auctionUsers.get(roomCode).delete(username);
        const room = await AuctionRoom.findOne({ roomCode });
        if (room) {
            const playerNames = room.players.map(p => p.name);
            io.to(roomCode).emit("update auction players", playerNames);
        }
    }
}

module.exports = (io, socket) => {
    console.log("Auction socket connected:", socket.id);
    socket.on("join auction room", (data) => onJoinAuctionRoom(io, socket, data));
    socket.on("delete auction room", (data) => onDeleteAuctionRoom(io, socket, data));
    // socket.on("starting", (data) => onStarting(io, socket, data));
    socket.on("new bid start", (bidData) => onNewBidStart(io, socket, bidData));
    socket.on("bid placed", (fullRoom) => onBidPlaced(io, socket, fullRoom));
    socket.on("end the bid", ({ roomCode }) => handleBidEnded(roomCode, io));
    socket.on("auction over", async ({ roomCode }) => {
        const room = await AuctionRoom.findOne({ roomCode });
        io.to(roomCode).emit("auction over", { room });
    });
    socket.on("player exited room",async ({ roomCode }) => {
        const room = await AuctionRoom.findOne({ roomCode });
        io.to(roomCode).emit("update ui", room)
    });
    socket.on("send timer left",async ({ roomCode }) => {
        io.to(roomCode).emit("provide timer")
    });
    socket.on("provided timer",async ({ roomCode,timeLeft }) => {
        io.to(roomCode).emit("timer left", timeLeft)
    });
    socket.on("room changes made",async ({ roomCode }) => {
        const room = await AuctionRoom.findOne({ roomCode });
        io.to(roomCode).emit("update ui", room)
    });
    socket.on("user fold", async ({ roomCode }) => {

    try {

        const room = await AuctionRoom.findOne({ roomCode });

        if (!room) return;

        // Update everyone's UI
        io.to(roomCode).emit("update ui", room);

        const folds = room.onTable?.folds || [];

        // Nobody has placed a bid
        const noBidPlaced = !room.onTable?.highestBidder;

        // Check whether every room member has folded
        const everyoneFolded =
            room.players.length > 0 &&
            room.players.every(player =>
                folds.some(fold => fold.username === player.username)
            );

        if (
            room.onTable?.name &&
            noBidPlaced &&
            everyoneFolded
        ) {
            console.log(`Everyone folded in ${roomCode}. Ending lot.`);

            // Force settlement without waiting for the timer
            await handleBidEnded(roomCode, io, true);
        }

    } catch (error) {
        console.error("Error handling player fold:", error);
    }

});

    
    socket.on("disconnect", () => onDisconnect(io, socket));
  };
