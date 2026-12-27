import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import JourneyState from '@/components/journey/JourneyState';
import DossierGraphRelations from '@/features/species-gallery/DossierGraphRelations';
import { dossierGraphRelations } from '@/lib/dossierGraphRelations';
import EvidenceManifestPanel from '@/features/species-gallery/EvidenceManifestPanel';
import {
  fetchSpeciesDossier,
  resolveDossierForSubjectOutcome,
  resolveFederatedSpecies,
  speciesPageHrefForMedia,
  type DossierSubjectResolution,
  type FederationResolveResult,
} from '@/lib/speciesDossier';
import { publicKnowledgeGraphHref } from '@/lib/knowledgeGraph';
import { dossierRecordNumber, openedDossierRecord } from '@/lib/openedDossierRecord';

/**
 * The supporting evidence for a species Calyx was opened on, read without a
 * model.
 *
 * Calyx's own answer needs a sign-in and a configured reply provider; neither
 * is needed to see what the Continuum holds. This panel resolves the carried
 * species by exact name through the same governed dossier reads the Species
 * Dossier page uses, and then shows the identity-bound evidence manifest with
 * each source's evidence class and review state. The carried name only selects
 * what to read: nothing is shown unless the dossier the resolver names is this
 * exact species.
 */
/** The Featured Genus tile form: the name, plus the dossier id as a candidate the page confirms. */
function dossierHref(identity: { taxon_id: string; accepted_name: string }): string {
  return speciesPageHrefForMedia(identity.accepted_name, dossierRecordNumber(identity.taxon_id));
}

/** The resolver has nothing more to add once it has called the name ambiguous. */
const ALREADY_AMBIGUOUS: FederationResolveResult = {
  status: 'unresolved', incoming_name: null, matched_name: null, match_state: 'none', taxon_id: null,
  canonical_dossier_url: null, candidates: [], partner_slug: null, reciprocal_source_url: null, explanation: '',
};

