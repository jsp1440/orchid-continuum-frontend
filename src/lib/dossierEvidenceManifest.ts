/**
 * Reader for `oc.species-dossier.evidence-manifest.v1` (contract versions 1.0.0 and 1.1.0).
 *
 * Status when this was written: a backend draft whose producer is not mounted on a
 * route, so the dossier page does not read it yet. This maps each of its eleven
 * sections onto the shared journey states so the page can show present, absent and
 * withheld as three different things when a route serves the manifest.
 *
 * It fails closed: anything that is not exactly this contract reads as null, and the
 * caller shows an unavailable state. Absence here is a statement about retrieval
 * ("no record for this section in the sources read"), never about the plant.
 */
export const EVIDENCE_MANIFEST_SCHEMA = 'oc.species-dossier.evidence-manifest.v1';
export const EVIDENCE_MANIFEST_VERSION = '1.1.0';
export const POLLINATION_QUALIFIERS = [
  'reviewed_pollination_record',
  'unreviewed_pollination_record_only',
  'no_pollination_record_visit_remark_or_association_only',
] as const;
export type PollinationQualifier = (typeof POLLINATION_QUALIFIERS)[number];
export const EVIDENCE_MANIFEST_SECTIONS = [
  'description_morphology', 'matrix_traits', 'mycorrhizal_relationships', 'pollinator_relationships', 'ecology',
  'distribution', 'cultivation', 'conservation', 'literature', 'glossary_terms', 'illustrations',
] as const;
export type EvidenceManifestSectionName = (typeof EVIDENCE_MANIFEST_SECTIONS)[number];

export type EvidenceManifestSource = { kind: string; origin: string; reviewState: string | null; recordCount: number; citations: string[]; recordIds?: string[]; relation?: string | null };
export type EvidenceManifestSection =
  | { section: EvidenceManifestSectionName; kind: 'present'; stateQualifier?: PollinationQualifier | null; servedRecordCount: number; sources: EvidenceManifestSource[]; withheld: { reason: string; recordCount: number }[] }
  | { section: EvidenceManifestSectionName; kind: 'absent' }
  | { section: EvidenceManifestSectionName; kind: 'withheld'; withheld: { reason: string; recordCount: number }[] };
export type EvidenceManifest = {
  acceptedTaxonRef: string;
  scientificName: string | null;
  dossierRef: string | null;
  contractVersion: string;
  sourcesRead: string[];
  sections: EvidenceManifestSection[];
};

export const ABSENT_SECTION_DETAIL =
  'No record for this section was in the sources read. That is not evidence that none exists.';

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const count = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

function readSources(value: unknown, modern: boolean): EvidenceManifestSource[] | null {
  if (!Array.isArray(value)) return null;
  const out: EvidenceManifestSource[] = [];
  for (const entry of value) {
    const source = record(entry);
    if (!source || typeof source.kind !== 'string' || !source.kind || typeof source.origin !== 'string' || !source.origin ||
        !count(source.record_count) || source.record_count < 1 || !Array.isArray(source.citations)) return null;
    if (modern && (!Array.isArray(source.record_ids) || source.record_ids.length < 1 ||
        !source.record_ids.every(id => typeof id === 'string' && id.length > 0) ||
        !(source.relation === null || typeof source.relation === 'string') ||
        !(source.review_state === null || typeof source.review_state === 'string') ||
        !source.citations.every(c => typeof c === 'string'))) return null;
    out.push({
      ...(modern ? { recordIds: source.record_ids as string[], relation: source.relation as string | null } : {}),
      kind: source.kind, origin: source.origin, recordCount: source.record_count,
      reviewState: typeof source.review_state === 'string' ? source.review_state : null,
      citations: source.citations.filter((citation): citation is string => typeof citation === 'string'),
    });
  }
  return out;
}

function readWithheld(value: unknown): { reason: string; recordCount: number }[] | null {
  if (!Array.isArray(value)) return null;
  const out: { reason: string; recordCount: number }[] = [];
  for (const entry of value) {
    const item = record(entry);
    if (!item || typeof item.reason !== 'string' || !item.reason || !count(item.record_count) || item.record_count < 1) return null;
    out.push({ reason: item.reason, recordCount: item.record_count });
  }
  return out;
}

export function readEvidenceManifest(payload: unknown): EvidenceManifest | null {
  const data = record(payload), taxon = record(data?.taxon);
  if (!data || data.schema !== EVIDENCE_MANIFEST_SCHEMA || (data.contract_version !== EVIDENCE_MANIFEST_VERSION && data.contract_version !== '1.0.0') ||
      data.fills_gaps !== false || data.is_scientific_review !== false || !taxon ||
      typeof taxon.accepted_taxon_ref !== 'string' || !/^taxon:[1-9][0-9]{0,18}$/.test(taxon.accepted_taxon_ref) ||
      !Array.isArray(data.sources_read) || data.sources_read.length < 1 ||
      !data.sources_read.every(source => typeof source === 'string') ||
      !Array.isArray(data.sections) || data.sections.length !== EVIDENCE_MANIFEST_SECTIONS.length) return null;
  const modern = data.contract_version === EVIDENCE_MANIFEST_VERSION;
  const sections: EvidenceManifestSection[] = [];
  for (const entry of data.sections) {
    const section = record(entry);
    // Sections are read by name and each must appear exactly once.
    const named = EVIDENCE_MANIFEST_SECTIONS.find(candidate => candidate === section?.section);
    if (!section || !named || sections.some(seen => seen.section === named) || section.is_evidence_of_absence !== false) return null;
    const sources = readSources(section.sources, modern), withheld = readWithheld(section.withheld);
    if (!sources || !withheld || !count(section.served_record_count)) return null;
    const qualified = named === 'pollinator_relationships' && section.state === 'present';
    const qualifier = POLLINATION_QUALIFIERS.find(q => q === section.state_qualifier);
    if (modern && (qualified ? !qualifier : section.state_qualifier !== null)) return null;
    if (modern && qualified) {
      const cited = sources.filter(s => s.relation === 'cited_pollination_record');
      const expected = cited.some(s => s.reviewState === 'reviewed') ? 'reviewed_pollination_record'
        : cited.length ? 'unreviewed_pollination_record_only'
        : 'no_pollination_record_visit_remark_or_association_only';
      if (qualifier !== expected) return null;
    }
    if (section.state === 'present') {
      // A served record without a named source is not shown as present.
      if (section.served_record_count < 1 || sources.length < 1) return null;
      sections.push({ section: named, kind: 'present', ...(modern ? { stateQualifier: qualifier ?? null } : {}), servedRecordCount: section.served_record_count, sources, withheld });
    } else if (section.state === 'withheld') {
      if (section.served_record_count !== 0 || withheld.length < 1) return null;
      sections.push({ section: named, kind: 'withheld', withheld });
    } else if (section.state === 'absent') {
      if (section.served_record_count !== 0 || sources.length || withheld.length ||
          section.absent_meaning !== 'no_record_for_this_section_in_the_sources_read') return null;
      sections.push({ section: named, kind: 'absent' });
    } else return null;
  }
  return {
    acceptedTaxonRef: taxon.accepted_taxon_ref,
    contractVersion: data.contract_version as string,
    dossierRef: typeof taxon.dossier_ref === 'string' ? taxon.dossier_ref : null,
    scientificName: typeof taxon.scientific_name === 'string' ? taxon.scientific_name : null,
    sourcesRead: data.sources_read as string[], sections,
  };
}
