// Site search. Ported from the mu-search Worker's browser client (widgets/search.js) with the same
// index, scoring, limits, copy, links and analytics events. Changes for the new site: the index is
// read from this origin (/api/search-index), rows are always built (no Webflow templates), and the
// Webflow pop-out and hero handling are gone (the nav search sits in the bar; mobile uses the menu).
// Markup contract: data-mu-search="root" wraps one search, with "input" and "panel" inside.

const ATTR = 'data-mu-search';
const FIELD = 'data-mu-search-field';
const MIN_CHARS = 2;
const LIMITS = { m: 5, b: 2, g: 2 };
const STOP = { mattress: 1, mattresses: 1, the: 1, a: 1, for: 1, with: 1, and: 1, best: 1 };
const POPULAR = [
  ['King size mattresses', '/mattress-sizes/uk-king'],
  ['Memory foam mattresses', '/mattress-type/memory-foam'],
  ['Hybrid mattresses', '/mattress-type/hybrid'],
  ['Pocket spring mattresses', '/mattress-type/pocket-spring'],
  ['Firm mattresses', '/firmness/firm'],
];
const COPY = {
  popular: 'Popular searches',
  m: 'Mattresses',
  b: 'Brands',
  g: 'Guides',
  loading: 'Loading results…',
  failed: 'Search is unavailable right now. Press Enter to search the whole site.',
  none: 'No matches for “{q}”',
  noneHelp: 'Not sure what to search for? Take the mattress quiz',
  all: 'See all results for “{q}”',
  count: '{n} mattresses',
  one: '1 mattress',
  from: 'from ',
  size: '{s} ',
};

const state = { index: null, promise: null, failed: false };

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
function split(s) {
  const n = norm(s);
  return n ? n.split(' ') : [];
}

