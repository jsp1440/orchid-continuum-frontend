import { Link } from 'react-router-dom';
import { useDailyGenus } from '@/lib/dailyGenusContext';
import { featuredTaxonCalyxHref } from '@/lib/featuredTaxonNavigation';
import {
  buildPublicCalyxGuideModel,
  buildPublicCalyxPrompts,
  evidenceStatusLabel,
  relationshipStatusLabel,
} from '@/lib/publicCalyxContext';

export default function PublicCalyxGuide() {
  const { genus, continuum, continuumStatus } = useDailyGenus();
  const context = buildPublicCalyxGuideModel({ genus, continuum, continuumStatus });
  const calyxHref = featuredTaxonCalyxHref(genus);
  return (
    <section id="ask-calyx" aria-labelledby="home-calyx-title" className="border-y border-white/10 bg-[#0a170f] text-[#f5f0e8]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8">
        <h2 id="home-calyx-title" className="font-serif text-2xl">Ask Calyx about <i>{genus}</i></h2>
        <Link to={calyxHref} className="rounded-full border border-amber-200 px-5 py-3 text-sm">Open Calyx with {genus} context</Link>
        <div className="w-full space-y-4">
          <div data-testid="public-calyx-page-context">
            <p>Featured genus: <i>{context.genus}</i>. Homepage Atlas theme: {context.atlasTheme.label}.</p>
            <p>{evidenceStatusLabel(context)}.</p>
            <p>{context.provenance === 'canonical-continuum'
              ? 'Relationship state is read from the canonical Continuum graph.'
              : 'Canonical graph state is not available; no scientific fallback is shown.'}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3" data-testid="public-calyx-relationship-context">
            {context.relationships.map((relationship) => (
              <div key={relationship.id}>
                <h3>{relationship.label}</h3>
                <p>{relationshipStatusLabel(relationship)}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {buildPublicCalyxPrompts(context).map((prompt) => (
              <article key={prompt.relationship}>
                <h3>{prompt.label}</h3>
                <p>{prompt.question}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