export default function SpeciesArrivalEvidence({ taxon }: { taxon: string }) {
  const [state, setState] = useState<{
    taxon: string;
    resolution: DossierSubjectResolution;
    /** Set when the visitor's own choice, not the resolver, picked between records of this name. */
    openedRecord?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        // A name-addressed read, exactly as the dossier page performs it for
        // `/species/<name>?name=<name>`: the route read is by name, and the
        // resolver decides when that is not an id.
        const { resolution } = await resolveDossierForSubjectOutcome(
          taxon,
          taxon,
          { fetchDossier: fetchSpeciesDossier, resolveSpecies: resolveFederatedSpecies },
          controller.signal,
        );
        // Several records hold this name, and this visitor already opened one of
        // them: read that one. It must be among the resolver's own candidates and
        // is still refused unless it is this exact species.
        const opened = resolution.state === 'ambiguous' ? openedDossierRecord(taxon) : null;
        if (resolution.state === 'ambiguous' && opened &&
            resolution.candidates.some((candidate) => dossierRecordNumber(candidate.taxon_id) === opened)) {
          // The name has already been asked about, so it is not asked again: a
          // failed read of this record is then reported as a failure, not as
          // ambiguity. A record that is not this species leaves the name ambiguous.
          const { resolution: chosen } = await resolveDossierForSubjectOutcome(
            opened,
            taxon,
            { fetchDossier: fetchSpeciesDossier, resolveSpecies: async () => ALREADY_AMBIGUOUS },
            controller.signal,
          );
          if (chosen.state !== 'unconfirmed') {
            if (!controller.signal.aborted) setState({ taxon, resolution: chosen, openedRecord: opened });
            return;
          }
        }
        if (!controller.signal.aborted) setState({ taxon, resolution });
      } catch {
        if (!controller.signal.aborted) setState({ taxon, resolution: { state: 'unavailable', status: null } });
      }
    })();
    return () => controller.abort();
  }, [taxon, attempt]);

  const resolution = state?.taxon === taxon ? state.resolution : null;
  // Said on the page, so the visitor sees that their own choice picked the record.
  const visitorsRecord = state?.taxon === taxon ? state.openedRecord : undefined;
  const genus = taxon.split(' ', 1)[0];
  const graphHref = publicKnowledgeGraphHref(genus);
  const relations = resolution?.state === 'resolved'
    ? dossierGraphRelations(resolution.dossier.knowledge_graph) : null;
  // When the visitor's own record cannot be read, the other record of this name can still be chosen.
  const otherRecord = visitorsRecord
    ? [{ label: 'Choose on the Species Dossier', to: speciesPageHrefForMedia(taxon, null) }] : [];
  const retry = () => {
    setState(null);
    setAttempt((n) => n + 1);
  };

  return (
    <section
      aria-label="Supporting evidence"
      data-testid="calyx-species-evidence"
      className="border-b px-5 py-4 text-foreground"
    >
      <div className="mx-auto max-w-7xl space-y-2">
        <h2 className="text-sm font-semibold">
          Supporting evidence the Continuum holds for <i>{taxon}</i>
        </h2>
        <p className="text-xs text-muted-foreground" data-testid="calyx-species-evidence-no-model">
          Read directly from the governed evidence routes. No language model was asked, and nothing
          below was generated.
        </p>
        {!resolution ? (
          <JourneyState kind="loading" detail="Confirming the species and reading its evidence." />
        ) : resolution.state === 'resolved' ? (
          <>
            <p className="text-xs">
              <Link
                className="underline underline-offset-4"
                to={dossierHref(resolution.dossier.identity)}
                data-testid="calyx-species-evidence-dossier-link"
              >
                Open the Species Dossier for {resolution.dossier.identity.accepted_name}
              </Link>
              {visitorsRecord ? (
                <span data-testid="calyx-species-evidence-opened-record">
                  {' '}— the record you opened in this tab, canonical taxon {visitorsRecord}.
                </span>
              ) : null}
            </p>
            <EvidenceManifestPanel dossier={resolution.dossier} />
            {relations ? (
              <div data-testid="calyx-species-evidence-relations">
                <h3 className="text-sm font-semibold">Relations recorded in the Species Dossier</h3>
                <DossierGraphRelations relations={relations} />
              </div>
            ) : null}
            {graphHref ? (
              <p className="text-xs" data-testid="calyx-species-evidence-graph">
                <Link
                  className="underline underline-offset-4"
                  to={graphHref}
                  data-testid="calyx-species-evidence-graph-link"
                >
                  See how {genus} is connected in the public Knowledge Graph
                </Link>{' '}
                (genus level: published graph relationships and their sources; counts are not a measure of
                what is known).
              </p>
            ) : null}
          </>
        ) : resolution.state === 'ambiguous' ? (
          <JourneyState
            kind="withheld"
            testId="calyx-species-evidence-ambiguous"
            detail="More than one taxon carries this name. No evidence is shown until the species is chosen on its dossier."
            actions={[
              { label: 'Choose on the Species Dossier', to: speciesPageHrefForMedia(taxon, null) },
              { label: 'Search species', to: `/species?genus=${encodeURIComponent(genus)}` },
            ]}
          />
        ) : resolution.state === 'unconfirmed' ? (
          <JourneyState
            kind="absent"
            testId="calyx-species-evidence-unconfirmed"
            detail="No evidence dossier is recorded under this exact name. A related or similarly named taxon is not shown in its place."
            actions={[{ label: 'Search species', to: `/species?genus=${encodeURIComponent(genus)}` }]}
          />
        ) : resolution.state === 'permission_required' ? (
          <JourneyState
            kind="permission_required"
            testId="calyx-species-evidence-permission"
            detail="The evidence service requires permission."
            actions={[{ label: 'Try again', onClick: retry }, ...otherRecord]}
          />
        ) : (
          <JourneyState
            kind="unavailable"
            testId="calyx-species-evidence-unavailable"
            detail="The evidence service could not be read. Nothing is concluded about this species."
            actions={[{ label: 'Try again', onClick: retry }, ...otherRecord]}
          />
        )}
      </div>
    </section>
  );
}
