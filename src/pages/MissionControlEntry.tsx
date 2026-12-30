import { Link, useSearchParams } from 'react-router-dom';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { legacyMissionControlView, MISSION_CONTROL_DASHBOARD, MISSION_CONTROL_SIGN_IN } from '@/lib/missionControlHandoff';
import IntelligenceCenter from './IntelligenceCenter';
import TaxonomyOperations from './TaxonomyOperations';
import TaxonomyReleases from './TaxonomyReleases';

/** The public site hands off to the existing control panel, not a second
 * operational dashboard. Legacy query subviews retain their original gate. */
export default function MissionControlEntry() {
  const [searchParams] = useSearchParams();
  const view = legacyMissionControlView(searchParams);
  if (view) {
    return (
      <ProtectedRoute title="Mission Control · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated.">
        {view === 'taxonomy-operations' ? <TaxonomyOperations />
          : view === 'taxonomy-releases' ? <TaxonomyReleases />
          : <IntelligenceCenter />}
      </ProtectedRoute>
    );
  }

  return (
    <main className="min-h-screen bg-[#f6f0df] text-[#24321f] px-5 py-12 flex items-center justify-center">
      <section className="w-full max-w-xl space-y-5 rounded-xl border border-[#d9caa8] bg-[#fffaf0] p-6 sm:p-10" aria-labelledby="mission-control-title">
        <Link to="/" className="font-serif underline underline-offset-4">Orchid Continuum</Link>
        <h1 id="mission-control-title" className="font-serif text-4xl">Mission Control</h1>
        <p className="leading-relaxed">The existing Orchid Continuum control panel handles project operations and assigned scientific review. Sign in with its organization identity provider; access is determined there, not by a public-site account.</p>
        <a href={MISSION_CONTROL_SIGN_IN} referrerPolicy="no-referrer" rel="noreferrer"
          className="block rounded-lg bg-[#254631] text-white px-5 py-3 text-center font-medium min-h-[48px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
          Open Mission Control sign-in
        </a>
        <p className="text-sm leading-relaxed">Owners, operators, viewers and reviewers are taken to their authorized area after sign-in. No access is granted by this link.</p>
        <a href={MISSION_CONTROL_DASHBOARD} referrerPolicy="no-referrer" rel="noreferrer"
          className="block underline underline-offset-4 py-3 min-h-[48px]">
          Already signed in as an owner, operator or viewer? Open the dashboard
        </a>
      </section>
    </main>
  );
}
