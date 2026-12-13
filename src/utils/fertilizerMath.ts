export type FormulationType =
  | 'liquid'
  | 'powder'
  | 'organic_fish_kelp'
  | 'compost_tea'
  | 'slow_release_granules';

export type LabelAmountUnit = 'ml' | 'tsp' | 'tbsp' | 'fl_oz' | 'g' | 'oz';
export type VolumeUnit = 'L' | 'gal';
export type GrowthStageId = 'seedling' | 'vegetative' | 'budding' | 'fruiting' | 'mature' | 'dormant';
export type FeedTolerance = 'low' | 'moderate' | 'high' | 'zero';

export interface LabelCalculatorInput {
  formulation: FormulationType;
  labelAmount: number;
  labelUnit: LabelAmountUnit;
  labelPerVolume: number;
  labelPerVolumeUnit: VolumeUnit;
  strengthPercent: number; // 0 to 200
  batchVolume: number;
  batchVolumeUnit: VolumeUnit;
  growthStage: GrowthStageId;
  feedTolerance?: FeedTolerance;
  /** Optional compost tea ratio (e.g. 1 part tea to N parts water, e.g. 10 means 1:10) */
  compostTeaPartsWater?: number;
  /** Optional granule pot volume in liters for slow-release label rate per liter of soil */
  potSoilLiters?: number;
}

export interface LabelCalculatorOutput {
  isBlocked: boolean;
  blockReason?: string;
  /** Primary metric amount (ml for liquids, g for dry solids) */
  metricAmount: number;
  metricUnit: 'ml' | 'g';
  /** Primary imperial amount (tsp for liquids, oz for dry solids) */
  imperialAmount: number;
  imperialUnit: 'tsp' | 'tbsp' | 'fl oz' | 'oz';
  /** Human-readable primary result */
  headline: string;
  /** Secondary equivalent unit */
  alternateHeadline: string;
  /** Effective per-liter or per-gallon rate after dilution */
  perLiterSummary: string;
  safetyStatus: 'safe' | 'caution' | 'dangerous';
  safetyNotes: string[];
}

const ML_PER_TSP = 4.92892159375;
const ML_PER_TBSP = 14.78676478125; // 3 tsp
const ML_PER_FL_OZ = 29.5735295625; // 6 tsp
const LITERS_PER_GALLON = 3.785411784;
const GRAMS_PER_OZ = 28.349523125;

export function isDryUnit(unit: LabelAmountUnit): boolean {
  return unit === 'g' || unit === 'oz';
}

export function toLiters(volume: number, unit: VolumeUnit): number {
  if (!Number.isFinite(volume) || volume <= 0) return 0;
  return unit === 'gal' ? volume * LITERS_PER_GALLON : volume;
}

export function toBaseMetricAmount(
  amount: number,
  unit: LabelAmountUnit
): { value: number; baseUnit: 'ml' | 'g' } {
  if (!Number.isFinite(amount) || amount <= 0) {
    return { value: 0, baseUnit: isDryUnit(unit) ? 'g' : 'ml' };
  }
  switch (unit) {
    case 'ml':
      return { value: amount, baseUnit: 'ml' };
    case 'tsp':
      return { value: amount * ML_PER_TSP, baseUnit: 'ml' };
    case 'tbsp':
      return { value: amount * ML_PER_TBSP, baseUnit: 'ml' };
    case 'fl_oz':
      return { value: amount * ML_PER_FL_OZ, baseUnit: 'ml' };
    case 'g':
      return { value: amount, baseUnit: 'g' };
    case 'oz':
      return { value: amount * GRAMS_PER_OZ, baseUnit: 'g' };
  }
}

export function formatImperialLiquid(ml: number): { value: number; unit: 'tsp' | 'tbsp' | 'fl oz'; label: string } {
  if (ml <= 0) return { value: 0, unit: 'tsp', label: '0 tsp' };
  const tsp = ml / ML_PER_TSP;
  if (tsp >= 6) {
    const flOz = ml / ML_PER_FL_OZ;
    return { value: Number(flOz.toFixed(2)), unit: 'fl oz', label: `${flOz.toFixed(2)} fl oz` };
  }
  if (tsp >= 3) {
    const tbsp = ml / ML_PER_TBSP;
    return { value: Number(tbsp.toFixed(2)), unit: 'tbsp', label: `${tbsp.toFixed(2)} tbsp (${tsp.toFixed(2)} tsp)` };
  }
  return { value: Number(tsp.toFixed(2)), unit: 'tsp', label: `${tsp.toFixed(2)} tsp` };
}

