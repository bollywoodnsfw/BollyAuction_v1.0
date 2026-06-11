const mongoose = require('mongoose');

const SettingsSchema = new mongoose.Schema({
  darkMode: { type: Boolean, default: true },
  isPrivate: { type: Boolean, default: false },
  pushNotifications: { type: Boolean, default: true },
  blockedUsers: []                                      //username will be stored
}, { _id: false });

const BioSchema = new mongoose.Schema({
  text: { type: String, default: '' },
  dob: { type: Date,default:null },
  gender: { type: String, enum: ['male','female','other','unspecified'], default: 'unspecified' },
  pic: { type: Number, default: () => Math.floor(Math.random() * 6) + 1 } // store URL or asset id
}, { _id: false });

const UserSchema = new mongoose.Schema({
    name: { type: String, required: true },
    username:{type:String ,required:true},
    password: { type: String, required: true }, // No encryption
    bio: { type: BioSchema, default: () => ({}) },
    chats:[],
    rank:{type:String,required:true},
    coins:{type:Number ,default:0},
    profilepic: { type: Number, default: () => Math.floor(Math.random() * 6) + 1 },
    settings: { type: SettingsSchema, default: () => ({}) },
    loginHistory: [{
      ipAddress: { type: String },
      device: { type: String },
      time: { type: Date, default: Date.now }
    }],
    activityLog: [{
      action: { type: String },
      metadata: { type: String },
      time: { type: Date, default: Date.now }
    }],
    createdAt: { type: Date, default: Date.now }
});

UserSchema.index({ username: 1 });
module.exports =mongoose.model('User', UserSchema)