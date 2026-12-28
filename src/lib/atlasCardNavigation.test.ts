import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { atlasCardSpeciesHref } from '@/lib/atlasCardNavigation';

describe('Atlas record card → Species dossier', () => {
  it('opens the dossier by the record\'s canonical name, not by its occurrence-table taxonomy id', () => {
    expect(atlasCardSpeciesHref('Phalaenopsis amabilis', '101')).toBe(
      '/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis',
    );
  });

  it('keeps the id link only when the record has no bounded binomial', () => {
    expect(atlasCardSpeciesHref('Phalaenopsis', '101')).toBe('/species/101');
    expect(atlasCardSpeciesHref('Unknown taxon', null)).toBe('/species/unknown-taxon');
    expect(atlasCardSpeciesHref('<b>x</b> y', '7')).toBe('/species/7');
  });

  it('is the link the Atlas card mounts', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/pages/Atlas.tsx'), 'utf8');
    expect(source).toContain('to={atlasCardSpeciesHref(selected.canonicalName, selected.taxonomyId ?? record?.taxonomyId, selected.dossierCandidate)}');
    expect(source).not.toContain('<Link to={`/species/${encodeURIComponent(selected.taxonomyId');
  });
});
