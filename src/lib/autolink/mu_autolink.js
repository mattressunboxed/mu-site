// @ts-nocheck
// Copied unchanged from the Supabase edge function mu-autolink (mu_autolink.js v1.2), so the new site adds
// exactly the links the nightly job adds to Webflow. Keep the two copies the same: when the edge function
// changes, copy its mu_autolink.js here again.

// mu_autolink.mjs v1.2 (3 Nov 2026)
// Adds internal links to generated mattress (model) and size (variant) copy from the Supabase link_map table.
// No dependencies: runs in Node 18 and in Cloudflare Workers, so the content pipeline can use the same file
// when it writes copy, and apply_links.mjs uses it for pages that already exist.
//
// Rules:
//   - One link per target page per mattress or size page, across all its rich text fields.
//   - Never a target the page already links to, and never the page itself.
//   - At most one link per paragraph or list item, and at most MAX_LINKS per page (highest priority first).
//     Links already on the page to any link_map target count towards both, so running it again on the same page
//     never adds more (safe to run on every change).
//   - Never inside an existing link, bold text (Best for / layer labels), headings (FAQ questions), italics
//     (source lines), table cells or code.
//   - Never inside the page's own mattress name, so "Cotbed" in "Lullaby Breathable Cotbed Mattress" is left alone.
//   - Whole words only: "pocket spring" never matches inside "pocket-springy", and "non-memory foam" never matches.
//   - "all-natural mattress" links as one anchor ("all-" is taken with it).
//   - case_sensitive rows only match exactly as written (lower case "hybrid", so "Simba Hybrid" never matches).
//   - skip_before_capital rows don't match when the next word is capitalised ("Extra-soft Advance e-Fibre").
//   - Size phrases don't match after EU, Grand, Long or Emperor ("EU King size", "Grand Super King").
//   - A capitalised phrase straight after another capitalised word is part of a name, so it never matches
//     ("Countess Pillow Top Firm", "Bamboo Air Memory Foam", "Cool Gel Foam"). "the UK King" still matches.

export const MAX_LINKS = { model: 5, variant: 3 };

const SKIP_TAGS = new Set(['a', 'strong', 'b', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'em', 'i', 'code', 'pre',
  'button', 'script', 'style', 'td', 'th', 'figcaption', 'sup', 'sub', 'label']);
