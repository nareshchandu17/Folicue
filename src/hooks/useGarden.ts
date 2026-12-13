import { useState, useEffect, useCallback } from 'react';
import {
  getUserPlants,
  getPlantReminders,
  addPlantReminder,
  deleteReminder,
  deletePlantFromGarden,
  SavedPlant,
  PlantReminder,
  getCareLogs,
  addCareLog,
  CareLog,
  getPlantHealthHistory,
  HealthHistoryEntry,
  updatePlantHealth,
  updatePlantNickname
} from '../services/firebase';
import { useAuth } from './useAuth';
import { getUserTimezone, getNextReminderOccurrence } from '../utils/timezone';

export type TabView = 'reminders' | 'history' | 'trends';

interface GardenCacheEntry {
  plants: SavedPlant[];
  reminders: Record<string, PlantReminder[]>;
  careLogs: Record<string, CareLog[]>;
  healthHistory: Record<string, HealthHistoryEntry[]>;
  activeTabs: Record<string, TabView>;
}

const gardenCache = new Map<string, GardenCacheEntry>();
const inFlightFetches = new Map<string, Promise<GardenCacheEntry>>();

async function fetchGardenData(uid: string): Promise<GardenCacheEntry> {
  const existing = inFlightFetches.get(uid);
  if (existing) return existing;

  const promise = (async (): Promise<GardenCacheEntry> => {
    const savedPlants = await getUserPlants();
    const newReminders: Record<string, PlantReminder[]> = {};
    const newLogs: Record<string, CareLog[]> = {};
    const newHealthHistory: Record<string, HealthHistoryEntry[]> = {};
    const initialTabs: Record<string, TabView> = {};

    await Promise.all(
      savedPlants
        .filter((p) => Boolean(p.id))
        .map(async (p) => {
          const plantId = p.id!;
          const [rems, logs, history] = await Promise.all([
            getPlantReminders(plantId).catch(() => []),
            getCareLogs(plantId).catch(() => []),
            getPlantHealthHistory(plantId).catch(() => [])
          ]);
          newReminders[plantId] = rems;
          newLogs[plantId] = logs;
          newHealthHistory[plantId] = history;
          initialTabs[plantId] = 'reminders';
        })
    );

    const entry: GardenCacheEntry = {
      plants: savedPlants,
      reminders: newReminders,
      careLogs: newLogs,
      healthHistory: newHealthHistory,
      activeTabs: initialTabs
    };
    gardenCache.set(uid, entry);
    return entry;
  })().finally(() => {
    inFlightFetches.delete(uid);
  });

  inFlightFetches.set(uid, promise);
  return promise;
}

export async function prefetchGarden(uid: string): Promise<void> {
  if (!uid || gardenCache.has(uid)) return;
  try {
    await fetchGardenData(uid);
  } catch {
    // Silent prefetch failure; MyGarden will retry if needed
  }
}

