import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * Featured Genus → Species Dossier → Atlas → Calyx, at iPad width, on the mounted production build.
 *
 * FIXTURE RESULTS, NOT LIVE PROOF. The photograph page, the dossier and the evidence manifest are
 * recorded-shape fixtures (`oc.featured-genus.species-photo-page.v1`, `oc-species-dossier-v1`,
 * `oc.species-dossier.evidence-manifest.v1`), labelled as fixtures; the Atlas reads go to the local
 * reference backend this suite starts. Every name and value here is invented and none is scientific
 * evidence. The spec proves what this client does with those shapes, not what the deployed backend returns.
 *
 * The dossier fixture lists the followed name as an explicit synonym AND carries it as display_name:
 * the #1034 review case. The page must still say "synonym", and every later step must carry the
 * accepted name, never the followed synonym.
 */
const FIXTURE_SOURCE = 'Test fixture; not scientific evidence';
const EPITHETS = ['alba', 'bella', 'caudata', 'vetus', 'incerta', 'flava', 'gracilis', 'hirtzii', 'ignea', 'jucunda'];
const IPAD = { width: 820, height: 1180 };

const svg = (label: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#c9d3c0"/>` +
  `<text x="200" y="150" text-anchor="middle" font-family="sans-serif" font-size="20">TEST FIXTURE IMAGE ${label}</text></svg>`;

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
  const unavailable = { state: 'unavailable', summary: null, items: [], receipts: [], unavailable_reason: 'Fixture: not supplied.' };
  const sections = Object.fromEntries(['protologue', 'type_material', 'historical_media', 'living_media', 'morphology',
    'distribution', 'ecology', 'phenology', 'pollinators', 'mycorrhizae', 'conservation', 'literature', 'cultivation',
    'knowledge_graph', 'calyx_narrative', 'research_gaps'].map((key) => [key, unavailable]));
  return {
    contract_version: 'oc-species-dossier-v1', generated_at: '2026-01-01T00:00:00.000Z',
    identity: {
      taxon_id: '2004',
      // the review case: the followed synonym is also the display name
      display_name: `${genus} vetus`, full_scientific_name: `${genus} accepta`,
      accepted_name: `${genus} accepta`, authorship: null, rank: 'species', genus, specific_epithet: 'accepta',
      taxonomic_status: 'fixture_identity_only', synonyms: [`${genus} vetus`],
    },
    graph_identity: { status: 'available', link_state: 'linked', older_id: '2004', kg_node_id: 100, canonical_key: 'taxon:8004', canonical_key_kind: 'backbone_row', accepted_name: `${genus} accepta` },
    nomenclature: {
      state: 'available', summary: 'Fixture nomenclature summary; not scientific evidence.', items: [],
      receipts: [{ source_id: 'fixture', source_name: FIXTURE_SOURCE, source_url: null, record_id: null, retrieved_at: null,
        license: 'Fixture licence', attribution: 'Fixture attribution', evidence_state: 'available', confidence: null, notes: null }],
      unavailable_reason: null,
    },
    ...sections,
    atlas: { contract_version: 'oc-species-atlas-v1', taxon_id: '2004', generated_at: '2026-01-01T00:00:00.000Z', layers: [], unavailable_layers: ['all'], provenance: [] },
    related_species: [], matrix_url: '', partner_references: [], provenance: [],
  };
}

function manifest(genus: string) {
  const names = ['description_morphology', 'matrix_traits', 'mycorrhizal_relationships', 'pollinator_relationships', 'ecology',
    'distribution', 'cultivation', 'conservation', 'literature', 'glossary_terms', 'illustrations'];
  return {
    schema: 'oc.species-dossier.evidence-manifest.v1', contract_version: '1.1.0',
    taxon: { accepted_taxon_ref: 'taxon:8004', dossier_ref: 'calyx:2004', scientific_name: `${genus} accepta` },
    fills_gaps: false, is_scientific_review: false,
    sources_read: ['graph relationship facet: flower_visitation'],
    sections: names.map((section) => section === 'pollinator_relationships' ? {
      section, state: 'present', state_qualifier: 'unreviewed_pollination_record_only',
      served_record_count: 1, is_evidence_of_absence: false, withheld: [],
      sources: [{ kind: 'knowledge_graph_edge', origin: FIXTURE_SOURCE, relation: 'cited_pollination_record',
        record_count: 1, review_state: 'unreviewed', record_ids: ['oc_graph.kg_edges:3'], citations: [] }],
    } : { section, state: 'absent', state_qualifier: null, served_record_count: 0, is_evidence_of_absence: false,
      absent_meaning: 'no_record_for_this_section_in_the_sources_read', sources: [], withheld: [] }),
  };
}

