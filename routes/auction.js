const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

const User = require('../models/User');
const AuctionRoom = require("../models/AuctionRoom");

router.post('/auction/create-room', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ success: false, error: 'Not logged in' });
        }

        const user = await User.findById(req.session.user._id);
        if (!user) return res.status(404).json({ success: false, error: 'User not found' });

        if (user.rank!="Admin" && user.rank!="Moderator") 
        {
            return res.status(404).json({ success: false, error: 'User not Allowed to Create Room' });
        }
            

        const roomCode = generateRoomCode();

        // Load actresses JSON and prepare initial lot pool
        const filePath = path.join(__dirname, '..', 'public','json', 'actresses.json');
        const data = await fs.readFile(filePath, 'utf8');
        let actresses = JSON.parse(data);

        if (!Array.isArray(actresses) || actresses.length === 0) {
            return res.status(400).json({ success: false, error: 'No actresses available' });
        }

        // Initially assuming 1 player (creator) -> can adjust later
        const lotCount = 10;

        // Star distribution target
        const starDistribution = {
            5: Math.round(lotCount * 0.10),
            4: Math.round(lotCount * 0.25),
            3: Math.round(lotCount * 0.30),
            2: Math.round(lotCount * 0.25),
            1: Math.round(lotCount * 0.10)
        };

        // Adjust rounding
        let totalTarget = Object.values(starDistribution).reduce((a, b) => a + b, 0);
        if (totalTarget !== lotCount) {
            starDistribution[3] += lotCount - totalTarget;
        }

        // Select actresses
        const selectedActresses = [];
        for (const [star, count] of Object.entries(starDistribution)) {
            const starActresses = actresses.filter(a => a.star === parseInt(star));
            shuffle(starActresses);

            const takeCount = Math.min(count, starActresses.length);
            selectedActresses.push(...starActresses.slice(0, takeCount));
        }

        // Fill missing from remaining
        if (selectedActresses.length < lotCount) {
            const remaining = actresses.filter(a => !selectedActresses.includes(a));
            shuffle(remaining);
            selectedActresses.push(...remaining.slice(0, lotCount - selectedActresses.length));
        }

        // Shuffle final list
        shuffle(selectedActresses);

        const finalLotPool = selectedActresses.slice(0, lotCount).map(actress => ({
            name: actress.name,
            image: actress.image,
            price: actress.star * 5
        }));

        // Create new room with lots already ready
        const room = new AuctionRoom({
            roomCode,
            creator: {
                name: user.name,
                username: user.username,
            },
            players: [{
                name: user.name,
                username: user.username,
                socketId: null
            }],
            details: {
                bidsDone: 0
            },
            lotPool: finalLotPool,
        });

        await room.save();

        res.json({ success: true, room });
    } catch (err) {
        console.error('Error creating auction room:', err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});


router.post('/auction/start-game', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ success: false, error: 'Not logged in' });
    }

    const { roomCode } = req.body;
    const username = req.session.user.username;

    try {
        const room = await AuctionRoom.findOne({ roomCode });
        if (!room) {
            return res.status(404).json({ success: false, error: 'Room not found' });
        }

        // Only creator can start
        if (room.creator.username !== username) {
            return res.status(403).json({ success: false, error: 'Only the creator can start the game' });
        }

        // ✅ Just mark it as playing
        room.status = 'Playing';
        room.details.bidsDone = 0;
        await room.save();

        res.json({
            success: true,
            message: `Auction started with ${room.lotPool.length} lots`,
            roomCode: room.roomCode
        });

    } catch (err) {
        console.error('Error starting auction game:', err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});


// Utility to generate 6-character alphanumeric code
function generateRoomCode() {
    return Math.random().toString(36).substr(2, 6).toUpperCase();
}

