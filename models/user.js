const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['user', 'trainer', 'admin'], default: 'user' },
    // Trainer profile fields
    specialization: { type: String },
    image: { type: String },
    bio: { type: String, default: '' },
    experience: { type: String, default: '' },
    rating: { type: Number, default: 4.5 }
});

module.exports = mongoose.model('User', UserSchema);