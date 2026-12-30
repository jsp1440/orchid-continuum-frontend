import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { encodeQr, formatBits, qrSvg, reedSolomon, QR_MAX_BYTES } from './qrEncode';
import {
  DEMO_VENDOR_PLANTS,
  carriesNoPreciseLocality,
  checkFor,
  makeLabelCode,
  normaliseScannedCode,
  resolveLabelCode,
  tamper,
} from './vendorLabels';
import { DEMO_LOCATIONS, DEMO_PROFILES, assessVariable, growMatch, profileById, summarise } from './growMatch';

describe('QR encoder', () => {
  it('computes the ISO 18004 Reed-Solomon example (version 1-M, "01234567")', () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(reedSolomon(data, 10)).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it('produces the standard format word for level M, mask 0', () => {
    expect(formatBits(0)).toBe(0b101010000010010);
  });

  it('picks the smallest version and draws the three finder patterns', () => {
    expect(encodeQr('HELLO')).toHaveLength(21);
    const url = 'https://orchid.example/conservatory/scan/OCV1-SV1-P01-270630-ABCDEF?demo=vendor';
    const m = encodeQr(url);
    expect(m.length).toBeGreaterThanOrEqual(33);
    const size = m.length;
    for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
      expect(m[r0][c0]).toBe(true);
      expect(m[r0 + 1][c0 + 1]).toBe(false);
      expect(m[r0 + 3][c0 + 3]).toBe(true);
    }
    expect(m[size - 8][8]).toBe(true); // dark module
  });

  it('refuses a payload beyond version 6', () => {
    expect(() => encodeQr('x'.repeat(QR_MAX_BYTES + 1))).toThrow(/too long/);
    expect(() => encodeQr('x'.repeat(QR_MAX_BYTES))).not.toThrow();
  });

  it('renders an SVG with a white background', () => {
    expect(qrSvg('A')).toMatch(/^<svg[^>]+viewBox="0 0 116 116"/);
  });
});

describe('vendor label codes', () => {
  const valid = makeLabelCode('SV1', 'P01', '2027-06-30');

  it('round-trips a current label to its plant', () => {
    expect(valid).toMatch(/^OCV1-SV1-P01-270630-[0-9A-Z]{6}$/);
    const result = resolveLabelCode(valid);
    expect(result.status).toBe('resolved');
    if (result.status === 'resolved') {
      expect(result.plant.demoAccession).toBe('DEMO-2026-0001');
      expect(result.expires).toBe('2027-06-30');
    }
  });

  it('accepts what a camera or a person produces: a scan URL, lower case, spaces', () => {
    expect(resolveLabelCode(`https://x.example/conservatory/scan/${valid}?demo=vendor`).status).toBe('resolved');
    expect(resolveLabelCode(`  ${valid.toLowerCase()} `).status).toBe('resolved');
    expect(normaliseScannedCode('/conservatory/scan/abc#frag')).toBe('ABC');
  });

  it('refuses a tampered code, including a changed plant reference with the old check', () => {
    expect(resolveLabelCode(tamper(valid)).status).toBe('tampered');
    const swapped = valid.replace('-P01-', '-P02-');
    expect(resolveLabelCode(swapped).status).toBe('tampered');
    const extended = valid.replace('-270630-', '-290630-');
    expect(resolveLabelCode(extended).status).toBe('tampered');
  });

  it('refuses an expired label even though it is authentic', () => {
    const expired = makeLabelCode('SV1', 'P01', '2026-11-30');
    const result = resolveLabelCode(expired);
    expect(result.status).toBe('expired');
    expect(result.status !== 'resolved' && result.message).toMatch(/expired on 2026-11-30/);
    // The expiry day itself is still valid.
    expect(resolveLabelCode(makeLabelCode('SV1', 'P01', '2026-12-10')).status).toBe('resolved');
  });

  it('refuses an unknown plant rather than matching a neighbour', () => {
    expect(resolveLabelCode(makeLabelCode('SV1', 'P09', '2027-06-30')).status).toBe('unknown');
    expect(resolveLabelCode(makeLabelCode('SV9', 'P01', '2027-06-30')).status).toBe('unknown');
  });

  it('refuses anything that is not a label code', () => {
    for (const raw of ['', 'hello', 'calyx:plant:123', 'OCV1-SV1-P01-270630', 'OCV2-SV1-P01-270630-ABCDEF']) {
      expect(resolveLabelCode(raw).status).toBe('malformed');
    }
  });

  it.each(['%', '%GG', '%E0%A4'])('refuses a scan URL ending in invalid encoding (%j) without throwing', (token) => {
    expect(normaliseScannedCode(`https://x.example/conservatory/scan/${token}`)).toBe(token);
    expect(resolveLabelCode(`https://x.example/conservatory/scan/${token}`).status).toBe('malformed');
  });

  it('uses a deterministic check', () => {
    expect(checkFor('OCV1-SV1-P01-270630')).toBe(checkFor('OCV1-SV1-P01-270630'));
    expect(checkFor('OCV1-SV1-P01-270630')).not.toBe(checkFor('OCV1-SV1-P01-270631'));
  });

  it('never carries precise locality in a registry record or a resolution', () => {
    for (const plant of DEMO_VENDOR_PLANTS) expect(carriesNoPreciseLocality(plant)).toBe(true);
    expect(carriesNoPreciseLocality(resolveLabelCode(valid))).toBe(true);
    // The guard itself catches what it is meant to.
    expect(carriesNoPreciseLocality({ note: 'found at -0.1807, -78.4678' })).toBe(false);
    expect(carriesNoPreciseLocality({ lat: 1 })).toBe(false);
    expect(carriesNoPreciseLocality({ note: '12° S' })).toBe(false);
  });
});

