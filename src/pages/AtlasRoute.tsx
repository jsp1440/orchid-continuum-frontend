import { Navigate, useLocation, useParams } from 'react-router-dom';

import Atlas from '@/pages/Atlas';
import { atlasCanonicalSpeciesLocation } from '@/lib/atlasSpeciesScope';

/**
 * `/atlas` and `/atlas/:species`.
 *
 * A direct address for one species (`/atlas/Vanilla%20albida`,
 * `/atlas/vanilla-albida`, `/atlas?species=vanilla albida`) is replaced by the
 * canonical `/atlas?species=Vanilla+albida` before the Atlas mounts, so it opens
 * the same species scope as the Species Dossier's "View on Atlas". The Atlas
 * itself never read the path segment. Anything that names no bounded binomial
 * renders the Atlas unchanged.
 */
export default function AtlasRoute() {
  const { species } = useParams();
  const location = useLocation();
  const target = atlasCanonicalSpeciesLocation(species, location.search);
  if (target && target !== `${location.pathname}${location.search}`) {
    return <Navigate to={target} replace />;
  }
  return <Atlas />;
}
