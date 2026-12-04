// Accessibility check on one page of every template, at desktop and phone width: axe-core (WCAG 2.2 AA and
// best practice) plus one H1, no skipped heading levels, no duplicate IDs and no images without alt text.
// Usage: node tests/a11y.mjs http://localhost:4329   (needs playwright and axe-core installed)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const base = process.argv[2] || 'http://localhost:4329';
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const PAGES = ['/', '/mattresses', '/mattress/simba-hybrid-mattress', '/mattresses/rem-fit-natural-lux-hybrid-mattress-uk-double',
  '/brands', '/brands/simba', '/retailers/dreams', '/firmness/medium-firm', '/mattress-type/hybrid', '/sleeping-positions/side-sleeping',
  '/mattress-sizes', '/mattress-sizes/uk-king', '/articles', '/articles/best-mattress-for-back-pain-uk', '/authors/richard-plumridge',
  '/categories/buying-guides', '/tags/back-pain', '/glossary', '/glossary/pressure-relief', '/comparisons', '/comparisons/mattress-comparisons',
  '/comparisons/mattress-comparisons/simba-vs-tempur-mattress-review', '/comparisons/compare'];

// In CI this uses the Google Chrome already installed on GitHub's machines (A11Y_CHANNEL=chrome), so
// nothing is downloaded; locally it uses Playwright's own Chromium.
const browser = await chromium.launch(process.env.A11Y_CHANNEL ? { channel: process.env.A11Y_CHANNEL } : {});
let failed = 0;
for (const path of PAGES) {
  for (const [w, h, label] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const res = await page.goto(base + path, { waitUntil: 'load' });
    if (!res || res.status() !== 200) { console.log(`FAIL ${path} (${label}) returned ${res?.status()}`); failed++; await page.close(); continue; }
    await page.addScriptTag({ content: AXE });
    const r = await page.evaluate(async () => {
      const out = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
      const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter((e) => e.getClientRects().length || e.classList.contains('visually-hidden')).map((e) => +e.tagName[1]);
      const skips = []; for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) skips.push(`h${hs[i - 1]} to h${hs[i]}`);
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
      return {
        issues: out.violations.map((v) => `${v.impact} ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target?.[0] ?? ''}`),
        h1: document.querySelectorAll('h1').length,
        skips: [...new Set(skips)],
        dupIds: [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))],
        noAlt: document.querySelectorAll('img:not([alt])').length,
      };
    });
    const problems = [...r.issues, ...(r.h1 === 1 ? [] : [`${r.h1} H1s`]), ...r.skips.map((s) => `heading skips ${s}`),
      ...r.dupIds.map((d) => `duplicate id "${d}"`), ...(r.noAlt ? [`${r.noAlt} images without alt`] : [])];
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${path} (${label})`);
    for (const p of problems) console.log(`     ${p}`);
    if (problems.length) failed++;
    await page.close();
  }
}
await browser.close();
console.log(failed ? `${failed} page checks failed` : 'all accessibility checks passed');
process.exit(failed ? 1 : 0);
