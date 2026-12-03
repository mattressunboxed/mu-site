// Small text helpers shared by templates.

/** Plain text from a block of HTML (for meta descriptions and schema). */
export function plainText(html: string | null | undefined): string {
  return (html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Rich text from the CMS: Webflow's zero-width joiners and empty paragraphs removed. */
export function cleanHtml(html: string | null | undefined): string {
  // Empty id="" attributes (left by Webflow's editor) are invalid and read as duplicate IDs.
  return (html ?? '').replace(/‍/g, '').replace(/<p>\s*<\/p>/g, '').replace(/\s+id=""/g, '').trim();
}

/** "£1,299" from a number of pounds (pence kept when there are any). */
export function gbp(n: number | null | undefined): string {
  if (n == null) return '';
  const pence = Math.round(n * 100) % 100 !== 0;
  return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: pence ? 2 : 0, maximumFractionDigits: 2 });
}

/** "16 November 2026" (the site date style) from an ISO timestamp, in UK time. */
export function ukDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A CMS field that may be rich text or plain text: rich text is cleaned, plain text is escaped
 * and split into paragraphs on blank lines. */
export function richOrText(value: string | null | undefined): string {
  const s = (value ?? '').trim();
  if (!s) return '';
  if (s.startsWith('<')) return cleanHtml(s);
  return s.split(/\n\s*\n/).map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
}

/** Article rich text: cleaned, empty id attributes dropped, and every H2 given an id so sections can be linked to. */
export function articleHtml(html: string | null | undefined): string {
  const used = new Set<string>();
  return cleanHtml(html)
    // Callouts in the copy (research findings) are notes, not page landmarks.
    .replace(/<aside(?![^>]*\brole=)/g, '<aside role="note"')
    .replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/g, (m, attrs = '', inner: string) => {
      if (/\sid="/.test(attrs)) return m;
      let id = plainText(inner).toLowerCase().replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';
      for (let n = 2; used.has(id); n++) id = `${id.replace(/-\d+$/, '')}-${n}`;
      used.add(id);
      return `<h2${attrs} id="${id}">${inner}</h2>`;
    });
}
