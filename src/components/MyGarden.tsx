import React, { useState, useMemo } from 'react';
import { 
  SavedPlant, 
  PlantReminder, 
  CareLog,
  HealthHistoryEntry,
} from '../services/firebase';
import { Sprout, ArrowDownAz, LayoutGrid, Layers, Compass, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { WeatherWidget } from './WeatherWidget';
import { GardenStats } from './subcomponents/GardenStats';
import { EmptyGarden } from './subcomponents/EmptyGarden';
import { PlantCard } from './subcomponents/PlantCard';
import { GardenSpatialGrid } from './subcomponents/GardenSpatialGrid';
import { useGarden, TabView } from '../hooks/useGarden';
import { useAuth } from '../hooks/useAuth';
import { EmailVerificationGate } from './EmailVerificationGate';
import { DashboardPlant } from '../types/botanical';

type SortOption = 'date' | 'name' | 'scientific';
type GardenViewMode = 'cards' | 'spatial-grid';

interface MyGardenProps {
  appPlants?: DashboardPlant[];
  onWaterPlant?: (plantId: string) => void;
  onSelectPlant?: (plant) => void;
  onOpenAuthModal?: () => void;
  onNavigateToTab?: (tab: string) => void;
}

export const MyGarden: React.FC<MyGardenProps> = ({
  appPlants = [],
  onWaterPlant,
  onSelectPlant,
  onOpenAuthModal,
  onNavigateToTab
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
    handleTabChange,
    refreshGarden
  } = useGarden();

  const [viewMode, setViewMode] = useState<GardenViewMode>('cards');
  const [sortBy, setSortBy] = useState<SortOption>('date');
  
  const sortedPlants = useMemo(() => {
    return [...plants].sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      } else if (sortBy === 'scientific') {
        return a.scientificName.localeCompare(b.scientificName);
      } else if (sortBy === 'date') {
        const dateA = a.createdAt?.toDate?.()?.getTime() || 0;
        const dateB = b.createdAt?.toDate?.()?.getTime() || 0;
        return dateB - dateA;
      }
      return 0;
    });
  }, [plants, sortBy]);

  const gardenStats = useMemo(() => {
    if (plants.length === 0) return null;
    const avgHealth = Math.round(plants.reduce((acc, p) => acc + (p.healthScore || 0), 0) / plants.length);
    const mostCommonMood = plants.reduce((acc, p) => {
      acc[p.mood || 'Vibrant'] = (acc[p.mood || 'Vibrant'] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const moodEntries = Object.entries(mostCommonMood).sort((a, b) => Number(b[1]) - Number(a[1]));
    
    return {
      avgHealth,
      mood: moodEntries[0][0]
    };
  }, [plants]);

  if (!user && appPlants.length === 0) {
    return (
      <div className="max-w-5xl mx-auto pb-12 px-4 md:px-0 space-y-6">
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-[var(--primary)]">
            <Sprout className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <span>Have an existing botanical account? Sign in to restore your cloud-synchronized garden.</span>
          </div>
          {onOpenAuthModal && (
            <button
              onClick={onOpenAuthModal}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold cursor-pointer shrink-0 transition-colors"
            >
              Sign In
            </button>
          )}
        </div>

        <EmptyGarden 
          onNavigateToTab={onNavigateToTab} 
        />
      </div>
    );
  }

  if (user && !isEmailVerified) {
    return (
      <EmailVerificationGate 
        featureName="My Garden" 
        onVerified={refreshGarden} 
      />
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 text-[var(--primary)]">
        <Sprout className="w-8 h-8 animate-bounce rounded-full" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto pb-12 px-4 md:px-0 space-y-6">
      {/* Top View Mode Switcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-3 md:p-4 shadow-lg">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/25">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] tracking-wide">My Botanical Sanctuary</h2>
            <p className="text-xs text-[#5A6D57]">
              {plants.length > 0 
                ? `${plants.length} saved plant${plants.length !== 1 ? 's' : ''} in cloud database` 
                : 'Interactive Garden & Spatial Layout Planner'}
            </p>
          </div>
        </div>

        {/* View Mode Tabs */}
        <div className="inline-flex p-1 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
          <button
            onClick={() => setViewMode('cards')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'cards'
                ? 'bg-[var(--primary)] text-[var(--surface)] shadow-[var(--shadow)]'
                : 'text-[#5A6D57] hover:text-[var(--text-primary)]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Card List</span>
          </button>

          <button
            onClick={() => setViewMode('spatial-grid')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer relative ${
              viewMode === 'spatial-grid'
                ? 'bg-[var(--primary)] text-[var(--surface)] shadow-[var(--shadow)]'
                : 'text-[#5A6D57] hover:text-[var(--text-primary)]'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-teal-700" />
            <span>Room & Garden Layout</span>
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping absolute -top-0.5 -right-0.5" />
          </button>
        </div>
      </div>

      {/* VIEW 1: SPATIAL ROOM & GARDEN DRAG-AND-DROP GRID */}
      {viewMode === 'spatial-grid' && (
        <motion.div
          key="spatial-grid-view"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="space-y-6"
        >
          <GardenSpatialGrid 
            userPlants={plants} 
            appPlants={appPlants} 
            onWaterPlant={onWaterPlant} 
          />
        </motion.div>
      )}

      {/* VIEW 2: STANDARD CARD LIST VIEW */}
      {viewMode === 'cards' && (
        <motion.div
          key="cards-view"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="space-y-6"
        >
          {plants.length === 0 ? (
            <div className="space-y-6">
              <div className="bg-[var(--surface)] border border-[var(--accent-strong)] rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--accent)]/60 border border-[var(--accent-strong)] text-teal-700 text-[11px] font-bold">
                    <Compass className="w-3 h-3" />
                    Spatial Simulator Ready
                  </div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">Want to design your physical room layout?</h4>
                  <p className="text-xs text-[#5A6D57]">
                    Use our drag-and-drop spatial grid to position houseplants around south windows, desks, and patios.
                  </p>
                </div>
                <button
                  onClick={() => setViewMode('spatial-grid')}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[var(--text-primary)] font-bold text-xs flex items-center gap-1.5 transition-all shadow-md cursor-pointer shrink-0"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Launch Room Grid</span>
                </button>
              </div>

              <EmptyGarden 
                onNavigateToTab={onNavigateToTab} 
              />
            </div>
          ) : (
            <>
              <GardenStats stats={gardenStats} count={plants.length} />

              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
                <WeatherWidget plantName="your garden" />
              </motion.div>

              <div className="flex justify-between items-center mb-4">
                <p className="text-secondary font-medium font-ui text-xs md:text-sm">
                  {plants.length} plant{plants.length !== 1 ? 's' : ''} saved
                </p>
                <div className="flex items-center gap-2">
                  <ArrowDownAz className="w-4 h-4 text-secondary" />
                  <select 
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2.5 py-1 text-xs font-semibold font-ui text-[var(--primary)] focus:ring-0 cursor-pointer outline-none"
                  >
                    <option value="date">Date Added</option>
                    <option value="name">Name (A-Z)</option>
                    <option value="scientific">Scientific Name (A-Z)</option>
                  </select>
                </div>
              </div>

              <motion.div layout className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <AnimatePresence mode="popLayout">
                  {sortedPlants.map((plant, index) => (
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
                      onManualLog={handleManualLog}
                      onPulseCheck={handlePulseCheck}
                      onUpdateNickname={handleUpdateNickname}
                      onTabChange={handleTabChange}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            </>
          )}
        </motion.div>
      )}
    </div>
  );
};


