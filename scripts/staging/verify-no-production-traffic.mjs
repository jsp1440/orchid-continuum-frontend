#!/usr/bin/env node
/**
 * Staging isolation check: load the staging frontend in a real browser and fail
 * if any request (fetch, XHR, script, image, websocket) targets a production
 * Orchid Continuum origin, or any origin outside the allowlist.
 *
 *   STAGING_URL=https://<frontend-staging>.onrender.com \
 *   STAGING_API=https://<backend-staging>.onrender.com \
 *   node scripts/staging/verify-no-production-traffic.mjs
 *
 * Exit 0 only when every observed request host is allowed, none is production,
 * and the page never even attempted a production origin (CSP violations count).
 */
import { chromium } from 'playwright';

const STAGING_URL = (process.env.STAGING_URL || '').replace(/\/$/, '');
const STAGING_API = (process.env.STAGING_API || '').replace(/\/$/, '');
if (!STAGING_URL || !STAGING_API) {
  console.error('STAGING_URL and STAGING_API are required');
  process.exit(2);
}

// Every production origin the bundle has ever defaulted to (src/lib/*.ts).
const PRODUCTION_HOSTS = [
  'orchid-calyx-backend.onrender.com',
  'orchid-continuum-public-api.onrender.com',
  'orchidcontinuumharvester2.onrender.com',
  'orchidcontinuum.onrender.com',
  'cvjuxzkznxzxcjkdvzla.databasepad.com',
  'api.orchidcontinuum.org',
];
// Static, non-API hosts the public pages load images/fonts from.
const STATIC_HOSTS = (process.env.STAGING_STATIC_HOSTS ||
  'images.unsplash.com,d64gsuwffb70l.cloudfront.net,fonts.googleapis.com,fonts.gstatic.com,' +
  'tile.openstreetmap.org,assets.pledgeit.org')
  .split(',').map((h) => h.trim()).filter(Boolean);

const allowed = new Set([new URL(STAGING_URL).host, new URL(STAGING_API).host, ...STATIC_HOSTS]);
const ROUTES = (process.env.STAGING_ROUTES ||
  '/,/review,/review/card/card:1,/curation/literature,/knowledge-graph,/atlas,/university')
  .split(',');

const seen = new Map();
const violations = [];
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
const page = await browser.newPage();
page.on('request', (r) => {
  let host;
  try { host = new URL(r.url()).host; } catch { return; }
  if (!host) return;
  seen.set(host, (seen.get(host) || 0) + 1);
});
page.on('console', (m) => {
  if (/Content Security Policy/i.test(m.text())) violations.push(m.text().slice(0, 300));
});
for (const route of ROUTES) {
  await page.goto(STAGING_URL + route, { waitUntil: 'networkidle', timeout: 90_000 }).catch((e) => {
    console.error(`route ${route}: ${e.message.split('\n')[0]}`);
  });
}
await browser.close();

const hosts = [...seen.entries()].sort();
const production = hosts.filter(([h]) => PRODUCTION_HOSTS.includes(h));
// A CSP-blocked fetch never becomes a request event, so a build that still
// *tries* a production origin is caught from the policy violation instead.
const attempted = violations.filter((v) => PRODUCTION_HOSTS.some((h) => v.includes(h)));
const unexpected = hosts.filter(([h]) => !allowed.has(h));
console.log(JSON.stringify({ routes: ROUTES, hosts: Object.fromEntries(hosts),
  production_requests: production.length,
  production_attempts_blocked_by_csp: attempted.length, unexpected_hosts: unexpected.map(([h]) => h),
  csp_blocked: violations.length, csp_samples: [...new Set(violations)].slice(0, 8) }, null, 2));
if (production.length || attempted.length || unexpected.length) {
  console.error('FAIL: staging frontend reached or attempted a non-staging origin');
  process.exit(1);
}
console.log('PASS: no request left the staging allowlist');
