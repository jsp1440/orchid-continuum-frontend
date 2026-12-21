import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

/**
 * Vanilla albida: Species page → Atlas, and the direct Atlas URLs, at iPad sizes, on the production build.
 *
 * FIXTURE RESULTS, NOT LIVE PROOF. Every Calyx/Atlas response is the backend contract fixture
 * `src/test/fixtures/species-journey/phalaenopsis-amabilis.json` with the names changed to Vanilla albida,
 * plus one synthetic Vanilla planifolia row and one row that (wrongly) carries precise-locality fields, so
 * the page is shown to ignore them. Network is mocked with `page.route`; nothing leaves loopback.
 *
 * Works for either build: the default (Atlas reads at `<calyx>/atlas/public/*`) and the review build
 * (`VITE_ATLAS_PUBLIC_READ_BASE_URL=/calyx-atlas-public`, reads on the app's own origin). Both prefixes
 * are fulfilled from the same fixture; the one actually used is recorded as an annotation.
 */
const SPECIES = 'Vanilla albida';
const GENUS = 'Vanilla';
const PRECISE_LOCALITY = 'Fixture trail marker 7, 300 m past the bridge';
const PRECISE_LAT = '3.456789';

type Exchange = { method: string; path: string; query: Record<string, string>; status: number; body: unknown };

function exchanges(): Exchange[] {
  const raw = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/test/fixtures/species-journey/phalaenopsis-amabilis.json'), 'utf8');
  const all = (JSON.parse(raw.replaceAll('Phalaenopsis amabilis', SPECIES).replaceAll('Phalaenopsis', GENUS)
    .replaceAll('amabilis', 'albida')) as { exchanges: Exchange[] }).exchanges;
  const page = all.find((e) => e.path === '/atlas/public/occurrences')!.body as { items: Array<Record<string, unknown>> };
  const albida = page.items.find((i) => i.scientific_name === SPECIES)!;
  page.items.push({ ...albida, id: '599', scientific_name: 'Vanilla planifolia', species: 'planifolia', taxonomy_id: '777', source_record_id: '8999' });
  // A server bug the client must not surface: precise fields on a public row.
  page.items.push({ ...albida, id: '600', locality: PRECISE_LOCALITY, decimal_latitude: Number(PRECISE_LAT), decimal_longitude: 101.123456 });
  return all;
}

const IPADS = [
  { width: 820, height: 1180 },
  { width: 1024, height: 1366 },
];

async function serve(page: Page, atlasReads: URL[]) {
  const ex = exchanges();
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return route.abort();
    let pathname = url.pathname;
    if (pathname.startsWith('/calyx-atlas-public/')) pathname = `/atlas/public/${pathname.slice('/calyx-atlas-public/'.length)}`;
    if (pathname.startsWith('/atlas/public/')) atlasReads.push(url);
    if (!/^\/(api|atlas\/public|brain)\//.test(pathname)) return route.continue();
    const method = route.request().method();
    const hit = ex.find((e) => e.method === method && decodeURIComponent(e.path) === decodeURIComponent(pathname) &&
      Object.entries(e.query).every(([k, v]) => url.searchParams.get(k) === v) &&
      [...url.searchParams.keys()].every((k) => k in e.query));
    if (!hit) return route.fulfill({ status: 404, json: { detail: 'Not part of the fixture.' } });
    return route.fulfill({ status: hit.status, json: hit.body });
  });
}

async function expectAlbidaScope(page: Page) {
  await expect(page).toHaveURL(/\/atlas\?species=Vanilla\+albida$/);
  const scope = page.getByTestId('atlas-species-scope');
  await expect(scope).toHaveAttribute('data-scope-state', 'present', { timeout: 60_000 });
  await expect(scope).toContainText(SPECIES);
  // 3 fixture albida rows + the bait row, all at public cells; the planifolia row is not counted.
  await expect(page.getByTestId('atlas-species-scope-summary')).toHaveText('4 public records in 2 generalised grid cells.');
  const body = page.locator('body');
  await expect(body).not.toContainText('Vanilla planifolia');
  await expect(body).not.toContainText(PRECISE_LOCALITY);
  await expect(body).not.toContainText(PRECISE_LAT);
  // Country-level context is shown.
  await expect(body).toContainText('Testland');
  return scope;
}

for (const viewport of IPADS) {
  test.describe(`ipad ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: false });

    test('species page, direct URLs and Calyx all stay on Vanilla albida (fixture results)', async ({ page }, testInfo) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const atlasReads: URL[] = [];
      await serve(page, atlasReads);

      // 1. Species page → View on Atlas.
      await page.goto(`/species/${encodeURIComponent(SPECIES)}?name=${encodeURIComponent(SPECIES)}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(SPECIES);
      const atlasLink = page.getByRole('link', { name: 'View on Atlas' });
      await expect(atlasLink).toHaveAttribute('href', '/atlas?species=Vanilla+albida');
      await atlasLink.click();
      await expectAlbidaScope(page);

      // 2. Direct URLs, each a full page load (the host's SPA fallback serves index.html).
      for (const direct of ['/atlas?species=Vanilla+albida', '/atlas/Vanilla%20albida', '/atlas/vanilla-albida', '/atlas?species=vanilla%20albida']) {
        const response = await page.goto(direct);
        expect(response?.status(), direct).toBe(200);
        await expectAlbidaScope(page);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await testInfo.attach(`atlas-${viewport.width}x${viewport.height}`, { body: await page.screenshot(), contentType: 'image/png' });

      // 3. Calyx from the scope: the same species, as navigation context, with its evidence read or stated missing.
      const scope = page.getByTestId('atlas-species-scope');
      await scope.getByRole('link', { name: 'Ask Calyx about this species' }).click();
      await expect(page).toHaveURL(/\/calyx\?/);
      const calyxUrl = new URL(page.url());
      expect(calyxUrl.searchParams.get('taxon')).toBe(SPECIES);
      expect(calyxUrl.searchParams.get('context_is_evidence')).toBe('false');
      const handoff = page.getByRole('region', { name: 'Atlas species handoff context' });
      await expect(handoff).toContainText(`Subject: ${SPECIES}`);
      const evidence = page.getByTestId('calyx-species-evidence');
      await expect(evidence).toContainText(SPECIES);
      await expect(evidence).not.toContainText('Vanilla planifolia');
      await testInfo.attach(`calyx-${viewport.width}x${viewport.height}`, { body: await page.screenshot(), contentType: 'image/png' });

      const prefixes = [...new Set(atlasReads.map((u) => u.pathname.split('/')[1]))];
      testInfo.annotations.push({ type: 'atlas read prefix (fixture)', description: prefixes.join(',') });
      expect(atlasReads.length).toBeGreaterThan(0);
      for (const u of atlasReads) expect(u.search).not.toMatch(/lat=|lng=|locality|coordinates/i);
      expect(errors).toEqual([]);
    });
  });
}
