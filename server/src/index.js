require('dotenv').config();

// Sentry — initialise before anything else so it captures startup errors
const Sentry = require('@sentry/node');
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 0
  });
  console.log('Sentry initialised');
}

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');

const { apiLimiter, writeLimiter } = require('./middleware/rateLimiter');

// Import routes
const authRoutes = require('./routes/authRoutes');
const projectRoutes = require('./routes/projects');
const automationRoutes = require('./routes/automations');
const activityRoutes = require('./routes/activityRoutes');
const invitationRoutes = require('./routes/invitations');
const notificationRoutes = require('./routes/notifications');
const taskRoutes = require('./routes/tasks');
const searchRoutes = require('./routes/search');
const healthRoute = require('./routes/health');

const realtime = require('./realtime');
const { startScheduler } = require('./services/scheduler');

const IS_PROD = process.env.NODE_ENV === 'production';
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: IS_PROD,
  sameSite: IS_PROD ? 'strict' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
};

const setAuthCookies = (res, token, refreshToken) => {
  res.cookie('access_token', token, { ...COOKIE_OPTIONS, maxAge: 15 * 60 * 1000 });
  res.cookie('refresh_token', refreshToken, COOKIE_OPTIONS);
};

const clearAuthCookies = (res) => {
  res.clearCookie('access_token');
  res.clearCookie('refresh_token');
};

const app = express();
const server = http.createServer(app);

// ─── Security headers ────────────────────────────────────────────────────────
app.use(helmet({
  crossOriginEmbedderPolicy: false,   // relaxed for Socket.IO
  contentSecurityPolicy: IS_PROD ? undefined : false
}));

// ─── CORS ────────────────────────────────────────────────────────────────────
const allowedOrigins = CLIENT_URL.split(',').map((o) => o.trim());
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true
}));

// ─── Body parsing ────────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(require('cookie-parser')());

// ─── Sanitisation ────────────────────────────────────────────────────────────
// Strip $ and . from request bodies/params/query so Mongo operators can't be injected
app.use(mongoSanitize({ replaceWith: '_' }));
// Prevent HTTP parameter pollution (duplicate keys)
app.use(hpp({ whitelist: ['status', 'priority'] }));

// ─── Rate limiting ───────────────────────────────────────────────────────────
app.use('/api', apiLimiter);
app.use('/api', writeLimiter);

// ─── Socket.IO ───────────────────────────────────────────────────────────────
const io = socketIo(server, {
  cors: { origin: allowedOrigins, methods: ['GET', 'POST'], credentials: true }
});
realtime.init(io);

io.on('connection', (socket) => {
  try {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.join(`user:${decoded.userId}`);
    }
  } catch {}

  socket.on('join-project', (projectId) => {
    if (projectId && typeof projectId === 'string' && projectId.length <= 24) {
      socket.join(projectId);
    }
  });

  socket.on('leave-project', (projectId) => {
    if (projectId) socket.leave(String(projectId));
  });
});

// ─── Database ────────────────────────────────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/taskboard-pro', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
  .then(() => {
    console.log('Connected to MongoDB');
    startScheduler();
  })
  .catch((err) => console.error('MongoDB connection error:', err));

// ─── Routes ──────────────────────────────────────────────────────────────────
app.use('/health', healthRoute);
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/automations', automationRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/search', searchRoutes);

// ─── 404 ─────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ message: 'Not found' }));

// ─── Error handler ───────────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) {
    console.error('[error]', err.stack);
    if (process.env.SENTRY_DSN) Sentry.captureException(err);
  }
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid ID format' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
  if (err.message && err.message.startsWith('CORS')) return res.status(403).json({ message: err.message });
  res.status(status).json({ message: IS_PROD ? 'Server error' : err.message });
});

// ─── Startup ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
});

// ─── Graceful shutdown ───────────────────────────────────────────────────────
const shutdown = async (signal) => {
  console.log(`\n${signal} received — shutting down gracefully`);
  server.close(async () => {
    try { await mongoose.connection.close(); } catch {}
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000); // force-exit after 10 s
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
