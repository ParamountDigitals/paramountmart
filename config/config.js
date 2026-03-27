/**
 * PARAMOUNT E-STORE — ENTERPRISE CONFIGURATION
 * Centralized configuration management for all environments
 * Production-Grade: Environment-based, validated, secure
 */

const dotenv = require('dotenv');
dotenv.config();

// Validate required environment variables
const requiredEnvVars = [
  'NODE_ENV',
  'PORT',
  'JWT_SECRET',
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD'
];

const missingVars = requiredEnvVars.filter(v => !process.env[v]);
if (missingVars.length > 0 && process.env.NODE_ENV === 'production') {
  throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
}

module.exports = {
  // Environment
  NODE_ENV: process.env.NODE_ENV || 'development',
  isDevelopment: process.env.NODE_ENV === 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTesting: process.env.NODE_ENV === 'test',

  // Server
  PORT: parseInt(process.env.PORT || '3000', 10),
  HOST: process.env.HOST || '0.0.0.0',
  API_BASE_URL: process.env.API_BASE_URL || 'http://localhost:3000',

  // Security
  JWT_SECRET: process.env.JWT_SECRET || (() => {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET is required in production');
    }
    return 'dev-secret-change-in-production';
  })(),
  JWT_EXPIRY: process.env.JWT_EXPIRY || '30d',
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || (process.env.NODE_ENV === 'production' ? (() => { throw new Error('ADMIN_USERNAME is required in production'); })() : 'paramount_admin'),
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === 'production' ? (() => { throw new Error('ADMIN_PASSWORD is required in production'); })() : null),
  SESSION_TIMEOUT: parseInt(process.env.SESSION_TIMEOUT || '1800000', 10), // 30 minutes

  // Database
  DATABASE_URL: process.env.DATABASE_URL || 'mongodb://localhost:27017/pds-estore',
  DATABASE_OPTIONS: {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    retryWrites: true,
  },

  // Cache
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  CACHE_TTL: parseInt(process.env.CACHE_TTL || '3600', 10), // 1 hour

  // Logging
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
  LOG_FILE_PATH: process.env.LOG_FILE_PATH || './logs',
  LOG_FILE_MAX_SIZE: '10m',
  LOG_FILE_MAX_FILES: 14,

  // File Upload
  MAX_FILE_SIZE: parseInt(process.env.MAX_FILE_SIZE || '10485760', 10), // 10MB
  UPLOAD_DIR: process.env.UPLOAD_DIR || './uploads',
  ALLOWED_FILE_TYPES: ['image/jpeg', 'image/png', 'image/webp'],

  // Email
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.gmail.com',
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587', 10),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || 'noreply@paramount-store.com',

  // Payment Providers
  PAYSTACK_SECRET: process.env.PAYSTACK_SECRET || '',
  FLUTTERWAVE_SECRET: process.env.FLUTTERWAVE_SECRET || '',
  STRIPE_SECRET: process.env.STRIPE_SECRET || '',

  // Rate Limiting
  RATE_LIMIT: {
    WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW || '900000', 10), // 15 minutes
    MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    AUTH_WINDOW_MS: parseInt(process.env.AUTH_RATE_LIMIT_WINDOW || '300000', 10), // 5 minutes
    AUTH_MAX_REQUESTS: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '5', 10), // 5 attempts
  },

  // CORS
  CORS_ORIGINS: (process.env.CORS_ORIGINS || 'http://localhost:3000').split(','),
  CORS_CREDENTIALS: process.env.CORS_CREDENTIALS !== 'false',

  // Monitoring
  SENTRY_DSN: process.env.SENTRY_DSN || '',
  NEWRELIC_LICENSE_KEY: process.env.NEWRELIC_LICENSE_KEY || '',

  // Feature Flags
  FEATURES: {
    ENABLE_CRYPTO_PAYMENTS: process.env.ENABLE_CRYPTO_PAYMENTS === 'true',
    ENABLE_TWO_FACTOR_AUTH: process.env.ENABLE_TWO_FACTOR_AUTH === 'true',
    ENABLE_ANALYTICS: process.env.ENABLE_ANALYTICS !== 'false',
    ENABLE_EMAIL_NOTIFICATIONS: process.env.ENABLE_EMAIL_NOTIFICATIONS !== 'false',
  },

  // API Documentation
  SWAGGER_ENABLED: process.env.SWAGGER_ENABLED !== 'false',
  SWAGGER_URL: '/api/docs',

  // Validation
  validate() {
    if (this.isProduction) {
      if (!this.SMTP_USER || !this.SMTP_PASS) {
        console.warn('⚠️  Email configuration not set. Email features disabled.');
      }
      if (!this.DATABASE_URL.includes('mongodb')) {
        console.warn('⚠️  Using non-MongoDB database. Ensure proper setup.');
      }
    }
    return true;
  },

  // Get config summary
  getSummary() {
    return {
      environment: this.NODE_ENV,
      port: this.PORT,
      database: this.DATABASE_URL.split('@')[1] || 'unknown',
      cacheEnabled: !!this.REDIS_URL,
      emailEnabled: !!(this.SMTP_USER && this.SMTP_PASS),
      jwtConfigured: this.JWT_SECRET !== 'dev-secret-change-in-production',
    };
  },
};