const BLOCK_TAGS = new Set(['p', 'li', 'blockquote', 'div', 'figure', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const VOID_TAGS = new Set(['br', 'img', 'hr', 'input', 'meta', 'link', 'wbr', 'source', 'col', 'area', 'embed']);
const SPACE = '(?:\\s|&nbsp;|\\u00a0)+';
const SIZE_BLOCKERS = /\b(eu|grand|long|emperor)(?:\s|&nbsp;| )+$/i;

// True when the match is Title Case and the word before it is capitalised too, i.e. it sits inside a name.
function inName(core, before) {
  const words = norm(core).split(' ').filter((w) => w.toUpperCase() !== w);   // ignore all-caps words like UK
  if (!words.length || !words.every((w) => /^[A-Z]/.test(w))) return false;
  const prev = /([A-Za-z][\w'’&-]*)(?:\s|&nbsp;| )+$/.exec(before);
  return !!prev && /^[A-Z]/.test(prev[1]);
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => s.replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ').trim();

export function normPath(href) {
  if (!href) return '';
  let p = String(href).trim();
  p = p.replace(/^https?:\/\/(www\.)?mattressunboxed\.co\.uk/i, '');
  if (/^[a-z]+:/i.test(p)) return '';           // external, mailto etc.
  p = p.split(/[?#]/)[0].replace(/\/+$/, '');
  return p.toLowerCase();
}

// rows: link_map rows (target_path, target_kind, phrases[], case_sensitive, skip_before_capital, page_types[], priority, active)
export function buildMatcher(rows) {
  const entries = [];
  for (const r of rows) {
    if (r.active === false) continue;
    for (const ph of r.phrases || []) {
      if (!ph || !ph.trim()) continue;
      entries.push({
        path: normPath(r.target_path), kind: r.target_kind, phrase: ph.trim(), cs: !!r.case_sensitive,
        skipCap: !!r.skip_before_capital, priority: r.priority ?? 50, pageTypes: r.page_types || ['model', 'variant'],
      });
    }
  }
  // Longest phrase first, so at any position the longest phrase wins ("gel memory foam" before "memory foam").
  entries.sort((a, b) => b.phrase.length - a.phrase.length);
  const alts = entries.map((e) => `(${e.phrase.split(/\s+/).map(esc).join(SPACE)})`);
  const source = `(?<![\\w-])(all-)?(?:${alts.join('|')})(?![\\w-])`;
  return { entries, source, targets: new Set(entries.map((e) => e.path)) };
}

function tokenize(html) {
  return String(html || '').split(/(<[^>]*>)/).filter((t) => t !== '');
}

function tagInfo(tok) {
  const m = /^<\s*(\/)?\s*([a-zA-Z][\w-]*)/.exec(tok);
  if (!m) return null;
  return { close: !!m[1], name: m[2].toLowerCase(), selfClose: /\/\s*>$/.test(tok) };
}

function hrefsIn(html) {
  const out = new Set();
  const re = /<a\b[^>]*\bhref\s*=\s*("([^"]*)"|'([^']*)')/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const p = normPath(m[2] ?? m[3]);
    if (p) out.add(p);
  }
  return out;
}

// Spans of a text node covered by the page's own names, which must never be linked inside.
function nameSpans(text, names) {
  const spans = [];
  const plain = text;
  for (const n of names) {
    if (!n || n.length < 3) continue;
    const re = new RegExp(n.trim().split(/\s+/).map(esc).join(SPACE), 'gi');
    let m;
    while ((m = re.exec(plain))) { spans.push([m.index, m.index + m[0].length]); if (!m[0]) re.lastIndex++; }
  }
  return spans;
}

/**
 * fields: [{ key, html }] in page order.
 * ctx: { pageType: 'model' | 'variant', selfPath, names: [model name, short name, ...] }
 * returns { changed: { key: newHtml }, links: [{ field, text, path, phrase, context }] }
 */
export function autolinkPage(fields, ctx, matcher, opts = {}) {
  const pageType = ctx.pageType || 'model';
  const cap = opts.maxLinks ?? MAX_LINKS[pageType] ?? 3;
  const selfPath = normPath(ctx.selfPath || '');
  const names = (ctx.names || []).filter(Boolean).flatMap((n) => [n, n.replace(/\s+mattress$/i, '')]);

  const already = new Set();
  for (const f of fields) for (const h of hrefsIn(f.html)) already.add(h);
  if (selfPath) already.add(selfPath);

  const parsed = fields.map((f) => ({ key: f.key, tokens: tokenize(f.html) }));
  const candidates = [];
  const linkedBlocks = new Set();   // blocks that already hold a link to a link_map target
  let existingMapLinks = 0;
  let blockSeq = 0;

  for (const pf of parsed) {
    const stack = [];        // { name, block }
    let skip = 0;
    for (let ti = 0; ti < pf.tokens.length; ti++) {
      const tok = pf.tokens[ti];
      if (tok[0] === '<') {
        const t = tagInfo(tok);
        if (!t) continue;
        if (t.close) {
          const idx = stack.map((s) => s.name).lastIndexOf(t.name);
          if (idx !== -1) {
            for (const s of stack.splice(idx)) if (SKIP_TAGS.has(s.name)) skip--;
          }
        } else if (!t.selfClose && !VOID_TAGS.has(t.name)) {
          if (t.name === 'a') {
            const hm = /\bhref\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tok);
            if (hm && matcher.targets && matcher.targets.has(normPath(hm[2] ?? hm[3]))) {
              existingMapLinks++;
              let blk = null;
              for (let s = stack.length - 1; s >= 0; s--) if (stack[s].block) { blk = stack[s].block; break; }
              linkedBlocks.add(blk === null ? `${pf.key}:root` : blk);
            }
          }
          const entry = { name: t.name, block: BLOCK_TAGS.has(t.name) ? ++blockSeq : null };
          stack.push(entry);
          if (SKIP_TAGS.has(t.name)) skip++;
        }
        continue;
      }
      if (skip > 0) continue;
      let block = null;
      for (let s = stack.length - 1; s >= 0; s--) if (stack[s].block) { block = stack[s].block; break; }
      if (block === null) block = `${pf.key}:root`;

      const text = tok;
      const own = nameSpans(text, names);
      const re = new RegExp(matcher.source, 'gi');
      let m;
      while ((m = re.exec(text))) {
        const gi = m.slice(2).findIndex((g) => g !== undefined);
        if (gi === -1) continue;
        const e = matcher.entries[gi];
        if (!e.pageTypes.includes(pageType)) continue;
        const core = m[gi + 2];
        if (e.cs && norm(core) !== e.phrase) continue;
        const start = m.index, end = m.index + m[0].length;
        const after = text.slice(end), before = text.slice(0, start);
        if (e.skipCap && /^(?:\s|&nbsp;| )+[A-Z]/.test(after)) continue;
        if (e.kind === 'size' && SIZE_BLOCKERS.test(before)) continue;
        if (own.some(([a, b]) => start < b && end > a)) continue;
        if (inName(core, before)) continue;
        candidates.push({ field: pf.key, ti, start, end, text: m[0], path: e.path, phrase: e.phrase,
          priority: e.priority, block, order: candidates.length });
      }
    }
  }

  // Greedy in page order: first mention of each target, one new link per block, skip targets already linked.
  const usedTargets = new Set(), usedBlocks = new Set(linkedBlocks), picked = [];
  for (const c of candidates) {
    if (already.has(c.path) || usedTargets.has(c.path) || usedBlocks.has(c.block)) continue;
    usedTargets.add(c.path); usedBlocks.add(c.block); picked.push(c);
  }
  const room = Math.max(0, cap - existingMapLinks);
  const chosen = picked.sort((a, b) => b.priority - a.priority || a.order - b.order).slice(0, room)
    .sort((a, b) => a.order - b.order);

  const changed = {}, links = [];
  for (const pf of parsed) {
    const mine = chosen.filter((c) => c.field === pf.key);
    if (!mine.length) continue;
    const byToken = new Map();
    for (const c of mine) { if (!byToken.has(c.ti)) byToken.set(c.ti, []); byToken.get(c.ti).push(c); }
    for (const [ti, list] of byToken) {
      let t = pf.tokens[ti];
      for (const c of list.sort((a, b) => b.start - a.start)) {
        t = t.slice(0, c.start) + `<a href="${c.path}">${c.text}</a>` + t.slice(c.end);
      }
      pf.tokens[ti] = t;
    }
    changed[pf.key] = pf.tokens.join('');
    for (const c of mine) {
      const src = fields.find((f) => f.key === c.field).html;
      const plain = norm(tokenize(src).map((x) => (x[0] === '<' ? ' ' : x)).join(''));
      const at = plain.toLowerCase().indexOf(norm(c.text).toLowerCase());
      const context = at === -1 ? '' : plain.slice(Math.max(0, at - 70), at + c.text.length + 70);
      links.push({ field: c.field, text: norm(c.text), path: c.path, phrase: c.phrase, context });
    }
  }
  return { changed, links };
}
