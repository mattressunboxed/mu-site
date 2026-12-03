// Model page JSON-LD: the Webflow template's block (docs/webflow-pages/schema/mattress__template.jsonld),
// filled from Supabase. Product with an AggregateOffer, WebPage and BreadcrumbList.
import { SITE } from '../../config/site';
import { ORGANIZATION_ID, WEBSITE_ID } from './site-schema';
import { asset } from '../assets';
import { plainText } from '../format';
import type { Model } from '../data/model';

export function modelSchema(m: Model): Record<string, unknown>[] {
  const O = SITE.origin;
  const url = `${O}/mattress/${m.slug}`;
  const product: Record<string, unknown> = {
    '@type': 'Product',
    '@id': `${url}#product`,
    name: m.name,
    url,
    image: asset(m.image_url) ?? undefined,
    description: plainText(m.short_summary) || undefined,
    brand: m.brand.slug ? { '@type': 'Brand', '@id': `${O}/brands/${m.brand.slug}#brand`, name: m.brand.name } : undefined,
    mainEntityOfPage: { '@id': '#webpage' },
  };
  if (m.schema_price != null) {
    product.offers = {
      '@type': 'AggregateOffer',
      lowPrice: String(m.schema_price),
      highPrice: String(m.schema_high_price ?? m.schema_price),
      offerCount: m.schema_offer_count != null ? Number(m.schema_offer_count) : undefined,
      priceCurrency: 'GBP',
      availability: m.schema_availability ?? undefined,
    };
  }
  return [
    product,
    {
      '@type': 'WebPage',
      '@id': '#webpage',
      url,
      dateModified: m.content_updated_at ?? undefined,
      inLanguage: 'en-GB',
      isPartOf: { '@id': WEBSITE_ID },
      publisher: { '@id': ORGANIZATION_ID },
      breadcrumb: { '@id': '#breadcrumb' },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': '#breadcrumb',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${O}/` },
        { '@type': 'ListItem', position: 2, name: 'Mattresses', item: `${O}/mattresses` },
        { '@type': 'ListItem', position: 3, name: m.name },
      ],
    },
  ];
}
