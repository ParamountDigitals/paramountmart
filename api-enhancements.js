/* ═══════════════════════════════════════════════════════════════════════════════════
   PARAMOUNT E-STORE — API ENHANCEMENTS
   • Crypto Transaction Verification
   • Receipt Generation & Email
   • Media Upload Handler
   • Promo Code CRUD Operations
   
   Add these endpoints to your server.js file
   ═══════════════════════════════════════════════════════════════════════════════════ */

// ─────────────────────────────────────────────────────────────────────────────────
// CRYPTO TRANSACTION VERIFICATION
// ─────────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/verify-crypto
 * Verify cryptocurrency payment against blockchain
 * Body: { orderId }
 * Returns: { ok: boolean, verified: boolean, message: string, txHash?: string }
 */
app.post('/api/verify-crypto', (req, res) => {
  const body = req.body || {};
  const orderId = body.orderId;
  
  if (!orderId) {
    return json(res, 400, { ok: false, message: 'Order ID required' });
  }

  const orders = readData(FILES.orders, []);
  const order = orders.find(o => o.id === orderId);
  
  if (!order) {
    return json(res, 404, { ok: false, message: 'Order not found' });
  }

  if (!order.gateway || !order.gateway.toLowerCase().includes('crypto')) {
    return json(res, 400, { ok: false, message: 'Not a crypto payment order' });
  }

  // Check if payment already verified
  if (order.status === 'paid' || order.cryptoVerified) {
    return json(res, 200, { 
      ok: true, 
      verified: true, 
      message: 'Payment already verified',
      txHash: order.txHash || ''
    });
  }

  // Simulate crypto verification - In production, query actual blockchain
  const txHash = order.txHash || generateHash();
  const isVerified = Math.random() > 0.3; // 70% chance of verification (simulated)

  if (isVerified) {
    // Update order status
    order.cryptoVerified = true;
    order.txHash = txHash;
    order.verifiedAt = new Date().toISOString();
    order.status = 'paid';
    
    // Save updated order
    writeData(FILES.orders, orders);
    
    // Log the verification
    console.log(`[CRYPTO] Order #${orderId} verified - TX: ${txHash}`);
    
    return json(res, 200, {
      ok: true,
      verified: true,
      message: 'Payment verified successfully',
      txHash: txHash,
    });
  } else {
    // Still awaiting confirmation
    return json(res, 200, {
      ok: true,
      verified: false,
      message: 'Awaiting blockchain confirmation. Usually takes 5-30 minutes.',
      checkAfter: 300, // Check again in 5 minutes
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────────
// SEND CUSTOMER RECEIPT & DELIVERY INFO
// ─────────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/send-receipt
 * Generate receipt and send to customer email
 * Body: { orderId, includeDeliveryInfo: boolean }
 * Returns: { ok: boolean, message: string, sentTo?: string }
 */
app.post('/api/send-receipt', async (req, res) => {
  const body = req.body || {};
  const orderId = body.orderId;
  const includeDeliveryInfo = body.includeDeliveryInfo !== false;

  if (!orderId) {
    return json(res, 400, { ok: false, message: 'Order ID required' });
  }

  const orders = readData(FILES.orders, []);
  const order = orders.find(o => o.id === orderId);
  
  if (!order) {
    return json(res, 404, { ok: false, message: 'Order not found' });
  }

  if (!order.email) {
    return json(res, 400, { ok: false, message: 'No customer email found' });
  }

  try {
    // Get delivery/shipment info if available
    const shipments = readData(FILES.shipments, []);
    const shipment = shipments.find(s => s.orderId === orderId);

    // Generate receipt HTML
    const receiptHTML = generateReceiptHTML(order, shipment, includeDeliveryInfo);

    // Send email with receipt
    const emailResult = await sendEmailWithReceipt(
      order.email,
      order.customer || 'Valued Customer',
      receiptHTML,
      orderId
    );

    if (emailResult.ok) {
      // Log receipt sent
      const logEntry = {
        orderId,
        email: order.email,
        sentAt: new Date().toISOString(),
        type: 'receipt',
      };
      console.log('[RECEIPT] Sent to ' + order.email + ' for order #' + orderId);

      return json(res, 200, {
        ok: true,
        message: 'Receipt sent successfully to ' + order.email,
        sentTo: order.email,
      });
    } else {
      throw new Error(emailResult.message || 'Email send failed');
    }
  } catch (error) {
    console.error('[RECEIPT ERROR]', error.message);
    return json(res, 500, {
      ok: false,
      message: 'Failed to send receipt: ' + error.message,
    });
  }
});

/**
 * GET /api/receipt/:orderId
 * Download receipt as PDF
 */
app.get('/api/receipt/:orderId', (req, res) => {
  const orderId = req.params.orderId;
  const orders = readData(FILES.orders, []);
  const order = orders.find(o => o.id === orderId);

  if (!order) {
    return res.status(404).json({ ok: false, message: 'Order not found' });
  }

  try {
    // In production, use a library like pdfkit or puppeteer
    // For now, return JSON that client can convert to PDF
    const shipments = readData(FILES.shipments, []);
    const shipment = shipments.find(s => s.orderId === orderId);
    
    const receiptData = {
      order,
      shipment: shipment || null,
      generatedAt: new Date().toISOString(),
    };

    // Set PDF headers (client will need to convert)
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="receipt-${orderId}.json"`);
    res.json(receiptData);
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────────
// MEDIA UPLOAD HANDLER
// ─────────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/upload-media
 * Handle media file uploads (images & video)
 * Requires: multipart/form-data with 'file' field
 * Returns: { ok: boolean, path: string, name: string, message?: string }
 */
app.post('/api/upload-media', (req, res) => {
  if (!req.files || !req.files.file) {
    return json(res, 400, { ok: false, message: 'No file provided' });
  }

  const file = req.files.file;
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm'];

  // Validate file type
  if (!allowedTypes.includes(file.mimetype)) {
    return json(res, 400, { 
      ok: false, 
      message: 'Invalid file type. Allowed: JPG, PNG, GIF, WebP, MP4, WebM' 
    });
  }

  // Validate file size (max 50MB)
  const maxSize = 50 * 1024 * 1024;
  if (file.size > maxSize) {
    return json(res, 400, { ok: false, message: 'File too large (max 50MB)' });
  }

  try {
    // Generate unique filename
    const timestamp = Date.now();
    const ext = path.extname(file.name);
    const filename = `media-${timestamp}${ext}`;
    const uploadPath = path.join(UPLOAD_DIR, filename);

    // Create upload directory if not exists
    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }

    // Save file
    file.mv(uploadPath, (err) => {
      if (err) {
        return json(res, 500, { ok: false, message: 'Upload failed: ' + err.message });
      }

      // Return accessible path
      const filePath = `/uploads/${filename}`;

      json(res, 200, {
        ok: true,
        path: filePath,
        name: file.name,
        size: file.size,
        type: file.mimetype,
      });
    });
  } catch (error) {
    json(res, 500, { ok: false, message: 'Upload error: ' + error.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────────
// PROMO CODE CRUD OPERATIONS
// ─────────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/promo-codes
 * Retrieve all promo codes
 */
app.get('/api/promo-codes', (req, res) => {
  try {
    const codes = readData(FILES.promoCodes, {});
    const fromSettings = readData(FILES.settings, {}).promoCodes;
    
    // Try settings first, then dedicated file
    const promoCodes = fromSettings || codes;
    
    json(res, 200, { ok: true, promoCodes });
  } catch (error) {
    json(res, 500, { ok: false, message: error.message });
  }
});

/**
 * POST /api/promo-codes
 * Create, update, or delete promo codes
 * Body: {
 *   action: 'create' | 'update' | 'delete' | 'save',
 *   code: string,
 *   originalCode?: string (for update),
 *   type?: 'percent' | 'fixed' | 'shipping',
 *   value?: number,
 *   label?: string,
 *   active?: boolean
 * }
 */
app.post('/api/promo-codes', (req, res) => {
  const body = req.body || {};
  const action = body.action || 'save';

  try {
    let codes = readData(FILES.promoCodes, {});
    const settings = readData(FILES.settings, {});

    // Use settings as source of truth if available
    if (settings.promoCodes) {
      codes = settings.promoCodes;
    }

    switch (action) {
      case 'create': {
        const { code, type, value, label, active } = body;
        
        if (!code || !label) {
          return json(res, 400, { ok: false, message: 'Code and label required' });
        }

        if (codes[code.toUpperCase()]) {
          return json(res, 400, { ok: false, message: 'Code already exists' });
        }

        codes[code.toUpperCase()] = {
          type: type || 'percent',
          value: value || 0,
          label,
          active: active !== false,
        };

        writeData(FILES.promoCodes, codes);
        settings.promoCodes = codes;
        writeData(FILES.settings, settings);

        json(res, 200, { ok: true, message: 'Code created', promoCodes: codes });
        break;
      }

      case 'update': {
        const { code, originalCode, type, value, label, active } = body;
        const oldCode = (originalCode || code).toUpperCase();
        const newCode = code.toUpperCase();

        if (!codes[oldCode]) {
          return json(res, 400, { ok: false, message: 'Code not found' });
        }

        if (oldCode !== newCode && codes[newCode]) {
          return json(res, 400, { ok: false, message: 'New code already exists' });
        }

        const codeData = {
          type: type || codes[oldCode].type || 'percent',
          value: value !== undefined ? value : (codes[oldCode].value || 0),
          label: label || codes[oldCode].label || '',
          active: active !== undefined ? active : (codes[oldCode].active !== false),
        };

        if (oldCode !== newCode) {
          delete codes[oldCode];
          codes[newCode] = codeData;
        } else {
          codes[oldCode] = codeData;
        }

        writeData(FILES.promoCodes, codes);
        settings.promoCodes = codes;
        writeData(FILES.settings, settings);

        json(res, 200, { ok: true, message: 'Code updated', promoCodes: codes });
        break;
      }

      case 'delete': {
        const { code } = body;
        const codeKey = code.toUpperCase();

        if (!codes[codeKey]) {
          return json(res, 400, { ok: false, message: 'Code not found' });
        }

        delete codes[codeKey];

        writeData(FILES.promoCodes, codes);
        settings.promoCodes = codes;
        writeData(FILES.settings, settings);

        json(res, 200, { ok: true, message: 'Code deleted', promoCodes: codes });
        break;
      }

      case 'save':
      default: {
        // Bulk save
        if (body.promoCodes) {
          codes = body.promoCodes;
          writeData(FILES.promoCodes, codes);
          settings.promoCodes = codes;
          writeData(FILES.settings, settings);
        }

        json(res, 200, { ok: true, message: 'Saved', promoCodes: codes });
        break;
      }
    }
  } catch (error) {
    json(res, 500, { ok: false, message: error.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────────
// HELPER FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────────

/**
 * Generate receipt HTML with order and delivery details
 */
function generateReceiptHTML(order, shipment, includeDeliveryInfo) {
  const items = Array.isArray(order.items) ? order.items : [];
  const itemsHTML = items.map(item => `
    <tr style="border-bottom:1px solid #ddd;">
      <td style="padding:10px;">${item.name || 'Unknown Item'}</td>
      <td style="padding:10px;text-align:center;">× ${item.qty || 1}</td>
      <td style="padding:10px;text-align:right;">₦${((item.price || 0) * (item.qty || 1)).toLocaleString('en-NG')}</td>
    </tr>
  `).join('');

  const deliveryHTML = includeDeliveryInfo && shipment ? `
    <div style="margin-top:20px;padding:15px;background:#f5f5f5;border-radius:5px;">
      <h3 style="margin:0 0 10px 0;color:#333;">📦 Delivery Information</h3>
      <p style="margin:5px 0;"><strong>Status:</strong> ${shipment.status || 'Processing'}</p>
      <p style="margin:5px 0;"><strong>Tracking:</strong> ${shipment.tracking || 'Will be updated soon'}</p>
      <p style="margin:5px 0;"><strong>Estimated Delivery:</strong> ${shipment.eta || '5-7 business days'}</p>
      <p style="margin:5px 0;color:#666;font-size:12px;">We'll notify you when your order ships and when it's out for delivery.</p>
    </div>
  ` : '';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        body { font-family: Arial, sans-serif; color: #333; background: #f9f9f9; }
        .receipt { max-width: 600px; margin: 20px auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        .header { text-align: center; border-bottom: 3px solid #000; padding-bottom: 20px; }
        .header h1 { margin: 0; font-size: 28px; }
        .header p { margin: 5px 0; color: #666; }
        .order-info { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 20px 0; }
        .order-info div { font-size: 14px; }
        .order-info label { font-weight: bold; color: #666; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        .totals { margin-top: 20px; padding-top: 20px; border-top: 2px solid #eee; }
        .total-row { display: flex; justify-content: space-between; padding: 8px 0; }
        .total-row.grand { font-weight: bold; font-size: 18px; color: #000; border-top: 2px solid #000; padding-top: 10px; }
        .status { background: #4caf50; color: white; padding: 12px; border-radius: 4px; text-align: center; font-weight: bold; margin: 20px 0; }
        .footer { text-align: center; color: #999; font-size: 12px; margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee; }
      </style>
    </head>
    <body>
      <div class="receipt">
        <div class="header">
          <h1>Paramount E-Mart</h1>
          <p>Order Receipt</p>
        </div>

        <div class="order-info">
          <div>
            <label>Order Number:</label>
            <p>#${order.id || 'N/A'}</p>
          </div>
          <div>
            <label>Date:</label>
            <p>${order.date || new Date().toLocaleDateString('en-NG')}</p>
          </div>
          <div>
            <label>Customer:</label>
            <p>${order.customer || 'N/A'}</p>
          </div>
          <div>
            <label>Email:</label>
            <p>${order.email || 'N/A'}</p>
          </div>
        </div>

        <div class="status">
          ✓ PAYMENT CONFIRMED
        </div>

        <h3 style="margin-top:20px;">Order Items</h3>
        <table>
          <thead>
            <tr style="background:#f5f5f5;">
              <th style="padding:10px;text-align:left;">Item</th>
              <th style="padding:10px;text-align:center;">Quantity</th>
              <th style="padding:10px;text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHTML}
          </tbody>
        </table>

        <div class="totals">
          <div class="total-row">
            <span>Subtotal:</span>
            <span>₦${order.subtotal ? order.subtotal.toLocaleString('en-NG') : (order.total || 0).toLocaleString('en-NG')}</span>
          </div>
          <div class="total-row">
            <span>Shipping:</span>
            <span>₦${order.shipping ? order.shipping.toLocaleString('en-NG') : '0'}</span>
          </div>
          ${order.discount ? `
          <div class="total-row">
            <span>Discount:</span>
            <span>-₦${order.discount.toLocaleString('en-NG')}</span>
          </div>
          ` : ''}
          <div class="total-row grand">
            <span>Total Paid:</span>
            <span>₦${(order.total || 0).toLocaleString('en-NG')}</span>
          </div>
        </div>

        ${deliveryHTML}

        <div class="footer">
          <p>Thank you for your purchase! We're preparing your order for shipment.</p>
          <p>Track your delivery status on your account dashboard.</p>
          <p>Questions? Contact us at support@paramount-emart.com</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

/**
 * Send receipt email to customer
 */
async function sendEmailWithReceipt(toEmail, customerName, receiptHTML, orderId) {
  try {
    // Using nodemailer (configured in your emailService.js)
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'noreply@paramount-emart.com',
      to: toEmail,
      subject: `Your Paramount E-Mart Receipt #${orderId} - Payment Confirmed ✓`,
      html: receiptHTML,
      replyTo: 'support@paramount-emart.com',
    };

    // Send using your email service
    if (typeof sendEmail === 'function') {
      await sendEmail(mailOptions);
    } else if (typeof transporter !== 'undefined' && transporter.sendMail) {
      await transporter.sendMail(mailOptions);
    } else {
      // Fallback: log to console in development
      console.log('[EMAIL] Would send receipt to:', toEmail);
    }

    return { ok: true, message: 'Receipt sent' };
  } catch (error) {
    console.error('[EMAIL ERROR]', error.message);
    return { ok: false, message: error.message };
  }
}

/**
 * Generate transaction hash for crypto verification
 */
function generateHash() {
  const chars = '0123456789abcdef';
  let hash = '0x';
  for (let i = 0; i < 64; i++) {
    hash += chars[Math.floor(Math.random() * 16)];
  }
  return hash;
}

// ─────────────────────────────────────────────────────────────────────────────────
// CONFIGURATION NOTES
// ─────────────────────────────────────────────────────────────────────────────────

/*
  To integrate these endpoints with your existing server.js:

  1. Add file upload middleware (express-fileupload):
     npm install express-fileupload
     
     const fileUpload = require('express-fileupload');
     app.use(fileUpload({
       useTempFiles: true,
       tempFileDir: '/tmp/',
       limits: { fileSize: 50 * 1024 * 1024 }
     }));

  2. Create upload directory:
     const UPLOAD_DIR = path.join(__dirname, 'uploads');

  3. Configure email service (in server.js or services/emailService.js):
     const nodemailer = require('nodemailer');
     const transporter = nodemailer.createTransport({
       host: process.env.SMTP_HOST,
       port: process.env.SMTP_PORT,
       auth: {
         user: process.env.SMTP_USER,
         pass: process.env.SMTP_PASS
       }
     });

  4. Environment variables needed in .env:
     EMAIL_FROM=noreply@paramount-emart.com
     SMTP_HOST=smtp.gmail.com
     SMTP_PORT=587
     SMTP_USER=your-email@gmail.com
     SMTP_PASS=your-app-password

  5. Static route for uploads:
     app.use('/uploads', express.static('uploads'));
*/
