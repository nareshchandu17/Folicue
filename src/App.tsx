import React, { Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Leaf, Activity, Bell, X } from 'lucide-react';
import { Toast } from './components/ui/Toast';
import { PageSkeleton } from './components/ui/PageSkeleton';
import { Analytics } from '@vercel/analytics/react';
import { Sidebar, NavigationTab } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { EmailVerificationBanner } from './components/EmailVerificationBanner';
import { SignOutModal } from './components/SignOutModal';
import { useAppController } from './hooks/useAppController';
import { useDocumentMeta } from './hooks/useDocumentMeta';
import { CookieConsentBanner, useCookieConsent } from './components/CookieConsentBanner';
import type { LegalPageId } from './components/LegalPages';

const DashboardView = lazy(() => import('./components/DashboardView').then(m => ({ default: m.DashboardView })));
const IdentifyPlantView = lazy(() => import('./components/IdentifyPlantView').then(m => ({ default: m.IdentifyPlantView })));
const ImageUploader = lazy(() => import('./components/ImageUploader').then(m => ({ default: m.ImageUploader })));
const DiseaseAnalysis = lazy(() => import('./components/DiseaseAnalysis').then(m => ({ default: m.DiseaseAnalysis })));
const MyGarden = lazy(() => import('./components/MyGarden').then(m => ({ default: m.MyGarden })));
const CareCalendar = lazy(() => import('./components/CareCalendar').then(m => ({ default: m.CareCalendar })));
const CommunityForum = lazy(() => import('./components/forum/CommunityForum').then(m => ({ default: m.CommunityForum })));
const PlantCareGuide = lazy(() => import('./components/PlantCareGuide').then(m => ({ default: m.PlantCareGuide })));
const ChatBot = lazy(() => import('./components/ChatBot').then(m => ({ default: m.ChatBot })));
const RemindersView = lazy(() => import('./components/RemindersView').then(m => ({ default: m.RemindersView })));
const Shop = lazy(() => import('./components/Shop').then(m => ({ default: m.Shop })));
const Profile = lazy(() => import('./components/Profile').then(m => ({ default: m.Profile })));
const LandingPage = lazy(() => import('./components/LandingPage'));
const BioSignatureModal = lazy(() => import('./components/BioSignatureModal').then(m => ({ default: m.BioSignatureModal })));
const GalleryModal = lazy(() => import('./components/GalleryModal').then(m => ({ default: m.GalleryModal })));
const PricingPage = lazy(() => import('./components/PricingPage').then(m => ({ default: m.PricingPage })));
const NotificationList = lazy(() => import('./components/NotificationList').then(m => ({ default: m.NotificationList })));
const Onboarding = lazy(() => import('./components/Onboarding').then(m => ({ default: m.Onboarding })));
const AuthModal = lazy(() => import('./components/AuthModal').then(m => ({ default: m.AuthModal })));
const NotFoundPage = lazy(() => import('./components/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const LegalPages = lazy(() => import('./components/LegalPages').then(m => ({ default: m.LegalPages })));

const LEGAL_TABS = new Set<LegalPageId>(['privacy', 'terms', 'refund-policy', 'cookie-policy', 'community-guidelines', 'about']);

function PageFallback() {
  return <PageSkeleton />;
}

export default function App() {
  const c = useAppController();
  const { consent, isBannerOpen, updateConsent, reopenBanner } = useCookieConsent();

  useDocumentMeta({
    activeTab: c.activeTab,
    isAuthenticated: Boolean(c.user),
    isNotFound: c.isNotFound,
    activePlantName: c.currentPlant?.nickname || c.currentPlant?.name || null,
  });

  if (c.authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7FAF5]" role="status" aria-label="Loading your garden">
        <div className="flex items-center gap-3 text-[#2C4718]">
          <span className="flex h-10 w-10 animate-pulse items-center justify-center rounded-full bg-[#E2FECE]">
            <Leaf size={20} aria-hidden="true" />
          </span>
          <span className="font-display text-2xl">Folicue</span>
        </div>
      </div>
    );
  }

  if (c.isNotFound) {
    return (
      <Suspense fallback={<PageFallback />}>
        <NotFoundPage
          onGoHome={() => c.setActiveTab('home')}
          onAskSage={() => {
            if (c.user) {
              c.setActiveTab('chat');
            } else {
              c.setActiveTab('home');
              c.openAuthModal('login');
            }
          }}
        />
      </Suspense>
    );
  }

  if (LEGAL_TABS.has(c.activeTab as LegalPageId)) {
    return (
      <Suspense fallback={<PageFallback />}>
        <LegalPages
          page={c.activeTab as LegalPageId}
          onSelectPage={(page) => c.setActiveTab(page)}
          onBack={() => c.setActiveTab('home')}
          onOpenCookieSettings={reopenBanner}
          onOpenDataDeletion={
            c.user
              ? () => c.setActiveTab('profile')
              : () => c.openAuthModal('login')
          }
        />
        <CookieConsentBanner
          isOpen={isBannerOpen}
          onAcceptAll={() => updateConsent('all')}
          onEssentialOnly={() => updateConsent('essential')}
          onOpenPolicy={() => c.setActiveTab('cookie-policy')}
        />
        <Toast toast={c.toast} onDismiss={() => c.setToast(null)} />
        {consent === 'all' && <Analytics />}
      </Suspense>
    );
  }

  if (!c.user) {
    if (c.activeTab === 'pricing') {
      return (
        <Suspense fallback={<PageFallback />}>
          <PricingPage
            onOpenAuthModal={() => c.openAuthModal('login')}
            onNavigateToProfile={() => c.openAuthModal('login')}
            onBack={() => c.setActiveTab('home')}
          />
          <AuthModal isOpen={c.isAuthModalOpen} onClose={() => c.setIsAuthModalOpen(false)} initialMode={c.authModalMode} />
          <CookieConsentBanner
            isOpen={isBannerOpen}
            onAcceptAll={() => updateConsent('all')}
            onEssentialOnly={() => updateConsent('essential')}
            onOpenPolicy={() => c.setActiveTab('cookie-policy')}
          />
          <Toast toast={c.toast} onDismiss={() => c.setToast(null)} />
          {consent === 'all' && <Analytics />}
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<PageFallback />}>
        <LandingPage
          onSignIn={() => c.openAuthModal('login')}
          onNavigateLegal={(page) => c.setActiveTab(page)}
          onOpenCookieSettings={reopenBanner}
        />
        <AuthModal isOpen={c.isAuthModalOpen} onClose={() => c.setIsAuthModalOpen(false)} initialMode={c.authModalMode} />
        <CookieConsentBanner
          isOpen={isBannerOpen}
          onAcceptAll={() => updateConsent('all')}
          onEssentialOnly={() => updateConsent('essential')}
          onOpenPolicy={() => c.setActiveTab('cookie-policy')}
        />
        <Toast toast={c.toast} onDismiss={() => c.setToast(null)} />
        {consent === 'all' && <Analytics />}
      </Suspense>
    );
  }

  if (c.activeTab === 'pricing') {
    return (
      <Suspense fallback={<PageFallback />}>
        <PricingPage
          onOpenAuthModal={() => c.openAuthModal('login')}
          onNavigateToProfile={() => c.setActiveTab('profile')}
          onBack={() => c.setActiveTab('home')}
        />
        <Toast toast={c.toast} onDismiss={() => c.setToast(null)} />
      </Suspense>
    );
  }

  return (
    <div className="h-screen w-screen bg-[var(--background)] text-[var(--text-primary)] font-ui flex flex-row overflow-hidden selection:bg-[var(--primary-soft)] selection:text-[var(--primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-full focus:bg-[var(--primary)] focus:text-[var(--surface)] focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      <Suspense fallback={null}>
        <AnimatePresence>
          {c.showOnboarding && (
            <Onboarding onComplete={() => { localStorage.setItem('floravia_onboarded', 'true'); c.setShowOnboarding(false); }} />
          )}
        </AnimatePresence>
      </Suspense>

      <div className={`hidden md:block transition-[width] duration-200 ease-in-out shrink-0 h-full z-40 ${c.isSidebarOpen ? 'w-[256px]' : 'w-[72px]'}`}>
        <Sidebar
          activeTab={c.activeTab}
          setActiveTab={(tab) => c.setActiveTab(tab)}
          onOpenUpgradeModal={() => c.setActiveTab('pricing')}
          onOpenAuthModal={c.openAuthModal}
          onToggleCollapse={c.toggleSidebar}
          isCollapsed={!c.isSidebarOpen}
        />
      </div>

      <AnimatePresence>
        {c.isMobileSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => c.setIsMobileSidebarOpen(false)} className="fixed inset-0 bg-black/80 backdrop-blur-sm" />
            <motion.div initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} className="relative w-64 h-full bg-[var(--surface)] border-r border-[var(--border)] z-50 flex flex-col">
              <button onClick={() => c.setIsMobileSidebarOpen(false)} className="absolute top-4 right-4 p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
              <Sidebar
                activeTab={c.activeTab}
                setActiveTab={(tab) => { c.setActiveTab(tab); c.setIsMobileSidebarOpen(false); }}
                onOpenUpgradeModal={() => { c.setActiveTab('pricing'); c.setIsMobileSidebarOpen(false); }}
                onOpenAuthModal={(mode) => { c.openAuthModal(mode); c.setIsMobileSidebarOpen(false); }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div ref={c.mainScrollRef} className="flex-1 h-full flex flex-col min-w-0 bg-[var(--background)] overflow-y-auto overflow-x-hidden">
        <TopHeader
          onSearch={c.handleSearch}
          selectedCity={c.selectedCity}
          onChangeCity={c.handleCityChange}
          weatherTemp={c.weatherTemp}
          weatherHumidity={c.weatherHumidity}
          onOpenNotifications={() => c.setIsNotificationsOpen(true)}
          onToggleMobileSidebar={() => c.setIsMobileSidebarOpen(true)}
          isSidebarOpen={c.isSidebarOpen}
          onToggleSidebar={c.toggleSidebar}
          isChatRoute={c.activeTab === 'chat'}
          gardenPlants={c.gardenPlants}
          onSelectPlant={(plant) => { c.setCurrentPlant(plant); c.setActiveTab('home'); }}
        />

        <EmailVerificationBanner onOpenVerificationModal={() => c.openAuthModal('verify-email')} />

        <main id="main-content" tabIndex={-1} className={c.activeTab === 'chat' ? 'flex-1 p-2 md:p-3 overflow-hidden focus:outline-none' : 'flex-1 p-2 md:p-4 pb-20 focus:outline-none'}>
          <Suspense fallback={<PageFallback />}>
            <AnimatePresence mode="wait">
              {c.activeTab === 'home' && (
                <motion.div key="home-dashboard" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                  <DashboardView
                    currentPlant={c.currentPlant}
                    gardenPlants={c.gardenPlants}
                    selectedCity={c.selectedCity}
                    onChangeCity={c.handleCityChange}
                    weatherTemp={c.weatherTemp}
                    weatherHumidity={c.weatherHumidity}
                    onSelectPlant={(plant) => c.setCurrentPlant(plant)}
                    onOpenBioSignature={() => {
                      if (!c.isProPlan) {
                        c.setToast({
                          title: 'Grower Plan Required',
                          body: 'Bio-Signature diagnostics are included in the Grower plan.',
                          type: 'info'
                        });
                        c.setActiveTab('pricing');
                        return;
                      }
                      c.setIsBioModalOpen(true);
                    }}
                    onOpenGallery={(plant) => c.handleOpenGallery(plant)}
                    onNavigateToTab={(tab) => c.setActiveTab(tab)}
                    onWaterPlant={c.handleWaterPlant}
                    onFertilizePlant={c.handleFertilizePlant}
                    onOpenChatWithTopic={c.handleOpenChatWithTopic}
                    onGrowthUpdated={c.handleGrowthUpdated}
                  />
                </motion.div>
              )}

              {c.activeTab === 'identify' && (
                <motion.div key="identify-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }} className="w-full">
                  <IdentifyPlantView
                    onImageSelected={(img) => c.handleScanImage(img, 'identify')}
                    isLoading={c.isLoading}
                    isAuthenticated={!!c.user}
                    onUnauthorized={c.handleUnauthorizedUpload}
                    onNavigateToTab={(tab) => c.setActiveTab(tab)}
                    remainingScans={c.remainingScans}
                    scanLimit={c.scanLimit}
                    isPro={c.isProPlan}
                    nextResetDate={c.nextResetDate}
                    onOpenUpgradeModal={() => c.setActiveTab('pricing')}
                  />
                  {c.error && (
                    <div className="max-w-xl mx-auto mt-4 p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl text-center font-medium">
                      {c.error}
                    </div>
                  )}
                </motion.div>
              )}

              {c.activeTab === 'diagnose' && (
                <motion.div key="diagnose-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-4xl mx-auto p-4 space-y-6">
                  <div className="text-center space-y-2.5 pt-4 mb-6">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[var(--primary-soft)] border border-[var(--border)] text-[var(--primary)] font-mono text-[11px] font-semibold uppercase tracking-wider">
                      <Activity className="w-3.5 h-3.5 text-[var(--primary)]" />
                      Plant Health Check
                    </div>
                    <h2 className="font-display text-3xl md:text-5xl font-semibold text-[var(--text-primary)] tracking-tight">Plant Health &amp; Disease Check</h2>
                    <p className="font-ui text-xs md:text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
                      Upload a photo of spots, yellow leaves, or pest signs to get a clear treatment plan.
                    </p>
                  </div>
                  <ImageUploader
                    onImageSelected={(img) => c.handleScanImage(img, 'diagnose')}
                    isLoading={c.isLoading}
                    title="Disease Check"
                    subtitle="Center the affected leaf in the frame"
                    loadingText="Checking leaf for health issues..."
                    loadingSubtext="Preparing your care and treatment plan"
                    isAuthenticated={!!c.user}
                    onUnauthorized={c.handleUnauthorizedUpload}
                  />
                  {c.error && (
                    <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-[var(--radius-component)] text-center font-medium">{c.error}</div>
                  )}
                  {c.diagnosis && <DiseaseAnalysis diagnosis={c.diagnosis} />}
                </motion.div>
              )}

              {c.activeTab === 'garden' && (
                <motion.div key="garden-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="p-4">
                  <MyGarden
                    appPlants={c.gardenPlants}
                    onWaterPlant={c.handleWaterPlant}
                    onSelectPlant={(p) => { c.setCurrentPlant(p); c.setActiveTab('home'); }}
                    onOpenAuthModal={() => c.openAuthModal('login')}
                    onNavigateToTab={(tab) => c.setActiveTab(tab as NavigationTab)}
                    selectedCity={c.selectedCity}
                    weatherTemp={c.weatherTemp}
                    weatherHumidity={c.weatherHumidity}
                  />
                </motion.div>
              )}

              {c.activeTab === 'calendar' && (
                <motion.div key="calendar-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="p-2 md:p-4">
                  <CareCalendar />
                </motion.div>
              )}

              {c.activeTab === 'community' && (
                <motion.div key="community-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="w-full">
                  <CommunityForum userPlants={c.gardenPlants} onOpenAuthModal={() => c.openAuthModal('login')} />
                </motion.div>
              )}

              {c.activeTab === 'guide' && (
                <motion.div key="guide-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-6xl mx-auto p-2 md:p-4">
                  <PlantCareGuide
                    gardenPlants={c.gardenPlants}
                    onNavigateToCalendar={() => c.setActiveTab('calendar')}
                    onNavigateToGarden={() => c.setActiveTab('garden')}
                    onNavigateToCommunity={() => c.setActiveTab('community')}
                    onNavigateToDiagnosis={() => c.setActiveTab('diagnose')}
                    onAddPlantToGarden={c.handleAddPlantFromGuide}
                    onOpenChatWithTopic={c.handleOpenChatWithTopic}
                    onSelectPlant={(plant) => { c.setCurrentPlant(plant); c.setActiveTab('home'); }}
                    onOpenAuthModal={() => c.openAuthModal('login')}
                    weatherContext={{ city: c.selectedCity, temp: c.weatherTemp, humidity: c.weatherHumidity }}
                  />
                </motion.div>
              )}

              {c.activeTab === 'chat' && (
                <motion.div key="chat-tab" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-full flex flex-col p-2 md:p-4">
                  <ChatBot initialPrompt={c.chatInitialPrompt} onClearInitialPrompt={() => c.setChatInitialPrompt(null)} />
                </motion.div>
              )}

              {c.activeTab === 'reminders' && (
                <motion.div key="reminders-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="p-2 md:p-4">
                  <RemindersView />
                </motion.div>
              )}

              {c.activeTab === 'shop' && (
                <motion.div key="shop-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="p-2 md:p-4">
                  <Shop />
                </motion.div>
              )}

              {c.activeTab === 'profile' && (
                <motion.div key="profile-tab" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-5xl mx-auto p-4 pt-6">
                  <Profile onNavigateToGarden={() => c.setActiveTab('garden')} onOpenAuthModal={() => c.openAuthModal('login')} onOpenUpgradeModal={() => c.setActiveTab('pricing')} />
                </motion.div>
              )}
            </AnimatePresence>
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        <AuthModal isOpen={c.isAuthModalOpen} onClose={() => c.setIsAuthModalOpen(false)} initialMode={c.authModalMode} />
        <BioSignatureModal isOpen={c.isBioModalOpen} onClose={() => c.setIsBioModalOpen(false)} plant={c.currentPlant} />
        {c.galleryPlant && (
          <GalleryModal
            isOpen={c.isGalleryModalOpen}
            onClose={() => c.setIsGalleryModalOpen(false)}
            plantName={c.galleryPlant.name}
            images={c.galleryPlant.galleryImages}
            isPro={c.isProPlan}
            onAddPhoto={(img) => c.handleAddPlantPhoto(c.galleryPlant!.id, img)}
            onUpgradeRequired={() => {
              c.setIsGalleryModalOpen(false);
              c.setToast({
                title: 'Grower Plan Required',
                body: 'Seed plan includes 1 photo per plant. Upgrade to Grower for unlimited progress photos.',
                type: 'info'
              });
              c.setActiveTab('pricing');
            }}
          />
        )}
        <NotificationList isOpen={c.isNotificationsOpen} onClose={() => c.setIsNotificationsOpen(false)} />
      </Suspense>

      <SignOutModal
        isOpen={c.isSignOutModalOpen}
        userEmail={c.user?.email}
        isSigningOut={c.isSigningOut}
        onClose={() => c.setIsSignOutModalOpen(false)}
        onConfirm={c.handleConfirmSignOut}
      />

      <CookieConsentBanner
        isOpen={isBannerOpen}
        onAcceptAll={() => updateConsent('all')}
        onEssentialOnly={() => updateConsent('essential')}
        onOpenPolicy={() => c.setActiveTab('cookie-policy')}
      />

      <Toast toast={c.toast} onDismiss={() => c.setToast(null)} />

      {consent === 'all' && <Analytics />}
    </div>
  );
}