async function serveFixtures(page: Page, genusOf: () => string, dossierReads: string[]) {
  await page.route('**/*', (route) => (['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()));
  await page.route('https://example.org/*.png', (route) => route.fulfill({ contentType: 'image/svg+xml', body: svg(new URL(route.request().url()).pathname.slice(1, -4)) }));
  await page.route('**/api/media/genus/**', (route) => {
    const url = new URL(route.request().url());
    const [, encoded, suffix] = url.pathname.match(/^\/api\/media\/genus\/([^/]+)(?:\/(species-page))?$/)!;
    const genus = decodeURIComponent(encoded);
    if (suffix !== 'species-page') return route.fulfill({ json: { status: 'ok', requested_genus: genus, accepted_genus: genus, items: [] } });
    return route.fulfill({ json: { schema: 'oc.featured-genus.species-photo-page.v1', accepted_genus: genus,
      items: EPITHETS.map((e, i) => photoRow(genus, e, i)), page: { limit: 10, next_cursor: null } } });
  });
  await page.route('**/api/species/**', (route) => route.fulfill({ status: 404, json: { detail: 'Fixture: no public record.' } }));
  await page.route('**/api/mycorrhizal/**', (route) => route.fulfill({ status: 404, json: { detail: 'Fixture: no record.' } }));
  await page.route('**/api/platform/federation/resolve-species**', (route) => route.fulfill({ json: {
    status: 'unresolved', incoming_name: null, matched_name: null, match_state: 'none', taxon_id: null,
    canonical_dossier_url: null, candidates: [], partner_slug: null, reciprocal_source_url: null, explanation: 'Fixture: no federation source.' } }));
  await page.route('**/api/platform/species/*/evidence-manifest**', (route) => route.fulfill({ json: manifest(genusOf()) }));
  await page.route('**/api/platform/species/*/dossier', (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-2)!);
    dossierReads.push(id);
    const genus = genusOf();
    // The dossier is served under its reference and under its ACCEPTED name only; never under the synonym.
    return id === '2004' || id === `${genus} accepta`
      ? route.fulfill({ json: dossierFixture(genus) })
      : route.fulfill({ status: 404, json: { detail: 'Fixture: no dossier for this reference.' } });
  });
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  const body = await page.screenshot({ animations: 'disabled' });
  await testInfo.attach(name, { body, contentType: 'image/png' });
  const dir = process.env.E2E_EVIDENCE_DIR;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ animations: 'disabled', path: path.join(dir, `${name}.png`) });
  }
}

