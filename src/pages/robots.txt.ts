import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

// Production matches the live robots.txt (baseline 1 Dec 2026), with the sitemap listed once.
const BLOCKED_BOTS = ['AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'BLEXBot', 'serpstatbot', 'Barkrowler'];

const PRODUCTION = [
  'User-agent: *',
  'Disallow: /comparisons/compare?',
  '',
  ...BLOCKED_BOTS.map((bot) => `User-agent: ${bot}`),
  'Disallow: /',
  '',
  'Sitemap: https://www.mattressunboxed.co.uk/sitemap.xml',
  '',
].join('\n');

export const GET: APIRoute = () => {
  const body = env.SITE_ENV === 'production' ? PRODUCTION : 'User-agent: *\nDisallow: /\n';
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};
