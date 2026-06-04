// ============================================================
// BTC Alert — Popup Script
// ============================================================

const $ = (id) => document.getElementById(id);

const POPUP_REFRESH_INTERVAL = 10_000;

const DOM = {
  liveDot:    $('liveDot'),
  btnRefresh: $('btnRefresh'),
  priceBlock: $('priceBlock'),
  priceValue: $('priceValue'),
  priceBadge: $('priceBadge'),
  priceTime:  $('priceTime'),
  statHigh: $('statHigh'),
  statLow:  $('statLow'),
  statVol:  $('statVol'),
  tradeBadge:  $('tradeBadge'),
  tradeForm:   $('tradeForm'),
  activeTrade: $('activeTrade'),
  tabLong:     $('tabLong'),
  tabShort:    $('tabShort'),
  inputEntry:  $('inputEntry'),
  inputTP:     $('inputTP'),
  inputSL:     $('inputSL'),
  rrStrip:     $('rrStrip'),
  rrVal:       $('rrVal'),
  rrHint:      $('rrHint'),
  btnSet:      $('btnSet'),
  btnClear:    $('btnClear'),
  flashMsg:    $('flashMsg'),
  tradeDir:      $('tradeDir'),
  tradeSetAt:    $('tradeSetAt'),
  tradeEntryVal: $('tradeEntryVal'),
  tradeTPVal:    $('tradeTPVal'),
  tradeSLVal:    $('tradeSLVal'),
  tpBarFill:     $('tpBarFill'),
  slBarFill:     $('slBarFill'),
  priceCursor:   $('priceCursor'),
  pnlValue:      $('pnlValue'),
  btnCloseTrade: $('btnCloseTrade'),
  intervalSelect: $('intervalSelect'),
  toast: $('toast'),
};

// ── App state ──────────────────────────────────────────────
let currentDir   = 'long';
let currentPrice = null;
let priceHistory = [];
let prevPrice    = null;

// ── Formatters ─────────────────────────────────────────────
function fmtPrice(n) {
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtVol(n) {
  if (!n) return '—';
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  return fmtPrice(n);
}
function timeAgo(ts) {
  if (!ts) return 'no data';
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5)  return 'just now';
  if (s < 60) return `${s}s ago`;
  return `${Math.floor(s / 60)}m ago`;
}

// ── Toast ──────────────────────────────────────────────────
function showToast(text, ms = 1800) {
  DOM.toast.textContent = text;
  DOM.toast.classList.add('show');
  setTimeout(() => DOM.toast.classList.remove('show'), ms);
}

// ── Flash message ──────────────────────────────────────────
let flashTimer = null;
function flashMsg(text, color = 'var(--text-2)') {
  DOM.flashMsg.style.color = color;
  DOM.flashMsg.textContent = text;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { DOM.flashMsg.textContent = ''; }, 2500);
}

// ── Refresh button spin helper ─────────────────────────────
function startRefreshSpin() {
  DOM.btnRefresh.classList.add('spinning', 'loading');
}
function stopRefreshSpin() {
  // Chờ animation xong rồi mới remove
  setTimeout(() => {
    DOM.btnRefresh.classList.remove('spinning', 'loading');
  }, 750);
}

// ── Price rendering ────────────────────────────────────────
function renderPrice(price, change24h, high24h, low24h, volume24h, lastUpdated) {
  if (price == null || isNaN(price)) return;

  const dir = price > (prevPrice ?? price) ? 'up'
            : price < (prevPrice ?? price) ? 'down'
            : null;
  prevPrice    = price;
  currentPrice = price;

  DOM.priceValue.textContent = '$' + fmtPrice(price);
  DOM.priceValue.className   = 'price-value' + (dir ? ` ${dir}` : '');

  if (change24h != null && !isNaN(change24h)) {
    const up = change24h >= 0;
    DOM.priceBadge.textContent = `${up ? '▲' : '▼'} ${up ? '+' : ''}${Number(change24h).toFixed(2)}%`;
    DOM.priceBadge.className   = `price-badge ${up ? 'up' : 'down'}`;
  }

  if (lastUpdated) DOM.priceTime.textContent = 'Updated ' + timeAgo(lastUpdated);
  if (high24h)  DOM.statHigh.textContent = '$' + fmtPrice(high24h);
  if (low24h)   DOM.statLow.textContent  = '$' + fmtPrice(low24h);
  if (volume24h) DOM.statVol.textContent = '$' + fmtVol(volume24h);

  if (dir) {
    DOM.priceBlock.classList.remove('flash-up', 'flash-down');
    void DOM.priceBlock.offsetWidth;
    DOM.priceBlock.classList.add(dir === 'up' ? 'flash-up' : 'flash-down');
  }

  drawSparkline();
  renderActiveTradeCard();
}

