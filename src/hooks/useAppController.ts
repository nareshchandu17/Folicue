import { useState, useEffect, useRef, useCallback } from 'react';
import type { NavigationTab } from '../components/Sidebar';
import { useNotifications } from './useNotifications';
import { useAppState } from './useAppState';
import { useAuth } from './useAuth';
import { useScanQuota } from './useScanQuota';
import { prefetchGarden } from './useGarden';
import { DashboardPlant, GrowthMeasurement } from '../types/botanical';
import { DEFAULT_PLANTS } from '../data/defaultPlants';
import { PlantSpeciesGuide } from '../data/plantCareData';
import { savePlantToGarden, getUserPlants, updatePlantGalleryImages } from '../services/firebase';
import { buildUnassessedSavedPlantPayload, buildUnassessedDashboardPlant, savedPlantToDashboardPlant } from '../utils/guideGardenMapper';
import { POPULAR_CITY_WEATHER } from '../services/weather';
import { compressImage } from '../utils/imageCompressor';

const VALID_TABS: readonly NavigationTab[] = [
  'home',
  'identify',
  'diagnose',
  'garden',
  'calendar',
  'community',
  'guide',
  'chat',
  'reminders',
  'shop',
  'profile',
  'pricing',
  'privacy',
  'terms',
  'refund-policy',
  'cookie-policy',
  'community-guidelines',
  'about'
] as const;

export function isNotFoundRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!cleanPath || cleanPath === 'index.html' || cleanPath.startsWith('api')) {
    return false;
  }
  return !(VALID_TABS as readonly string[]).includes(cleanPath);
}

