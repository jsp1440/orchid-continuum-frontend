import { describe, expect, it } from 'vitest';

import {
  EVIDENCE_CLASS_BOUNDARY,
  EVIDENCE_CLASS_LABEL,
  manifestEvidenceClass,
  manifestReviewLabel,
  manifestReviewStanding,
} from '@/lib/manifestEvidenceClass';

describe('manifest evidence classes', () => {
  it('keeps observation, association, cited record and remark apart', () => {
    expect(manifestEvidenceClass('cited_pollination_record')).toBe('cited_pollination_record');
    expect(manifestEvidenceClass('cited_flower_visitation_record')).toBe('observation_flower_visit');
    expect(manifestEvidenceClass('checklist_remark_names_an_insect')).toBe('checklist_remark');
    expect(manifestEvidenceClass('pollinator_association')).toBe('association');
    expect(manifestEvidenceClass('mycorrhizal_association')).toBe('association');
    expect(manifestEvidenceClass('occurrence_record_aggregate')).toBe('occurrence_aggregate');
  });

  it('never upgrades an unknown or prototype-named relation', () => {
    for (const relation of ['validated_causal_attribution', 'toString', '__proto__', 'constructor', '', null, undefined]) {
      expect(manifestEvidenceClass(relation)).toBe('unclassified');
    }
  });

  it('labels a cited pollination record as not a causal attribution and a visit as not pollination', () => {
    expect(EVIDENCE_CLASS_LABEL.cited_pollination_record).toMatch(/not a validated causal attribution/);
    expect(EVIDENCE_CLASS_LABEL.observation_flower_visit).toMatch(/not evidence of pollination/);
    expect(EVIDENCE_CLASS_BOUNDARY).toMatch(/no experimental-evidence or validated-causal-attribution class/);
  });

  it('treats everything but an explicit review as a graph candidate', () => {
    expect(manifestReviewStanding('reviewed')).toBe('reviewed');
    for (const state of ['unreviewed', 'REVIEWED', 'accepted', '', null, undefined]) {
      expect(manifestReviewStanding(state)).toBe('candidate');
    }
    expect(manifestReviewLabel('reviewed')).toBe('Reviewed');
    expect(manifestReviewLabel('unreviewed')).toMatch(/not an accepted fact/);
    expect(manifestReviewLabel(null)).toMatch(/Review state unknown.*not an accepted fact/);
  });
});