function dist(a, b, max) {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let prev2 = null, prev = [], cur;
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur = [i];
    let rowMin = i;
    for (let j = 1; j <= lb; j++) {
      const cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[lb];
}

function tokenScore(t, words) {
  let best = 0;
  const max = t.length >= 6 ? 2 : t.length >= 4 ? 1 : 0;
  for (const w of words) {
    if (w === t) return 4;
    if (w.indexOf(t) === 0) { best = Math.max(best, 3); continue; }
    if (t.length >= 4 && w.indexOf(t) > 0) { best = Math.max(best, 2); continue; }
    if (max && best < 1) {
      const m = max === 2 && w.slice(0, 2) !== t.slice(0, 2) ? 1 : max;
      if (dist(t, w, m) <= m || (w.length > t.length && dist(t, w.slice(0, t.length), m) <= m)) best = 1;
    }
  }
  return best;
}

function scoreRecord(tokens, primary, secondary) {
  let total = 0;
  for (const t of tokens) {
    let s = tokenScore(t, primary);
    if (!s && secondary) s = tokenScore(t, secondary) * 0.5;
    if (!s) return 0;
    total += s;
  }
  if (primary.length && primary[0].indexOf(tokens[0]) === 0) total += 2;
  return total;
}

function prepare(raw) {
  const sizes = raw.sizes || [];
  const models = (raw.m || []).map((r) => {
    const prices = {};
    const p = r[8] || [];
    for (let i = 0; i + 1 < p.length; i += 2) prices[sizes[p[i]][0]] = p[i + 1];
    return {
      name: r[0], slug: r[1], brand: r[2], brandSlug: r[3], type: r[4], firmness: r[5], from: r[6], img: r[7],
      prices, boost: r[9] || 0,
      primary: split(r[0] + ' ' + r[2]), secondary: split((r[4] || '') + ' ' + (r[5] || '')),
    };
  });
  const brands = (raw.b || []).map((r) => ({ name: r[0], slug: r[1], count: r[2], primary: split(r[0]) }));
  const guides = (raw.g || []).map((r) => ({ name: r[0], url: r[1], primary: split(r[0]), secondary: split(r[2]) }));
  const sizeNames = {};
  sizes.forEach((s) => { sizeNames[s[0]] = s[1]; });
  return { models, brands, guides, sizeNames };
}

function load() {
  if (state.index) return Promise.resolve(state.index);
  if (state.promise) return state.promise;
  state.promise = fetch('/api/search-index', { headers: { Accept: 'application/json' } })
    .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
    .then((raw) => { state.index = prepare(raw); state.failed = false; return state.index; })
    .catch((e) => { state.failed = true; state.promise = null; throw e; });
  return state.promise;
}

function search(ix, q, size) {
  let tokens = split(q);
  const kept = tokens.filter((t) => !STOP[t]);
  if (kept.length) tokens = kept;
  if (!tokens.length) return { m: [], b: [], g: [], tokens: [] };
  function rank(list, extra) {
    const out = [];
    for (const r of list) {
      if (extra && !extra(r)) continue;
      const s = scoreRecord(tokens, r.primary, r.secondary);
      if (s > 0) out.push({ r, s: s + (r.boost || 0) });
    }
    out.sort((a, b) => b.s - a.s || a.r.name.length - b.r.name.length);
    return out;
  }
  const m = rank(ix.models, size ? (r) => r.prices[size] != null : null).slice(0, LIMITS.m).map((x) => x.r);
  const b = rank(ix.brands).slice(0, LIMITS.b).map((x) => x.r);
  const g = rank(ix.guides).slice(0, LIMITS.g).map((x) => x.r);
  return { m, b, g, tokens };
}

function money(n) {
  const v = Number(n);
  if (!isFinite(v)) return '';
  return '£' + (v % 1 === 0 ? v.toLocaleString('en-GB') : v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}
function fill(str, map) { return str.replace(/\{(\w+)\}/g, (_, k) => (map[k] == null ? '' : map[k])); }
function track(ev, p) { try { if (window.gtag) window.gtag('event', ev, p); } catch (e) {} }
function one(root, role) { return root.querySelector('[' + ATTR + '="' + role + '"]'); }

function highlight(el, text, tokens) {
  el.textContent = '';
  String(text).split(/(\s+)/).forEach((part) => {
    if (!part) return;
    const n = norm(part);
    const hit = n && tokens.some((t) => n.indexOf(t) === 0);
    if (hit) { const b = document.createElement('strong'); b.textContent = part; el.appendChild(b); }
    else el.appendChild(document.createTextNode(part));
  });
}

function setField(row, name, value, tokens) {
  row.querySelectorAll('[' + FIELD + '="' + name + '"]').forEach((el) => {
    if (name === 'img') {
      if (value) {
        el.referrerPolicy = 'no-referrer';
        el.loading = 'lazy';
        el.alt = '';
        el.style.visibility = '';
        el.onerror = function () { this.style.visibility = 'hidden'; };
        el.src = value;
        el.hidden = false;
      } else el.hidden = true;
      return;
    }
    if (value == null || value === '') { el.textContent = ''; el.hidden = true; return; }
    el.hidden = false;
    if (tokens && name === 'name') highlight(el, value, tokens);
    else el.textContent = value;
  });
}

function makeRow(ctx, kind, data) {
  const linked = kind !== 'heading' && kind !== 'message';
  const row = document.createElement(linked ? 'a' : 'div');
  row.className = 'mu-search-' + kind;
  ['img', 'name', 'meta', 'price', 'label'].forEach((f) => {
    if (kind === 'model' || (f !== 'img' && f !== 'price')) {
      const el = document.createElement(f === 'img' ? 'img' : 'span');
      el.setAttribute(FIELD, f);
      el.className = 'mu-search-' + f;
      row.appendChild(el);
    }
  });
  const fields = data.fields || {};
  Object.keys(fields).forEach((k) => setField(row, k, fields[k], data.tokens));
  row.querySelectorAll('[' + FIELD + ']').forEach((el) => {
    const f = el.getAttribute(FIELD);
    if (!(f in fields) && f !== 'img') el.hidden = true;
    if (f === 'img' && !fields.img) el.hidden = true;
  });
  if (data.href) {
    row.setAttribute('href', data.href);
    row.setAttribute('role', 'option');
    row.setAttribute('tabindex', '-1');
    row.id = ctx.id + '-opt-' + ctx.options.length;
    row.setAttribute('data-kind', kind);
    ctx.options.push(row);
  } else {
    row.setAttribute('role', 'presentation');
  }
  ctx.panel.appendChild(row);
  return row;
}

function setActive(ctx, i) {
  ctx.options.forEach((o, n) => {
    const on = n === i;
    o.classList.toggle('is-active', on);
    o.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  ctx.active = i;
  if (i >= 0 && ctx.options[i]) {
    ctx.input.setAttribute('aria-activedescendant', ctx.options[i].id);
    ctx.options[i].scrollIntoView({ block: 'nearest' });
  } else ctx.input.removeAttribute('aria-activedescendant');
}

function open(ctx, yes) {
  ctx.panel.hidden = !yes;
  ctx.input.setAttribute('aria-expanded', yes ? 'true' : 'false');
  ctx.root.classList.toggle('is-open', !!yes);
  if (!yes) setActive(ctx, -1);
}

function clear(ctx) { ctx.panel.textContent = ''; ctx.options = []; ctx.active = -1; }

function render(ctx) {
  const q = ctx.input.value.trim();
  clear(ctx);
  if (q.length < MIN_CHARS) {
    makeRow(ctx, 'heading', { fields: { label: COPY.popular } });
    POPULAR.forEach((p) => makeRow(ctx, 'guide', { href: p[1], fields: { name: p[0] } }));
    open(ctx, true);
    return;
  }
  if (!state.index) {
    makeRow(ctx, 'message', { fields: { label: state.failed ? COPY.failed : COPY.loading } });
    open(ctx, true);
    if (!state.failed) load().then(() => { if (ctx.input.value.trim() === q) render(ctx); }, () => render(ctx));
    return;
  }
  const res = search(state.index, q, '');
  if (res.m.length) {
    makeRow(ctx, 'heading', { fields: { label: COPY.m } });
    res.m.forEach((r) => {
      const meta = [r.brand, r.type, r.firmness].filter(Boolean).join(' · ');
      makeRow(ctx, 'model', {
        href: '/mattress/' + r.slug,
        tokens: res.tokens,
        fields: { img: r.img, name: r.name, meta, price: r.from != null ? COPY.from + money(r.from) : '' },
      });
    });
  }
  if (res.b.length) {
    makeRow(ctx, 'heading', { fields: { label: COPY.b } });
    res.b.forEach((r) => {
      makeRow(ctx, 'brand', { href: '/brands/' + r.slug, tokens: res.tokens, fields: { name: r.name, meta: r.count === 1 ? COPY.one : fill(COPY.count, { n: r.count }) } });
    });
  }
  if (res.g.length) {
    makeRow(ctx, 'heading', { fields: { label: COPY.g } });
    res.g.forEach((r) => makeRow(ctx, 'guide', { href: r.url, tokens: res.tokens, fields: { name: r.name } }));
  }
  if (!(res.m.length + res.b.length + res.g.length)) {
    makeRow(ctx, 'message', { fields: { label: fill(COPY.none, { q }) } });
    makeRow(ctx, 'guide', { href: '/mattress-quiz', fields: { name: COPY.noneHelp } });
    clearTimeout(ctx.noneTimer);
    ctx.noneTimer = setTimeout(() => { if (ctx.input.value.trim() === q) track('search_no_results', { search_term: q }); }, 1500);
  } else {
    makeRow(ctx, 'footer', { href: searchUrl(q), fields: { label: fill(COPY.all, { q }) } });
  }
  open(ctx, true);
}

// /mattresses has its own canonical, so these URLs are never indexed. Never link to them from the site.
function searchUrl(q) { return '/mattresses?q=' + encodeURIComponent(q); }

function go(href) { if (href) window.location.href = href; }

function submit(ctx) {
  const q = ctx.input.value.trim();
  if (ctx.active >= 0 && ctx.options[ctx.active]) {
    const o = ctx.options[ctx.active];
    track('search_select', { search_term: q, kind: o.getAttribute('data-kind') });
    return go(o.getAttribute('href'));
  }
  if (q) { track('search', { search_term: q }); return go(searchUrl(q)); }
  ctx.input.focus();
}

function init(root) {
  if (root.__muSearch) return;
  const input = one(root, 'input');
  const panel = one(root, 'panel');
  if (!input || !panel) return;
  root.__muSearch = true;
  const ctx = { root, input, panel, options: [], active: -1, id: panel.id || 'mu-search-' + Math.random().toString(36).slice(2, 8) };
  if (!panel.id) panel.id = ctx.id;
  panel.hidden = true;
  panel.setAttribute('role', 'listbox');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', ctx.id);
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('spellcheck', 'false');

  let raf = 0;
  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(ctx)); };

  input.addEventListener('focus', () => { load().catch(() => {}); schedule(); });
  input.addEventListener('input', schedule);
  input.addEventListener('keydown', (e) => {
    const n = ctx.options.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (panel.hidden) render(ctx); setActive(ctx, n ? (ctx.active + 1) % n : -1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(ctx, n ? (ctx.active <= 0 ? n - 1 : ctx.active - 1) : -1); }
    else if (e.key === 'Enter') { e.preventDefault(); submit(ctx); }
    else if (e.key === 'Escape') { if (!panel.hidden) { e.preventDefault(); e.stopPropagation(); open(ctx, false); } }
    else if (e.key === 'Tab') open(ctx, false);
  });
  const form = input.closest('form');
  if (form) form.addEventListener('submit', (e) => { e.preventDefault(); submit(ctx); });
  panel.addEventListener('mousemove', (e) => {
    const o = e.target.closest ? e.target.closest('[role="option"]') : null;
    if (o) { const i = ctx.options.indexOf(o); if (i !== ctx.active) setActive(ctx, i); }
  });
  panel.addEventListener('mousedown', (e) => e.preventDefault());
  panel.addEventListener('click', (e) => {
    const o = e.target.closest ? e.target.closest('[role="option"]') : null;
    if (o) track('search_select', { search_term: input.value.trim(), kind: o.getAttribute('data-kind') });
  });
  document.addEventListener('mousedown', (e) => { if (!root.contains(e.target)) open(ctx, false); });
  document.addEventListener('focusin', (e) => { if (!root.contains(e.target)) open(ctx, false); });
}

export function initSearch() {
  document.querySelectorAll('[' + ATTR + '="root"]').forEach(init);
}
