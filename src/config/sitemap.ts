// Sitemap files, named as mu-sitemaps names them today, and the static pages Webflow lists.
export const SITEMAP_FILES = [
  { file: 'size-pages', label: 'Size pages' },
  { file: 'model-pages', label: 'Model pages' },
  { file: 'brands', label: 'Brand pages' },
  { file: 'retailers', label: 'Retailer pages' },
  { file: 'comparisons', label: 'Comparisons' },
  { file: 'articles', label: 'Articles' },
  { file: 'taxonomy-pages', label: 'Firmness, mattress types, sleeping positions, mattress sizes, categories' },
  { file: 'glossary', label: 'Glossary terms' },
  { file: 'main-pages', label: 'Home, section pages, about and policy pages, authors' },
] as const;

export type SitemapFile = (typeof SITEMAP_FILES)[number]['file'];

/** Static pages in Webflow's sitemap (baseline 2 Dec 2026), by file. Tags, /advertise and /search stay out. */
export const STATIC_PAGES: Record<string, string[]> = {
  'main-pages': [
    '/', '/about-us', '/articles', '/authors', '/brands', '/categories', '/comparisons', '/contact-us',
    '/cookie-policy', '/discounts-offers', '/editorial-policy', '/firmness', '/glossary', '/how-we-make-money',
    '/how-we-test', '/mattress-disposal', '/mattress-quiz', '/mattress-sizes', '/mattress-type', '/mattresses',
    '/privacy', '/retailers', '/sleeping-positions',
  ],
  comparisons: ['/comparisons/compare', '/comparisons/mattress-comparisons'],
};
