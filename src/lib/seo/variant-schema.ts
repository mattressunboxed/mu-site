// Size page JSON-LD: the Webflow template's block (docs/webflow-pages/schema/mattresses__template.jsonld),
// filled from Supabase. Product with an AggregateOffer, WebPage and BreadcrumbList.
import { SITE } from '../../config/site';
import { ORGANIZATION_ID, WEBSITE_ID } from './site-schema';
import { asset } from '../assets';
import { plainText } from '../format';
import type { Variant } from '../data/variant';

export function variantSchema(v: Variant): Record<string, unknown>[] {
  const O = SITE.origin;
  const url = `${O}/mattresses/${v.slug}`;
  const product: Record<string, unknown> = {
    '@type': 'Product',
    '@id': `${url}#product`,
    name: v.name,
    url,
    image: asset(v.model.image_url ?? v.image_url) ?? undefined,
    description: plainText(v.model_details.short_summary) || undefined,
    size: v.size.name,
    brand: v.brand.slug ? { '@type': 'Brand', '@id': `${O}/brands/${v.brand.slug}#brand`, name: v.brand.name } : undefined,
    mainEntityOfPage: { '@id': '#webpage' },
  };
  if (v.schema_price) {
    product.offers = {
      '@type': 'AggregateOffer',
      lowPrice: v.schema_price,
      highPrice: v.schema_high_price ?? v.schema_price,
      offerCount: v.schema_offer_count ?? undefined,
      priceCurrency: 'GBP',
      availability: v.schema_availability ?? undefined,
    };
  }
  return [
    product,
    {
      '@type': 'WebPage',
      '@id': '#webpage',
      url,
      dateModified: v.content_updated_at ?? undefined,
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
        { '@type': 'ListItem', position: 3, name: v.model.name, item: `${O}/mattress/${v.model.slug}` },
        { '@type': 'ListItem', position: 4, name: v.size.name },
      ],
    },
  ];
}
