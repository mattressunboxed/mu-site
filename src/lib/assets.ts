// Webflow-hosted files were copied to R2 under tidy names (scripts/images/copy-webflow.mjs):
// https://images.mattressunboxed.co.uk/assets/<name>. The matching table is
// data/images/asset-map.csv (and Supabase site_assets); src/generated/asset-map.json is the same
// table keyed by the Webflow path. Supabase still holds the Webflow addresses (the live site uses
// them until the switch), so the new site swaps them for the copies as it renders.
import map from '../generated/asset-map.json';

const NAMES = map as Record<string, string>;
const WEBFLOW = /https:\/\/(?:cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com|assets\.website-files\.com|global-uploads\.webflow\.com|assets-global\.website-files\.com)(\/[^"'`\s)<>]+)/g;
const ASSETS = 'https://images.mattressunboxed.co.uk/assets/';

function swap(match: string, path: string): string {
  let key = path;
  try { key = decodeURIComponent(path); } catch {}
  const name = NAMES[key];
  return name ? ASSETS + encodeURIComponent(name) : match;
}

/** One image address: a Webflow address becomes its tidy copy; anything else is returned as it is. */
export function asset<T extends string | null | undefined>(url: T): T {
  return (typeof url === 'string' ? url.replace(WEBFLOW, swap) : url) as T;
}

/** Every Webflow image address inside a block of HTML (article bodies and other rich text). */
export function assetsInHtml<T extends string | null | undefined>(html: T): T {
  return asset(html);
}
