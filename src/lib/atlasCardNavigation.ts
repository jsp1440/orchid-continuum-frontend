import { canonicalSlug } from '@/lib/orchidContinuum';
import { speciesPageHrefForMedia } from '@/lib/speciesDossier';
import { resolveSpeciesDossierCanonicalSubject } from '@/lib/speciesDossierAtlasNavigation';

/**
 * Where an Atlas record card's "Open Species Card" goes.
 *
 * Keep legacy public API ids separate from the Calyx feed's dossier candidate.
 * As with photo links, the route names the species and the dossier must confirm it.
 */
export function atlasCardSpeciesHref(
  canonicalName: string | null | undefined,
  fallbackId: string | null | undefined,
  dossierCandidate?: string,
): string {
  const subject = resolveSpeciesDossierCanonicalSubject({ canonicalName: canonicalName ?? null });
  // 'Unknown taxon' is the occurrence mapper's placeholder, not a binomial.
  if (subject && subject.genus !== 'Unknown') return speciesPageHrefForMedia(subject.taxon, dossierCandidate ?? null);
  return `/species/${encodeURIComponent(fallbackId ?? canonicalSlug(String(canonicalName ?? '')))}`;
}
