import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import HomeSpeciesExhibit from '@/components/orchid/HomeSpeciesExhibit';
import { DailyGenusProvider } from '@/lib/dailyGenusContext';
import Navbar from './orchid/Navbar';
import HomeContinuumIntro from './orchid/HomeContinuumIntro';
import HeroOrchid from './orchid/HeroOrchid';
import DailyGenusFeature from './orchid/DailyGenusFeature';
import FeaturedGenusExperience from '@/features/homepage-recovery/FeaturedGenusExperience';
import '@/features/homepage-recovery/recovery.css';
import CapabilityGrid from './orchid/CapabilityGrid';
import HomeAtlasContinuum from './orchid/HomeAtlasContinuum';
import PublicCalyxGuide from './orchid/PublicCalyxGuide';
import HomepageStewardshipClose from './orchid/HomepageStewardshipClose';
import Footer from './orchid/Footer';
import ActiveDevelopmentBanner from './orchid/ActiveDevelopmentBanner';

type SectionBoundaryProps = {
  name: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
};

type SectionBoundaryState = {
  hasError: boolean;
};

class SectionBoundary extends React.Component<SectionBoundaryProps, SectionBoundaryState> {
  state: SectionBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): SectionBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    // Preserve diagnostic detail for developers without exposing exception
    // messages or stack traces in the public scientific experience.
    console.error(`[Orchid Continuum] ${this.props.name} failed`, error);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <section
          className="mx-auto my-8 max-w-5xl rounded-2xl border border-[#d9caa8] bg-[#fffaf0] px-5 py-5 text-[#3a4630] shadow-sm"
          role="status"
        >
          <h2 className="mt-2 font-serif text-xl text-[#24321f]">
            {this.props.name} could not be displayed.
          </h2>
        </section>
      );
    }

    return this.props.children;
  }
}

const SafeSection: React.FC<SectionBoundaryProps> = ({ name, fallback, children }) => (
  <SectionBoundary name={name} fallback={fallback}>{children}</SectionBoundary>
);

const AppLayout: React.FC = () => {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#species-in-focus') document.getElementById('species-in-focus')?.scrollIntoView();
  }, [hash]);

  return (
    <div className="min-h-screen bg-[#1a2e1a] antialiased">
      <div className="pt-16"><ActiveDevelopmentBanner /></div>
      <Navbar />

      <main>
        <DailyGenusProvider>
          <SafeSection name="Orchid Continuum introduction"><HomeContinuumIntro /></SafeSection>
          <SafeSection name="Home hero"><HeroOrchid /></SafeSection>

          <div id="species-in-focus">
            {/* If the gallery fails, the standalone panel still carries the genus evidence and links. */}
            <SafeSection name="Featured Genus" fallback={<SafeSection name="Featured Genus"><DailyGenusFeature /></SafeSection>}>
              <div className="homepage-recovery">
                <FeaturedGenusExperience
                  evidence={<SafeSection name="Featured Genus evidence"><DailyGenusFeature embedded /></SafeSection>}
                />
              </div>
            </SafeSection>
            <SafeSection name="Species evidence"><HomeSpeciesExhibit /></SafeSection>
          </div>

          <SafeSection name="Explore Orchid Continuum"><CapabilityGrid /></SafeSection>

          <section aria-labelledby="home-research-title" className="mx-auto my-8 max-w-5xl rounded-2xl bg-[#f7f5ed] px-6 py-8 text-[#173b30]">
            <h2 id="home-research-title" className="font-serif text-3xl">Research &amp; Innovation</h2>
            <p className="mt-3">See how a scientific paper can become evidence for the orchid knowledge graph, and how Calyx uses that evidence.</p>
            <Link className="mt-4 inline-block font-semibold underline" to="/research/literature-extraction">Explore the scientific literature project</Link>
          </section>

          <div>
            <SafeSection name="Atlas"><HomeAtlasContinuum /></SafeSection>
          </div>

          <div id="home-calyx">
            <SafeSection name="Calyx public guide"><PublicCalyxGuide /></SafeSection>
          </div>

          <SafeSection name="Stewardship"><HomepageStewardshipClose /></SafeSection>
        </DailyGenusProvider>
      </main>

      <SafeSection name="Footer"><Footer /></SafeSection>
    </div>
  );
};

export default AppLayout;
