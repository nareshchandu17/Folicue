import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Search,
  X,
  Droplets,
  Sun,
  Scissors,
  Sparkles,
  Plus,
  ChevronDown,
  ChevronRight,
  Layers,
  RefreshCw,
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Sprout,
  Calendar,
  MessageSquare,
  ArrowRight,
  Info,
  Check,
  ExternalLink,
  Camera,
  Scale,
  Users,
  CloudSun
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useGarden } from '../hooks/useGarden';
import { FertilizerCalculator } from './FertilizerCalculator';
import { DashboardPlant } from '../types/botanical';
import { EmptyState } from './EmptyState';
import { calculateSeasonalAdvice } from '../utils/seasonalAdvice';
import {
  PlantSpeciesGuide,
  PLANT_SPECIES_GUIDES,
  PLANT_PROBLEM_GUIDES,
  CARE_TOPIC_GUIDES,
  TROUBLESHOOTING_FLOWS,
  evaluateTroubleshooting,
  searchPlantCareContent
} from '../data/plantCareData';

export interface PlantCareGuideProps {
  gardenPlants?: DashboardPlant[];
  onNavigateToCalendar?: () => void;
  onNavigateToGarden?: () => void;
  onNavigateToCommunity?: () => void;
  onNavigateToDiagnosis?: () => void;
  onAddPlantToGarden?: (plant: PlantSpeciesGuide) => void | Promise<void>;
  onOpenChatWithTopic?: (topic: string) => void;
  onSelectPlant?: (plant: DashboardPlant) => void;
  onOpenAuthModal?: () => void;
  weatherContext?: {
    city: string;
    temp: number;
    humidity: number;
  };
}

type GuidePillar = 'my-care' | 'explore' | 'diagnose' | 'planner' | 'tools';
type PlantQuickFilter = 'all' | 'beginner' | 'pet-safe';

const FALLBACK_PLANT_IMAGE =
  'https://images.unsplash.com/photo-1463936575829-25148e1db1b8?auto=format&fit=crop&w=800&q=80';

function matchGuideForPlant(name: string, scientificName: string): PlantSpeciesGuide | null {
  const n = (name || '').toLowerCase();
  const s = (scientificName || '').toLowerCase();
  return (
    PLANT_SPECIES_GUIDES.find(
      (g) =>
        (s && g.scientificName.toLowerCase() === s) ||
        g.commonName.toLowerCase() === n ||
        n.includes(g.id.replace('_', ' ')) ||
        g.synonyms.some((syn) => n.includes(syn.toLowerCase()))
    ) || null
  );
}

