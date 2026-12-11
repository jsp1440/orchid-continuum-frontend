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
  it('does not guess: no dossier, no accepted name, or an unlisted name is unconfirmed', () => {
    expect(dossierNameStanding(null, 'Masdevallia alba')).toEqual({ kind: 'unconfirmed' });
    expect(dossierNameStanding(dossier({ accepted_name: '  ' }), 'Masdevallia alba')).toEqual({ kind: 'unconfirmed' });
    expect(dossierNameStanding(dossier({}), 'Masdevallia alba var. minor')).toEqual({ kind: 'unconfirmed' });
    expect(dossierNameStanding(dossier({ synonyms: undefined as unknown as string[] }), 'Masdevallia vetus')).toEqual({ kind: 'unconfirmed' });
  });
  it('prefers an explicitly recorded synonym over the display_name and full_scientific_name aliases', () => {
    // Review r4878090145: a synonym the envelope also carries as display_name must not be
    // reported as the accepted name.
    const viaDisplay = dossier({ display_name: 'Masdevallia vetus' });
    expect(dossierNameStanding(viaDisplay, 'Masdevallia vetus')).toEqual({
      kind: 'synonym', acceptedName: 'Masdevallia alba', followedName: 'Masdevallia vetus', synonyms: ['Masdevallia vetus'],
    });
    const viaFullName = dossier({ full_scientific_name: 'Masdevallia vetus' });
    expect(dossierNameStanding(viaFullName, 'masdevallia  VETUS')).toEqual({
      kind: 'synonym', acceptedName: 'Masdevallia alba', followedName: 'Masdevallia vetus', synonyms: ['Masdevallia vetus'],
    });
  });
  it('still reports the accepted name first, and an unknown name as unconfirmed, when aliases collide with synonyms', () => {
    const colliding = dossier({ display_name: 'Masdevallia vetus', full_scientific_name: 'Masdevallia vetus' });
    expect(dossierNameStanding(colliding, 'Masdevallia alba')).toEqual({ kind: 'accepted', acceptedName: 'Masdevallia alba', synonyms: ['Masdevallia vetus'] });
    expect(dossierNameStanding(colliding, null).kind).toBe('accepted');
    expect(dossierNameStanding(colliding, 'Masdevallia ignota')).toEqual({ kind: 'unconfirmed' });
    // A display or full-name alias that is not a recorded synonym still counts as the accepted name.
    expect(dossierNameStanding(dossier({ display_name: 'Masdevallia alba Hort.' }), 'Masdevallia alba Hort.').kind).toBe('accepted');
  });
});
