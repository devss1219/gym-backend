const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const User = require('./models/user'); 
const app = express();

// --- Middleware ---
// CORS Fix: Production mein requests allow karne ke liye '*' ya specific Netlify URL dalo
app.use(cors({
  origin: '*', 
  methods: ["GET", "POST", "PUT", "DELETE"],
  credentials: true
}));

// Base64 images aur bade data ke liye limit
app.use(express.json({ limit: '10mb' })); 
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// --- MongoDB Connection ---
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected!"))
  .catch((err) => console.log("❌ MongoDB Error:", err));

// Root route (Testing ke liye ki backend live hai ya nahi)
app.get('/', (req, res) => {
  res.send("No Limit Gym Backend is Live and Running!");
});

// --- 1. SIGNUP API ---
app.post('/api/auth/signup', async (req, res) => {
    try {
        const { name, email, password, role, specialization, image } = req.body;
        let user = await User.findOne({ email });
        if (user) return res.status(400).json({ message: "User pehle se hai!" });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        user = new User({ 
            name, 
            email, 
            password: hashedPassword, 
            role: role || 'user', 
            specialization: role === 'trainer' ? specialization : undefined,
            image: role === 'trainer' ? image : undefined 
        });
        await user.save();
        res.status(201).json({ message: "Account Ban Gaya!" });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// --- 2. LOGIN API ---
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ message: "Bhai, ye email register nahi hai!" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: "Password galat hai!" });
        }

        const token = jwt.sign(
            { id: user._id, role: user.role }, 
            process.env.JWT_SECRET || 'secretkey123', 
            { expiresIn: '1d' }
        );

        res.json({
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (err) {
        res.status(500).json({ error: "Server Error: " + err.message });
    }
});

// --- 3. GET ALL USERS ---
app.get('/api/auth/users', async (req, res) => {
    try {
        const users = await User.find().select('-password'); 
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: "Users fetch karne mein error!" });
    }
});

// --- 4. ADMIN DELETE ROUTE ---
app.delete('/api/auth/users/:id', async (req, res) => {
    try {
        await User.findByIdAndDelete(req.params.id);
        res.json({ message: "User successfully delete ho gaya!" });
    } catch (err) { 
        res.status(500).json({ message: "Delete error!" }); 
    }
});

// --- Server Startup ---
// Render hamesha apna port process.env.PORT se deta hai
const PORT = process.env.PORT || 5000; 
app.listen(PORT, () => {
    console.log(`🚀 No Limit Backend running on port ${PORT}`);
});