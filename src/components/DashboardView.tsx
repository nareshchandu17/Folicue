import React, { useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Share2,
  Sparkles,
  Atom,
  Droplets,
  ShieldCheck,
  BrainCircuit,
  ChevronDown,
  ChevronRight,
  Smile,
  Sun,
  Thermometer,
  Wind,
  Leaf,
  ThumbsUp,
  Star,
  Calendar,
  CheckCircle2,
  Edit3,
  Image as ImageIcon,
  Sprout,
  TrendingUp,
  TrendingDown,
  Activity,
  AlertTriangle,
  Waves,
  X,
  Plus,
  Check
} from 'lucide-react';
import { DashboardPlant, GrowthMeasurement } from '../types/botanical';
import { FertilizerScheduleTracker } from './subcomponents/FertilizerScheduleTracker';
import { calculateDynamicCareEssentials } from '../utils/weatherCareIntegration';
import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Area,
  AreaChart
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../hooks/useAuth';
import { useSubscription } from '../hooks/useSubscription';
import { useNotifications } from '../hooks/useNotifications';
import { savePlantToGarden, signIn, updatePlantNickname } from '../services/firebase';
import { SeasonalAdviceWidget } from './SeasonalAdviceWidget';
import { DashboardEmptyState } from './subcomponents/DashboardEmptyState';
import { MicroclimateCard } from './MicroclimateCard';
import { GrowthTimelineTracker } from './GrowthTimelineTracker';
import { POPULAR_CITY_WEATHER } from '../services/weather';

const FALLBACK_PLANT_IMAGE =
  'https://images.unsplash.com/photo-1463936575829-25148e1db1b8?auto=format&fit=crop&w=800&q=80';

