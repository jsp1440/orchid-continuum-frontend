import { describe, expect, it } from 'vitest';
import { EVIDENCE_MANIFEST_SECTIONS, readEvidenceManifest } from './dossierEvidenceManifest';

/**
 * Fixtures shaped like oc.species-dossier.evidence-manifest.v1 (contract 1.0.0, a backend draft with
 * no mounted route). Every value is an invented test fixture, not scientific evidence.
 */
const group = { kind: 'fixture_kind', origin: 'fixture_origin', relation: null, dataset: null, review_state: 'unreviewed', claim_kind: null, record_count: 2, record_ids: ['fixture:1', 'fixture:2'], record_ids_truncated: false, citations: ['Fixture citation'] };
const absent = (section: string) => ({ section, state: 'absent', sources: [], served_record_count: 0, withheld: [], withheld_sources: [], is_evidence_of_absence: false, absent_meaning: 'no_record_for_this_section_in_the_sources_read' });
const manifest = () => ({
  schema: 'oc.species-dossier.evidence-manifest.v1', contract_version: '1.0.0',
  taxon: { accepted_taxon_ref: 'taxon:100', scientific_name: 'Ophrys prima', dossier_ref: 'calyx:200' },
  sources_read: ['fixture_source'],
  sections: EVIDENCE_MANIFEST_SECTIONS.map((section): Record<string, unknown> =>
    section === 'literature' ? { ...absent(section), state: 'present', sources: [group], served_record_count: 2, absent_meaning: null }
      : section === 'distribution' ? { ...absent(section), state: 'withheld', withheld: [{ reason: 'fixture_reason', record_count: 3 }], withheld_sources: [group], absent_meaning: null }
      : absent(section)),
  summary: { present: 1, absent: 9, withheld: 1 }, contradictions: [], records_outside_dossier_sections: {},
  fills_gaps: false, is_scientific_review: false,
});

describe('readEvidenceManifest', () => {
  it('keeps present, absent and withheld as three different states', () => {
    const read = readEvidenceManifest(manifest())!;
    expect(read.acceptedTaxonRef).toBe('taxon:100');
    expect(read.sections).toHaveLength(11);
    const by = Object.fromEntries(read.sections.map(section => [section.section, section]));
    expect(by.literature).toEqual({ section: 'literature', kind: 'present', servedRecordCount: 2, withheld: [],
      sources: [{ kind: 'fixture_kind', origin: 'fixture_origin', reviewState: 'unreviewed', recordCount: 2, citations: ['Fixture citation'] }] });
    expect(by.distribution).toEqual({ section: 'distribution', kind: 'withheld', withheld: [{ reason: 'fixture_reason', recordCount: 3 }] });
    expect(by.ecology).toEqual({ section: 'ecology', kind: 'absent' });
    expect(read.sections.filter(section => section.kind === 'absent')).toHaveLength(9);
  });
  const corrupt = (change: (m: ReturnType<typeof manifest>) => void) => { const m = manifest(); change(m); return readEvidenceManifest(m); };
  it('refuses a manifest that is not exactly this contract', () => {
    expect(corrupt(m => { m.schema = 'other'; })).toBeNull();
    expect(corrupt(m => { m.contract_version = '2.0.0'; })).toBeNull();
    expect(corrupt(m => { (m as { fills_gaps: boolean }).fills_gaps = true; })).toBeNull();
    expect(corrupt(m => { (m as { is_scientific_review: boolean }).is_scientific_review = true; })).toBeNull();
    expect(corrupt(m => { m.taxon.accepted_taxon_ref = '100'; })).toBeNull();
    expect(corrupt(m => { m.sources_read = []; })).toBeNull();
    expect(corrupt(m => { m.sections.pop(); })).toBeNull();
    expect(corrupt(m => { m.sections[1] = m.sections[0]; })).toBeNull();
    expect(readEvidenceManifest(null)).toBeNull();
  });
  it('never reads absence as evidence of absence, a sourceless section as present, or a failed read as absent', () => {
    expect(corrupt(m => { m.sections[0].is_evidence_of_absence = true; })).toBeNull();
    expect(corrupt(m => { m.sections[0].absent_meaning = null; })).toBeNull();
    expect(corrupt(m => { m.sections[0].state = 'unavailable'; })).toBeNull();
    const literature = EVIDENCE_MANIFEST_SECTIONS.indexOf('literature');
    expect(corrupt(m => { m.sections[literature].sources = []; })).toBeNull();
    expect(corrupt(m => { m.sections[literature].sources = [{ ...group, origin: '' }]; })).toBeNull();
    const distribution = EVIDENCE_MANIFEST_SECTIONS.indexOf('distribution');
    expect(corrupt(m => { m.sections[distribution].withheld = []; })).toBeNull();
  });
});

describe('evidence manifest 1.1.0', () => {
  const modern = () => {
    const m = manifest();
    m.contract_version = '1.1.0';
    m.sections.forEach(s => { s.state_qualifier = null; });
    const poll = m.sections[EVIDENCE_MANIFEST_SECTIONS.indexOf('pollinator_relationships')];
    Object.assign(poll, {
      state: 'present', state_qualifier: 'unreviewed_pollination_record_only',
      served_record_count: 2, absent_meaning: null,
      sources: [{ ...group, relation: 'cited_pollination_record' }],
    });
    return { m, poll };
  };
  it('keeps qualified unreviewed citations and source identifiers', () => {
    const { m } = modern();
    const section = readEvidenceManifest(m)?.sections.find(s => s.section === 'pollinator_relationships');
    expect(section).toMatchObject({ kind: 'present', stateQualifier: 'unreviewed_pollination_record_only',
      sources: [{ recordIds: ['fixture:1', 'fixture:2'], relation: 'cited_pollination_record' }] });
  });
  it('refuses missing, contradictory and misplaced qualifiers', () => {
    const { m, poll } = modern();
    delete poll.state_qualifier;
    expect(readEvidenceManifest(m)).toBeNull();
    poll.state_qualifier = 'reviewed_pollination_record';
    expect(readEvidenceManifest(m)).toBeNull();
    poll.state_qualifier = 'unreviewed_pollination_record_only';
    m.sections[0].state_qualifier = 'reviewed_pollination_record';
    expect(readEvidenceManifest(m)).toBeNull();
  });
});

describe.each(['1.0.0', '1.1.0'])('citation completeness for manifest %s', (version) => {
  const withCitations = (citations: unknown[]) => {
    const value = manifest();
    value.contract_version = version;
    if (version === '1.1.0') value.sections.forEach(section => { section.state_qualifier = null; });
    const literature = value.sections.find(section => section.section === 'literature')!;
    literature.sources = [{ ...group, citations }];
    return value;
  };

  it.each([null, 42, { text: 'second citation' }, ['second citation']])('rejects the entire manifest when a citation is malformed: %j', (malformed) => {
    expect(readEvidenceManifest(withCitations(['valid citation', malformed]))).toBeNull();
  });

  it('preserves every citation in a valid manifest', () => {
    const decoded = readEvidenceManifest(withCitations(['first citation', 'second citation']));
    expect(decoded?.sections.find(section => section.section === 'literature')).toMatchObject({
      kind: 'present', sources: [{ citations: ['first citation', 'second citation'] }],
    });
  });
});
