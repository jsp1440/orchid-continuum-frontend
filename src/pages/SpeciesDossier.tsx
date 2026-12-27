import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Loader2,
  Map as MapIcon,
  ShieldAlert,
  GitBranch,
  Leaf,
  Network,
  ImageOff,
  FileCheck2,
  FlaskConical,
  MessagesSquare,
} from 'lucide-react';
import Navbar from '@/components/orchid/Navbar';
import Footer from '@/components/orchid/Footer';
import {
  fetchMycorrhizal,
  type SpeciesDossierData,
  type MycorrhizalPartner,
} from '@/lib/ocBackend';
import { fetchSpeciesPublicRecord } from '@/lib/speciesPublicRecord';
import {
  dossierBackboneTaxonId,
  fetchSpeciesDossier,
  pageSubject,
  resolveDossierForSubjectOutcome,
  type DossierUnavailableReason,
  type DossierSubjectOutcome,
  resolveFederatedSpecies,
  sameScientificName,
  sectionExcerpts,
  sectionMessage,
  type DossierSubjectResolution,
  type FederationResolveResult,
  type PageSubject,
  type SpeciesDossierEnvelope,
  type DossierSection,
  type EvidenceReceipt,
  type EvidenceState,
} from '@/lib/speciesDossier';
import { speciesDossierMatrixHref } from '@/lib/speciesDossierMatrixNavigation';
import { speciesDossierContinuumActions } from '@/lib/speciesDossierContinuumNavigation';
import SpeciesPhotoGallery from '@/features/species-gallery/SpeciesPhotoGallery';
import JourneyState from '@/components/journey/JourneyState';
import '@/components/journey/journey-state.css';
import { recordOpenedDossier } from '@/lib/openedDossierRecord';
import { dossierNameStanding } from '@/lib/dossierNameStanding';
import DossierGraphRelations from '@/features/species-gallery/DossierGraphRelations';
import { dossierGraphRelations } from '@/lib/dossierGraphRelations';
import EvidenceManifestPanel from '@/features/species-gallery/EvidenceManifestPanel';

const EVIDENCE_STATE_LABEL: Record<EvidenceState, string> = {
  available: 'Available',
  provisional: 'Provisional',
  conflicting: 'Conflicting',
  modeled: 'Modeled',
  inferred: 'Inferred',
  unavailable: 'Unavailable',
};

// Sections rendered generically from the dossier envelope. Three sections are
// intentionally excluded here because they are merged into their own
// dedicated blocks instead, so the evidence appears once, next to the
// concept it backs, rather than duplicated in a separate generic list:
//   - `mycorrhizae`  -> "Mycorrhizal partners" (fetchMycorrhizal-backed, with
//                       its own graceful "data coming soon" degrade)
//   - `conservation` -> "Conservation status" (fetchSpeciesById-backed)
//   - `distribution` -> "Native range & habitat" (fetchSpeciesById-backed)
const DOSSIER_SECTIONS: Array<{ key: keyof SpeciesDossierEnvelope; label: string }> = [
  { key: 'nomenclature', label: 'Nomenclature' },
  { key: 'protologue', label: 'Protologue' },
  { key: 'type_material', label: 'Type material' },
  { key: 'historical_media', label: 'Historical media' },
  { key: 'living_media', label: 'Living media' },
  { key: 'morphology', label: 'Morphology' },
  { key: 'ecology', label: 'Ecology' },
  { key: 'phenology', label: 'Phenology' },
  { key: 'pollinators', label: 'Pollinators' },
  { key: 'literature', label: 'Literature' },
  { key: 'cultivation', label: 'Cultivation' },
  { key: 'knowledge_graph', label: 'Knowledge graph' },
  { key: 'calyx_narrative', label: 'Calyx narrative' },
  { key: 'research_gaps', label: 'Research gaps' },
];

function formatConfidence(confidence: number | null): string {
  if (typeof confidence !== 'number' || !Number.isFinite(confidence)) {
    return 'confidence not supplied';
  }
  return confidence.toFixed(2);
}

const DOSSIER_UNAVAILABLE_COPY: Record<DossierUnavailableReason, string> = {
  not_found: 'The evidence dossier read returned not found. That response does not establish whether a canonical taxon record exists.',
  identity_mismatch:
    'Withheld: the canonical record found for this page is a different taxon than the one this page is about.',
  service_unavailable:
    'The evidence service could not be reached, so it is not known whether a dossier exists.',
  invalid_contract:
    'The evidence service answered, but its response did not match the dossier contract, so nothing from it is shown.',
  no_subject: 'No species identifier or name was given to look up.',
};

type SpeciesPublicRecordResult = SpeciesDossierData | null;

