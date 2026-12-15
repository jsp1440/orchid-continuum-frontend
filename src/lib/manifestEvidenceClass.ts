/**
 * Visitor-facing evidence class and review standing for one source of an
 * `oc.species-dossier.evidence-manifest.v1` section.
 *
 * The classes are the backend's own `relation` values (app/featured_genus/
 * kg_slice.py EDGE_SECTION), named in plain words and kept apart: a flower
 * visit is an observation of a visit, not pollination; a checklist remark that
 * names an insect is a remark, not an observation; an association is not a
 * cause. The manifest has no experimental-evidence or validated-causal-
 * attribution class, so nothing is ever labelled as one here, and an unknown
 * relation is shown as unclassified rather than mapped onto the nearest class.
 *
 * Review standing follows the same rule: only `reviewed` is reviewed. Anything
 * else — unreviewed, missing, or an unrecognised value — is a graph candidate
 * and is said to be one, never shown as an accepted fact.
 */
export type ManifestEvidenceClass =
  | 'cited_pollination_record'
  | 'observation_flower_visit'
  | 'checklist_remark'
  | 'association'
  | 'statement'
  | 'citation'
  | 'occurrence_aggregate'
  | 'unclassified';

const RELATION_CLASS: Record<string, ManifestEvidenceClass> = {
  cited_pollination_record: 'cited_pollination_record',
  cited_flower_visitation_record: 'observation_flower_visit',
  checklist_remark_names_an_insect: 'checklist_remark',
  pollinator_association: 'association',
  mycorrhizal_association: 'association',
  checklist_area_statement: 'statement',
  trait_statement: 'statement',
  protologue_citation: 'citation',
  occurrence_record_aggregate: 'occurrence_aggregate',
};

export const EVIDENCE_CLASS_LABEL: Record<ManifestEvidenceClass, string> = {
  cited_pollination_record: 'Cited pollination record (a pollination record that carries a citation; not a validated causal attribution)',
  observation_flower_visit: 'Observation: flower visit (a visit is not evidence of pollination)',
  checklist_remark: 'Checklist remark naming an insect (not an observation)',
  association: 'Association (co-occurrence or reported association; not a cause)',
  statement: 'Checklist or trait statement',
  citation: 'Name-publication citation',
  occurrence_aggregate: 'Aggregate of occurrence records',
  unclassified: 'Unclassified relation (shown as recorded, not interpreted)',
};

export function manifestEvidenceClass(relation: string | null | undefined): ManifestEvidenceClass {
  return relation && Object.prototype.hasOwnProperty.call(RELATION_CLASS, relation)
    ? RELATION_CLASS[relation]
    : 'unclassified';
}

export type ManifestReviewStanding = 'reviewed' | 'candidate';

export function manifestReviewStanding(reviewState: string | null | undefined): ManifestReviewStanding {
  return reviewState === 'reviewed' ? 'reviewed' : 'candidate';
}

export function manifestReviewLabel(reviewState: string | null | undefined): string {
  if (reviewState === 'reviewed') return 'Reviewed';
  if (reviewState === 'unreviewed') return 'Unreviewed graph candidate — not an accepted fact';
  return 'Review state unknown — graph candidate, not an accepted fact';
}

/** Shown once with every present manifest. */
export const EVIDENCE_CLASS_BOUNDARY =
  'Observation, association, cited record and causal attribution are different kinds of evidence and are kept apart. ' +
  'This manifest carries no experimental-evidence or validated-causal-attribution class, and nothing here is presented as one.';
