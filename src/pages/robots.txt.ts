import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const GET: APIRoute = () => {
  const body =
    env.SITE_ENV === 'production'
      ? 'User-agent: *\nDisallow: /comparisons/compare?\n\nSitemap: https://www.mattressunboxed.co.uk/sitemap.xml\n'
      : 'User-agent: *\nDisallow: /\n';
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};
