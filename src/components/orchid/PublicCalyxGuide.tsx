import { Link } from 'react-router-dom';
import { useDailyGenus } from '@/lib/dailyGenusContext';
import { featuredTaxonCalyxHref } from '@/lib/featuredTaxonNavigation';

export default function PublicCalyxGuide() {
  const { genus } = useDailyGenus();
  const calyxHref = featuredTaxonCalyxHref(genus);
  return (
    <section id="ask-calyx" aria-labelledby="home-calyx-title" className="border-y border-white/10 bg-[#0a170f] text-[#f5f0e8]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8">
        <h2 id="home-calyx-title" className="font-serif text-2xl">Ask Calyx about <i>{genus}</i></h2>
        <Link to={calyxHref} className="rounded-full border border-amber-200 px-5 py-3 text-sm">Open Calyx with {genus} context</Link>
      </div>
    </section>
  );
}
