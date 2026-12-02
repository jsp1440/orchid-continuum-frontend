import { normalizeFeaturedTaxonGenus, type FeaturedTaxonContinuum } from '@/lib/featuredTaxonContinuum';

export type PublicCalyxContinuumStatus = 'loading' | 'ready' | 'unavailable';

export type PublicCalyxRelationshipId = 'pollinators' | 'fungi' | 'geography';

export type PublicCalyxRelationshipState =
  | 'loading'
  | 'documented'
  | 'unknown'
  | 'unavailable';

export type PublicCalyxRelationshipContext = {
  id: PublicCalyxRelationshipId;
  label: string;
  state: PublicCalyxRelationshipState;
  count: number | null;
};

export type PublicCalyxGuideModel = {
  genus: string;
  continuumStatus: PublicCalyxContinuumStatus;
  atlasTheme: {
    id: null;
    label: 'No theme selected on homepage';
  };
  evidence: {
    knownDomains: string[];
    gapDomains: string[];
    state: 'loading' | 'available' | 'gaps' | 'unavailable';
  };
  relationships: PublicCalyxRelationshipContext[];
  provenance: 'canonical-continuum' | 'not-available';
};

export type PublicCalyxPrompt = {
  label: string;
  relationship: PublicCalyxRelationshipId | 'evidence';
  question: string;
};

const DOMAIN_LABELS: Record<string, string> = {
  taxonomy: 'taxonomy',
  media: 'media',
  occurrences: 'occurrence geography',
  traits: 'traits',
  literature: 'literature',
  pollinators: 'pollinators',
  conservation: 'conservation',
};

const RELATIONSHIPS: ReadonlyArray<{
  id: PublicCalyxRelationshipId;
  label: string;
  key: 'pollinators' | 'fungi' | 'geography';
}> = [
  { id: 'pollinators', label: 'Pollinators', key: 'pollinators' },
  { id: 'fungi', label: 'Fungi', key: 'fungi' },
  { id: 'geography', label: 'Place', key: 'geography' },
];

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function sameGenus(value: unknown, genus: string): boolean {
  if (typeof value !== 'string') return false;
  const candidate = value.trim();
  try {
    // Case is presentation only; both subjects must still pass the canonical bound.
    return normalizeFeaturedTaxonGenus(candidate.charAt(0).toUpperCase() + candidate.slice(1))
      .toLowerCase() === genus.toLowerCase();
  } catch {
    return false;
  }
}

function validCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function relationshipContext(
  status: PublicCalyxContinuumStatus,
  relationships: Record<string, unknown> | null,
  key: PublicCalyxRelationshipId,
): Pick<PublicCalyxRelationshipContext, 'state' | 'count'> {
  const unavailable = { state: 'unavailable', count: null } as const;
  if (status === 'loading') return { state: 'loading', count: null };
  if (status !== 'ready' || !relationships) return unavailable;
  const node = record(relationships[key]);
  if (!node || typeof node.hasData !== 'boolean') return unavailable;
  if (node.status !== undefined && (typeof node.status !== 'string' || !['available', 'empty', 'unavailable'].includes(node.status))) return unavailable;
  if (node.status === 'unavailable') return unavailable;
  if (node.count !== null && !validCount(node.count)) return unavailable;
  if (node.hasData) {
    if (node.status === 'empty' || node.count === 0) return unavailable;
    return { state: 'documented', count: node.count as number | null };
  }
  // An explicitly empty traversal is unknown biology, not biological absence.
  if (node.status === 'available' || node.count !== 0) return unavailable;
  return { state: 'unknown', count: null };
}

function evidenceState(
  status: PublicCalyxContinuumStatus,
  continuum: FeaturedTaxonContinuum | null,
): PublicCalyxGuideModel['evidence'] {
  if (status === 'loading') return { knownDomains: [], gapDomains: [], state: 'loading' };
  const knownDomains: string[] = [];
  const gapDomains: string[] = [];
  if (status === 'ready' && Array.isArray(continuum?.domains)) {
    for (const value of continuum.domains) {
      const domain = record(value);
      if (!domain || typeof domain.domain !== 'string' || !Object.prototype.hasOwnProperty.call(DOMAIN_LABELS, domain.domain)) continue;
      if (!validCount(domain.nodes) || !validCount(domain.edges)) continue;
      const known = domain.nodes > 0 || domain.edges > 0;
      if (domain.state === 'known' && known) knownDomains.push(DOMAIN_LABELS[domain.domain]);
      if (domain.state === 'unknown' && !known) gapDomains.push(DOMAIN_LABELS[domain.domain]);
    }
  }
  return {
    knownDomains: [...new Set(knownDomains)],
    gapDomains: [...new Set(gapDomains)],
    state: knownDomains.length ? 'available' : gapDomains.length ? 'gaps' : 'unavailable',
  };
}

