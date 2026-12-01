// Consent, Google Analytics, the visit trail and retailer click counting.
// Ported from the live site's footer code (Webflow, 1 Dec 2026). Same storage keys, consent values,
// endpoints, message shapes and AWIN tagging, so the Console's reports carry straight on.
// Changes: the banner comes from the #mu-consent-tpl template (CookieBanner.astro), and counting and
// analytics only run when the page is the production site (<html data-env="production">), so the
// beta site never sends clicks, consent choices or GA hits into the live figures.

const MEASUREMENT_ID = 'G-DW6TV0PDQK';
const KEY = 'mu_consent_v1';
const MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const COUNT_URL = 'https://mu-clicks.mattressunboxed.workers.dev/e';
const COUNT_ON =
  document.documentElement.dataset.env === 'production' && /(^|\.)mattressunboxed\.co\.uk$/i.test(location.hostname);

function readState() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!r || !r.v || Date.now() - (r.ts || 0) > MAX_AGE_MS) return null;
    return r.v;
  } catch (e) { return null; }
}
function saveState(v) {
  try { localStorage.setItem(KEY, JSON.stringify({ v, ts: Date.now() })); } catch (e) {}
}
function consented() { return readState() === 'granted'; }
function cameFrom() {
  try {
    if (!document.referrer) return '';
    const r = new URL(document.referrer);
    const bare = (h) => h.toLowerCase().replace(/^www\./, '');
    return bare(r.hostname) === bare(location.hostname) ? r.pathname : bare(r.hostname);
  } catch (e) { return ''; }
}

// Pages viewed in this visit, for visitors who chose "That's ok" only. Kept in this browser tab
// (sessionStorage) and sent with a retailer click, so the Console can show the pages that led to a sale.
const TRAIL_KEY = 'mu_trail';
function trailAdd() {
  if (!consented()) return;
  try {
    let t = JSON.parse(sessionStorage.getItem(TRAIL_KEY) || 'null');
    if (!t || !Array.isArray(t.p)) t = { o: cameFrom(), p: [], n: 0 };
    if (t.p[t.p.length - 1] !== location.pathname) { t.p.push(location.pathname); t.n = (t.n || 0) + 1; }
    if (t.p.length > 12) t.p = t.p.slice(-12);
    sessionStorage.setItem(TRAIL_KEY, JSON.stringify(t));
  } catch (e) {}
}
function trailGet() {
  if (!consented()) return null;
  try {
    const t = JSON.parse(sessionStorage.getItem(TRAIL_KEY) || 'null');
    return t && Array.isArray(t.p) && t.p.length ? t : null;
  } catch (e) { return null; }
}
function trailClear() {
  try { sessionStorage.removeItem(TRAIL_KEY); } catch (e) {}
}

function send(data) {
  if (!COUNT_ON) return;
  try {
    const body = JSON.stringify(data);
    if (navigator.sendBeacon && navigator.sendBeacon(COUNT_URL, new Blob([body], { type: 'text/plain' }))) return;
    fetch(COUNT_URL, { method: 'POST', body, keepalive: true, mode: 'no-cors', headers: { 'Content-Type': 'text/plain' } });
  } catch (e) {}
}

