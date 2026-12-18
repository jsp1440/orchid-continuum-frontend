import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(process.cwd());

function read(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

describe('homepage Atlas source integrity', () => {
  it('mounts the recovered Living Atlas instead of the legacy diagnostics map', () => {
    const layout = read('src/components/AppLayout.tsx');
    expect(layout).toContain("import HomepageAtlasExperience from '@/features/homepage-recovery/HomepageAtlasExperience'");
    expect(layout).toContain('<HomepageAtlasExperience />');
    expect(layout).not.toContain("import HomeAtlas from './orchid/HomeAtlas'");
    expect(layout).not.toContain('<HomeAtlas />');
  });

  it('does not use hardcoded Atlas fallback counts in the active homepage window', () => {
    const atlas = read('src/components/orchid/HomeAtlasContinuum.tsx');
    expect(atlas).not.toContain('MYCORRHIZAL_FALLBACK_COUNT');
    expect(atlas).not.toContain('GENERA_FALLBACK_COUNT');
    expect(atlas).not.toContain('fetchMycorrhizalStats');
    expect(atlas).not.toContain('fetchGeneraCount');
    expect(atlas).toContain('useDailyGenus');
    expect(atlas).toContain('fetchAtlasGenusSample(genus, controller.signal)');
  });

  it('preserves the featured genus when handing the visitor into the full Atlas through the canonical navigation contract', () => {
    const atlas = read('src/components/orchid/HomeAtlasContinuum.tsx');
    const navigation = read('src/lib/featuredTaxonNavigation.ts');
    const filterContext = read('src/contexts/AtlasFilterContext.tsx');
    expect(filterContext).toContain("'genera'");
    expect(atlas).toContain('featuredTaxonAtlasHref');
    expect(atlas).toContain('const atlasHref = featuredTaxonAtlasHref(genus)');
    expect(atlas).toContain('to={atlasHref}');
    expect(navigation).toContain('/atlas?genera=');
  });

  it('hands the featured genus into Relationship Matrix as read scope only', () => {
    const atlas = read('src/components/orchid/HomeAtlasContinuum.tsx');
    const navigation = read('src/lib/featuredTaxonNavigation.ts');
    expect(atlas).toContain('featuredTaxonMatrixHref');
    expect(atlas).toContain('const matrixHref = featuredTaxonMatrixHref(genus)');
    expect(atlas).toContain('to={matrixHref}');
    expect(navigation).toContain('/relationship-matrix?genus=');
    expect(navigation).not.toContain('/relationship-matrix?genus=${encodeURIComponent(normalizedGenus(genus))}&latitude=');
    expect(navigation).not.toContain('/relationship-matrix?genus=${encodeURIComponent(normalizedGenus(genus))}&locality=');
  });

  it('projects displayed records through the repaired locality boundary', () => {
    const atlas = read('src/components/orchid/HomeAtlasContinuum.tsx');
    expect(atlas).toContain("resolveAtlasLocation(point, 'public', UNRESOLVED_FLOOR_DEG)");
    expect(atlas).not.toContain('fetchGenusOccurrences');
  });
});
