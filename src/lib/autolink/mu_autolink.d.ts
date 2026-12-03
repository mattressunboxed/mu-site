export interface LinkMapRow {
  target_path: string;
  target_kind: string;
  phrases: string[];
  case_sensitive: boolean;
  skip_before_capital: boolean;
  page_types: string[];
  priority: number | null;
  active?: boolean;
}
export interface Matcher {
  entries: unknown[];
  source: string;
  targets: Set<string>;
}
export interface AutolinkResult {
  changed: Record<string, string>;
  links: { field: string; text: string; path: string; phrase: string; context: string }[];
}
export const MAX_LINKS: { model: number; variant: number };
export function normPath(href: string): string;
export function buildMatcher(rows: LinkMapRow[]): Matcher;
export function autolinkPage(
  fields: { key: string; html: string }[],
  ctx: { pageType: 'model' | 'variant'; selfPath: string; names: (string | null | undefined)[] },
  matcher: Matcher,
  opts?: { maxLinks?: number },
): AutolinkResult;
