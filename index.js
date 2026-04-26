const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const User = require('./models/user');
const Booking = require('./models/Booking');
const app = express();

// --- Middleware ---
app.use(cors({
  origin: '*',
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// --- MongoDB Connection ---
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected!"))
  .catch((err) => console.log("❌ MongoDB Error:", err));

// ================================================
// JWT AUTH MIDDLEWARE
// ================================================
const authMiddleware = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ message: "Access denied. No token." });
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secretkey123');
        req.user = decoded;
        next();
    } catch (err) {
        res.status(403).json({ message: "Invalid or expired token." });
    }
};

// ================================================
// ROOT ROUTE
// ================================================
app.get('/', (req, res) => {
  res.send("No Limit Gym Backend is Live and Running!");
});

// ================================================
// AUTH ROUTES
// ================================================

// --- 1. SIGNUP ---
app.post('/api/auth/signup', async (req, res) => {
    try {
        const { name, email, password, role, specialization, image, bio, experience } = req.body;
        let user = await User.findOne({ email });
        if (user) return res.status(400).json({ message: "User already exists!" });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        user = new User({
            name,
            email,
            password: hashedPassword,
            role: role || 'user',
            specialization: role === 'trainer' ? specialization : undefined,
            image: role === 'trainer' ? image : undefined,
            bio: role === 'trainer' ? (bio || '') : undefined,
            experience: role === 'trainer' ? (experience || '') : undefined,
        });
        await user.save();
        res.status(201).json({ message: "Account created!" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- 2. LOGIN ---
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user) return res.status(400).json({ message: "Email not registered!" });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: "Incorrect password!" });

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

// --- 3. GET ALL USERS (Admin) ---
app.get('/api/auth/users', async (req, res) => {
    try {
        const users = await User.find().select('-password');
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: "Users fetch error!" });
    }
});

// --- 4. ADMIN DELETE ---
app.delete('/api/auth/users/:id', async (req, res) => {
    try {
        await User.findByIdAndDelete(req.params.id);
        res.json({ message: "User deleted!" });
    } catch (err) {
        res.status(500).json({ message: "Delete error!" });
    }
});

// ================================================
// TRAINER ROUTES
// ================================================

// --- 5. GET ALL TRAINERS (with profile data) ---
app.get('/api/trainers', async (req, res) => {
    try {
        const trainers = await User.find({ role: 'trainer' }).select('-password');
        res.json(trainers);
    } catch (err) {
        res.status(500).json({ message: "Trainers fetch error!" });
    }
});

// --- 6. GET SINGLE TRAINER BY ID ---
app.get('/api/trainers/:id', async (req, res) => {
    try {
        const trainer = await User.findById(req.params.id).select('-password');
        if (!trainer || trainer.role !== 'trainer') {
            return res.status(404).json({ message: "Trainer not found!" });
        }
        res.json(trainer);
    } catch (err) {
        res.status(500).json({ message: "Trainer fetch error!" });
    }
});

// ================================================
// BOOKING ROUTES
// ================================================

// --- 7. CREATE BOOKING (Member) ---
app.post('/api/bookings', authMiddleware, async (req, res) => {
    try {
        const { trainerId, category, message, preferredDate, preferredTime } = req.body;
        const booking = new Booking({
            memberId: req.user.id,
            trainerId,
            category,
            message,
            preferredDate,
            preferredTime,
        });
        await booking.save();
        res.status(201).json({ message: "Session booked!", booking });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- 8. GET MEMBER'S OWN BOOKINGS ---
app.get('/api/bookings/my', authMiddleware, async (req, res) => {
    try {
        const bookings = await Booking.find({ memberId: req.user.id })
            .populate('trainerId', 'name specialization image')
            .sort({ createdAt: -1 });
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- 9. GET TRAINER'S INCOMING BOOKINGS ---
app.get('/api/bookings/trainer', authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== 'trainer') {
            return res.status(403).json({ message: "Only trainers can access this." });
        }
        const bookings = await Booking.find({ trainerId: req.user.id })
            .populate('memberId', 'name email')
            .sort({ createdAt: -1 });
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- 10. UPDATE BOOKING STATUS (Trainer) ---
app.patch('/api/bookings/:id', authMiddleware, async (req, res) => {
    try {
        if (req.user.role !== 'trainer') {
            return res.status(403).json({ message: "Only trainers can update bookings." });
        }
        const { status, workoutPlan } = req.body;
        const booking = await Booking.findByIdAndUpdate(
            req.params.id,
            { status, workoutPlan },
            { new: true }
        );
        if (!booking) return res.status(404).json({ message: "Booking not found!" });
        res.json({ message: "Booking updated!", booking });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ================================================
// SERVER STARTUP
// ================================================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 No Limit Backend running on port ${PORT}`);
});