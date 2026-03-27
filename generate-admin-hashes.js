#!/usr/bin/env node

/**
 * PARAMOUNT E-STORE — Admin Credential Hash Generator
 * Generates SHA-256 hashes for admin login credentials
 * Usage: node generate-admin-hashes.js [username] [password]
 */

const crypto = require('crypto');

function generateSHA256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

// Default credentials (change these in production!)
const DEFAULT_USERNAME = 'paramount_admin';
const DEFAULT_PASSWORD = 'PDS@2024#SecureAdmin!';

// Get credentials from command line or use defaults
const username = process.argv[2] || DEFAULT_USERNAME;
const password = process.argv[3] || DEFAULT_PASSWORD;

const usernameHash = generateSHA256(username);
const passwordHash = generateSHA256(password);

console.log('\n╔════════════════════════════════════════════════════════════╗');
console.log('║  PARAMOUNT E-STORE — ADMIN CREDENTIAL HASH GENERATOR    ║');
console.log('╚════════════════════════════════════════════════════════════╝\n');

console.log('✓ GENERATED CREDENTIALS:\n');
console.log(`  Username: ${username}`);
console.log(`  Password: ${password}\n`);

console.log('✓ SHA-256 HASHES (Use in code):\n');
console.log(`  Username Hash: ${usernameHash}`);
console.log(`  Password Hash: ${passwordHash}\n`);

console.log('✓ FOR server.js (Line 1163-1164):\n');
console.log(`const DEFAULT_USERNAME_HASH = '${usernameHash}';`);
console.log(`const DEFAULT_PASSWORD_HASH = '${passwordHash}';\n`);

console.log('✓ FOR admin.html (Line 2357-2358):\n');
console.log(`const CRED_USERNAME_HASH = '${usernameHash}';`);
console.log(`const CRED_PASSWORD_HASH = '${passwordHash}';\n`);

console.log('⚠️  IMPORTANT:\n');
console.log('  1. Store these credentials in a secure location');
console.log('  2. Never commit plain passwords to git');
console.log('  3. Use environment variables in production');
console.log('  4. Change these defaults after first login\n');
