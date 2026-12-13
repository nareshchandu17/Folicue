import { describe, it, expect } from 'vitest';
import { calculateLabelBasedFertilizer } from '../src/utils/fertilizerMath';
import { matchGardenPlantToSpeciesRule } from '../src/components/FertilizerCalculator';
import { DashboardPlant } from '../src/types/botanical';

describe('Label-Based Fertilizer Calculator & Unit Conversions', () => {
  it('calculates exact metric dilution from manufacturer label rate (5 ml/L at 50% for 2 L = 5 ml)', () => {
    const res = calculateLabelBasedFertilizer({
      formulation: 'liquid',
      labelAmount: 5,
      labelUnit: 'ml',
      labelPerVolume: 1,
      labelPerVolumeUnit: 'L',
      strengthPercent: 50,
      batchVolume: 2,
      batchVolumeUnit: 'L',
      growthStage: 'vegetative'
    });

    expect(res.isBlocked).toBe(false);
    expect(res.metricAmount).toBe(5);
    expect(res.metricUnit).toBe('ml');
    expect(res.safetyStatus).toBe('safe');
  });

  it('converts imperial label rates (1 tbsp/gal at 100% for 1 gal = 14.79 ml / 1 tbsp)', () => {
    const res = calculateLabelBasedFertilizer({
      formulation: 'organic_fish_kelp',
      labelAmount: 1,
      labelUnit: 'tbsp',
      labelPerVolume: 1,
      labelPerVolumeUnit: 'gal',
      strengthPercent: 100,
      batchVolume: 1,
      batchVolumeUnit: 'gal',
      growthStage: 'vegetative'
    });

    expect(res.isBlocked).toBe(false);
    expect(res.metricAmount).toBeCloseTo(14.79, 1);
    expect(res.imperialUnit).toBe('tbsp');
    expect(res.imperialAmount).toBeCloseTo(1, 2);
  });

  it('handles water-soluble powder in grams and ounces consistently', () => {
    const res = calculateLabelBasedFertilizer({
      formulation: 'powder',
      labelAmount: 2,
      labelUnit: 'g',
      labelPerVolume: 1,
      labelPerVolumeUnit: 'L',
      strengthPercent: 50,
      batchVolume: 4,
      batchVolumeUnit: 'L',
      growthStage: 'mature'
    });

    expect(res.isBlocked).toBe(false);
    expect(res.metricUnit).toBe('g');
    expect(res.metricAmount).toBe(4);
    expect(res.imperialUnit).toBe('oz');
  });

  it('handles compost tea ratio explicitly without falling through generic liquid rates', () => {
    const res = calculateLabelBasedFertilizer({
      formulation: 'compost_tea',
      labelAmount: 1,
      labelUnit: 'ml',
      labelPerVolume: 1,
      labelPerVolumeUnit: 'L',
      strengthPercent: 100,
      batchVolume: 2,
      batchVolumeUnit: 'L',
      growthStage: 'vegetative',
      compostTeaPartsWater: 10
    });

    expect(res.isBlocked).toBe(false);
    expect(res.metricAmount).toBe(200);
    expect(res.headline).toContain('compost tea');
  });

  it('blocks feeding for carnivorous plants and dormant stage', () => {
    const carnivorous = calculateLabelBasedFertilizer({
      formulation: 'liquid',
      labelAmount: 5,
      labelUnit: 'ml',
      labelPerVolume: 1,
      labelPerVolumeUnit: 'L',
      strengthPercent: 50,
      batchVolume: 1,
      batchVolumeUnit: 'L',
      growthStage: 'vegetative',
      feedTolerance: 'zero'
    });
    expect(carnivorous.isBlocked).toBe(true);
    expect(carnivorous.metricAmount).toBe(0);
    expect(carnivorous.safetyStatus).toBe('dangerous');

    const dormant = calculateLabelBasedFertilizer({
      formulation: 'liquid',
      labelAmount: 5,
      labelUnit: 'ml',
      labelPerVolume: 1,
      labelPerVolumeUnit: 'L',
      strengthPercent: 50,
      batchVolume: 1,
      batchVolumeUnit: 'L',
      growthStage: 'dormant'
    });
    expect(dormant.isBlocked).toBe(true);
    expect(dormant.metricAmount).toBe(0);
  });

  it('does NOT silently fall back to Monstera when a garden plant is not in SPECIES_CATALOG', () => {
    const unknownPlant = {
      id: 'custom-1',
      name: 'Boston Fern',
      scientificName: 'Nephrolepis exaltata'
    } as DashboardPlant;

    const matched = matchGardenPlantToSpeciesRule(unknownPlant);
    expect(matched).toBeNull();
  });
});
