/**
 * Live check of the review host's `/calyx-public` rewrites (see docs/RELEASE-ONE.md).
 *
 *   REVIEW_URL=https://<review host> npm run verify:review-public-reads
 *
 * Read-only and anonymous. Every route in src/lib/calyxPublicReadRoutes.json must answer JSON from
 * Calyx (an HTML answer means its rewrite is missing or below the SPA fallback), and no other Calyx
 * route may be reachable through the prefix. A JSON 404/503 is reported, not failed: the rewrite
 * works and the page shows that state itself.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const PREFIX = '/calyx-public';
export const PRIVATE_PATHS = [
  '/api/calyx/speak/conversations',
  '/api/mission-control/owner/session',
  '/brain/orchestrator/status',
  '/api/platform/homepage',
];
// Public ids: Vanilla planifolia (Calyx 773), a public graph node, a public backbone taxon.
const sample = (route) => {
  const path = route.replace(':genus', 'Vanilla')
    .replace(':id', route.includes('/node/') ? '41908' : route.includes('/taxon/') ? '2832' : '773');
  return route.endsWith('/resolve-species') ? `${path}?name=Vanilla%20planifolia` : path;
};

export async function verifyReviewPublicReads({ baseUrl, routes, fetchImpl = fetch, timeoutMs = 45_000 }) {
  const origin = new URL(baseUrl).origin;
  const read = async (path) => {
    try {
      const response = await fetchImpl(`${origin}${PREFIX}${path}`, {
        credentials: 'omit', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs),
      });
      const type = response.headers.get('content-type') ?? '';
      await response.body?.cancel();
      return { path, status: response.status, json: type.includes('application/json') };
    } catch (error) {
      return { path, status: null, json: false, error: String(error?.message ?? error) };
    }
  };
  const publicReads = await Promise.all(routes.map((route) => read(sample(route))));
  const privateReads = await Promise.all(PRIVATE_PATHS.map(read));
  const failures = [
    ...publicReads.filter((r) => !r.json).map((r) => `${r.path}: no JSON (HTTP ${r.status}); rewrite missing?`),
    // An unanswered private path proves nothing, so it fails too.
    ...privateReads.filter((r) => r.json || r.status === null)
      .map((r) => `${r.path}: ${r.json ? 'a non-journey Calyx route is proxied' : 'could not be checked'}`),
  ];
  return { origin, publicReads, privateReads, failures, passed: failures.length === 0 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.REVIEW_URL) throw new Error('REVIEW_URL is required');
  const routes = JSON.parse(await readFile(new URL('../src/lib/calyxPublicReadRoutes.json', import.meta.url), 'utf8'));
  const report = await verifyReviewPublicReads({ baseUrl: process.env.REVIEW_URL, routes });
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.passed ? 0 : 1;
}
