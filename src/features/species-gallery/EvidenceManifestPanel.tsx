import { useEffect, useState } from 'react';
import JourneyState from '@/components/journey/JourneyState';
import { CALYX_BACKEND_BASE_URL } from '@/lib/backendConfig';
import {
  ABSENT_SECTION_DETAIL,
  readEvidenceManifest,
  type EvidenceManifest,
} from '@/lib/dossierEvidenceManifest';
import type { SpeciesDossierEnvelope } from '@/lib/speciesDossier';
import {
  EVIDENCE_CLASS_BOUNDARY,
  EVIDENCE_CLASS_LABEL,
  manifestEvidenceClass,
  manifestReviewLabel,
  manifestReviewStanding,
} from '@/lib/manifestEvidenceClass';

type Result =
  | { kind: 'loading' | 'unavailable' | 'withheld' | 'permission_required' }
  | { kind: 'present'; manifest: EvidenceManifest };

export function manifestForDossier(payload: unknown, key: string, pageId: string): EvidenceManifest | null {
  const parsed = readEvidenceManifest(payload);
  return parsed?.acceptedTaxonRef === key && parsed.dossierRef === `calyx:${pageId}`
    ? parsed : null;
}

const SCOPED_FACETS = new Set([
  'graph relationship facet: pollination_cited',
  'graph relationship facet: flower_visitation',
  'graph relationship facet: remark_pollinator',
  'graph relationship facet: mycorrhiza_cited',
]);

const LABELS = {
  reviewed_pollination_record: 'Includes a reviewed pollination record.',
  unreviewed_pollination_record_only: 'Unreviewed pollination citations only; not reviewed pollination evidence.',
  no_pollination_record_visit_remark_or_association_only: 'Visits, remarks or associations only; no pollination record retrieved.',
};

export default function EvidenceManifestPanel({ dossier }: { dossier: SpeciesDossierEnvelope }) {
  const identity = dossier.graph_identity;
  const pageId = String(dossier.identity.taxon_id).replace(/^calyx:/, '');
  const key = identity?.canonical_key ?? '';
  const name = dossier.identity.accepted_name;
  const eligible = identity?.status === 'available' && identity.link_state === 'linked' &&
    identity.canonical_key_kind === 'backbone_row' && String(identity.older_id) === pageId &&
    /^taxon:[1-9][0-9]{0,18}$/.test(key) && /^[0-9]{1,18}$/.test(pageId) && !!name;
  const requestKey = eligible ? `${pageId}|${key}|${name}` : '';
  const [result, setResult] = useState<{ requestKey: string; value: Result } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!eligible || !name) return;
    const ctrl = new AbortController();
    const finish = (value: Result) => {
      if (!ctrl.signal.aborted) setResult({ requestKey, value });
    };
    const url = `${CALYX_BACKEND_BASE_URL}/api/platform/species/${encodeURIComponent('calyx:' + pageId)}/evidence-manifest?name=${encodeURIComponent(name)}`;
    void (async () => {
      try {
        const response = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
        if (!response.ok) {
          finish({ kind: response.status === 401 || response.status === 403 ? 'permission_required' : 'unavailable' });
          return;
        }
        const payload: unknown = await response.json();
        if (payload && typeof payload === 'object' && 'state' in payload && payload.state === 'withheld') {
          finish({ kind: 'withheld' });
          return;
        }
        const manifest = manifestForDossier(payload, key, pageId);
        finish(manifest ? { kind: 'present', manifest } : { kind: 'unavailable' });
      } catch {
        finish({ kind: 'unavailable' });
      }
    })();
    return () => ctrl.abort();
  }, [eligible, name, key, pageId, requestKey, attempt]);

  const state: Result = !eligible ? { kind: 'unavailable' } :
    result?.requestKey === requestKey ? result.value : { kind: 'loading' };
  const retry = () => { setResult(null); setAttempt(n => n + 1); };
  return (
    <section data-testid="dossier-evidence-manifest" className="space-y-3 border-t border-white/10 pt-4">
      <h3 className="font-mono text-xs uppercase tracking-wider">Graph evidence manifest</h3>
      {state.kind === 'present' ? (
        <>
          <p className="text-xs">Scope: {state.manifest.sourcesRead.join('; ')}. This is not a scientific review.</p>
          <p className="text-xs" data-testid="manifest-evidence-class-boundary">{EVIDENCE_CLASS_BOUNDARY}</p>
          <ul className="space-y-2 text-xs">
            {state.manifest.sections.map(section => {
              const notAssessed = section.kind === 'absent' && state.manifest.sourcesRead.every(source => SCOPED_FACETS.has(source)) &&
                section.section !== 'pollinator_relationships' && section.section !== 'mycorrhizal_relationships';
              return (
              <li key={section.section}>
                <strong>{section.section.replace(/_/g, ' ')}: {notAssessed ? 'not assessed' : section.kind}</strong>
                {section.kind === 'present' && (
                  <div>
                    {section.section === 'pollinator_relationships' && <p>{section.stateQualifier
                      ? LABELS[section.stateQualifier]
                      : 'Legacy manifest: pollination qualification unavailable.'}</p>}
                    <p>{section.servedRecordCount} retrieved records.</p>
                    {section.sources.map((source, index) => (
                      <div
                        className="break-all"
                        key={index}
                        data-testid="manifest-source"
                        data-evidence-class={manifestEvidenceClass(source.relation)}
                        data-review-standing={manifestReviewStanding(source.reviewState)}
                      >
                        <p data-testid="manifest-source-class">{EVIDENCE_CLASS_LABEL[manifestEvidenceClass(source.relation)]}</p>
                        <p data-testid="manifest-source-review">{manifestReviewLabel(source.reviewState)}</p>
                        <p data-testid="manifest-source-provenance">Source: {source.origin}
                          {source.recordIds?.length ? ` · ${source.recordIds.join(', ')}` : ''}
                          {source.citations.length ? ` · ${source.citations.join('; ')}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                {section.kind === 'absent' && <p>{notAssessed ? 'This section was not assessed by the graph facets listed above.' : ABSENT_SECTION_DETAIL}</p>}
                {section.kind !== 'absent' && section.withheld.map((item, index) => (
                  <p key={index}>{item.recordCount} withheld · {item.reason}</p>
                ))}
              </li>
              );
            })}
          </ul>
        </>
      ) : state.kind === 'loading' ? (
        <JourneyState kind="loading" detail="Reading scoped graph evidence." />
      ) : (
        <JourneyState kind={state.kind} detail={state.kind === 'withheld'
          ? 'Governed records were withheld. No complete manifest is shown.'
          : state.kind === 'permission_required' ? 'The evidence service requires permission.'
          : 'A complete identity-bound graph evidence read is not available; nothing is concluded about this species.'}
          actions={eligible ? [{ label: 'Retry graph evidence', onClick: retry }] : [{ label: 'Search species', to: '/species' }]} />
      )}
    </section>
  );
}