export function useGarden() {
  const { user, isEmailVerified } = useAuth();
  const uid = user && isEmailVerified ? user.uid : null;
  const cached = uid ? gardenCache.get(uid) : undefined;

  const [plants, setPlants] = useState<SavedPlant[]>(() => cached?.plants ?? []);
  const [reminders, setReminders] = useState<Record<string, PlantReminder[]>>(
    () => cached?.reminders ?? {}
  );
  const [careLogs, setCareLogs] = useState<Record<string, CareLog[]>>(
    () => cached?.careLogs ?? {}
  );
  const [healthHistory, setHealthHistory] = useState<Record<string, HealthHistoryEntry[]>>(
    () => cached?.healthHistory ?? {}
  );
  const [loading, setLoading] = useState<boolean>(() => Boolean(uid && !cached));
  const [activeTabs, setActiveTabs] = useState<Record<string, TabView>>(
    () => cached?.activeTabs ?? {}
  );

  const loadGarden = useCallback(
    async (options?: { background?: boolean }) => {
      if (!user || !user.emailVerified) {
        setPlants([]);
        setReminders({});
        setCareLogs({});
        setHealthHistory({});
        setActiveTabs({});
        setLoading(false);
        return;
      }

      const hasCached = gardenCache.has(user.uid);
      if (!options?.background && !hasCached) {
        setLoading(true);
      }

      try {
        const entry = await fetchGardenData(user.uid);
        setPlants(entry.plants);
        setReminders(entry.reminders);
        setCareLogs(entry.careLogs);
        setHealthHistory(entry.healthHistory);
        setActiveTabs((prev) => ({ ...entry.activeTabs, ...prev }));
      } catch (err: any) {
        console.warn('Failed to load garden database:', err?.message || err);
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (uid) {
      const existingCache = gardenCache.get(uid);
      if (existingCache) {
        setPlants(existingCache.plants);
        setReminders(existingCache.reminders);
        setCareLogs(existingCache.careLogs);
        setHealthHistory(existingCache.healthHistory);
        setActiveTabs((prev) => ({ ...existingCache.activeTabs, ...prev }));
        setLoading(false);
        // Silently refresh in background without flashing skeleton
        loadGarden({ background: true });
      } else {
        loadGarden();
      }
    } else {
      setPlants([]);
      setReminders({});
      setCareLogs({});
      setHealthHistory({});
      setActiveTabs({});
      setLoading(false);
    }
  }, [uid, loadGarden]);

  const updateCache = (updater: (prev: GardenCacheEntry) => GardenCacheEntry) => {
    if (!uid) return;
    const current = gardenCache.get(uid);
    if (current) {
      gardenCache.set(uid, updater(current));
    }
  };

  const handleAddReminder = async (
    plantId: string,
    type: string,
    days: string,
    time: string = '09:00'
  ) => {
    const userTz = getUserTimezone();
    const daysCount = parseInt(days) || 1;
    const { dueDate } = getNextReminderOccurrence(daysCount, time, userTz);

    await addPlantReminder(plantId, type, dueDate, { time, timezone: userTz });
    const rems = await getPlantReminders(plantId);
    setReminders((prev) => {
      const next = { ...prev, [plantId]: rems };
      updateCache((c) => ({ ...c, reminders: next }));
      return next;
    });
  };

  const handleCompleteReminder = async (
    reminderId: string,
    plantId: string,
    type: string
  ) => {
    await deleteReminder(reminderId);
    await addCareLog(plantId, type);
    setReminders((prev) => {
      const next = {
        ...prev,
        [plantId]: (prev[plantId] || []).filter((r) => r.id !== reminderId)
      };
      updateCache((c) => ({ ...c, reminders: next }));
      return next;
    });
    const updatedLogs = await getCareLogs(plantId);
    setCareLogs((prev) => {
      const next = { ...prev, [plantId]: updatedLogs };
      updateCache((c) => ({ ...c, careLogs: next }));
      return next;
    });
  };

  const handleManualLog = async (plantId: string, type: string) => {
    await addCareLog(plantId, type);
    const updatedLogs = await getCareLogs(plantId);
    setCareLogs((prev) => {
      const next = { ...prev, [plantId]: updatedLogs };
      updateCache((c) => ({ ...c, careLogs: next }));
      return next;
    });
  };

  const handlePulseCheck = async (
    plantId: string,
    score: number,
    mood: string,
    note: string
  ) => {
    await updatePlantHealth(plantId, score, mood, note);
    const updatedPlants = await getUserPlants();
    setPlants(updatedPlants);
    const history = await getPlantHealthHistory(plantId);
    setHealthHistory((prev) => {
      const next = { ...prev, [plantId]: history };
      updateCache((c) => ({ ...c, plants: updatedPlants, healthHistory: next }));
      return next;
    });
  };

  const handleUpdateNickname = async (plantId: string, nickname: string) => {
    await updatePlantNickname(plantId, nickname);
    setPlants((prev) => {
      const next = prev.map((p) => (p.id === plantId ? { ...p, nickname } : p));
      updateCache((c) => ({ ...c, plants: next }));
      return next;
    });
  };

  const handleRemovePlant = (plantId: string) => {
    const prevCache = uid ? gardenCache.get(uid) : undefined;
    const prevPlants = plants;
    const prevReminders = reminders;
    const prevCareLogs = careLogs;
    const prevHealthHistory = healthHistory;

    // Optimistically remove immediately so the UI & modal respond instantaneously
    setPlants((prev) => {
      const nextPlants = prev.filter((p) => p.id !== plantId);
      updateCache((c) => {
        const nextReminders = { ...c.reminders };
        const nextLogs = { ...c.careLogs };
        const nextHistory = { ...c.healthHistory };
        const nextTabs = { ...c.activeTabs };
        delete nextReminders[plantId];
        delete nextLogs[plantId];
        delete nextHistory[plantId];
        delete nextTabs[plantId];
        return {
          ...c,
          plants: nextPlants,
          reminders: nextReminders,
          careLogs: nextLogs,
          healthHistory: nextHistory,
          activeTabs: nextTabs
        };
      });
      return nextPlants;
    });
    setReminders((prev) => {
      const next = { ...prev };
      delete next[plantId];
      return next;
    });
    setCareLogs((prev) => {
      const next = { ...prev };
      delete next[plantId];
      return next;
    });
    setHealthHistory((prev) => {
      const next = { ...prev };
      delete next[plantId];
      return next;
    });

    // Persist deletion in Firestore in the background; roll back only on hard error
    void deletePlantFromGarden(plantId).catch((err) => {
      console.error('Failed to delete plant from Firestore:', err);
      setPlants(prevPlants);
      setReminders(prevReminders);
      setCareLogs(prevCareLogs);
      setHealthHistory(prevHealthHistory);
      if (uid && prevCache) {
        gardenCache.set(uid, prevCache);
      }
    });
  };

  const handleTabChange = async (plantId: string, tab: TabView) => {
    setActiveTabs((prev) => ({ ...prev, [plantId]: tab }));
    if (tab === 'trends' && !healthHistory[plantId]) {
      const history = await getPlantHealthHistory(plantId);
      setHealthHistory((prev) => {
        const next = { ...prev, [plantId]: history };
        updateCache((c) => ({ ...c, healthHistory: next }));
        return next;
      });
    }
  };

  return {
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
    refreshGarden: loadGarden
  };
}
