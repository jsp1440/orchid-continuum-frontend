import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/contexts/AuthContext";
import { AtlasFilterProvider } from "@/contexts/AtlasFilterContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import FavoritesSync from "@/components/orchid/FavoritesSync";
import { RootErrorBoundary } from "@/components/RootErrorBoundary";
import AtlasAwareCalyxRoute from "@/components/calyx/AtlasAwareCalyxRoute";
import LexiconAppLayout from "@/features/lexicon/LexiconAppLayout";

import PublicKnowledgeGraph from "./pages/PublicKnowledgeGraph";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import SpeciesDossier from "./pages/SpeciesDossier";
import About from "./pages/About";
import Atlas from "./pages/Atlas";
const HomepageRecoveryPreview = lazy(() => import("./pages/HomepageRecoveryPreview"));
const AtlasNext = lazy(() => import("./pages/AtlasNext"));
const AtlasChecklistPage = lazy(() => import("./features/atlas-checklist/AtlasChecklistPage"));
import OrchidZoo from "./pages/OrchidZoo";
import OACS from "./pages/OACS";
import Widgets from "./pages/Widgets";
import Explore from "./pages/Explore";
import Species from "./pages/Species";
import MyCollection from "./pages/MyCollection";
import MyConservatory from "./pages/MyConservatory";
import CalyxField from "./pages/CalyxField";
import ResearchCenter from "./pages/ResearchCenter";
import ResearcherJefferyParham from "./pages/ResearcherJefferyParham";
import Education from "./pages/Education";
import Partners from "./pages/Partners";
import GetInvolved from "./pages/GetInvolved";
import Ecosystems from "./pages/Ecosystems";
import ConservationHub from "./pages/ConservationHub";
import OrchidUniversity from "./pages/OrchidUniversity";
import UniversityLabPrototype from "./pages/UniversityLabPrototype";
import AppliedAIDataScienceLab from "./pages/AppliedAIDataScienceLab";
import UniversityReviewerWorkspace from "./pages/UniversityReviewerWorkspace";
import Classroom from "./pages/Classroom";
import ScientificMethodLab from "./pages/ScientificMethodLab";
import JudgingPractice from "./pages/JudgingPractice";
import ShowOsDemo from "./pages/ShowOsDemo";
import JudgeDemo from "./pages/JudgeDemo";
import SocietyCrmDemo from "./pages/SocietyCrmDemo";
import VolunteerDemo from "./pages/VolunteerDemo";
import ScreenOrchids from "./pages/ScreenOrchids";
import Societies from "./pages/Societies";
import OrganizationProfile from "./pages/OrganizationProfile";
import ProjectWorkspace from "./pages/ProjectWorkspace";
import Account from "./pages/Account";
import HabitatJourney from "./pages/HabitatJourney";
import PollinatorProfile from "./pages/PollinatorProfile";
import MycorrhizaProfile from "./pages/MycorrhizaProfile";
import Gallery from "./pages/Gallery";
import IntelligenceGraph from "./pages/IntelligenceGraph";
import Climate from "./pages/Climate";
import { ANDES_TOUR_STOP_NUMBER, grandTourStopPath } from "./lib/grandTour";
import GenusDetail from "./pages/GenusDetail";
import ComingSoon from "./pages/ComingSoon";
import Privacy from "./pages/Privacy";
import Literature from "./pages/Literature";
import LiteraturePaper from "./pages/LiteraturePaper";
import SavedOrchids from "./pages/SavedOrchids";
import DailyGenusDiagnostics from "./pages/DailyGenusDiagnostics";
import RelationshipExplorer from "./pages/RelationshipExplorer";
import AdminCenter from "./pages/AdminCenter";
import MissionControlEntry from "./pages/MissionControlEntry";
import IntelligenceCenter from "./pages/IntelligenceCenter";
import AIOrchestration from "./pages/AIOrchestration";
import CalyxScienceStatus from "./pages/CalyxScienceStatus";
import ContinuumNext from "./pages/ContinuumNext";
import RelationshipMatrixNext from "./pages/RelationshipMatrixNext";
import OrchidIdentificationContinuum from "./pages/OrchidIdentificationContinuum";
import MatrixRegistryConceptReview from "./pages/MatrixRegistryConceptReview";
import CalyxWorkspace from "./pages/CalyxWorkspace";
import CalyxMobile from "./pages/CalyxMobile";
import HomepageReadiness from "./pages/HomepageReadiness";
import LiteratureReview from "./pages/LiteratureReview";
import LiteratureReviewPaper from "./pages/LiteratureReviewPaper";
import LiteratureReviewCard from "./pages/LiteratureReviewCard";
import { ContributorsList, ContributorDetail } from "./pages/Contributors";
import LiteratureCuration from "./pages/LiteratureCuration";

const queryClient = new QueryClient();

