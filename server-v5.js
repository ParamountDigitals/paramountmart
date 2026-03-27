/**
 * PARAMOUNT E-STORE — ENTERPRISE SERVER
 * Production-grade Node.js e-commerce platform
 * Modular architecture, comprehensive security, monitoring, scaling-ready
 */

const express = require('express');
const cors = require('cors');
const compression = require('compression');
const path = require('path');

const config = require('./config/config');
const logger = require('./config/logger')('Server');
const {
  authenticate,
  requireAdmin,
  errorHandler,
  requestLogger,
  corsMiddleware,
  securityHeaders,
  requestTimeout,
  createRateLimiter,
} = require('./middleware');

// Validate configuration
config.validate();

// Initialize Express app
const app = express();

// ═══════════════════════════════════════════════════════════════════════════
// MIDDLEWARE SETUP
// ═══════════════════════════════════════════════════════════════════════════

// Trust proxy in production
if (config.isProduction) {
  app.set('trust proxy', 1);
}

// Request logging
app.use(requestLogger);

// Security headers
app.use(securityHeaders);

// CORS
app.use(corsMiddleware);

// Compression
app.use(compression());

// Request timeout
app.use(requestTimeout(30000));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Rate limiting
const apiLimiter = createRateLimiter({
  windowMs: config.RATE_LIMIT.WINDOW_MS,
  maxRequests: config.RATE_LIMIT.MAX_REQUESTS,
  keyPrefix: 'api',
});

const authLimiter = createRateLimiter({
  windowMs: config.RATE_LIMIT.AUTH_WINDOW_MS,
  maxRequests: config.RATE_LIMIT.AUTH_MAX_REQUESTS,
  keyPrefix: 'auth',
});

app.use('/api/', apiLimiter);

// ═══════════════════════════════════════════════════════════════════════════
// HEALTH CHECK ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: config.NODE_ENV,
  });
});

app.get('/health/ready', (req, res) => {
  // Check database connection, cache, etc.
  const isReady = true; // Would check actual services here

  res.status(isReady ? 200 : 503).json({
    ready: isReady,
    timestamp: new Date().toISOString(),
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// API V1 ROUTES
// ═══════════════════════════════════════════════════════════════════════════

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');
const analyticsRoutes = require('./routes/analytics');

// Auth routes (with rate limiting)
app.use('/api/v1/auth', authLimiter, authRoutes);

// Product routes
app.use('/api/v1/products', productRoutes);

// Order routes (requires authentication)
app.use('/api/v1/orders', authenticate, orderRoutes);

// Admin routes (requires admin role)
app.use('/api/v1/admin', authenticate, requireAdmin, adminRoutes);

// Analytics routes (requires authentication)
app.use('/api/v1/analytics', authenticate, analyticsRoutes);

// ═══════════════════════════════════════════════════════════════════════════
// API DOCUMENTATION
// ═══════════════════════════════════════════════════════════════════════════

if (config.SWAGGER_ENABLED) {
  const swaggerUi = require('swagger-ui-express');
  const swaggerDocument = require('./docs/swagger.json');

  app.use('/api/docs', swaggerUi.serve);
  app.get('/api/docs', swaggerUi.setup(swaggerDocument));
}

// ═══════════════════════════════════════════════════════════════════════════
// STATIC PAGES
// ═══════════════════════════════════════════════════════════════════════════

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/admin', authenticate, requireAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ═══════════════════════════════════════════════════════════════════════════
// 404 HANDLER
// ═══════════════════════════════════════════════════════════════════════════

app.use((req, res) => {
  logger.warn('Route not found', { method: req.method, path: req.path });
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    path: req.path,
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ═══════════════════════════════════════════════════════════════════════════

app.use(errorHandler);

// ═══════════════════════════════════════════════════════════════════════════
// SERVER STARTUP
// ═══════════════════════════════════════════════════════════════════════════

const startServer = async () => {
  try {
    logger.info('Starting Paramount E-Store', config.getSummary());

    const server = app.listen(config.PORT, config.HOST, () => {
      logger.info(`Server listening on ${config.HOST}:${config.PORT}`, {
        environment: config.NODE_ENV,
        pid: process.pid,
      });

      // Log startup banner
      console.log(`
╔════════════════════════════════════════════════════════════╗
║         PARAMOUNT E-STORE — PRODUCTION SERVER             ║
║                   Enterprise Edition v5.0                  ║
╚════════════════════════════════════════════════════════════╝

✓ Server running on http://${config.HOST}:${config.PORT}
✓ Environment: ${config.NODE_ENV}
✓ API Base: http://${config.HOST}:${config.PORT}/api/v1
✓ Health Check: http://${config.HOST}:${config.PORT}/health
✓ API Docs: http://${config.HOST}:${config.PORT}/api/docs

`);
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down gracefully...');
      server.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down gracefully...');
      server.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });

    // Unhandled error handling
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection', {
        reason: reason.toString(),
        promise: promise.toString(),
      });
    });

    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', {
        message: error.message,
        stack: error.stack,
      });
      process.exit(1);
    });

    return server;
  } catch (error) {
    logger.error('Failed to start server', {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// EXPORT FOR TESTING
// ═══════════════════════════════════════════════════════════════════════════

if (require.main === module) {
  startServer();
} else {
  // For testing: export app without starting
  module.exports = app;
}

module.exports = app;
