import type { DossierSection, EvidenceReceipt } from '@/lib/speciesDossier';

export type DossierGraphRelation = {
  relation: string;
  label: string;
  /** How the graph classes the row and whether anyone reviewed it, in the backend's own words. */
  standing: string[];
  receipt: EvidenceReceipt;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const words = (value: unknown) => text(value).replace(/_/g, ' ');

/**
 * The dossier's graph relations, each with its own receipt, or null when they cannot be paired.
 *
 * The backend emits one receipt per item in the same order and appends any withheld-conflict
 * receipts after them. An item without a relation or a label, or fewer receipts than items, means
 * a row could be shown with another row's source, so nothing is paired.
 */
export function dossierGraphRelations(section: DossierSection | undefined): DossierGraphRelation[] | null {
  if (!Array.isArray(section?.items) || !Array.isArray(section.receipts)) return null;
  const { items, receipts } = section;
  if (section.state === 'unavailable' || items.length === 0 || receipts.length < items.length) return null;
  const relations = items.map((item, i): DossierGraphRelation => {
    const confidence = words(item.confidence_label);
    return {
      relation: words(item.edge_type),
      label: text(item.display_label),
      standing: [
        words(item.evidence_class),
        confidence === 'unreviewed' ? confidence : confidence && `graph confidence ${confidence}`,
      ].filter(Boolean),
      receipt: receipts[i],
    };
  });
  return relations.every(({ relation, label }) => relation && label) ? relations : null;
}
