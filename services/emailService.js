'use strict';
/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║   PARAMOUNT E-MART — Email Service                          ║
 * ║   Gmail SMTP via Nodemailer                                  ║
 * ║   Configured for: paramountmart@gmail.com                    ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * SETUP (one-time):
 *  1. Enable 2-Step Verification on your Google account
 *  2. Go to myaccount.google.com → Security → App Passwords
 *  3. Generate an App Password for "Mail"
 *  4. Add to your .env file:
 *       EMAIL_USER=paramountmart@gmail.com
 *       EMAIL_PASS=xxxx xxxx xxxx xxxx    ← 16-char app password
 */

let nodemailer;
try { nodemailer = require('nodemailer'); }
catch (e) { console.warn('[email] nodemailer not installed — run: npm install nodemailer'); nodemailer = null; }

const STORE_EMAIL   = 'paramountmart@gmail.com';
const STORE_NAME    = 'Paramount E-mart';
const STORE_URL     = process.env.STORE_URL || 'https://paramountds.com.ng';
const SUPPORT_PHONE = process.env.SUPPORT_PHONE || '+2349160439848';

let _transporter = null;
function getTransporter() {
  if (_transporter) return _transporter;
  if (!nodemailer) return null;
  const pass = process.env.EMAIL_PASS;
  if (!pass) { console.warn('[email] EMAIL_PASS not set — emails disabled. See services/emailService.js for setup.'); return null; }
  _transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 587, secure: false,
    auth: { user: process.env.EMAIL_USER || STORE_EMAIL, pass },
    pool: true, maxConnections: 3,
  });
  return _transporter;
}