/**
 * Build the bounded page context shown by Public Calyx.
 *
 * Relationship counts and graph-domain states come from the canonical featured
 * taxon read model. We deliberately omit backend summaries/items here: public
 * Calyx needs enough context to ask a useful question, but it must not echo
 * unbounded backend text or turn an unknown state into biological absence.
 */
export function buildPublicCalyxGuideModel(options: {
  genus: string;
  continuum: FeaturedTaxonContinuum | null;
  continuumStatus: PublicCalyxContinuumStatus;
}): PublicCalyxGuideModel {
  const genus = normalizeFeaturedTaxonGenus(options.genus);
  const continuumStatus = options.continuumStatus;
  const continuum = sameGenus(options.continuum?.genus, genus) ? options.continuum : null;
  const sourceRelationships = record(continuum?.relationships);
  const boundRelationships = sourceRelationships && sameGenus(sourceRelationships.genus, genus)
    && sourceRelationships.isFallback === false ? sourceRelationships : null;
  const relationships = RELATIONSHIPS.map(({ id, label, key }) => ({
    id,
    label,
    ...relationshipContext(continuumStatus, boundRelationships, key),
  }));

  return {
    genus,
    continuumStatus,
    atlasTheme: { id: null, label: 'No theme selected on homepage' },
    evidence: evidenceState(continuumStatus, continuum),
    relationships,
    provenance: continuumStatus === 'ready' && continuum ? 'canonical-continuum' : 'not-available',
  };
}

function relationshipQuestion(
  model: PublicCalyxGuideModel,
  id: PublicCalyxRelationshipId,
  documentedQuestion: string,
  unknownQuestion: string,
): string {
  const relationship = model.relationships.find((item) => item.id === id);
  if (relationship?.state === 'documented') return documentedQuestion;
  if (relationship?.state === 'unknown') return unknownQuestion;
  return `What is currently known about ${relationship?.label.toLowerCase() ?? id} for ${model.genus}?`;
}

/** Prompts are interaction context, never a claim about scientific evidence. */
export function buildPublicCalyxPrompts(model: PublicCalyxGuideModel): PublicCalyxPrompt[] {
  return [
    {
      label: 'Pollination',
      relationship: 'pollinators',
      question: relationshipQuestion(
        model,
        'pollinators',
        `What does the documented pollinator evidence for ${model.genus} actually show?`,
        `Why is missing pollinator evidence for ${model.genus} scientifically useful?`,
      ),
    },
    {
      label: 'Fungi',
      relationship: 'fungi',
      question: relationshipQuestion(
        model,
        'fungi',
        `What do the documented fungal partnerships tell us about ${model.genus}?`,
        `What would researchers need to document the fungal partners of ${model.genus}?`,
      ),
    },
    {
      label: 'Place',
      relationship: 'geography',
      question: relationshipQuestion(
        model,
        'geography',
        `What can the occurrence evidence tell us about where ${model.genus} is known?`,
        `What does it mean when geographic evidence is not yet linked for ${model.genus}?`,
      ),
    },
    {
      label: 'Evidence',
      relationship: 'evidence',
      question: model.evidence.gapDomains.length
        ? `Which evidence gaps for ${model.genus} would be most valuable to close next?`
        : `Which sources support what the Continuum currently shows for ${model.genus}?`,
    },
  ];
}

export function relationshipStatusLabel(
  relationship: PublicCalyxRelationshipContext,
): string {
  if (relationship.state === 'loading') return 'Loading canonical state';
  if (relationship.state === 'unavailable') return 'Unavailable; no claim made';
  if (relationship.state === 'unknown') return 'No linked evidence in this traversal';
  if (relationship.count === null) return 'Linked evidence available';
  return `${relationship.count.toLocaleString()} linked record${relationship.count === 1 ? '' : 's'}`;
}

export function evidenceStatusLabel(model: PublicCalyxGuideModel): string {
  if (model.evidence.state === 'loading') return 'Loading canonical graph state';
  if (model.evidence.state === 'unavailable') return 'Unavailable; no fallback substituted';
  if (model.evidence.state === 'gaps') return 'Known graph gaps remain; unknown is not absence';
  return `${model.evidence.knownDomains.length} canonical domain${model.evidence.knownDomains.length === 1 ? '' : 's'} linked`;
}