test.describe(`ipad ${IPAD.width}x${IPAD.height}`, () => {
  test.use({ viewport: IPAD, deviceScaleFactor: 2 });

  test('one accepted species from the Featured Genus tile through Dossier, Atlas and Calyx (fixture results)', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let genus = '';
    const dossierReads: string[] = [];
    await serveFixtures(page, () => genus, dossierReads);
    await page.goto('/');
    await page.getByRole('link', { name: /Begin with a living genus/ }).click();
    await expect(page).toHaveURL(/\/#featured-genus$/);

    // 1. Featured Genus: follow the tile whose name the dossier lists as a synonym.
    const exhibit = page.locator('#featured-genus');
    genus = (await exhibit.locator('h2').innerText()).trim();
    const accepted = `${genus} accepta`;
    const tile = exhibit.getByRole('link', { name: `Open dossier for ${genus} vetus` });
    await tile.scrollIntoViewIfNeeded();
    await capture(page, testInfo, 'ipad-journey-1-featured-genus');
    await tile.click();

    // 2. Species Dossier: the followed name is a synonym even though display_name carries it.
    const standing = page.getByTestId('dossier-name-standing');
    await expect(standing).toHaveAttribute('data-name-standing', 'synonym');
    await expect(standing).toContainText(`Accepted name: ${accepted}. The name you followed, ${genus} vetus, is recorded as a synonym of it.`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(accepted);
    expect(dossierReads[0]).toBe('2004');
    const nomenclature = page.locator('[data-testid="dossier-section"][data-section-label="Nomenclature"]');
    await expect(nomenclature.getByTestId('evidence-state').first()).toHaveText('Available');
    const dossierManifest = page.getByTestId('dossier-evidence-manifest');
    await expect(dossierManifest).toContainText('Unreviewed pollination citations only; not reviewed pollination evidence.');
    await standing.scrollIntoViewIfNeeded();
    await capture(page, testInfo, 'ipad-journey-2-dossier-synonym-standing');

    // 3. Atlas: scoped to the accepted species, with an explicit (non-loading) state.
    const atlasLink = page.getByRole('link', { name: 'View on Atlas' });
    await expect(atlasLink).toHaveAttribute('href', `/atlas?species=${encodeURIComponent(accepted).replace(/%20/g, '+')}`);
    await atlasLink.click();
    const scope = page.getByTestId('atlas-species-scope');
    await expect(scope).toContainText(accepted);
    await expect(scope).not.toContainText(`${genus} vetus`);
    await expect(scope).not.toHaveAttribute('data-scope-state', 'loading', { timeout: 60_000 });
    const atlasState = await scope.getAttribute('data-scope-state');
    expect(['present', 'none_in_records_read', 'unavailable']).toContain(atlasState);
    testInfo.annotations.push({ type: 'atlas-scope-state (reference backend, not live)', description: String(atlasState) });
    await scope.scrollIntoViewIfNeeded();
    await capture(page, testInfo, 'ipad-journey-3-atlas-species-scope');

    // 4. Calyx: the same accepted species arrives as navigation context, with its evidence read directly.
    await scope.getByRole('link', { name: 'Ask Calyx about this species' }).click();
    await expect(page).toHaveURL(/\/calyx\?/);
    const handoff = page.getByRole('region', { name: 'Atlas species handoff context' });
    await expect(handoff).toContainText('Continuing from the Atlas species view');
    await expect(handoff).toContainText(`Subject: ${accepted}`);
    await expect(handoff).toContainText('not what has been established');
    const evidence = page.getByTestId('calyx-species-evidence');
    await expect(evidence).toContainText(`Supporting evidence the Continuum holds for ${accepted}`);
    await expect(evidence.getByTestId('calyx-species-evidence-dossier-link')).toHaveText(`Open the Species Dossier for ${accepted}`);
    await expect(evidence).toContainText('Unreviewed pollination citations only; not reviewed pollination evidence.');
    await expect(evidence).not.toContainText('Includes a reviewed pollination record.');
    await expect(page.locator('body')).not.toContainText(`Subject: ${genus} vetus`);
    expect(dossierReads).toContain(accepted);
    expect(dossierReads).not.toContain(`${genus} vetus`);
    await evidence.scrollIntoViewIfNeeded();
    await capture(page, testInfo, 'ipad-journey-4-calyx-species-evidence');

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('an unknown species reaching Calyx stays unconfirmed, with an explicit missing-evidence state (fixture results)', async ({ page }, testInfo) => {
    let genus = '';
    const dossierReads: string[] = [];
    await serveFixtures(page, () => genus, dossierReads);
    await page.goto('/homepage-recovery-preview#featured-genus');
    genus = (await page.locator('#featured-genus h2').innerText()).trim();
    const unknown = `${genus} incognita`;
    await page.goto(`/atlas?species=${encodeURIComponent(unknown)}`);
    const scope = page.getByTestId('atlas-species-scope');
    await expect(scope).toContainText(unknown);
    await scope.getByRole('link', { name: 'Ask Calyx about this species' }).click();
    const missing = page.getByTestId('calyx-species-evidence-unconfirmed');
    await expect(missing).toContainText('No evidence dossier is recorded under this exact name.');
    await expect(page.getByTestId('calyx-species-evidence-dossier-link')).toHaveCount(0);
    await expect(page.getByTestId('dossier-evidence-manifest')).toHaveCount(0);
    await missing.scrollIntoViewIfNeeded();
    await capture(page, testInfo, 'ipad-journey-5-calyx-unknown-species-unconfirmed');
  });
});

test('direct visitor URLs reload as the SPA and API requests stay on the reference backend', async ({ page }) => {
  const backend = process.env.REFERENCE_BACKEND_URL;
  const observed: URL[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (/^\/(api\/|atlas\/public\/)/.test(url.pathname)) observed.push(url);
    return url.origin === backend || url.origin === process.env.E2E_APP_URL ? route.continue() : route.abort();
  });
  for (const path of ['/homepage-recovery-preview', '/species/Example%20alba?name=Example%20alba',
    '/atlas?species=Example%20alba', '/calyx', '/knowledge-graph?genus=Example']) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    expect(response?.headers()['content-type']).toContain('text/html');
    await expect(page.locator('#root')).not.toBeEmpty();
    if (path === '/homepage-recovery-preview') {
      await expect.poll(() => observed.some(u => u.pathname.startsWith('/api/media/genus/'))).toBe(true);
    }
    if (path.startsWith('/atlas?')) {
      await expect.poll(() => observed.some(u => u.pathname === '/atlas/public/occurrences' && u.searchParams.get('genus') === 'Example')).toBe(true);
    }
  }
  expect(observed.filter(u => u.origin !== backend).map(u => u.origin)).toEqual([]);
});
