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
  return (html ?? '').replace(/‍/g, '').replace(/<p>\s*<\/p>/g, '').trim();
}

/** "£1,299" from a number of pounds (pence kept when there are any). */
export function gbp(n: number | null | undefined): string {
  if (n == null) return '';
  const pence = Math.round(n * 100) % 100 !== 0;
  return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: pence ? 2 : 0, maximumFractionDigits: 2 });
}
