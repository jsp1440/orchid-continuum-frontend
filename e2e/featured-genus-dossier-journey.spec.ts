import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * Featured Genus to Species Dossier, at three device sizes.
 *
 * The species photograph page and the dossier are served from recorded-shape
 * fixtures: rows shaped like `oc.featured-genus.species-photo-page.v1` and
 * `oc-species-dossier-v1` as this client validates them. Every fixture value is
 * labelled as a test fixture and none is scientific evidence. The spec proves
 * client behaviour against those shapes; it does not prove what the deployed
 * backend returns.
 *
 * Set E2E_EVIDENCE_DIR to also write the screenshots to a directory.
 */
const FIXTURE_SOURCE = 'Test fixture; not scientific evidence';
const EPITHETS = ['alba', 'bella', 'caudata', 'vetus', 'incerta', 'flava', 'gracilis', 'hirtzii', 'ignea', 'jucunda', 'kimballiana', 'lenta'];
const SIZES = [
  { label: 'desktop', viewport: { width: 1440, height: 900 } },
  { label: 'ipad', viewport: { width: 820, height: 1180 } },
  { label: 'iphone', viewport: { width: 390, height: 844 } },
];

const tileImage = (epithet: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
  <rect width="400" height="300" fill="#c9d3c0"/><text x="200" y="140" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#1a382c">TEST FIXTURE IMAGE</text>
  <text x="200" y="175" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#1a382c">${epithet}</text></svg>`;

function photoRow(genus: string, epithet: string, index: number) {
  return {
    media_id: `oc-image:${index + 1}`, taxon_id: String(2001 + index), backbone_taxon_id: String(8001 + index),
    genus, scientific_name: `${genus} ${epithet}`, media_kind: 'photograph',
    image_url: `https://example.org/${epithet}.png`, source_name: FIXTURE_SOURCE,
    source_record_url: `https://example.org/records/${epithet}`, attribution: `Fixture photographer ${epithet}`,
    license: 'CC BY 4.0', licence_name: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/',
    unmodified_only: false, share_alike_notice: false, identification: { verification: 'source_name' },
  };
}

function dossierFixture(genus: string) {
  const unavailable = (reason: string) => ({ state: 'unavailable', summary: null, items: [], receipts: [], unavailable_reason: reason });
  const receipt = {
    source_id: 'fixture', source_name: FIXTURE_SOURCE, source_url: null, record_id: null, retrieved_at: null,
    license: 'Fixture licence', attribution: 'Fixture attribution', evidence_state: 'available', confidence: null, notes: null,
  };
  const sections = Object.fromEntries(['protologue', 'type_material', 'historical_media', 'living_media', 'morphology',
    'distribution', 'ecology', 'phenology', 'pollinators', 'mycorrhizae', 'conservation', 'literature', 'cultivation',
    'knowledge_graph', 'calyx_narrative', 'research_gaps'].map(key => [key, unavailable('Fixture: this section was not supplied.')]));
  return {
    contract_version: 'oc-species-dossier-v1', generated_at: '2026-01-01T00:00:00.000Z',
    identity: {
      taxon_id: '2004', display_name: `${genus} accepta`, full_scientific_name: `${genus} accepta`,
      accepted_name: `${genus} accepta`, authorship: null, rank: 'species', genus, specific_epithet: 'accepta',
      taxonomic_status: 'fixture_identity_only', synonyms: [`${genus} vetus`],
    },
    graph_identity: { status: 'available', link_state: 'linked', older_id: '2004', kg_node_id: 100, canonical_key: 'taxon:8004', canonical_key_kind: 'backbone_row', accepted_name: `${genus} accepta` },
    nomenclature: { state: 'available', summary: 'Fixture nomenclature summary; not scientific evidence.', items: [], receipts: [receipt], unavailable_reason: null },
    ...sections,
    atlas: { contract_version: 'oc-species-atlas-v1', taxon_id: '2004', generated_at: '2026-01-01T00:00:00.000Z', layers: [], unavailable_layers: ['all'], provenance: [] },
    related_species: [], matrix_url: '', partner_references: [], provenance: [],
  };
}

async function serveFixtures(page: Page, pageCursors: (string | null)[], dossierReads: string[]) {
  await page.route('**/*', route => {
    const host = new URL(route.request().url()).hostname;
    return ['127.0.0.1', 'localhost'].includes(host) ? route.continue() : route.abort();
  });
  await page.route('https://example.org/*.png', route => route.fulfill({
    contentType: 'image/svg+xml', body: tileImage(new URL(route.request().url()).pathname.slice(1, -4)),
  }));
  await page.route('**/api/media/genus/**', route => {
    const url = new URL(route.request().url());
    const [, encodedGenus, suffix] = url.pathname.match(/^\/api\/media\/genus\/([^/]+)(?:\/(species-page))?$/)!;
    const genus = decodeURIComponent(encodedGenus);
    if (suffix !== 'species-page') return route.fulfill({ json: { status: 'ok', requested_genus: genus, accepted_genus: genus, items: [] } });
    const cursor = url.searchParams.get('cursor');
    pageCursors.push(cursor);
    const rows = EPITHETS.map((epithet, index) => photoRow(genus, epithet, index));
    return route.fulfill({ json: {
      schema: 'oc.featured-genus.species-photo-page.v1', accepted_genus: genus,
      items: cursor === null ? rows.slice(0, 10) : rows.slice(10),
      page: { limit: 10, next_cursor: cursor === null ? 'fixture-page-2' : null },
    } });
  });
  await page.route('**/api/species/**', route => route.fulfill({ status: 404, json: { detail: 'Fixture: no public record.' } }));
  await page.route('**/api/mycorrhizal/**', route => route.fulfill({ status: 404, json: { detail: 'Fixture: no record.' } }));
  await page.route('**/api/platform/federation/resolve-species**', route => route.fulfill({ json: {
    status: 'unresolved', incoming_name: null, matched_name: null, match_state: 'none', taxon_id: null,
    canonical_dossier_url: null, candidates: [], partner_slug: null, reciprocal_source_url: null,
    explanation: 'Fixture: no federation source.',
  } }));
  await page.route('**/api/platform/species/*/evidence-manifest**', route => {
    const url = new URL(route.request().url());
    const genus = new URL(page.url()).searchParams.get('name')?.split(' ')[0] ?? '';
    expect(decodeURIComponent(url.pathname.split('/').at(-2)!)).toBe('calyx:2004');
    expect(url.searchParams.get('name')).toBe(`${genus} accepta`);
    const names = ['description_morphology', 'matrix_traits', 'mycorrhizal_relationships', 'pollinator_relationships', 'ecology',
      'distribution', 'cultivation', 'conservation', 'literature', 'glossary_terms', 'illustrations'];
    return route.fulfill({ json: {
      schema: 'oc.species-dossier.evidence-manifest.v1', contract_version: '1.1.0',
      taxon: { accepted_taxon_ref: 'taxon:8004', dossier_ref: 'calyx:2004', scientific_name: `${genus} accepta` },
      fills_gaps: false, is_scientific_review: false,
      sources_read: ['graph relationship facet: pollination_cited', 'graph relationship facet: flower_visitation',
        'graph relationship facet: remark_pollinator', 'graph relationship facet: mycorrhiza_cited'],
      sections: names.map(section => section === 'pollinator_relationships' ? {
        section, state: 'present', state_qualifier: 'unreviewed_pollination_record_only',
        served_record_count: 1, is_evidence_of_absence: false, withheld: [],
        sources: [{ kind: 'knowledge_graph_edge', origin: FIXTURE_SOURCE, relation: 'cited_pollination_record',
          record_count: 1, review_state: 'unreviewed', record_ids: ['oc_graph.kg_edges:3'], citations: [] }],
      } : { section, state: 'absent', state_qualifier: null, served_record_count: 0,
        is_evidence_of_absence: false, absent_meaning: 'no_record_for_this_section_in_the_sources_read',
        sources: [], withheld: [] }),
    } });
  });
  await page.route('**/api/platform/species/*/dossier', route => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-2)!);
    dossierReads.push(id);
    const genus = new URL(page.url()).searchParams.get('name')?.split(' ')[0] ?? '';
    return id === '2004' ? route.fulfill({ json: dossierFixture(genus) })
      : route.fulfill({ status: 404, json: { detail: 'Fixture: no dossier for this reference.' } });
  });
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  const body = await page.screenshot({ animations: 'disabled' });
  await testInfo.attach(name, { body, contentType: 'image/png' });
  const directory = process.env.E2E_EVIDENCE_DIR;
  if (directory) {
    mkdirSync(directory, { recursive: true });
    await page.screenshot({ animations: 'disabled', path: path.join(directory, `${name}.png`) });
  }
}

