// FIXTURES ONLY. These tests use a mocked fetch to check the live checker's
// logic. They say nothing about what the review site serves today.
import { describe, expect, it } from 'vitest';
import { verifyReviewAtlas } from '../../scripts/verify-review-atlas.mjs';

const RELEASE_SHA = '953fa3eeff6b2ac8d0b6c9c6e9600c86bfbd7bfe';
const SHELL = `<!doctype html><html><head><meta name="ocu-release-sha" content="${RELEASE_SHA}"></head><body><div id="root"></div></body></html>`;
const html = () => new Response(SHELL, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const row = (over: Record<string, unknown> = {}) => ({
  id: 'gbif:111',
  scientific_name: 'Vanilla albida',
  source_dataset: 'gbif',
  source_record_id: '111',
  threat_tier: null,
  assessment_resolved: true,
  location: { cell_deg: 0.1, cell_lat: 1.05, cell_lng: 103.85 },
  ...over,
});
const CURATED_DOWN = json(
  { detail: { code: 'ATLAS_SOURCE_NOT_CONFIGURED', message: 'The Atlas occurrence source is not reachable.' } },
  503,
);

function mockFetch(handlers: { feed?: () => Response; curated?: () => Response; source?: () => Response; gbif?: () => Response; route?: () => Response }) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.includes('/calyx-atlas-public/occurrences')) return (handlers.feed ?? (() => json({ items: [row()] })))();
    if (url.includes('/calyx-atlas-public/curated-occurrences')) return (handlers.curated ?? (() => CURATED_DOWN.clone()))();
    if (url.startsWith('https://www.gbif.org/occurrence/') || url.startsWith('https://www.inaturalist.org/observations/')) {
      return (handlers.source ?? html)();
    }
    if (url.startsWith('https://api.gbif.org/')) return (handlers.gbif ?? (() => json({ key: 111 })))();
    return (handlers.route ?? html)();
  };
  return { fetchImpl, calls };
}

const verify = (options: Parameters<typeof verifyReviewAtlas>[0]) =>
  verifyReviewAtlas({ expectedReleaseSha: RELEASE_SHA, ...options });

describe('review Atlas live checker (mocked fetch)', () => {
  it('passes with direct links, a JSON general feed and a sourced Vanilla record, and reports the curated 503 on its own', async () => {
    const { fetchImpl, calls } = mockFetch({});
    const report = await verify({ baseUrl: 'https://review.test/', fetchImpl });

    expect(report.passed).toBe(true);
    expect(report.direct_links.map((r: { path: string }) => r.path)).toEqual([
      '/',
      '/homepage-recovery-preview',
      '/atlas',
      '/atlas?species=Vanilla%20albida',
      '/atlas/Vanilla%20albida',
      '/species/Vanilla%20albida',
    ]);
    expect(report.release_shas).toEqual([RELEASE_SHA]);
    expect(report.sourced_record).toMatchObject({
      source_record_id: '111',
      source_url: 'https://www.gbif.org/occurrence/111',
      is_requested_species: true,
      source_opens: true,
    });
    expect(report.curated_feed).toMatchObject({ state: 'unavailable', status: 503, code: 'ATLAS_SOURCE_NOT_CONFIGURED' });
    for (const call of calls) {
      expect(call.init?.credentials ?? 'omit').toBe('omit');
      expect(JSON.stringify(call.init?.headers ?? {})).not.toMatch(/authorization/i);
    }
  });

  it('fails when the Atlas rewrite sits below the SPA fallback and the feed returns the HTML shell', async () => {
    const { fetchImpl } = mockFetch({ feed: html });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.passed).toBe(false);
    expect(report.failures.join('\n')).toMatch(/HTML app shell: the Atlas rewrite is missing or below/);
  });

  it('fails a direct link that the static host answers with 404', async () => {
    const { fetchImpl } = mockFetch({ route: () => new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } }) });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.passed).toBe(false);
    expect(report.failures.some((f: string) => f.startsWith('direct link /atlas'))).toBe(true);
  });

  it('fails when the live shell does not identify the expected release', async () => {
    const { fetchImpl } = mockFetch({});
    const report = await verify({
      baseUrl: 'https://review.test',
      fetchImpl,
      expectedReleaseSha: 'deadbeef',
    });
    expect(report.passed).toBe(false);
    expect(report.failures).toContain(
      `direct link /: expected release deadbeef, got ${RELEASE_SHA}`,
    );
  });

  it('requires the exact expected release instead of accepting an unbound shell', async () => {
    const { fetchImpl } = mockFetch({});
    await expect(
      verifyReviewAtlas({ baseUrl: 'https://review.test', fetchImpl }),
    ).rejects.toThrow(/EXPECTED_RELEASE_SHA is required/);
  });

  it('does not substitute another genus record for the requested species', async () => {
    const { fetchImpl } = mockFetch({
      feed: () => json({ items: [row({ scientific_name: 'Vanilla planifolia' })] }),
    });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.passed).toBe(false);
    expect(report.general_feed.requested_species_rows).toBe(0);
    expect(report.sourced_record).toBeNull();
    expect(report.failures).toContain('general feed contains no rows for requested species Vanilla albida');
  });

  it('fails plainly when no record carries an openable source, instead of substituting one', async () => {
    const { fetchImpl } = mockFetch({ feed: () => json({ items: [row({ source_record_id: null, id: 'x:1' })] }) });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.sourced_record).toBeNull();
    expect(report.sourced_record_note).toMatch(/No Vanilla albida record in the reachable general feed carries an openable/);
    expect(report.passed).toBe(false);
    expect(report.failures).toContain(report.sourced_record_note);
  });

  it('fails when the cited source record does not open', async () => {
    const { fetchImpl } = mockFetch({
      source: () => new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } }),
    });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.passed).toBe(false);
    expect(report.sourced_record).toMatchObject({ source_page_status: 404, source_opens: false });
    expect(report.failures).toContain(
      'sourced record did not open as the cited HTML record: HTTP 404 text/plain https://www.gbif.org/occurrence/111',
    );
  });

  it('rejects a soft-200 source response that is not the cited HTML record', async () => {
    const { fetchImpl } = mockFetch({ source: () => json({ page: 'generic' }) });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.passed).toBe(false);
    expect(report.sourced_record).toMatchObject({
      source_page_status: 200,
      source_page_content_type: 'application/json',
      source_opens: false,
    });
  });

  it('flags a protected record that carries a source id, locality text, or a cell finer than 0.1°', async () => {
    const { fetchImpl } = mockFetch({
      feed: () => json({
        items: [
          row({ id: 'p:1', threat_tier: 'EN' }),
          row({ id: 'l:1', locality: 'near the falls' }),
          row({ id: 'c:1', location: { cell_deg: 0.01 } }),
        ],
      }),
    });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.passed).toBe(false);
    expect(report.privacy.problems).toEqual([
      'item p:1: protected record carries a source record id',
      'item l:1: carries locality',
      'item c:1: cell 0.01 is below the 0.1° public floor',
    ]);
  });

  it('reports a working curated feed without letting it change the general result', async () => {
    const { fetchImpl } = mockFetch({ curated: () => json({ items: [{}, {}] }) });
    const report = await verify({ baseUrl: 'https://review.test', fetchImpl });
    expect(report.passed).toBe(true);
    expect(report.curated_feed).toMatchObject({ state: 'ok', status: 200, items: 2 });
  });
});
