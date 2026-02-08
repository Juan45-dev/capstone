const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const { createProxyMiddleware } = require('http-proxy-middleware');

require('dotenv').config();

const {
  MONGO_URI = 'mongodb://127.0.0.1:27017/pinesight',
  JWT_SECRET = 'dev_secret_change_me',
  ADMIN_EMAILS = '',
  DETECTION_URL = 'http://127.0.0.1:8000',
  PORT = 4000,
} = process.env;

const app = express();

app.use(cors());
app.use(
  '/api/detect',
  createProxyMiddleware({
    target: DETECTION_URL,
    changeOrigin: true,
    pathRewrite: {
      '^/api/detect': '/',
    },
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(morgan('dev'));

const adminEmailSet = new Set(
  ADMIN_EMAILS.split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
);

mongoose.connect(MONGO_URI).then(() => {
  console.log('✅ Mongo connected');
});

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
  },
  { timestamps: true }
);

const fieldSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    center: {
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true },
    },
    radiusMeters: { type: Number, required: true },
  },
  { timestamps: true }
);

const scanSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fieldId: { type: mongoose.Schema.Types.ObjectId, ref: 'Field', default: null },
    imageUri: { type: String, default: null },
    detections: [
      {
        class: String,
        confidence: Number,
      },
    ],
    location: {
      latitude: Number,
      longitude: Number,
    },
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);
const Field = mongoose.model('Field', fieldSchema);
const Scan = mongoose.model('Scan', scanSchema);

const signToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

const authMiddleware = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [, token] = header.split(' ');
  if (!token) {
    return res.status(401).json({ message: 'Missing token' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user) {
      return res.status(401).json({ message: 'Invalid token' });
    }
    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

const adminMiddleware = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  return next();
};

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'Email already in use.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const isAdmin = adminEmailSet.has(email.toLowerCase());
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: isAdmin ? 'admin' : 'user',
    });
    const token = signToken(user);
    return res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    return res.status(500).json({ message: 'Registration failed.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }
    const token = signToken(user);
    return res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    return res.status(500).json({ message: 'Login failed.' });
  }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  const user = req.user;
  return res.json({ id: user._id, name: user.name, email: user.email, role: user.role });
});

app.get('/api/fields', authMiddleware, async (req, res) => {
  const query = req.query.all === 'true' && req.user.role === 'admin'
    ? {}
    : { owner: req.user._id };
  const fields = await Field.find(query).sort({ createdAt: -1 });
  return res.json(fields);
});

app.post('/api/fields', authMiddleware, async (req, res) => {
  const { name, center, radiusMeters } = req.body;
  if (!name || !center?.latitude || !center?.longitude || !radiusMeters) {
    return res.status(400).json({ message: 'Name, center, and radius are required.' });
  }
  const field = await Field.create({
    owner: req.user._id,
    name,
    center,
    radiusMeters,
  });
  return res.status(201).json(field);
});

app.get('/api/scans', authMiddleware, async (req, res) => {
  const query = req.query.all === 'true' && req.user.role === 'admin'
    ? {}
    : { owner: req.user._id };
  const scans = await Scan.find(query).sort({ createdAt: -1 });
  return res.json(scans);
});

app.post('/api/scans', authMiddleware, async (req, res) => {
  const { fieldId, imageUri, detections = [], location } = req.body;
  const scan = await Scan.create({
    owner: req.user._id,
    fieldId: fieldId || null,
    imageUri: imageUri || null,
    detections,
    location: location || null,
  });
  return res.status(201).json(scan);
});

app.get('/api/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
  const users = await User.find({}).sort({ createdAt: -1 });
  return res.json(users.map((user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  })));
});

app.use('/admin', express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'pine-sight-node' });
});

app.listen(PORT, () => {
  console.log(`🚀 API running on http://localhost:${PORT}`);
});
