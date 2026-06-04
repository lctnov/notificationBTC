// ============================================================
// BTC Alert Extension — Background Service Worker v2
// Handles LONG/SHORT TP/SL trade alerts + price monitoring
// ============================================================

const ALARM_NAME    = "btc-price-check";
const FETCH_INTERVAL = 60; // minutes

// ── Install ────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    currentPrice: null,
    priceHistory: [],
    lastUpdated:  null,
    checkInterval: 1,
    trade: null,           // { direction, entry, tp, sl, active, tpFired, slFired }
  });
  startAlarm();
  fetchBTCPrice();
});

chrome.runtime.onStartup.addListener(() => startAlarm());

// ── Alarm handler ──────────────────────────────────────────
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) fetchBTCPrice();
});

function startAlarm(mins = FETCH_INTERVAL) {
  chrome.alarms.clear(ALARM_NAME, () => {
    chrome.alarms.create(ALARM_NAME, { delayInMinutes: mins, periodInMinutes: mins });
  });
}

// ── Fetch price ────────────────────────────────────────────
async function fetchBTCPrice() {
  try {
    const res  = await fetch("https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const price    = parseFloat(data.lastPrice);
    const change24h = parseFloat(data.priceChangePercent);
    const high24h  = parseFloat(data.highPrice);
    const low24h   = parseFloat(data.lowPrice);
    const volume24h = parseFloat(data.quoteVolume);
    const now      = Date.now();

    const stored = await chrome.storage.local.get(["priceHistory", "currentPrice", "trade"]);
    const history = stored.priceHistory || [];
    history.push({ price, timestamp: now });
    if (history.length > 60) history.shift();

    await chrome.storage.local.set({
      currentPrice: price, change24h, high24h, low24h, volume24h,
      priceHistory: history, lastUpdated: now,
    });

    // Notify popup
    chrome.runtime.sendMessage(
      { type: "PRICE_UPDATE", price, change24h, high24h, low24h, volume24h, lastUpdated: now },
      () => { void chrome.runtime.lastError; }
    );

    // ── Trade alerts ─────────────────────────────────────
    const trade = stored.trade;
    if (trade && trade.active) {
      checkTradeAlerts(price, trade);
    }

    // ── Big move alert (≥3%) ──────────────────────────────
    const prev = stored.currentPrice;
    if (prev) {
      const pct = ((price - prev) / prev) * 100;
      if (Math.abs(pct) >= 3) {
        const dir = pct > 0 ? "⬆️ tăng" : "⬇️ giảm";
        notify(`⚡ BTC biến động mạnh ${dir} ${pct.toFixed(1)}%`,
               `Từ $${fp(prev)} → $${fp(price)}`);
      }
    }
  } catch (err) {
    console.error("[BTC Alert] fetch error:", err);
    chrome.storage.local.set({ fetchError: err.message });
  }
}

// ── Check TP/SL for active trade ───────────────────────────
async function checkTradeAlerts(price, trade) {
  const { direction: dir, entry, tp, sl, tpFired, slFired } = trade;

  let hitTP = false, hitSL = false;

  if (dir === "long") {
    hitTP = price >= tp;
    hitSL = price <= sl;
  } else {
    hitTP = price <= tp;
    hitSL = price >= sl;
  }

  // TP alert (fire once)
  if (hitTP && !tpFired) {
    const pnlPct = (Math.abs(tp - entry) / entry * 100).toFixed(2);
    notify(
      `🎯 TP HIT! ${dir.toUpperCase()} — +${pnlPct}%`,
      `BTC chạm $${fp(price)} · Take Profit $${fp(tp)} đã đạt!`
    );
    await chrome.storage.local.set({ trade: { ...trade, tpFired: true, active: false } });
  }

  // SL alert (fire once)
  if (hitSL && !slFired && !hitTP) {
    const pnlPct = (Math.abs(entry - sl) / entry * 100).toFixed(2);
    notify(
      `💀 SL HIT! ${dir.toUpperCase()} — -${pnlPct}%`,
      `BTC chạm $${fp(price)} · Stop Loss $${fp(sl)} bị kích hoạt!`
    );
    await chrome.storage.local.set({ trade: { ...trade, slFired: true, active: false } });
  }

  // Approaching TP warning (within 0.5%)
  const distToTP = Math.abs(price - tp) / Math.abs(tp - entry);
  if (distToTP <= 0.05 && !hitTP && !tpFired) {
    const pct = (distToTP * 100).toFixed(1);
    notify(
      `⚠️ Gần TP! ${dir.toUpperCase()} còn ${pct}%`,
      `BTC $${fp(price)} · TP tại $${fp(tp)}`
    );
  }
}

// ── Notification helper ────────────────────────────────────
function notify(title, message) {
  chrome.notifications.create({
    type: "basic", iconUrl: "btc.png",
    title, message, priority: 2,
  });
}

function fp(n) {
  return Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ── Message bus ────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

  if (msg.type === "SET_TRADE") {
    chrome.storage.local.set({
      trade: {
        direction: msg.direction,
        entry:     msg.entry,
        tp:        msg.tp,
        sl:        msg.sl,
        active:    true,
        tpFired:   false,
        slFired:   false,
        setAt:     Date.now(),
      }
    });
    sendResponse({ ok: true });
  }

  if (msg.type === "CLEAR_TRADE") {
    chrome.storage.local.set({ trade: null });
    sendResponse({ ok: true });
  }

  if (msg.type === "FETCH_NOW") {
    fetchBTCPrice()
      .then(() => sendResponse({ ok: true }))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err.message,
        })
      );

    return true;
  }

  if (msg.type === "SET_INTERVAL") {
    const mins = Math.max(1, parseInt(msg.interval) || 1);
    chrome.storage.local.set({ checkInterval: mins });
    startAlarm(mins);
    sendResponse({ ok: true });
  }

  return true;
});
