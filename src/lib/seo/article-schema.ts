// JSON-LD for articles, author profiles and glossary terms: the live templates' blocks
// (docs/webflow-pages/schema/articles__template.jsonld, authors__template.jsonld, glossary__template.jsonld),
// filled from Supabase. Dates follow the content: datePublished is the article's own published date (live
// used Webflow's last publish), dateModified the content date.
import { SITE } from '../../config/site';
import { ORGANIZATION_ID, WEBSITE_ID } from './site-schema';
import { asset } from '../assets';
import type { Article, Author, AuthorCard, GlossaryTerm } from '../data/articles';

const O = SITE.origin;
const person = (a: AuthorCard | null, withJob = true) =>
  a
    ? { '@type': 'Person', '@id': `${O}/authors/${a.slug}#person`, name: a.name, jobTitle: withJob ? a.job_title ?? undefined : undefined, url: `${O}/authors/${a.slug}` }
    : undefined;
const crumbs = (items: { name: string; path?: string }[]) => ({
  '@type': 'BreadcrumbList',
  '@id': '#breadcrumb',
  itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.path ? `${O}${c.path}` : undefined })),
});

export function articleSchema(a: Article, description: string): Record<string, unknown>[] {
  const url = `${O}/articles/${a.slug}`;
  return [
    {
      '@type': 'Article',
      '@id': '#article',
      headline: a.title,
      description: description || undefined,
      image: asset(a.main_image_url) ?? undefined,
      datePublished: a.published_at ?? a.webflow_created_at ?? undefined,
      dateModified: a.content_updated_at ?? undefined,
      inLanguage: 'en-GB',
      articleSection: a.category?.name,
      author: person(a.author),
      editor: person(a.editor, false),
      publisher: { '@id': ORGANIZATION_ID },
      isPartOf: { '@id': '#webpage' },
      mainEntityOfPage: { '@id': '#webpage' },
    },
    { '@type': 'WebPage', '@id': '#webpage', url, inLanguage: 'en-GB', isPartOf: { '@id': WEBSITE_ID }, breadcrumb: { '@id': '#breadcrumb' } },
    crumbs([{ name: 'Home', path: '/' }, { name: 'Articles', path: '/articles' }, { name: a.title }]),
  ];
}

export function authorSchema(u: Author): Record<string, unknown>[] {
  const url = `${O}/authors/${u.slug}`;
  return [
    {
      '@type': 'ProfilePage',
      '@id': `${url}#profilepage`,
      url,
      name: u.name,
      dateCreated: u.webflow_created_at ?? undefined,
      dateModified: u.content_updated_at ?? undefined,
      inLanguage: 'en-GB',
      isPartOf: { '@id': WEBSITE_ID },
      mainEntity: { '@id': `${url}#person` },
      breadcrumb: { '@id': '#breadcrumb' },
    },
    {
      '@type': 'Person',
      '@id': `${url}#person`,
      name: u.name,
      jobTitle: u.job_title ?? undefined,
      description: u.schema_bio ?? undefined,
      image: asset(u.image_url) ?? undefined,
      url,
      sameAs: u.same_as.length ? u.same_as : undefined,
      knowsAbout: u.knows_about.length ? u.knows_about : undefined,
      worksFor: { '@id': ORGANIZATION_ID },
    },
    crumbs([{ name: 'Home', path: '/' }, { name: 'Authors', path: '/authors' }, { name: u.name }]),
  ];
}

export function glossaryTermSchema(g: GlossaryTerm): Record<string, unknown>[] {
  const url = `${O}/glossary/${g.slug}`;
  return [
    {
      '@type': 'DefinedTerm',
      '@id': '#term',
      name: g.name,
      description: g.description ?? undefined,
      url,
      inDefinedTermSet: { '@type': 'DefinedTermSet', '@id': `${O}/glossary#termset`, name: 'Mattress Glossary', url: `${O}/glossary` },
    },
    {
      '@type': 'WebPage',
      '@id': '#webpage',
      url,
      datePublished: g.webflow_created_at ?? undefined,
      dateModified: g.content_updated_at ?? undefined,
      inLanguage: 'en-GB',
      isPartOf: { '@id': WEBSITE_ID },
      publisher: { '@id': ORGANIZATION_ID },
      mainEntity: { '@id': '#term' },
      breadcrumb: { '@id': '#breadcrumb' },
    },
    crumbs([{ name: 'Home', path: '/' }, { name: 'Glossary', path: '/glossary' }, { name: g.name }]),
  ];
}

export function glossaryHubSchema(terms: { slug: string; name: string }[], description: string): Record<string, unknown>[] {
  const url = `${O}/glossary`;
  return [
    {
      '@type': 'CollectionPage',
      '@id': `${url}#webpage`,
      url,
      name: 'Mattress Glossary',
      description,
      inLanguage: 'en-GB',
      isPartOf: { '@id': WEBSITE_ID },
      publisher: { '@id': ORGANIZATION_ID },
      mainEntity: { '@id': `${url}#termset` },
      breadcrumb: { '@id': `${url}#breadcrumb` },
    },
    {
      '@type': 'DefinedTermSet',
      '@id': `${url}#termset`,
      name: 'Mattress Glossary',
      url,
      publisher: { '@id': ORGANIZATION_ID },
      hasDefinedTerm: terms.map((t) => ({ '@type': 'DefinedTerm', '@id': `${O}/glossary/${t.slug}#term`, name: t.name, url: `${O}/glossary/${t.slug}` })),
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${O}/` },
        { '@type': 'ListItem', position: 2, name: 'Glossary' },
      ],
    },
  ];
}
