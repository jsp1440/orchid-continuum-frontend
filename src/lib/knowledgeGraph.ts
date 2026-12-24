import { CALYX_BACKEND_BASE_URL } from '@/lib/backendConfig';
import { COLD_START_TIMEOUT_MS, fetchWithColdStartRetry } from '@/lib/coldStartFetch';

export const KNOWLEDGE_GRAPH_DOMAINS = [
  'taxonomy',
  'media',
  'occurrences',
  'traits',
  'literature',
  'pollinators',
  'conservation',
] as const;

export const ECOLOGICAL_KNOWLEDGE_GRAPH_DOMAINS = [
  'geography',
  'habitat',
  'climate',
  'elevation',
  'mycorrhiza',
] as const;

export type KnowledgeGraphDomain = (typeof KNOWLEDGE_GRAPH_DOMAINS)[number];
export type EcologicalKnowledgeGraphDomain = (typeof ECOLOGICAL_KNOWLEDGE_GRAPH_DOMAINS)[number];

export type DomainEvidence = {
  domain: KnowledgeGraphDomain;
  nodes: number;
  edges: number;
};

export type EcologicalDomainEvidence = {
  domain: EcologicalKnowledgeGraphDomain;
  nodes: number;
  edges: number;
};

export type GenusGraphEvidence = {
  genus: string;
  speciesLinks?: Array<{ species: string; edgeId: number; taxonomyId: string }>;
  pollinatorAssociations?: Array<{ species: string; partner: string }>;
  domains: DomainEvidence[];
  /**
   * Canonical ecological coverage returned by the backend graph vocabulary.
   * Optional only for compatibility with older deterministic fixtures; live
   * normalized responses always populate all five entries, using zero for an
   * unlinked domain rather than silently dropping it.
   */
  ecologicalDomains?: EcologicalDomainEvidence[];
  nodeCount: number;
  edgeCount: number;
  truncated: boolean;
  nextOffset: number | null;
};

export type GenusGraphResult =
  | { status: 'ok'; evidence: GenusGraphEvidence }
  | { status: 'not_found' }
  | { status: 'unavailable' }
  | { status: 'invalid' };

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonNegativeInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

function normalizeDomainCoverage<TDomain extends string>(
  payload: JsonRecord,
  domains: readonly TDomain[],
): Array<{ domain: TDomain; nodes: number; edges: number }> | null {
  const normalized: Array<{ domain: TDomain; nodes: number; edges: number }> = [];

  for (const domain of domains) {
    const rawCoverage = payload[domain];
    if (rawCoverage === undefined) {
      normalized.push({ domain, nodes: 0, edges: 0 });
      continue;
    }
    if (!isRecord(rawCoverage)) return null;
    const nodes = nonNegativeInteger(rawCoverage.nodes);
    const edges = nonNegativeInteger(rawCoverage.edges);
    if (nodes === null || edges === null) return null;
    normalized.push({ domain, nodes, edges });
  }

  return normalized;
}

// Project public labels and identifiers only. Raw node payloads stay out of the view.
function publicGenusLinks(payload: JsonRecord, focal: JsonRecord) {
  if (!Number.isSafeInteger(focal.id) || !Array.isArray(payload.nodes) || !Array.isArray(payload.edges)) {
    return { speciesLinks: [], pollinatorAssociations: [] };
  }
  const speciesNames = new Map<number, string>();
  const pollinatorNames = new Map<number, string>();
  for (const node of payload.nodes) {
    if (!isRecord(node) || !Number.isSafeInteger(node.id) || typeof node.id !== 'number' ||
        typeof node.label !== 'string' || !/^[A-Za-z×][A-Za-z× .-]{1,100}$/.test(node.label)) continue;
    if (node.node_type === 'taxon') speciesNames.set(node.id, node.label);
    if (node.node_type === 'pollinator') pollinatorNames.set(node.id, node.label);
  }
  const focalSpecies = new Set<number>();
  const links: NonNullable<GenusGraphEvidence['speciesLinks']> = [];
  for (const edge of payload.edges) {
    if (!isRecord(edge) || edge.edge_type !== 'genus_contains_species' ||
        edge.from !== focal.id || typeof edge.to !== 'number' ||
        typeof edge.id !== 'number' || !Number.isSafeInteger(edge.id) || !isRecord(edge.provenance)) continue;
    const { source_table, source_pk } = edge.provenance;
    const species = speciesNames.get(edge.to);
    if (species && source_table === 'public.taxonomy_species' &&
        typeof source_pk === 'string' && /^\d{1,20}$/.test(source_pk)) {
      focalSpecies.add(edge.to);
      if (links.length < 12) links.push({ species, edgeId: edge.id, taxonomyId: source_pk });
    }
  }
  const pairs = new Map<string, { species: string; partner: string }>();
  for (const edge of payload.edges) {
    if (!isRecord(edge) || edge.edge_type !== 'associated_with_pollinator' || edge.evidence_class !== 'normalized' ||
        typeof edge.from !== 'number' || !focalSpecies.has(edge.from) || typeof edge.to !== 'number' ||
        !isRecord(edge.provenance) || edge.provenance.source_table !== 'oc_interactions.orchid_interaction_edges' ||
        typeof edge.provenance.source_pk !== 'string' || !/^\d{1,20}$/.test(edge.provenance.source_pk)) continue;
    const species = speciesNames.get(edge.from);
    const partner = pollinatorNames.get(edge.to);
    if (species && partner) pairs.set(species + ':' + partner, { species, partner });
  }
  return { speciesLinks: links, pollinatorAssociations: Array.from(pairs.values()) };
}