const GRANTED = { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' };
const DENIED = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
let gaLoaded = false;
function loadGA() {
  if (!COUNT_ON) return;
  window['ga-disable-' + MEASUREMENT_ID] = false;
  if (gaLoaded) {
    if (window.gtag) window.gtag('consent', 'update', GRANTED);
    return;
  }
  gaLoaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', GRANTED);
  window.gtag('js', new Date());
  window.gtag('config', MEASUREMENT_ID);
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
  document.head.appendChild(s);
}

function stopGA() {
  window['ga-disable-' + MEASUREMENT_ID] = true;
  if (window.gtag) window.gtag('consent', 'update', DENIED);
  const host = location.hostname;
  const domains = ['', host, host.replace(/^www\./, '')];
  document.cookie.split(';').forEach((c) => {
    const name = c.split('=')[0].trim();
    if (!/^_ga/.test(name)) return;
    domains.forEach((d) => {
      document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=.' + d : '');
    });
  });
}

// Buy buttons point at go.mattressunboxed.co.uk/r/<code>, which sends shoppers on to the retailer
// and turns bots away. <code> is the retailer's affiliate link in base64url; unwrapGo reads it back.
function unwrapGo(href) {
  try {
    const u = new URL(href, location.href);
    if (!/^go\.mattressunboxed\.co\.uk$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/^\/r\/([A-Za-z0-9_-]+)/);
    if (!m) return null;
    let b = m[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    return decodeURIComponent(escape(atob(b)));
  } catch (e) { return null; }
}

function tagAwin(a, ref) {
  try {
    const inner = unwrapGo(a.href);
    if (inner !== null) {
      if (!/awin1\.com/i.test(inner)) return;
      if (!a.hasAttribute('data-mu-href')) a.setAttribute('data-mu-href', a.getAttribute('href') || '');
      const g = new URL(a.href, location.href);
      g.searchParams.set('c', consented() ? '1' : '0');
      if (ref) g.searchParams.set('r', ref);
      a.href = g.toString();
      return;
    }
    if (!/awin1\.com/i.test(a.href)) return;
    if (!a.hasAttribute('data-mu-href')) a.setAttribute('data-mu-href', a.getAttribute('href') || '');
    const u = new URL(a.href, location.href);
    const ued = u.searchParams.get('ued');
    u.searchParams.delete('ued');
    u.searchParams.set('cons', consented() ? '1' : '0');
    if (ref) u.searchParams.set('clickref', ref);
    if (ued !== null) u.searchParams.set('ued', ued);
    a.href = u.toString();
  } catch (e) {}
}
function rewriteAllAwin() {
  if (readState() === null) return;
  document.querySelectorAll('a[href*="awin1.com"], a[href*="go.mattressunboxed.co.uk/r/"]').forEach((a) => tagAwin(a, null));
}

let bar = null;
let returnFocusTo = null;
function onKey(e) { if (e.key === 'Escape') hideBar(); }
function hideBar() {
  if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
  bar = null;
  document.removeEventListener('keydown', onKey);
  if (returnFocusTo && returnFocusTo.focus) returnFocusTo.focus();
  returnFocusTo = null;
}
function choose(v) {
  const was = readState();
  saveState(v);
  hideBar();
  if (v === 'granted') { loadGA(); trailAdd(); }
  else { trailClear(); if (was === 'granted') stopGA(); }
  rewriteAllAwin();
  if (was !== v) send({ t: 'consent', v, f: was === null ? 1 : 0, p: location.pathname, o: cameFrom() });
}
function showBar(fromEl) {
  if (bar) return;
  const tpl = document.getElementById('mu-consent-tpl');
  if (!tpl) return;
  const current = readState();
  const reopened = current !== null;
  returnFocusTo = fromEl || null;
  bar = tpl.content.firstElementChild.cloneNode(true);
  if (reopened) {
    bar.classList.add('is-reopened');
    bar.querySelector('.mu-c-close').hidden = false;
    const status = bar.querySelector('.mu-c-status');
    status.querySelector('span').textContent = current === 'granted' ? 'analytics cookies allowed.' : 'essential cookies only.';
    status.hidden = false;
  }
  document.body.appendChild(bar);
  bar.querySelector('.mu-c-accept').addEventListener('click', () => choose('granted'));
  bar.querySelector('.mu-c-decline').addEventListener('click', () => choose('denied'));
  if (reopened) {
    const closeBtn = bar.querySelector('.mu-c-close');
    closeBtn.addEventListener('click', hideBar);
    document.addEventListener('keydown', onKey);
    closeBtn.focus();
  }
}

const AFF_RX = /awin1\.com|tradedoubler\.com|ikhnaie\.link|webgains|adtraction|to\.evesleep\.co\.uk|aor6\.net|cpd3\.net|sjv\.io|pxf\.io|linksynergy\.com|amzn\.to|tidd\.ly|affiliatefuture|[?&]as=2108387595(&|$)/i;
function networkOf(host) {
  if (/awin1\.com$/.test(host)) return 'awin';
  if (/tradedoubler\.com$/.test(host)) return 'tradedoubler';
  if (/ikhnaie\.link$|webgains/.test(host)) return 'webgains';
  if (/adtraction|^to\.evesleep\.co\.uk$/.test(host)) return 'adtraction';
  if (/(aor6|cpd3|7eer|evyy|ojrq)\.net$|(sjv|pxf)\.io$/.test(host)) return 'impact';
  if (/amzn\.to$|amazon\./.test(host)) return 'amazon';
  if (/linksynergy\.com$/.test(host)) return 'rakuten';
  return 'other';
}
function hostOf(v) {
  try { return new URL(v).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return null; }
}
function destOf(u) {
  const keys = ['ued', 'url', 'u', 'wgtarget', 'murl'];
  for (const k of keys) {
    const v = u.searchParams.get(k);
    const h = v && hostOf(v);
    if (h) return h;
  }
  const m = u.href.match(/url\((https?[^)]+)\)/i);
  if (m) { try { const h2 = hostOf(decodeURIComponent(m[1])); if (h2) return h2; } catch (e) {} }
  if (/awin1\.com$/i.test(u.hostname)) return null;
  return u.hostname.toLowerCase().replace(/^www\./, '');
}
function newRef() {
  return (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).slice(-12);
}
function handleLink(a) {
  const href = a.getAttribute('href') || '';
  const inner = unwrapGo(a.href);
  if (!(AFF_RX.test(inner || href) || /\bsponsored\b/i.test(a.rel || ''))) { tagAwin(a, null); return; }
  let u;
  try { u = new URL(inner || a.href, location.href); } catch (err) { return; }
  const host = u.hostname.toLowerCase();
  let net = networkOf(host);
  if (net === 'other' && u.pathname === '/t/t' && u.searchParams.get('as') === '2108387595') net = 'adtraction';
  const ref = net === 'awin' ? newRef() : null;
  if (net === 'awin') tagAwin(a, ref);
  const state = readState();
  const mid = net === 'awin' ? u.searchParams.get('awinmid') || u.searchParams.get('m') || u.searchParams.get('mid') || u.searchParams.get('v') : null;
  const dest = destOf(u);
  const msg = {
    t: 'click', n: net,
    m: mid,
    d: dest,
    r: a.getAttribute('data-retailer') || null,
    x: a.getAttribute('data-mattress') || null,
    p: location.pathname,
    c: state || 'none',
    k: ref,
    o: cameFrom(),
    l: (inner || a.getAttribute('data-mu-href') || href).slice(0, 1000),
  };
  const trail = state === 'granted' ? trailGet() : null;
  if (trail) msg.j = trail;
  while (msg.j && msg.j.p.length > 1 && JSON.stringify(msg).length > 1900) msg.j.p.shift();
  if (JSON.stringify(msg).length > 1900) { delete msg.j; msg.l = null; }
  send(msg);
  if (window.gtag && state === 'granted') {
    window.gtag('event', 'affiliate_click', {
      link_domain: host,
      network: net,
      merchant_id: mid || undefined,
      retailer_site: dest || undefined,
      retailer: a.getAttribute('data-retailer') || undefined,
      mattress: a.getAttribute('data-mattress') || undefined,
    });
  }
}

export function initConsent() {
  document.addEventListener('click', (e) => {
    const prefLink = e.target && e.target.closest && e.target.closest('[data-mu-cookies]');
    if (prefLink) { e.preventDefault(); showBar(prefLink); return; }
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (a) handleLink(a);
  }, true);
  document.addEventListener('auxclick', (e) => {
    if (e.button !== 1) return;
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (a) handleLink(a);
  }, true);

  const s = readState();
  if (s === 'granted') { loadGA(); trailAdd(); }
  if (s === null) showBar();
  rewriteAllAwin();
}
