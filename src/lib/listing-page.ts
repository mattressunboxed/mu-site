// What every listing page needs from the request: the listing for its scope, read from the address,
// and the SEO rules for filtered views (noindex, canonical on the page itself; plain ?page=N keeps
// its own canonical).
import { getScopeGrid, readState, runListing, isFiltered, type Scope, type ScopeGrid, type ListingResult, type ListingState } from './data/listings';
import { SupabaseError } from './supabase';

export interface ScopedListing {
  grid: ScopeGrid;
  state: ListingState;
  result: ListingResult;
  canonical: string;
  noindex: boolean;
}

type Locals = { cfContext?: { waitUntil(p: Promise<unknown>): void } };

export async function scopedListing(astro: { url: URL; locals: unknown }, scope: Scope, value: string, basePath: string): Promise<ScopedListing> {
  const cf = (astro.locals as Locals).cfContext;
  const grid = await getScopeGrid(scope, value, (p) => (cf ? cf.waitUntil(p) : void p));
  const state = readState(astro.url);
  const result = runListing(grid.models, state, basePath, { scope, value, scopeName: grid.scope_name, hideConstruction: grid.hide_construction });
  const filtered = isFiltered(state) || state.sort !== 'featured';
  return {
    grid,
    state,
    result,
    canonical: !filtered && result.page > 1 ? `${basePath}?page=${result.page}` : basePath,
    noindex: filtered,
  };
}

export const unavailable = () =>
  new Response('Prices are being refreshed. Please try again in a minute.', {
    status: 503,
    headers: { 'Retry-After': '60', 'Content-Type': 'text/plain; charset=utf-8' },
  });
export const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
export { SupabaseError };

/** CollectionPage + BreadcrumbList, as the live templates' JSON-LD. */
export function collectionSchema(o: { origin: string; path: string; name: string; description?: string | null; dateModified?: string | null; crumbs: { name: string; path?: string }[]; about?: Record<string, unknown> }) {
  const url = `${o.origin}${o.path}`;
  const nodes: Record<string, unknown>[] = [];
  if (o.about) nodes.push(o.about);
  nodes.push(
    {
      '@type': 'CollectionPage',
      '@id': `${url}#webpage`,
      url,
      name: o.name,
      description: o.description || undefined,
      about: o.about ? { '@id': o.about['@id'] } : undefined,
      dateModified: o.dateModified || undefined,
      inLanguage: 'en-GB',
      isPartOf: { '@id': `${o.origin}/#website` },
      publisher: { '@id': `${o.origin}/#organization` },
      breadcrumb: { '@id': `${url}#breadcrumb` },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: o.crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.path ? `${o.origin}${c.path}` : undefined })),
    },
  );
  return nodes;
}

/** Hub pages: CollectionPage + ItemList + BreadcrumbList, as the live hubs' JSON-LD. */
export function hubSchema(o: { origin: string; path: string; name: string; description: string; listId: string; listName: string; ordered?: boolean; items: { name: string; path: string }[]; crumb: string }) {
  const url = `${o.origin}${o.path}`;
  return [
    {
      '@type': 'CollectionPage',
      '@id': `${url}#webpage`,
      url,
      name: o.name,
      description: o.description,
      inLanguage: 'en-GB',
      isPartOf: { '@id': `${o.origin}/#website` },
      publisher: { '@id': `${o.origin}/#organization` },
      mainEntity: { '@id': `${url}#${o.listId}` },
      breadcrumb: { '@id': `${url}#breadcrumb` },
    },
    {
      '@type': 'ItemList',
      '@id': `${url}#${o.listId}`,
      name: o.listName,
      numberOfItems: o.items.length,
      itemListOrder: o.ordered ? 'https://schema.org/ItemListOrderAscending' : 'https://schema.org/ItemListUnordered',
      itemListElement: o.items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: `${o.origin}${it.path}` })),
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${o.origin}/` },
        { '@type': 'ListItem', position: 2, name: o.crumb },
      ],
    },
  ];
}
