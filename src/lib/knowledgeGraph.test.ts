import { describe, expect, it } from 'vitest';
import { normalizeGenusGraphEvidence } from '@/lib/knowledgeGraph';

const validPayload = {
  focal_node: { label: 'Cattleya' },
  graph: { node_count: 8, edge_count: 7 },
  pagination: { truncated: true, next_offset: 500 },
  domain_coverage: {
    taxonomy: { nodes: 2, edges: 1 },
    traits: { nodes: 1, edges: 2 },
    geography: { nodes: 2, edges: 1 },
    elevation: { nodes: 1, edges: 1 },
    mycorrhiza: { nodes: 1, edges: 1 },
  },
};

describe('normalizeGenusGraphEvidence', () => {
  it('normalizes authorized domains and makes absent evidence explicit', () => {
    const result = normalizeGenusGraphEvidence(validPayload);

    expect(result).toMatchObject({
      genus: 'Cattleya',
      nodeCount: 8,
      edgeCount: 7,
      truncated: true,
      nextOffset: 500,
    });
    expect(result?.domains.find(({ domain }) => domain === 'traits')).toEqual({
      domain: 'traits', nodes: 1, edges: 2,
    });
    expect(result?.domains.find(({ domain }) => domain === 'conservation')).toEqual({
      domain: 'conservation', nodes: 0, edges: 0,
    });
  });

  it('preserves canonical ecological graph coverage used by Atlas and featured-genus consumers', () => {
    const result = normalizeGenusGraphEvidence(validPayload);

    expect(result?.ecologicalDomains).toEqual([
      { domain: 'geography', nodes: 2, edges: 1 },
      { domain: 'habitat', nodes: 0, edges: 0 },
      { domain: 'climate', nodes: 0, edges: 0 },
      { domain: 'elevation', nodes: 1, edges: 1 },
      { domain: 'mycorrhiza', nodes: 1, edges: 1 },
    ]);
  });

  it('projects only a focal taxonomy edge with a public numeric source identifier', () => {
    const edge = { id: 7, from: 42, to: 85, edge_type: 'genus_contains_species', provenance: { source_table: 'public.taxonomy_species', source_pk: '123' } };
    const result = normalizeGenusGraphEvidence({
      ...validPayload, focal_node: { id: 42, label: 'Cattleya' },
      nodes: [{ id: 85, node_type: 'taxon', label: 'Cattleya aclandiae', payload: { coordinates: 'private' } }],
      edges: [edge, { ...edge, from: 84 }, { ...edge, provenance: { source_table: 'occurrences', source_pk: 'private' } }],
    });
    expect(result?.speciesLinks).toEqual([{ species: 'Cattleya aclandiae', edgeId: 7, taxonomyId: '123' }]);
  });

  it('shows only evidenced pollinator pairs for orchids in the focal taxonomy, once per pair', () => {
    const member = { id: 100, from: 1, to: 2, edge_type: 'genus_contains_species',
      provenance: { source_table: 'public.taxonomy_species', source_pk: '21' } };
    const association = { id: 101, from: 2, to: 3, edge_type: 'associated_with_pollinator',
      evidence_class: 'normalized', provenance: { source_table: 'oc_interactions.orchid_interaction_edges', source_pk: '22' } };
    const result = normalizeGenusGraphEvidence({
      ...validPayload, focal_node: { id: 1, label: 'Catasetum' },
      nodes: [
        { id: 2, node_type: 'taxon', label: 'Catasetum discolor' },
        { id: 3, node_type: 'pollinator', label: 'Eulaema meriana', payload: { locality: 'withheld' } },
        { id: 4, node_type: 'pollinator', label: 'Eulaema cingulata' },
      ],
      edges: [member, association, association, { ...association, from: 8, to: 4 },
        { ...association, to: 4, edge_type: 'flower_visited_by' },
        { ...association, to: 4, evidence_class: 'candidate' },
        { ...association, to: 4, provenance: {} }],
    });
    expect(result?.pollinatorAssociations).toEqual([{ species: 'Catasetum discolor', partner: 'Eulaema meriana' }]);
    expect(normalizeGenusGraphEvidence(validPayload)?.pollinatorAssociations).toEqual([]);
  });

  it('rejects malformed graph counts instead of presenting invented evidence', () => {
    expect(normalizeGenusGraphEvidence({
      ...validPayload,
      graph: { node_count: '8', edge_count: 7 },
    })).toBeNull();
  });

  it('rejects malformed domain coverage', () => {
    expect(normalizeGenusGraphEvidence({
      ...validPayload,
      domain_coverage: { taxonomy: { nodes: -1, edges: 1 } },
    })).toBeNull();
  });

  it('rejects malformed ecological coverage rather than dropping it silently', () => {
    expect(normalizeGenusGraphEvidence({
      ...validPayload,
      domain_coverage: {
        ...validPayload.domain_coverage,
        elevation: { nodes: '1', edges: 1 },
      },
    })).toBeNull();
  });
});
