import { describe, expect, it } from 'vitest';
import {
  buildPublicCalyxGuideModel,
  buildPublicCalyxPrompts,
  evidenceStatusLabel,
  relationshipStatusLabel,
} from './publicCalyxContext';
import type { FeaturedTaxonContinuum } from './featuredTaxonContinuum';

function continuum(overrides: Partial<FeaturedTaxonContinuum> = {}): FeaturedTaxonContinuum {
  return {
    genus: 'Cattleya',
    media: {} as FeaturedTaxonContinuum['media'],
    graph: { status: 'ok', evidence: { domains: [] } } as FeaturedTaxonContinuum['graph'],
    relationships: {
      genus: 'Cattleya',
      speciesCount: 12,
      description: 'canonical',
      isFallback: false,
      pollinators: { count: 2, summary: '2 linked', items: ['bee'], hasData: true },
      fungi: { count: 0, summary: 'No data yet', items: [], hasData: false },
      geography: { count: null, summary: 'linked', items: [], hasData: true },
      climate: { count: null, summary: 'No data yet', items: [], hasData: false },
      conservation: { count: null, summary: 'No data yet', items: [], hasData: false },
      cultivation: { count: null, summary: 'No data yet', items: [], hasData: false },
      knowledge: { count: null, summary: 'No data yet', items: [], hasData: false },
    },
    domains: [
      { domain: 'taxonomy', state: 'known', nodes: 1, edges: 1 },
      { domain: 'occurrences', state: 'unknown', nodes: 0, edges: 0 },
    ],
    conservation: { state: 'unknown', nodes: 0, edges: 0, relationship: null },
    gaps: ['occurrences'],
    ...overrides,
  };
}

describe('Public Calyx page context', () => {
  it('keeps loading context free of scientific claims', () => {
    const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: null, continuumStatus: 'loading' });

    expect(model.provenance).toBe('not-available');
    expect(model.atlasTheme.label).toBe('No theme selected on homepage');
    expect(model.relationships.every((relationship) => relationship.state === 'loading')).toBe(true);
    expect(evidenceStatusLabel(model)).toBe('Loading canonical graph state');
    expect(buildPublicCalyxPrompts(model)[0].question).toContain('currently known');
  });

  it('shows documented relationships and explicit graph gaps from the canonical read model', () => {
    const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: continuum(), continuumStatus: 'ready' });

    expect(model.provenance).toBe('canonical-continuum');
    expect(model.relationships).toEqual([
      { id: 'pollinators', label: 'Pollinators', state: 'documented', count: 2 },
      { id: 'fungi', label: 'Fungi', state: 'unknown', count: null },
      { id: 'geography', label: 'Place', state: 'documented', count: null },
    ]);
    expect(model.evidence.knownDomains).toEqual(['taxonomy']);
    expect(model.evidence.gapDomains).toEqual(['occurrence geography']);
    expect(evidenceStatusLabel(model)).toBe('1 canonical domain linked');
    expect(relationshipStatusLabel(model.relationships[0])).toBe('2 linked records');
    expect(relationshipStatusLabel(model.relationships[1])).toBe('No linked evidence in this traversal');
    expect(buildPublicCalyxPrompts(model)[1].question).toContain('would researchers need');
  });

  it('preserves unavailable state and never echoes backend summaries or items', () => {
    const model = buildPublicCalyxGuideModel({
      genus: 'Cattleya',
      continuum: null,
      continuumStatus: 'unavailable',
    });

    expect(model.relationships.every((relationship) => relationship.state === 'unavailable')).toBe(true);
    expect(model.evidence.state).toBe('unavailable');
    expect(JSON.stringify(model)).not.toContain('No data yet');
    expect(JSON.stringify(model)).not.toContain('bee');
    expect(relationshipStatusLabel(model.relationships[0])).toBe('Unavailable; no claim made');
    expect(buildPublicCalyxPrompts(model)[3].question).toContain('sources support');
  });
});

describe('Public Calyx untrusted context boundaries', () => {
  it('withholds a different genus and independently mismatched relationship subject', () => {
    for (const data of [continuum({ genus: 'Vanilla' }), continuum({ relationships: { ...continuum().relationships!, genus: 'Vanilla' } })]) {
      const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: data, continuumStatus: 'ready' });
      expect(model.relationships.every((item) => item.state === 'unavailable')).toBe(true);
      expect(buildPublicCalyxPrompts(model)[0].question).not.toContain('documented');
      if (data.genus === 'Vanilla') {
        expect(model.provenance).toBe('not-available');
        expect(model.evidence.state).toBe('unavailable');
      }
    }
  });

  it.each([undefined, null, {}, { hasData: 'true', count: 2 }, { hasData: true, count: -1 }, { hasData: true, count: Infinity }, { hasData: true, count: 1.5 }, { hasData: true, count: '2' }, { hasData: true, count: 0 }, { hasData: false, count: 2 }])('withholds malformed relationship %j without crashing', (value) => {
    const data = continuum();
    data.relationships = { ...data.relationships, pollinators: value } as unknown as FeaturedTaxonContinuum['relationships'];
    const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: data, continuumStatus: 'ready' });
    expect(model.relationships[0]).toEqual({ id: 'pollinators', label: 'Pollinators', state: 'unavailable', count: null });
  });

  it.each([null, {}, [null], [{ domain: 'private locality canary', state: 'known', nodes: 1, edges: 1 }]])('does not echo malformed or unrecognized domains %j', (domains) => {
    const data = continuum({ domains: domains as unknown as FeaturedTaxonContinuum['domains'] });
    const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: data, continuumStatus: 'ready' });
    expect(model.evidence).toEqual({ knownDomains: [], gapDomains: [], state: 'unavailable' });
    expect(JSON.stringify(model)).not.toContain('private locality canary');
  });

  it('uses case-compatible validated subjects and retains unknown counts', () => {
    const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: continuum({ genus: 'CATTLEYA' }), continuumStatus: 'ready' });
    expect(model.relationships[2]).toEqual({ id: 'geography', label: 'Place', state: 'documented', count: null });
    expect(model.provenance).toBe('canonical-continuum');
  });

  it.each(['Cattleya species', 'private locality', 'A'.repeat(121), '/calyx'])('refuses an invalid requested genus %s', (genus) => {
    expect(() => buildPublicCalyxGuideModel({ genus, continuum: null, continuumStatus: 'ready' })).toThrow();
  });
});


describe('Public Calyx canonical relationship states', () => {
  it.each([
    { genus: 'Vanilla' }, { isFallback: true }, { isFallback: 'false' }, { genus: null },
  ])('refuses unbound or fallback relationships %j', (patch) => {
    const data = continuum();
    data.relationships = { ...data.relationships, ...patch } as unknown as FeaturedTaxonContinuum['relationships'];
    const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: data, continuumStatus: 'ready' });
    expect(model.relationships.every((item) => item.state === 'unavailable')).toBe(true);
  });

  it('keeps explicit unavailable distinct from empty and available with unknown count', () => {
    const data = continuum();
    data.relationships!.pollinators = { status: 'unavailable', hasData: false, count: null, summary: '', items: [] };
    data.relationships!.fungi = { status: 'empty', hasData: false, count: 0, summary: '', items: [] };
    data.relationships!.geography = { status: 'available', hasData: true, count: null, summary: '', items: [] };
    const model = buildPublicCalyxGuideModel({ genus: 'Cattleya', continuum: data, continuumStatus: 'ready' });
    expect(model.relationships.map((item) => item.state)).toEqual(['unavailable', 'unknown', 'documented']);
  });
});
