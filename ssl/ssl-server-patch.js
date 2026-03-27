/**
 * SSL/HTTPS Patch for Paramount E-mart server.js
 * 
 * Replace the existing server startup block at the bottom of server.js:
 *
 *   const srv = require('http').createServer(app);
 *   srv.listen(PORT, () => { ... });
 *
 * With this code below:
 */

const fs   = require('fs');
const path = require('path');

const SSL_CERT = process.env.SSL_CERT || path.join(__dirname, 'ssl/server.crt');
const SSL_KEY  = process.env.SSL_KEY  || path.join(__dirname, 'ssl/server.key');
const HTTPS_PORT = parseInt(process.env.HTTPS_PORT || '443', 10);
const HTTP_PORT  = parseInt(process.env.PORT || '80', 10);

const useSSL = fs.existsSync(SSL_CERT) && fs.existsSync(SSL_KEY);

if (useSSL) {
  const https = require('https');
  const http  = require('http');

  const sslOptions = {
    cert: fs.readFileSync(SSL_CERT),
    key:  fs.readFileSync(SSL_KEY),
  };

  // HTTPS server — main
  const httpsSrv = https.createServer(sslOptions, app);
  httpsSrv.listen(HTTPS_PORT, () => {
    console.log(`\n  ╔══════════════════════════════════════════════════════╗`);
    console.log(`  ║       PARAMOUNT E-STORE  —  Production Server        ║`);
    console.log(`  ╠══════════════════════════════════════════════════════╣`);
    console.log(`  ║  🔒  HTTPS   →  https://localhost:${HTTPS_PORT}/               ║`);
    console.log(`  ║  🌐  Store   →  https://localhost:${HTTPS_PORT}/               ║`);
    console.log(`  ║  🔐  Admin   →  https://localhost:${HTTPS_PORT}/admin.html     ║`);
    console.log(`  ║  📍  Track   →  https://localhost:${HTTPS_PORT}/tracking.html  ║`);
    console.log(`  ╠══════════════════════════════════════════════════════╣`);
    console.log(`  ║  ✅  SSL/TLS  — RSA-4096 self-signed cert active     ║`);
    console.log(`  ╚══════════════════════════════════════════════════════╝\n`);
    log('info', `HTTPS server started on port ${HTTPS_PORT}`);
    scheduleBackup();
  });

  // HTTP redirect server — redirects all traffic to HTTPS
  http.createServer((req, res) => {
    res.writeHead(301, { Location: `https://${req.headers.host.replace(/:\d+/, '')}:${HTTPS_PORT}${req.url}` });
    res.end();
  }).listen(HTTP_PORT, () => {
    log('info', `HTTP→HTTPS redirect active on port ${HTTP_PORT}`);
  });

} else {
  // Fallback: HTTP only (no cert files found)
  const srv = require('http').createServer(app);
  srv.listen(PORT, () => {
    console.log(`\n  ╔══════════════════════════════════════════════════════╗`);
    console.log(`  ║       PARAMOUNT E-STORE  —  HTTP Mode (no SSL)       ║`);
    console.log(`  ╠══════════════════════════════════════════════════════╣`);
    console.log(`  ║  🌐  Store  →  http://localhost:${PORT}/                   ║`);
    console.log(`  ║  🔐  Admin  →  http://localhost:${PORT}/admin.html          ║`);
    console.log(`  ╚══════════════════════════════════════════════════════╝\n`);
    log('info', `HTTP server started on port ${PORT}`);
    scheduleBackup();
  });
}
