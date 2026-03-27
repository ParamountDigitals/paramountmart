#!/usr/bin/env node

/**
 * PARAMOUNT E-STORE — Admin Credentials Verification Script
 * Checks if frontend and backend credential hashes are synchronized
 */

const fs = require('fs');
const path = require('path');

const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[36m';
const RESET = '\x1b[0m';

function log(symbol, color, message) {
  console.log(`${color}${symbol}${RESET} ${message}`);
}

function extractHash(content, pattern, label) {
  const match = content.match(pattern);
  if (!match) {
    log('✗', RED, `Could not find ${label}`);
    return null;
  }
  return match[1];
}

console.log(`\n${BLUE}╔═══════════════════════════════════════════════════════════╗${RESET}`);
console.log(`${BLUE}║  PARAMOUNT E-STORE — ADMIN CREDENTIALS VERIFICATION    ║${RESET}`);
console.log(`${BLUE}╚═══════════════════════════════════════════════════════════╝${RESET}\n`);

let allGood = true;

// Read server.js
let serverContent = '';
let serverPath = path.join(__dirname, 'server.js');
try {
  serverContent = fs.readFileSync(serverPath, 'utf8');
  log('✓', GREEN, 'Loaded server.js');
} catch (e) {
  log('✗', RED, `Cannot read server.js: ${e.message}`);
  allGood = false;
}

// Read admin.html
let adminContent = '';
let adminPath = path.join(__dirname, 'admin.html');
try {
  adminContent = fs.readFileSync(adminPath, 'utf8');
  log('✓', GREEN, 'Loaded admin.html');
} catch (e) {
  log('✗', RED, `Cannot read admin.html: ${e.message}`);
  allGood = false;
}

if (!allGood) {
  console.log(`\n${RED}Cannot proceed. Fix file paths.${RESET}\n`);
  process.exit(1);
}

console.log('');

// Extract hashes from server.js
const serverUsernamePattern = /const DEFAULT_USERNAME_HASH = '([a-f0-9]{64})'/;
const serverPasswordPattern = /const DEFAULT_PASSWORD_HASH = '([a-f0-9]{64})'/;

const serverUsername = extractHash(serverContent, serverUsernamePattern, 'DEFAULT_USERNAME_HASH in server.js');
const serverPassword = extractHash(serverContent, serverPasswordPattern, 'DEFAULT_PASSWORD_HASH in server.js');

if (serverUsername) log('✓', GREEN, `server.js USERNAME: ${serverUsername.substring(0, 16)}...`);
if (serverPassword) log('✓', GREEN, `server.js PASSWORD: ${serverPassword.substring(0, 16)}...`);

console.log('');

// Extract hashes from admin.html
const adminUsernamePattern = /const CRED_USERNAME_HASH = '([a-f0-9]{64})'/;
const adminPasswordPattern = /const CRED_PASSWORD_HASH = '([a-f0-9]{64})'/;

const adminUsername = extractHash(adminContent, adminUsernamePattern, 'CRED_USERNAME_HASH in admin.html');
const adminPassword = extractHash(adminContent, adminPasswordPattern, 'CRED_PASSWORD_HASH in admin.html');

if (adminUsername) log('✓', GREEN, `admin.html USERNAME: ${adminUsername.substring(0, 16)}...`);
if (adminPassword) log('✓', GREEN, `admin.html PASSWORD: ${adminPassword.substring(0, 16)}...`);

console.log('');

// Verify synchronization
let errors = 0;

if (serverUsername !== adminUsername) {
  log('✗', RED, 'USERNAME HASHES DO NOT MATCH!');
  log(' ', YELLOW, `  server.js:   ${serverUsername}`);
  log(' ', YELLOW, `  admin.html:  ${adminUsername}`);
  errors++;
} else {
  log('✓', GREEN, 'Username hashes are synchronized');
}

if (serverPassword !== adminPassword) {
  log('✗', RED, 'PASSWORD HASHES DO NOT MATCH!');
  log(' ', YELLOW, `  server.js:   ${serverPassword}`);
  log(' ', YELLOW, `  admin.html:  ${adminPassword}`);
  errors++;
} else {
  log('✓', GREEN, 'Password hashes are synchronized');
}

console.log('');

if (errors === 0) {
  log('✓', GREEN, 'All credential hashes are properly synchronized!');
  console.log(`\n${GREEN}✓ Admin login should work correctly.${RESET}\n`);
  process.exit(0);
} else {
  log('✗', RED, `${errors} synchronization error(s) found!`);
  console.log(`\n${RED}✗ Admin login will FAIL. Fix the hashes above.${RESET}`);
  console.log(`\n${YELLOW}How to fix:${RESET}`);
  console.log(`  1. Run: node generate-admin-hashes.js`);
  console.log(`  2. Update both files with the generated hashes`);
  console.log(`  3. Run this verification script again\n`);
  process.exit(1);
}