export function getTabFromUrl(): NavigationTab {
  if (typeof window === 'undefined') return 'home';
  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (cleanPath && (VALID_TABS as readonly string[]).includes(cleanPath)) {
    return cleanPath as NavigationTab;
  }
  const cleanHash = window.location.hash.replace(/^#[/]?/, '').toLowerCase();
  if (cleanHash && (VALID_TABS as readonly string[]).includes(cleanHash)) {
    return cleanHash as NavigationTab;
  }
  return 'home';
}

const getGardenStorageKey = (uid?: string) =>
  uid ? `floravia_local_garden_${uid}` : 'floravia_local_garden_guest';

function readScopedGarden(uid?: string): DashboardPlant[] {
  try {
    const saved = localStorage.getItem(getGardenStorageKey(uid));
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const defaultIds = new Set(DEFAULT_PLANTS.map(p => p.id));
        return parsed.filter(p => !defaultIds.has(p.id));
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function useAppController() {
  const { user, loading: authLoading, signOut } = useAuth();
  const [activeTab, setActiveTabState] = useState<NavigationTab>(() => getTabFromUrl());
  const [isNotFound, setIsNotFound] = useState<boolean>(() => isNotFoundRoute());

  const setActiveTab = useCallback((tab: NavigationTab, replace = false) => {
    setIsNotFound(false);
    setActiveTabState(tab);
    const targetPath = tab === 'home' ? '/' : `/${tab}`;
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState({ tab }, '', targetPath);
      } else {
        window.history.pushState({ tab }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const handleUrlChange = () => {
      setIsNotFound(isNotFoundRoute());
      setActiveTabState(getTabFromUrl());
    };

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);

    if (!isNotFoundRoute()) {
      const initialTab = getTabFromUrl();
      const expectedPath = initialTab === 'home' ? '/' : `/${initialTab}`;
      if (window.location.pathname !== expectedPath && !window.location.pathname.startsWith('/api')) {
        window.history.replaceState({ tab: initialTab }, '', expectedPath + window.location.search);
      }
    }

    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  const mainScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  const [gardenPlants, setGardenPlants] = useState<DashboardPlant[]>([]);
  const [currentPlant, setCurrentPlant] = useState<DashboardPlant | null>(null);
  const gardenPlantsRef = useRef<DashboardPlant[]>([]);
  gardenPlantsRef.current = gardenPlants;

  // Clean up legacy unscoped localStorage key so different Chrome profiles don't show stale data
  useEffect(() => {
    try {
      localStorage.removeItem('floravia_local_garden');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (gardenPlants.length > 0) {
      if (!currentPlant || !gardenPlants.some(p => p.id === currentPlant.id)) {
        setCurrentPlant(gardenPlants[0]);
      }
    } else {
      setCurrentPlant(null);
    }
  }, [gardenPlants, currentPlant]);

  useEffect(() => {
    if (authLoading) return;
    try {
      localStorage.setItem(getGardenStorageKey(user?.uid), JSON.stringify(gardenPlants));
    } catch (e) {
      console.error(e);
    }
  }, [gardenPlants, user?.uid, authLoading]);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem('floravia_sidebar_open');
    return saved !== null ? saved === 'true' : true;
  });

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen(prev => {
      const next = !prev;
      localStorage.setItem('floravia_sidebar_open', String(next));
      return next;
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSidebar]);

  const [isBioModalOpen, setIsBioModalOpen] = useState(false);
  const [isGalleryModalOpen, setIsGalleryModalOpen] = useState(false);
  const [galleryPlant, setGalleryPlant] = useState<DashboardPlant | null>(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | 'verify-email'>('login');
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    const handleRequestSignOut = () => setIsSignOutModalOpen(true);
    window.addEventListener('folicue_request_signout', handleRequestSignOut);
    return () => window.removeEventListener('folicue_request_signout', handleRequestSignOut);
  }, []);

  const openAuthModal = useCallback((mode: 'login' | 'signup' | 'verify-email' = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const [selectedCity, setSelectedCity] = useState('Bhimavaram');
  const [weatherTemp, setWeatherTemp] = useState(29);
  const [weatherHumidity, setWeatherHumidity] = useState(73);

  const {
    analysis,
    diagnosis,
    isLoading,
    error,
    lastImage,
    handleImageSelected
  } = useAppState();

  const { toast, setToast, notify } = useNotifications();

  const handleConfirmSignOut = useCallback(async () => {
    setIsSigningOut(true);
    try {
      await signOut();
      setIsSignOutModalOpen(false);
      setActiveTab('home', true);
      setToast({
        title: 'Signed out',
        body: 'You have been signed out of Folicue safely.',
        type: 'success'
      });
    } catch (err: any) {
      setToast({
        title: 'Sign out failed',
        body: err?.message || 'Could not sign out right now. Please try again.',
        type: 'warning'
      });
    } finally {
      setIsSigningOut(false);
    }
  }, [signOut, setActiveTab, setToast]);
  const {
    limit: scanLimit,
    remaining: remainingScans,
    canScan,
    isPro: isProPlan,
    nextResetDate,
    consumeScan,
  } = useScanQuota();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | null>(null);

  const handleOpenChatWithTopic = useCallback((topic: string) => {
    setChatInitialPrompt(topic);
    setActiveTab('chat');
  }, [setActiveTab]);

  const handleUnauthorizedUpload = useCallback(() => {
    setToast({
      title: 'Authentication Required',
      body: 'Please sign in or create an account to upload plant images and use AI botanical features.',
      type: 'warning'
    });
    openAuthModal('login');
  }, [setToast, openAuthModal]);

  const handleScanImage = useCallback(async (img: string, mode: 'identify' | 'diagnose') => {
    if (!user) {
      handleUnauthorizedUpload();
      return;
    }
    if (!canScan) {
      if (!isProPlan) {
        setToast({
          title: 'Monthly Free Scan Limit Reached',
          body: `You have used all 5 free scans for this month. Wait until ${nextResetDate} or upgrade for more scans.`,
          type: 'warning'
        });
        setActiveTab('pricing');
      } else {
        setToast({
          title: 'Monthly Pro Scan Limit Reached',
          body: `You have used all 30 Pro scans for this month. Your quota resets on ${nextResetDate}.`,
          type: 'warning'
        });
      }
      return;
    }
    const succeeded = await handleImageSelected(img, mode);
    if (succeeded) {
      consumeScan();
    }
  }, [user, canScan, isProPlan, nextResetDate, setToast, handleUnauthorizedUpload, handleImageSelected, consumeScan]);

  useEffect(() => {
    const hasOnboarded = localStorage.getItem('floravia_onboarded');
    if (!hasOnboarded) {
      setShowOnboarding(true);
    }
  }, []);

  const lastProcessedAnalysisRef = useRef<typeof analysis>(null);

  const syncCloudGarden = useCallback(async () => {
    if (!user?.uid) {
      setGardenPlants([]);
      setCurrentPlant(null);
      return;
    }

    const cachedLocal = readScopedGarden(user.uid);
    if (gardenPlantsRef.current.length === 0 && cachedLocal.length > 0) {
      setGardenPlants(cachedLocal);
      setCurrentPlant(prev => prev || cachedLocal[0]);
    }

    try {
      const cloudPlants = await getUserPlants();
      const localById = new Map<string, DashboardPlant>();
      for (const p of [...cachedLocal, ...gardenPlantsRef.current]) {
        localById.set(p.id, p);
      }

      const mapped = cloudPlants.map(p =>
        savedPlantToDashboardPlant(
          p,
          { city: selectedCity, temp: weatherTemp, humidity: weatherHumidity },
          p.id ? localById.get(p.id) : undefined
        )
      );

      setGardenPlants(mapped);
      setCurrentPlant(prev => {
        if (prev && mapped.some(m => m.id === prev.id)) {
          return mapped.find(m => m.id === prev.id) || mapped[0] || null;
        }
        return mapped[0] || null;
      });
    } catch (err) {
      console.warn('Could not sync cloud garden for overview:', err);
    }
  }, [user?.uid, selectedCity, weatherTemp, weatherHumidity]);

  useEffect(() => {
    if (authLoading) return;
    void syncCloudGarden();
  }, [authLoading, user?.uid, syncCloudGarden]);

  useEffect(() => {
    const handleGardenChanged = () => {
      if (user?.uid) {
        void syncCloudGarden();
      }
    };
    window.addEventListener('floravia_garden_changed', handleGardenChanged);
    return () => window.removeEventListener('floravia_garden_changed', handleGardenChanged);
  }, [user?.uid, syncCloudGarden]);

  useEffect(() => {
    if (user && user.emailVerified) {
      prefetchGarden(user.uid);
    }
  }, [user]);

  const gardenPlantsCountRef = useRef(gardenPlants.length);
  gardenPlantsCountRef.current = gardenPlants.length;

  useEffect(() => {
    if (analysis && lastProcessedAnalysisRef.current !== analysis) {
      lastProcessedAnalysisRef.current = analysis;
      const tempId = `scanned-${Date.now()}`;
      const newDashboardPlant: DashboardPlant = {
        id: tempId,
        name: analysis.name,
        scientificName: analysis.scientificName,
        matchScore: Number(analysis.confidence.toFixed(1)) || 99.4,
        confidence: 'High Confidence',
        imageUrl: lastImage || 'https://images.unsplash.com/photo-1548247416-ec66f4900b2e?auto=format&fit=crop&w=1000&q=80',
        galleryImages: [
          lastImage || 'https://images.unsplash.com/photo-1548247416-ec66f4900b2e?auto=format&fit=crop&w=1200&q=85'
        ],
        healthScore: analysis.healthScore || 92,
        vigorIndexLabel: 'Vigor Index',
        mood: analysis.mood || 'Vibrant',
        hydrationStatus: (analysis.indicators?.hydration as any) || 'Optimal',
        pathologyRisk: (analysis.indicators?.diseaseRisk as any) || 'Low Risk',
        neuralStress: (analysis.indicators?.stressLevel as any) || 'Minimal',
        aiAssessment: {
          mood: analysis.mood || 'Vibrant',
          points: analysis.insights || [
            'Optimal chlorophyll saturation across foliar plane',
            'Strong turgor response observed in cellular structure',
            'Active vegetative respiration and growth potential'
          ]
        },
        priorityAdjustments: {
          soilHydro: analysis.predictedNeeds?.watering || 'Allow top layer to dry between waterings',
          luminance: analysis.predictedNeeds?.light || 'Provide bright filtered light daily'
        },
        weatherInsight: {
          city: selectedCity,
          condition: 'Ambient Microclimate',
          temp: weatherTemp,
          humidity: weatherHumidity,
          advice: `Current conditions in ${selectedCity} are favorable for ${analysis.name}.`
        },
        careEssentials: {
          water: 'Regularly',
          light: 'Bright Indirect',
          temp: '65–80°F',
          air: 'Well Ventilated',
          summary: analysis.insights?.[0] || `Identified ${analysis.name} (${analysis.scientificName}) with a health score of ${analysis.healthScore}%.`,
          userRating: 5
        },
        healthOverview: {
          period: 'This Week',
          trend: [
            { date: 'May 14', score: 70, mood: 'Good' },
            { date: 'May 21', score: 78, mood: 'Good' },
            { date: 'May 28', score: 85, mood: 'Thriving' },
            { date: 'Jun 04', score: 89, mood: 'Thriving' },
            { date: 'Jun 11', score: analysis.healthScore || 95, mood: analysis.mood }
          ],
          lastWatered: 'Today',
          lastFertilized: '10 days ago',
          nextWatering: 'In 2–3 days',
          nextPruning: 'In 14 days'
        },
        timeline: [
          { date: 'Today', action: 'Identified via AI Lens', type: 'identified', color: 'emerald' },
          { date: 'Today', action: 'Bio-Signature Logged', type: 'watered', color: 'emerald' }
        ],
        aiTip: {
          tip: `Keep ${analysis.name} in steady ambient conditions and avoid sudden drafts.`,
          guideLink: 'care'
        },
        careInstructions: {
          detailedText: `${analysis.name} (${analysis.scientificName}) flourishes with consistent care. Water when the top inch of soil is dry, allowing excess liquid to drain thoroughly. Position in adequate natural light to foster vibrant photosynthesis.`,
          water: 'Regularly',
          light: 'Bright Indirect',
          temp: '65–80°F',
          air: 'Well Ventilated'
        },
        bioSignature: {
          stomatalConductance: '0.40 mol/m²·s (Healthy)',
          chlorophyllFluorescence: 'Fv/Fm = 0.82 (High)',
          turgorPressure: '0.88 MPa (Optimal)',
          photoperiodicPhase: 'Diurnal Synthesis',
          cellularHydrationIndex: 95,
          metabolicEfficiency: 93
        }
      };

      const reachedFreePlantLimit = !isProPlan && gardenPlantsCountRef.current >= 5;
      if (!reachedFreePlantLimit) {
        setGardenPlants(prev => [newDashboardPlant, ...prev.filter(p => p.id !== newDashboardPlant.id)]);
      }
      setCurrentPlant(newDashboardPlant);
      setActiveTab('home');

      if (user?.uid && reachedFreePlantLimit) {
        setToast({
          title: 'Seed Plan Plant Limit (5/5)',
          body: 'Upgrade to Grower to save more than 5 plants in My Plants.',
          type: 'info'
        });
      } else if (user?.uid) {
        void (async () => {
          let cloudImageUrl = lastImage || undefined;
          if (cloudImageUrl && cloudImageUrl.startsWith('data:image/') && cloudImageUrl.length > 450_000) {
            try {
              const compressed = await compressImage(cloudImageUrl, {
                maxDimension: 900,
                targetMaxSizeBytes: 300 * 1024,
                initialQuality: 0.78
              });
              cloudImageUrl = compressed.base64;
            } catch {
              // fallback to original if compression fails
            }
          }

          const firestoreId = await savePlantToGarden({
            name: analysis.name,
            scientificName: analysis.scientificName,
            healthScore: Math.round(analysis.healthScore || 92),
            mood: analysis.mood || 'Vibrant',
            assessmentStatus: 'assessed',
            source: 'scan',
            imageUrl: cloudImageUrl,
            predictedNeeds: {
              watering: analysis.predictedNeeds?.watering || 'Allow top layer to dry between waterings',
              light: analysis.predictedNeeds?.light || 'Provide bright filtered light daily',
              fertilizing: 'Every 4-6 weeks with balanced organic plant food'
            }
          });

          setGardenPlants(prev =>
            prev.map(p => (p.id === tempId ? { ...p, id: firestoreId } : p))
          );
          setCurrentPlant(prev =>
            prev && prev.id === tempId ? { ...prev, id: firestoreId } : prev
          );
        })().catch((err) => {
          console.warn('Could not auto-save scanned plant to cloud garden:', err);
        });
      }
    }
  }, [analysis, lastImage, selectedCity, weatherTemp, weatherHumidity, setActiveTab, user?.uid, isProPlan, setToast]);

  const handleOpenGallery = useCallback((plant: DashboardPlant) => {
    setGalleryPlant(plant);
    setIsGalleryModalOpen(true);
  }, []);

  const handleCityChange = useCallback((city: string) => {
    setSelectedCity(city);
    const cityData = POPULAR_CITY_WEATHER[city] || {
      city,
      temp: 27,
      humidity: 45,
      condition: 'Pleasant Microclimate',
      icon: '02d'
    };
    setWeatherTemp(cityData.temp);
    setWeatherHumidity(cityData.humidity);

    setCurrentPlant(prev => (prev ? {
      ...prev,
      weatherInsight: {
        city: cityData.city,
        condition: cityData.condition,
        temp: cityData.temp,
        humidity: cityData.humidity,
        advice: cityData.humidity < 40
          ? `Arid air detected in ${cityData.city} (${cityData.humidity}% RH). Supplemental misting recommended.`
          : `Ambient conditions in ${cityData.city} are favorable for ${prev.name}.`
      }
    } : null));
  }, []);

  const handleAddPlantFromGuide = useCallback(async (plantGuide: PlantSpeciesGuide) => {
    const existing = gardenPlants.find(p =>
      p.scientificName?.toLowerCase() === plantGuide.scientificName?.toLowerCase() ||
      p.name?.toLowerCase() === plantGuide.commonName?.toLowerCase()
    );

    if (existing) {
      setCurrentPlant(existing);
      setToast({
        title: 'Already in Your Garden',
        body: `${plantGuide.commonName} is already part of your botanical collection.`,
        type: 'info'
      });
      return;
    }

    if (!user) {
      openAuthModal('login');
      setToast({
        title: 'Sign In to Save to Garden',
        body: `Sign in to save ${plantGuide.commonName} to your cloud-backed My Garden.`,
        type: 'info'
      });
      return;
    }

    if (!isProPlan && gardenPlants.length >= 5) {
      setToast({
        title: 'Grower Plan Required',
        body: 'Seed plan tracks up to 5 plants in My Plants. Upgrade to Grower for unlimited plants.',
        type: 'info'
      });
      setActiveTab('pricing');
      return;
    }

    try {
      const firestoreId = await savePlantToGarden(buildUnassessedSavedPlantPayload(plantGuide));
      const newPlant = buildUnassessedDashboardPlant(
        plantGuide,
        { city: selectedCity, temp: weatherTemp, humidity: weatherHumidity },
        firestoreId
      );

      setGardenPlants(prev => [newPlant, ...prev]);
      setCurrentPlant(newPlant);
      setToast({
        title: 'Added to Your Garden',
        body: `${plantGuide.commonName} was saved to your Garden (unassessed — run a photo scan anytime to assess health).`,
        type: 'success'
      });
    } catch (err: any) {
      setToast({
        title: 'Could Not Save Plant',
        body: err?.message || 'Unable to save plant to your cloud Garden right now.',
        type: 'info'
      });
    }
  }, [gardenPlants, user, selectedCity, weatherTemp, weatherHumidity, setToast, openAuthModal, isProPlan, setActiveTab]);

  const handleWaterPlant = useCallback((plantId: string) => {
    const updatePlant = (p: DashboardPlant): DashboardPlant => {
      if (p.id === plantId) {
        return {
          ...p,
          healthScore: Math.min(100, (p.healthScore || 90) + 1),
          hydrationStatus: 'Optimal',
          healthOverview: {
            ...p.healthOverview,
            lastWatered: 'Just now',
            nextWatering: 'In 3–4 days'
          },
          timeline: [
            { date: 'Just now', action: 'Watered & Hydrated', type: 'watered', color: 'emerald' },
            ...(p.timeline || []).filter(t => t.action !== 'Watered & Hydrated')
          ]
        };
      }
      return p;
    };

    setCurrentPlant(prev => (prev ? updatePlant(prev) : null));
    setGardenPlants(prev => prev.map(p => updatePlant(p)));
    setToast({
      title: 'Plant Watered! 💧',
      body: `${currentPlant?.name || 'Specimen'} marked as watered. Hydration is optimal!`
    });
  }, [currentPlant?.name, setToast]);

  const handleFertilizePlant = useCallback((plantId: string, details?: { fertilizerType: string; date: string; notes?: string }) => {
    const updatePlant = (p: DashboardPlant): DashboardPlant => {
      if (p.id === plantId) {
        const fertDate = details?.date || 'Just now';
        return {
          ...p,
          healthScore: Math.min(100, (p.healthScore || 90) + 2),
          healthOverview: {
            ...p.healthOverview,
            lastFertilized: fertDate
          },
          timeline: [
            {
              date: fertDate === 'Today' || fertDate === 'Just now' ? 'Just now' : fertDate,
              action: `Fertilized: ${details?.fertilizerType || 'Nutrient Boost'}`,
              type: 'fertilized',
              color: 'amber'
            },
            ...(p.timeline || []).filter(t => !t.action.startsWith('Fertilized'))
          ]
        };
      }
      return p;
    };

    setCurrentPlant(prev => (prev ? updatePlant(prev) : null));
    setGardenPlants(prev => prev.map(p => updatePlant(p)));
    setToast({
      title: 'Nutrients Applied! 🌿✨',
      body: `${currentPlant?.name || 'Specimen'} fertilized with ${details?.fertilizerType || 'species nutrients'}.`
    });
  }, [currentPlant?.name, setToast]);

  const handleGrowthUpdated = useCallback((plantId: string, measurements: GrowthMeasurement[]) => {
    const updatePlant = (p: DashboardPlant): DashboardPlant => {
      if (p.id === plantId) {
        return { ...p, growthHistory: measurements };
      }
      return p;
    };
    setCurrentPlant(prev => (prev ? updatePlant(prev) : null));
    setGardenPlants(prev => prev.map(p => updatePlant(p)));
  }, []);

  const handleAddPlantPhoto = useCallback(async (plantId: string, imageUrl: string) => {
    const existingPlant = gardenPlants.find(p => p.id === plantId) || currentPlant;
    const currentGallery = existingPlant?.galleryImages || [];

    if (!isProPlan && currentGallery.length >= 1) {
      setToast({
        title: 'Grower Plan Required',
        body: 'Seed plan includes 1 photo per plant. Upgrade to Grower for unlimited progress photos.',
        type: 'info'
      });
      setActiveTab('pricing');
      return;
    }

    const nextGallery = [...currentGallery, imageUrl];
    const updatePlant = (p: DashboardPlant): DashboardPlant =>
      p.id === plantId ? { ...p, galleryImages: nextGallery } : p;

    setCurrentPlant(prev => (prev ? updatePlant(prev) : null));
    setGardenPlants(prev => prev.map(p => updatePlant(p)));
    setGalleryPlant(prev => (prev ? updatePlant(prev) : null));

    const isTransient =
      plantId.startsWith('scanned-') ||
      plantId.startsWith('guide-plant-') ||
      plantId.startsWith('cloud-plant-');

    if (user?.uid && !isTransient) {
      try {
        await updatePlantGalleryImages(plantId, nextGallery);
      } catch (err) {
        console.warn('Could not persist gallery photo to Firestore:', err);
      }
    }

    setToast({
      title: 'Progress Photo Added',
      body: `Saved new progress photo (${nextGallery.length} total).`,
      type: 'success'
    });
  }, [gardenPlants, currentPlant, isProPlan, user?.uid, setToast, setActiveTab]);

  // Proactive Heat-Wave & Humidity Alerts (Grower / Pro Plan only)
  useEffect(() => {
    if (!isProPlan) return;

    const alertReasons: string[] = [];
    if (weatherTemp >= 32) {
      alertReasons.push(`Heat-wave alert (${weatherTemp}°C in ${selectedCity}): Move sensitive plants out of direct midday sun and check topsoil moisture.`);
    }
    if (weatherHumidity >= 75) {
      alertReasons.push(`High humidity alert (${weatherHumidity}% RH in ${selectedCity}): Increase airflow around foliage to prevent fungal spotting.`);
    } else if (weatherHumidity <= 35) {
      alertReasons.push(`Dry air alert (${weatherHumidity}% RH in ${selectedCity}): Mist tropical foliage or use a pebble tray to prevent crispy margins.`);
    }

    if (alertReasons.length === 0) return;

    const todayKey = new Date().toISOString().split('T')[0];
    const dedupeKey = `folicue_pro_weather_alert_${selectedCity}_${weatherTemp >= 32 ? 'heat' : 'ok'}_${weatherHumidity >= 75 ? 'humhi' : weatherHumidity <= 35 ? 'humlo' : 'ok'}_${todayKey}`;
    try {
      if (localStorage.getItem(dedupeKey)) return;
      localStorage.setItem(dedupeKey, '1');
    } catch {
      // ignore storage errors
    }

    void notify(
      `Microclimate Alert · ${selectedCity}`,
      alertReasons[0],
      'warning'
    );
  }, [isProPlan, selectedCity, weatherTemp, weatherHumidity, notify]);

  const handleSearch = useCallback((query: string) => {
    if (!query) return;
    const match = gardenPlants.find(p =>
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.scientificName.toLowerCase().includes(query.toLowerCase()) ||
      (p.nickname && p.nickname.toLowerCase().includes(query.toLowerCase()))
    );
    if (match) {
      setCurrentPlant(match);
      setActiveTab('home');
    }
  }, [gardenPlants, setActiveTab]);

  return {
    user,
    authLoading,
    activeTab,
    isNotFound,
    setActiveTab,
    mainScrollRef,
    gardenPlants,
    currentPlant,
    setCurrentPlant,
    isSidebarOpen,
    toggleSidebar,
    isBioModalOpen,
    setIsBioModalOpen,
    isGalleryModalOpen,
    setIsGalleryModalOpen,
    galleryPlant,
    isUpgradeModalOpen,
    setIsUpgradeModalOpen,
    isNotificationsOpen,
    setIsNotificationsOpen,
    isMobileSidebarOpen,
    setIsMobileSidebarOpen,
    isAuthModalOpen,
    setIsAuthModalOpen,
    authModalMode,
    openAuthModal,
    isSignOutModalOpen,
    setIsSignOutModalOpen,
    isSigningOut,
    handleConfirmSignOut,
    selectedCity,
    weatherTemp,
    weatherHumidity,
    diagnosis,
    isLoading,
    error,
    toast,
    setToast,
    scanLimit,
    remainingScans,
    isProPlan,
    nextResetDate,
    showOnboarding,
    setShowOnboarding,
    chatInitialPrompt,
    setChatInitialPrompt,
    handleOpenChatWithTopic,
    handleUnauthorizedUpload,
    handleScanImage,
    handleOpenGallery,
    handleCityChange,
    handleAddPlantFromGuide,
    handleWaterPlant,
    handleFertilizePlant,
    handleGrowthUpdated,
    handleAddPlantPhoto,
    handleSearch
  };
}