export const PlantCareGuide: React.FC<PlantCareGuideProps> = ({
  gardenPlants = [],
  onNavigateToCalendar,
  onNavigateToGarden,
  onNavigateToCommunity,
  onNavigateToDiagnosis,
  onAddPlantToGarden,
  onOpenChatWithTopic,
  onOpenAuthModal,
  weatherContext
}) => {
  const { user, isEmailVerified } = useAuth();
  const {
    plants: firestorePlants,
    reminders: firestoreReminders,
    careLogs: firestoreCareLogs,
    handleAddReminder,
    handleCompleteReminder,
    handleManualLog
  } = useGarden();

  // Primary 5-pillar navigation
  const [activePillar, setActivePillar] = useState<GuidePillar>('my-care');

  // Explore & Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [plantQuickFilter, setPlantQuickFilter] = useState<PlantQuickFilter>('all');
  const [selectedPlantModal, setSelectedPlantModal] = useState<PlantSpeciesGuide | null>(null);
  const [showAdvancedInModal, setShowAdvancedInModal] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [recentlyAddedIds, setRecentlyAddedIds] = useState<string[]>([]);
  const [addingPlantId, setAddingPlantId] = useState<string | null>(null);

  // Diagnose & Troubleshoot states
  const [selectedProblemId, setSelectedProblemId] = useState<string>('yellow_leaves');
  const [diagnosticAnswers, setDiagnosticAnswers] = useState<Record<string, string>>({});
  const [openProblemRefId, setOpenProblemRefId] = useState<string | null>(null);

  // Care Planner states
  const [plannerPlantId, setPlannerPlantId] = useState<string>('');
  const [plannerCareType, setPlannerCareType] = useState<'water' | 'fertilize' | 'prune' | 'mist' | 'repot'>('water');
  const [plannerDays, setPlannerDays] = useState<string>('5');
  const [plannerTime, setPlannerTime] = useState<string>('09:00');
  const [plannerStatus, setPlannerStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const [openTopicId, setOpenTopicId] = useState<string | null>('watering_fundamentals');

  // Unified saved plants: prefer Firestore plants when signed in & verified, else fallback to app gardenPlants
  const unifiedPlants = useMemo(() => {
    if (firestorePlants.length > 0) {
      return firestorePlants.map((fp) => ({
        id: fp.id || fp.name,
        name: fp.name,
        nickname: fp.nickname,
        scientificName: fp.scientificName,
        healthScore: fp.healthScore ?? null,
        mood: fp.mood || 'Unassessed',
        assessmentStatus: fp.assessmentStatus || (typeof fp.healthScore === 'number' ? 'assessed' : 'unassessed'),
        imageUrl: fp.imageUrl || matchGuideForPlant(fp.name, fp.scientificName)?.imageUrl || FALLBACK_PLANT_IMAGE,
        isCloudBacked: Boolean(fp.id)
      }));
    }
    return gardenPlants.map((gp) => ({
      id: gp.id,
      name: gp.name,
      nickname: gp.nickname,
      scientificName: gp.scientificName,
      healthScore: gp.healthScore ?? null,
      mood: gp.mood || 'Unassessed',
      assessmentStatus: gp.assessmentStatus || (typeof gp.healthScore === 'number' ? 'assessed' : 'unassessed'),
      imageUrl: gp.imageUrl || FALLBACK_PLANT_IMAGE,
      isCloudBacked: false
    }));
  }, [firestorePlants, gardenPlants]);

  useEffect(() => {
    if (!plannerPlantId && unifiedPlants.length > 0) {
      setPlannerPlantId(unifiedPlants[0].id);
    }
  }, [unifiedPlants, plannerPlantId]);

  // Escape closes modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedPlantModal) {
        setSelectedPlantModal(null);
        setShowAdvancedInModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPlantModal]);

  const searchResults = useMemo(() => searchPlantCareContent(searchQuery), [searchQuery]);

  const filteredPlantGuides = useMemo(() => {
    if (plantQuickFilter === 'beginner') {
      return PLANT_SPECIES_GUIDES.filter(
        (p) => p.difficulty === 'Beginner Friendly' || p.difficulty === 'Easy Care'
      );
    }
    if (plantQuickFilter === 'pet-safe') {
      return PLANT_SPECIES_GUIDES.filter((p) => p.toxicity.petSafe);
    }
    return PLANT_SPECIES_GUIDES;
  }, [plantQuickFilter]);

  const comparedPlants = useMemo(
    () => PLANT_SPECIES_GUIDES.filter((p) => compareIds.includes(p.id)),
    [compareIds]
  );

  const activeDiagnosticFlow = useMemo(
    () => TROUBLESHOOTING_FLOWS.find((f) => f.problemId === selectedProblemId) || TROUBLESHOOTING_FLOWS[0],
    [selectedProblemId]
  );

  const diagnosticResults = useMemo(
    () => evaluateTroubleshooting(activeDiagnosticFlow, diagnosticAnswers),
    [activeDiagnosticFlow, diagnosticAnswers]
  );

  const seasonalContext = useMemo(
    () =>
      calculateSeasonalAdvice(
        new Date(),
        37.7749,
        weatherContext?.temp,
        weatherContext?.humidity,
        weatherContext?.city
      ),
    [weatherContext]
  );

  const toggleComparePlant = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const handleAddPlantClick = async (plant: PlantSpeciesGuide) => {
    if (!onAddPlantToGarden) return;
    setAddingPlantId(plant.id);
    try {
      await onAddPlantToGarden(plant);
      setRecentlyAddedIds((prev) => (prev.includes(plant.id) ? prev : [...prev, plant.id]));
    } finally {
      setAddingPlantId(null);
    }
  };

  const handleCreateReminder = async (
    plantId: string,
    type: string,
    days: string,
    time: string = '09:00'
  ) => {
    if (!user || !isEmailVerified) {
      onOpenAuthModal?.();
      setPlannerStatus({
        type: 'error',
        message: 'Sign in with a verified account to save reminders to your cloud Garden.'
      });
      return;
    }
    if (!plantId) {
      setPlannerStatus({
        type: 'error',
        message: 'Add a plant to My Garden first to attach a reminder.'
      });
      return;
    }

    setIsSavingReminder(true);
    setPlannerStatus(null);
    try {
      await handleAddReminder(plantId, type, days, time);
      setPlannerStatus({
        type: 'success',
        message: `Saved ${type} reminder (due in ${days} days) to your Garden & Care Calendar.`
      });
    } catch (err: any) {
      setPlannerStatus({
        type: 'error',
        message: err?.message || 'Failed to save reminder.'
      });
    } finally {
      setIsSavingReminder(false);
    }
  };

  const handleApplyFertilizerSchedule = async (
    plantName: string,
    intervalDays: number,
    dosageText: string
  ) => {
    const matchedCloudPlant = unifiedPlants.find(
      (p) =>
        p.isCloudBacked &&
        ((p.nickname && p.nickname.toLowerCase() === plantName.toLowerCase()) ||
          p.name.toLowerCase() === plantName.toLowerCase())
    );
    const targetId = matchedCloudPlant?.id || unifiedPlants.find((p) => p.isCloudBacked)?.id;

    if (targetId && user && isEmailVerified) {
      await handleAddReminder(targetId, 'fertilize', String(intervalDays), '09:00');
      setPlannerStatus({
        type: 'success',
        message: `Fertilizer reminder scheduled every ${intervalDays} days (${dosageText}).`
      });
    } else {
      onOpenAuthModal?.();
    }
  };

  const PILLARS: { id: GuidePillar; label: string; icon: any; shortDesc: string }[] = [
    { id: 'my-care', label: 'My Plant Care', icon: Sprout, shortDesc: 'Your garden & next actions' },
    { id: 'explore', label: 'Explore Plants', icon: BookOpen, shortDesc: 'Species & comparisons' },
    { id: 'diagnose', label: 'Diagnose & Troubleshoot', icon: AlertTriangle, shortDesc: 'Guided symptom check' },
    { id: 'planner', label: 'Care Planner', icon: Calendar, shortDesc: 'Reminders & routines' },
    { id: 'tools', label: 'Fertilizer & Soil Tools', icon: FlaskConical, shortDesc: 'Label-based calculator' }
  ];

  return (
    <div className="w-full space-y-6 pb-12 text-[var(--text-primary)]">
      {/* HERO HEADER */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 md:p-7 shadow-[var(--shadow)] space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[var(--radius-pill)] bg-[var(--primary-soft)] border border-[var(--accent-strong)] text-[var(--primary)] text-[11px] font-bold uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5" />
              Folicue Decision & Action Center
            </div>
            <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">
              Plant Care Guide
            </h1>
            <p className="text-xs md:text-sm text-[#4F6358] max-w-2xl">
              Understand your plants. Know what to do next. Keep them healthy.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToCommunity && (
              <button
                type="button"
                onClick={onNavigateToCommunity}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[var(--primary)]" />
                Community Tips & Discussions
              </button>
            )}
            {onOpenChatWithTopic && (
              <button
                type="button"
                onClick={() => onOpenChatWithTopic('Help me decide the next care step for my indoor plants.')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold hover:opacity-95 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Ask Sage AI
              </button>
            )}
          </div>
        </div>

        {/* 5-Pillar Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Plant Care Guide sections"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-2 border-t border-[var(--border)]"
        >
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            const active = activePillar === pillar.id;
            return (
              <button
                key={pillar.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActivePillar(pillar.id)}
                className={`flex items-start gap-2.5 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)] shadow-sm'
                    : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#4F6358] hover:text-[var(--text-primary)] hover:border-[var(--accent-strong)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{pillar.label}</div>
                  <div className="text-[10px] opacity-80 truncate mt-0.5">{pillar.shortDesc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* PILLAR 1: MY PLANT CARE                                             */}
      {/* =================================================================== */}
      {activePillar === 'my-care' && (
        <section aria-label="My Plant Care" className="space-y-5">
          {/* Weather & Seasonal Context Banner (with explicit limitations) */}
          <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <CloudSun className="w-5 h-5 text-[var(--primary)] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-[var(--text-primary)]">
                  Seasonal & Local Context: {seasonalContext.seasonDisplayName} ({seasonalContext.subSeasonPhase})
                  {weatherContext ? ` • ${weatherContext.city}: ${weatherContext.temp}°C, ${weatherContext.humidity}% RH` : ''}
                </div>
                <p className="text-[#4F6358]">
                  {seasonalContext.foliageAdvice}{' '}
                  <span className="italic">
                    (Note: Outdoor city weather is only an environmental estimate; indoor heating, AC, and pot soil moisture govern actual watering.)
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActivePillar('planner')}
              className="px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold shrink-0 hover:border-[var(--primary)] cursor-pointer"
            >
              Open Care Planner
            </button>
          </div>

          {unifiedPlants.length === 0 ? (
            <EmptyState
              variant="dashed"
              icon={Sprout}
              badge="My Plant Care"
              title="No Plants in Your Garden Yet"
              description="Add a species from Explore Plants or scan a plant photo to get personalized moisture checks, reminders, and care logs."
              action={{
                label: 'Explore Plants',
                onClick: () => setActivePillar('explore'),
                icon: BookOpen
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {unifiedPlants.map((plant) => {
                const guide = matchGuideForPlant(plant.name, plant.scientificName);
                const plantRems = firestoreReminders[plant.id] || [];
                const plantLogs = firestoreCareLogs[plant.id] || [];
                const isUnassessed = plant.assessmentStatus === 'unassessed' || plant.healthScore === null;

                return (
                  <div
                    key={plant.id}
                    className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 space-y-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={plant.imageUrl}
                          alt={plant.name}
                          className="w-14 h-14 rounded-2xl object-cover border border-[var(--border)] shrink-0"
                        />
                        <div className="min-w-0">
                          <h3 className="text-base font-display font-bold truncate">
                            {plant.nickname || plant.name}
                          </h3>
                          <p className="text-xs italic text-[#4F6358] truncate">{plant.scientificName}</p>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {isUnassessed ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                                Unassessed (No health scan yet)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800">
                                Health Score: {plant.healthScore} • {plant.mood}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Moisture Check & Species Guidance */}
                    <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs space-y-1.5">
                      <div className="font-bold text-[var(--primary)] flex items-center gap-1.5">
                        <Droplets className="w-3.5 h-3.5" />
                        What to Check Before Watering
                      </div>
                      <p className="text-[#314239]">
                        {guide
                          ? guide.wateringGuidance.moistureCheck
                          : 'No species guide matched yet — check the top 2 inches of soil with your finger before watering.'}
                      </p>
                      {guide && (
                        <p className="text-[11px] text-[#4F6358]">
                          <strong>Estimated range:</strong> {guide.wateringGuidance.estimatedRange}
                        </p>
                      )}
                    </div>

                    {/* Active Reminders & Recent Logs */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
                        <div className="font-bold text-[var(--text-primary)] mb-1">
                          Reminders ({plantRems.length})
                        </div>
                        {plantRems.length === 0 ? (
                          <span className="text-[11px] text-[#4F6358]">None scheduled</span>
                        ) : (
                          plantRems.slice(0, 2).map((r) => (
                            <div key={r.id} className="flex items-center justify-between gap-1 text-[11px] py-0.5">
                              <span className="capitalize truncate">{r.type}</span>
                              <button
                                type="button"
                                onClick={() => r.id && handleCompleteReminder(r.id, plant.id, r.type)}
                                className="text-[var(--primary)] font-bold hover:underline cursor-pointer"
                              >
                                Done
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
                        <div className="font-bold text-[var(--text-primary)] mb-1">
                          Recent Care ({plantLogs.length})
                        </div>
                        {plantLogs.length === 0 ? (
                          <span className="text-[11px] text-[#4F6358]">No care logged yet</span>
                        ) : (
                          <div className="text-[11px] text-[#4F6358] capitalize">
                            Last: {plantLogs[0].type}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {plant.isCloudBacked && (
                        <button
                          type="button"
                          onClick={() => handleManualLog(plant.id, 'water')}
                          className="px-3 py-1.5 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-bold hover:opacity-90 cursor-pointer"
                        >
                          Log Watered
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPlannerPlantId(plant.id);
                          setActivePillar('planner');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] cursor-pointer"
                      >
                        Create Reminder
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePillar('diagnose')}
                        className="px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] cursor-pointer"
                      >
                        Diagnose
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* PILLAR 2: EXPLORE PLANTS                                            */}
      {/* =================================================================== */}
      {activePillar === 'explore' && (
        <section aria-label="Explore Plants" className="space-y-5">
          {/* Search & Filters */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-4 md:p-5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4F6358] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search common name, scientific name, synonym (e.g. Sansevieria), or symptom (e.g. yellow leaves)..."
                aria-label="Search plant care guides"
                className="w-full bg-[var(--surface-muted)] border border-[var(--border)] focus:border-[var(--primary)] rounded-xl pl-10 pr-9 py-2.5 text-sm outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4F6358] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All Species (${PLANT_SPECIES_GUIDES.length})` },
                    { id: 'beginner', label: 'Beginner & Easy Care' },
                    { id: 'pet-safe', label: 'Non-Toxic Listed (ASPCA)' }
                  ] as { id: PlantQuickFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPlantQuickFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      plantQuickFilter === f.id
                        ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                        : 'bg-[var(--surface-muted)] text-[#4F6358] border-[var(--border)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[#4F6358]">
                Reference Library • External Sources Cited
              </span>
            </div>

            {/* Search Results */}
            {searchQuery.trim() && (
              <div className="pt-2 border-t border-[var(--border)] space-y-2">
                <div className="text-xs font-bold text-[#4F6358]">
                  Search Matches ({searchResults.length})
                </div>
                {searchResults.length === 0 ? (
                  <p className="text-xs text-[#4F6358]">No matching guides found for "{searchQuery}".</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {searchResults.map((res) => (
                      <button
                        key={`${res.type}-${res.id}`}
                        type="button"
                        onClick={() => {
                          if (res.type === 'plant') {
                            setSelectedPlantModal(res.data as PlantSpeciesGuide);
                          } else if (res.type === 'problem') {
                            setSelectedProblemId(res.id);
                            setActivePillar('diagnose');
                          } else {
                            setOpenTopicId(res.id);
                            setActivePillar('planner');
                          }
                        }}
                        className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] text-left flex items-start justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{res.title}</div>
                          <div className="text-[11px] text-[#4F6358] truncate">{res.subtitle}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] text-[10px] font-bold shrink-0">
                          {res.badge}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Side-by-Side Comparison Panel */}
          {comparedPlants.length > 0 && (
            <div className="bg-[var(--surface)] border border-[var(--primary)]/40 rounded-[var(--radius-card)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-1.5">
                  <Scale className="w-4 h-4" />
                  Compare Species ({comparedPlants.length}/2)
                </span>
                <button
                  type="button"
                  onClick={() => setCompareIds([])}
                  className="text-xs font-bold text-[#4F6358] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {comparedPlants.map((cp) => (
                  <div key={cp.id} className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{cp.commonName}</div>
                    <div><strong>Light:</strong> {cp.quickSpecs.light}</div>
                    <div><strong>Moisture check:</strong> {cp.wateringGuidance.moistureCheck}</div>
                    <div><strong>Soil:</strong> {cp.quickSpecs.soil}</div>
                    <div><strong>Cats / Dogs:</strong> {cp.toxicity.catToxicity} / {cp.toxicity.dogToxicity}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Species Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPlantGuides.map((plant) => {
              const isAdded = recentlyAddedIds.includes(plant.id);
              const isComparing = compareIds.includes(plant.id);
              return (
                <div
                  key={plant.id}
                  className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden flex flex-col shadow-sm"
                >
                  <div className="relative h-44 bg-[var(--surface-muted)]">
                    <img
                      src={plant.imageUrl}
                      alt={plant.commonName}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-[var(--text-primary)] text-[10px] font-bold">
                      {plant.difficulty}
                    </span>
                    <span
                      className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        plant.toxicity.petSafe
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-rose-100 text-rose-900'
                      }`}
                    >
                      {plant.toxicity.petSafe ? 'Non-Toxic Listed' : 'Toxic to Pets'}
                    </span>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h3 className="text-base font-display font-bold">{plant.commonName}</h3>
                      <p className="text-xs italic text-[#4F6358]">{plant.scientificName}</p>
                      <p className="text-xs text-[#314239] line-clamp-2">{plant.summary}</p>
                      <div className="text-[11px] text-[#4F6358] pt-1">
                        <strong>Water check:</strong> {plant.quickSpecs.water}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedPlantModal(plant)}
                          className="flex-1 px-3 py-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] cursor-pointer"
                        >
                          Care Guide
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleComparePlant(plant.id)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                            isComparing
                              ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)]'
                              : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#4F6358]'
                          }`}
                        >
                          {isComparing ? 'Comparing' : 'Compare'}
                        </button>
                      </div>

                      {onAddPlantToGarden && (
                        <button
                          type="button"
                          disabled={addingPlantId === plant.id}
                          onClick={() => handleAddPlantClick(plant)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                        >
                          {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          {addingPlantId === plant.id
                            ? 'Saving to Garden...'
                            : isAdded
                            ? 'Added (Unassessed)'
                            : 'Add to My Garden'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* PILLAR 3: DIAGNOSE & TROUBLESHOOT                                   */}
      {/* =================================================================== */}
      {activePillar === 'diagnose' && (
        <section aria-label="Diagnose and Troubleshoot" className="space-y-5">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 md:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="text-xl font-display font-bold">Guided Symptom Diagnosis</h2>
                <p className="text-xs text-[#4F6358]">
                  Select a symptom and answer quick observations to see plausible causes and the least-risky next step.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {onNavigateToDiagnosis && (
                  <button
                    type="button"
                    onClick={onNavigateToDiagnosis}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[var(--primary)]" />
                    Upload Photo Scan
                  </button>
                )}
              </div>
            </div>

            {/* Symptom Selector */}
            <div className="flex flex-wrap gap-2">
              {TROUBLESHOOTING_FLOWS.map((flow) => (
                <button
                  key={flow.problemId}
                  type="button"
                  onClick={() => {
                    setSelectedProblemId(flow.problemId);
                    setDiagnosticAnswers({});
                  }}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    selectedProblemId === flow.problemId
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#4F6358] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {flow.title.replace(' Diagnostic Guide', '')}
                </button>
              ))}
            </div>

            {/* Questions */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 space-y-4">
                <p className="text-xs text-[#4F6358]">{activeDiagnosticFlow.intro}</p>
                {activeDiagnosticFlow.questions.map((q, idx) => (
                  <div key={q.id} className="p-3.5 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-2">
                    <div className="text-xs font-bold">
                      {idx + 1}. {q.prompt}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {q.options.map((opt) => {
                        const selected = diagnosticAnswers[q.id] === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setDiagnosticAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                            }
                            className={`px-3 py-2 rounded-xl border text-xs text-left font-medium cursor-pointer ${
                              selected
                                ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)] font-bold'
                                : 'bg-[var(--surface)] border-[var(--border)] text-[#314239]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Ranked Plausible Diagnoses */}
              <div className="lg:col-span-6 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#4F6358]">
                  Plausible Causes & Least-Risky Next Steps
                </div>
                {diagnosticResults.map((diag) => (
                  <div
                    key={diag.id}
                    className="p-4 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">{diag.title}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] text-[10px] font-bold">
                        {diag.likelihood}
                      </span>
                    </div>
                    <p className="text-xs text-[#314239]">
                      <strong>Why plausible:</strong> {diag.whyPlausible}
                    </p>
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                      <strong>Least-risky next step:</strong> {diag.leastRiskyNextStep}
                    </div>
                    <div className="text-[11px] text-rose-800">
                      <strong>Avoid:</strong> {diag.avoidDoing}
                    </div>
                    {diag.escalateToPhotoOrSage && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {onNavigateToDiagnosis && (
                          <button
                            type="button"
                            onClick={onNavigateToDiagnosis}
                            className="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] font-bold cursor-pointer"
                          >
                            Scan Photo in Plant Analysis
                          </button>
                        )}
                        {onOpenChatWithTopic && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenChatWithTopic(
                                `My plant is showing ${activeDiagnosticFlow.title}. Possible cause: ${diag.title}. What should I observe next?`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-[var(--primary)] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Ask Sage About This
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Reference Problem Guides with Sources */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 space-y-3">
            <h3 className="text-sm font-bold">Problem Reference Library</h3>
            {PLANT_PROBLEM_GUIDES.map((prob) => {
              const isOpen = openProblemRefId === prob.id;
              return (
                <div key={prob.id} className="border border-[var(--border)] rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenProblemRefId(isOpen ? null : prob.id)}
                    className="w-full p-3.5 bg-[var(--surface-muted)] flex items-center justify-between text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold">{prob.symptom}</div>
                      <div className="text-[11px] text-[#4F6358]">{prob.shortDescription}</div>
                    </div>
                    {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  {isOpen && (
                    <div className="p-4 text-xs space-y-2 bg-[var(--surface)]">
                      <p>{prob.whatItMeans}</p>
                      <div className="text-[11px] text-[#4F6358] flex items-center gap-1.5 pt-1">
                        <span>Source: {prob.editorialMeta.sourceTitle}</span>
                        <a
                          href={prob.editorialMeta.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[var(--primary)] underline inline-flex items-center gap-0.5"
                        >
                          View <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* PILLAR 4: CARE PLANNER                                              */}
      {/* =================================================================== */}
      {activePillar === 'planner' && (
        <section aria-label="Care Planner" className="space-y-5">
          {/* Create Real Firestore Reminder */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 md:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-display font-bold">Create a Real Garden Care Reminder</h2>
                <p className="text-xs text-[#4F6358]">
                  Saves directly to your Firestore Garden reminders and syncs with Care Calendar.
                </p>
              </div>
              {onNavigateToCalendar && (
                <button
                  type="button"
                  onClick={onNavigateToCalendar}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold cursor-pointer"
                >
                  Open Care Calendar <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-bold text-[#4F6358] block mb-1">Saved Plant</label>
                <select
                  value={plannerPlantId}
                  onChange={(e) => setPlannerPlantId(e.target.value)}
                  aria-label="Select saved plant for reminder"
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-bold"
                >
                  {unifiedPlants.length === 0 ? (
                    <option value="">No plants in garden</option>
                  ) : (
                    unifiedPlants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nickname || p.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#4F6358] block mb-1">Care Action</label>
                <select
                  value={plannerCareType}
                  onChange={(e) => setPlannerCareType(e.target.value as any)}
                  aria-label="Care action type"
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-bold"
                >
                  <option value="water">Soil Check / Watering</option>
                  <option value="fertilize">Fertilizing</option>
                  <option value="prune">Pruning / Leaf Cleaning</option>
                  <option value="mist">Humidity / Misting</option>
                  <option value="repot">Repotting Check</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#4F6358] block mb-1">Remind In (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={plannerDays}
                  onChange={(e) => setPlannerDays(e.target.value)}
                  aria-label="Remind in days"
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#4F6358] block mb-1">Time</label>
                <input
                  type="time"
                  value={plannerTime}
                  onChange={(e) => setPlannerTime(e.target.value)}
                  aria-label="Reminder time"
                  className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isSavingReminder}
                onClick={() => handleCreateReminder(plannerPlantId, plannerCareType, plannerDays, plannerTime)}
                className="px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {isSavingReminder ? 'Saving Reminder...' : 'Save Care Reminder'}
              </button>
              {onNavigateToGarden && (
                <button
                  type="button"
                  onClick={onNavigateToGarden}
                  className="px-3.5 py-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold cursor-pointer"
                >
                  View My Garden
                </button>
              )}
            </div>

            {plannerStatus && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  plannerStatus.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {plannerStatus.message}
              </div>
            )}
          </div>

          {/* Core Care Topics */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 space-y-3">
            <h3 className="text-base font-display font-bold">Core Care Guides (Watering, Light, Soil, Repotting, Pruning, Nutrition)</h3>
            {CARE_TOPIC_GUIDES.map((topic) => {
              const isOpen = openTopicId === topic.id;
              return (
                <div key={topic.id} className="border border-[var(--border)] rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenTopicId(isOpen ? null : topic.id)}
                    className="w-full p-3.5 bg-[var(--surface-muted)] flex items-center justify-between text-left cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold">{topic.title}</div>
                      <div className="text-[11px] text-[#4F6358]">{topic.goldenRule}</div>
                    </div>
                    {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  {isOpen && (
                    <div className="p-4 text-xs space-y-2.5 bg-[var(--surface)]">
                      <p className="text-[#314239]">{topic.summary}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {topic.actionSteps.map((st, idx) => (
                          <div key={idx} className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
                            <div className="font-bold">{st.title}</div>
                            <p className="text-[#4F6358] mt-0.5">{st.description}</p>
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-[#4F6358] flex items-center gap-1.5">
                        <span>Source: {topic.editorialMeta.sourceTitle}</span>
                        <a
                          href={topic.editorialMeta.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[var(--primary)] underline inline-flex items-center gap-0.5"
                        >
                          Reference <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* PILLAR 5: FERTILIZER & SOIL TOOLS                                   */}
      {/* =================================================================== */}
      {activePillar === 'tools' && (
        <section aria-label="Fertilizer and Soil Tools">
          <FertilizerCalculator
            gardenPlants={gardenPlants}
            onApplySchedule={handleApplyFertilizerSchedule}
            onNavigateToCalendar={onNavigateToCalendar}
          />
        </section>
      )}

      {/* =================================================================== */}
      {/* PLANT DETAIL MODAL                                                  */}
      {/* =================================================================== */}
      {selectedPlantModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedPlantModal.commonName}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setSelectedPlantModal(null);
            setShowAdvancedInModal(false);
          }}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-display font-bold">{selectedPlantModal.commonName}</h2>
                <p className="text-xs italic text-[#4F6358]">
                  {selectedPlantModal.scientificName} • {selectedPlantModal.family}
                </p>
                {selectedPlantModal.synonyms.length > 0 && (
                  <p className="text-[11px] text-[#4F6358] mt-0.5">
                    Also known as: {selectedPlantModal.synonyms.join(', ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close plant guide"
                onClick={() => {
                  setSelectedPlantModal(null);
                  setShowAdvancedInModal(false);
                }}
                className="p-2 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--border)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Watering Guidance (Range + Moisture Check + Exceptions) */}
            <div className="p-4 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-2 text-xs">
              <div className="font-bold text-[var(--primary)] flex items-center gap-1.5">
                <Droplets className="w-4 h-4" />
                Watering & Soil Moisture Check
              </div>
              <p><strong>Estimated range:</strong> {selectedPlantModal.wateringGuidance.estimatedRange}</p>
              <p><strong>How to check:</strong> {selectedPlantModal.wateringGuidance.moistureCheck}</p>
              <div>
                <strong>Exceptions & conditions:</strong>
                <ul className="list-disc pl-5 mt-1 space-y-0.5 text-[#4F6358]">
                  {selectedPlantModal.wateringGuidance.exceptions.map((ex, i) => (
                    <li key={i}>{ex}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Nuanced Pet Safety */}
            <div
              className={`p-4 rounded-2xl border text-xs space-y-1.5 ${
                selectedPlantModal.toxicity.petSafe
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                Pet & Household Safety
              </div>
              <p>
                <strong>Cats:</strong> {selectedPlantModal.toxicity.catToxicity.replace(/_/g, ' ')} •{' '}
                <strong>Dogs:</strong> {selectedPlantModal.toxicity.dogToxicity.replace(/_/g, ' ')}
              </p>
              <p>{selectedPlantModal.toxicity.details}</p>
              <p className="text-[11px] opacity-80">{selectedPlantModal.toxicity.disclaimer}</p>
              <a
                href={selectedPlantModal.toxicity.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold underline"
              >
                {selectedPlantModal.toxicity.sourceTitle} <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Editorial Source Attribution (No unverified "Verified" claim) */}
            <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] text-[#4F6358] flex flex-wrap items-center justify-between gap-2">
              <span>
                Status: <strong>{selectedPlantModal.editorialMeta.reviewStatus.replace('_', ' ')}</strong> • v
                {selectedPlantModal.editorialMeta.contentVersion} • Reviewed{' '}
                {selectedPlantModal.editorialMeta.lastReviewed}
              </span>
              <a
                href={selectedPlantModal.editorialMeta.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[var(--primary)] font-bold underline inline-flex items-center gap-1"
              >
                {selectedPlantModal.editorialMeta.sourceTitle} <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Advanced Botanical Details */}
            <button
              type="button"
              onClick={() => setShowAdvancedInModal((v) => !v)}
              className="text-xs font-bold text-[var(--primary)] underline cursor-pointer"
            >
              {showAdvancedInModal ? 'Hide Botanical Details' : 'Show Botanical & Propagation Details'}
            </button>

            {showAdvancedInModal && (
              <div className="p-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs space-y-1">
                <div><strong>Native Habitat:</strong> {selectedPlantModal.nativeHabitat}</div>
                <div><strong>Growth Habit:</strong> {selectedPlantModal.advancedDetails.growthHabit}</div>
                <div><strong>Propagation:</strong> {selectedPlantModal.advancedDetails.propagationMethod}</div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border)]">
              {onAddPlantToGarden && (
                <button
                  type="button"
                  onClick={() => handleAddPlantClick(selectedPlantModal)}
                  className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
                >
                  Add to My Garden (Unassessed)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedPlantModal(null);
                  setActivePillar('diagnose');
                }}
                className="px-4 py-2 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-bold cursor-pointer"
              >
                Troubleshoot Symptoms
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
