// Webflow-hosted files were copied to R2 (scripts/images/copy-webflow.mjs) at the same path under
// https://images.mattressunboxed.co.uk/webflow/. Supabase still holds the Webflow addresses (the
// live site uses them until the switch), so the new site swaps the host when it renders.
const WEBFLOW = /https:\/\/(?:cdn\.prod\.website-files\.com|uploads-ssl\.webflow\.com|assets\.website-files\.com|global-uploads\.webflow\.com|assets-global\.website-files\.com)\//g;
const R2 = 'https://images.mattressunboxed.co.uk/webflow/';

/** One image address: a Webflow address becomes its R2 copy; anything else is returned as it is. */
export function asset<T extends string | null | undefined>(url: T): T {
  return (typeof url === 'string' ? url.replace(WEBFLOW, R2) : url) as T;
}

/** Every Webflow image address inside a block of HTML (article bodies and other rich text). */
export function assetsInHtml<T extends string | null | undefined>(html: T): T {
  return asset(html);
}
