/**
 * PDS Sync — Client ↔ Server Data Bridge
 * ========================================
 * Automatically mirrors every localStorage write to the server.
 * Works silently in the background. Falls back gracefully when
 * the server is offline — the store always works either way.
 *
 * HOW IT WORKS:
 *  - Intercepts saveProducts(), saveOrders(), saveShipments(),
 *    saveCategories(), addOrder(), saveReview() at the JS level
 *  - On every call: writes to localStorage (original behaviour)
 *    THEN posts to the server API asynchronously
 *  - On page load: pulls latest data FROM the server and seeds
 *    localStorage so all devices stay in sync
 *  - Queues failed writes and retries them when connectivity
 *    is remartd (up to 3 retries with backoff)
 *
 * Load this file AFTER products.js and BEFORE store.js / admin.js
 */

(function() {
  'use strict';

  // ── Config ──────────────────────────────────────────────
  const SERVER   = (function() {
    // Auto-detect: if served from the Node server, use same origin.
    // If opened as a file:// or different host, fall back to localhost:3000.
    const loc = window.location;
    if (loc.protocol === 'http:' || loc.protocol === 'https:') {
      return loc.protocol + '//' + loc.host;
    }
    return 'http://localhost:3000';
  })();

  // Build admin headers using the secure session token (set by admin.js on login)
  function getAdminHeader() {
    var tok = sessionStorage.getItem('pes_admin_token');
    if (!tok) return {};
    return { 'X-PDS-Session': tok };
  }
  var ADMIN_HEADER = {}; // legacy compat - replaced by getAdminHeader()
  const CONTENT_JSON = { 'Content-Type': 'application/json' };
  const RETRY_DELAYS = [4000, 12000, 30000]; // Gentler retry to avoid lag // ms between retries

  // ── State ───────────────────────────────────────────────
  let _online        = false;     // server reachable?
  let _syncQueue     = [];        // failed writes waiting to retry
  let _retryTimer    = null;
  let _initialised   = false;

  // ── Helpers ─────────────────────────────────────────────
  function isAdmin() {
    // Check new secure token first, fall back to legacy flag
    return !!sessionStorage.getItem('pes_admin_token') ||
           sessionStorage.getItem('pes_admin') === 'true';
  }

  function post(endpoint, data, headers) {
    return fetch(SERVER + endpoint, {
      method:  'POST',
      headers: Object.assign({}, CONTENT_JSON, headers || {}),
      body:    JSON.stringify(data),
    });
  }

  function get(endpoint, headers) {
    return fetch(SERVER + endpoint, {
      headers: Object.assign({}, headers || {}),
    });
  }

  function queue(endpoint, data, headers) {
    _syncQueue.push({ endpoint, data, headers, retries: 0, ts: Date.now() });
    scheduleRetry();
  }

  function scheduleRetry() {
    if (_retryTimer) return;
    _retryTimer = setTimeout(flushQueue, RETRY_DELAYS[0]);
  }

  async function flushQueue() {
    _retryTimer = null;
    if (!_syncQueue.length) return;
    const remaining = [];
    for (const item of _syncQueue) {
      try {
        const r = await post(item.endpoint, item.data, item.headers || getAdminHeader());
        if (!r.ok) throw new Error('HTTP ' + r.status);
        // success — drop from queue
      } catch (e) {
        item.retries++;
        if (item.retries < RETRY_DELAYS.length) {
          remaining.push(item);
        }
        // else: drop after max retries
      }
    }
    _syncQueue = remaining;
    if (_syncQueue.length) scheduleRetry();
  }

  // ── Fire-and-forget push ─────────────────────────────────
  function push(endpoint, data, adminRequired) {
    var hdr = adminRequired ? getAdminHeader() : {};
    if (!_online) { queue(endpoint, data, hdr); return; }
    post(endpoint, data, hdr)
      .catch(() => queue(endpoint, data, hdr));
  }

  // ── Server health check ──────────────────────────────────
  async function pingServer() {
    try {
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timeoutId = null;
      if (controller) {
        timeoutId = setTimeout(function() { controller.abort(); }, 4000);
      }
      var opts = controller ? { signal: controller.signal } : {};
      var r = await fetch(SERVER + '/api/health', opts);
      if (timeoutId) clearTimeout(timeoutId);
      _online = r.ok;
    } catch (e) {
      _online = false;
    }
    return _online;
  }

  // ── Pull latest data from server on page load ────────────
  async function pullFromServer() {
    if (!_online) return;
    var _productsUpdated = false;
    var _categoriesUpdated = false;

    try {
      // Pull products (public)
      const pr = await get('/api/products');
      if (pr.ok) {
        const d = await pr.json();
        if (Array.isArray(d.products) && d.products.length) {
          localStorage.setItem('pes_products', JSON.stringify(d.products));
          _productsUpdated = true;
        }
      }
    } catch(e) {}

    try {
      // Pull categories (public)
      const cr = await get('/api/categories');
      if (cr.ok) {
        const d = await cr.json();
        if (Array.isArray(d.categories) && d.categories.length) {
          localStorage.setItem('pes_categories', JSON.stringify(d.categories));
          _categoriesUpdated = true;
        }
      }
    } catch(e) {}

    // Always re-render after pulling — ensures UI is up to date
    if (typeof renderFeaturedInline === 'function') {
      setTimeout(renderFeaturedInline, 0);
    }
    if (typeof renderCategoryStrip === 'function') {
      setTimeout(renderCategoryStrip, 0);
    }

    try {
      // Pull shipments (public — needed for tracking page)
      const sr = await get('/api/shipments');
      if (sr.ok) {
        const d = await sr.json();
        if (Array.isArray(d.shipments) && d.shipments.length) {
          localStorage.setItem('pes_shipments', JSON.stringify(d.shipments));
        }
      }
    } catch(e) {}

    // Pull keys + settings (all devices, seeds localStorage)
    try {
      const kr = await get('/api/get-keys', getAdminHeader());
      if (kr.ok) {
        const d = await kr.json();
        if (d.seed) {
          Object.entries(d.seed).forEach(function(kv) {
            if (kv[1]) localStorage.setItem(kv[0], kv[1]);
          });
        }
      }
    } catch(e) {}

    // Pull site settings (public)
    try {
      var settingsR = await get('/api/site-settings');
      if (settingsR.ok) {
        var d = await settingsR.json();
        if (d.settings) {
          applyServerSettings(d.settings);
          // Trigger UI refresh with newly seeded settings
          if (typeof loadAdminContent  === 'function') loadAdminContent();
          if (typeof applyFooterConfig === 'function') applyFooterConfig();
          if (typeof renderFeaturedInline  === 'function') renderFeaturedInline();
          if (typeof renderCategoryStrip   === 'function') renderCategoryStrip();
        }
      }
    } catch(e) {}

    // Pull promo codes (public — needed at checkout)
    try {
      var promoR = await get('/api/promo-codes');
      if (promoR.ok) {
        var pd = await promoR.json();
        if (pd.promoCodes) {
          localStorage.setItem('pes_promo_codes', JSON.stringify(pd.promoCodes));
        }
      }
    } catch(e) {}

    // Pull bulk tiers (public — needed at checkout)
    try {
      var tiersR = await get('/api/bulk-tiers');
      if (tiersR.ok) {
        var td = await tiersR.json();
        if (td.tiers) {
          localStorage.setItem('pes_bulk_tiers', JSON.stringify(td.tiers));
        }
      }
    } catch(e) {}

    // Admin: also pull orders
    if (isAdmin()) {
      try {
        const or = await get('/api/orders', getAdminHeader());
        if (or.ok) {
          const d = await or.json();
          if (Array.isArray(d.orders) && d.orders.length) {
            localStorage.setItem('pes_orders', JSON.stringify(d.orders));
          }
        }
      } catch(e) {}
    }
  }

  // Apply server-stored site settings to localStorage
  function applyServerSettings(settings) {
    const map = {
      marquee:      'pes_marquee',
      storeHero:    'pes_store_hero',
      trustStrip:   'pes_trust_strip',
      footerConfig: 'pes_footer_config',
      seo:          'pes_seo',
      banner:       'pes_banner',
      banners:      'pes_banners',
      trackingText: 'pes_tracking_text',
      sectionLabels:'pes_section_labels',
      promoCodes:   'pes_promo_codes',
      bulkTiers:    'pes_bulk_tiers',
      socials:      'pes_socials',
    };
    Object.entries(map).forEach(function(entry) {
      var key = entry[0], lsKey = entry[1];
      if (settings[key] !== undefined && settings[key] !== null) {
        var val = (typeof settings[key] === 'string') ? settings[key] : JSON.stringify(settings[key]);
        if (val) localStorage.setItem(lsKey, val);
      }
    });
    // Scalar keys — opay/crypto wallets returned from server settings
    var scalarMap = {
      opayNumber:      'pes_opay_number',
      cryptoUsdtTrc20: 'pes_crypto_usdt_trc20',
      cryptoUsdtErc20: 'pes_crypto_usdt_erc20',
      cryptoBtc:       'pes_crypto_btc',
      cryptoEth:       'pes_crypto_eth',
    };
    Object.entries(scalarMap).forEach(function(entry) {
      var key = entry[0], lsKey = entry[1];
      if (settings[key] !== undefined && settings[key] !== null && settings[key] !== '') {
        localStorage.setItem(lsKey, settings[key]);
      }
    });
  }

  // ── Intercept saveProducts ───────────────────────────────
  var _origSaveProducts = window.saveProducts;
  window.saveProducts = function(products) {
    if (typeof _origSaveProducts === 'function') _origSaveProducts(products);
    else localStorage.setItem('pes_products', JSON.stringify(products));
    push('/api/products', { products: products }, true);
  };

  // ── Intercept saveCategories ─────────────────────────────
  var _origSaveCategories = window.saveCategories;
  window.saveCategories = function(cats) {
    if (typeof _origSaveCategories === 'function') _origSaveCategories(cats);
    else localStorage.setItem('pes_categories', JSON.stringify(cats));
    push('/api/categories', { categories: cats }, true);
  };

  // ── Intercept saveOrders ─────────────────────────────────
  var _origSaveOrders = window.saveOrders;
  window.saveOrders = function(orders) {
    if (typeof _origSaveOrders === 'function') _origSaveOrders(orders);
    else localStorage.setItem('pes_orders', JSON.stringify(orders));
    if (isAdmin()) push('/api/orders', { orders: orders }, true);
  };

  // ── Intercept addOrder (single order at checkout) ────────
  var _origAddOrder = window.addOrder;
  window.addOrder = function(order) {
    if (typeof _origAddOrder === 'function') _origAddOrder(order);
    else {
      var orders = JSON.parse(localStorage.getItem('pes_orders') || '[]');
      orders.unshift(order);
      localStorage.setItem('pes_orders', JSON.stringify(orders));
    }
    // Always push individual orders — no admin required for checkout
    push('/api/order', order, false);
  };

  // ── Intercept saveShipments ──────────────────────────────
  var _origSaveShipments = window.saveShipments;
  window.saveShipments = function(ships) {
    if (typeof _origSaveShipments === 'function') _origSaveShipments(ships);
    else localStorage.setItem('pes_shipments', JSON.stringify(ships));
    push('/api/shipments', { shipments: ships }, true);
  };

  // ── Intercept addShipment (single shipment at checkout) ──
  var _origAddShipment = window.addShipment;
  window.addShipment = function(ship) {
    if (typeof _origAddShipment === 'function') _origAddShipment(ship);
    else {
      var ships = JSON.parse(localStorage.getItem('pes_shipments') || '[]');
      ships.unshift(ship);
      localStorage.setItem('pes_shipments', JSON.stringify(ships));
    }
    push('/api/shipment', ship, false);
  };

  // ── Intercept saveReview ─────────────────────────────────
  var _origSaveReview = window.saveReview;
  window.saveReview = function(productId, review) {
    if (typeof _origSaveReview === 'function') _origSaveReview(productId, review);
    else {
      var reviews = JSON.parse(localStorage.getItem('pes_reviews_' + productId) || '[]');
      reviews.unshift(review);
      localStorage.setItem('pes_reviews_' + productId, JSON.stringify(reviews.slice(0, 50)));
    }
    push('/api/reviews/' + productId, review, false);
  };

  // ── Intercept saveSeoSettings ────────────────────────────
  // SEO, footer, hero, marquee, trust strip → push to /api/site-settings
  function pushSiteSettings() {
    var settings = {
      marquee:      localStorage.getItem('pes_marquee')        || '',
      storeHero:    localStorage.getItem('pes_store_hero')     || '{}',
      trustStrip:   localStorage.getItem('pes_trust_strip')    || '[]',
      footerConfig: localStorage.getItem('pes_footer_config')  || '{}',
      seo:          localStorage.getItem('pes_seo')            || '{}',
      banner:       localStorage.getItem('pes_banner')         || '{}',
      trackingText: localStorage.getItem('pes_tracking_text')  || '{}',
      sectionLabels:localStorage.getItem('pes_section_labels') || '{}',
      bulkTiers:    localStorage.getItem('pes_bulk_tiers')     || '[]',
      promoCodes:   localStorage.getItem('pes_promo_codes')    || '[]',
    };
    push('/api/site-settings', { settings: settings }, true);
  }

  // Expose so the admin panel can call it after any settings save
  window.PDS_pushSiteSettings = pushSiteSettings;

  // ── Expose sync status ───────────────────────────────────
  window.PDS_SYNC = {
    isOnline:   function() { return _online; },
    ping:       pingServer,
    pullAll:    pullFromServer,
    pushQueue:  flushQueue,
    queueSize:  function() { return _syncQueue.length; },
    server:     SERVER,
    reconnect:  function() { connectWS(); connectSSE(); },
  };

  // ── WebSocket: real-time push from server ────────────────────
  // Replaces SSE — WebSocket is bidirectional and reconnects cleanly
  // across all browsers, tabs, and devices on any network.
  var _ws            = null;
  var _wsRetryTimer  = null;
  var _wsRetryDelay  = 3000;   // starts at 3 s, doubles up to 60 s
  var _wsPingTimer   = null;

  function _wsUrl() {
    var loc = window.location;
    var proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
    return proto + '//' + loc.host + '/ws';
  }

  function connectWS() {
    if (_ws && (_ws.readyState === WebSocket.CONNECTING || _ws.readyState === WebSocket.OPEN)) return;
    if (!_online) return;

    try {
      _ws = new WebSocket(_wsUrl());
    } catch(e) { _scheduleWsReconnect(); return; }

    _ws.onopen = function() {
      _wsEverOpened = true;  // module-scope — persists across reconnects
      _wsRetryDelay = 3000;
      _wsFailCount  = 0;
      clearTimeout(_wsRetryTimer);
      // Keep-alive ping every 25 s (server pings us too, but belt-and-suspenders)
      clearInterval(_wsPingTimer);
      _wsPingTimer = setInterval(function() {
        if (_ws && _ws.readyState === WebSocket.OPEN) {
          try { _ws.send(JSON.stringify({ type: 'ping' })); } catch(_) {}
        }
      }, 25000);
    };

    _ws.onmessage = function(e) {
      var payload;
      try { payload = JSON.parse(e.data); } catch(_) { return; }
      var type = payload.type;
      if (!type || type === 'connected' || type === 'pong') return;
      _handleServerUpdate(type);
    };

    _ws.onclose = function() {
      clearInterval(_wsPingTimer);
      if (!_wsEverOpened) _onWsFail(); // never connected — likely blocked
      _scheduleWsReconnect();
    };

    _ws.onerror = function() {
      clearInterval(_wsPingTimer);
      if (!_wsEverOpened) _onWsFail(); // never connected — likely blocked
      try { _ws.close(); } catch(_) {}
    };
  }

  function _scheduleWsReconnect() {
    clearTimeout(_wsRetryTimer);
    _wsRetryTimer = setTimeout(function() {
      if (_online) connectWS();
    }, _wsRetryDelay);
    _wsRetryDelay = Math.min(_wsRetryDelay * 2, 60000); // exponential back-off, max 60 s
  }

  // ── Handle incoming server update broadcast ──────────────────
  async function _handleServerUpdate(type) {
    try {
      if (type === 'products' || type === 'all') {
        const r = await get('/api/products');
        if (r.ok) {
          const d = await r.json();
          if (Array.isArray(d.products) && d.products.length) {
            localStorage.setItem('pes_products', JSON.stringify(d.products));
          }
        }
      }
      if (type === 'categories' || type === 'all') {
        const r = await get('/api/categories');
        if (r.ok) {
          const d = await r.json();
          if (Array.isArray(d.categories) && d.categories.length) {
            localStorage.setItem('pes_categories', JSON.stringify(d.categories));
          }
        }
      }
      if (type === 'settings' || type === 'all') {
        const r = await get('/api/site-settings');
        if (r.ok) {
          const d = await r.json();
          if (d.settings) applyServerSettings(d.settings);
        }
      }
      if (type === 'orders' || type === 'all') {
        if (isAdmin()) {
          const r = await get('/api/orders', getAdminHeader());
          if (r.ok) {
            const d = await r.json();
            if (Array.isArray(d.orders)) {
              localStorage.setItem('pes_orders', JSON.stringify(d.orders));
            }
          }
        }
      }
    } catch(_) {}

    // Re-render ALL relevant UI sections
    if (typeof renderFeaturedInline  === 'function') renderFeaturedInline();
    if (typeof renderCategoryStrip   === 'function') renderCategoryStrip();
    if (typeof renderFeaturedPopup   === 'function' && document.getElementById('shopPopup')?.classList.contains('open')) renderFeaturedPopup();
    if (typeof renderShopPopup       === 'function' && document.getElementById('shopPopup')?.classList.contains('open')) renderShopPopup();
    if (typeof applyFooterConfig     === 'function') applyFooterConfig();
    if (typeof applyMarquee          === 'function') applyMarquee();
    if (typeof applyBanner           === 'function') applyBanner();
    if (typeof applySEO              === 'function') applySEO();
    if (typeof applyTrustStrip       === 'function') applyTrustStrip();
    if (typeof loadAdminContent      === 'function') loadAdminContent();
  }

  // Keep SSE as fallback for environments that block WS (rare proxies)
  var _sseSource      = null;
  var _sseRetryTimer  = null;
  var _wsFailCount    = 0;   // escalate to SSE after 3 consecutive WS failures
  var _wsEverOpened   = false; // module-scope — survives reconnect cycles

  function _onWsFail() {
    _wsFailCount++;
    if (_wsFailCount >= 3) connectSSE(); // WS is blocked — activate SSE
  }

  function connectSSE() {
    if (!_online) return;
    if (_sseSource && _sseSource.readyState !== 2) return;
    try {
      _sseSource = new EventSource(SERVER + '/api/events');
      _sseSource.onmessage = function(e) {
        if (!e.data || e.data.trim().charAt(0) !== '{') return;
        var payload;
        try { payload = JSON.parse(e.data); } catch(_) { return; }
        _handleServerUpdate(payload.type);
      };
      _sseSource.onerror = function() {
        if (_sseSource) { _sseSource.close(); _sseSource = null; }
        clearTimeout(_sseRetryTimer);
        _sseRetryTimer = setTimeout(function() { if (_online) connectSSE(); }, 8000);
      };
    } catch(_) {}
  }

  // ── Init ─────────────────────────────────────────────────
  async function init() {
    if (_initialised) return;
    _initialised = true;
    await pingServer();
    if (_online) {
      await pullFromServer();
      connectWS();    // primary real-time channel
      connectSSE();   // fallback for WS-blocked environments
    }
    // Re-ping every 60 seconds to detect reconnection
    setInterval(async function() {
      var wasOnline = _online;
      await pingServer();
      if (!wasOnline && _online) {
        flushQueue();
        pullFromServer();
        connectWS();
        connectSSE();
      }
    }, 60000);
  }

  // Run after DOM ready so all function definitions are in place
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    // Already ready (script loaded at bottom of body or deferred)
    setTimeout(init, 0);
  }

})();
