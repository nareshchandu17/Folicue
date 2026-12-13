import { PlantSpeciesGuide } from '../data/plantCareData';
import { SavedPlant } from '../services/firebase';
import { DashboardPlant } from '../types/botanical';

export interface GuideGardenContext {
  city: string;
  temp: number;
  humidity: number;
}

/**
 * Builds an unassessed Firestore SavedPlant payload from a Plant Care Guide entry.
 * Preserves unknown health status rather than fabricating scores.
 */
export function buildUnassessedSavedPlantPayload(
  plantGuide: PlantSpeciesGuide
): Partial<SavedPlant> {
  return {
    name: plantGuide.commonName,
    nickname: plantGuide.commonName.split(' ')[0],
    scientificName: plantGuide.scientificName,
    healthScore: null,
    mood: 'Unassessed',
    assessmentStatus: 'unassessed',
    source: 'guide',
    imageUrl: plantGuide.imageUrl,
    predictedNeeds: {
      watering: plantGuide.wateringGuidance.routine,
      light: plantGuide.quickSpecs.light,
      fertilizing: 'Use label-based dilution only during active growth'
    }
  };
}

/**
 * Builds an unassessed DashboardPlant state object from a Plant Care Guide entry.
 */
export function buildUnassessedDashboardPlant(
  plantGuide: PlantSpeciesGuide,
  context: GuideGardenContext,
  persistedId?: string
): DashboardPlant {
  return {
    id: persistedId || `guide-plant-${Date.now()}`,
    name: plantGuide.commonName,
    scientificName: plantGuide.scientificName,
    nickname: plantGuide.commonName.split(' ')[0],
    confidence: 'Reference Guide',
    imageUrl: plantGuide.imageUrl,
    galleryImages: [plantGuide.imageUrl],
    healthScore: null,
    assessmentStatus: 'unassessed',
    source: 'guide',
    vigorIndexLabel: 'Not Yet Assessed',
    mood: 'Unassessed',
    hydrationStatus: 'Unassessed',
    pathologyRisk: 'Unassessed',
    neuralStress: 'Unassessed',
    aiAssessment: {
      mood: 'Unassessed',
      points: [
        'Added from Plant Care Guide (no photo health scan completed yet)',
        `Light reference: ${plantGuide.quickSpecs.light}`,
        `Moisture check: ${plantGuide.wateringGuidance.moistureCheck}`
      ]
    },
    priorityAdjustments: {
      soilHydro: plantGuide.wateringGuidance.moistureCheck,
      luminance: plantGuide.quickSpecs.light
    },
    weatherInsight: {
      city: context.city,
      condition: 'Indoor Reference',
      temp: context.temp,
      humidity: context.humidity,
      advice: `Outdoor weather in ${context.city} is a general context only; check indoor soil moisture before watering.`
    },
    careEssentials: {
      water: plantGuide.wateringGuidance.estimatedRange,
      light: plantGuide.quickSpecs.light,
      temp: plantGuide.temperatureAndHumidity.idealTemp,
      air: plantGuide.quickSpecs.humidity,
      summary: plantGuide.summary
    },
    healthOverview: {
      period: 'Unassessed',
      trend: [],
      lastWatered: 'Not logged yet',
      lastFertilized: 'Not logged yet',
      nextWatering: plantGuide.wateringGuidance.moistureCheck,
      nextPruning: 'Inspect during active growth'
    },
    timeline: [
      {
        date: 'Today',
        action: 'Added from Plant Care Guide (Unassessed)',
        type: 'identified',
        color: 'emerald'
      }
    ],
    aiTip: {
      tip: plantGuide.wateringGuidance.moistureCheck
    },
    careInstructions: {
      detailedText: plantGuide.summary,
      water: plantGuide.wateringGuidance.estimatedRange,
      light: plantGuide.quickSpecs.light,
      temp: plantGuide.temperatureAndHumidity.idealTemp,
      air: plantGuide.quickSpecs.humidity
    }
  };
}
