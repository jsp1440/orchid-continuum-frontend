import { Link } from 'react-router-dom';
import { useDailyGenus } from '@/lib/dailyGenusContext';
import { featuredTaxonResearchHref } from '@/lib/featuredTaxonNavigation';

export default function HomepageStewardshipClose() {
  const { genus } = useDailyGenus();
  const researchHref = featuredTaxonResearchHref(genus);
  return (
    <nav aria-label="Research, education and contributions" className="mx-auto flex max-w-6xl flex-wrap gap-6 px-6 py-6 text-sm text-[#f5f0e8] underline">
      <Link to={researchHref}>Research Station · {genus}</Link>
      <Link to="/university">Orchid University</Link>
      <Link to="/get-involved">Get involved</Link>
      <Link to="/conservation">Conservation</Link>
    </nav>
  );
}
