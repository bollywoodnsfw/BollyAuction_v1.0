const express = require("express");
const session = require("express-session");
const dotenv = require("dotenv").config();
const MongoStore = require("connect-mongo").default;
const mongoose = require('mongoose');

//Models
const User = require('./models/User');

const app = express();

// Middleware setup
app.use(express.json());
app.use(express.urlencoded({ extended: false }));   
app.use(express.static("public"));
app.set("view engine", "ejs");

// Session setup
app.use(
    session({
      secret: process.env.SESSION_SECRET,
      resave: false,
      saveUninitialized: true,
      store: MongoStore.create({
        mongoUrl: process.env.MONGO_DB,
        collectionName: "sessions",
        ttl: 30 * 24 * 60 * 60, // 30 Days
      }),
      cookie: {
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days in milliseconds
        secure: false, // Set true if using HTTPS
        httpOnly: true // Protect against XSS attacks
      }
    })
  );


  // Connect to MongoDB
mongoose.connect(process.env.MONGO_DB, {
    maxpoolSize: 20,             // Keep 10 connections in the pool
    socketTimeoutMS: 30000,   // Close idle connections after 30 seconds of inactivity
    connectTimeoutMS: 10000,   // Max time to wait for a connection to be established
}).then(() => {console.log("Database connected");}).catch(err => {console.error("Connection error", err);});

 
  
const gamesRoutes = require("./routes/auction");
const authRoutes = require("./routes/auth");
app.use("/games", gamesRoutes)
app.use("/auth", authRoutes)

// app.get("/", async (req, res) => {
//   if (req.session.user) {
//     let user = await User.findById(req.session.user._id).lean();
//     return res.render("games/actress-auction", { user })
// }
// else {
//     return res.render("auth/login")
// }
// });

app.get("/", async (req, res) => {

  let user = null;

  if (req.session.user) {
      user = await User.findById(req.session.user._id).lean();
  }

  let isLoggedIn = user != null;

  res.render("games/actress-auction", {
      user,
      isLoggedIn
  });

});
 

const PORT = process.env.PORT || 3000;
const HOST = '::'; // Listen on all IPv6 addresses

const server = app.listen(PORT, HOST, () => {
  console.log(`Server running on http://[${HOST}]:${PORT}`);
});

const io = require("socket.io")(server);
const auctionHandler = require("./sockets/auction");


io.on("connection", (socket) => {
  auctionHandler(io, socket);
});


