require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { errorHandler, notFound, createError } = require('./middleware/errorMiddleware');

// Route modules
const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/users.routes');
const supplierRoutes = require('./modules/suppliers/suppliers.routes');
const productRoutes = require('./modules/products/products.routes');
const orderRoutes = require('./modules/orders/orders.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const requestRoutes = require('./modules/requests/requests.routes');
const notificationRoutes = require('./modules/notifications/notifications.routes');

const app = express();

// Trust first proxy (required on Render / cloud reverse proxies for accurate rate-limit IPs)
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS — credentials mode required for HttpOnly cookies
const envOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173,http://localhost:5174,http://localhost:5175')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const defaultProductionOrigins = ['https://farm2vendor.com', 'https://www.farm2vendor.com'];
const allowedOrigins = [...new Set([...envOrigins, ...defaultProductionOrigins])];

// Optional strict preview pattern scoped ONLY to your exact Vercel project slug
const vercelProjectSlug = (process.env.VERCEL_PROJECT_SLUG || '').trim();
const escapedVercelSlug = vercelProjectSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const allowedVercelPreviewRegex = escapedVercelSlug
  ? new RegExp(`^https:\\/\\/${escapedVercelSlug}(?:-[a-z0-9-]+)?\\.vercel\\.app$`, 'i')
  : null;

function isOriginAllowed(origin) {
  if (!origin) return true; // Mobile apps, curl, or server-to-server requests
  const normalized = origin.replace(/\/+$/, '');

  if (allowedOrigins.includes(normalized)) return true;

  if (allowedVercelPreviewRegex && allowedVercelPreviewRegex.test(normalized)) {
    return true;
  }

  // In development allow any localhost / 127.0.0.1 port
  if (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) {
    return true;
  }

  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) return callback(null, true);
      callback(createError(403, 'CORS: origin not allowed'));
    },
    credentials: true,
  })
);

// Global API rate limiter (200 requests per 15 min per IP)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { success: false, message: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Body parsing (10kb globally; scoped 3mb limit ONLY for validated image attachments on /api/v1/requests)
const defaultJsonParser = express.json({ limit: '10kb' });
const requestsJsonParser = express.json({ limit: '3mb' });
app.use((req, res, next) => {
  if (req.path.startsWith('/api/v1/requests')) {
    return requestsJsonParser(req, res, next);
  }
  return defaultJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser(process.env.COOKIE_SECRET));

// Root info endpoint (unauthenticated)
app.get('/', (_req, res) => {
  res.json({
    success: true,
    name: 'WholesaleLink API',
    message: 'Ghana B2B Fresh Farm Produce Marketplace API is live',
    status: 'online',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      auth: '/api/v1/auth',
      users: '/api/v1/users',
      suppliers: '/api/v1/suppliers',
      products: '/api/v1/products',
      orders: '/api/v1/orders',
      admin: '/api/v1/admin',
      requests: '/api/v1/requests',
      notifications: '/api/v1/notifications',
    },
  });
});

// Health check (unauthenticated)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), service: 'wholesalelink-api' });
});

// API routes
app.use('/api/v1', apiLimiter);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/suppliers', supplierRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/requests', requestRoutes);
app.use('/api/v1/notifications', notificationRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

module.exports = app;