/** Why the evidence dossier is not shown; each maps to its own journey state. */
type DossierFailure = 'unavailable' | 'permission_required' | 'unconfirmed';

function dossierFailureFor(
  resolution: Exclude<DossierSubjectResolution, { state: 'resolved' }>,
): DossierFailure {
  if (resolution.state === 'permission_required') return 'permission_required';
  // An ambiguity renders its own withheld state and candidate list first.
  if (resolution.state === 'unconfirmed' || resolution.state === 'ambiguous') return 'unconfirmed';
  return 'unavailable';
}

/**
 * SpeciesDossier — detail page for a single orchid species.
 *
 * Route: /species/:slug  (slug = taxonomy_id)
 *
 * Shows full taxonomy, conservation status, native range / habitat notes,
 * a "View on Atlas" action (opens the Atlas filtered to this species), and a
 * "Mycorrhizal Partners" section that gracefully degrades to "Data coming
 * soon" when the backend returns 404 / no records.
 */

const SpeciesDossier: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const taxonomyId = slug ?? '';
  // A link from a surface keyed by another id space (the public species search)
  // names its subject, so the dossier can be checked against it.
  const [searchParams] = useSearchParams();
  const linkedName = (searchParams.get('name') ?? '').trim() || null;
  const candidateParam = searchParams.get('dossierCandidate') ?? '';
  const dossierCandidate = linkedName === taxonomyId && /^\d+$/.test(candidateParam)
    ? candidateParam : null;

  const [data, setData] = useState<SpeciesDossierData | null>(null);
  const [loading, setLoading] = useState(true);
  const [partners, setPartners] = useState<MycorrhizalPartner[]>([]);
  const [mycoStatus, setMycoStatus] = useState<number>(0);
  const [mycoLoading, setMycoLoading] = useState(true);
  const [dossier, setDossier] = useState<SpeciesDossierEnvelope | null>(null);
  const [dossierLoading, setDossierLoading] = useState(true);
  // Why no dossier is shown, kept distinct: a failed read, a permission
  // boundary and "no dossier is this subject" are different states.
  const [dossierFailure, setDossierFailure] = useState<DossierFailure | null>(null);
  const dossierError = dossierFailure !== null;
  const [dossierUnavailableReason, setDossierUnavailableReason] = useState<DossierUnavailableReason | null>(null);
  const [subjectConflict, setSubjectConflict] = useState<
    Extract<PageSubject, { state: 'conflict' }> | null
  >(null);
  const [dossierAmbiguity, setDossierAmbiguity] = useState<
    Extract<DossierSubjectResolution, { state: 'ambiguous' }> | null
  >(null);
  const [federation, setFederation] = useState<FederationResolveResult | null>(null);
  const [federationLoading, setFederationLoading] = useState(true);
  const [federationError, setFederationError] = useState(false);
  const [candidateBusyId, setCandidateBusyId] = useState<string | null>(null);
  // A chosen Calyx canonical taxon can differ from the public route's taxon ID.
  // Keep its dossier separate from route-keyed public fields until a verified
  // crosswalk exists. The key also stops a prior route's selection carrying over.
  // The public record request for the current route, kept so "Try again" on the
  // dossier re-runs only the dossier resolution and reuses this answer.
  const speciesRequestRef = useRef<Promise<SpeciesPublicRecordResult> | null>(null);
  const dossierRetry = useRef<AbortController | null>(null);
  const routeKey = JSON.stringify([taxonomyId, linkedName, dossierCandidate]);
  const currentRouteKey = useRef(routeKey);
  currentRouteKey.current = routeKey;
  const candidateRequestVersion = useRef(0);
  const [selectedCandidate, setSelectedCandidate] = useState<{
    routeKey: string;
    taxonId: string;
  } | null>(null);
  const selectedCandidateId =
    selectedCandidate?.routeKey === routeKey ? selectedCandidate.taxonId : null;

  // A person resolving a federation ambiguity: re-run the same governed
  // resolution chain, but with the candidate's canonical taxon id as the route
  // id. The withheld-state contract is unchanged — a dossier is only shown
  // when its identity still matches this page's subject name.
  const selectDossierCandidate = async (candidateTaxonId: string, subjectName: string) => {
    if (candidateBusyId) return;
    const requestVersion = ++candidateRequestVersion.current;
    const originRouteKey = routeKey;
    const stillCurrent = () =>
      currentRouteKey.current === originRouteKey &&
      candidateRequestVersion.current === requestVersion;

    setCandidateBusyId(candidateTaxonId);
    setDossierFailure(null);
    setDossierUnavailableReason(null);
    try {
      const { resolution, reason } = await resolveDossierForSubjectOutcome(
        candidateTaxonId,
        subjectName,
        { fetchDossier: fetchSpeciesDossier, resolveSpecies: resolveFederatedSpecies },
      );
      if (!stillCurrent()) return;

      if (resolution.state === 'resolved') {
        // The old route's public image, conservation, and fungal data must not
        // be presented as evidence for the newly selected canonical taxon.
        setSelectedCandidate({ routeKey: originRouteKey, taxonId: candidateTaxonId });
        setDossier(resolution.dossier);
        setDossierAmbiguity(null);
        setFederation(null);
        setFederationError(false);
        setFederationLoading(true);
        resolveFederatedSpecies(
          { taxonId: resolution.dossier.identity?.taxon_id || candidateTaxonId },
        )
          .then((result) => {
            if (stillCurrent()) setFederation(result);
          })
          .catch(() => {
            if (stillCurrent()) setFederationError(true);
          })
          .finally(() => {
            if (stillCurrent()) setFederationLoading(false);
          });
      } else {
        if (resolution.state === 'ambiguous') setDossierAmbiguity(resolution);
        setDossierFailure(dossierFailureFor(resolution));
        setDossierUnavailableReason(reason);
      }
    } catch {
      if (stillCurrent()) setDossierFailure('unavailable');
    } finally {
      if (stillCurrent()) setCandidateBusyId(null);
    }
  };

  const runDossierResolution = (
    speciesRequest: Promise<SpeciesPublicRecordResult>,
    signal: AbortSignal,
  ) => {
    // The dossier is shown only when its identity is this page's subject; the
    // route id alone may belong to another id space (see resolveDossierForSubject).
    setDossierLoading(true);
    setDossierFailure(null);
    setDossierUnavailableReason(null);
    setDossierAmbiguity(null);
    setSubjectConflict(null);
    setDossier(null);
    setFederationLoading(true);
    setFederationError(false);
    setFederation(null);
    speciesRequest
      .then((d) => {
        if (signal.aborted) return { resolution: { state: 'unavailable', status: null }, reason: null } as DossierSubjectOutcome;
        const publicName =
          (dossierCandidate && sameScientificName(linkedName, d?.scientific_name) ? d?.scientific_name : null) ||
          d?.canonical_name ||
          d?.scientific_name ||
          [d?.genus, d?.species ?? d?.specific_epithet].filter(Boolean).join(' ') ||
          null;
        // See pageSubject: the link's name outranks the id-keyed public detail,
        // and a disagreement between them fails closed.
        const subject = pageSubject({ linkedName, publicName, slug: taxonomyId });
        if (subject.state === 'conflict') {
          if (!signal.aborted) setSubjectConflict(subject);
          return { resolution: { state: 'unavailable', status: null }, reason: null } as DossierSubjectOutcome;
        }
        return resolveDossierForSubjectOutcome(
          dossierCandidate ?? taxonomyId,
          subject.name,
          { fetchDossier: fetchSpeciesDossier, resolveSpecies: resolveFederatedSpecies },
          signal,
        );
      })
      .then(({ resolution, reason }) => {
        if (signal.aborted) return undefined;
        if (resolution.state !== 'resolved') {
          if (resolution.state === 'ambiguous') setDossierAmbiguity(resolution);
          setDossierFailure(dossierFailureFor(resolution));
          setDossierUnavailableReason(reason);
          return undefined;
        }
        setDossier(resolution.dossier);
        return resolveFederatedSpecies(
          { taxonId: resolution.dossier.identity?.taxon_id || taxonomyId },
          signal,
        )
          .then((result) => {
            if (!signal.aborted) setFederation(result);
          })
          .catch(() => {
            if (!signal.aborted) setFederationError(true);
          });
      })
      .catch(() => {
        if (!signal.aborted) setDossierFailure('unavailable');
      })
      .finally(() => {
        if (!signal.aborted) {
          setDossierLoading(false);
          setFederationLoading(false);
        }
      });
  };

  useEffect(() => {
    if (!taxonomyId) return;
    const ctrl = new AbortController();
    // Invalidate any candidate selection in flight for the previous route.
    candidateRequestVersion.current += 1;
    setSelectedCandidate(null);
    setCandidateBusyId(null);
    setLoading(true);
    // Route-scoped fields cannot survive navigation or be filled by a late
    // response from the previous species, even if a fetch ignores abort.
    setData(null);
    setPartners([]);
    setMycoStatus(0);
    const speciesRequest = fetchSpeciesPublicRecord(taxonomyId, linkedName, ctrl.signal).catch(
      () => null,
    );
    speciesRequest
      .then((d) => {
        if (!ctrl.signal.aborted) setData(d);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    setMycoLoading(true);
    fetchMycorrhizal(taxonomyId, ctrl.signal)
      .then(({ status, partners }) => {
        if (ctrl.signal.aborted) return;
        setMycoStatus(status);
        setPartners(partners);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setMycoStatus(0);
          setPartners([]);
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setMycoLoading(false);
      });

    speciesRequestRef.current = speciesRequest;
    dossierRetry.current?.abort();
    dossierRetry.current = null;
    runDossierResolution(speciesRequest, ctrl.signal);

    return () => {
      ctrl.abort();
      dossierRetry.current?.abort();
      candidateRequestVersion.current += 1;
    };
    // runDossierResolution reads only the route values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taxonomyId, linkedName, dossierCandidate]);

  // The Atlas and Calyx links carry only the species name. Remember which record
  // is on screen, so a name held by several records is not asked about again.
  useEffect(() => {
    if (dossier) recordOpenedDossier(dossier.identity);
  }, [dossier]);

  // "Try again" on the dossier: re-run only the dossier resolution for this
  // route, reusing the public record already read. The public record, the
  // fungal partners and the photographs are not read again.
  const retryDossier = () => {
    const speciesRequest = speciesRequestRef.current;
    if (!speciesRequest) return;
    dossierRetry.current?.abort();
    const ctrl = new AbortController();
    dossierRetry.current = ctrl;
    // A retry starts from the route's own dossier, not a previously chosen candidate.
    candidateRequestVersion.current += 1;
    setSelectedCandidate(null);
    setCandidateBusyId(null);
    runDossierResolution(speciesRequest, ctrl.signal);
  };

  // On a subject conflict the id-keyed public record may be another species,
  // so neither its name nor its fields stand for this page's subject.
  const subjectData = subjectConflict || selectedCandidateId ? null : data;
  const visiblePartners = selectedCandidateId ? [] : partners;
  const visibleMycoLoading = selectedCandidateId ? false : mycoLoading;
  const visibleMycoStatus = selectedCandidateId ? 0 : mycoStatus;
  const name =
    subjectConflict?.linkedName ||
    subjectData?.canonical_name ||
    subjectData?.scientific_name ||
    [subjectData?.genus, subjectData?.species ?? subjectData?.specific_epithet]
      .filter(Boolean)
      .join(' ') ||
    dossier?.identity.display_name ||
    linkedName ||
    decodeURIComponent(taxonomyId);

  // The accepted name and any synonym come from the dossier's own identity record. A name
  // the visitor followed that the record lists as a synonym is shown as a synonym.
  const nameStanding =
    dossier && !dossierError && !subjectConflict
      ? dossierNameStanding(dossier, linkedName || name)
      : ({ kind: 'unconfirmed' } as const);
  const headingName = nameStanding.kind === 'synonym' ? nameStanding.acceptedName : name;
  const dossierNextSteps = [
    { label: 'Try again', onClick: retryDossier },
    { label: 'Search species', to: '/species' },
  ] as [{ label: string; onClick: () => void }, { label: string; to: string }];

  const image = subjectData?.hero_image_url || subjectData?.representative_image_url || null;
  // Resolve one governed canonical species identity for every public
  // continuation. Atlas, Research, and Calyx therefore either receive the same
  // exact subject or all fail closed; none may widen an opaque route/taxonomy
  // id or independently choose a different identity fallback.
  const continuumActions = speciesDossierContinuumActions({
    acceptedName: dossier?.identity.accepted_name,
    fullScientificName: dossier?.identity.full_scientific_name,
    canonicalName: subjectData?.canonical_name,
    scientificName: subjectData?.scientific_name,
  });
  const atlasHref = continuumActions?.atlas ?? null;
  const researchHref = continuumActions?.research ?? null;
  const calyxHref = continuumActions?.calyx ?? null;

  const federatedPartner =
    federation?.status === 'resolved' && federation.partner_slug
      ? dossier?.partner_references.find(
          (partner) => partner.partner_id === federation.partner_slug,
        ) ?? null
      : null;
  const federatedSourceName = federatedPartner?.partner_name || federation?.partner_slug || null;
  const federatedAttribution =
    federatedPartner?.attribution_text || federation?.explanation || null;
  const federatedSourceUrl =
    federation?.reciprocal_source_url || federatedPartner?.source_url || null;
  const hasFederatedMatch =
    federation?.status === 'resolved' && Boolean(federation.partner_slug);

  // The photo gallery is keyed by the World Plants backbone id of the dossier's own graph link, never by
  // the route id (public.orchid_taxonomy, another id space). No one-to-one link, no gallery.
  const galleryTaxonId =
    dossier && !dossierError && !subjectConflict ? dossierBackboneTaxonId(dossier) : null;
  const galleryName = dossier?.identity.accepted_name || dossier?.identity.display_name || name;

  const matrixHref = dossier
    ? speciesDossierMatrixHref(dossier.matrix_url, {
        taxonId: dossier.identity.taxon_id || taxonomyId,
        taxonLabel:
          dossier.identity.accepted_name || dossier.identity.full_scientific_name || name,
      })
    : null;

  return (
    <div
      className="min-h-screen bg-[#04050d] text-[#f5f0e8]"
      style={{ fontFamily: '"Inter", system-ui, sans-serif' }}
    >
      <style>{`
        .font-display { font-family: 'Playfair Display','Cormorant Garamond',Georgia,serif; }
        .font-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
      `}</style>
      <Navbar />

      <main className="pt-28 pb-20">
        <section className="max-w-[1100px] mx-auto px-6 lg:px-10">
          <Link
            to="/species"
            className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.24em] uppercase text-[#cfc8b8]/55 hover:text-[#c9a24a] transition-colors mb-8"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to species search
          </Link>

          {loading ? (
            <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.2em] uppercase text-[#cfc8b8]/70 py-20">
              <Loader2 className="h-5 w-5 animate-spin text-[#c9a24a]" />
              Loading dossier…
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Image */}
              <div className="lg:col-span-1">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#0a0d1c] border border-white/[0.08]">
                  {image ? (
                    <img
                      src={image}
                      alt={name}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                      <ImageOff
                        className="h-9 w-9 text-[#c9a24a]/40 mb-3"
                        strokeWidth={1.2}
                      />
                      <div className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#c9a24a]/70">
                        Awaiting record imagery
                      </div>
                    </div>
                  )}
                </div>

                {atlasHref && (
                  <Link
                    to={atlasHref}
                    className="mt-4 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#c9a24a] text-[#14140a] hover:bg-[#deb866] transition-colors font-mono text-[11px] tracking-[0.2em] uppercase"
                  >
                    <MapIcon className="h-4 w-4" /> View on Atlas
                  </Link>
                )}
                {researchHref && (
                  <Link
                    to={researchHref}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#c9a24a]/50 bg-[#c9a24a]/[0.08] text-[#c9a24a] hover:bg-[#c9a24a]/[0.14] transition-colors font-mono text-[11px] tracking-[0.2em] uppercase"
                  >
                    <FlaskConical className="h-4 w-4" /> Continue in Research
                  </Link>
                )}
                {calyxHref && (
                  <Link
                    to={calyxHref}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#c9a24a]/50 bg-[#c9a24a]/[0.08] text-[#c9a24a] hover:bg-[#c9a24a]/[0.14] transition-colors font-mono text-[11px] tracking-[0.2em] uppercase"
                  >
                    <MessagesSquare className="h-4 w-4" /> Ask Calyx
                  </Link>
                )}
                {matrixHref && (
                  <Link
                    to={matrixHref}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#c9a24a]/50 bg-[#c9a24a]/[0.08] text-[#c9a24a] hover:bg-[#c9a24a]/[0.14] transition-colors font-mono text-[11px] tracking-[0.2em] uppercase"
                  >
                    <FileCheck2 className="h-4 w-4" /> Continue in Matrix
                  </Link>
                )}
              </div>

              {/* Detail */}
              <div className="lg:col-span-2">
                <h1 className="font-display italic text-3xl md:text-4xl text-[#faf7f2] leading-tight">
                  {headingName}
                </h1>
                {nameStanding.kind !== 'unconfirmed' && (
                  <p
                    data-testid="dossier-name-standing"
                    data-name-standing={nameStanding.kind}
                    className="mt-2 font-body text-[13px] text-[#cfc8b8]/80"
                  >
                    {nameStanding.kind === 'synonym' ? (
                      <>
                        Accepted name: <i>{nameStanding.acceptedName}</i>. The name you followed,{' '}
                        <i>{nameStanding.followedName}</i>, is recorded as a synonym of it.
                      </>
                    ) : (
                      <>
                        Accepted name: <i>{nameStanding.acceptedName}</i>.
                      </>
                    )}
                    {nameStanding.synonyms.length > 0 && (
                      <span data-testid="dossier-synonyms">
                        {' '}
                        Synonyms recorded: {nameStanding.synonyms.join('; ')}.
                      </span>
                    )}
                  </p>
                )}
                {/* A followed synonym's authority is not shown under the accepted name. */}
                {subjectData?.authority && nameStanding.kind !== 'synonym' && (
                  <div className="mt-1 font-body italic text-[13px] text-[#cfc8b8]/65">
                    {subjectData.authority}
                    {subjectData.common_name ? ` · ${subjectData.common_name}` : ''}
                  </div>
                )}

                {selectedCandidateId && (
                  <p
                    data-testid="candidate-public-fields-withheld"
                    className="mt-3 font-body text-[12px] text-[#cfc8b8]/70"
                  >
                    Public record and fungal-partner fields from the original route are withheld
                    for selected canonical taxon {selectedCandidateId} until their identities
                    are independently matched.
                  </p>
                )}

                {galleryTaxonId && (
                  <SpeciesPhotoGallery
                    key={galleryTaxonId}
                    taxonId={galleryTaxonId}
                    speciesName={galleryName}
                  />
                )}

                {/* Taxonomy */}
                <Block icon={GitBranch} title="Taxonomy">
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Field label="Family" value={subjectData?.family} />
                    <Field label="Tribe" value={subjectData?.tribe} />
                    <Field label="Genus" value={subjectData?.genus} />
                    <Field
                      label="Species"
                      value={subjectData?.species ?? subjectData?.specific_epithet}
                    />
                  </dl>
                </Block>

                {/* Conservation */}
                <Block icon={ShieldAlert} title="Conservation status">
                  {subjectData?.conservation_status ? (
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#c9a24a]/40 bg-[#c9a24a]/[0.08] font-mono text-[11px] tracking-[0.16em] uppercase text-[#c9a24a]">
                      {subjectData.conservation_status}
                      {subjectData.iucn_code ? ` · ${subjectData.iucn_code}` : ''}
                    </span>
                  ) : (
                    <Empty>Not yet assessed in the Continuum record.</Empty>
                  )}
                  {dossier && !dossierError && (
                    <DossierSectionBlock
                      label="Conservation evidence"
                      section={dossier.conservation}
                      className="mt-3"
                    />
                  )}
                </Block>

                {/* Range / habitat */}
                <Block icon={Leaf} title="Native range & habitat">
                  {subjectData?.region || subjectData?.habitat || subjectData?.description ? (
                    <div className="space-y-2 font-body text-[14px] text-[#cfc8b8]/85 leading-relaxed">
                      {subjectData?.region && (
                        <p>
                          <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#c9a24a] mr-2">
                            Range
                          </span>
                          {subjectData.region}
                        </p>
                      )}
                      {subjectData?.habitat && (
                        <p>
                          <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#c9a24a] mr-2">
                            Habitat
                          </span>
                          {subjectData.habitat}
                        </p>
                      )}
                      {subjectData?.description && <p>{subjectData.description}</p>}
                    </div>
                  ) : (
                    <Empty>Range and habitat notes not yet linked.</Empty>
                  )}
                  {dossier && !dossierError && (
                    <DossierSectionBlock
                      label="Distribution"
                      section={dossier.distribution}
                      className="mt-3"
                    />
                  )}
                </Block>

                {/* Mycorrhizal partners */}
                <Block icon={Network} title="Mycorrhizal partners">
                  {visibleMycoLoading ? (
                    <div className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] uppercase text-[#cfc8b8]/60">
                      <Loader2 className="h-3 w-3 animate-spin" /> Querying fungal
                      associations…
                    </div>
                  ) : !subjectConflict && visiblePartners.length > 0 ? (
                    <ul className="space-y-3">
                      {visiblePartners.map((p, i) => (
                        <li
                          key={i}
                          className="rounded-xl border border-white/[0.08] bg-[#0a0d1c]/70 p-4"
                        >
                          <div className="font-display italic text-[16px] text-[#faf7f2]">
                            {p.fungal_taxon ?? 'Fungal partner'}
                          </div>
                          <div className="mt-1 font-mono text-[9px] tracking-[0.16em] uppercase text-[#c9a24a]/75">
                            {[p.family, p.type].filter(Boolean).join(' · ')}
                          </div>
                          {p.note && (
                            <p className="mt-2 font-body text-[13px] text-[#cfc8b8]/75 italic">
                              {p.note}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>
                      Data coming soon
                      {visibleMycoStatus === 404 ? ' · no record yet' : ''}.
                    </Empty>
                  )}
                </Block>

                {/* Federated attribution — only backend-supplied identities and citations. */}
                <Block icon={Network} title="Federated attribution">
                  {federationLoading ? (
                    <div className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] uppercase text-[#cfc8b8]/60">
                      <Loader2 className="h-3 w-3 animate-spin" /> Resolving federated source…
                    </div>
                  ) : federationError ? (
                    <Empty>Federated source unavailable.</Empty>
                  ) : hasFederatedMatch ? (
                    <div data-testid="federated-attribution" className="rounded-xl border border-white/[0.08] bg-[#0a0d1c]/70 p-4">
                      <div className="font-display italic text-[16px] text-[#faf7f2]">
                        {federatedSourceName}
                      </div>
                      {federatedAttribution && (
                        <p className="mt-2 font-body text-[13px] text-[#cfc8b8]/75">
                          {federatedAttribution}
                        </p>
                      )}
                      {federatedSourceUrl && (
                        <a
                          href={federatedSourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block font-mono text-[9px] tracking-[0.1em] uppercase text-[#c9a24a] hover:text-[#deb866]"
                        >
                          Federated source
                        </a>
                      )}
                    </div>
                  ) : (
                    <Empty>Not federated for this species.</Empty>
                  )}
                </Block>

                {/* Evidence dossier — evidence_state / confidence / license / attribution */}
                <Block icon={FileCheck2} title="Evidence dossier">
                  {dossierLoading ? (
                    <div className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] uppercase text-[#cfc8b8]/60">
                      <Loader2 className="h-3 w-3 animate-spin" /> Loading evidence
                      receipts…
                    </div>
                  ) : subjectConflict ? (
                    <div data-testid="dossier-subject-conflict">
                      <Empty>
                        This link names {subjectConflict.linkedName}, but the record under this
                        id is {subjectConflict.publicName}. The evidence dossier is withheld
                        because the page cannot tell which species it is about.
                      </Empty>
                      <JourneyState
                        kind="withheld"
                        detail="No dossier is shown for a species this page cannot identify."
                        actions={[{ label: 'Search species by name', to: '/species' }]}
                      />
                    </div>
                  ) : dossierAmbiguity ? (
                    <div data-testid="dossier-ambiguous">
                      <Empty>
                        More than one canonical taxon is named {dossierAmbiguity.subjectName}. The
                        evidence dossier is withheld until a person chooses which one this page
                        is about.
                      </Empty>
                      <p className="mt-2 font-body text-[12px] text-[#cfc8b8]/80">
                        What you can do next: choose the taxon you mean below, or{' '}
                        <Link to="/species" className="underline underline-offset-4">
                          search species
                        </Link>
                        .
                      </p>
                      {dossierAmbiguity.candidates.length > 0 && (
                        <ul className="mt-2 space-y-1 font-mono text-[10px] tracking-[0.1em] text-[#cfc8b8]/70">
                          {dossierAmbiguity.candidates.map((candidate) => (
                            <li key={candidate.taxon_id}>
                              <button
                                type="button"
                                disabled={candidateBusyId !== null}
                                onClick={() =>
                                  selectDossierCandidate(
                                    String(candidate.taxon_id),
                                    dossierAmbiguity.subjectName,
                                  )
                                }
                                className="text-left underline decoration-dotted underline-offset-4 transition-colors hover:text-[#f0e9d8] disabled:opacity-50"
                              >
                                {candidate.accepted_name} · canonical taxon {candidate.taxon_id}
                                {candidateBusyId === String(candidate.taxon_id) ? ' — resolving…' : ''}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : dossierFailure === 'permission_required' ? (
                    <JourneyState
                      kind="permission_required"
                      testId="dossier-permission-required"
                      detail="The evidence dossier service refused this request for lack of sign-in or permission. Nothing is implied about this species' evidence."
                      actions={dossierNextSteps}
                    />
                  ) : dossierFailure === 'unconfirmed' ? (
                    <div>
                      <JourneyState
                        kind="absent"
                        testId="dossier-identity-unconfirmed"
                        detail="No evidence dossier is recorded under this exact name. A dossier for a related or similarly named taxon is not shown in its place."
                        actions={dossierNextSteps}
                      />
                      <DossierReadDetail reason={dossierUnavailableReason} />
                    </div>
                  ) : dossierError || !dossier ? (
                    <div>
                      <JourneyState
                        kind="unavailable"
                        testId="dossier-unavailable"
                        detail="Evidence dossier is not currently available. The dossier service could not be read, so no dossier is shown."
                        actions={dossierNextSteps}
                      />
                      <DossierReadDetail reason={dossierUnavailableReason} />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <EvidenceManifestPanel dossier={dossier} />
                      {DOSSIER_SECTIONS.map(({ key, label }) => (
                        <DossierSectionBlock
                          key={key}
                          label={label}
                          section={dossier[key] as DossierSection}
                        />
                      ))}
                    </div>
                  )}
                </Block>
              </div>
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
};

function DossierReadDetail({ reason }: { reason: DossierUnavailableReason | null }) {
  return reason ? (
    <div data-testid="dossier-unavailable-reason" data-reason={reason} className="mt-2">
      <Empty>{DOSSIER_UNAVAILABLE_COPY[reason]}</Empty>
    </div>
  ) : null;
}

function Block({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-8 border-t border-white/[0.08] pt-6">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="h-4 w-4 text-[#c9a24a]" />
        <div className="font-mono text-[10px] tracking-[0.26em] uppercase text-[#c9a24a]">
          {title}
        </div>
      </div>
      {children}
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="font-mono text-[9px] tracking-[0.18em] uppercase text-[#7a7466]">
        {label}
      </dt>
      <dd className="mt-1 font-body text-[14px] text-[#faf7f2]">
        {value || '—'}
      </dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#7a7466]">
      {children}
    </div>
  );
}

function EvidenceStatePill({ state }: { state: EvidenceState }) {
  const label = EVIDENCE_STATE_LABEL[state] ?? 'Unknown';
  return (
    <span
      data-testid="evidence-state"
      className="inline-flex items-center px-2 py-0.5 rounded-full border border-[#c9a24a]/40 bg-[#c9a24a]/[0.08] font-mono text-[9px] tracking-[0.16em] uppercase text-[#c9a24a]"
    >
      {label}
    </span>
  );
}

function EvidenceReceiptCard({ receipt }: { receipt: EvidenceReceipt }) {
  return (
    <li
      data-testid="evidence-receipt"
      className="rounded-lg border border-white/[0.06] bg-[#0a0d1c]/60 p-3 [overflow-wrap:anywhere]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-body text-[12px] text-[#faf7f2]">
          {receipt.source_name || receipt.source_id}
        </span>
        <EvidenceStatePill state={receipt.evidence_state} />
      </div>
      <div
        data-testid="evidence-confidence"
        className="mt-1 font-mono text-[9px] tracking-[0.1em] uppercase text-[#cfc8b8]/60"
      >
        Confidence: {formatConfidence(receipt.confidence)}
      </div>
      <div
        data-testid="evidence-license"
        className="mt-0.5 font-mono text-[9px] tracking-[0.1em] uppercase text-[#cfc8b8]/60"
      >
        License: {receipt.license || 'not stated'}
      </div>
      {receipt.attribution && (
        <div
          data-testid="evidence-attribution"
          className="mt-1 font-body text-[11px] italic text-[#cfc8b8]/70"
        >
          {receipt.attribution}
        </div>
      )}
      {receipt.source_url && (
        <a
          href={receipt.source_url}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-block font-mono text-[9px] tracking-[0.1em] uppercase text-[#c9a24a] hover:text-[#deb866]"
        >
          Source
        </a>
      )}
    </li>
  );
}

function DossierSectionBlock({
  label,
  section,
  className,
}: {
  label: string;
  section: DossierSection;
  className?: string;
}) {
  // Paired relations carry their own source, so their receipts are not listed a second time.
  const relations = dossierGraphRelations(section);
  const receipts = relations ? section.receipts.slice(relations.length) : section.receipts;
  return (
    <div
      data-testid="dossier-section"
      data-section-label={label}
      className={`rounded-xl border border-white/[0.08] bg-[#0a0d1c]/40 p-4${className ? ` ${className}` : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#cfc8b8]/80">
          {label}
        </span>
        <EvidenceStatePill state={section.state} />
      </div>
      <p
        data-testid="dossier-section-message"
        className="mt-2 font-body text-[12px] text-[#cfc8b8]/70"
      >
        {sectionMessage(section)}
      </p>
      {sectionExcerpts(section).length > 0 && (
        <dl data-testid="dossier-section-excerpts" className="mt-3 space-y-2">
          {sectionExcerpts(section).map((excerpt, i) => (
            <div key={`${excerpt.label}-${i}`}>
              <dt className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#cfc8b8]/60">
                {excerpt.label}
                {excerpt.evidenceState ? ` · ${excerpt.evidenceState}` : ''}
              </dt>
              <dd className="mt-0.5 whitespace-pre-line font-body text-[12px] text-[#cfc8b8]/85">
                {excerpt.text}
                {excerpt.truncated ? ' [excerpt shortened]' : ''}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {relations && (
        <div className="text-[#cfc8b8]"><DossierGraphRelations relations={relations} /></div>
      )}
      {receipts.length > 0 && (
        <ul className="mt-3 space-y-2">
          {receipts.map((receipt, i) => (
            <EvidenceReceiptCard key={`${receipt.source_id}-${i}`} receipt={receipt} />
          ))}
        </ul>
      )}
    </div>
  );
}

export default SpeciesDossier;
