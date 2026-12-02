// Site-wide constants. Values match the live Webflow site (baseline 1 Dec 2026).
export const SITE = {
  name: 'Mattress Unboxed',
  origin: 'https://www.mattressunboxed.co.uk',
  locale: 'en_GB',
  tagline: 'Independent UK mattress comparison & live retailer prices',
  googleSiteVerification: '6ForJmjvswFJduQ-ToB5n20ypAcSnuK_dyP7GjF1InQ',
  verification: '61e90a97ee3756895da823f1bc10b5f0',
  // Still on the Webflow CDN until images move to R2 (#133).
  favicon: 'https://images.mattressunboxed.co.uk/webflow/5db6a804da948231bbeee2c6/6047adbf1937821cd2d750e2_favicon.png',
  appleTouchIcon: 'https://images.mattressunboxed.co.uk/webflow/5db6a804da948231bbeee2c6/6047ad5a2a7971c6a2abec47_mattress-unboxed-256px.png',
  logoPng: 'https://images.mattressunboxed.co.uk/webflow/5db6a804da948231bbeee2c6/6ab93924d35448ef78304de7_mattress-unboxed-logo.png',
  /** Share image the live home page uses (og:image, twitter:image). Pages without their own image fall back to it. Copied from Webflow to R2. */
  shareImage: 'https://images.mattressunboxed.co.uk/webflow/5db6a804da948231bbeee2c6/60492f9a7811a0109b3b0557_mattress-unboxed.jpg',
  gaMeasurementId: 'G-DW6TV0PDQK',
  clickCounterUrl: 'https://mu-clicks.mattressunboxed.workers.dev/e',
  legal: '© 2026 RPSG Limited trading as Mattress Unboxed. Company No. 12397970.',
  disclosure:
    'Mattress Unboxed is reader-supported. When you buy through links on our site we may earn an affiliate commission. This never affects our scores or rankings.',
} as const;