async function adjustPool(roomCode) {
    try {
      const room = await AuctionRoom.findOne({ roomCode });
      if (!room) return console.error("Room not found for adjustPool:", roomCode);
  
      // Load actresses JSON
      const filePath = path.join(__dirname, "..", "public", "json", "actresses.json");
      const data = await fs.readFile(filePath, "utf8");
      let actresses = JSON.parse(data);
  
      if (!Array.isArray(actresses) || actresses.length === 0) {
        return console.warn("No actresses available to adjust pool.");
      }
  
      // 🧠 Remove actresses already in the room's lotPool
      const existingNames = new Set(room.lotPool.map(lot => lot.name));
      actresses = actresses.filter(a => !existingNames.has(a.name));
  
      // 🧮 Calculate how many lots should exist
      const expectedLots = room.players.length * room.rules.actressMultiplier;
      const currentLots = room.lotPool?.length || 0;
      const lotsNeeded = expectedLots - currentLots;
  
      if (lotsNeeded <= 0) {
        // Pool is overfilled, slice it down to the expected size
        const lotsToRemove = Math.abs(lotsNeeded);
        room.lotPool = room.lotPool.slice(0, expectedLots); // Keeps the first 'expectedLots' elements
        await room.save();

        console.log(`✂️ Room ${roomCode} lot pool was overfilled (${currentLots}), removed ${lotsToRemove} lots. New size: ${room.lotPool.length}`);
        return;
      }
  
      console.log(`🎬 Need ${lotsNeeded} more lots to reach target for room ${roomCode}`);
  
      // 🧾 Select actresses
      let selectedActresses = [];
  
      // If remaining actresses are fewer than needed, take all remaining
      if (actresses.length <= lotsNeeded) {
        console.log(`⚠️ Only ${actresses.length} actresses left, adding all remaining.`);
        selectedActresses = actresses;
      } else {
        // Normal distribution if enough actresses exist
        const starDistribution = {
          5: Math.round(lotsNeeded * 0.10),
          4: Math.round(lotsNeeded * 0.25),
          3: Math.round(lotsNeeded * 0.30),
          2: Math.round(lotsNeeded * 0.25),
          1: Math.round(lotsNeeded * 0.10)
        };
  
        // Adjust for rounding mismatch
        let totalTarget = Object.values(starDistribution).reduce((a, b) => a + b, 0);
        if (totalTarget !== lotsNeeded) {
          starDistribution[3] += lotsNeeded - totalTarget;
        }
  
        // 🎯 Select actresses based on star
        for (const [star, count] of Object.entries(starDistribution)) {
          const starActresses = actresses.filter(a => a.star === parseInt(star));
          shuffle(starActresses);
          selectedActresses.push(...starActresses.slice(0, count));
        }
  
        // If still short, fill remaining from leftover actresses
        if (selectedActresses.length < lotsNeeded) {
          const remaining = actresses.filter(a => !selectedActresses.includes(a));
          shuffle(remaining);
          selectedActresses.push(...remaining.slice(0, lotsNeeded - selectedActresses.length));
        }
      }
  
      shuffle(selectedActresses);
  
      // 🎁 Convert to final lot format
      const newLots = selectedActresses.map(a => ({
        name: a.name,
        image: a.image,
        price: a.star * 5
      }));
  
      // ✅ Add to room's existing pool
      room.lotPool.push(...newLots);
      await room.save();
  
      console.log(`✅ Room ${roomCode} lot pool adjusted to ${room.lotPool.length} total lots.`);
    } catch (err) {
      console.error("Error adjusting pool:", err);
    }
  }
  

// Utility shuffle function
function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}



