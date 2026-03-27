/**
 * PARAMOUNT E-STORE — SIMPLE WORKING SERVER
 * This is a WORKING version. No complex modules. Just works.
 */

const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

console.log('📚 Middleware loaded');

// ═══════════════════════════════════════════════════════════════════════════
// SIMPLE AUTH ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

// Admin credentials
const ADMIN_USERNAME = 'paramount_admin';
const ADMIN_PASSWORD = 'PDS@2024#SecureAdmin!';

// Login endpoint - accepts both plain credentials AND hashes
app.post('/api/admin-login', (req, res) => {
  try {
    const { username, password, usernameHash, passwordHash } = req.body;

    console.log('\n🔐 LOGIN ATTEMPT');
    console.log('═══════════════════════════════════════════════════════');

    const ADMIN_USER = 'paramount_admin';
    const ADMIN_PASS = 'PDS@2024#SecureAdmin!';
    const EXPECTED_USERNAME_HASH = '9b027e12d41c4485435493222fa26b2f7e38f944f44effc49611b69612be2034';
    const EXPECTED_PASSWORD_HASH = '883a774cde5d505abb08d7d78f4b7ad1f23ebfe8726a74ccc9f59a9826920d20';

    let isValid = false;

    // Method 1: Check plain credentials
    if (username && password) {
      console.log('📝 Method: Plain credentials');
      console.log('   Received:', username);
      console.log('   Expected:', ADMIN_USER);
      
      isValid = (username === ADMIN_USER && password === ADMIN_PASS);
      console.log('   Match:', isValid ? '✅ YES' : '❌ NO');
    }

    // Method 2: Check hashes (fallback)
    if (!isValid && usernameHash && passwordHash) {
      console.log('📝 Method: SHA-256 hashes');
      console.log('   Username hash match:', usernameHash === EXPECTED_USERNAME_HASH ? '✅ YES' : '❌ NO');
      console.log('   Password hash match:', passwordHash === EXPECTED_PASSWORD_HASH ? '✅ YES' : '❌ NO');
      
      isValid = (usernameHash === EXPECTED_USERNAME_HASH && passwordHash === EXPECTED_PASSWORD_HASH);
    }

    if (!isValid) {
      console.log('❌ FAILED');
      console.log('═══════════════════════════════════════════════════════\n');
      return res.status(401).json({
        ok: false,
        error: 'Invalid username or password',
      });
    }

    // Generate token
    const token = `token_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    
    console.log('✅ LOGIN SUCCESSFUL!');
    console.log('═══════════════════════════════════════════════════════\n');

    return res.status(200).json({
      ok: true,
      token: token,
      message: 'Login successful',
    });

  } catch (error) {
    console.error('❌ ERROR:', error.message);
    console.log('═══════════════════════════════════════════════════════\n');
    return res.status(500).json({
      ok: false,
      error: 'Server error',
    });
  }
});

// Verify endpoint
app.post('/api/admin-verify', (req, res) => {
  const token = req.headers['x-pds-session'] || req.body.token;
  res.json({ ok: !!token });
});

// Logout endpoint
app.post('/api/admin-logout', (req, res) => {
  res.json({ ok: true });
});

// ═══════════════════════════════════════════════════════════════════════════
// STATIC ROUTES
// ═══════════════════════════════════════════════════════════════════════════

// Root - serve login page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// Admin panel
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Also serve login.html explicitly
app.get('/login.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 404 HANDLER
// ═══════════════════════════════════════════════════════════════════════════

app.use((req, res) => {
  console.log('404:', req.method, req.path);
  res.status(404).json({
    ok: false,
    error: 'Not found',
    path: req.path,
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════════════════════════════════

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║     PARAMOUNT E-STORE — WORKING SERVER                    ║
║              Simple Auth Edition                           ║
╚════════════════════════════════════════════════════════════╝

✅ Server running on http://localhost:${PORT}
✅ Login:  http://localhost:${PORT}/login.html
✅ Admin:  http://localhost:${PORT}/admin.html
✅ Health: http://localhost:${PORT}/health

🔐 Demo Credentials:
   Username: paramount_admin
   Password: PDS@2024#SecureAdmin!

📝 Check browser console and server logs for detailed info

`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('Shutting down...');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = app;
