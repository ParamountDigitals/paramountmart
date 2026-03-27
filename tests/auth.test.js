/**
 * PARAMOUNT E-STORE — COMPREHENSIVE TEST SUITE
 * Unit and Integration tests for production quality
 * Jest-based testing with comprehensive coverage
 */

const request = require('supertest');
const jwt = require('jsonwebtoken');
const AuthService = require('../services/authService');
const config = require('../config/config');

describe('AuthService - Production Tests', () => {
  
  describe('Password Hashing & Verification', () => {
    it('should hash password with PBKDF2', () => {
      const password = 'TestPassword@123';
      const hash = AuthService.hashPassword(password);
      
      expect(hash).toMatch(/^\d+:[a-f0-9]+:[a-f0-9]+$/);
      expect(hash).not.toContain(password);
    });

    it('should verify correct password', () => {
      const password = 'TestPassword@123';
      const hash = AuthService.hashPassword(password);
      
      const result = AuthService.verifyPassword(password, hash);
      expect(result).toBe(true);
    });

    it('should reject incorrect password', () => {
      const password = 'TestPassword@123';
      const hash = AuthService.hashPassword(password);
      
      const result = AuthService.verifyPassword('WrongPassword@456', hash);
      expect(result).toBe(false);
    });

    it('should handle malformed hash gracefully', () => {
      const result = AuthService.verifyPassword('password', 'malformed');
      expect(result).toBe(false);
    });
  });

  describe('JWT Token Generation & Verification', () => {
    it('should generate valid JWT token', () => {
      const userId = '12345';
      const token = AuthService.generateToken(userId, 'admin');
      
      expect(token).toBeDefined();
      expect(token.split('.').length).toBe(3); // JWT has 3 parts
    });

    it('should verify valid token', () => {
      const userId = '12345';
      const token = AuthService.generateToken(userId, 'admin');
      
      const decoded = AuthService.verifyToken(token);
      expect(decoded).toBeDefined();
      expect(decoded.userId).toBe(userId);
      expect(decoded.role).toBe('admin');
    });

    it('should reject expired token', (done) => {
      // Create token that expires immediately
      const payload = { userId: '123', role: 'admin' };
      const expiredToken = jwt.sign(payload, config.JWT_SECRET, { expiresIn: '0s' });
      
      setTimeout(() => {
        const decoded = AuthService.verifyToken(expiredToken);
        expect(decoded).toBeNull();
        done();
      }, 100);
    });

    it('should reject malformed token', () => {
      const decoded = AuthService.verifyToken('invalid.token.here');
      expect(decoded).toBeNull();
    });

    it('should include correct claims in token', () => {
      const userId = '12345';
      const additionalClaims = { email: 'test@example.com', plan: 'premium' };
      const token = AuthService.generateToken(userId, 'admin', additionalClaims);
      
      const decoded = AuthService.verifyToken(token);
      expect(decoded.email).toBe('test@example.com');
      expect(decoded.plan).toBe('premium');
    });
  });

  describe('Session Management', () => {
    it('should create secure session with token', () => {
      const mockReq = {
        ip: '127.0.0.1',
        get: () => 'Mozilla/5.0',
      };

      const session = AuthService.createSession('user123', mockReq);
      
      expect(session).toHaveProperty('sessionId');
      expect(session).toHaveProperty('token');
      expect(session).toHaveProperty('expiresAt');
      expect(session).toHaveProperty('createdAt');
      expect(session.ip).toBe('127.0.0.1');
    });

    it('session token should be valid', () => {
      const mockReq = {
        ip: '127.0.0.1',
        get: () => 'Mozilla/5.0',
      };

      const session = AuthService.createSession('user123', mockReq);
      const decoded = AuthService.verifyToken(session.token);
      
      expect(decoded).toBeDefined();
      expect(decoded.userId).toBe('user123');
    });
  });

  describe('Password Strength Validation', () => {
    it('should accept strong password', () => {
      const validation = AuthService.validatePasswordStrength('SecurePass@123456');
      expect(validation.isValid).toBe(true);
      expect(validation.errors).toHaveLength(0);
      expect(validation.strength).toBe(5);
    });

    it('should reject password that is too short', () => {
      const validation = AuthService.validatePasswordStrength('Short@1');
      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContainEqual(expect.stringContaining('12 characters'));
    });

    it('should reject password without uppercase', () => {
      const validation = AuthService.validatePasswordStrength('weakpass@123');
      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContainEqual(expect.stringContaining('uppercase'));
    });

    it('should reject password without numbers', () => {
      const validation = AuthService.validatePasswordStrength('NoNumbers@Pass');
      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContainEqual(expect.stringContaining('numbers'));
    });

    it('should reject password without special characters', () => {
      const validation = AuthService.validatePasswordStrength('NoSpecial123Pass');
      expect(validation.isValid).toBe(false);
      expect(validation.errors).toContainEqual(expect.stringContaining('special'));
    });

    it('should rate password strength correctly', () => {
      const weak = AuthService.validatePasswordStrength('Weak1@');
      const medium = AuthService.validatePasswordStrength('Medium@123Pass');
      const strong = AuthService.validatePasswordStrength('VeryStrong@123456');

      expect(weak.strength).toBeLessThan(medium.strength);
      expect(medium.strength).toBeLessThan(strong.strength);
    });
  });

  describe('Email Validation', () => {
    it('should accept valid email', () => {
      expect(AuthService.validateEmail('user@example.com')).toBe(true);
      expect(AuthService.validateEmail('user.name+tag@example.co.uk')).toBe(true);
    });

    it('should reject invalid email', () => {
      expect(AuthService.validateEmail('invalid')).toBe(false);
      expect(AuthService.validateEmail('user@')).toBe(false);
      expect(AuthService.validateEmail('@example.com')).toBe(false);
      expect(AuthService.validateEmail('user @example.com')).toBe(false);
    });
  });

  describe('Input Sanitization', () => {
    it('should remove XSS attempts', () => {
      const malicious = '<script>alert("xss")</script>Hello';
      const sanitized = AuthService.sanitizeInput(malicious);
      
      expect(sanitized).not.toContain('<script>');
      expect(sanitized).not.toContain('</script>');
      expect(sanitized).toContain('Hello');
    });

    it('should remove angle brackets', () => {
      const input = '<img src=x onerror="alert()">Text';
      const sanitized = AuthService.sanitizeInput(input);
      
      expect(sanitized).not.toMatch(/<|>/);
    });

    it('should trim whitespace', () => {
      const input = '  hello world  ';
      const sanitized = AuthService.sanitizeInput(input);
      
      expect(sanitized).toBe('hello world');
    });
  });

  describe('Credential Hashing', () => {
    it('should hash admin credentials correctly', () => {
      const { usernameHash, passwordHash } = AuthService.hashCredentials(
        'paramount_admin',
        'PDS@2024#SecureAdmin!'
      );

      expect(usernameHash).toMatch(/^[a-f0-9]{64}$/);
      expect(passwordHash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should produce consistent hashes', () => {
      const hash1 = AuthService.hashCredentials('user', 'pass');
      const hash2 = AuthService.hashCredentials('user', 'pass');

      expect(hash1).toEqual(hash2);
    });

    it('should produce different hashes for different inputs', () => {
      const hash1 = AuthService.hashCredentials('user1', 'pass');
      const hash2 = AuthService.hashCredentials('user2', 'pass');

      expect(hash1.usernameHash).not.toBe(hash2.usernameHash);
    });
  });

  describe('Reset Token Generation', () => {
    it('should generate random reset token', () => {
      const token1 = AuthService.generateResetToken();
      const token2 = AuthService.generateResetToken();

      expect(token1).toMatch(/^[a-f0-9]{64}$/);
      expect(token1).not.toBe(token2);
    });

    it('should generate cryptographically secure tokens', () => {
      const tokens = new Set();
      for (let i = 0; i < 100; i++) {
        tokens.add(AuthService.generateResetToken());
      }

      // All 100 tokens should be unique
      expect(tokens.size).toBe(100);
    });
  });
});

describe('API Endpoint Tests - Production', () => {
  let app;
  let authToken;

  beforeAll(() => {
    // Mock app setup would go here
    app = require('../server'); // or mock server
  });

  describe('Admin Login Endpoint', () => {
    it('should login with correct credentials', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'paramount_admin',
          password: 'PDS@2024#SecureAdmin!',
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('token');
      expect(response.body.success).toBe(true);
      authToken = response.body.token;
    });

    it('should reject incorrect credentials', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'paramount_admin',
          password: 'WrongPassword@123',
        });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('should rate limit login attempts', async () => {
      // Make 5 failed login attempts
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/v1/auth/login')
          .send({
            username: 'paramount_admin',
            password: 'WrongPassword',
          });
      }

      // 6th attempt should be rate limited
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'paramount_admin',
          password: 'AnotherWrong',
        });

      expect(response.status).toBe(429);
      expect(response.body).toHaveProperty('retryAfter');
    });

    it('should return 400 for missing credentials', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          username: 'paramount_admin',
          // Missing password
        });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('errors');
    });
  });

  describe('Protected Endpoints', () => {
    it('should reject request without token', async () => {
      const response = await request(app)
        .get('/api/v1/admin/dashboard');

      expect(response.status).toBe(401);
    });

    it('should accept request with valid token', async () => {
      const response = await request(app)
        .get('/api/v1/admin/dashboard')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
    });

    it('should reject request with invalid token', async () => {
      const response = await request(app)
        .get('/api/v1/admin/dashboard')
        .set('Authorization', 'Bearer invalid.token.here');

      expect(response.status).toBe(401);
    });
  });

  describe('Admin-Only Endpoints', () => {
    it('should reject non-admin access', async () => {
      // Create user token instead of admin token
      const userToken = jwt.sign(
        { userId: 'user1', role: 'user' },
        config.JWT_SECRET,
        { expiresIn: '24h' }
      );

      const response = await request(app)
        .post('/api/v1/admin/settings')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ setting: 'value' });

      expect(response.status).toBe(403);
    });

    it('should allow admin access', async () => {
      const response = await request(app)
        .post('/api/v1/admin/settings')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ setting: 'value' });

      expect([200, 400]).toContain(response.status); // 400 if validation fails is ok
    });
  });

  describe('Error Handling', () => {
    it('should hide internal errors from client', async () => {
      const response = await request(app)
        .get('/api/v1/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).not.toContain('stack');
      expect(response.body).toHaveProperty('errorId'); // For tracking
    });

    it('should handle server errors gracefully', async () => {
      // Trigger internal server error
      const response = await request(app)
        .post('/api/v1/admin/crash')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(500);
      expect(response.body.error).not.toContain('SQL');
      expect(response.body.error).not.toContain('password');
    });
  });

  describe('CORS Headers', () => {
    it('should include CORS headers in response', async () => {
      const response = await request(app)
        .get('/api/v1/products')
        .set('Origin', 'http://localhost:3000');

      expect(response.headers).toHaveProperty('access-control-allow-origin');
    });
  });

  describe('Security Headers', () => {
    it('should include security headers', async () => {
      const response = await request(app).get('/api/v1/products');

      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-xss-protection']).toMatch(/mode=block/);
    });

    it('should not expose X-Powered-By header', async () => {
      const response = await request(app).get('/api/v1/products');

      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });
});

// Export for test runner
module.exports = {
  AuthService,
};
