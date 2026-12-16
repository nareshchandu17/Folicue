import React, { useState, useMemo } from 'react';
import {
  SavedPlant,
  PlantReminder
} from '../services/firebase';
import {
  Sprout,
  ArrowDownAz,
  LayoutGrid,
  Compass,
  Search,
  X,
  Plus,
  AlertCircle,
  Check,
  BellRing,
  HeartHandshake,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { WeatherWidget } from './WeatherWidget';
import { GardenStats } from './subcomponents/GardenStats';
import { EmptyGarden } from './subcomponents/EmptyGarden';
import { PlantCard } from './subcomponents/PlantCard';
import { GardenSpatialGrid } from './subcomponents/GardenSpatialGrid';
import { useGarden } from '../hooks/useGarden';
import { useAuth } from '../hooks/useAuth';
import { EmailVerificationGate } from './EmailVerificationGate';
import { DashboardPlant } from '../types/botanical';

type SortOption = 'date' | 'name' | 'health-asc' | 'scientific';
type GardenViewMode = 'cards' | 'spatial-grid';
type GardenStatusFilter = 'all' | 'attention' | 'thriving' | 'reminders';

interface MyGardenProps {
  appPlants?: DashboardPlant[];
  onWaterPlant?: (plantId: string) => void;
  onSelectPlant?: (plant: any) => void;
  onOpenAuthModal?: () => void;
  onNavigateToTab?: (tab: string) => void;
  selectedCity?: string;
  weatherTemp?: number;
  weatherHumidity?: number;
}

export const MyGarden: React.FC<MyGardenProps> = ({
  appPlants = [],
  onWaterPlant,
  onSelectPlant,
  onOpenAuthModal,
  onNavigateToTab,
  selectedCity,
  weatherTemp,
  weatherHumidity
}) => {
  const { user, isEmailVerified } = useAuth();
  const {
    plants,
    reminders,
    careLogs,
    healthHistory,
    loading,
    activeTabs,
    handleAddReminder,
    handleCompleteReminder,
    handleManualLog,
    handlePulseCheck,
    handleUpdateNickname,
    handleRemovePlant,
    handleTabChange,
    refreshGarden
  } = useGarden();

  const [viewMode, setViewMode] = useState<GardenViewMode>('cards');
  const [sortBy, setSortBy] = useState<SortOption>('date');
  const [statusFilter, setStatusFilter] = useState<GardenStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [plantToDelete, setPlantToDelete] = useState<SavedPlant | null>(null);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 2800);
  };

  // Enrich cloud plants with imageUrl/care specs from appPlants if missing, or fall back to appPlants
  const displayPlants: SavedPlant[] = useMemo(() => {
    if (plants.length > 0) {
      return plants.map((p) => {
        if (p.imageUrl && p.predictedNeeds) return p;
        const match = appPlants.find(
          (ap) =>
            ap.name.toLowerCase() === p.name.toLowerCase() ||
            ap.scientificName.toLowerCase() === p.scientificName.toLowerCase()
        );
        return {
          ...p,
          imageUrl: p.imageUrl || match?.imageUrl,
          predictedNeeds:
            p.predictedNeeds ||
            (match?.careEssentials
              ? {
                  watering: match.careEssentials.water,
                  light: match.careEssentials.light,
                  fertilizing: 'Every 2–4 weeks'
                }
              : undefined)
        };
      });
    }

    if (user && isEmailVerified) {
      return [];
    }

    if (appPlants.length > 0) {
      return appPlants.map((ap) => ({
        id: ap.id,
        userId: user?.uid || 'local',
        name: ap.name,
        scientificName: ap.scientificName,
        nickname: ap.nickname,
        healthScore: ap.healthScore,
        mood: ap.mood,
        imageUrl: ap.imageUrl,
        predictedNeeds: ap.careEssentials
          ? {
              watering: ap.careEssentials.water,
              light: ap.careEssentials.light,
              fertilizing: 'Every 2–4 weeks'
            }
          : undefined,
        createdAt: null
      }));
    }
    return [];
  }, [plants, appPlants, user, isEmailVerified]);

  // Helper: check if plant needs attention (health <= 75 or has overdue reminder)
  const plantNeedsAttention = (plant: SavedPlant) => {
    const lowHealth = (plant.healthScore ?? 100) <= 75;
    const plantRems = reminders[plant.id!] || [];
    const hasOverdue = plantRems.some((r) =>
      r.dueDate?.toDate ? r.dueDate.toDate() < new Date() : false
    );
    return lowHealth || hasOverdue;
  };

  // Counts for status filter chips
  const filterCounts = useMemo(() => {
    let attention = 0;
    let thriving = 0;
    let withReminders = 0;
    for (const p of displayPlants) {
      if (plantNeedsAttention(p)) attention++;
      if ((p.healthScore ?? 85) > 75) thriving++;
      if ((reminders[p.id!] || []).length > 0) withReminders++;
    }
    return { all: displayPlants.length, attention, thriving, reminders: withReminders };
  }, [displayPlants, reminders]);

  // Urgent / overdue reminders list for the Care Due Spotlight
  const overdueReminders = useMemo(() => {
    const list: { reminder: PlantReminder; plant: SavedPlant }[] = [];
    for (const p of displayPlants) {
      const rems = reminders[p.id!] || [];
      for (const rem of rems) {
        if (rem.dueDate?.toDate && rem.dueDate.toDate() <= new Date()) {
          list.push({ reminder: rem, plant: p });
        }
      }
    }
    return list;
  }, [displayPlants, reminders]);

  const sortedAndFilteredPlants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = displayPlants.filter((p) => {
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.nickname && p.nickname.toLowerCase().includes(q)) ||
        p.scientificName.toLowerCase().includes(q);

      if (!matchesQuery) return false;
      if (statusFilter === 'attention') return plantNeedsAttention(p);
      if (statusFilter === 'thriving') return (p.healthScore ?? 85) > 75;
      if (statusFilter === 'reminders') return (reminders[p.id!] || []).length > 0;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') {
        return (a.nickname || a.name).localeCompare(b.nickname || b.name);
      }
      if (sortBy === 'health-asc') {
        return (a.healthScore ?? 100) - (b.healthScore ?? 100);
      }
      if (sortBy === 'scientific') {
        return a.scientificName.localeCompare(b.scientificName);
      }
      if (sortBy === 'date') {
        const dateA = a.createdAt?.toDate?.()?.getTime() || 0;
        const dateB = b.createdAt?.toDate?.()?.getTime() || 0;
        return dateB - dateA;
      }
      return 0;
    });
  }, [displayPlants, sortBy, searchQuery, statusFilter, reminders]);

  const gardenStats = useMemo(() => {
    if (displayPlants.length === 0) return null;
    const avgHealth = Math.round(
      displayPlants.reduce((acc, p) => acc + (p.healthScore || 0), 0) / displayPlants.length
    );
    const mostCommonMood = displayPlants.reduce((acc, p) => {
      const mood = p.mood || 'Vibrant';
      acc[mood] = (acc[mood] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const moodEntries = Object.entries(mostCommonMood).sort((a, b) => Number(b[1]) - Number(a[1]));

    return {
      avgHealth,
      mood: moodEntries[0][0]
    };
  }, [displayPlants]);

  const pendingTasksCount = useMemo(() => {
    return (Object.values(reminders) as PlantReminder[][]).reduce(
      (sum, list) => sum + (list?.length || 0),
      0
    );
  }, [reminders]);

  const handleQuickLogWithToast = async (plantId: string, type: string) => {
    try {
      if (user && plants.length > 0) {
        await handleManualLog(plantId, type);
      } else if (type === 'water' && onWaterPlant) {
        onWaterPlant(plantId);
      }
      if (type === 'water' && user && onWaterPlant) {
        onWaterPlant(plantId);
      }
      const label = type === 'water' ? 'Watering' : type === 'fertilize' ? 'Fertilizing' : 'Pruning';
      showToast(`${label} logged successfully`);
    } catch (err: any) {
      console.warn('Could not log care:', err);
      if (!user && onOpenAuthModal) {
        onOpenAuthModal();
      } else {
        showToast(err?.message || 'Unable to log care right now');
      }
    }
  };

  if (!user && appPlants.length === 0) {
    return (
      <div className="max-w-5xl mx-auto pb-12 px-4 md:px-0 space-y-6">
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-component)] p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shadow-[var(--shadow)]">
          <div className="flex items-center gap-2.5 text-[#1B4332] font-medium">
            <Sprout className="w-4 h-4 text-[#1B4332] shrink-0" />
            <span>Have an existing botanical account? Sign in to restore your cloud-synchronized garden.</span>
          </div>
          {onOpenAuthModal && (
            <button
              onClick={onOpenAuthModal}
              className="px-4 py-1.5 rounded-[var(--radius-pill)] bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold cursor-pointer shrink-0 transition-colors"
            >
              Sign In
            </button>
          )}
        </div>

        <EmptyGarden onNavigateToTab={onNavigateToTab} />
      </div>
    );
  }

  if (user && !isEmailVerified) {
    return <EmailVerificationGate featureName="My Garden" onVerified={refreshGarden} />;
  }

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading your garden"
        className="max-w-5xl mx-auto pb-12 px-2 sm:px-4 md:px-0 space-y-6 animate-pulse"
      >
        {/* Header Skeleton */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-4 md:p-5 shadow-[var(--shadow)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]" />
            <div className="space-y-2">
              <div className="h-5 w-48 rounded-lg bg-[var(--surface-muted)]" />
              <div className="h-3 w-36 rounded-md bg-[var(--surface-muted)]" />
            </div>
          </div>
          <div className="h-10 w-64 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]" />
        </div>

        {/* Stats Row Skeleton */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`${i === 2 ? 'hidden md:flex' : 'flex'} bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-[var(--shadow)] flex-col items-center justify-center gap-2.5`}
            >
              <div className="h-2.5 w-20 rounded bg-[var(--surface-muted)]" />
              <div className="h-8 w-24 rounded-lg bg-[var(--surface-muted)]" />
              <div className="h-2 w-28 rounded bg-[var(--surface-muted)]" />
            </div>
          ))}
        </div>

        {/* Filter & Search Toolbar Skeleton */}
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-4 space-y-3 shadow-[var(--shadow)]">
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-7 w-28 rounded-[var(--radius-pill)] bg-[var(--surface-muted)]" />
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="h-9 flex-1 rounded-xl bg-[var(--surface-muted)]" />
            <div className="h-9 w-36 rounded-xl bg-[var(--surface-muted)]" />
            <div className="h-9 w-28 rounded-xl bg-[var(--surface-muted)]" />
          </div>
        </div>

        {/* Plant Cards Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 space-y-4 shadow-[var(--shadow)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 flex-1">
                  <div className="w-16 h-16 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] shrink-0" />
                  <div className="space-y-2 flex-1 pt-0.5">
                    <div className="h-5 w-36 rounded-lg bg-[var(--surface-muted)]" />
                    <div className="h-3 w-28 rounded bg-[var(--surface-muted)]" />
                    <div className="flex gap-1.5 pt-1">
                      <div className="h-5 w-16 rounded-full bg-[var(--surface-muted)]" />
                      <div className="h-5 w-20 rounded-full bg-[var(--surface-muted)]" />
                    </div>
                  </div>
                </div>
                <div className="w-12 h-12 rounded-full bg-[var(--surface-muted)] shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="h-8 rounded-xl bg-[var(--surface-muted)]" />
                <div className="h-8 rounded-xl bg-[var(--surface-muted)]" />
              </div>

              <div className="h-9 border-b border-[var(--border)] flex gap-4">
                <div className="h-4 flex-1 rounded bg-[var(--surface-muted)]" />
                <div className="h-4 flex-1 rounded bg-[var(--surface-muted)]" />
                <div className="h-4 flex-1 rounded bg-[var(--surface-muted)]" />
              </div>

              <div className="space-y-2 pt-1">
                <div className="h-12 rounded-2xl bg-[var(--surface-muted)]" />
                <div className="h-4 w-28 rounded bg-[var(--surface-muted)]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto pb-12 px-2 sm:px-4 md:px-0 space-y-6 text-[#202B26]">
      {/* Action Toast */}
      <AnimatePresence>
        {actionToast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-20 right-6 z-50 bg-[var(--surface)] border border-[var(--accent-strong)] text-[#202B26] px-4 py-2.5 rounded-2xl shadow-[var(--shadow)] flex items-center gap-2.5 text-xs font-bold"
          >
            <div className="w-6 h-6 rounded-full bg-[var(--success-bg)] text-[#1B4332] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5" />
            </div>
            <span>{actionToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Plant Confirmation Modal */}
      <AnimatePresence>
        {plantToDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPlantToDelete(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-plant-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3
                    id="delete-plant-modal-title"
                    style={{ color: '#202B26' }}
                    className="text-base font-display font-bold text-[#202B26]"
                  >
                    Delete Plant?
                  </h3>
                  <p className="text-xs text-[#4D5E54] leading-relaxed">
                    Are you sure you want to delete{' '}
                    <span className="font-bold text-[#202B26]">
                      {plantToDelete.nickname || plantToDelete.name}
                    </span>
                    ? This will permanently remove it from your garden database.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPlantToDelete(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--surface-muted)] hover:bg-[#EBF5EE] text-[#4D5E54] text-xs font-bold border border-[var(--border)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!plantToDelete?.id) return;
                    const targetId = plantToDelete.id;
                    const targetName = plantToDelete.nickname || plantToDelete.name;
                    setPlantToDelete(null);
                    handleRemovePlant(targetId);
                    showToast(`${targetName} deleted from your garden`);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Confirm</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top View Mode Switcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-4 md:p-5 shadow-[var(--shadow)]">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#EBF5EE] text-[#1B4332] border border-[#D4E8DA]">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg md:text-xl font-display font-bold text-[#202B26] tracking-wide">
              My Botanical Sanctuary
            </h2>
            <p className="text-xs text-[#4D5E54]">
              {displayPlants.length > 0
                ? `${displayPlants.length} saved plant${displayPlants.length !== 1 ? 's' : ''} in your collection`
                : 'Interactive Garden & Spatial Layout Planner'}
            </p>
          </div>
        </div>

        {/* View Mode Tabs */}
        <div
          role="tablist"
          aria-label="Garden View Mode"
          className="inline-flex p-1 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] self-start sm:self-auto"
        >
          <button
            role="tab"
            aria-selected={viewMode === 'cards'}
            onClick={() => setViewMode('cards')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              viewMode === 'cards'
                ? 'bg-[var(--primary)] text-[var(--surface)] shadow-sm'
                : 'text-[#4D5E54] hover:text-[#202B26]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Card List</span>
          </button>

          <button
            role="tab"
            aria-selected={viewMode === 'spatial-grid'}
            onClick={() => setViewMode('spatial-grid')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              viewMode === 'spatial-grid'
                ? 'bg-[var(--primary)] text-[var(--surface)] shadow-sm'
                : 'text-[#4D5E54] hover:text-[#202B26]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Room & Garden Layout</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: SPATIAL ROOM & GARDEN DRAG-AND-DROP GRID */}
      {viewMode === 'spatial-grid' && (
        <motion.div
          key="spatial-grid-view"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className="space-y-6"
        >
          <GardenSpatialGrid userPlants={plants} appPlants={appPlants} onWaterPlant={onWaterPlant} />
        </motion.div>
      )}

      {/* VIEW 2: STANDARD CARD LIST VIEW */}
      {viewMode === 'cards' && (
        <motion.div
          key="cards-view"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className="space-y-6"
        >
          {displayPlants.length === 0 ? (
            <div className="space-y-6">
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left shadow-[var(--shadow)]">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--radius-pill)] bg-[#EBF5EE] border border-[#D4E8DA] text-[#1B4332] text-[11px] font-bold">
                    <Compass className="w-3 h-3" />
                    Spatial Simulator Ready
                  </div>
                  <h4 className="text-sm font-bold text-[#202B26]">
                    Want to design your physical room layout?
                  </h4>
                  <p className="text-xs text-[#4D5E54]">
                    Use our drag-and-drop spatial grid to position houseplants around south windows, desks, and patios.
                  </p>
                </div>
                <button
                  onClick={() => setViewMode('spatial-grid')}
                  className="px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer shrink-0"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Launch Room Grid</span>
                </button>
              </div>

              <EmptyGarden onNavigateToTab={onNavigateToTab} />
            </div>
          ) : (
            <>
              <GardenStats stats={gardenStats} count={displayPlants.length} pendingTasksCount={pendingTasksCount} />

              {/* Overdue / Due Care Spotlight */}
              {overdueReminders.length > 0 && (
                <div className="bg-[var(--warning-bg)] border border-amber-200 rounded-[var(--radius-card)] p-4 md:p-5 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-xs md:text-sm">
                      <BellRing className="w-4 h-4 text-amber-700" />
                      <span>Care Due Now ({overdueReminders.length})</span>
                    </div>
                    <span className="text-[11px] text-amber-800 font-medium">
                      Tap Done to log care and schedule next cycle
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {overdueReminders.slice(0, 3).map(({ reminder, plant }) => (
                      <div
                        key={reminder.id}
                        className="bg-[var(--surface)] border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#202B26] truncate">
                            {plant.nickname || plant.name}
                          </p>
                          <p className="text-[11px] text-amber-800 capitalize font-medium">
                            {reminder.type} due
                          </p>
                        </div>
                        <button
                          onClick={async () => {
                            await handleCompleteReminder(reminder.id!, plant.id!, reminder.type);
                            showToast(`Completed ${reminder.type} for ${plant.nickname || plant.name}`);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Check className="w-3 h-3" />
                          <span>Done</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <WeatherWidget
                  plantName="your garden"
                  selectedCity={selectedCity}
                  weatherTemp={weatherTemp}
                  weatherHumidity={weatherHumidity}
                />
              </motion.div>

              {/* Status Filter Chips + Search & Sort Toolbar */}
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-4 space-y-3 shadow-[var(--shadow)]">
                {/* Status Filter Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: `All Plants (${filterCounts.all})`, icon: Sprout },
                    { id: 'attention', label: `Needs Attention (${filterCounts.attention})`, icon: AlertCircle },
                    { id: 'thriving', label: `Thriving (${filterCounts.thriving})`, icon: HeartHandshake },
                    { id: 'reminders', label: `Has Reminders (${filterCounts.reminders})`, icon: BellRing }
                  ].map((chip) => {
                    const Icon = chip.icon;
                    const isActive = statusFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        onClick={() => setStatusFilter(chip.id as GardenStatusFilter)}
                        className={`px-3 py-1.5 rounded-[var(--radius-pill)] text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[var(--primary)] text-[var(--surface)] shadow-sm'
                            : 'bg-[var(--surface-muted)] text-[#4D5E54] border border-[var(--border)] hover:text-[#1B4332] hover:bg-[#EBF5EE]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Search + Sort + Add */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#4D5E54] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter your plants by name or species..."
                      aria-label="Filter your plants"
                      className="w-full pl-9 pr-8 py-2 bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl text-xs text-[#202B26] placeholder:text-[#4D5E54]/70 focus:outline-none focus:border-[var(--primary)]"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear plant filter"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4D5E54] hover:text-[#202B26] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <ArrowDownAz className="w-4 h-4 text-[#4D5E54]" />
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        aria-label="Sort plants"
                        className="bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-2.5 py-2 text-xs font-semibold font-ui text-[#2C4718] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
                      >
                        <option value="date">Date Added</option>
                        <option value="health-asc">Health (Lowest First)</option>
                        <option value="name">Name (A-Z)</option>
                        <option value="scientific">Scientific Name (A-Z)</option>
                      </select>
                    </div>

                    {onNavigateToTab && (
                      <button
                        onClick={() => onNavigateToTab('identify')}
                        className="px-3.5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Plant</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {sortedAndFilteredPlants.length === 0 ? (
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-8 text-center space-y-3 shadow-[var(--shadow)]">
                  <p className="text-sm font-bold text-[#202B26]">
                    {searchQuery
                      ? `No plants match "${searchQuery}"`
                      : 'No plants match this filter'}
                  </p>
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    className="px-4 py-1.5 rounded-[var(--radius-pill)] bg-[#EBF5EE] text-[#1B4332] text-xs font-bold cursor-pointer hover:bg-[var(--primary-soft)]"
                  >
                    Show All Plants
                  </button>
                </div>
              ) : (
                <motion.div layout className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <AnimatePresence mode="popLayout">
                    {sortedAndFilteredPlants.map((plant, index) => (
                      <PlantCard
                        key={plant.id}
                        plant={plant}
                        index={index}
                        reminders={reminders[plant.id!] || []}
                        careLogs={careLogs[plant.id!] || []}
                        healthHistory={healthHistory[plant.id!] || []}
                        activeTab={activeTabs[plant.id!] || 'reminders'}
                        onAddReminder={handleAddReminder}
                        onCompleteReminder={handleCompleteReminder}
                        onManualLog={handleQuickLogWithToast}
                        onPulseCheck={handlePulseCheck}
                        onUpdateNickname={handleUpdateNickname}
                        onRemovePlant={(targetPlant) => setPlantToDelete(targetPlant)}
                        onTabChange={handleTabChange}
                        onInspectPlant={
                          onSelectPlant
                            ? () => {
                                const match = appPlants.find(
                                  (ap) =>
                                    ap.id === plant.id ||
                                    ap.name.toLowerCase() === plant.name.toLowerCase()
                                );
                                if (match) onSelectPlant(match);
                              }
                            : undefined
                        }
                      />
                    ))}
                  </AnimatePresence>
                </motion.div>
              )}
            </>
          )}
        </motion.div>
      )}
    </div>
  );
};
