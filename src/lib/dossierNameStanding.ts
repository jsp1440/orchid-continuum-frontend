import { sameScientificName, type SpeciesDossierEnvelope } from '@/lib/speciesDossier';

/**
 * How the name a visitor followed stands against the dossier the server gave.
 *
 * `accepted`    the dossier names an accepted name and the followed name is that name
 *               (or no name was followed), or is its display_name / full_scientific_name
 *               alias when that alias is not also an explicitly recorded synonym.
 * `synonym`     the followed name is one the dossier's own identity record lists as a
 *               synonym of its accepted name. It is shown as a synonym, never as the
 *               accepted name.
 * `unconfirmed` there is no dossier, the dossier names no accepted name, or the followed
 *               name is neither. Nothing is inferred: no rank stripping, no close matches.
 */
export type DossierNameStanding =
  | { kind: 'accepted'; acceptedName: string; synonyms: string[] }
  | { kind: 'synonym'; acceptedName: string; followedName: string; synonyms: string[] }
  | { kind: 'unconfirmed' };

export function dossierNameStanding(
  dossier: SpeciesDossierEnvelope | null | undefined,
  followedName: string | null | undefined,
): DossierNameStanding {
  const identity = dossier?.identity;
  const acceptedName = typeof identity?.accepted_name === 'string' ? identity.accepted_name.trim() : '';
  if (!identity || !acceptedName) return { kind: 'unconfirmed' };
  const synonyms = (Array.isArray(identity.synonyms) ? identity.synonyms : [])
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .map((value) => value.trim())
    .filter((value) => !sameScientificName(value, acceptedName));
  const followed = (followedName ?? '').replace(/\s+/g, ' ').trim();
  // Order matters. The exact accepted name wins first. An explicitly recorded synonym
  // comes next, so a synonym that the envelope also carries as display_name or
  // full_scientific_name is still shown as a synonym. Those two fields are secondary
  // aliases of the accepted name and are consulted only after the synonym list.
  if (!followed || sameScientificName(acceptedName, followed)) {
    return { kind: 'accepted', acceptedName, synonyms };
  }
  const synonym = synonyms.find((name) => sameScientificName(name, followed));
  if (synonym) return { kind: 'synonym', acceptedName, followedName: synonym, synonyms };
  if ([identity.display_name, identity.full_scientific_name].some((name) => sameScientificName(name, followed))) {
    return { kind: 'accepted', acceptedName, synonyms };
  }
  return { kind: 'unconfirmed' };
}
