const express = require('express');
const router = express.Router();
const User = require('../models/User');

const mongoose = require("mongoose");
require("dotenv").config();



async function createAdmin() {
  try {
    await mongoose.connect(process.env.MONGO_DB);

    const existing = await User.findOne({ username: "joker" });

    // if (existing) {
    //   console.log("Admin already exists");
    //   process.exit(0);
    // }

    const admin = await User.create({
      name: "Tejas",
      username: "tejas",
      password: "tejas@0301",
      rank: "Player"
    });

    console.log("Admin created:", admin.username);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

// Login endpoint (supports username or email)
router.post('/login', async (req, res) => {
    const { identifier, password } = req.body; // identifier can be username or email

    try {
        // Check for user by username or normalized email
        let user = await User.findOne({
            $or: [
                { username: identifier },
            ]
        });

        if (!user) {
            return res.status(400).json({ message: 'User not found' });
        }

        if (user.password !== password) {
            return res.status(400).json({ message: 'Invalid Password' });
        }

        // Check if user is banned
        if (user.rank === "Banned") {
            return res.status(403).json({ message: 'Your account has been banned. Contact support.' });
        }

        // Store user in session
        req.session.user = user;
        res.status(200).json({ message: 'Login successful' });
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ message: 'Server error' });
    }
});


module.exports = router;
