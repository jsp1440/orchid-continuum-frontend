/**
 * Live check for the Atlas on an isolated review site (#949, PR #1034).
 *
 * Run it from a network that can reach the review site, after the review-only
 * settings are in place (see .env.example, VITE_ATLAS_PUBLIC_READ_BASE_URL):
 *
 *   EXPECTED_RELEASE_SHA=<candidate SHA> REVIEW_URL=https://<review host> npm run verify:review-atlas
 *
 * It only reads, sends no cookies or Authorization header, and prints no
 * coordinate other than the server's generalised cell size. It checks, and
 * reports each part separately:
 *
 * 1. Direct links: /atlas, /atlas?species=…, /atlas/<species>, /species/… each return the app's
 *    HTML shell with HTTP 200 (the review site's SPA fallback rule).
 * 2. General feed: <review>/calyx-atlas-public/occurrences?genus=Vanilla
 *    returns JSON from Calyx, not the HTML shell (an HTML answer means the
 *    Atlas rewrite is missing or sits below the /* fallback).
 * 3. Privacy: no locality text or raw coordinates in any item, every cell at
 *    least 0.1°, and no source record id on a protected record.
 * 4. A real sourced record: the first general-feed record with a GBIF or
 *    iNaturalist source id, and (GBIF only) whether GBIF's public API knows
 *    that occurrence. If no record carries an openable source, it says so.
 * 5. Curated feed: its HTTP status and error code, reported on its own. A
 *    curated failure does not fail the check, because it is a separate source.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const DEFAULT_READ_PATH = '/calyx-atlas-public';
const RELEASE_SHA_PATTERN = /name=["']ocu-release-sha["']\s+content=["']([^"']+)/i;
const FORBIDDEN_KEYS = ['locality', 'lat', 'lng', 'latitude', 'longitude', 'decimalLatitude', 'decimalLongitude', 'coordinate_uncertainty_m'];
const PUBLIC_FLOOR_DEG = 0.1;

function sourceUrl(item) {
  const id = item.source_record_id;
  if (id === null || id === undefined || String(id).trim() === '') return null;
  const dataset = String(item.source_dataset ?? '').toLowerCase();
  const safeId = encodeURIComponent(String(id));
  if (dataset.includes('gbif')) return { kind: 'gbif', url: `https://www.gbif.org/occurrence/${safeId}`, api: `https://api.gbif.org/v1/occurrence/${safeId}` };
  if (dataset.includes('inat')) return { kind: 'inaturalist', url: `https://www.inaturalist.org/observations/${safeId}`, api: null };
  return null;
}

function isProtected(item) {
  return Boolean(item.threat_tier) || item.assessment_resolved === false;
}

async function read(fetchImpl, url, timeoutMs) {
  const response = await fetchImpl(url, {
    redirect: 'follow',
    credentials: 'omit',
    headers: { Accept: 'application/json, text/html;q=0.5' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const contentType = response.headers?.get?.('content-type') ?? '';
  const text = await response.text();
  return { status: response.status, contentType, text };
}

export async function verifyReviewAtlas({
  baseUrl,
  readPath = DEFAULT_READ_PATH,
  genus = 'Vanilla',
  species = 'Vanilla albida',
  expectedReleaseSha = null,
  checkSourceApi = true,
  fetchImpl = globalThis.fetch,
  timeoutMs = 20_000,
} = {}) {
  if (!baseUrl) throw new Error('REVIEW_URL is required (the review site origin).');
  const origin = String(baseUrl).replace(/\/+$/, '');
  const expectedRelease = expectedReleaseSha ? String(expectedReleaseSha).trim().toLowerCase() : null;
  if (!expectedRelease) throw new Error('EXPECTED_RELEASE_SHA is required (the exact candidate commit).');
  const failures = [];
  const report = { schema: 'oc.review-atlas-verification.v1', base_url: origin, read_path: readPath, checked_at: new Date().toISOString() };

  // 1. Direct links.
  const routes = [
    '/',
    '/homepage-recovery-preview',
    '/atlas',
    `/atlas?species=${encodeURIComponent(species)}`,
    `/atlas/${encodeURIComponent(species)}`,
    `/species/${encodeURIComponent(species)}`,
  ];
  report.direct_links = [];
  for (const path of routes) {
    try {
      const r = await read(fetchImpl, `${origin}${path}`, timeoutMs);
      const ok = r.status === 200 && r.contentType.toLowerCase().includes('text/html') && /<html\b/i.test(r.text);
      const releaseSha = r.text.match(RELEASE_SHA_PATTERN)?.[1]?.toLowerCase() ?? null;
      report.direct_links.push({ path, status: r.status, html_shell: ok, release_sha: releaseSha });
      if (!ok) failures.push(`direct link ${path}: expected the HTML app shell with HTTP 200, got ${r.status} ${r.contentType || 'no content type'}`);
      if (expectedRelease && releaseSha !== expectedRelease) {
        failures.push(`direct link ${path}: expected release ${expectedRelease}, got ${releaseSha || 'no ocu-release-sha meta tag'}`);
      }
    } catch (error) {
      report.direct_links.push({ path, error: String(error?.message || error) });
      failures.push(`direct link ${path}: request failed (${String(error?.message || error)})`);
    }
  }
  report.release_shas = [...new Set(report.direct_links.map((link) => link.release_sha).filter(Boolean))];
  if (report.release_shas.length > 1) {
    failures.push(`deployed release identity diverged across direct links: ${report.release_shas.join(', ')}`);
  }

  // 2-4. General feed.
  const feedUrl = `${origin}${readPath}/occurrences?offset=0&limit=1000&genus=${encodeURIComponent(genus)}`;
  report.general_feed = { url: feedUrl };
  let items = [];
  try {
    const r = await read(fetchImpl, feedUrl, timeoutMs);
    report.general_feed.status = r.status;
    if (/<html\b/i.test(r.text) || r.contentType.toLowerCase().includes('text/html')) {
      failures.push('general feed returned the HTML app shell: the Atlas rewrite is missing or below the /* fallback');
    } else if (r.status !== 200) {
      let code = null;
      try { code = JSON.parse(r.text)?.detail?.code ?? null; } catch { /* not JSON */ }
      report.general_feed.code = code;
      failures.push(`general feed: HTTP ${r.status}${code ? ` ${code}` : ''}`);
    } else {
      const body = JSON.parse(r.text);
      items = Array.isArray(body?.items) ? body.items : [];
    }
  } catch (error) {
    report.general_feed.error = String(error?.message || error);
    failures.push(`general feed: request failed (${report.general_feed.error})`);
  }
  const names = {};
  for (const item of items) names[item.scientific_name ?? 'unknown'] = (names[item.scientific_name ?? 'unknown'] ?? 0) + 1;
  report.general_feed.items = items.length;
  report.general_feed.species_counts = names;
  report.general_feed.requested_species_rows = names[species] ?? 0;
  if (items.length > 0 && report.general_feed.requested_species_rows === 0) {
    failures.push(`general feed contains no rows for requested species ${species}`);
  }

  const privacy = [];
  for (const item of items) {
    for (const key of FORBIDDEN_KEYS) {
      if (item[key] !== undefined && item[key] !== null) privacy.push(`item ${item.id}: carries ${key}`);
    }
    const cell = item.location?.cell_deg;
    if (typeof cell !== 'number' || cell < PUBLIC_FLOOR_DEG) privacy.push(`item ${item.id}: cell ${cell ?? 'missing'} is below the ${PUBLIC_FLOOR_DEG}° public floor`);
    if (isProtected(item) && item.source_record_id !== null && item.source_record_id !== undefined) {
      privacy.push(`item ${item.id}: protected record carries a source record id`);
    }
  }
  report.privacy = { checked_items: items.length, problems: privacy };
  failures.push(...privacy);

  const sourced = items.filter((item) => !isProtected(item) && sourceUrl(item));
  const preferred = sourced.find((item) => item.scientific_name === species) ?? null;
  report.sourced_records = sourced.length;
  if (!preferred) {
    report.sourced_record = null;
    report.sourced_record_note = items.length
      ? `No ${species} record in the reachable general feed carries an openable GBIF or iNaturalist source id.`
      : `The general feed returned no ${genus} records.`;
    failures.push(report.sourced_record_note);
  } else {
    const src = sourceUrl(preferred);
    report.sourced_record = {
      id: preferred.id,
      scientific_name: preferred.scientific_name,
      is_requested_species: preferred.scientific_name === species,
      source_dataset: preferred.source_dataset,
      source_record_id: String(preferred.source_record_id),
      source_url: src.url,
      cell_deg: preferred.location?.cell_deg ?? null,
    };
    try {
      const sourceResponse = await fetchImpl(src.url, {
        redirect: 'follow',
        credentials: 'omit',
        headers: { Accept: 'text/html, application/xhtml+xml;q=0.9' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const sourceContentType = sourceResponse.headers?.get?.('content-type') ?? '';
      const sourceFinalUrl = sourceResponse.url || src.url;
      const expectedSourceUrl = new URL(src.url);
      const resolvedSourceUrl = new URL(sourceFinalUrl);
      const normalPath = (value) => value.replace(/\/+$/, '');
      const matchesCitation = sourceResponse.ok
        && sourceContentType.toLowerCase().includes('text/html')
        && resolvedSourceUrl.origin === expectedSourceUrl.origin
        && normalPath(resolvedSourceUrl.pathname) === normalPath(expectedSourceUrl.pathname);
      report.sourced_record.source_page_status = sourceResponse.status;
      report.sourced_record.source_page_content_type = sourceContentType;
      report.sourced_record.source_page_final_url = sourceFinalUrl;
      report.sourced_record.source_opens = matchesCitation;
      if (!matchesCitation) {
        failures.push(`sourced record did not open as the cited HTML record: HTTP ${sourceResponse.status} ${sourceContentType || 'no content type'} ${sourceFinalUrl}`);
      }
    } catch (error) {
      report.sourced_record.source_page_error = String(error?.message || error);
      report.sourced_record.source_opens = false;
      failures.push(`sourced record did not open as the cited HTML record: ${report.sourced_record.source_page_error}`);
    }
    if (checkSourceApi && src.api) {
      try {
        const r = await fetchImpl(src.api, { credentials: 'omit', signal: AbortSignal.timeout(timeoutMs) });
        report.sourced_record.source_api_status = r.status;
        report.sourced_record.source_api_knows_record = r.status === 200;
      } catch (error) {
        report.sourced_record.source_api_error = String(error?.message || error);
      }
    }
  }

  // 5. Curated feed, reported on its own.
  const curatedUrl = `${origin}${readPath}/curated-occurrences`;
  report.curated_feed = { url: curatedUrl };
  try {
    const r = await read(fetchImpl, curatedUrl, timeoutMs);
    report.curated_feed.status = r.status;
    if (/<html\b/i.test(r.text)) {
      report.curated_feed.state = 'html-shell';
    } else if (r.status === 200) {
      const body = JSON.parse(r.text);
      report.curated_feed.state = 'ok';
      report.curated_feed.items = Array.isArray(body?.items) ? body.items.length : 0;
    } else {
      let code = null;
      try { code = JSON.parse(r.text)?.detail?.code ?? null; } catch { /* not JSON */ }
      report.curated_feed.state = 'unavailable';
      report.curated_feed.code = code;
    }
  } catch (error) {
    report.curated_feed.state = 'unavailable';
    report.curated_feed.error = String(error?.message || error);
  }

  report.failures = failures;
  report.passed = failures.length === 0;
  return report;
}

async function main() {
  const report = await verifyReviewAtlas({
    baseUrl: process.env.REVIEW_URL,
    readPath: process.env.REVIEW_ATLAS_READ_PATH || DEFAULT_READ_PATH,
    expectedReleaseSha: process.env.EXPECTED_RELEASE_SHA || null,
  });
  await mkdir('artifacts', { recursive: true });
  await writeFile('artifacts/review-atlas-verification.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.passed ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
