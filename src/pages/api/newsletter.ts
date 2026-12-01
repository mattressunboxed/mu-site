// Newsletter sign-ups. The live site collects them through a Webflow form; where they go after the
// switch is still to be decided, so this endpoint takes nothing yet and says so.
import type { APIRoute } from 'astro';

export const POST: APIRoute = async () =>
  new Response(JSON.stringify({ ok: false, message: 'Sign-ups open soon on the new site.' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
