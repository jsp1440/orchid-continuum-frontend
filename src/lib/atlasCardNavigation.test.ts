import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { atlasCardSpeciesHref } from '@/lib/atlasCardNavigation';

describe('Atlas record card → Species dossier', () => {
  it('opens the dossier by the record\'s canonical name, not by its occurrence-table taxonomy id', () => {
    expect(atlasCardSpeciesHref('Phalaenopsis amabilis')).toBe(
      '/species/Phalaenopsis%20amabilis?name=Phalaenopsis%20amabilis',
    );
  });

  it('gives no link when the record does not name one species, instead of opening its occurrence id', () => {
    for (const name of ['Phalaenopsis', 'Unknown taxon', '<b>x</b> y', '', null, undefined]) {
      expect(atlasCardSpeciesHref(name)).toBeNull();
    }
  });

  it('is the link the Atlas card mounts', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/pages/Atlas.tsx'), 'utf8');
    expect(source).toContain('atlasCardSpeciesHref(selected.canonicalName)');
    expect(source).not.toContain('<Link to={`/species/${encodeURIComponent(selected.taxonomyId');
  });
});