// ── Sparkline ──────────────────────────────────────────────
function drawSparkline() {
  const canvas = $('sparkline');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (priceHistory.length < 2) return;

  const prices = priceHistory.map((h) => h.price);
  const mn = Math.min(...prices);
  const mx = Math.max(...prices);
  const range = mx - mn || 1;
  const isUp  = prices.at(-1) >= prices[0];
  const color = isUp ? '#00e676' : '#ff4d6a';

  const pts = prices.map((p, i) => ({
    x: (i / (prices.length - 1)) * W,
    y: H - ((p - mn) / range) * (H - 6) - 3,
  }));

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, isUp ? 'rgba(0,230,118,0.18)' : 'rgba(255,77,106,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.beginPath();
  ctx.moveTo(pts[0].x, H);
  pts.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineTo(pts.at(-1).x, H);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = color;
  ctx.lineWidth   = 1.5;
  ctx.lineJoin    = 'round';
  ctx.stroke();

  const last = pts.at(-1);
  ctx.beginPath();
  ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

// ── Direction tabs ─────────────────────────────────────────
function setDirection(dir) {
  currentDir = dir;
  DOM.tabLong.className  = 'dir-tab' + (dir === 'long'  ? ' active-long'  : '');
  DOM.tabShort.className = 'dir-tab' + (dir === 'short' ? ' active-short' : '');
  recalcRR();
}
DOM.tabLong.addEventListener('click',  () => setDirection('long'));
DOM.tabShort.addEventListener('click', () => setDirection('short'));

// ── R:R calculator ─────────────────────────────────────────
function recalcRR() {
  const e = parseFloat(DOM.inputEntry.value);
  const t = parseFloat(DOM.inputTP.value);
  const s = parseFloat(DOM.inputSL.value);
  if (!e || !t || !s) { DOM.rrStrip.classList.remove('show'); return; }
  const reward = Math.abs(t - e);
  const risk   = Math.abs(e - s);
  if (!risk) { DOM.rrStrip.classList.remove('show'); return; }
  const rr = reward / risk;
  DOM.rrVal.textContent  = `1 : ${rr.toFixed(2)}`;
  DOM.rrVal.className    = `rr-val ${rr >= 2 ? 'good' : rr >= 1 ? 'ok' : 'bad'}`;
  DOM.rrHint.textContent = rr >= 2 ? '— excellent' : rr >= 1 ? '— acceptable' : '— poor setup';
  DOM.rrStrip.classList.add('show');
}
[DOM.inputEntry, DOM.inputTP, DOM.inputSL].forEach((el) =>
  el.addEventListener('input', recalcRR)
);

// ── Set trade ──────────────────────────────────────────────
DOM.btnSet.addEventListener('click', () => {
  const entry = parseFloat(DOM.inputEntry.value);
  const tp    = parseFloat(DOM.inputTP.value);
  const sl    = parseFloat(DOM.inputSL.value);

  if (!entry || !tp || !sl) {
    flashMsg('⚠ Nhập đủ Entry · TP · SL', 'var(--red)');
    return;
  }
  if (currentDir === 'long'  && (tp <= entry || sl >= entry)) {
    flashMsg('LONG: TP > Entry > SL', 'var(--red)');
    return;
  }
  if (currentDir === 'short' && (tp >= entry || sl <= entry)) {
    flashMsg('SHORT: Entry > TP, SL > Entry', 'var(--red)');
    return;
  }

  chrome.runtime.sendMessage(
    { type: 'SET_TRADE', direction: currentDir, entry, tp, sl },
    () => {
      void chrome.runtime.lastError;
      flashMsg('✓ Alert đã được kích hoạt', 'var(--green)');
      loadState();
    }
  );
});

// ── Clear trade ────────────────────────────────────────────
function clearTrade() {
  chrome.runtime.sendMessage({ type: 'CLEAR_TRADE' }, () => {
    void chrome.runtime.lastError;
    DOM.inputEntry.value = '';
    DOM.inputTP.value    = '';
    DOM.inputSL.value    = '';
    DOM.rrStrip.classList.remove('show');
    showToast('Đã xóa lệnh');
    loadState();
  });
}
DOM.btnClear.addEventListener('click',      clearTrade);
DOM.btnCloseTrade.addEventListener('click', clearTrade);

// ── Refresh button ─────────────────────────────────────────
DOM.btnRefresh.addEventListener('click', () => {
  refreshPrice(true);
});

// ── Interval select ────────────────────────────────────────
DOM.intervalSelect.addEventListener('change', () => {
  const mins = parseInt(DOM.intervalSelect.value);
  chrome.runtime.sendMessage({ type: 'SET_INTERVAL', interval: mins }, () => {
    void chrome.runtime.lastError;
  });
  showToast(`Interval: ${mins}m`);
});

// ── Active trade card ──────────────────────────────────────
function renderActiveTradeCard() {
  chrome.storage.local.get(['trade'], ({ trade }) => {
    const hasActive = trade?.active;
    DOM.tradeForm.style.display   = hasActive ? 'none' : '';
    DOM.activeTrade.style.display = hasActive ? ''     : 'none';

    if (!hasActive) {
      DOM.tradeBadge.textContent = 'NO TRADE';
      DOM.tradeBadge.className   = 'badge badge-neutral';
      return;
    }

    const { direction, entry, tp, sl, setAt } = trade;
    DOM.tradeBadge.textContent = direction.toUpperCase();
    DOM.tradeBadge.className   = `badge badge-${direction}`;
    DOM.tradeDir.textContent   = direction.toUpperCase();
    DOM.tradeDir.className     = `trade-direction ${direction}`;
    DOM.tradeSetAt.textContent = setAt ? timeAgo(setAt) : '—';
    DOM.tradeEntryVal.textContent = '$' + fmtPrice(entry);
    DOM.tradeTPVal.textContent    = '$' + fmtPrice(tp);
    DOM.tradeSLVal.textContent    = '$' + fmtPrice(sl);

    if (currentPrice == null) return;

    const tpDist = Math.abs(tp - entry);
    const slDist = Math.abs(sl - entry);
    let tpPct, slPct, cursorPct, pnlPct;

    if (direction === 'long') {
      tpPct     = clamp((currentPrice - entry) / tpDist * 100);
      slPct     = clamp((entry - currentPrice) / slDist * 100);
      cursorPct = clamp(50 + (currentPrice - entry) / tpDist * 50);
      pnlPct    = (currentPrice - entry) / entry * 100;
    } else {
      tpPct     = clamp((entry - currentPrice) / tpDist * 100);
      slPct     = clamp((currentPrice - entry) / slDist * 100);
      cursorPct = clamp(50 - (currentPrice - entry) / tpDist * 50);
      pnlPct    = (entry - currentPrice) / entry * 100;
    }

    DOM.tpBarFill.style.width  = tpPct + '%';
    DOM.slBarFill.style.width  = slPct + '%';
    DOM.priceCursor.style.left = cursorPct + '%';
    DOM.pnlValue.textContent   = (pnlPct >= 0 ? '+' : '') + pnlPct.toFixed(2) + '%';
    DOM.pnlValue.className     = 'pnl-value ' + (pnlPct >= 0 ? 'pos' : 'neg');
  });
}

function clamp(v) { return Math.min(100, Math.max(0, v)); }

// ── Load state from storage ────────────────────────────────
function loadState() {
  chrome.storage.local.get(
    ['currentPrice','change24h','high24h','low24h','volume24h',
     'priceHistory','lastUpdated','trade','checkInterval'],
    (data) => {
      if (data.priceHistory)  priceHistory = data.priceHistory;
      if (data.checkInterval) DOM.intervalSelect.value = String(data.checkInterval);

      if (data.currentPrice != null) {
        renderPrice(
          data.currentPrice,
          data.change24h  ?? 0,
          data.high24h    ?? 0,
          data.low24h     ?? 0,
          data.volume24h  ?? 0,
          data.lastUpdated ?? null
        );
      }

      // live dot
      DOM.liveDot.className = data.currentPrice ? 'live-dot' : 'live-dot error';

      if (data.trade?.active) {
        const t = data.trade;
        setDirection(t.direction || 'long');
        DOM.inputEntry.value = t.entry || '';
        DOM.inputTP.value    = t.tp    || '';
        DOM.inputSL.value    = t.sl    || '';
        recalcRR();
      } else {
        setDirection('long');
      }

      renderActiveTradeCard();
    }
  );
}

// ── Live updates from background ──────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== 'PRICE_UPDATE') return;
  DOM.liveDot.className = 'live-dot';

  chrome.storage.local.get('priceHistory', (d) => {
    priceHistory = d.priceHistory || [];
    renderPrice(
      msg.price, msg.change24h, msg.high24h,
      msg.low24h, msg.volume24h, msg.lastUpdated
    );
  });
});

// ── Keep "updated X ago" fresh ─────────────────────────────
setInterval(() => {
  chrome.storage.local.get('lastUpdated', (d) => {
    if (d.lastUpdated) DOM.priceTime.textContent = 'Updated ' + timeAgo(d.lastUpdated);
  });
}, 10_000);

// ── Boot: load cached state THEN trigger fresh fetch ──────
loadState();

refreshPrice(false);

setInterval(() => {
  refreshPrice(false);
}, POPUP_REFRESH_INTERVAL);

async function refreshPrice(showToastMsg = false) {
  if (DOM.btnRefresh.classList.contains('loading')) {
    return;
  }

  startRefreshSpin();

  chrome.runtime.sendMessage(
    { type: 'FETCH_NOW' },
    (res) => {
      void chrome.runtime.lastError;

      loadState();

      stopRefreshSpin();

      if (showToastMsg) {
        showToast('✓ Refreshed');
      }
    }
  );
}