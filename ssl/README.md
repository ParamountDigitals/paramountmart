# Paramount E-mart SSL Certificate

## Files
- `server.crt` — Self-signed X.509 certificate (RSA 4096-bit, valid 10 years: 2026–2036)
- `server.key` — Private key (keep this secret, never commit to git)

## Certificate Details
- **Issuer/Subject:** Paramount E-mart, Uyo, Akwa Ibom, NG
- **Common Name:** paramountds.com.ng
- **SANs:** paramountds.com.ng, www.paramountds.com.ng, admin.paramountds.com.ng, localhost, 127.0.0.1
- **Valid Until:** March 23, 2036
- **Key Size:** RSA 4096-bit

## Usage

### Option 1: Direct HTTPS (NODE_ENV=production with SSL)
Set environment variables:
  SSL_CERT=./ssl/server.crt
  SSL_KEY=./ssl/server.key
  HTTPS_PORT=443

### Option 2: Nginx Reverse Proxy (Recommended for production)
See ssl-nginx.conf for full Nginx config.

### Option 3: Development/localhost
Already works — localhost is included in the SAN list.

## Notes
- This is a **self-signed** certificate. Browsers will show a warning.
- For a trusted cert, use Let's Encrypt (free) via certbot when you have a live domain.
- The private key (server.key) is 0600 permissions — keep it that way.