export function normalizeGenusGraphEvidence(payload: unknown): GenusGraphEvidence | null {
  if (!isRecord(payload) || !isRecord(payload.focal_node) || !isRecord(payload.graph)) return null;
  if (!isRecord(payload.pagination) || !isRecord(payload.domain_coverage)) return null;

  const genus = payload.focal_node.label;
  const nodeCount = nonNegativeInteger(payload.graph.node_count);
  const edgeCount = nonNegativeInteger(payload.graph.edge_count);
  const truncated = payload.pagination.truncated;
  const rawNextOffset = payload.pagination.next_offset;
  const nextOffset = rawNextOffset === null ? null : nonNegativeInteger(rawNextOffset);

  if (typeof genus !== 'string' || !genus.trim() || nodeCount === null || edgeCount === null) return null;
  if (typeof truncated !== 'boolean' || (rawNextOffset !== null && nextOffset === null)) return null;

  const domains = normalizeDomainCoverage(payload.domain_coverage, KNOWLEDGE_GRAPH_DOMAINS);
  const ecologicalDomains = normalizeDomainCoverage(
    payload.domain_coverage,
    ECOLOGICAL_KNOWLEDGE_GRAPH_DOMAINS,
  );
  if (!domains || !ecologicalDomains) return null;

  return {
    genus: genus.trim(),
    ...publicGenusLinks(payload, payload.focal_node),
    domains,
    ecologicalDomains,
    nodeCount,
    edgeCount,
    truncated,
    nextOffset,
  };
}

export function genusGraphSourceUrl(genus: string): URL {
  const url = new URL(
    `${CALYX_BACKEND_BASE_URL}/api/knowledge-graph/genus/${encodeURIComponent(genus)}`,
  );
  url.searchParams.set('depth', '2');
  url.searchParams.set('limit', '500');
  url.searchParams.set('offset', '0');
  return url;
}

export async function fetchGenusGraphEvidence(
  genus: string,
  signal?: AbortSignal,
  timeoutMs = COLD_START_TIMEOUT_MS,
): Promise<GenusGraphResult> {
  const url = genusGraphSourceUrl(genus);
  try {
    // One bounded retry: a backend waking from idle must not become a
    // permanent "did not respond" for the whole rotation (#231).
    const response = await fetchWithColdStartRetry(url, { method: 'GET' }, signal, { timeoutMs });
    if (!response) return { status: 'unavailable' };
    if (response.status === 404) return { status: 'not_found' };
    if (!response.ok) return { status: 'unavailable' };

    const evidence = normalizeGenusGraphEvidence(await response.json());
    return evidence ? { status: 'ok', evidence } : { status: 'invalid' };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: 'unavailable' };
  }
}

/** The public Knowledge Graph explorer path. */
export const PUBLIC_KNOWLEDGE_GRAPH_PATH = '/knowledge-graph';
const EXPLORER_GENUS = /^[A-Z][a-z]{1,79}$/;

/**
 * Open the public Knowledge Graph explorer on a genus. Only a bounded genus
 * name crosses; the explorer reads the governed public genus traversal, which
 * is privacy-projected server-side.
 */
export function publicKnowledgeGraphHref(genus: string): string | null {
  const name = genus.trim();
  if (!EXPLORER_GENUS.test(name)) return null;
  return `${PUBLIC_KNOWLEDGE_GRAPH_PATH}?${new URLSearchParams({ genus: name })}`;
}

/** The genus a `/knowledge-graph?genus=` link asks for, or null. */
export function knowledgeGraphGenusFromSearch(search: string | URLSearchParams): string | null {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  if (params.getAll('genus').length !== 1) return null;
  const genus = params.get('genus')?.trim() ?? '';
  return EXPLORER_GENUS.test(genus) ? genus : null;
}
