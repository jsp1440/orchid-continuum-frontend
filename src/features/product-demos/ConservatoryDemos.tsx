import React, { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { SYNTHETIC_DATA_NOTICE } from './synthetic';
import { qrSvg } from './qrEncode';
import {
  DEMO_LABEL_TODAY,
  DEMO_VENDOR_PLANTS,
  makeLabelCode,
  normaliseScannedCode,
  resolveLabelCode,
  tamper,
} from './vendorLabels';
import {
  DEMO_LOCATIONS,
  DEMO_PROFILES,
  GROW_VARIABLES,
  MIN_COMPARED,
  SUMMARY_COPY,
  growMatch,
  profileById,
  type MatchSummary,
} from './growMatch';

/**
 * Synthetic demo modes of the existing, sign-in-protected Conservatory pages
 * (CONTINUE #1003). They are mounted inside `/conservatory/*` by query flag
 * (`?demo=vendor`, `?demo=growmatch`) rather than as parallel routes, and they
 * never call the API: the live pages keep their own backend behaviour.
 */

export const VENDOR_DEMO = 'vendor';
export const GROWMATCH_DEMO = 'growmatch';

export function ConservatorySyntheticBanner({ product }: { product: string }) {
  return (
    <div role="note" data-testid="synthetic-demo-banner" className="rounded-xl border border-amber-500/50 bg-amber-50 p-4 text-amber-950">
      <p className="text-xs font-semibold uppercase tracking-[0.18em]">{product} · synthetic demo · NO_API_MODE</p>
      <p className="mt-1 text-sm">{SYNTHETIC_DATA_NOTICE}</p>
    </div>
  );
}

const field = 'mt-1 min-h-[44px] w-full rounded-md border bg-background px-3 py-2 text-base';
const primary = 'min-h-[44px] rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50';
const secondary = 'min-h-[44px] rounded-md border px-4 py-2 text-sm hover:bg-muted';

function scanUrl(code: string, demo: boolean): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/conservatory/scan/${encodeURIComponent(code)}${demo ? `?demo=${VENDOR_DEMO}` : ''}`;
}

// ---------------------------------------------------------------------------
// Labels: /conservatory/labels?demo=vendor
// ---------------------------------------------------------------------------

export function VendorLabelDemo() {
  const [ref, setRef] = useState(DEMO_VENDOR_PLANTS[0].ref);
  const [expires, setExpires] = useState('2027-06-30');
  const plant = DEMO_VENDOR_PLANTS.find((p) => p.ref === ref)!;
  const code = useMemo(() => makeLabelCode(plant.vendor, plant.ref, expires), [plant, expires]);
  const url = scanUrl(code, true);
  const svg = useMemo(() => qrSvg(url, 4), [url]);

  return (
    <div className="space-y-6" data-testid="vendor-label-demo">
      <ConservatorySyntheticBanner product="Vendor QR labels" />
      <div>
        <h2 className="text-3xl font-semibold">Vendor QR label</h2>
        <p className="mt-2 text-muted-foreground">
          Generate the label a vendor would attach at sale. Scanning it opens the plant record; the label never carries a locality.
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <form className="space-y-4 rounded-xl border bg-card p-5 no-print" onSubmit={(e) => e.preventDefault()}>
          <label className="block text-sm font-medium">
            Synthetic plant
            <select aria-label="Synthetic plant" className={field} value={ref} onChange={(e) => setRef(e.target.value)}>
              {DEMO_VENDOR_PLANTS.map((p) => <option key={p.ref} value={p.ref}>{p.demoAccession} · {p.labelText}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Label valid until
            <select aria-label="Label valid until" className={field} value={expires} onChange={(e) => setExpires(e.target.value)}>
              <option value="2027-06-30">2027-06-30 (current)</option>
              <option value="2026-11-30">2026-11-30 (already expired, to see a refusal)</option>
            </select>
          </label>
          <p className="text-xs text-muted-foreground" data-testid="vendor-label-verification-note">
            In live mode, vendor labels are signed on the server with a key that never leaves it, and every scan is verified on
            the server by the same plant resolver used for all labels. This demo runs without a server: its last six characters
            are a check computed in your browser, which catches typing errors and edits but is not a signature.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={() => window.print()}>Print label</button>
            <Link className={secondary} to={`/conservatory/scan/${encodeURIComponent(code)}?demo=${VENDOR_DEMO}`}>Open scan result</Link>
            <Link className={secondary} to={`/conservatory/scan/${encodeURIComponent(tamper(code))}?demo=${VENDOR_DEMO}`}>Try a tampered copy</Link>
            <Link className={secondary} to={`/conservatory/scan?demo=${VENDOR_DEMO}`}>Type a code</Link>
          </div>
        </form>
        <div className="print-zone">
          <article className="plant-label mx-auto max-w-xs rounded-lg border-2 border-black bg-white p-4 text-black" data-testid="vendor-label">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em]">{plant.vendorName} · synthetic</p>
            <p className="mt-1 text-lg font-semibold leading-tight">{plant.labelText}</p>
            <div className="mx-auto mt-3 w-48" aria-label={`QR code for ${code}`} role="img" dangerouslySetInnerHTML={{ __html: svg }} />
            <p className="mt-2 break-all text-center font-mono text-xs" data-testid="vendor-label-code">{code}</p>
            <p className="mt-1 text-center text-[10px]">Valid until {expires}</p>
          </article>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Scan entry: /conservatory/scan  (manual code entry, live or demo)
// ---------------------------------------------------------------------------

export function ScanEntry({ demo }: { demo: boolean }) {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = normaliseScannedCode(value);
    if (!code) return;
    navigate(`/conservatory/scan/${encodeURIComponent(code)}${demo ? `?demo=${VENDOR_DEMO}` : ''}`);
  };
  return (
    <div className="max-w-xl space-y-5" data-testid="scan-entry">
      {demo && <ConservatorySyntheticBanner product="Vendor QR labels" />}
      <h2 className="text-3xl font-semibold">Scan a label</h2>
      <p className="text-muted-foreground">
        Point your phone&rsquo;s camera at the label&rsquo;s QR code: it opens the plant directly. If the code will not scan, type the
        characters printed under it.
      </p>
      <form className="space-y-3 rounded-xl border bg-card p-5" onSubmit={submit}>
        <label className="block text-sm font-medium">
          Code from the label
          <input
            aria-label="Code from the label"
            className={`${field} font-mono uppercase`}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder={demo ? 'OCV1-SV1-P01-270630-XXXXXX' : 'calyx:plant:…'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button type="submit" className={primary} disabled={!value.trim()}>Find plant</button>
      </form>
      <p className="text-xs text-muted-foreground" data-testid="scan-entry-verification-note">
        {demo
          ? 'Demo codes are checked in your browser against synthetic plants only. In live mode, the server verifies every code.'
          : 'The server verifies every code, including signed vendor labels, before it shows a plant.'}
      </p>
      {demo && (
        <p className="text-sm">
          No label yet? <Link className="underline" to={`/conservatory/labels?demo=${VENDOR_DEMO}`}>Generate a synthetic vendor label</Link>.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Scan result: /conservatory/scan/<code>?demo=vendor
// ---------------------------------------------------------------------------

const REFUSAL_HEADING: Record<string, string> = {
  malformed: 'This is not a vendor label code',
  tampered: 'This code has been altered',
  expired: 'This label has expired',
  unknown: 'No plant is registered under this code',
};

export function VendorScanResult({ identifier }: { identifier: string }) {
  const result = resolveLabelCode(identifier);
  return (
    <div className="max-w-2xl space-y-5">
      <ConservatorySyntheticBanner product="Vendor QR labels" />
      {result.status === 'resolved' ? (
        <section className="rounded-xl border bg-card p-5" data-testid="vendor-scan-resolved">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Arrived by scan · {result.plant.vendorName}</p>
          <h2 className="mt-1 text-2xl font-semibold">{result.plant.labelText}</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Demo accession</dt><dd className="font-mono">{result.plant.demoAccession}</dd></div>
            <div><dt className="text-muted-foreground">Label valid until</dt><dd>{result.expires}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted-foreground">Provenance</dt><dd>{result.plant.provenance}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted-foreground">Locality</dt><dd data-testid="vendor-scan-locality">Withheld. Vendor labels never carry where a plant or its parent came from.</dd></div>
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">Label text is shown as the vendor wrote it; it is not a resolved name.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link className={primary} to={`/conservatory/could-i-grow-this?demo=${GROWMATCH_DEMO}&profile=${result.plant.growMatchProfile}`}>GrowMatch this plant</Link>
            <Link className={secondary} to={`/conservatory/scan?demo=${VENDOR_DEMO}`}>Scan another</Link>
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-5" role="alert" data-testid={`vendor-scan-${result.status}`}>
          <h2 className="text-xl font-semibold">{REFUSAL_HEADING[result.status]}</h2>
          <p className="mt-2 text-sm">{result.message}</p>
          <p className="mt-3 break-all font-mono text-xs text-muted-foreground">Scanned: {result.code}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link className={secondary} to={`/conservatory/scan?demo=${VENDOR_DEMO}`}>Type the code again</Link>
            <Link className={secondary} to={`/conservatory/labels?demo=${VENDOR_DEMO}`}>Generate a fresh label</Link>
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// GrowMatch: /conservatory/could-i-grow-this?demo=growmatch[&profile=<id>]
// ---------------------------------------------------------------------------

const SUMMARY_TONE: Record<MatchSummary, string> = {
  strong_match: 'border-emerald-600/40 bg-emerald-50 text-emerald-950',
  workable_with_caveats: 'border-amber-500/50 bg-amber-50 text-amber-950',
  poor_match: 'border-rose-500/50 bg-rose-50 text-rose-950',
  insufficient_evidence: 'border-slate-400/60 bg-slate-50 text-slate-900',
};

const OUTCOME_LABEL: Record<string, string> = {
  within: 'Inside the known range',
  outside: 'Outside the known range',
  conflicting: 'Sources disagree',
  unassessable: 'Cannot be assessed',
};

export function GrowMatchDemo({ initialProfile }: { initialProfile?: string | null }) {
  const [profileId, setProfileId] = useState(profileById(initialProfile)?.id ?? DEMO_PROFILES[0].id);
  const profile = profileById(profileId)!;
  const matches = growMatch(profile, DEMO_LOCATIONS);

  return (
    <div className="space-y-6" data-testid="growmatch-demo">
      <ConservatorySyntheticBanner product="Orchid GrowMatch" />
      <div>
        <h2 className="text-3xl font-semibold">Orchid GrowMatch</h2>
        <p className="mt-2 text-muted-foreground">
          Compare a plant&rsquo;s known requirements with what each of your growing locations actually measures. Every result shows
          its reasons. It is advice to weigh, never a guarantee that a plant will thrive.
        </p>
      </div>

      <label className="block max-w-md text-sm font-medium">
        Plant requirement profile
        <select aria-label="Plant requirement profile" className={field} value={profileId} onChange={(e) => setProfileId(e.target.value)}>
          {DEMO_PROFILES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>

      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="GrowMatch by location">
        {matches.map((m) => (
          <li key={m.location.id} className="rounded-xl border bg-card p-4" data-testid={`growmatch-${m.location.id}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium">{m.location.name}</span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">{m.location.kind.replace(/_/g, ' ')}</span>
            </div>
            <p className={`mt-3 rounded-md border px-3 py-2 text-sm font-semibold ${SUMMARY_TONE[m.summary]}`} data-testid={`growmatch-summary-${m.location.id}`}>
              {SUMMARY_COPY[m.summary].label}
              <span className="block text-xs font-normal">{SUMMARY_COPY[m.summary].rule}</span>
            </p>
            <ul className="mt-3 space-y-2 text-xs" aria-label={`Reasons for ${m.location.name}`}>
              {m.assessments.map((a) => (
                <li key={a.variable} data-outcome={a.outcome} data-testid={`growmatch-${m.location.id}-${a.variable}`}>
                  <span className="font-semibold">{OUTCOME_LABEL[a.outcome]}.</span> {a.explanation}
                  {a.bounds.length > 0 && <span className="block text-muted-foreground">Range from: {[...new Set(a.bounds.map((b) => b.source))].join('; ')}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-muted-foreground">
              Compared {m.compared} of {GROW_VARIABLES.length} variables
              {m.oldestVerdictAgeDays !== null && ` · oldest reading behind this: ${m.oldestVerdictAgeDays} day${m.oldestVerdictAgeDays === 1 ? '' : 's'} old`}.
            </p>
          </li>
        ))}
      </ul>

      <section className="rounded-xl border p-4 text-xs text-muted-foreground" data-testid="growmatch-rules">
        <h3 className="text-sm font-semibold text-foreground">How the summary is decided</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Any compared variable outside its range: {SUMMARY_COPY.poor_match.label}.</li>
          <li>Otherwise, fewer than {MIN_COMPARED} variables compared: {SUMMARY_COPY.insufficient_evidence.label}.</li>
          <li>All {GROW_VARIABLES.length} compared and inside: {SUMMARY_COPY.strong_match.label}.</li>
          <li>Otherwise (none outside, something unsettled): {SUMMARY_COPY.workable_with_caveats.label}.</li>
        </ol>
        <p className="mt-2">
          Sources that disagree are never averaged into a pass. Locations are listed in your order, not ranked. A reading is a
          moment, not a season, and nothing here knows whether a bench has room. Requirement ranges in this demo are synthetic and
          belong to invented profiles, not to real species.
        </p>
      </section>
    </div>
  );
}
