import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/services/firebase', () => ({
  app: null,
  db: null,
  auth: null,
  storage: null,
  googleProvider: null,
}));

vi.mock('../src/services/googleCalendar', () => ({}));

import {
  PLANT_SPECIES_GUIDES,
  TROUBLESHOOTING_FLOWS,
  evaluateTroubleshooting
} from '../src/data/plantCareData';
import {
  buildUnassessedSavedPlantPayload,
  buildUnassessedDashboardPlant
} from '../src/utils/guideGardenMapper';
import { getCurrentMonthLabel } from '../src/components/CareCalendar';

describe('Plant Care Guide Workflows: Unassessed Garden, Diagnosis & Calendar', () => {
  it('builds an unassessed Firestore SavedPlant payload without fabricated health scores', () => {
    const monstera = PLANT_SPECIES_GUIDES.find((p) => p.id === 'monstera')!;
    const payload = buildUnassessedSavedPlantPayload(monstera);

    expect(payload.healthScore).toBeNull();
    expect(payload.mood).toBe('Unassessed');
    expect(payload.assessmentStatus).toBe('unassessed');
    expect(payload.source).toBe('guide');

    const dashboardPlant = buildUnassessedDashboardPlant(
      monstera,
      { city: 'Portland', temp: 18, humidity: 60 },
      'firestore-doc-123'
    );
    expect(dashboardPlant.id).toBe('firestore-doc-123');
    expect(dashboardPlant.healthScore).toBeNull();
    expect(dashboardPlant.matchScore).toBeUndefined();
    expect(dashboardPlant.confidence).toBe('Reference Guide');
    expect(dashboardPlant.hydrationStatus).toBe('Unassessed');
  });

  it('guides yellow leaves diagnosis based on user observations rather than assuming overwatering', () => {
    const yellowFlow = TROUBLESHOOTING_FLOWS.find((f) => f.problemId === 'yellow_leaves')!;
    expect(yellowFlow).toBeDefined();

    const dryResults = evaluateTroubleshooting(yellowFlow, {
      soil: 'bone_dry',
      texture: 'crispy'
    });
    expect(dryResults[0].id).toBe('underwatering_stress');

    const wetResults = evaluateTroubleshooting(yellowFlow, {
      soil: 'wet',
      texture: 'soft'
    });
    expect(wetResults[0].id).toBe('overwatering_root_stress');

    const fallbackResults = evaluateTroubleshooting(yellowFlow, {});
    expect(fallbackResults[0].id).toBe('yellow_general_check');
  });

  it('initializes CareCalendar month dynamically from current date instead of hardcoded August 2026', () => {
    const dec2026 = getCurrentMonthLabel(new Date('2026-12-12T12:00:00Z'));
    expect(dec2026).toBe('December 2026');
    expect(dec2026).not.toBe('August 2026');
  });
});
