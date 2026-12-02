// Redirect rules, as Webflow's 301 table worked: a rule only fires when the page itself
// doesn't exist (the request would 404). Exact rules win over patterns; a pattern's (.*)
// fills %1 in the target. The query string is carried over unless the target has its own.
//
// Rules come from Supabase (site_redirects_v). KV (SITE_DATA, key redirects:v1) keeps the
// last good copy, so redirects keep working if Supabase can't be reached; each isolate also
// holds them in memory for a few minutes.
import { env } from 'cloudflare:workers';

interface Rule {
  source: string;
  target: string;
  status: number;
  is_pattern: boolean;
}

interface Table {
  exact: Map<string, Rule>;
  exactLower: Map<string, Rule>;
  patterns: { re: RegExp; rule: Rule }[];
}

interface Stored {
  fetchedAt: number;
  rules: Rule[];
}

const KV_KEY = 'redirects:v1';
const MEMORY_MS = 5 * 60 * 1000;
const KV_FRESH_MS = 10 * 60 * 1000;

let memo: { table: Table; at: number } | null = null;

interface KV {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}

type Env = {
  SUPABASE_URL?: string;
  SUPABASE_READ_KEY?: string;
  SITE_ENV?: string;
  SITE_DATA?: KV;
};
const cfg = env as unknown as Env;

function build(rules: Rule[]): Table {
  const table: Table = { exact: new Map(), exactLower: new Map(), patterns: [] };
  for (const rule of rules) {
    if (rule.is_pattern) {
      const re = new RegExp('^' + rule.source.split('(.*)').map(escape).join('(.*)') + '$', 'i');
      table.patterns.push({ re, rule });
    } else {
      table.exact.set(rule.source, rule);
      if (!table.exactLower.has(rule.source.toLowerCase())) table.exactLower.set(rule.source.toLowerCase(), rule);
    }
  }
  return table;
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function fromSupabase(): Promise<Rule[] | null> {
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_READ_KEY) return null;
  const rules: Rule[] = [];
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(
      `${cfg.SUPABASE_URL}/rest/v1/site_redirects_v?select=source,target,status,is_pattern&limit=1000&offset=${offset}`,
      { headers: { apikey: cfg.SUPABASE_READ_KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(4000) },
    );
    if (!res.ok) return null;
    const page = (await res.json()) as Rule[];
    rules.push(...page);
    if (page.length < 1000) break;
  }
  return rules.length ? rules : null;
}

async function loadTable(waitUntil: (p: Promise<unknown>) => void): Promise<Table | null> {
  const now = Date.now();
  if (memo && now - memo.at < MEMORY_MS) return memo.table;

  let stored: Stored | null = null;
  try {
    stored = cfg.SITE_DATA ? ((await cfg.SITE_DATA.get(KV_KEY, 'json')) as Stored | null) : null;
  } catch {}
  if (stored && now - stored.fetchedAt < KV_FRESH_MS) {
    memo = { table: build(stored.rules), at: now };
    return memo.table;
  }

  let rules: Rule[] | null = null;
  try {
    rules = await fromSupabase();
  } catch {}
  if (rules) {
    if (cfg.SITE_DATA) {
      const kv = cfg.SITE_DATA;
      waitUntil(kv.put(KV_KEY, JSON.stringify({ fetchedAt: now, rules } satisfies Stored)).catch(() => {}));
    }
    memo = { table: build(rules), at: now };
    return memo.table;
  }
  // Supabase unreachable: last good copy, however old.
  if (stored) {
    memo = { table: build(stored.rules), at: now };
    return memo.table;
  }
  return memo?.table ?? null;
}

function match(table: Table, path: string): { rule: Rule; target: string } | null {
  const exact = table.exact.get(path) ?? table.exactLower.get(path.toLowerCase());
  if (exact) return { rule: exact, target: exact.target };
  for (const { re, rule } of table.patterns) {
    const m = re.exec(path);
    if (m) return { rule, target: rule.target.replace(/%(\d)/g, (_, n) => m[Number(n)] ?? '') };
  }
  return null;
}

/** The redirect for a request that would otherwise 404, or null. */
export async function redirectFor(url: URL, waitUntil: (p: Promise<unknown>) => void): Promise<Response | null> {
  const table = await loadTable(waitUntil);
  if (!table) return null;
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  const hit = match(table, path);
  if (!hit) return null;

  if (cfg.SITE_ENV === 'production' && cfg.SUPABASE_URL && cfg.SUPABASE_READ_KEY) {
    waitUntil(
      fetch(`${cfg.SUPABASE_URL}/rest/v1/rpc/site_redirect_hit`, {
        method: 'POST',
        headers: { apikey: cfg.SUPABASE_READ_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_source: hit.rule.source }),
      }).catch(() => {}),
    );
  }

  if (hit.rule.status === 410) return new Response('Gone', { status: 410, headers: { 'Content-Type': 'text/plain' } });
  const location = hit.target.includes('?') || !url.search ? hit.target : hit.target + url.search;
  return new Response(null, {
    status: hit.rule.status,
    headers: { Location: location, 'Cache-Control': 'public, max-age=3600' },
  });
}
