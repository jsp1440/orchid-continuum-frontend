// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dossierRecordNumber, openedDossierRecord, recordOpenedDossier } from '@/lib/openedDossierRecord';

const KEY = 'oc-opened-dossier-records:v1';
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('openedDossierRecord', () => {
  it('returns the last record opened under exactly this name', () => {
    recordOpenedDossier({ taxon_id: 'calyx:682', accepted_name: 'Vanilla albida' });
    expect(openedDossierRecord('Vanilla albida')).toBe('682');
    recordOpenedDossier({ taxon_id: '46399', accepted_name: 'Vanilla albida' });
    expect(openedDossierRecord('Vanilla albida')).toBe('46399');
    for (const other of ['Vanilla', 'vanilla albida', 'Vanilla albida Blume', 'Vanilla planifolia', '__proto__']) {
      expect(openedDossierRecord(other), other).toBeNull();
    }
  });

  it('records nothing for an identity that is not a plain species name and a record number', () => {
    for (const identity of [
      null, undefined, {},
      { taxon_id: '682', accepted_name: 'Vanilla' },
      { taxon_id: '682', accepted_name: 'Vanilla × tahitensis' },
      { taxon_id: 'taxon:15738', accepted_name: 'Vanilla albida' },
      { taxon_id: '68 2', accepted_name: 'Vanilla albida' },
    ]) recordOpenedDossier(identity);
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it('ignores malformed or tampered storage, entry by entry', () => {
    window.sessionStorage.setItem(KEY, '{not json');
    expect(openedDossierRecord('Vanilla albida')).toBeNull();
    window.sessionStorage.setItem(KEY, JSON.stringify([['Vanilla albida', '../46399'], ['Orchis militaris', '47283'], 7]));
    expect(openedDossierRecord('Vanilla albida')).toBeNull();
    expect(openedDossierRecord('Orchis militaris')).toBe('47283');
  });

  it('stays silent when storage is unavailable, leaving the name ambiguous', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(() => recordOpenedDossier({ taxon_id: '682', accepted_name: 'Vanilla albida' })).not.toThrow();
    expect(openedDossierRecord('Vanilla albida')).toBeNull();
  });

  it('keeps a bounded number of species', () => {
    const name = (i: number) => `Vanilla ${'abcdefghijklmnopqrstuvwxyz'[i]}lbida`;
    for (let i = 0; i < 25; i += 1) recordOpenedDossier({ taxon_id: String(i + 1), accepted_name: name(i) });
    expect(openedDossierRecord(name(4))).toBeNull();
    expect(openedDossierRecord(name(5))).toBe('6');
    expect(openedDossierRecord(name(24))).toBe('25');
  });

  it('reads only plain record numbers', () => {
    expect(['682', 'calyx:682', 682, 'taxon:1', '', null, '-1'].map(dossierRecordNumber))
      .toEqual(['682', '682', '682', null, null, null, null]);
  });
});
