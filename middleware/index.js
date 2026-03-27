/**
 * PARAMOUNT E-STORE — ENTERPRISE MIDDLEWARE
 * Production-grade middleware: auth, validation, error handling, rate limiting
 */

const logger = require('../config/logger')('Middleware');
const AuthService = require('../services/authService');
const config = require('../config/config');

/**
 * Rate limiting middleware
 */
const createRateLimiter = (options = {}) => {
  const requests = new Map();

  return (req, res, next) => {
    const key = `${req.ip}-${options.keyPrefix || 'default'}`;
    const now = Date.now();
    const windowStart = now - (options.windowMs || config.RATE_LIMIT.WINDOW_MS);

    if (!requests.has(key)) {
      requests.set(key, []);
    }

    const requestTimes = requests.get(key).filter(t => t > windowStart);
    
    if (requestTimes.length >= (options.maxRequests || config.RATE_LIMIT.MAX_REQUESTS)) {
      logger.warn('Rate limit exceeded', { ip: req.ip, endpoint: req.path });
      return res.status(429).json({
        success: false,
        error: 'Too many requests. Please try again later.',
        retryAfter: Math.ceil((requestTimes[0] + (options.windowMs || config.RATE_LIMIT.WINDOW_MS) - now) / 1000),
      });
    }

    requestTimes.push(now);
    requests.set(key, requestTimes);
    next();
  };
};

/**
 * Authentication middleware
 */
const authenticate = (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '') || req.cookies?.token;

    if (!token) {
      logger.warn('Missing authentication token', { ip: req.ip, path: req.path });
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
    }

    const decoded = AuthService.verifyToken(token);
    if (!decoded) {
      logger.warn('Invalid authentication token', { ip: req.ip, path: req.path });
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
      });
    }

    req.user = decoded;
    next();
  } catch (error) {
    logger.error('Authentication error', { error: error.message });
    res.status(500).json({
      success: false,
      error: 'Authentication error',
    });
  }
};

/**
 * Admin-only middleware
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
  }

  if (req.user.role !== 'admin') {
    logger.warn('Unauthorized admin access attempt', {
      userId: req.user.userId,
      ip: req.ip,
    });
    return res.status(403).json({
      success: false,
      error: 'Admin access required',
    });
  }

  next();
};

/**
 * Input validation middleware
 */
const validateInput = (schema) => {
  return (req, res, next) => {
    const errors = [];

    for (const [field, rules] of Object.entries(schema)) {
      const value = req.body[field];

      if (rules.required && !value) {
        errors.push(`${field} is required`);
        continue;
      }

      if (rules.type && value && typeof value !== rules.type) {
        errors.push(`${field} must be a ${rules.type}`);
      }

      if (rules.minLength && value && value.length < rules.minLength) {
        errors.push(`${field} must be at least ${rules.minLength} characters`);
      }

      if (rules.maxLength && value && value.length > rules.maxLength) {
        errors.push(`${field} must be no more than ${rules.maxLength} characters`);
      }

      if (rules.pattern && value && !rules.pattern.test(value)) {
        errors.push(`${field} format is invalid`);
      }

      if (rules.email && value && !AuthService.validateEmail(value)) {
        errors.push(`${field} must be a valid email`);
      }

      if (rules.custom && value) {
        const customError = rules.custom(value);
        if (customError) {
          errors.push(customError);
        }
      }
    }

    if (errors.length > 0) {
      logger.warn('Validation error', { errors, path: req.path });
      return res.status(400).json({
        success: false,
        errors,
      });
    }

    next();
  };
};

/**
 * Error handling middleware
 */
const errorHandler = (err, req, res, next) => {
  const errorId = Math.random().toString(36).substring(7);
  
  logger.error(err.message, {
    errorId,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  // Don't expose internal error details to client
  const statusCode = err.statusCode || 500;
  const isDev = config.isDevelopment;

  res.status(statusCode).json({
    success: false,
    error: isDev ? err.message : 'An error occurred',
    errorId: config.isProduction ? errorId : undefined,
    ...(isDev && { stack: err.stack }),
  });
};

/**
 * Request logging middleware
 */
const requestLogger = (req, res, next) => {
  const startTime = Date.now();

  // Capture original send
  const originalSend = res.send;
  res.send = function(data) {
    const duration = Date.now() - startTime;
    logger.logRequest(req, res.statusCode, duration);
    return originalSend.call(this, data);
  };

  next();
};

/**
 * CORS middleware
 */
const corsMiddleware = (req, res, next) => {
  const origin = req.headers.origin;
  
  if (config.CORS_ORIGINS.includes(origin) || config.CORS_ORIGINS.includes('*')) {
    res.header('Access-Control-Allow-Origin', origin || '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Max-Age', '86400');
    
    if (config.CORS_CREDENTIALS) {
      res.header('Access-Control-Allow-Credentials', 'true');
    }
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }

  next();
};

/**
 * Security headers middleware
 */
const securityHeaders = (req, res, next) => {
  // Prevent clickjacking
  res.header('X-Frame-Options', 'DENY');
  
  // Prevent MIME sniffing
  res.header('X-Content-Type-Options', 'nosniff');
  
  // Enable XSS protection
  res.header('X-XSS-Protection', '1; mode=block');
  
  // Content Security Policy
  res.header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline';");
  
  // Prevent referrer leakage
  res.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Strict Transport Security (HSTS)
  if (config.isProduction) {
    res.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Remove powered-by header
  res.removeHeader('X-Powered-By');

  next();
};

/**
 * Request timeout middleware
 */
const requestTimeout = (timeoutMs = 30000) => {
  return (req, res, next) => {
    const timeout = setTimeout(() => {
      logger.warn('Request timeout', { path: req.path, duration: timeoutMs });
      res.status(408).json({
        success: false,
        error: 'Request timeout',
      });
    }, timeoutMs);

    res.on('finish', () => clearTimeout(timeout));
    next();
  };
};

module.exports = {
  authenticate,
  requireAdmin,
  validateInput,
  errorHandler,
  requestLogger,
  corsMiddleware,
  securityHeaders,
  requestTimeout,
  createRateLimiter,
};