describe('GrowMatch rules', () => {
  const summaries = (profile: string) =>
    Object.fromEntries(growMatch(profileById(profile)!).map((m) => [m.location.id, m.summary]));

  it('derives every summary from explicit rules', () => {
    expect(summaries('cool')).toEqual({
      'loc-gh': 'strong_match',
      'loc-win': 'poor_match',
      'loc-shade': 'workable_with_caveats',
      'loc-tent': 'poor_match',
    });
    expect(summaries('warm')).toEqual({
      'loc-gh': 'poor_match',
      'loc-win': 'poor_match',
      'loc-shade': 'poor_match',
      'loc-tent': 'insufficient_evidence',
    });
    expect(summaries('disputed')).toEqual({
      'loc-gh': 'insufficient_evidence',
      'loc-win': 'poor_match',
      'loc-shade': 'insufficient_evidence',
      'loc-tent': 'insufficient_evidence',
    });
    expect(Object.values(summaries('unknown')).every((s) => s === 'insufficient_evidence')).toBe(true);
  });

  it('never resolves disagreeing sources into a pass', () => {
    const a = assessVariable(profileById('disputed')!, DEMO_LOCATIONS[0], 'temperature_c');
    expect(a.outcome).toBe('conflicting');
    expect(a.explanation).toMatch(/14–26 vs 18–30/);
  });

  it('keeps missing readings and missing evidence distinct', () => {
    const tent = DEMO_LOCATIONS.find((l) => l.id === 'loc-tent')!;
    expect(assessVariable(profileById('cool')!, tent, 'light_ppfd_umol_m2_s').reason).toBe('NO_CONDITION_RECORDED');
    expect(assessVariable(profileById('unknown')!, DEMO_LOCATIONS[0], 'temperature_c').reason).toBe('NO_REQUIREMENT_EVIDENCE');
    expect(assessVariable(profileById('unknown')!, tent, 'light_ppfd_umol_m2_s').reason).toBe('NO_CONDITION_AND_NO_REQUIREMENT');
  });

  it('reports which bound was crossed and by what reading', () => {
    const a = assessVariable(profileById('cool')!, DEMO_LOCATIONS.find((l) => l.id === 'loc-win')!, 'temperature_c');
    expect(a).toMatchObject({ outcome: 'outside', value: 24, breached: { bound: 'maximum', limit: 22 } });
  });

  it('lets a known incompatibility outrank thin evidence', () => {
    expect(summarise([
      { variable: 'temperature_c', outcome: 'outside', bounds: [], explanation: '' },
      { variable: 'relative_humidity_pct', outcome: 'unassessable', bounds: [], explanation: '' },
      { variable: 'light_ppfd_umol_m2_s', outcome: 'unassessable', bounds: [], explanation: '' },
    ])).toBe('poor_match');
  });

  it('keeps locations in the grower’s order and labels every range synthetic', () => {
    expect(growMatch(profileById('cool')!).map((m) => m.location.id)).toEqual(DEMO_LOCATIONS.map((l) => l.id));
    for (const profile of DEMO_PROFILES) {
      expect(profile.label).toMatch(/^Demo profile:/);
      for (const bounds of Object.values(profile.bounds)) {
        for (const b of bounds ?? []) expect(b.source).toMatch(/^Synthetic source \d+ \(illustrative, not cultivation evidence\)$/);
      }
    }
  });
});

describe('conservatory demo sources stay offline', () => {
  it('make no network or model call', () => {
    for (const file of ['qrEncode.ts', 'vendorLabels.ts', 'growMatch.ts', 'ConservatoryDemos.tsx']) {
      const source = readFileSync(resolve(process.cwd(), 'src/features/product-demos', file), 'utf8');
      expect(source, file).not.toMatch(/\bfetch\(|XMLHttpRequest|axios|WebSocket|sendBeacon|useApi|@\/lib\/api|supabase|openai|anthropic/i);
    }
  });
});
