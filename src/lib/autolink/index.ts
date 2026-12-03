// Automatic internal links on mattress and size pages, as the live site has them: the link_map phrases
// (site_link_map_v) linked by the same module the nightly mu-autolink job uses on Webflow. The live links are
// written into Webflow only, so the copy in Supabase has none; the new site adds them as it builds the page.
// The link list is ~40 rows, read once per edge cache period and kept per isolate.
import { readView } from '../supabase';
import { autolinkPage, buildMatcher, type LinkMapRow, type Matcher } from './mu_autolink.js';

export type LinkField = { key: string; html: string | null | undefined };

const COLS = 'select=target_path,target_kind,phrases,case_sensitive,skip_before_capital,page_types,priority,updated_at';
let memo: { stamp: string; matcher: Matcher } | null = null;

/** The link matcher, or null if Supabase can't answer (the page then shows its copy without the extra links). */
export async function getLinkMatcher(): Promise<Matcher | null> {
  try {
    const rows = await readView<LinkMapRow & { updated_at: string }>('site_link_map_v', COLS, 600);
    const stamp = `${rows.length}|${rows.reduce((a, r) => (r.updated_at > a ? r.updated_at : a), '')}`;
    if (memo?.stamp !== stamp) memo = { stamp, matcher: buildMatcher(rows) };
    return memo.matcher;
  } catch {
    return null;
  }
}

/** Adds the page's links to its copy fields (given in Webflow field order) and returns every field, linked or not. */
export function linkFields(
  fields: LinkField[],
  ctx: { pageType: 'model' | 'variant'; selfPath: string; names: (string | null | undefined)[] },
  matcher: Matcher | null,
): Record<string, string> {
  const out: Record<string, string> = {};
  const present = fields.filter((f): f is { key: string; html: string } => Boolean(f.html && f.html.trim()));
  for (const f of fields) out[f.key] = f.html ?? '';
  if (!matcher || !present.length) return out;
  const { changed } = autolinkPage(present, { ...ctx, names: ctx.names.filter(Boolean) as string[] }, matcher);
  return { ...out, ...changed };
}