const App = () => (
  <RootErrorBoundary>
    <ThemeProvider defaultTheme="light">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <FavoritesSync />
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AtlasFilterProvider>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/homepage-recovery-preview" element={<Suspense fallback={<p>Loading homepage preview…</p>}><HomepageRecoveryPreview /></Suspense>} />
                  <Route path="/lexicon/*" element={<LexiconAppLayout />} />
                  <Route path="/continuum-next" element={<ContinuumNext />} />
                  <Route path="/relationship-matrix" element={<RelationshipMatrixNext />} />
                  <Route path="/orchid-identification" element={<OrchidIdentificationContinuum />} />
                  <Route path="/calyx" element={<AtlasAwareCalyxRoute />} />
                  <Route path="/speak-with-calyx" element={<CalyxWorkspace />} />
                  <Route path="/calyx-mobile" element={<CalyxMobile />} />
                  <Route path="/mission-control/calyx" element={<ProtectedRoute title="Mission Control Calyx · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><CalyxWorkspace /></ProtectedRoute>} />
                  <Route path="/explore" element={<Explore />} />
                  <Route path="/species" element={<Species />} />
                  <Route path="/genus/:name" element={<GenusDetail />} />
                  <Route path="/species/:slug" element={<SpeciesDossier />} />
                  <Route path="/about" element={<About />} />
                  {/* Retired: the Ecuador expedition embedded an external service that no longer exists. Its content lives on as the Grand Tour's Andes stop. */}
                  <Route path="/atlas/ecuador" element={<Navigate to={grandTourStopPath(ANDES_TOUR_STOP_NUMBER)} replace />} />
                  <Route path="/atlas" element={<Atlas />} />
                  <Route
                    path="/atlas-next"
                    element={
                      <Suspense fallback={<div className="flex h-[100dvh] items-center justify-center bg-[#05070b] text-sm text-white/60">Loading the Atlas…</div>}>
                        <AtlasNext />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/atlas/checklist"
                    element={
                      <Suspense fallback={<div className="p-6 text-sm">Loading the checklist layer…</div>}>
                        <AtlasChecklistPage />
                      </Suspense>
                    }
                  />
                  <Route path="/atlas/:species" element={<Atlas />} />
                  <Route path="/admin" element={<AdminCenter />} />
                  <Route path="/control-center" element={<AdminCenter />} />
                  <Route path="/mission-control" element={<ProtectedRoute title="Mission Control · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><MissionControlEntry /></ProtectedRoute>} />
                  <Route path="/orchid-continuum-mission-control" element={<ProtectedRoute title="Mission Control · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><MissionControlEntry /></ProtectedRoute>} />
                  <Route path="/mission-control/intelligence-center" element={<ProtectedRoute title="Intelligence Center · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><IntelligenceCenter /></ProtectedRoute>} />
                  <Route path="/intelligence-center" element={<ProtectedRoute title="Intelligence Center · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><IntelligenceCenter /></ProtectedRoute>} />
                  <Route path="/mission-control/science" element={<ProtectedRoute title="Science operations · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><CalyxScienceStatus /></ProtectedRoute>} />
                  <Route path="/calyx-science" element={<ProtectedRoute title="Science operations · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><CalyxScienceStatus /></ProtectedRoute>} />
                  <Route path="/mission-control/matrix-registry-review" element={<ProtectedRoute title="Matrix Registry Review · authenticated reviewers" description="Sign in to derive immutable Matrix registry versions from explicit reviewed canonical concept mappings."><MatrixRegistryConceptReview /></ProtectedRoute>} />
                  <Route path="/mission-control/readiness/homepage" element={<ProtectedRoute title="Homepage readiness · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><HomepageReadiness /></ProtectedRoute>} />
                  <Route path="/mission-control/knowledge-graph-readiness" element={<ProtectedRoute title="Knowledge graph readiness · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><HomepageReadiness /></ProtectedRoute>} />
                  <Route path="/mission-control/ai-orchestration" element={<ProtectedRoute title="AI orchestration · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><AIOrchestration /></ProtectedRoute>} />
                  <Route path="/ai-orchestration" element={<ProtectedRoute title="AI orchestration · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><AIOrchestration /></ProtectedRoute>} />
                  <Route path="/diagnostics/daily-genus" element={<ProtectedRoute title="Daily Genus diagnostics · authenticated members" description="Sign in before viewing operational telemetry. Owner-authorized actions remain separately gated."><DailyGenusDiagnostics /></ProtectedRoute>} />
                  <Route path="/habitats" element={<HabitatJourney mode="biome" />} />
                  <Route path="/habitats/:biome" element={<HabitatJourney mode="biome" />} />
                  <Route path="/ecosystems/:species" element={<HabitatJourney mode="species" />} />
                  <Route path="/pollinators" element={<PollinatorProfile />} />
                  <Route path="/pollinators/:taxa" element={<PollinatorProfile />} />
                  <Route path="/mycorrhizae" element={<MycorrhizaProfile />} />
                  <Route path="/mycorrhizae/:taxa" element={<MycorrhizaProfile />} />
                  <Route path="/gallery" element={<Gallery />} />
                  <Route path="/climate" element={<Climate />} />
                  <Route path="/knowledge-graph" element={<PublicKnowledgeGraph />} />
                  <Route path="/intelligence-graph" element={<IntelligenceGraph />} />
                  <Route path="/knowledge" element={<IntelligenceGraph />} />
                  <Route path="/literature" element={<ProtectedRoute title="Literature corpus · signed-in access" description="Sign in first. The literature-extraction service currently answers only an owner session or API-key access, so a member sign-in alone does not open it yet — the page will say so rather than show an empty corpus."><Literature /></ProtectedRoute>} />
                  <Route path="/literature/:paperId" element={<ProtectedRoute title="Literature extraction · signed-in access" description="Sign in first. The literature-extraction service currently answers only an owner session or API-key access, so a member sign-in alone does not open it yet — the page will say so rather than show an empty extraction."><LiteraturePaper /></ProtectedRoute>} />
                  <Route path="/review" element={<LiteratureReview />} />
                  <Route path="/review/paper/:doi" element={<LiteratureReviewPaper />} />
                  <Route path="/review/card/:itemId" element={<LiteratureReviewCard />} />
                  <Route path="/contributors" element={<ContributorsList />} />
                  <Route path="/contributors/:slug" element={<ContributorDetail />} />
                  <Route path="/curation/literature" element={<LiteratureCuration />} />
                  <Route path="/relationship-explorer" element={<RelationshipExplorer />} />
                  <Route path="/relationship-explorer/:species" element={<RelationshipExplorer />} />
                  <Route path="/collection" element={<ProtectedRoute title="Sign in to view your collection" description="Your Orchid Continuum collection — saved specimens, observations, and field notes — lives behind authentication."><MyCollection /></ProtectedRoute>} />
                  <Route path="/field" element={<ProtectedRoute allowOfflineSession title="Sign in to use the Orchid Continuum Field Journal" description="Field observations and offline drafts stay behind your Orchid Continuum account boundary."><CalyxField /></ProtectedRoute>} />
                  <Route path="/conservatory/*" element={<ProtectedRoute title="Sign in to view your conservatory" description="Your private living collection, plant passports, QR identifiers, and collection notes live behind authentication."><MyConservatory /></ProtectedRoute>} />
                  <Route path="/research-station/researchers/jeffery-scott-parham" element={<ResearcherJefferyParham />} />
                  <Route path="/research" element={<ProtectedRoute title="Research Center · members only" description="Sign in to access advanced queries, trait explorers, and the conservation research workspace."><ResearchCenter /></ProtectedRoute>} />
                  <Route path="/account" element={<Account />} />
                  <Route path="/saved" element={<SavedOrchids />} />
                  <Route path="/oacs" element={<OACS />} />
                  <Route path="/zoo" element={<OrchidZoo />} />
                  <Route path="/widgets" element={<Widgets />} />
                  <Route path="/education" element={<Education />} />
                  <Route path="/partners" element={<Partners />} />
                  <Route path="/get-involved" element={<GetInvolved />} />
                  <Route path="/ecosystems" element={<Ecosystems />} />
                  <Route path="/conservation" element={<ConservationHub />} />
                  <Route path="/societies" element={<Societies />} />
                  <Route path="/university" element={<OrchidUniversity />} />
                  <Route path="/university/lab" element={<UniversityLabPrototype />} />
                  <Route path="/university/applied-ai-data-science" element={<AppliedAIDataScienceLab />} />
                  <Route path="/university/review" element={<UniversityReviewerWorkspace />} />
                  <Route path="/classroom" element={<Classroom />} />
                  <Route path="/education/judging-practice" element={<JudgingPractice />} />
                  {/* Calyx product demos: synthetic fixtures only, no network. Member/volunteer-shaped demos stay behind sign-in. */}
                  <Route path="/demo/show-os" element={<ShowOsDemo />} />
                  <Route path="/demo/judge" element={<JudgeDemo />} />
                  <Route path="/demo/society-crm" element={<ProtectedRoute title="Society CRM demo · signed-in access" description="A synthetic demo of society membership administration. It is kept behind sign-in because the real roster holds personal data."><SocietyCrmDemo /></ProtectedRoute>} />
                  <Route path="/demo/volunteers" element={<ProtectedRoute title="Volunteer Management demo · signed-in access" description="A synthetic demo of show shifts and check-in. It is kept behind sign-in because a real volunteer roster holds personal data."><VolunteerDemo /></ProtectedRoute>} />
                  <Route path="/culture/orchids-on-screen" element={<ScreenOrchids />} />
                  <Route path="/classroom/investigation" element={<ScientificMethodLab />} />
                  <Route path="/org/:slug" element={<OrganizationProfile />} />
                  <Route path="/project/:slug" element={<ProjectWorkspace />} />
                  <Route path="/coming-soon/:section" element={<ComingSoon />} />
                  <Route path="/coming-soon" element={<ComingSoon />} />
                  <Route path="/privacy" element={<Privacy />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </AtlasFilterProvider>
            </BrowserRouter>
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </RootErrorBoundary>
);

export default App;
