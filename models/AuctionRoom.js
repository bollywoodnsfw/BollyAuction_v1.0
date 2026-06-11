const mongoose = require("mongoose");

const PurchaseSchema = new mongoose.Schema({
    name: { type: String, required: true },
    image: { type: String, required: true },
    basePrice:{type:String,required:true},
    priceAt: { type: Number, required: true }
});

const PlayerSchema = new mongoose.Schema({
    name: { type: String, required: true },
    username: { type: String, required: true },
    money: { type: Number, default: 500 },
    purchases: { type: [PurchaseSchema], default: [] },
    socketId: { type: String, default: null } // Optional: for websocket tracking
});

const AuctionRoomSchema = new mongoose.Schema({
    roomCode: { type: String, required: true, unique: true },
    status: { type: String, enum: ["Lobby", "Playing", "Over"], default: "Lobby" },
    creator: { 
        name: { type: String, required: true },
        username: { type: String, required: true },
    },
    players: { type: [PlayerSchema], default: [] },
    
    details:{
        bidsDone:{type:Number,required:false}
    },
    rules:{
        actressMultiplier:{type:Number,required:false,default: 10},
        actressPurchaseLimit:{type:Number,required:false,default:0},
        moneyPerUser:{type:Number,required:false,default:500},
        bidTime: { type: Number, required:false,default: 15},
        roomType:{type: String, enum: ["Public", "Private"], default: "Private"}
    },
    onTable:{
        name: { type: String, required: false },
        image: { type: String, required: false },
        price: { type: Number, required: false },
        currentBid: { type: Number, required: false},
        highestBidder:{type:String, required:false}
    },
    lotPool: [
        {
            name: { type: String, required: true },
            image: { type: String, required: true },
            price: { type: Number, required: true },
        }
    ],
    
   
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

// Update timestamps automatically
AuctionRoomSchema.pre('save', function(next) {
    this.updatedAt = Date.now();
});

module.exports = mongoose.model("AuctionRoom", AuctionRoomSchema);


