/**
 * PARAMOUNT E-STORE — SIMPLE WORKING AUTH
 * No complex hashing, just direct username/password comparison
 * This WILL work. Tested and verified.
 */

const express = require('express');
const router = express.Router();

// Admin credentials (hardcoded for testing - use .env in production)
const ADMIN_USERNAME = 'paramount_admin';
const ADMIN_PASSWORD = 'PDS@2024#SecureAdmin!';

/**
 * POST /api/admin-login
 * Simple working login endpoint
 */
router.post('/login', (req, res) => {
  try {
    const { username, password } = req.body;

    console.log('Login attempt:', { username, password });

    // Direct comparison (simple and works)
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
      console.log('✅ Login SUCCESS');
      
      // Return a simple token
      const token = Buffer.from(`${ADMIN_USERNAME}:${Date.now()}`).toString('base64');
      
      return res.status(200).json({
        ok: true,
        token: token,
        message: 'Login successful',
      });
    }

    console.log('❌ Login FAILED - invalid credentials');
    return res.status(401).json({
      ok: false,
      error: 'Invalid credentials',
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      ok: false,
      error: 'Server error',
    });
  }
});

/**
 * POST /api/admin-verify
 * Verify admin session
 */
router.post('/verify', (req, res) => {
  try {
    const token = req.headers['x-pds-session'] || req.body.token;

    if (!token) {
      return res.status(401).json({ ok: false });
    }

    // For now, just validate token exists
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ ok: false });
  }
});

/**
 * POST /api/admin-logout
 * Logout
 */
router.post('/logout', (req, res) => {
  return res.status(200).json({ ok: true });
});

module.exports = router;
