/**
 * Review-only path for the visitor journey's public Calyx reads.
 *
 * The Calyx browser allowlist grants credentials and is shared with Mission
 * Control, so an isolated review host is deliberately not on it. Without this,
 * the browser discards every answer the journey needs (photographs, dossier,
 * name resolver, knowledge graph) even though Calyx answered.
 *
 * Unset (production): nothing changes. Set to a same-origin path (e.g.
 * `/calyx-public`) that the review host rewrites to Calyx, exactly the GET
 * routes in `calyxPublicReadRoutes.json` go through it, anonymously. That list
 * is also what the host may rewrite; owner, Mission Control and Calyx speak
 * routes are not in it and keep the Calyx origin and their own credentials.
 */
import routes from './calyxPublicReadRoutes.json';

const BASE_PATTERN = /^(?:\/[A-Za-z0-9_-]+)+$/;

/** One path segment stands for each `:name`. An encoded separator or dot is never a segment. */
const ROUTE_PATTERNS = routes.map(
  (route) => new RegExp(`^${route.replace(/:[a-z]+/g, '(?!\\.)[^/]+')}$`),
);
const ENCODED_PATH_SYNTAX = /%(?:2e|2f|5c|25)/i;

/** The configured same-origin base, or null when unset or not a plain path. */
export function calyxPublicReadBase(raw: string | undefined): string | null {
  const value = (raw ?? '').trim().replace(/\/+$/, '');
  return BASE_PATTERN.test(value) ? value : null;
}

/** Whether a path relative to the Calyx origin is one of the journey's public reads. */
export function isCalyxPublicReadPath(path: string): boolean {
  return !ENCODED_PATH_SYNTAX.test(path) && ROUTE_PATTERNS.some((pattern) => pattern.test(path));
}

/** Where a public read goes on a review build, or null to leave the request alone. */
export function calyxPublicReadUrl(
  base: string | null,
  request: { url: string; calyxPath: string | null; method: string },
): string | null {
  if (!base || request.calyxPath === null || request.method !== 'GET') return null;
  if (!isCalyxPublicReadPath(request.calyxPath)) return null;
  return `${base}${request.calyxPath}${new URL(request.url).search}`;
}
