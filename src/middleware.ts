import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { redirectFor } from './lib/redirects';

export const onRequest = defineMiddleware(async (context, next) => {
  let response = await next();
  // Redirect rules fire only when the page doesn't exist, as on Webflow.
  if (response.status === 404 && (context.request.method === 'GET' || context.request.method === 'HEAD')) {
    const cf = (context.locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext;
    const redirect = await redirectFor(context.url, (p) => (cf ? cf.waitUntil(p) : void p));
    if (redirect) response = redirect;
  }
  if (env.SITE_ENV !== 'production') {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return response;
});
