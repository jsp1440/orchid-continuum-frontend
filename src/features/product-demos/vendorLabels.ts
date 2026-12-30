import { SYNTHETIC_MARKER } from './synthetic';

/**
 * Synthetic vendor-label QR flow for the Conservatory (CONTINUE #1003; the
 * live tag resolver is backend #1145/#1171 behind `/api/conservatory/resolve`).
 *
 * A vendor label carries a short code:
 *
 *     OCV1-<vendor>-<plant ref>-<expiry YYMMDD>-<check>
 *
 * The check is a deterministic FNV-1a digest of the rest of the code. It
 * detects a mistyped or altered code; it is NOT a signature, because anyone
 * who can read this file can compute it. Real vendor labels must be signed
 * server-side with a secret the browser never sees. The demo says so on
 * screen.
 *
 * Resolution is exact or refused. A code is never matched approximately: a
 * near miss would attach one plant's history to another, which is the same
 * rule the live scan page states.
 *
 * Records here carry no locality of any kind: no coordinates, no collection
 * site, no grower address. Vendor labels travel with the plant to shows and
 * sales tables, so they must never carry a place.
 */

export const DEMO_LABEL_TODAY = '2026-12-10';

export type VendorPlantRecord = {
  ref: string;
  vendor: string;
  vendorName: string;
  /** Display text as the vendor labelled it. Not a resolved taxon. */
  labelText: string;
  demoAccession: string;
  /** Coarse, non-spatial provenance only. */
  provenance: string;
  /** The synthetic GrowMatch profile this plant is demonstrated against. */
  growMatchProfile: string;
  source: typeof SYNTHETIC_MARKER;
};

export const DEMO_VENDOR_PLANTS: VendorPlantRecord[] = [
  {
    ref: 'P01',
    vendor: 'SV1',
    vendorName: 'Synthetic Vendor SV-1',
    labelText: 'Demo profile: cool-growing',
    demoAccession: 'DEMO-2026-0001',
    provenance: 'Nursery-raised seedling (synthetic). Locality withheld.',
    growMatchProfile: 'cool',
    source: SYNTHETIC_MARKER,
  },
  {
    ref: 'P02',
    vendor: 'SV1',
    vendorName: 'Synthetic Vendor SV-1',
    labelText: 'Demo profile: warm-growing',
    demoAccession: 'DEMO-2026-0002',
    provenance: 'Division from a cultivated plant (synthetic). Locality withheld.',
    growMatchProfile: 'warm',
    source: SYNTHETIC_MARKER,
  },
  {
    ref: 'P03',
    vendor: 'SV2',
    vendorName: 'Synthetic Vendor SV-2',
    labelText: 'Demo profile: intermediate, sources disagree',
    demoAccession: 'DEMO-2026-0003',
    provenance: 'Flask-raised (synthetic). Locality withheld.',
    growMatchProfile: 'disputed',
    source: SYNTHETIC_MARKER,
  },
];

const CODE_PATTERN = /^OCV1-([A-Z0-9]{2,4})-(P[0-9]{2})-([0-9]{6})-([0-9A-Z]{6})$/;

/** FNV-1a 32-bit over the payload, rendered as 6 base-36 characters. */
export function checkFor(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).toUpperCase().padStart(6, '0').slice(-6);
}

/** YYYY-MM-DD -> YYMMDD. */
function compactDate(iso: string): string {
  return iso.slice(2).replace(/-/g, '');
}

function expandDate(yymmdd: string): string {
  return `20${yymmdd.slice(0, 2)}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
}

export function makeLabelCode(vendor: string, ref: string, expiresIso: string): string {
  const payload = `OCV1-${vendor}-${ref}-${compactDate(expiresIso)}`;
  return `${payload}-${checkFor(payload)}`;
}

/** Percent-decode, or keep the text as it is when it is not valid encoding (`%`, `%GG`, `%E0%A4`), so it is refused, not thrown. */
export function decodeOrKeep(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Normalise what a person typed or a camera read: trim, upper-case, and take the code out of a scan URL. */
export function normaliseScannedCode(raw: string): string {
  let value = raw.trim();
  const fromUrl = /\/conservatory\/scan\/([^?#\s]+)/.exec(value);
  if (fromUrl) value = decodeOrKeep(fromUrl[1]);
  return value.toUpperCase();
}

export type LabelResolution =
  | { status: 'resolved'; code: string; expires: string; plant: VendorPlantRecord }
  | { status: 'malformed' | 'tampered' | 'expired' | 'unknown'; code: string; message: string };

export function resolveLabelCode(
  raw: string,
  registry: VendorPlantRecord[] = DEMO_VENDOR_PLANTS,
  today: string = DEMO_LABEL_TODAY,
): LabelResolution {
  const code = normaliseScannedCode(raw);
  const match = CODE_PATTERN.exec(code);
  if (!match) {
    return {
      status: 'malformed',
      code,
      message: 'This is not a vendor label code. Check the characters, or scan the label again.',
    };
  }
  const [, vendor, ref, yymmdd, check] = match;
  const payload = `OCV1-${vendor}-${ref}-${yymmdd}`;
  if (checkFor(payload) !== check) {
    return {
      status: 'tampered',
      code,
      message: 'This code fails its integrity check. It was mistyped or altered, so no plant is shown.',
    };
  }
  const expires = expandDate(yymmdd);
  if (expires < today) {
    return {
      status: 'expired',
      code,
      message: `This label expired on ${expires}. Ask the vendor for a current label; an expired code is not resolved.`,
    };
  }
  const plant = registry.find((p) => p.vendor === vendor && p.ref === ref);
  if (!plant) {
    return {
      status: 'unknown',
      code,
      message: 'This code is well formed but no plant is registered under it. It was not matched approximately.',
    };
  }
  return { status: 'resolved', code, expires, plant };
}

/** Alter one character of the check so the demo can show a tampered code being refused. */
export function tamper(code: string): string {
  const last = code.slice(-1);
  return code.slice(0, -1) + (last === 'A' ? 'B' : 'A');
}

/** Coordinate-like text: decimal degrees, or degree/minute marks. */
const LOCALITY_PATTERN = /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}|\d+\s*°|\b(lat|lon|lng|latitude|longitude|gps)\b/i;

/** True when a record carries no precise locality in any field. */
export function carriesNoPreciseLocality(record: object): boolean {
  return !LOCALITY_PATTERN.test(JSON.stringify(record));
}
