import { describe, expect, it } from 'vitest';

import { knowledgeGraphGenusFromSearch, publicKnowledgeGraphHref } from '@/lib/knowledgeGraph';

describe('public Knowledge Graph explorer link', () => {
  it('carries a bounded genus only', () => {
    expect(publicKnowledgeGraphHref('Phalaenopsis')).toBe('/knowledge-graph?genus=Phalaenopsis');
    expect(knowledgeGraphGenusFromSearch('?genus=Phalaenopsis')).toBe('Phalaenopsis');
  });

  it('refuses anything that is not one genus name', () => {
    for (const bad of ['', 'phalaenopsis', 'Phalaenopsis amabilis', 'P', '<x>', 'Phal1']) {
      expect(publicKnowledgeGraphHref(bad)).toBeNull();
      expect(knowledgeGraphGenusFromSearch(`?genus=${encodeURIComponent(bad)}`)).toBeNull();
    }
    expect(knowledgeGraphGenusFromSearch('?genus=Phalaenopsis&genus=Cattleya')).toBeNull();
    expect(knowledgeGraphGenusFromSearch('')).toBeNull();
  });
});
