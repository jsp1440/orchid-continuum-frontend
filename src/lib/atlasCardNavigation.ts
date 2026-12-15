import { canonicalSlug } from '@/lib/orchidContinuum';
import { speciesPageHref } from '@/lib/speciesDossier';
import { resolveSpeciesDossierCanonicalSubject } from '@/lib/speciesDossierAtlasNavigation';

/**
 * Where an Atlas record card's "Open Species Card" goes.
 *
 * An occurrence row's taxonomy id comes from the occurrence tables, which are
 * not the id space the species dossier route resolves, so linking by that id
 * can open another taxon's dossier or none (the same defect frontend #1027
 * fixes on the Atlas Next card). When the record carries a bounded canonical
 * binomial, the card links to the dossier by that name, the way every other
 * species link does. Only a record with no usable name keeps the old id link.
 */
export function atlasCardSpeciesHref(
  canonicalName: string | null | undefined,
  fallbackId: string | null | undefined,
): string {
  const subject = resolveSpeciesDossierCanonicalSubject({ canonicalName: canonicalName ?? null });
  // 'Unknown taxon' is the occurrence mapper's placeholder, not a binomial.
  if (subject && subject.genus !== 'Unknown') return speciesPageHref(subject.taxon, subject.taxon);
  return `/species/${encodeURIComponent(fallbackId ?? canonicalSlug(String(canonicalName ?? '')))}`;
}