export function calculateLabelBasedFertilizer(input: LabelCalculatorInput): LabelCalculatorOutput {
  const safetyNotes: string[] = [];

  if (input.feedTolerance === 'zero') {
    return {
      isBlocked: true,
      blockReason: 'Carnivorous plants have zero tolerance for root fertilizer; mineral salts can burn roots.',
      metricAmount: 0,
      metricUnit: 'ml',
      imperialAmount: 0,
      imperialUnit: 'tsp',
      headline: '0 ml (Do Not Fertilize)',
      alternateHeadline: 'Use pure distilled, rain, or RO water only',
      perLiterSummary: '0 ml/L',
      safetyStatus: 'dangerous',
      safetyNotes: ['Carnivorous species obtain nutrients from insects, not soil fertilizer.']
    };
  }

  if (input.growthStage === 'dormant') {
    return {
      isBlocked: true,
      blockReason: 'Plant is marked dormant (low light / winter rest). Pause feeding until active new growth resumes.',
      metricAmount: 0,
      metricUnit: 'ml',
      imperialAmount: 0,
      imperialUnit: 'tsp',
      headline: 'Pause Feeding (0 ml)',
      alternateHeadline: 'Resume at 25%–50% label strength in spring',
      perLiterSummary: '0 ml/L',
      safetyStatus: 'safe',
      safetyNotes: ['Unused fertilizer salts accumulate in cool, slow-drying winter soil.']
    };
  }

  const batchLiters = toLiters(input.batchVolume, input.batchVolumeUnit);
  const strengthFactor = Math.max(0, Math.min(200, input.strengthPercent)) / 100;

  // Special explicit handling for Compost Tea (ratio-based or label-based)
  if (input.formulation === 'compost_tea') {
    const partsWater = Math.max(1, input.compostTeaPartsWater ?? 10);
    // 1 part tea in (1 + partsWater) total parts, or partsWater liters water
    const rawTeaMl = (batchLiters * 1000) / partsWater;
    const adjustedTeaMl = Number((rawTeaMl * strengthFactor).toFixed(1));
    const imperial = formatImperialLiquid(adjustedTeaMl);

    if (input.strengthPercent > 100) {
      safetyNotes.push('Dilution strength above 100% of your selected tea ratio; verify plant tolerance.');
    }
    safetyNotes.push('Use freshly brewed, aerated compost tea within 4–6 hours and avoid storing sealed.');

    return {
      isBlocked: false,
      metricAmount: adjustedTeaMl,
      metricUnit: 'ml',
      imperialAmount: imperial.value,
      imperialUnit: imperial.unit,
      headline: `${adjustedTeaMl} ml compost tea in ${input.batchVolume} ${input.batchVolumeUnit} water`,
      alternateHeadline: `Imperial equivalent: ${imperial.label}`,
      perLiterSummary: `${(adjustedTeaMl / Math.max(0.001, batchLiters)).toFixed(1)} ml/L (1:${partsWater} base × ${input.strengthPercent}%)`,
      safetyStatus: input.strengthPercent > 100 ? 'caution' : 'safe',
      safetyNotes
    };
  }

  // Special explicit handling for Slow-Release Granules (label rate per liter of soil or per pot)
  if (input.formulation === 'slow_release_granules') {
    const { value: baseAmount, baseUnit } = toBaseMetricAmount(input.labelAmount, input.labelUnit);
    const potLiters = Math.max(0.2, input.potSoilLiters ?? 2);
    const perLiterRef = Math.max(0.1, input.labelPerVolume);
    // For granules, labelPerVolume represents reference soil liters (or pot count when 1)
    const scaledMetric = Number(((baseAmount / perLiterRef) * potLiters * strengthFactor).toFixed(1));

    let safetyStatus: 'safe' | 'caution' | 'dangerous' = 'safe';
    if (input.strengthPercent > 100) {
      safetyStatus = 'dangerous';
      safetyNotes.push('Exceeding 100% of slow-release label rate risks sustained root burn.');
    } else if (input.feedTolerance === 'low' && input.strengthPercent > 50) {
      safetyStatus = 'caution';
      safetyNotes.push('Sensitive species: consider 25%–50% of the label granule rate.');
    }

    const imperialOz = Number((scaledMetric / GRAMS_PER_OZ).toFixed(2));
    return {
      isBlocked: false,
      metricAmount: scaledMetric,
      metricUnit: baseUnit,
      imperialAmount: imperialOz,
      imperialUnit: 'oz',
      headline: `${scaledMetric} ${baseUnit} for ${potLiters}L soil volume`,
      alternateHeadline: `Imperial equivalent: ${imperialOz} oz (${input.strengthPercent}% of label rate)`,
      perLiterSummary: `${(scaledMetric / potLiters).toFixed(1)} ${baseUnit} per L of potting mix`,
      safetyStatus,
      safetyNotes
    };
  }

  // Standard Liquid, Water-Soluble Powder, Organic Fish/Kelp
  const { value: labelBaseAmount, baseUnit } = toBaseMetricAmount(input.labelAmount, input.labelUnit);
  const labelPerLiters = toLiters(input.labelPerVolume, input.labelPerVolumeUnit);

  if (labelBaseAmount <= 0 || labelPerLiters <= 0 || batchLiters <= 0) {
    return {
      isBlocked: true,
      blockReason: 'Enter positive numbers for label rate, reference volume, and mixing volume.',
      metricAmount: 0,
      metricUnit: baseUnit,
      imperialAmount: 0,
      imperialUnit: baseUnit === 'g' ? 'oz' : 'tsp',
      headline: `0 ${baseUnit}`,
      alternateHeadline: 'Waiting for valid label rate',
      perLiterSummary: `0 ${baseUnit}/L`,
      safetyStatus: 'caution',
      safetyNotes: ['All volume and label dosage inputs must be greater than 0.']
    };
  }

  const ratePerLiter = labelBaseAmount / labelPerLiters;
  const totalMetric = Number((ratePerLiter * batchLiters * strengthFactor).toFixed(2));

  let safetyStatus: 'safe' | 'caution' | 'dangerous' = 'safe';
  if (input.strengthPercent > 100) {
    safetyStatus = 'dangerous';
    safetyNotes.push('Strength exceeds 100% of manufacturer label rate — high risk of fertilizer salt burn.');
  } else if (input.feedTolerance === 'low' && input.strengthPercent > 50) {
    safetyStatus = 'caution';
    safetyNotes.push('Low-tolerance species: 25%–50% of label strength is generally safer for indoor pots.');
  } else if (input.strengthPercent > 75) {
    safetyStatus = 'caution';
    safetyNotes.push('Near full label strength: pre-moisten soil before applying and flush periodically.');
  }

  if (baseUnit === 'g') {
    const oz = Number((totalMetric / GRAMS_PER_OZ).toFixed(2));
    return {
      isBlocked: false,
      metricAmount: totalMetric,
      metricUnit: 'g',
      imperialAmount: oz,
      imperialUnit: 'oz',
      headline: `${totalMetric} g in ${input.batchVolume} ${input.batchVolumeUnit} water`,
      alternateHeadline: `Imperial equivalent: ${oz} oz (${input.strengthPercent}% of label rate)`,
      perLiterSummary: `${(ratePerLiter * strengthFactor).toFixed(2)} g/L`,
      safetyStatus,
      safetyNotes
    };
  }

  const imperial = formatImperialLiquid(totalMetric);
  return {
    isBlocked: false,
    metricAmount: totalMetric,
    metricUnit: 'ml',
    imperialAmount: imperial.value,
    imperialUnit: imperial.unit,
    headline: `${totalMetric} ml in ${input.batchVolume} ${input.batchVolumeUnit} water`,
    alternateHeadline: `Imperial equivalent: ${imperial.label} (${input.strengthPercent}% of label rate)`,
    perLiterSummary: `${(ratePerLiter * strengthFactor).toFixed(2)} ml/L`,
    safetyStatus,
    safetyNotes
  };
}
