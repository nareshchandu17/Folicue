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

/**
 * Converts a Firestore SavedPlant record into a DashboardPlant for the Overview page,
 * preserving richer local telemetry if a matching cached plant exists.
 */
export function savedPlantToDashboardPlant(
  plant: SavedPlant,
  context: GuideGardenContext,
  existingLocal?: DashboardPlant
): DashboardPlant {
  const isUnassessed = plant.assessmentStatus === 'unassessed' || plant.healthScore === null || plant.healthScore === undefined;
  const fallbackImage = 'https://images.unsplash.com/photo-1463936575829-25148e1db1b8?auto=format&fit=crop&w=800&q=80';
  const imageUrl = plant.imageUrl || existingLocal?.imageUrl || fallbackImage;

  return {
    id: plant.id || existingLocal?.id || `cloud-plant-${Date.now()}`,
    name: plant.name,
    scientificName: plant.scientificName,
    nickname: plant.nickname ?? existingLocal?.nickname,
    matchScore: existingLocal?.matchScore ?? (isUnassessed ? undefined : 95.0),
    confidence: existingLocal?.confidence ?? (isUnassessed ? 'Reference Guide' : 'High Confidence'),
    imageUrl,
    galleryImages: existingLocal?.galleryImages?.length ? existingLocal.galleryImages : [imageUrl],
    healthScore: isUnassessed ? null : (plant.healthScore ?? existingLocal?.healthScore ?? 90),
    assessmentStatus: isUnassessed ? 'unassessed' : 'assessed',
    source: plant.source ?? existingLocal?.source ?? 'scan',
    vigorIndexLabel: isUnassessed ? 'Not Yet Assessed' : 'Vigor Index',
    mood: plant.mood ?? existingLocal?.mood ?? (isUnassessed ? 'Unassessed' : 'Vibrant'),
    hydrationStatus: existingLocal?.hydrationStatus ?? (isUnassessed ? 'Unassessed' : 'Optimal'),
    pathologyRisk: existingLocal?.pathologyRisk ?? (isUnassessed ? 'Unassessed' : 'Low Risk'),
    neuralStress: existingLocal?.neuralStress ?? (isUnassessed ? 'Unassessed' : 'Minimal'),
    aiAssessment: existingLocal?.aiAssessment ?? {
      mood: plant.mood ?? (isUnassessed ? 'Unassessed' : 'Vibrant'),
      points: isUnassessed
        ? ['Added from Plant Care Guide (no photo health scan completed yet)']
        : [
            `Synced from your cloud Botanical Sanctuary (${plant.name})`,
            plant.predictedNeeds?.watering || 'Maintain consistent soil moisture',
            plant.predictedNeeds?.light || 'Provide bright indirect light'
          ]
    },
    priorityAdjustments: existingLocal?.priorityAdjustments ?? {
      soilHydro: plant.predictedNeeds?.watering || 'Allow top layer to dry between waterings',
      luminance: plant.predictedNeeds?.light || 'Provide bright filtered light daily'
    },
    weatherInsight: existingLocal?.weatherInsight ?? {
      city: context.city,
      condition: 'Ambient Microclimate',
      temp: context.temp,
      humidity: context.humidity,
      advice: `Current conditions in ${context.city} are favorable for ${plant.name}.`
    },
    careEssentials: existingLocal?.careEssentials ?? {
      water: 'Regularly',
      light: plant.predictedNeeds?.light || 'Bright Indirect',
      temp: '65–80°F',
      air: 'Well Ventilated',
      summary: `${plant.name} (${plant.scientificName}) in your Botanical Sanctuary.`,
      userRating: 5
    },
    healthOverview: existingLocal?.healthOverview ?? {
      period: isUnassessed ? 'Unassessed' : 'This Week',
      trend: isUnassessed
        ? []
        : [{ date: 'Latest', score: plant.healthScore ?? 90, mood: plant.mood || 'Vibrant' }],
      lastWatered: 'Not logged yet',
      lastFertilized: 'Not logged yet',
      nextWatering: plant.predictedNeeds?.watering || 'In 2–3 days',
      nextPruning: 'In 14 days'
    },
    timeline: existingLocal?.timeline ?? [
      {
        date: 'Synced',
        action: isUnassessed ? 'Added from Plant Care Guide' : 'Saved to Botanical Sanctuary',
        type: 'identified',
        color: 'emerald'
      }
    ],
    aiTip: existingLocal?.aiTip ?? {
      tip: `Keep ${plant.name} in steady ambient conditions and avoid sudden drafts.`,
      guideLink: 'care'
    },
    careInstructions: existingLocal?.careInstructions ?? {
      detailedText: `${plant.name} (${plant.scientificName}) flourishes with consistent care. ${plant.predictedNeeds?.watering || ''}`.trim(),
      water: 'Regularly',
      light: plant.predictedNeeds?.light || 'Bright Indirect',
      temp: '65–80°F',
      air: 'Well Ventilated'
    },
    bioSignature: existingLocal?.bioSignature,
    growthHistory: existingLocal?.growthHistory
  };
}
