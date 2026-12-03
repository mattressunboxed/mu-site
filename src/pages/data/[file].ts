// Downloadable datasets that our data pages offer for citation (Console task 174, "Make our data easy to cite").
//   /data/uk-mattress-price-report.csv (.json)       daily series behind the UK mattress price report
//   /data/uk-council-mattress-collection.csv (.json) council mattress collection prices behind /mattress-disposal
// Both read Supabase views (migration citable_data) and are cached at the edge like every other read.
import type { APIRoute } from 'astro';
import { readView, SupabaseError } from '../../lib/supabase';

interface Dataset {
  view: string;
  query: string;
  columns: string[];
}

const DATASETS: Record<string, Dataset> = {
  'uk-mattress-price-report': {
    view: 'site_price_report_v',
    query: 'select=day,pct_vs_base,report_value,listings,retailers&order=day',
    columns: ['day', 'pct_vs_base', 'report_value', 'listings', 'retailers'],
  },
  'uk-council-mattress-collection': {
    view: 'site_disposal_data_v',
    query:
      'select=council,nation,gss_code,one_mattress_price,pricing_model,price_basis,mattress_accepted,concession_available,hwrc_accepts_mattresses,source_url,last_verified&order=nation,council',
    columns: [
      'council', 'nation', 'gss_code', 'one_mattress_price', 'pricing_model', 'price_basis', 'mattress_accepted',
      'concession_available', 'hwrc_accepts_mattresses', 'source_url', 'last_verified',
    ],
  },
};

function csvCell(v: unknown): string {
  if (v == null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
  return [columns.join(','), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
}

export const GET: APIRoute = async ({ params }) => {
  const m = /^([a-z0-9-]+)\.(csv|json)$/.exec(params.file ?? '');
  const ds = m ? DATASETS[m[1]] : undefined;
  if (!m || !ds) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  let rows: Record<string, unknown>[];
  try {
    rows = await readView<Record<string, unknown>>(ds.view, ds.query, 900);
  } catch (e) {
    if (e instanceof SupabaseError) {
      return new Response('This dataset is being refreshed. Please try again in a minute.', {
        status: 503, headers: { 'Retry-After': '60', 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    throw e;
  }
  const headers: Record<string, string> = {
    'Cache-Control': 'public, max-age=900',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `inline; filename="${m[1]}.${m[2]}"`,
  };
  if (m[2] === 'json') {
    return new Response(JSON.stringify(rows), { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
  }
  return new Response(toCsv(ds.columns, rows), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } });
};