interface DashboardViewProps {
  currentPlant: DashboardPlant | null;
  gardenPlants: DashboardPlant[];
  selectedCity?: string;
  onChangeCity?: (city: string) => void;
  weatherTemp?: number;
  weatherHumidity?: number;
  onSelectPlant: (plant: DashboardPlant) => void;
  onOpenBioSignature: () => void;
  onOpenGallery: (plant: DashboardPlant) => void;
  onNavigateToTab: (tab: any) => void;
  onWaterPlant?: (plantId: string) => void;
  onFertilizePlant?: (plantId: string, details?: { fertilizerType: string; date: string; notes?: string }) => void;
  onOpenChatWithTopic?: (topic: string) => void;
  onGrowthUpdated?: (plantId: string, measurements: GrowthMeasurement[]) => void;
  onLoadStarterPlants?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentPlant,
  gardenPlants,
  selectedCity,
  onChangeCity,
  weatherTemp,
  weatherHumidity,
  onSelectPlant,
  onOpenBioSignature,
  onOpenGallery,
  onNavigateToTab,
  onWaterPlant,
  onFertilizePlant,
  onOpenChatWithTopic,
  onGrowthUpdated,
  onLoadStarterPlants
}) => {
  const { user } = useAuth();
  const { isPro } = useSubscription();
  const { setToast } = useNotifications();
  const [nickname, setNickname] = useState(currentPlant?.nickname || '');
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [userRating, setUserRating] = useState(currentPlant?.careEssentials?.userRating || 4);
  const [isAssessmentOpen, setIsAssessmentOpen] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState('This Week');
  const [hasLiked, setHasLiked] = useState(false);
  const [isWatering, setIsWatering] = useState(false);
  const [isWateredJustNow, setIsWateredJustNow] = useState(false);
  const [waterAnimKey, setWaterAnimKey] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isMistingActive, setIsMistingActive] = useState(false);
  const [mistedSuccess, setMistedSuccess] = useState(false);
  const [isMistingPromptDismissed, setIsMistingPromptDismissed] = useState(false);

  React.useEffect(() => {
    if (currentPlant) {
      setNickname(currentPlant.nickname || '');
      setIsSaved(false);
      setIsWateredJustNow(false);
      setIsMistingPromptDismissed(false);
      setMistedSuccess(false);
    }
  }, [currentPlant?.id, currentPlant?.weatherInsight?.humidity]);

  if (!currentPlant) {
    return (
      <DashboardEmptyState
        onNavigateToTab={onNavigateToTab}
        onLoadStarterPlants={onLoadStarterPlants}
      />
    );
  }

  // Dynamically calculate weather-adapted Care Essentials
  const dynamicCare = calculateDynamicCareEssentials(currentPlant, currentPlant.weatherInsight);

  const handleQuickMist = () => {
    setIsMistingActive(true);
    setTimeout(() => {
      setIsMistingActive(false);
      setMistedSuccess(true);
      if (onWaterPlant) {
        onWaterPlant(currentPlant.id);
      }
    }, 1800);
  };

  const handleMarkAsWatered = () => {
    setIsWatering(true);
    setWaterAnimKey((prev) => prev + 1);
    setIsWateredJustNow(true);

    if (onWaterPlant) {
      onWaterPlant(currentPlant.id);
    }

    setTimeout(() => {
      setIsWatering(false);
    }, 2400);
  };

  const handleSaveToGarden = async () => {
    if (!user) {
      try {
        await signIn();
      } catch (e) {
        return;
      }
    }
    setIsSaving(true);
    try {
      const isTransientId =
        currentPlant.id.startsWith('scanned-') ||
        currentPlant.id.startsWith('guide-plant-') ||
        currentPlant.id.startsWith('cloud-plant-');

      if (!isTransientId) {
        if (nickname.trim() && nickname.trim() !== (currentPlant.nickname || '')) {
          await updatePlantNickname(currentPlant.id, nickname.trim());
          window.dispatchEvent(new CustomEvent('floravia_garden_changed'));
        }
        setIsSaved(true);
      } else if (!isPro && gardenPlants.length >= 5) {
        setToast({
          title: 'Seed Plan Plant Limit (5/5)',
          body: 'Seed plan tracks up to 5 plants in My Plants. Upgrade to Grower for unlimited plants.',
          type: 'info'
        });
        onNavigateToTab('pricing');
        return;
      } else {
        await savePlantToGarden({
          name: currentPlant.name,
          nickname: nickname.trim() || undefined,
          scientificName: currentPlant.scientificName,
          healthScore: currentPlant.healthScore,
          mood: currentPlant.mood,
          imageUrl: currentPlant.imageUrl,
          predictedNeeds: {
            watering: currentPlant.priorityAdjustments?.soilHydro || 'Water when topsoil is dry',
            light: currentPlant.priorityAdjustments?.luminance || 'Bright indirect light',
            fertilizing: 'Every 4-6 weeks with balanced organic plant food'
          }
        });
        setIsSaved(true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleShare = async () => {
    const shareData = {
      title: `Floravia | ${currentPlant.name}`,
      text: `Check out this plant health report for ${currentPlant.name} (${currentPlant.scientificName}) with a ${currentPlant.healthScore}% health score!`,
      url: window.location.href
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  // SVG Radial Ring calculation
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (currentPlant.healthScore / 100) * circumference;

  return (
    <div className="w-full max-w-[1360px] mx-auto px-3 sm:px-6 py-4 flex flex-col gap-5 text-[var(--text-primary)]">
      {/* 1. AUTOMATED LOW HUMIDITY / MISTING ALERT BANNER */}
      <AnimatePresence>
        {dynamicCare.isLowHumidity && !isMistingPromptDismissed && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.25 }}
            className={`rounded-[var(--radius-card)] p-4 md:p-5 border shadow-[var(--shadow)] relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
              dynamicCare.urgencyLevel === 'critical'
                ? 'bg-[var(--warning-bg)] border-amber-300'
                : 'bg-[#EBF5EE] border-[#D4E8DA]'
            }`}
          >
            <div className="flex items-start gap-3.5 relative z-10">
              <div
                className={`p-2.5 rounded-xl shrink-0 border mt-0.5 ${
                  dynamicCare.urgencyLevel === 'critical'
                    ? 'bg-amber-100 border-amber-300 text-amber-800'
                    : 'bg-[var(--surface)] border-[#D4E8DA] text-[#1B4332]'
                }`}
              >
                <Waves className="w-5 h-5 animate-pulse" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                      dynamicCare.urgencyLevel === 'critical'
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-[var(--surface)] text-[#1B4332] border-[#D4E8DA]'
                    }`}
                  >
                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                    Atmospheric Alert · Low Humidity ({currentPlant.weatherInsight.humidity}% RH)
                  </span>
                </div>
                <h4 className="text-sm md:text-[16px] font-bold text-[#202B26] leading-tight">
                  Dry Air in {currentPlant.weatherInsight.city}: Light Misting Recommended
                </h4>
                <p className="text-xs text-[#4D5E54] max-w-3xl leading-relaxed">
                  {dynamicCare.mistingRecommendation}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-end md:self-center shrink-0 relative z-10">
              <button
                onClick={handleQuickMist}
                disabled={isMistingActive}
                className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer ${
                  mistedSuccess
                    ? 'bg-[var(--success-bg)] text-[#1B4332] border border-[#D4E8DA]'
                    : 'bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)]'
                }`}
              >
                <Droplets className={`w-3.5 h-3.5 ${isMistingActive ? 'animate-spin' : ''}`} />
                <span>
                  {isMistingActive ? 'Misting Foliage...' : mistedSuccess ? 'Misted ✓' : 'Quick Mist'}
                </span>
              </button>

              <button
                onClick={() => setIsMistingPromptDismissed(true)}
                className="p-1.5 text-[#4D5E54] hover:text-[#202B26] rounded-lg hover:bg-black/5 transition-colors cursor-pointer"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. SPECIMEN SWITCHER STRIP (Clean, Borderless Strip) */}
      <section aria-label="My Plants" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
          <div className="flex items-center gap-2 shrink-0">
            <span role="status" aria-label="Active plant synced" className="inline-block w-2 h-2 rounded-full bg-[#1A7F4B]" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              My Plants ({gardenPlants.length})
            </h3>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar py-0.5 min-w-0">
            {gardenPlants.map((plant) => {
              const isSelected = plant.id === currentPlant.id;
              return (
                <button
                  key={plant.id}
                  type="button"
                  onClick={() => onSelectPlant(plant)}
                  className={`inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1 rounded-full border text-left shrink-0 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--surface)] border-[var(--primary)] shadow-sm text-[var(--text-primary)]'
                      : 'bg-[var(--surface)]/80 border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--accent-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <img
                    src={plant.imageUrl || FALLBACK_PLANT_IMAGE}
                    alt={plant.name}
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_PLANT_IMAGE;
                    }}
                    className="w-7 h-7 rounded-full object-cover border border-[var(--border)] shrink-0"
                  />
                  <span className="flex items-baseline gap-2">
                    <span className="text-[13px] font-semibold truncate max-w-[130px] text-[var(--text-primary)]">
                      {plant.nickname || plant.name}
                    </span>
                    <span className="text-xs font-mono font-medium tabular-nums text-[#1A7F4B]">
                      {plant.healthScore}%
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateToTab('identify')}
            className="botanical-btn-primary inline-flex items-center justify-center gap-1.5 px-5 py-2 min-h-[40px] rounded-full text-[13px] font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Scan Plant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateToTab('garden')}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2 min-h-[40px] rounded-full bg-[var(--surface)] hover:bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-primary)] text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <span>All Plants</span>
          </button>
        </div>
      </section>

      {/* 3. HERO ACTIVE SPECIMEN & LIVE VITALS CARD */}
      <section aria-label="Plant Identification" className="botanical-card p-5 md:p-6 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Specimen Media Box (5 cols) */}
          <div className="lg:col-span-5 relative w-full min-h-[300px] rounded-[20px] overflow-hidden group bg-[var(--surface-muted)] border border-[var(--border)]">
            <img
              src={currentPlant.imageUrl || FALLBACK_PLANT_IMAGE}
              alt={currentPlant.name}
              onError={(e) => {
                e.currentTarget.src = FALLBACK_PLANT_IMAGE;
              }}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20 pointer-events-none" />

            {/* Top Photo Overlays */}
            <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleMarkAsWatered}
                aria-label="Mark Plant as Watered"
                className="glass-card inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
              >
                <Droplets className={`w-3.5 h-3.5 text-[var(--primary)] ${isWatering ? 'animate-bounce' : ''}`} />
                <span className="text-xs font-semibold">{isWateredJustNow ? 'Watered ✓' : 'Water Plant'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBookmarked(!isBookmarked)}
                aria-label="Bookmark specimen"
                className="glass-card w-9 h-9 rounded-full text-[var(--text-primary)] flex items-center justify-center hover:bg-[var(--surface)] transition-colors cursor-pointer"
              >
                {isBookmarked ? (
                  <BookmarkCheck className="w-4 h-4 text-[var(--primary)] fill-[var(--primary)]" />
                ) : (
                  <Bookmark className="w-4 h-4 text-[var(--text-secondary)]" />
                )}
              </button>
            </div>

            {/* Bottom Photo Overlays */}
            <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
              <div className="glass-card inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[var(--text-primary)]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1A7F4B]" />
                <span className="text-xs font-semibold tabular-nums">
                  {currentPlant.matchScore}% Match · {currentPlant.confidence}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenGallery(currentPlant)}
                className="glass-card inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span className="tabular-nums">Gallery ({currentPlant.galleryImages?.length || 1})</span>
              </button>
            </div>

            {/* WATER DROP OVERLAY ANIMATION */}
            <AnimatePresence>
              {isWatering && (
                <motion.div
                  key={`water-overlay-${waterAnimKey}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#1B4332]/65 backdrop-blur-[2px] pointer-events-none select-none"
                >
                  <motion.div
                    initial={{ scale: 0.3, opacity: 0.9 }}
                    animate={{ scale: 2.2, opacity: 0 }}
                    transition={{ duration: 1.4, ease: 'easeOut' }}
                    className="absolute w-36 h-36 rounded-full border-2 border-[#E2FECE]/80 bg-[#E2FECE]/20"
                  />
                  <motion.div
                    initial={{ y: -40, scale: 0.6, opacity: 0 }}
                    animate={{ y: 0, scale: 1.05, opacity: 1 }}
                    exit={{ y: 15, opacity: 0 }}
                    className="relative z-10 w-16 h-16 rounded-2xl bg-[var(--primary)] flex items-center justify-center shadow-2xl border-2 border-[#E2FECE]"
                  >
                    <Droplets className="w-8 h-8 text-white animate-pulse" />
                  </motion.div>
                  <span className="mt-3 px-3.5 py-1 rounded-full bg-[var(--surface)] text-xs font-bold uppercase tracking-wider text-[#1B4332] z-10 shadow-md">
                    Hydration Logged!
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Specimen Taxonomy & Primary Vitals (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-5">
              {/* Title Block + Vigor Radial Callout */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <Leaf className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Plant Identification
                    </span>
                  </div>
                  <h2 className="font-display text-4xl sm:text-[44px] sm:leading-[48px] font-normal text-[var(--text-primary)] tracking-[-0.6px]">
                    {currentPlant.name}
                  </h2>
                  <p className="text-sm italic text-[var(--text-secondary)]">
                    {currentPlant.scientificName}
                  </p>
                </div>

                {/* Vigor Radial Callout */}
                <div className="botanical-subcard flex items-center gap-3 px-4 py-3 shrink-0">
                  <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                    <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                      <circle cx="28" cy="28" r="23" fill="none" stroke="var(--border)" strokeWidth="5" />
                      <circle
                        cx="28"
                        cy="28"
                        r="23"
                        fill="none"
                        stroke="var(--primary)"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 23}
                        strokeDashoffset={2 * Math.PI * 23 * (1 - currentPlant.healthScore / 100)}
                      />
                    </svg>
                    <span className="absolute text-base font-semibold text-[var(--text-primary)] tabular-nums">
                      {currentPlant.healthScore}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Vigor Index
                    </span>
                    <span className="text-[13px] font-semibold text-[var(--primary)]">
                      {currentPlant.mood}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3 Core Physiological Status Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
                <div className="botanical-subcard p-4 flex items-center gap-3 h-full">
                  <span className="w-9 h-9 rounded-full bg-[var(--success-bg)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                    <Droplets className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex flex-col">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">Hydration</span>
                    <span className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                      {currentPlant.hydrationStatus}
                    </span>
                  </div>
                </div>

                <div className="botanical-subcard p-4 flex items-center gap-3 h-full">
                  <span className="w-9 h-9 rounded-full bg-[var(--success-bg)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex flex-col">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">Disease Risk</span>
                    <span className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                      {currentPlant.pathologyRisk}
                    </span>
                  </div>
                </div>

                <div className="botanical-subcard p-4 flex items-center gap-3 h-full">
                  <span className="w-9 h-9 rounded-full bg-[var(--warning-bg)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                    <BrainCircuit className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex flex-col">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">Cell Stress</span>
                    <span className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                      {currentPlant.neuralStress}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Nickname & Sanctuary Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-5 border-t border-[var(--border)]">
              <div className="flex-1 min-w-[210px] relative flex items-center">
                <label htmlFor="plant-nickname-input" className="sr-only">Give plant a nickname</label>
                <input
                  id="plant-nickname-input"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Give plant a nickname (e.g. My Sunshine)"
                  className="w-full px-4 py-2 pr-9 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:bg-[var(--surface)] focus:border-[var(--primary)] focus:outline-none transition-colors"
                />
                <Edit3 className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <button
                type="button"
                onClick={handleSaveToGarden}
                disabled={isSaving || isSaved}
                className={`px-5 py-2 min-h-[40px] rounded-full text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  isSaved
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border)]'
                    : 'botanical-btn-primary'
                }`}
              >
                <Sprout className="w-4 h-4" />
                <span>{isSaved ? 'Saved to Garden' : isSaving ? 'Saving...' : 'Save to Garden'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenBioSignature}
                className="botanical-btn-secondary px-5 py-2 min-h-[40px] rounded-full text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Atom className="w-4 h-4" />
                <span>Bio-Signature</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share plant report"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[var(--surface)] hover:bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {copiedLink ? <Check className="w-4 h-4 text-[var(--primary)]" /> : <Share2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. ROW 2: MICRO-CLIMATE (7 COLS) + HEALTH OVERVIEW & ASSESSMENT (5 COLS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT COLUMN (7 cols) — Full-Height Microclimate Card */}
        <div className="lg:col-span-7 flex">
          <div className="w-full h-full">
            <MicroclimateCard
              selectedCity={selectedCity || currentPlant.weatherInsight.city}
              onChangeCity={onChangeCity}
              weather={
                selectedCity && POPULAR_CITY_WEATHER[selectedCity]
                  ? POPULAR_CITY_WEATHER[selectedCity]
                  : {
                      city: selectedCity || currentPlant.weatherInsight.city,
                      temp: weatherTemp !== undefined ? weatherTemp : currentPlant.weatherInsight.temp,
                      humidity: weatherHumidity !== undefined ? weatherHumidity : currentPlant.weatherInsight.humidity,
                      condition: currentPlant.weatherInsight.condition || 'Pleasant Microclimate',
                      icon: '04d'
                    }
              }
              plantName={currentPlant.name}
              onQuickMist={handleQuickMist}
              isMisting={isMistingActive}
            />
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Health Telemetry & Vigor Trend Analytics */}
          <div className="botanical-card p-5 md:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-normal text-[var(--text-primary)] leading-tight">Health Overview</h3>
                <span className="text-[13px] text-[var(--text-secondary)]">Plant health trend</span>
              </div>

              {/* Period Filter Pills */}
              <div className="flex items-center bg-[var(--surface-muted)] border border-[var(--border)] rounded-full p-1 text-xs">
                {['All History', 'Recent'].map((period) => (
                  <button
                    key={period}
                    onClick={() => setSelectedPeriod(period)}
                    className={`px-3 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                      selectedPeriod === period
                        ? 'bg-[var(--primary)] text-[var(--surface)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const fullTrend = currentPlant.healthOverview?.trend || [];
              const displayTrend =
                selectedPeriod === 'Recent' && fullTrend.length > 3 ? fullTrend.slice(-3) : fullTrend;

              const latestEntry =
                fullTrend.length > 0
                  ? fullTrend[fullTrend.length - 1]
                  : { date: 'Today', score: currentPlant.healthScore, mood: currentPlant.mood };

              const firstEntry = fullTrend.length > 0 ? fullTrend[0] : latestEntry;
              const netChange = latestEntry.score - firstEntry.score;
              const isPositive = netChange >= 0;
              const peakScore =
                fullTrend.length > 0 ? Math.max(...fullTrend.map((d) => d.score)) : currentPlant.healthScore;
              const avgScore =
                fullTrend.length > 0
                  ? Math.round(fullTrend.reduce((acc, cur) => acc + cur.score, 0) / fullTrend.length)
                  : currentPlant.healthScore;

              return (
                <div className="space-y-4">
                  {/* Trend Metric Strip */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      {isPositive ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--success-bg)] text-[var(--text-primary)] font-mono text-xs font-medium tabular-nums">
                          +{netChange}% Growth
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--warning-bg)] text-amber-800 font-mono text-xs font-medium tabular-nums">
                          {netChange}% Shift
                        </span>
                      )}
                      <span className="text-[13px] text-[var(--text-secondary)]">since {firstEntry.date}</span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                      <span>Peak: {peakScore}</span>
                      <span>Avg: {avgScore}</span>
                    </div>
                  </div>

                  {/* Recessed Chart Container */}
                  <div className="botanical-subcard p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">100</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] font-mono text-xs font-medium tabular-nums">
                        {latestEntry.score}% · {latestEntry.date}
                      </span>
                    </div>

                    <div className="h-28 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={displayTrend} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                          <defs>
                            <linearGradient id="plantHealthGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#2C4718" stopOpacity={0.22} />
                              <stop offset="100%" stopColor="#2C4718" stopOpacity={0.0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E8EFEC" vertical={false} />
                          <XAxis
                            dataKey="date"
                            stroke="#4B5E52"
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: '#4B5E52', fontFamily: 'var(--font-mono)' }}
                          />
                          <YAxis hide domain={[0, 100]} />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                const d = payload[0].payload;
                                return (
                                  <div className="p-2.5 bg-[var(--surface)] border border-[var(--border)] rounded-xl text-xs shadow-sm space-y-1">
                                    <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-1">
                                      <span className="font-semibold text-[var(--text-primary)]">{d.date}</span>
                                      <span className="px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] font-semibold text-[10px]">
                                        {d.mood || currentPlant.mood}
                                      </span>
                                    </div>
                                    <div className="flex items-baseline justify-between gap-3 pt-0.5">
                                      <span className="text-[var(--text-secondary)] text-[11px]">Vigor Score:</span>
                                      <span className="text-[var(--primary)] font-mono font-bold text-sm tabular-nums">{d.score} / 100</span>
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="score"
                            stroke="#2C4718"
                            strokeWidth={2.5}
                            fill="url(#plantHealthGradient)"
                            dot={{ fill: '#FEFEFE', r: 3, stroke: '#4B5E52', strokeWidth: 1.5 }}
                            activeDot={{ r: 5, fill: '#2C4718', stroke: '#FEFEFE', strokeWidth: 2 }}
                            animationDuration={700}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* 4 Quick Care Log Tiles (No icons, equal height, concise labels) */}
                  {(() => {
                    const formatCareStat = (raw: string | undefined, kind: 'log' | 'water' | 'prune') => {
                      const val = (raw || '').trim();
                      if (!val || /not(?:e)?\s*logged/i.test(val)) return 'Not logged';
                      if (kind === 'water' && /drought/i.test(val)) return 'On drought';
                      if (kind === 'prune') return val.replace(/^in\s+/i, '');
                      return val;
                    };

                    const wateredVal = isWateredJustNow
                      ? 'Just now'
                      : formatCareStat(currentPlant.healthOverview.lastWatered, 'log');
                    const fertilizedVal = formatCareStat(currentPlant.healthOverview.lastFertilized, 'log');
                    const nextWaterVal = formatCareStat(currentPlant.healthOverview.nextWatering, 'water');
                    const nextPruneVal = formatCareStat(currentPlant.healthOverview.nextPruning, 'prune');

                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-stretch">
                        <button
                          type="button"
                          onClick={handleMarkAsWatered}
                          className="botanical-subcard p-3 hover:bg-[var(--primary-soft)]/40 transition-colors cursor-pointer text-left h-full flex flex-col justify-center"
                          title="Click to water"
                        >
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                            Watered
                          </span>
                          <span className="text-[13px] font-medium text-[var(--text-primary)] truncate block mt-0.5">
                            {wateredVal}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const el = document.getElementById('fertilizer-schedule-tracker');
                            if (el) {
                              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              el.classList.add('ring-2', 'ring-[var(--primary)]');
                              setTimeout(() => el.classList.remove('ring-2', 'ring-[var(--primary)]'), 2200);
                            }
                          }}
                          className="botanical-subcard p-3 hover:bg-[var(--primary-soft)]/40 transition-colors cursor-pointer text-left h-full flex flex-col justify-center"
                          title="Inspect fertilizer tracker"
                        >
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                            Fertilized
                          </span>
                          <span className="text-[13px] font-medium text-[var(--text-primary)] truncate block mt-0.5">
                            {fertilizedVal}
                          </span>
                        </button>

                        <div className="botanical-subcard p-3 text-left h-full flex flex-col justify-center">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                            Next Water
                          </span>
                          <span className="text-[13px] font-medium text-[var(--text-primary)] truncate block mt-0.5" title={currentPlant.healthOverview.nextWatering}>
                            {nextWaterVal}
                          </span>
                        </div>

                        <div className="botanical-subcard p-3 text-left h-full flex flex-col justify-center">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                            Next Prune
                          </span>
                          <span className="text-[13px] font-semibold text-[var(--primary)] truncate block mt-0.5 tabular-nums">
                            {nextPruneVal}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </div>

          {/* AI Plant Assessment Card (fills remaining height flush with MicroclimateCard) */}
          <div className="botanical-card p-5 md:p-6 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-3">
              <div
                onClick={() => setIsAssessmentOpen(!isAssessmentOpen)}
                className="flex items-center justify-between cursor-pointer select-none"
              >
                <div className="flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                  <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">AI Plant Assessment</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-semibold">
                    {currentPlant.aiAssessment.mood}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                      isAssessmentOpen ? '' : '-rotate-90'
                    }`}
                  />
                </div>
              </div>

              {isAssessmentOpen && (
                <div className="space-y-2.5">
                  {currentPlant.aiAssessment.points.slice(0, 2).map((pt, idx) => (
                    <div
                      key={idx}
                      className="botanical-subcard px-3.5 py-2.5 text-xs text-[var(--text-primary)] leading-snug"
                    >
                      {pt.trim()}
                    </div>
                  ))}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="botanical-subcard p-3 space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">Soil Hydro</span>
                      <p className="text-xs text-[var(--text-primary)] leading-snug">
                        {currentPlant.priorityAdjustments?.soilHydro}
                      </p>
                    </div>

                    <div className="botanical-subcard p-3 space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">Luminance</span>
                      <p className="text-xs text-[var(--text-primary)] leading-snug">
                        {currentPlant.priorityAdjustments?.luminance}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 5. ROW 3: 3-COLUMN EQUAL-HEIGHT TRACKERS (CARE PRESCRIPTIONS + FERTILIZER + GROWTH TIMELINE) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Care Prescriptions (4 cols) */}
        <div className="lg:col-span-4 botanical-card p-5 md:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">Care Prescriptions</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Real-time regimen for {currentPlant.name}
                </p>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${
                  dynamicCare.isLowHumidity
                    ? 'bg-[var(--warning-bg)] text-amber-800 border-amber-200'
                    : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border)]'
                }`}
              >
                {dynamicCare.isLowHumidity ? 'Weather-Adapted' : 'Weather-Synced'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Water', val: dynamicCare.waterAdvice, isAlert: dynamicCare.isLowHumidity },
                { label: 'Light', val: dynamicCare.lightAdvice, isAlert: false },
                { label: 'Temp', val: dynamicCare.tempAdvice, isAlert: false },
                { label: 'Air / RH', val: dynamicCare.airAdvice, isAlert: dynamicCare.isLowHumidity }
              ].map((item, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-[var(--radius-component)] border ${
                    item.isAlert
                      ? 'bg-[var(--warning-bg)] border-amber-200'
                      : 'bg-[var(--surface-muted)] border-[var(--border)]'
                  }`}
                >
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">{item.label}</p>
                  <p className="text-xs font-semibold text-[var(--text-primary)] leading-snug mt-0.5" title={item.val}>
                    {item.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="botanical-subcard p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              {(dynamicCare.summary &&
                !currentPlant.aiAssessment?.points?.includes(dynamicCare.summary)
                ? dynamicCare.summary
                : currentPlant.careInstructions?.detailedText || dynamicCare.summary)}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--border)] text-xs">
            <span className="text-[var(--text-secondary)]">How helpful was this care plan?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHasLiked(!hasLiked)}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  hasLiked
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border)]'
                    : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border)]'
                }`}
                aria-label="Helpful result"
              >
                <ThumbsUp className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} type="button" onClick={() => setUserRating(star)} className="cursor-pointer" aria-label={`Rate ${star} stars`}>
                    <Star
                      className={`w-3.5 h-3.5 ${
                        star <= userRating ? 'text-amber-500 fill-amber-400' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Fertilizer Schedule Tracker (4 cols) */}
        <div id="fertilizer-schedule-tracker" className="lg:col-span-4 h-full">
          <FertilizerScheduleTracker plant={currentPlant} onFertilize={onFertilizePlant} />
        </div>

        {/* Visual Growth Timeline Tracker (4 cols) */}
        <div id="growth-timeline-tracker" className="lg:col-span-4 h-full transition-all duration-300">
          <GrowthTimelineTracker
            plant={currentPlant}
            onGrowthUpdated={(measurements) => {
              if (onGrowthUpdated && currentPlant) {
                onGrowthUpdated(currentPlant.id, measurements);
              }
            }}
          />
        </div>
      </div>

      {/* 6. COMPACT CARE MILESTONES STRIP */}
      <section aria-label="Care Milestones" className="botanical-card px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
            <span className="text-[15px] font-semibold text-[var(--text-primary)]">Care Milestones</span>
          </div>
          {currentPlant.timeline[0] && (
            <span className="px-3 py-1 rounded-full bg-[var(--primary-soft)] text-xs font-medium text-[var(--primary)]">
              {currentPlant.timeline[0].date} · {currentPlant.timeline[0].action}
            </span>
          )}
          <p className="text-xs text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)] font-semibold">Care Tip:</strong> {currentPlant.aiTip.tip}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateToTab('calendar')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
        >
          <span>Full Calendar</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* Full-Width Seasonal Gardening Advice Widget */}
      <div id="seasonal-gardening-advice-widget" className="w-full">
        <SeasonalAdviceWidget
          currentPlant={currentPlant}
          gardenPlants={gardenPlants}
          onNavigateToTab={onNavigateToTab}
          onOpenChatWithTopic={onOpenChatWithTopic}
        />
      </div>
    </div>
  );
};