router.get('/auction/active-room', async (req, res) => {
    if (!req.session.user) {
        return res.json({ success: false, error: 'Not logged in' });
    }

    try {
        const username = req.session.user.username;

        // Find a room where the user is a player and the game hasn't ended
        const room = await AuctionRoom.findOne({
            'players.username': username,
            // You'll likely need a 'status' or 'end' field later. 
            // For now, assume any room they are in is the active one.
        });

        if (room) {
            // Return the room data
            res.json({ success: true, room });
        } else {
            res.json({ success: false, error: 'No active room found' });
        }
    } catch (err) {
        console.error('Error checking active room:', err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

router.post('/auction/join-room', async (req, res) => {
    const { roomCode } = req.body;

    if (!req.session.user) return res.status(401).json({ success: false, error: "Not logged in" });

    try {
        const user = await User.findById(req.session.user._id);
        if (!user) return res.status(404).json({ success: false, error: "User not found" });

        const room = await AuctionRoom.findOne({ roomCode });
        if (!room) return res.status(404).json({ success: false, error: "Room not found" });

        // Add player if not already in room
        let newPlayerJoined = false;
        if (!room.players.some(p => p.username === user.username)) {
            room.players.push({
                name: user.name,
                username: user.username,
                socketId: null
            });
            await room.save();
             newPlayerJoined = true;
        }

        // ✅ Adjust pool only if a new player joined
        if (newPlayerJoined) {
            await adjustPool(roomCode);
        }

        res.json({ success: true, room });
    } catch (err) {
        console.error("Error joining room:", err);
        res.status(500).json({ success: false, error: "Server error" });
    }
});

router.delete('/auction/delete-room/:roomCode', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ success: false, error: 'Not logged in' });
    }
    const { roomCode } = req.params;
    const username = req.session.user.username;

    try {
        const room = await AuctionRoom.findOne({ roomCode });

        if (!room) {
            return res.status(404).json({ success: false, error: 'Room not found' });
        }

        // Ensure only the creator can delete the room
        if (room.creator.username !== username) {
            return res.status(403).json({ success: false, error: 'Only the creator can delete the room' });
        }

        await AuctionRoom.deleteOne({ roomCode });

        res.json({ success: true, message: 'Room deleted successfully' });
    } catch (err) {
        console.error('Error deleting auction room:', err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

router.delete('/auction/exit-room/:roomCode', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ success: false, error: 'Not logged in' });
    }

    const { roomCode } = req.params;
    const username = req.session.user.username;

    try {
        const room = await AuctionRoom.findOne({ roomCode });

        if (!room) {
            return res.status(404).json({ success: false, error: 'Room not found' });
        }

        // Prevent creator from using Exit Room — they should use Delete Room instead
        if (room.creator.username === username) {
            return res.status(403).json({ success: false, error: 'Creator cannot exit their own room' });
        }

        const initialCount = room.players.length;
        room.players = room.players.filter(p => p.username !== username);

        if (room.players.length === initialCount) {
            return res.status(404).json({ success: false, error: 'Player not found in this room' });
        }

        await room.save();

        res.json({ success: true, message: 'You have exited the room' });
        await adjustPool(roomCode);
    } catch (err) {
        console.error('Error exiting auction room:', err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

router.post('/auction/edit-room/:roomcode', async (req, res) => {
    const { roomcode } = req.params;
    const { roomType, moneyPerUser, bidTime, actressMultiplier, actressPurchaseLimit } = req.body;
    // console.log(moneyPerUser)
    // console.log(bidTime)
    // console.log(actressMultiplier)
    // console.log(actressPurchaseLimit)

    // Basic validation
    if (!moneyPerUser || !bidTime || !actressMultiplier) {
        return res.status(400).json({ error: 'All fields are required' });
    }


    if (actressPurchaseLimit > actressMultiplier) {
        return res.status(400).json({ error: 'Actress Purchase Limit cannot be more than Actress Lot Multiple' });
    }

    if (bidTime < 15 || bidTime > 30) {
        return res.status(400).json({ error: 'Bid Time must be between 15 and 30 seconds' });
    }

    if (actressMultiplier < 8 || actressMultiplier > 12) {
        return res.status(400).json({ error: 'Actress Lot Multiple must be between 8 and 12' });
    }

    if (actressPurchaseLimit < 0 || actressPurchaseLimit > 12) {
        return res.status(400).json({ error: 'Actress Purchase Limit must be between 7 and 12' });
    }
    
    // Allowed money values: 500,600,700,800,900,1000
    const allowedMoney = [500, 600, 700, 800, 900, 1000];
    if (!allowedMoney.includes(moneyPerUser)) {
        return res.status(400).json({ error: 'Money per Player must be one of: 500,600,700,800,900,1000' });
    }

    try {
        const room = await AuctionRoom.findOne({ roomCode: roomcode });

        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }

        // Update rules
        room.rules.roomType=roomType;
        room.rules.moneyPerUser = moneyPerUser;
        room.rules.bidTime = bidTime;
        room.rules.actressMultiplier = actressMultiplier;
        room.rules.actressPurchaseLimit = actressPurchaseLimit;

        // Update all players' money to the new moneyPerUser
        room.players.forEach(player => {
            player.money = moneyPerUser;
        });

        // Save the updated room
        await room.save();
        await adjustPool(room.roomCode) 

        res.status(200).json({ message: 'Room details updated successfully', room });
    } catch (error) {
        console.error('Error updating room:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/auction/start-bid/:roomCode', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ success: false, error: 'Not logged in' });
    }
    const { roomCode } = req.params;
    const username = req.session.user.username;

    try {
        const room = await AuctionRoom.findOne({ roomCode });

        if (!room || room.status !== 'Playing') {
            return res.status(400).json({ success: false, error: 'Room not found or game not started' });
        }

        // Ensure only the creator can advance the bid
        if (room.creator.username !== username) {
            return res.status(403).json({ success: false, error: 'Only the creator can start the bid' });
        }

        const lotIndex = room.details.bidsDone;

        // Logic to select the current lot
        if (lotIndex < room.lotPool.length) {
            const lot = room.lotPool[lotIndex];

            // 1. Update the 'onTable' object strictly based on schema
            room.onTable = {
                name: lot.name,
                image: lot.image,
                price: lot.price,
                currentBid: null, // Initialize current bid to the base price
                highestBidder: ""
            };

            await room.save();

            // 2. Construct the full lot state to send back to the client for socket broadcast.
            // This includes temporary state (highestBidder, basePrice) not stored in 'onTable'.
            const fullLotState = {
                roomCode,
                name: lot.name,
                image: lot.image,
                basePrice: lot.price,
                currentBid: room.onTable.currentBid,
                highestBidder: "", // Initial highest bidder is null
            };

            // Success: Send the current lot data to the client
            res.json({ success: true, lot: fullLotState, creatorUsername: room.creator.username,room:room });
        }
        else {
            // All lots sold - end game logic here
            room.status = 'Over';
            await room.save();
            res.json({
                success: true,
                lot: null,
                creatorUsername: room.creator.username,
                message: "All lots have been sold. The auction is over."
            });
        }

    } catch (err) {
        console.error('Error starting bid:', err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

router.post('/auction/place-bid/:roomCode', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ success: false, error: 'Not logged in' });
    }
    const { roomCode } = req.params;
    const { bidAmount, username } = req.body;

    try {
        const room = await AuctionRoom.findOne({ roomCode });

        if (!room || room.status !== 'Playing') {
            console.log("Auction not active", room);
            return res.status(400).json({ success: false, error: 'Auction not active.' });
        }

        // 1. Check if a lot is currently on the table
        if (!room.onTable || !room.onTable.name) {
            console.log("No one on table", room);
            return res.status(400).json({ success: false, error: 'No item is currently up for auction.' });
        }

        const currentBid = room.onTable.currentBid || 0;
        const basePrice = room.onTable.price;

        // 2. Check if bid is valid (higher than current bid/base price)
        let minNextBid = currentBid > 0 ? currentBid + 5 : basePrice;

        if (bidAmount < minNextBid) {
            console.log(`Low bid attempt: ${bidAmount}, required: ${minNextBid}`);
            return res.status(400).json({ success: false, error: `Bid must be at least $${minNextBid}.` });
        }

        // 3. Check if player has enough money
        const player = room.players.find(p => p.username === username);

        if (!player) {
            return res.status(404).json({ success: false, error: 'Player not found in room.' });
        }

        if (player.money < bidAmount) {
            console.log("low funds", room);
            return res.status(400).json({ success: false, error: `Insufficient funds. You only have $${player.money}.` });
        }

        // --- Validation Successful: Update DB ---
        room.onTable.currentBid = bidAmount;
        room.onTable.highestBidder = username;

        await room.save();

        // Return success so the client can emit the socket event
        const updatedRoom = await room.save();
        // Return the whole updated room object
        res.json({ success: true, room: updatedRoom.toObject(), message: 'Bid successfully validated and recorded.' });

    } catch (err) {
        console.error('Error placing bid:', err);
        res.status(500).json({ success: false, error: 'Server error during bid processing.' });
    }
});

router.get("/auction/load-public/rooms", async (req, res) => {
    try {
        const rooms = await AuctionRoom.find({
            "rules.roomType": "Public",
            status: "Lobby"
        })
        .select("roomCode creator players createdAt")
        .sort({ createdAt: -1 });

        const formattedRooms = rooms.map(room => ({
            roomCode: room.roomCode,
            creator: room.creator.name,
            members: room.players.length
        }));

        res.json({
            success: true,
            rooms: formattedRooms
        });

    } catch (err) {
        console.error("Load public rooms error:", err);
        res.status(500).json({
            success: false,
            error: "Failed to load public rooms"
        });
    }
});



module.exports = router;
