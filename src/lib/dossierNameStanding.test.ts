import { describe, expect, it } from 'vitest';
import { dossierNameStanding } from './dossierNameStanding';
import type { SpeciesDossierEnvelope } from './speciesDossier';

// Invented fixture names; none is a taxonomic statement.
const dossier = (identity: Partial<SpeciesDossierEnvelope['identity']>) =>
  ({ identity: { accepted_name: 'Masdevallia alba', display_name: 'Masdevallia alba',
    full_scientific_name: 'Masdevallia alba Test', synonyms: ['Masdevallia vetus', ' ', 'Masdevallia alba'],
    ...identity } }) as SpeciesDossierEnvelope;

describe('dossierNameStanding', () => {
  it('reports the accepted name when no name or the accepted name was followed', () => {
    expect(dossierNameStanding(dossier({}), null)).toEqual({ kind: 'accepted', acceptedName: 'Masdevallia alba', synonyms: ['Masdevallia vetus'] });
    expect(dossierNameStanding(dossier({}), 'masdevallia  ALBA').kind).toBe('accepted');
    expect(dossierNameStanding(dossier({}), 'Masdevallia alba Test').kind).toBe('accepted');
  });
  it('shows a followed synonym as a synonym of the accepted name, never as accepted', () => {
    expect(dossierNameStanding(dossier({}), 'Masdevallia vetus')).toEqual({
      kind: 'synonym', acceptedName: 'Masdevallia alba', followedName: 'Masdevallia vetus', synonyms: ['Masdevallia vetus'],
    });
  });
  it.each(['display_name', 'full_scientific_name'] as const)(
    'prefers an explicit synonym when %s also matches it',
    (alias) => {
      expect(dossierNameStanding(dossier({ [alias]: 'Masdevallia vetus' }), 'masdevallia  VETUS')).toEqual({
        kind: 'synonym', acceptedName: 'Masdevallia alba', followedName: 'Masdevallia vetus', synonyms: ['Masdevallia vetus'],
      });
    },
  );
  it('does not guess: no dossier, no accepted name, or an unlisted name is unconfirmed', () => {
    expect(dossierNameStanding(null, 'Masdevallia alba')).toEqual({ kind: 'unconfirmed' });
    expect(dossierNameStanding(dossier({ accepted_name: '  ' }), 'Masdevallia alba')).toEqual({ kind: 'unconfirmed' });
    expect(dossierNameStanding(dossier({}), 'Masdevallia alba var. minor')).toEqual({ kind: 'unconfirmed' });
    expect(dossierNameStanding(dossier({ synonyms: undefined as unknown as string[] }), 'Masdevallia vetus')).toEqual({ kind: 'unconfirmed' });
  });
});
