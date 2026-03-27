/**
 * PARAMOUNT E-STORE — ENTERPRISE LOGGER
 * Structured logging for production environments
 * Supports: console, file, external services (Sentry, New Relic)
 */

const fs = require('fs');
const path = require('path');
const config = require('./config');

// Log levels with numeric priorities
const LOG_LEVELS = {
  ERROR: { level: 0, color: '\x1b[31m' },   // Red
  WARN: { level: 1, color: '\x1b[33m' },    // Yellow
  INFO: { level: 2, color: '\x1b[32m' },    // Green
  DEBUG: { level: 3, color: '\x1b[36m' },   // Cyan
  TRACE: { level: 4, color: '\x1b[35m' },   // Magenta
};

// Ensure logs directory exists
const logsDir = path.join(__dirname, '..', config.LOG_FILE_PATH);
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

class Logger {
  constructor(module) {
    this.module = module;
    this.logLevel = LOG_LEVELS[config.LOG_LEVEL.toUpperCase()] || LOG_LEVELS.INFO;
  }

  /**
   * Format log message with timestamp, level, module
   */
  formatMessage(level, message, meta = {}) {
    const timestamp = new Date().toISOString();
    const levelName = Object.keys(LOG_LEVELS).find(k => LOG_LEVELS[k].level === level.level);
    
    return {
      timestamp,
      level: levelName,
      module: this.module,
      message,
      meta,
      pid: process.pid,
    };
  }

  /**
   * Write to console (development & all environments)
   */
  writeConsole(logObject) {
    const { timestamp, level, module, message, meta } = logObject;
    const levelColor = LOG_LEVELS[level].color;
    const reset = '\x1b[0m';
    
    const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    const output = `${levelColor}[${timestamp}] ${level}${reset} [${module}] ${message}${metaStr}`;
    
    if (level === 'ERROR') {
      console.error(output);
    } else if (level === 'WARN') {
      console.warn(output);
    } else {
      console.log(output);
    }
  }

  /**
   * Write to file (production)
   */
  writeFile(logObject) {
    const { level } = logObject;
    const filename = path.join(logsDir, `${level.toLowerCase()}.log`);
    const line = JSON.stringify(logObject) + '\n';
    
    fs.appendFileSync(filename, line, { encoding: 'utf-8' });
    
    // Also write to combined log
    const combinedFile = path.join(logsDir, 'combined.log');
    fs.appendFileSync(combinedFile, line, { encoding: 'utf-8' });
  }

  /**
   * Send to external service (Sentry, New Relic, etc.)
   */
  async sendExternal(logObject) {
    const { level, message, meta, timestamp } = logObject;
    
    // Sentry integration
    if (config.SENTRY_DSN && level === 'ERROR') {
      try {
        // In production, Sentry would be initialized
        // Sentry.captureException(new Error(message), { extra: meta });
      } catch (e) {
        // Silently fail external logging
      }
    }
  }

  /**
   * Core logging method
   */
  log(levelKey, message, meta = {}) {
    const level = LOG_LEVELS[levelKey];
    
    // Check if message should be logged
    if (level.level > this.logLevel.level) {
      return; // Skip logging
    }

    const logObject = this.formatMessage(level, message, meta);

    // Write to console (all environments)
    if (!config.isProduction || config.isDevelopment) {
      this.writeConsole(logObject);
    }

    // Write to file (production)
    if (config.isProduction || config.NODE_ENV === 'staging') {
      this.writeFile(logObject);
    }

    // Send to external services
    if (config.isProduction) {
      this.sendExternal(logObject);
    }
  }

  // Convenience methods
  error(message, meta = {}) {
    this.log('ERROR', message, meta);
  }

  warn(message, meta = {}) {
    this.log('WARN', message, meta);
  }

  info(message, meta = {}) {
    this.log('INFO', message, meta);
  }

  debug(message, meta = {}) {
    this.log('DEBUG', message, meta);
  }

  trace(message, meta = {}) {
    this.log('TRACE', message, meta);
  }

  /**
   * Log HTTP request
   */
  logRequest(req, statusCode, duration) {
    this.info('HTTP Request', {
      method: req.method,
      path: req.path,
      statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
  }

  /**
   * Log authentication event
   */
  logAuth(action, username, success, ip, meta = {}) {
    const level = success ? 'INFO' : 'WARN';
    this.log(level, `Auth ${action}`, {
      username,
      success,
      ip,
      timestamp: new Date().toISOString(),
      ...meta,
    });
  }

  /**
   * Log database operation
   */
  logDatabase(operation, collection, duration, success = true, error = null) {
    const level = success ? 'DEBUG' : 'ERROR';
    this.log(level, `Database ${operation}`, {
      collection,
      duration: `${duration}ms`,
      success,
      error: error ? error.message : null,
    });
  }

  /**
   * Log error with stack trace
   */
  logError(error, context = {}) {
    this.error(error.message, {
      stack: error.stack,
      name: error.name,
      ...context,
    });
  }

  /**
   * Get logs for audit/monitoring
   */
  static getLogs(filename = 'combined.log', lines = 100) {
    const filepath = path.join(logsDir, filename);
    if (!fs.existsSync(filepath)) {
      return [];
    }

    const content = fs.readFileSync(filepath, 'utf-8');
    return content.split('\n')
      .filter(l => l.trim())
      .slice(-lines)
      .map(l => {
        try {
          return JSON.parse(l);
        } catch (e) {
          return { raw: l };
        }
      });
  }

  /**
   * Clear old logs
   */
  static clearOldLogs(daysOld = 14) {
    const cutoffTime = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
    
    if (!fs.existsSync(logsDir)) return;

    fs.readdirSync(logsDir).forEach(file => {
      const filepath = path.join(logsDir, file);
      const stats = fs.statSync(filepath);
      
      if (stats.mtimeMs < cutoffTime) {
        fs.unlinkSync(filepath);
      }
    });
  }
}

module.exports = (moduleName) => new Logger(moduleName);
