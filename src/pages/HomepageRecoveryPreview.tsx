import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Navbar from '@/components/orchid/Navbar';
import Footer from '@/components/orchid/Footer';
import { AppProvider } from '@/contexts/AppContext';
import { DailyGenusProvider } from '@/lib/dailyGenusContext';
import HomepageOpening from '@/features/homepage-recovery/HomepageOpening';
import FeaturedGenusExperience from '@/features/homepage-recovery/FeaturedGenusExperience';
import HomepageAtlasExperience from '@/features/homepage-recovery/HomepageAtlasExperience';
import '@/features/homepage-recovery/recovery.css';

export default function HomepageRecoveryPreview() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#featured-genus') document.getElementById('featured-genus')?.scrollIntoView();
  }, [hash]);

  return <AppProvider><DailyGenusProvider><div className="homepage-recovery"><Navbar />
    <main id="main-content"><div className="recovery-preview-label">Design recovery preview · Reconstructed from the original homepage and Brain blueprints</div>
      <HomepageOpening />
      <FeaturedGenusExperience /><HomepageAtlasExperience />
      <section className="recovery-width recovery-calyx"><p className="recovery-kicker">Make sense of the connections</p><h2>Explore with Calyx.</h2>
        <p>Bring your questions to the evidence. Explore documented relationships, trace their sources, and see where knowledge is still incomplete.</p><Link to="/speak-with-calyx">Meet Calyx ↗</Link>
      </section>
    </main><Footer /></div></DailyGenusProvider></AppProvider>;
}
