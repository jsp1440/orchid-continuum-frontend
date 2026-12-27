import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { dossierGraphRelations } from '@/lib/dossierGraphRelations';
import type { DossierSection, EvidenceReceipt } from '@/lib/speciesDossier';
import DossierGraphRelations from './DossierGraphRelations';

const receipt = (n: number) => ({ source_id: 'oc_globi.interaction_edges', record_id: String(n) }) as EvidenceReceipt;
const item = (n: number, overrides: Record<string, unknown> = {}) => ({
  edge_type: 'host_of', display_label: `Exemplum ${n}`, evidence_class: 'source_cited', confidence_label: 'unreviewed', ...overrides,
});
const section = (items: Record<string, unknown>[], receipts: EvidenceReceipt[], state = 'available') =>
  ({ state, summary: null, unavailable_reason: null, items, receipts }) as unknown as DossierSection;

describe('dossier graph relations', () => {
  it('shows each relation with its own source record and review standing', () => {
    const html = renderToStaticMarkup(
      <DossierGraphRelations relations={dossierGraphRelations(section([item(1), item(2)], [receipt(403), receipt(404)]))!} />,
    );
    expect(html).toMatch(/host of: <strong[^>]*>Exemplum 1<\/strong>.*?source cited · unreviewed · Source: oc_globi\.interaction_edges, record 403/);
    expect(html).toMatch(/Exemplum 2<\/strong>.*?record 404/);
    expect(html).not.toContain('<details');
  });

  it('keeps every relation reachable when there are many', () => {
    const all = Array.from({ length: 70 }, (_, n) => n);
    const html = renderToStaticMarkup(
      <DossierGraphRelations relations={dossierGraphRelations(section(all.map((n) => item(n)), all.map(receipt)))!} />,
    );
    expect(html).toContain('Show 62 more recorded relations');
    expect(html.match(/data-testid="dossier-graph-relation"/g)).toHaveLength(70);
  });

  it('never pairs a relation with a source it cannot be sure of', () => {
    expect(dossierGraphRelations(section([item(1), item(2)], [receipt(1)]))).toBeNull();
    expect(dossierGraphRelations(section([item(1, { display_label: null })], [receipt(1)]))).toBeNull();
    expect(dossierGraphRelations(section([{ excerpt: 'text' }], [receipt(1)]))).toBeNull();
    expect(dossierGraphRelations(section([item(1)], [receipt(1)], 'unavailable'))).toBeNull();
    expect(dossierGraphRelations(undefined)).toBeNull();
  });
});
