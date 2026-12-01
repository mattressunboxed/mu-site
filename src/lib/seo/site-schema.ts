// Site-wide JSON-LD @graph (Organization, WebSite, Person). Reproduces the live site's block exactly:
// sha256 of the minified JSON on 1 Dec 2026 was c2ce0df94e2a1280e53aa25e48180b00aad2d58545cbb35313dffa7a5cf35f12.
// Page templates add their own nodes (Product, BreadcrumbList and so on) to the same graph.
import { SITE } from '../../config/site';

const O = SITE.origin;

export const ORGANIZATION_ID = `${O}/#organization`;
export const WEBSITE_ID = `${O}/#website`;

export function siteGraph(): Record<string, unknown>[] {
  return [
    {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      name: 'Mattress Unboxed',
      legalName: 'RPSG Limited',
      url: `${O}/`,
      logo: { '@type': 'ImageObject', url: SITE.logoPng },
      email: 'richard@mattressunboxed.co.uk',
      foundingDate: '2020-01',
      sameAs: ['https://x.com/mattressunboxed', 'https://www.youtube.com/@MattressUnboxed'],
      identifier: { '@type': 'PropertyValue', propertyID: 'Companies House company number', value: '12397970' },
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Boho One, Bridge Street West',
        addressLocality: 'Middlesbrough',
        postalCode: 'TS2 1AE',
        addressCountry: 'GB',
      },
      founder: [
        {
          '@type': 'Person',
          '@id': `${O}/authors/richard-plumridge#person`,
          name: 'Richard Plumridge',
          jobTitle: 'Co-founder',
          url: `${O}/authors/richard-plumridge`,
          sameAs: ['https://www.linkedin.com/in/richard-plumridge-b395a72/'],
          knowsAbout: ['Mattresses', 'Sleep', 'Mattress brands', 'Bedding'],
        },
        {
          '@type': 'Person',
          name: 'Steven Gunn',
          jobTitle: 'Founder and Developer',
          worksFor: { '@type': 'Organization', name: 'awsm studio', url: 'https://awsm.studio/' },
        },
      ],
    },
    {
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      name: 'Mattress Unboxed',
      url: `${O}/`,
      inLanguage: 'en-GB',
      publisher: { '@id': ORGANIZATION_ID },
    },
    {
      '@type': 'Person',
      '@id': `${O}/authors/jo-plumridge#person`,
      name: 'Jo Plumridge',
      jobTitle: 'Contributing Editor',
      url: `${O}/authors/jo-plumridge`,
      sameAs: [
        'https://www.telegraph.co.uk/authors/j/jk-jo/jo-plumridge/',
        'https://www.techradar.com/author/jo-plumridge',
        'https://www.expertreviews.co.uk/author/jo-plumridge',
        'https://www.linkedin.com/in/jo-plumridge-2067bb/',
      ],
      knowsAbout: ['Mattresses', 'Sleep', 'Bedding', 'Interior design', 'Consumer product testing'],
      worksFor: { '@id': ORGANIZATION_ID },
    },
  ];
}

/** Serialises a graph for a <script type="application/ld+json">, safe against "</script>" in values. */
export function ldJson(graph: Record<string, unknown>[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}
