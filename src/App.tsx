import React, { Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Leaf, CheckCircle2, AlertTriangle, Activity, Bell, X } from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import { Sidebar, NavigationTab } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { EmailVerificationBanner } from './components/EmailVerificationBanner';
import { useAppController } from './hooks/useAppController';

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
const UpgradeModal = lazy(() => import('./components/UpgradeModal').then(m => ({ default: m.UpgradeModal })));
const NotificationList = lazy(() => import('./components/NotificationList').then(m => ({ default: m.NotificationList })));
const Onboarding = lazy(() => import('./components/Onboarding').then(m => ({ default: m.Onboarding })));
const AuthModal = lazy(() => import('./components/AuthModal').then(m => ({ default: m.AuthModal })));

function PageFallback() {
  return (
    <div className="flex min-h-[240px] items-center justify-center p-8" role="status" aria-label="Loading view">
      <div className="flex items-center gap-2.5 text-[#2C4718]">
        <span className="flex h-8 w-8 animate-pulse items-center justify-center rounded-full bg-[#E2FECE]">
          <Leaf size={16} aria-hidden="true" />
        </span>
        <span className="text-xs font-semibold">Loading...</span>
      </div>
    </div>
  );
}

export default function App() {
  const c = useAppController();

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

  if (!c.user) {
    return (
      <Suspense fallback={<PageFallback />}>
        <LandingPage onSignIn={() => c.openAuthModal('login')} />
        <AuthModal isOpen={c.isAuthModalOpen} onClose={() => c.setIsAuthModalOpen(false)} initialMode={c.authModalMode} />
      </Suspense>
    );
  }

  return (
    <div className="h-screen w-screen bg-[var(--background)] text-[var(--text-primary)] font-ui flex flex-row overflow-hidden selection:bg-[var(--primary-soft)] selection:text-[var(--primary)]">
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
          onOpenUpgradeModal={() => c.setIsUpgradeModalOpen(true)}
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
                onOpenUpgradeModal={() => { c.setIsUpgradeModalOpen(true); c.setIsMobileSidebarOpen(false); }}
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
          gardenPlants={c.gardenPlants}
          onSelectPlant={(plant) => { c.setCurrentPlant(plant); c.setActiveTab('home'); }}
        />

        <EmailVerificationBanner onOpenVerificationModal={() => c.openAuthModal('verify-email')} />

        <main className="flex-1 p-2 md:p-4 pb-20">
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
                    onOpenBioSignature={() => c.setIsBioModalOpen(true)}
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
                    onOpenUpgradeModal={() => c.setIsUpgradeModalOpen(true)}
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
                  <div className="text-center space-y-2 pt-4 mb-8">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold uppercase tracking-wider">
                      <Activity className="w-3.5 h-3.5 text-amber-700" />
                      Pathology Diagnostics
                    </div>
                    <h2 className="text-3xl md:text-5xl font-bold text-[#202B26] tracking-tight">Plant Health & Disease Scanner</h2>
                    <p className="text-xs md:text-sm text-[#4D5E54] max-w-lg mx-auto leading-relaxed">
                      Position affected leaves, discolored tissue, or pest evidence for treatment protocols.
                    </p>
                  </div>
                  <ImageUploader
                    onImageSelected={(img) => c.handleScanImage(img, 'diagnose')}
                    isLoading={c.isLoading}
                    title="Symptom Scanner"
                    subtitle="Position lesion in center frame"
                    loadingText="Isolating Pathogenic Bio-Signals..."
                    loadingSubtext="Querying Pathological Library"
                    isAuthenticated={!!c.user}
                    onUnauthorized={c.handleUnauthorizedUpload}
                  />
                  {c.error && (
                    <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl text-center font-medium">{c.error}</div>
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
                  <Profile onNavigateToGarden={() => c.setActiveTab('garden')} onOpenAuthModal={() => c.openAuthModal('login')} onOpenUpgradeModal={() => c.setIsUpgradeModalOpen(true)} />
                </motion.div>
              )}
            </AnimatePresence>
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        <AuthModal isOpen={c.isAuthModalOpen} onClose={() => c.setIsAuthModalOpen(false)} initialMode={c.authModalMode} />
        <BioSignatureModal isOpen={c.isBioModalOpen} onClose={() => c.setIsBioModalOpen(false)} plant={c.currentPlant} />
        {c.galleryPlant && <GalleryModal isOpen={c.isGalleryModalOpen} onClose={() => c.setIsGalleryModalOpen(false)} plantName={c.galleryPlant.name} images={c.galleryPlant.galleryImages} />}
        <UpgradeModal isOpen={c.isUpgradeModalOpen} onClose={() => c.setIsUpgradeModalOpen(false)} />
        <NotificationList isOpen={c.isNotificationsOpen} onClose={() => c.setIsNotificationsOpen(false)} />
      </Suspense>

      <AnimatePresence>
        {c.toast && (
          <motion.div initial={{ opacity: 0, x: 80, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="fixed top-6 right-6 z-[100] max-w-sm w-full">
            <div className={`p-4 rounded-2xl bg-[var(--surface)] border ${c.toast.type === 'success' ? 'border-[var(--accent-strong)]' : 'border-[var(--border)]'} shadow-[var(--shadow)] flex items-start gap-3`}>
              <div className={`p-2 rounded-xl shrink-0 ${
                c.toast.type === 'warning' || c.toast.type === 'error'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-[#EBF5EE] text-[#1B4332]'
              }`}>
                {c.toast.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : c.toast.type === 'warning' || c.toast.type === 'error' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <Bell className="w-5 h-5" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[#202B26] text-sm">{c.toast.title}</h4>
                  <button onClick={() => c.setToast(null)} className="text-[#4D5E54] hover:text-[#202B26] cursor-pointer"><X className="w-4 h-4" /></button>
                </div>
                <p className="text-xs text-[#4D5E54] mt-1 leading-relaxed">{c.toast.body}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Analytics />
    </div>
  );
}
