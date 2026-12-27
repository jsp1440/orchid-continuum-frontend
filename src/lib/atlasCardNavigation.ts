import { speciesPageHref } from '@/lib/speciesDossier';
import { resolveSpeciesDossierCanonicalSubject } from '@/lib/speciesDossierAtlasNavigation';

/**
 * Where an Atlas record card's "Open Species Card" goes, or null for no link.
 *
 * An occurrence row's taxonomy id comes from the occurrence tables, which are
 * not the id space the species dossier route resolves, so linking by that id
 * can open another taxon's dossier (the defect frontend #1027 fixes on the
 * Atlas Next card). Only a bounded canonical binomial identifies the species;
 * a genus-only, placeholder, missing or malformed name gives no link.
 */
export function atlasCardSpeciesHref(canonicalName: string | null | undefined): string | null {
  const subject = resolveSpeciesDossierCanonicalSubject({ canonicalName: canonicalName ?? null });
  // 'Unknown taxon' is the occurrence mapper's placeholder, not a binomial.
  if (!subject || subject.genus === 'Unknown') return null;
  return speciesPageHref(subject.taxon, subject.taxon);
}
