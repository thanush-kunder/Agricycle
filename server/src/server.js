import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import connectDB, { isDBConnected } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import listingRoutes from './routes/listingRoutes.js';
import exchangeRoutes from './routes/exchangeRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import wasteAnalysisRoutes from './routes/wasteAnalysisRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { enableMemoryPersistence } from './utils/memoryStore.js';
import { getJwtSecret } from './config/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Configurable & secure CORS middleware for Local Development & Shared Production Deployments
const isProduction = () => process.env.NODE_ENV === 'production';

const getAllowedOrigins = () => {
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(origin => origin && origin !== '*');

  const devOrigins = isProduction()
    ? []
    : [
        'http://localhost:3000',
        'http://localhost:5000',
        'http://localhost:5173',
        'http://localhost:5500',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:5000',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:5500',
      ];

  return [
    ...devOrigins,
    process.env.CLIENT_URL,
    process.env.RENDER_EXTERNAL_URL,
    ...envOrigins,
  ]
    .filter(Boolean)
    .map(o => String(o).trim().replace(/\/+$/, ''));
};

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (same-origin, curl, server-to-server, mobile apps)
      if (!origin) return callback(null, true);

      const normalizedOrigin = String(origin).trim().replace(/\/+$/, '');
      const allowedOrigins = getAllowedOrigins();

      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      if (!isProduction()) {
        const isLocalhost =
          normalizedOrigin.startsWith('http://localhost:') ||
          normalizedOrigin.startsWith('http://127.0.0.1:');
        const isLan =
          normalizedOrigin.startsWith('http://192.168.') ||
          normalizedOrigin.startsWith('http://10.') ||
          /^http:\/\/172\.(1[6-9]|2[0-9]|3[0-1])\./.test(normalizedOrigin);

        if (isLocalhost || isLan) {
          return callback(null, true);
        }
      }

      const corsErr = new Error(`Origin ${origin} is not allowed by CORS`);
      corsErr.statusCode = 403;
      return callback(corsErr);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Session-Id'],
    exposedHeaders: ['X-Session-Id'],
  })
);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Live request logger for AI inquiries in deployment logs
app.use((req, res, next) => {
  if (req.path.startsWith('/api/ai')) {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    let clientIp = 'client';
    try {
      clientIp = req.headers?.['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'client';
    } catch (_) {}
    console.log(`📡 [${timestamp}] Incoming AI Request: ${req.method} ${req.path} (${String(clientIp).split(',')[0].trim()})`);
  }
  next();
});

// Transparent HTTP proxy normalization (handles proxy requests for 10.126.105.53)
app.use((req, res, next) => {
  if (req.url.startsWith('http://') || req.url.startsWith('https://')) {
    try {
      const u = new URL(req.url);
      req.url = u.pathname + u.search;
    } catch (e) {}
  }
  next();
});

// Proxy Auto-Config (PAC) endpoint for Windows/Chrome routing
app.get('/proxy.pac', (req, res) => {
  res.setHeader('Content-Type', 'application/x-ns-proxy-autoconfig');
  res.send(`function FindProxyForURL(url, host) {
  if (host === "10.126.105.53") {
    return "PROXY 127.0.0.1:5000";
  }
  return "DIRECT";
}`);
});

// Serve static uploaded files
const uploadDir = path.join(__dirname, '../uploads');
app.use('/uploads', express.static(uploadDir));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/exchanges', exchangeRoutes);
app.use('/api/match', matchRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/waste-analysis', wasteAnalysisRoutes);
app.use('/api/admin', adminRoutes);

// Serve AgriCycle-Multipage frontend
const multipageDir = path.join(__dirname, '../../AgriCycle-Multipage');
const clientDistDir = path.join(__dirname, '../../client/dist');
app.use(express.static(multipageDir));
app.use(express.static(clientDistDir));

// Health check endpoint
app.get('/api/health', (req, res) => {
  const dbConnected = isDBConnected();
  res.status(200).json({
    status: 'ok',
    service: 'AgriCycle Backend API',
    database: {
      connected: dbConnected,
      mode: dbConnected ? 'mongodb' : 'in-memory (non-persistent)',
    },
    timestamp: new Date().toISOString(),
  });
});

// SPA fallback: return index.html for non-API client routes
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return next();
  }
  const indexPath = path.join(clientDistDir, 'index.html');
  res.sendFile(indexPath, (err) => {
    if (err) next();
  });
});

// Global 404 handler for undefined routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// Global error handling middleware
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error('Unhandled Server Error:', err.stack);
  }
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

// Start server if launched directly
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMainModule) {
  // Fail fast in production if JWT_SECRET is missing or insecure
  getJwtSecret();
  enableMemoryPersistence(path.join(__dirname, '../data/store.json'));
  connectDB();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 AgriCycle backend server running on http://0.0.0.0:${PORT} (port ${PORT})`);
  });
}

export default app;
