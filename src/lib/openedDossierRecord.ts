import { resolveSpeciesDossierCanonicalSubject } from '@/lib/speciesDossierAtlasNavigation';

/**
 * Which dossier record this visitor opened for a species, for this tab only.
 *
 * Some exact species names are held by more than one dossier record. The resolver rightly answers
 * `ambiguous` for them, and the visitor (or the photograph they followed) says which record is
 * meant. The Atlas and Calyx addresses carry only the name, so that answer used to be lost one
 * step later and the visitor was told to choose again.
 *
 * What this is not:
 * - not evidence, and not a decision that one record is right: it is where this visitor was;
 * - not proof of identity: a reader passes the number back through
 *   `resolveDossierForSubjectOutcome`, which still refuses a record that is not this exact species;
 * - not part of any address or of the context sent to Calyx. Those contracts exclude record
 *   numbers on purpose.
 *
 * With nothing recorded, or with storage unavailable, the name simply stays ambiguous.
 */
const KEY = 'oc-opened-dossier-records:v1';
const MAX_RECORDS = 20;

/** The number of a dossier record, without the `calyx:` prefix, or null when it is not one. */
export function dossierRecordNumber(taxonId: unknown): string | null {
  const id = String(taxonId ?? '').replace(/^calyx:/, '');
  return /^\d{1,18}$/.test(id) ? id : null;
}

function read(): Array<[string, string]> {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is [string, string] =>
      Array.isArray(entry) && typeof entry[0] === 'string' && dossierRecordNumber(entry[1]) !== null);
  } catch {
    return [];
  }
}

/** Record the dossier now on screen as the one opened for its accepted species name. */
export function recordOpenedDossier(identity: { taxon_id?: unknown; accepted_name?: unknown } | null | undefined): void {
  const taxon = resolveSpeciesDossierCanonicalSubject({ acceptedName: identity?.accepted_name })?.taxon;
  const id = dossierRecordNumber(identity?.taxon_id);
  if (!taxon || !id) return;
  try {
    const entries: Array<[string, string]> = [...read().filter(([name]) => name !== taxon), [taxon, id]];
    window.sessionStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX_RECORDS)));
  } catch {
    // Storage can be unavailable or full. The name then stays ambiguous, as before.
  }
}

/** The record this visitor last opened under exactly this species name, or null. A candidate only. */
export function openedDossierRecord(taxon: string): string | null {
  return read().find(([name]) => name === taxon)?.[1] ?? null;
}