function escHtml(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function fmtCurrency(n) { return '₦' + Number(n||0).toLocaleString('en-NG',{minimumFractionDigits:0}); }
function statusBadge(s) {
  const c = {pending:'#f59e0b',paid:'#10b981',shipped:'#3b82f6',delivered:'#00BF63',cancelled:'#ef4444'}[(s||'pending').toLowerCase()]||'#666';
  return `<span style="display:inline-block;padding:3px 12px;border-radius:20px;background:${c};color:#fff;font-size:12px;font-weight:700;text-transform:uppercase;">${escHtml(s)}</span>`;
}
function itemsTable(items) {
  if (!Array.isArray(items)||!items.length) return '<p style="color:#666;">No items recorded.</p>';
  const rows = items.map((item,i)=>{
    const qty=item.qty||item.quantity||1, price=item.price||0, line=item.total||(price*qty);
    return `<tr style="background:${i%2?'#fff':'#f9f9f9'};">
      <td style="padding:10px 14px;font-size:14px;">${escHtml(item.name||item)}</td>
      <td style="padding:10px 14px;font-size:14px;text-align:center;">${qty}</td>
      <td style="padding:10px 14px;font-size:14px;text-align:right;">${fmtCurrency(price)}</td>
      <td style="padding:10px 14px;font-size:14px;font-weight:600;text-align:right;">${fmtCurrency(line)}</td></tr>`;
  }).join('');
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e5e5;border-radius:8px;overflow:hidden;">
    <thead><tr style="background:#111;color:#fff;">
      <th style="padding:10px 14px;font-size:12px;text-align:left;">Item</th>
      <th style="padding:10px 14px;font-size:12px;text-align:center;">Qty</th>
      <th style="padding:10px 14px;font-size:12px;text-align:right;">Price</th>
      <th style="padding:10px 14px;font-size:12px;text-align:right;">Total</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}
function wrapEmail(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#0a0a0a;font-family:'Segoe UI',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a;padding:40px 20px;">
<tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
<tr><td style="background:#111;border-radius:12px 12px 0 0;padding:28px 36px;text-align:center;">
<span style="font-size:22px;font-weight:800;color:#fff;letter-spacing:1px;">⚡ ${STORE_NAME}</span></td></tr>
<tr><td style="background:#fff;padding:36px;border-radius:0 0 12px 12px;">
${body}
<hr style="border:none;border-top:1px solid #e5e5e5;margin:32px 0;">
<p style="margin:0;font-size:12px;color:#888;text-align:center;line-height:1.8;">
${STORE_NAME} &bull; Uyo, Akwa Ibom, Nigeria<br>
<a href="mailto:${STORE_EMAIL}" style="color:#00BF63;">${STORE_EMAIL}</a> &bull;
<a href="https://wa.me/${SUPPORT_PHONE.replace(/\D/g,'')}" style="color:#00BF63;">${SUPPORT_PHONE}</a><br>
<a href="${STORE_URL}" style="color:#00BF63;">${STORE_URL}</a>
</p></td></tr></table></td></tr></table></body></html>`;
}

async function sendEmail({to,subject,html,replyTo}) {
  const t = getTransporter();
  if (!t) return {ok:false,reason:'email_disabled'};
  try {
    const info = await t.sendMail({ from:`"${STORE_NAME}" <${STORE_EMAIL}>`, to, subject, html, replyTo:replyTo||STORE_EMAIL });
    return {ok:true,messageId:info.messageId};
  } catch(err) { console.error('[email] Send failed:',err.message); return {ok:false,reason:err.message}; }
}

// 1. Customer order confirmation
async function sendOrderConfirmation(order) {
  if (!order.email) return {ok:false,reason:'no_email'};
  const name = order.customer||order.customerName||'Valued Customer';
  const isManual = ['opay','whatsapp','manual'].includes((order.paymentMethod||'').toLowerCase())||order.whatsappPending;
  const notice = isManual
    ? `<div style="margin:24px 0;padding:20px;background:#fff8e1;border-left:4px solid #f59e0b;border-radius:6px;">
        <p style="margin:0 0 8px;font-weight:700;color:#92400e;">⏳ Payment Confirmation Pending</p>
        <p style="margin:0;font-size:14px;color:#78350f;line-height:1.6;">
          Please send your payment screenshot via WhatsApp to confirm your order:<br>
          <a href="https://wa.me/${SUPPORT_PHONE.replace(/\D/g,'')}" style="color:#00BF63;font-weight:700;">WhatsApp ${SUPPORT_PHONE}</a>
          &nbsp;|&nbsp; Ref: <strong style="font-family:monospace;">${escHtml(order.id||'')}</strong></p></div>`
    : `<div style="margin:24px 0;padding:20px;background:#f0fdf4;border-left:4px solid #00BF63;border-radius:6px;">
        <p style="margin:0;font-weight:700;color:#065f46;">✅ Payment Received — Your order is confirmed and being processed!</p></div>`;
  const body = `
    <h2 style="margin:0 0 4px;font-size:24px;color:#111;">Order ${isManual?'Received':'Confirmed'} 🎉</h2>
    <p style="margin:0 0 24px;color:#666;">Hi ${escHtml(name)}, thank you for shopping with us!</p>
    ${notice}
    <table width="100%" cellpadding="6" cellspacing="0" style="background:#f9f9f9;border-radius:8px;margin-bottom:24px;">
      <tr><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Order ID</td><td style="font-size:13px;font-family:monospace;text-align:right;padding:10px 16px;">${escHtml(order.id||'—')}</td></tr>
      <tr style="background:#fff;"><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Tracking ID</td><td style="font-size:13px;font-family:monospace;text-align:right;padding:10px 16px;">${escHtml(order.shipmentId||order.trackingId||'Assigned after confirmation')}</td></tr>
      <tr><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Delivery Address</td><td style="font-size:13px;text-align:right;padding:10px 16px;">${escHtml(order.address||order.destination||'—')}</td></tr>
      <tr style="background:#fff;"><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Status</td><td style="text-align:right;padding-top:6px;padding:10px 16px;">${statusBadge(order.status||'pending')}</td></tr>
      <tr><td style="font-size:15px;font-weight:700;color:#111;padding:12px 16px;">Total</td><td style="font-size:15px;font-weight:700;color:#00BF63;text-align:right;padding:12px 16px;">${fmtCurrency(order.total)}</td></tr>
    </table>
    <h3 style="margin:0 0 12px;font-size:16px;color:#111;">Items Ordered</h3>
    ${itemsTable(order.items)}
    <div style="text-align:center;margin:32px 0 0;">
      <a href="${STORE_URL}/tracking.html?id=${encodeURIComponent(order.shipmentId||order.id||'')}"
         style="display:inline-block;padding:14px 36px;background:#111;color:#fff;text-decoration:none;border-radius:8px;font-weight:700;font-size:15px;">📍 Track My Order</a>
    </div>`;
  return sendEmail({to:order.email, subject:`${isManual?'⏳ Order Received':'✅ Order Confirmed'} — ${STORE_NAME} #${order.id||''}`, html:wrapEmail('Order Confirmation',body)});
}

// 2. Admin new-order alert
async function sendAdminOrderAlert(order) {
  const name = order.customer||order.customerName||'Unknown';
  const isManual = ['opay','whatsapp','manual'].includes((order.paymentMethod||'').toLowerCase())||order.whatsappPending;
  const body = `
    <h2 style="margin:0 0 4px;font-size:22px;color:#111;">🛒 New Order — ${isManual?'Manual Payment':'Auto-Verified'}</h2>
    ${isManual?`<div style="padding:16px;background:#fff3cd;border-left:4px solid #f59e0b;border-radius:6px;margin-bottom:20px;">
      <strong style="color:#92400e;">⚠️ Wait for WhatsApp screenshot before dispatching.</strong></div>`
    :`<div style="padding:16px;background:#f0fdf4;border-left:4px solid #00BF63;border-radius:6px;margin-bottom:20px;">
      <strong style="color:#065f46;">✅ Payment auto-verified — safe to process immediately.</strong></div>`}
    <table width="100%" cellpadding="6" cellspacing="0" style="background:#f9f9f9;border-radius:8px;margin-bottom:24px;">
      <tr><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Order ID</td><td style="font-size:13px;font-family:monospace;text-align:right;padding:10px 16px;">${escHtml(order.id||'—')}</td></tr>
      <tr style="background:#fff;"><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Customer</td><td style="font-size:13px;text-align:right;padding:10px 16px;">${escHtml(name)}</td></tr>
      <tr><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Email</td><td style="font-size:13px;text-align:right;padding:10px 16px;"><a href="mailto:${escHtml(order.email||'')}" style="color:#00BF63;">${escHtml(order.email||'—')}</a></td></tr>
      <tr style="background:#fff;"><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Phone</td><td style="font-size:13px;text-align:right;padding:10px 16px;"><a href="tel:${escHtml(order.phone||'')}" style="color:#00BF63;">${escHtml(order.phone||'—')}</a></td></tr>
      <tr><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Address</td><td style="font-size:13px;text-align:right;padding:10px 16px;">${escHtml(order.address||'—')}</td></tr>
      <tr style="background:#fff;"><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Payment Method</td><td style="text-align:right;padding:10px 16px;">${statusBadge(order.paymentMethod||'unknown')}</td></tr>
      <tr><td style="font-size:15px;font-weight:700;color:#111;padding:12px 16px;">Total</td><td style="font-size:15px;font-weight:700;color:#00BF63;text-align:right;padding:12px 16px;">${fmtCurrency(order.total)}</td></tr>
    </table>
    <h3 style="margin:0 0 12px;font-size:16px;color:#111;">Items</h3>
    ${itemsTable(order.items)}
    <div style="text-align:center;margin:28px 0 0;">
      <a href="${STORE_URL}/admin.html#orders" style="display:inline-block;padding:13px 30px;background:#111;color:#fff;text-decoration:none;border-radius:8px;font-weight:700;">Open Admin Panel →</a>
    </div>`;
  return sendEmail({to:STORE_EMAIL, subject:`🛒 New Order ${fmtCurrency(order.total)} — ${name} [${order.id||''}]`, html:wrapEmail('New Order Alert',body), replyTo:order.email||STORE_EMAIL});
}

// 3. Shipment status update
async function sendShipmentUpdate(order, shipment) {
  const email = order.email||shipment.email;
  const name  = order.customer||order.customerName||'Valued Customer';
  if (!email) return {ok:false,reason:'no_email'};
  const s = (shipment.status||'pending').toLowerCase();
  const msgs = {
    pending:   {emoji:'⏳',title:'Order Being Prepared',    msg:'Your order is being prepared for dispatch.'},
    shipped:   {emoji:'🚚',title:'Your Order is On Its Way!',msg:'Your order has been shipped and is en route to you.'},
    delivered: {emoji:'✅',title:'Order Delivered!',          msg:'Your order has been delivered. We hope you love it!'},
    cancelled: {emoji:'❌',title:'Order Cancelled',           msg:'Your order has been cancelled. Contact us if this is an error.'},
    paid:      {emoji:'💳',title:'Payment Confirmed!',        msg:'Your payment has been confirmed and your order is being processed.'},
  };
  const {emoji,title,msg} = msgs[s]||{emoji:'📦',title:'Order Update',msg:`Status updated to: ${s}`};
  const body = `
    <h2 style="margin:0 0 4px;font-size:24px;color:#111;">${emoji} ${title}</h2>
    <p style="margin:0 0 24px;color:#666;">Hi ${escHtml(name)},</p>
    <p style="margin:0 0 28px;font-size:15px;color:#333;line-height:1.7;">${msg}</p>
    <table width="100%" cellpadding="6" cellspacing="0" style="background:#f9f9f9;border-radius:8px;margin-bottom:28px;">
      <tr><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Order ID</td><td style="font-size:13px;font-family:monospace;text-align:right;padding:10px 16px;">${escHtml(order.id||'—')}</td></tr>
      <tr style="background:#fff;"><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Tracking ID</td><td style="font-size:13px;font-family:monospace;text-align:right;padding:10px 16px;">${escHtml(shipment.id||'—')}</td></tr>
      <tr><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Status</td><td style="text-align:right;padding:10px 16px;">${statusBadge(s)}</td></tr>
      ${shipment.estimatedDelivery?`<tr style="background:#fff;"><td style="font-size:13px;color:#666;font-weight:600;padding:10px 16px;">Est. Delivery</td><td style="font-size:13px;text-align:right;padding:10px 16px;">${escHtml(shipment.estimatedDelivery)}</td></tr>`:''}
    </table>
    <div style="text-align:center;margin:28px 0 0;">
      <a href="${STORE_URL}/tracking.html?id=${encodeURIComponent(shipment.id||order.id||'')}"
         style="display:inline-block;padding:14px 36px;background:#111;color:#fff;text-decoration:none;border-radius:8px;font-weight:700;font-size:15px;">📍 Track My Order</a>
    </div>`;
  return sendEmail({to:email, subject:`${emoji} ${title} — ${STORE_NAME} Order #${order.id||''}`, html:wrapEmail('Shipment Update',body)});
}

// 4. WhatsApp pending notice
async function sendWhatsAppPendingNotice(order) {
  if (!order.email) return {ok:false,reason:'no_email'};
  const name   = order.customer||order.customerName||'Valued Customer';
  const waLink = `https://wa.me/${SUPPORT_PHONE.replace(/\D/g,'')}?text=${encodeURIComponent(`Hi! I just paid for my order.\nRef: ${order.id||''}\nCustomer: ${name}\nAmount: ₦${Number(order.total||0).toLocaleString()}\nPlease confirm my order. Thank you!`)}`;
  const body = `
    <h2 style="margin:0 0 4px;font-size:24px;color:#111;">Almost there! 📱</h2>
    <p style="margin:0 0 24px;color:#666;">Hi ${escHtml(name)}, your order is reserved — one step left.</p>
    <div style="padding:24px;background:#fff8e1;border:2px solid #f59e0b;border-radius:10px;margin-bottom:28px;text-align:center;">
      <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#92400e;">Send Your Payment Screenshot</p>
      <p style="margin:0 0 20px;font-size:14px;color:#78350f;line-height:1.6;">
        Ref: <strong style="font-family:monospace;">${escHtml(order.id||'')}</strong> &bull; Amount: <strong>${fmtCurrency(order.total)}</strong>
      </p>
      <a href="${waLink}" style="display:inline-block;padding:14px 30px;background:#25D366;color:#fff;text-decoration:none;border-radius:8px;font-weight:700;font-size:15px;">📲 Confirm on WhatsApp</a>
    </div>
    <p style="font-size:13px;color:#999;text-align:center;">Orders not confirmed within 24h may be cancelled.</p>`;
  return sendEmail({to:order.email, subject:`📱 Action Required — Confirm Order #${order.id||''} on WhatsApp`, html:wrapEmail('Confirm Your Order',body)});
}

async function verifyConnection() {
  const t = getTransporter();
  if (!t) return false;
  try { await t.verify(); console.log('[email] ✅ Gmail SMTP connected — emails active'); return true; }
  catch(err) { console.warn('[email] ⚠️  SMTP verify failed:',err.message); return false; }
}

module.exports = { sendOrderConfirmation, sendAdminOrderAlert, sendShipmentUpdate, sendWhatsAppPendingNotice, verifyConnection, sendEmail };