const setHidden = (page: Page, hidden: boolean) => page.evaluate(value => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

for (const size of SIZES) {
  test.describe(`${size.label} ${size.viewport.width}x${size.viewport.height}`, () => {
    test.use({ viewport: size.viewport, deviceScaleFactor: 2 });

    test('rotating Featured Genus to the correct species dossier, with honest states', async ({ page }, testInfo) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      const pageCursors: (string | null)[] = [];
      const dossierReads: string[] = [];
      await serveFixtures(page, pageCursors, dossierReads);
      await page.clock.install();
      await page.goto('/homepage-recovery-preview#featured-genus');

      const exhibit = page.locator('#featured-genus');
      const hero = exhibit.locator('figure img');
      const tiles = exhibit.locator('.recovery-species-grid > div');
      const genus = (await exhibit.locator('h2').innerText()).trim();

      // A hero and nine tiles, each with photographer, source and licence beside it.
      await expect(hero).toHaveAttribute('alt', `${genus} alba`);
      await expect(tiles).toHaveCount(9);
      await expect(exhibit.locator('figcaption')).toContainText(`Fixture photographer alba · ${FIXTURE_SOURCE} · CC BY 4.0`);
      for (const credit of await tiles.locator('small').allInnerTexts()) {
        expect(credit).toMatch(new RegExp(`^Fixture photographer \\w+ · ${FIXTURE_SOURCE} · CC BY 4\\.0$`));
      }
      // The first page fills the window; the next page is read before it is needed.
      await expect.poll(() => pageCursors).toEqual([null, 'fixture-page-2']);
      await expect(exhibit.getByText('Continue searching for photographs')).toHaveCount(0);

      // Advances once per dwell.
      await page.clock.runFor(44_000);
      await expect(hero).toHaveAttribute('alt', `${genus} alba`);
      await page.clock.runFor(1_000);
      await expect(hero).toHaveAttribute('alt', `${genus} bella`);
      await expect(tiles).toHaveCount(9);
      await expect(exhibit.getByRole('link', { name: `Open dossier for ${genus} kimballiana` })).toBeVisible();
      expect(pageCursors).toEqual([null, 'fixture-page-2']);

      // A hidden tab stops the rotation; returning gives a full dwell.
      await setHidden(page, true);
      await page.clock.runFor(180_000);
      await expect(hero).toHaveAttribute('alt', `${genus} bella`);
      await setHidden(page, false);
      await page.clock.runFor(44_000);
      await expect(hero).toHaveAttribute('alt', `${genus} bella`);
      await page.clock.runFor(1_000);
      await expect(hero).toHaveAttribute('alt', `${genus} caudata`);

      // Reduced motion turns automatic rotation off and says so.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(exhibit).toContainText('Automatic rotation is off for reduced motion.');
      await page.clock.runFor(180_000);
      await expect(hero).toHaveAttribute('alt', `${genus} caudata`);
      await exhibit.scrollIntoViewIfNeeded();
      await capture(page, testInfo, `${size.label}-1-featured-genus`);

      // Tile to dossier: the link carries the taxon reference the server gave for that photograph.
      const synonymTile = exhibit.getByRole('link', { name: `Open dossier for ${genus} vetus` });
      const subject = encodeURIComponent(`${genus} vetus`);
      await expect(synonymTile).toHaveAttribute('href', `/species/${subject}?name=${subject}&dossierCandidate=2004`);
      await synonymTile.click();
      const standing = page.getByTestId('dossier-name-standing');
      await expect(standing).toHaveAttribute('data-name-standing', 'synonym');
      await expect(standing).toContainText(`Accepted name: ${genus} accepta. The name you followed, ${genus} vetus, is recorded as a synonym of it.`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${genus} accepta`);
      expect(dossierReads[0]).toBe('2004');
      const nomenclature = page.locator('[data-testid="dossier-section"][data-section-label="Nomenclature"]');
      await expect(nomenclature.getByTestId('evidence-state').first()).toHaveText('Available');
      await expect(nomenclature).toContainText(FIXTURE_SOURCE);
      const protologue = page.locator('[data-testid="dossier-section"][data-section-label="Protologue"]');
      await expect(protologue.getByTestId('evidence-state')).toHaveText('Unavailable');
      await expect(protologue).toContainText('Fixture: this section was not supplied.');
      const manifest = page.getByTestId('dossier-evidence-manifest');
      await expect(manifest).toContainText('Unreviewed pollination citations only; not reviewed pollination evidence.');
      await expect(manifest).toContainText('oc_graph.kg_edges:3');
      await expect(manifest).toContainText('distribution: not assessed');
      await expect(manifest).not.toContainText('Includes a reviewed pollination record.');
      await standing.scrollIntoViewIfNeeded();
      await capture(page, testInfo, `${size.label}-2-dossier-synonym-shown-as-synonym`);
      await nomenclature.scrollIntoViewIfNeeded();
      await capture(page, testInfo, `${size.label}-3-dossier-evidence-sections`);

      // A reference the server gives no dossier for is an explicit state with next steps, not a guess.
      await page.goBack();
      await expect(hero).toHaveAttribute('alt', `${genus} alba`);
      await exhibit.getByRole('link', { name: `Open dossier for ${genus} incerta` }).click();
      const refused = page.getByTestId('dossier-identity-unconfirmed');
      await expect(refused).toHaveAttribute('data-journey-state', 'absent');
      await expect(refused).toContainText('No evidence dossier is recorded under this exact name.');
      await expect(page.getByTestId('dossier-unavailable')).toHaveCount(0);
      await expect(refused.getByRole('button', { name: 'Try again' })).toBeVisible();
      await expect(refused.getByRole('link', { name: 'Search species' })).toHaveAttribute('href', '/species');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${genus} incerta`);
      await expect(page.getByTestId('dossier-name-standing')).toHaveCount(0);
      await expect(page.getByTestId('dossier-section')).toHaveCount(0);
      await expect(page.getByTestId('dossier-evidence-manifest')).toHaveCount(0);
      expect(dossierReads).toContain('2005');
      await refused.scrollIntoViewIfNeeded();
      await capture(page, testInfo, `${size.label}-4-dossier-identity-not-confirmed`);

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errors).toEqual([]);
    });

    test('a refused photograph read is a permission state with a next step, and no photograph is shown', async ({ page }, testInfo) => {
      await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
      await page.route('**/api/media/genus/**', route => new URL(route.request().url()).pathname.endsWith('/species-page')
        ? route.fulfill({ status: 403, json: { detail: 'Fixture: refused.' } })
        : route.fulfill({ json: { status: 'ok', items: [] } }));
      await page.goto('/homepage-recovery-preview#featured-genus');
      const exhibit = page.locator('#featured-genus');
      const state = exhibit.locator('[data-journey-state]');
      await expect(state).toHaveAttribute('data-journey-state', 'permission_required');
      await expect(state.getByRole('button', { name: 'Retry photographs' })).toBeVisible();
      await expect(state.getByRole('link', { name: /^Read the .+ record$/ })).toBeVisible();
      await expect(exhibit.locator('img')).toHaveCount(0);
      await exhibit.scrollIntoViewIfNeeded();
      await capture(page, testInfo, `${size.label}-5-photographs-permission-required`);
    });
  });
}
