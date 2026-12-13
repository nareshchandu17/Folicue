import React, { useState, useMemo } from 'react';
import {
  Calculator,
  FlaskConical,
  Sprout,
  Droplets,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Info,
  Copy,
  Check,
  Sparkles,
  ShieldAlert,
  Scale,
  Leaf
} from 'lucide-react';
import { DashboardPlant } from '../types/botanical';
import {
  calculateLabelBasedFertilizer,
  FormulationType,
  GrowthStageId,
  LabelAmountUnit,
  VolumeUnit,
  FeedTolerance
} from '../utils/fertilizerMath';

export type { GrowthStageId, FormulationType };
export type PotSizeCategory = 'small' | 'medium' | 'large' | 'xlarge' | 'garden_bed';

export interface PlantSpeciesRule {
  id: string;
  name: string;
  scientificName: string;
  category:
    | 'Tropical Foliage'
    | 'Succulents & Cacti'
    | 'Flowering & Roses'
    | 'Orchids'
    | 'Vegetables & Crops'
    | 'Herbs'
    | 'Trees & Citrus'
    | 'Carnivorous';
  baseNPK: string;
  baseIntervalDays: number;
  feedTolerance: FeedTolerance;
  specialNotes: string;
  foliarSafe: boolean;
  defaultPotSize: PotSizeCategory;
}

export const SPECIES_CATALOG: PlantSpeciesRule[] = [
  {
    id: 'monstera',
    name: 'Monstera Deliciosa / Adansonii',
    scientificName: 'Monstera deliciosa',
    category: 'Tropical Foliage',
    baseNPK: '20-20-20 or 3-1-2',
    baseIntervalDays: 21,
    feedTolerance: 'moderate',
    specialNotes: 'Responds well to diluted balanced feed during active spring/summer growth. Pause in winter dormancy.',
    foliarSafe: true,
    defaultPotSize: 'large'
  },
  {
    id: 'ficus_lyrata',
    name: 'Fiddle Leaf Fig / Ficus Trees',
    scientificName: 'Ficus lyrata',
    category: 'Tropical Foliage',
    baseNPK: '3-1-2 (High Nitrogen)',
    baseIntervalDays: 28,
    feedTolerance: 'moderate',
    specialNotes: 'Use diluted feed during active growth and flush pot with clear water periodically to avoid salt buildup.',
    foliarSafe: false,
    defaultPotSize: 'large'
  },
  {
    id: 'pothos',
    name: 'Pothos / Devil\'s Ivy',
    scientificName: 'Epipremnum aureum',
    category: 'Tropical Foliage',
    baseNPK: '20-20-20',
    baseIntervalDays: 28,
    feedTolerance: 'moderate',
    specialNotes: 'Light feeder. Reduce dilution strength if leaf tips brown.',
    foliarSafe: true,
    defaultPotSize: 'medium'
  },
  {
    id: 'snake_plant',
    name: 'Snake Plant / Sansevieria',
    scientificName: 'Dracaena trifasciata',
    category: 'Succulents & Cacti',
    baseNPK: '10-10-10 or 8-8-8',
    baseIntervalDays: 60,
    feedTolerance: 'low',
    specialNotes: 'Prone to root burn from excess salts. Feed sparingly (2–3 times during warm growing months only).',
    foliarSafe: false,
    defaultPotSize: 'medium'
  },
  {
    id: 'peace_lily',
    name: 'Peace Lily',
    scientificName: 'Spathiphyllum wallisii',
    category: 'Tropical Foliage',
    baseNPK: '20-20-20 or 15-30-15',
    baseIntervalDays: 35,
    feedTolerance: 'low',
    specialNotes: 'Sensitive to mineral salts. Dilute to 25% of label strength to prevent black/brown leaf tips.',
    foliarSafe: false,
    defaultPotSize: 'medium'
  },
  {
    id: 'orchid_phalaenopsis',
    name: 'Moth Orchid (Phalaenopsis)',
    scientificName: 'Phalaenopsis amabilis',
    category: 'Orchids',
    baseNPK: '20-20-20 (Urea-Free)',
    baseIntervalDays: 14,
    feedTolerance: 'low',
    specialNotes: 'Dilute to 25% of label rate. Always wet bark media with plain water before applying fertilizer.',
    foliarSafe: false,
    defaultPotSize: 'small'
  },
  {
    id: 'succulents_cacti',
    name: 'Succulents & Desert Cacti',
    scientificName: 'Crassulaceae / Cactaceae',
    category: 'Succulents & Cacti',
    baseNPK: '2-7-7 or 5-10-10',
    baseIntervalDays: 60,
    feedTolerance: 'low',
    specialNotes: 'Low-nitrogen formulas prevent weak, stretched growth. Feed lightly in spring/summer only.',
    foliarSafe: false,
    defaultPotSize: 'small'
  },
  {
    id: 'calathea_maranta',
    name: 'Calathea / Prayer Plant / Maranta',
    scientificName: 'Goeppertia / Maranta',
    category: 'Tropical Foliage',
    baseNPK: '10-10-10 (Organic)',
    baseIntervalDays: 30,
    feedTolerance: 'low',
    specialNotes: 'Very sensitive to dissolved salts and fluoride. Dilute to 25% with filtered or rainwater.',
    foliarSafe: false,
    defaultPotSize: 'medium'
  },
  {
    id: 'rose_bush',
    name: 'Rose & Flowering Shrub',
    scientificName: 'Rosa spp.',
    category: 'Flowering & Roses',
    baseNPK: '10-15-10 or 12-4-8',
    baseIntervalDays: 14,
    feedTolerance: 'high',
    specialNotes: 'Outdoor heavy feeders during bloom cycle. Stop feeding 6 weeks before first frost.',
    foliarSafe: false,
    defaultPotSize: 'garden_bed'
  },
  {
    id: 'tomato_pepper',
    name: 'Tomato / Sweet & Chili Peppers',
    scientificName: 'Solanum lycopersicum / Capsicum',
    category: 'Vegetables & Crops',
    baseNPK: '4-18-38 or 5-10-10',
    baseIntervalDays: 10,
    feedTolerance: 'high',
    specialNotes: 'Higher calcium and potassium demand during fruit set.',
    foliarSafe: true,
    defaultPotSize: 'large'
  },
  {
    id: 'culinary_herbs',
    name: 'Culinary Herbs (Basil, Mint, Thyme)',
    scientificName: 'Ocimum basilicum / Mentha',
    category: 'Herbs',
    baseNPK: '3-1-2 or Fish Emulsion 5-1-1',
    baseIntervalDays: 14,
    feedTolerance: 'moderate',
    specialNotes: 'Gentle feeding supports aromatic leaf production.',
    foliarSafe: true,
    defaultPotSize: 'small'
  },
  {
    id: 'citrus_lemon',
    name: 'Citrus (Meyer Lemon, Lime, Orange)',
    scientificName: 'Citrus × meyeri',
    category: 'Trees & Citrus',
    baseNPK: '6-3-3 (with Iron & Zinc)',
    baseIntervalDays: 21,
    feedTolerance: 'high',
    specialNotes: 'Acid-loving; micronutrients (iron, zinc, magnesium) help prevent interveinal yellowing.',
    foliarSafe: true,
    defaultPotSize: 'xlarge'
  },
  {
    id: 'carnivorous_venus',
    name: 'Carnivorous (Venus Flytrap, Pitcher)',
    scientificName: 'Dionaea muscipula / Nepenthes',
    category: 'Carnivorous',
    baseNPK: '0-0-0 (DO NOT FERTILIZE)',
    baseIntervalDays: 999,
    feedTolerance: 'zero',
    specialNotes: 'CRITICAL: Standard root fertilizers burn and kill carnivorous roots. Nutrients come from insects.',
    foliarSafe: false,
    defaultPotSize: 'small'
  }
];

export const GROWTH_STAGES: {
  id: GrowthStageId;
  label: string;
  subtitle: string;
  suggestedStrengthPercent: number;
  npkRecommendation: string;
  description: string;
  icon: any;
}[] = [
  {
    id: 'seedling',
    label: 'Seedling / New Cutting',
    subtitle: '0–4 weeks old',
    suggestedStrengthPercent: 25,
    npkRecommendation: 'Dilute to 25% of label rate',
    description: 'Young roots burn easily; keep dilution very mild.',
    icon: Sprout
  },
  {
    id: 'vegetative',
    label: 'Active Leaf Growth',
    subtitle: 'Spring / Summer',
    suggestedStrengthPercent: 50,
    npkRecommendation: '50% indoor dilution (100% outdoor)',
    description: 'Standard active growing phase for indoor foliage.',
    icon: Leaf
  },
  {
    id: 'budding',
    label: 'Budding & Flowering',
    subtitle: 'Flower spikes forming',
    suggestedStrengthPercent: 50,
    npkRecommendation: 'Follow bloom-formula label',
    description: 'Supports flower development without excess nitrogen.',
    icon: Sparkles
  },
  {
    id: 'fruiting',
    label: 'Fruiting & Crops',
    subtitle: 'Fruit set & ripening',
    suggestedStrengthPercent: 100,
    npkRecommendation: 'Full label rate for heavy outdoor crops',
    description: 'Follow outdoor crop label directions carefully.',
    icon: Scale
  },
  {
    id: 'mature',
    label: 'Mature Maintenance',
    subtitle: 'Established plant',
    suggestedStrengthPercent: 50,
    npkRecommendation: '25%–50% of label rate',
    description: 'Steady maintenance without forcing weak, leggy growth.',
    icon: Scale
  },
  {
    id: 'dormant',
    label: 'Dormancy / Winter Rest',
    subtitle: 'Low light / cool season',
    suggestedStrengthPercent: 0,
    npkRecommendation: 'Pause feeding (0%)',
    description: 'Slowed metabolism means unused salts accumulate and damage roots.',
    icon: AlertTriangle
  }
];

export function matchGardenPlantToSpeciesRule(plant: DashboardPlant): PlantSpeciesRule | null {
  const name = (plant.name || '').toLowerCase();
  const sci = (plant.scientificName || '').toLowerCase();
  return (
    SPECIES_CATALOG.find(
      (s) =>
        (sci && s.scientificName.toLowerCase() === sci) ||
        name.includes(s.id.replace('_', ' ')) ||
        s.name.toLowerCase().includes(name)
    ) || null
  );
}

interface FertilizerCalculatorProps {
  gardenPlants?: DashboardPlant[];
  onApplySchedule?: (plantName: string, intervalDays: number, dosageText: string) => void;
  onNavigateToCalendar?: () => void;
}

export const FertilizerCalculator: React.FC<FertilizerCalculatorProps> = ({
  gardenPlants = [],
  onApplySchedule,
  onNavigateToCalendar
}) => {
  // Selected species reference ('custom' = no species-specific rule, never silently falls back to Monstera)
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('custom');
  const [customPlantLabel, setCustomPlantLabel] = useState<string>('');
  const [speciesSearch, setSpeciesSearch] = useState<string>('');

  // Manufacturer Label Inputs
  const [formulation, setFormulation] = useState<FormulationType>('liquid');
  const [labelAmount, setLabelAmount] = useState<number>(5);
  const [labelUnit, setLabelUnit] = useState<LabelAmountUnit>('ml');
  const [labelPerVolume, setLabelPerVolume] = useState<number>(1);
  const [labelPerVolumeUnit, setLabelPerVolumeUnit] = useState<VolumeUnit>('L');

  // Mixing & Dilution Inputs
  const [strengthPercent, setStrengthPercent] = useState<number>(50);
  const [batchVolume, setBatchVolume] = useState<number>(2);
  const [batchVolumeUnit, setBatchVolumeUnit] = useState<VolumeUnit>('L');
  const [growthStage, setGrowthStage] = useState<GrowthStageId>('vegetative');
  const [compostTeaPartsWater, setCompostTeaPartsWater] = useState<number>(10);
  const [potSoilLiters, setPotSoilLiters] = useState<number>(2);

  // Feedback state
  const [isCopied, setIsCopied] = useState(false);
  const [scheduleFeedback, setScheduleFeedback] = useState<string | null>(null);

  const currentSpecies = useMemo(() => {
    if (selectedSpeciesId === 'custom') return null;
    return SPECIES_CATALOG.find((s) => s.id === selectedSpeciesId) || null;
  }, [selectedSpeciesId]);

  const currentStage = useMemo(() => {
    return GROWTH_STAGES.find((g) => g.id === growthStage) || GROWTH_STAGES[1];
  }, [growthStage]);

  const handleSelectGardenPlant = (plant: DashboardPlant) => {
    const matched = matchGardenPlantToSpeciesRule(plant);
    if (matched) {
      setSelectedSpeciesId(matched.id);
      setCustomPlantLabel(plant.nickname || plant.name);
      if (matched.feedTolerance === 'low') {
        setStrengthPercent(25);
      } else if (matched.feedTolerance === 'zero') {
        setStrengthPercent(0);
      }
    } else {
      // Explicit custom mode — never silently fall back to Monstera
      setSelectedSpeciesId('custom');
      setCustomPlantLabel(plant.nickname || plant.name);
    }
  };

  const handleFormulationChange = (next: FormulationType) => {
    setFormulation(next);
    if (next === 'powder') {
      setLabelUnit('g');
    } else if (next === 'slow_release_granules') {
      setLabelUnit('g');
      setLabelPerVolume(1);
    } else if (labelUnit === 'g' || labelUnit === 'oz') {
      setLabelUnit('ml');
    }
  };

  const calculationResult = useMemo(() => {
    return calculateLabelBasedFertilizer({
      formulation,
      labelAmount,
      labelUnit,
      labelPerVolume,
      labelPerVolumeUnit,
      strengthPercent,
      batchVolume,
      batchVolumeUnit,
      growthStage,
      feedTolerance: currentSpecies?.feedTolerance,
      compostTeaPartsWater,
      potSoilLiters
    });
  }, [
    formulation,
    labelAmount,
    labelUnit,
    labelPerVolume,
    labelPerVolumeUnit,
    strengthPercent,
    batchVolume,
    batchVolumeUnit,
    growthStage,
    currentSpecies,
    compostTeaPartsWater,
    potSoilLiters
  ]);

  const activePlantDisplayName =
    customPlantLabel || currentSpecies?.name || 'General Houseplant (Label-Based)';

  const recommendedIntervalDays = currentSpecies?.baseIntervalDays ?? 21;

  const handleCopyRecipe = () => {
    const text = [
      `Folicue Label-Based Fertilizer Calculation`,
      `Plant: ${activePlantDisplayName}`,
      `Label Rate: ${labelAmount} ${labelUnit} per ${labelPerVolume} ${labelPerVolumeUnit}`,
      `Dilution Strength: ${strengthPercent}% (${currentStage.label})`,
      `Result: ${calculationResult.headline}`,
      `Equivalent: ${calculationResult.alternateHeadline}`,
      `Concentration: ${calculationResult.perLiterSummary}`
    ].join('\n');
    navigator.clipboard?.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  const handleApplyReminder = () => {
    if (!onApplySchedule || calculationResult.isBlocked) return;
    onApplySchedule(
      activePlantDisplayName,
      recommendedIntervalDays,
      `${calculationResult.headline} (${strengthPercent}% label rate)`
    );
    setScheduleFeedback(`Feeding reminder created for ${activePlantDisplayName}`);
    setTimeout(() => setScheduleFeedback(null), 4000);
  };

  const filteredSpecies = useMemo(() => {
    const q = speciesSearch.trim().toLowerCase();
    if (!q) return SPECIES_CATALOG;
    return SPECIES_CATALOG.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.scientificName.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [speciesSearch]);

  return (
    <div className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 md:p-8 shadow-[var(--shadow)] space-y-6 text-[var(--text-primary)]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[var(--radius-pill)] bg-[var(--primary-soft)] border border-[var(--accent-strong)] text-[var(--primary)] text-[11px] font-bold uppercase tracking-wider">
            <FlaskConical className="w-3.5 h-3.5" />
            Label-Based Fertilizer Calculator
          </div>
          <h2 className="text-2xl md:text-3xl font-display font-bold text-[var(--text-primary)] tracking-tight">
            Convert Your Product Label Accurately
          </h2>
          <p className="text-xs md:text-sm text-[#4F6358] max-w-2xl leading-relaxed font-ui">
            Enter the dilution instructions printed on your fertilizer bottle or package. Folicue converts units and calculates your chosen dilution strength without guessing or inventing dosages.
          </p>
        </div>
      </div>

      {/* Quick Select from Garden Plants */}
      {gardenPlants.length > 0 && (
        <div className="p-3.5 rounded-[var(--radius-component)] bg-[var(--surface-muted)] border border-[var(--border)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4F6358] flex items-center gap-1.5">
              <Leaf className="w-3.5 h-3.5 text-[var(--primary)]" />
              Check Sensitivity for a Saved Garden Plant:
            </span>
            <span className="text-[10px] text-[#4F6358]">{gardenPlants.length} saved</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {gardenPlants.map((plant) => {
              const matched = matchGardenPlantToSpeciesRule(plant);
              const isSelected = customPlantLabel === (plant.nickname || plant.name);
              return (
                <button
                  key={plant.id}
                  type="button"
                  onClick={() => handleSelectGardenPlant(plant)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs shrink-0 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)] font-bold'
                      : 'bg-[var(--surface)] border-[var(--border)] text-[#4F6358] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <img
                    src={plant.imageUrl}
                    alt={plant.name}
                    className="w-5 h-5 rounded-md object-cover border border-[var(--border)]"
                  />
                  <span>{plant.nickname || plant.name}</span>
                  {!matched && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                      General
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Label Inputs */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Species Reference (Optional) */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)]">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                1. Plant Sensitivity Profile (Optional)
              </label>
              <button
                type="button"
                onClick={() => {
                  setSelectedSpeciesId('custom');
                  setCustomPlantLabel('');
                }}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer ${
                  selectedSpeciesId === 'custom'
                    ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                    : 'bg-[var(--surface)] text-[#4F6358] border-[var(--border)]'
                }`}
              >
                General Label Mode
              </button>
            </div>

            <input
              type="text"
              value={speciesSearch}
              onChange={(e) => setSpeciesSearch(e.target.value)}
              placeholder="Filter reference species (e.g., Monstera, Orchid, Snake Plant, Carnivorous)..."
              aria-label="Filter reference species"
              className="w-full bg-[var(--surface)] border border-[var(--border)] focus:border-[var(--primary)] rounded-xl px-3 py-2 text-xs outline-none"
            />

            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {filteredSpecies.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedSpeciesId(s.id);
                    setCustomPlantLabel('');
                    if (s.feedTolerance === 'low') setStrengthPercent(25);
                    if (s.feedTolerance === 'zero') setStrengthPercent(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    selectedSpeciesId === s.id
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)]'
                      : 'bg-[var(--surface)] border-[var(--border)] text-[#4F6358] hover:border-[var(--accent-strong)]'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>

            {selectedSpeciesId === 'custom' ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {customPlantLabel
                    ? `No species-specific sensitivity rule matched for "${customPlantLabel}" — using your product label rate with general indoor dilution guidance.`
                    : 'General Label Mode: Calculations strictly follow the product label rate and dilution % you enter below.'}
                </span>
              </p>
            ) : (
              currentSpecies && (
                <p className="text-xs text-[#314239] bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2">
                  <strong className="text-[var(--primary)]">{currentSpecies.name}:</strong>{' '}
                  {currentSpecies.specialNotes} (Tolerance: <strong>{currentSpecies.feedTolerance}</strong>)
                </p>
              )
            )}
          </div>

          {/* 2. Formulation Type */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              2. Fertilizer Formulation
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'liquid', label: 'Liquid Concentrate' },
                  { id: 'powder', label: 'Water-Soluble Powder' },
                  { id: 'organic_fish_kelp', label: 'Organic Fish / Kelp' },
                  { id: 'compost_tea', label: 'Compost Tea' },
                  { id: 'slow_release_granules', label: 'Slow-Release Granules' }
                ] as { id: FormulationType; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleFormulationChange(item.id)}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer ${
                    formulation === item.id
                      ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)]'
                      : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#4F6358] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Manufacturer Label Instructions */}
          <div className="p-4 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-3">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] block">
              3. Manufacturer Label Instructions
            </label>

            {formulation === 'compost_tea' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[#4F6358] block mb-1">
                    Tea-to-Water Ratio (1 part tea to N parts water)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">1 :</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={compostTeaPartsWater}
                      onChange={(e) => setCompostTeaPartsWater(Math.max(1, Number(e.target.value) || 1))}
                      aria-label="Compost tea water parts"
                      className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm font-bold"
                    />
                  </div>
                </div>
                <div className="text-xs text-[#4F6358] flex items-center">
                  Typical aerated compost tea dilutions range from 1:5 to 1:10 depending on brew strength.
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#4F6358] block mb-1">
                    Label Amount
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    step="0.1"
                    value={labelAmount}
                    onChange={(e) => setLabelAmount(Math.max(0, Number(e.target.value)))}
                    aria-label="Label amount"
                    className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#4F6358] block mb-1">
                    Unit
                  </label>
                  <select
                    value={labelUnit}
                    onChange={(e) => setLabelUnit(e.target.value as LabelAmountUnit)}
                    aria-label="Label unit"
                    className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-2.5 py-2 text-sm font-bold"
                  >
                    <option value="ml">ml</option>
                    <option value="tsp">tsp</option>
                    <option value="tbsp">tbsp</option>
                    <option value="fl_oz">fl oz</option>
                    <option value="g">grams (g)</option>
                    <option value="oz">oz (weight)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#4F6358] block mb-1">
                    {formulation === 'slow_release_granules' ? 'Per Soil Vol' : 'Per Water Vol'}
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    step="0.5"
                    value={labelPerVolume}
                    onChange={(e) => setLabelPerVolume(Math.max(0.1, Number(e.target.value) || 1))}
                    aria-label="Label per volume"
                    className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#4F6358] block mb-1">
                    Vol Unit
                  </label>
                  <select
                    value={labelPerVolumeUnit}
                    onChange={(e) => setLabelPerVolumeUnit(e.target.value as VolumeUnit)}
                    aria-label="Label reference volume unit"
                    className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-2.5 py-2 text-sm font-bold"
                  >
                    <option value="L">Liters (L)</option>
                    <option value="gal">Gallons (gal)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 4. Dilution Strength & Mixing Batch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider">
                  4. Dilution Strength (%)
                </label>
                <span className="text-sm font-black text-[var(--primary)]">{strengthPercent}%</span>
              </div>
              <div className="flex gap-1.5">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setStrengthPercent(pct)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      strengthPercent === pct
                        ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                        : 'bg-[var(--surface)] text-[#4F6358] border-[var(--border)]'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={strengthPercent}
                onChange={(e) => setStrengthPercent(Number(e.target.value))}
                aria-label="Dilution strength percentage"
                className="w-full accent-[var(--primary)]"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-2.5">
              <label className="text-xs font-bold uppercase tracking-wider block">
                {formulation === 'slow_release_granules'
                  ? '5. Pot Soil Volume (Liters)'
                  : '5. Your Watering Can Volume'}
              </label>
              {formulation === 'slow_release_granules' ? (
                <input
                  type="number"
                  min={0.2}
                  step="0.5"
                  value={potSoilLiters}
                  onChange={(e) => setPotSoilLiters(Math.max(0.2, Number(e.target.value) || 1))}
                  aria-label="Pot soil volume in liters"
                  className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm font-bold"
                />
              ) : (
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0.1}
                    step="0.5"
                    value={batchVolume}
                    onChange={(e) => setBatchVolume(Math.max(0.1, Number(e.target.value) || 1))}
                    aria-label="Mixing batch volume"
                    className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm font-bold"
                  />
                  <select
                    value={batchVolumeUnit}
                    onChange={(e) => setBatchVolumeUnit(e.target.value as VolumeUnit)}
                    aria-label="Mixing batch volume unit"
                    className="bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm font-bold"
                  >
                    <option value="L">Liters</option>
                    <option value="gal">Gallons</option>
                  </select>
                </div>
              )}
              <p className="text-[11px] text-[#4F6358]">
                Stage:{' '}
                <select
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value as GrowthStageId)}
                  aria-label="Growth stage"
                  className="bg-transparent font-bold text-[var(--primary)] underline cursor-pointer"
                >
                  {GROWTH_STAGES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Calculated Output & Actions */}
        <div className="lg:col-span-5 space-y-4">
          <div
            className={`p-5 rounded-2xl border space-y-4 ${
              calculationResult.safetyStatus === 'dangerous'
                ? 'bg-rose-50 border-rose-200'
                : calculationResult.safetyStatus === 'caution'
                ? 'bg-amber-50 border-amber-200'
                : 'bg-[var(--primary-soft)]/50 border-[var(--accent-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#4F6358] flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5 text-[var(--primary)]" />
                Calculated Batch Dose
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  calculationResult.safetyStatus === 'dangerous'
                    ? 'bg-rose-100 text-rose-800'
                    : calculationResult.safetyStatus === 'caution'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {calculationResult.safetyStatus === 'dangerous'
                  ? 'Safety Stop'
                  : calculationResult.safetyStatus === 'caution'
                  ? 'Caution'
                  : 'Within Label Range'}
              </span>
            </div>

            <div>
              <div className="text-2xl font-display font-bold text-[var(--text-primary)]">
                {calculationResult.headline}
              </div>
              <div className="text-xs font-medium text-[#4F6358] mt-1">
                {calculationResult.alternateHeadline}
              </div>
              <div className="text-[11px] font-semibold text-[var(--primary)] mt-1">
                Effective rate: {calculationResult.perLiterSummary}
              </div>
            </div>

            {calculationResult.blockReason && (
              <div className="p-3 rounded-xl bg-white/80 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{calculationResult.blockReason}</span>
              </div>
            )}

            {calculationResult.safetyNotes.length > 0 && (
              <ul className="space-y-1.5 text-xs text-[#314239]">
                {calculationResult.safetyNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[#4F6358] space-y-1">
              <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[var(--primary)]" />
                Application Checklist
              </div>
              <p>1. Pre-moisten dry soil with plain water before fertilizing.</p>
              <p>2. Never exceed your product label rate; indoor plants generally prefer 25%–50% dilution.</p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyRecipe}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] cursor-pointer"
              >
                {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {isCopied ? 'Copied' : 'Copy Mix'}
              </button>

              {onApplySchedule && (
                <button
                  type="button"
                  disabled={calculationResult.isBlocked}
                  onClick={handleApplyReminder}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[var(--primary)] text-white text-xs font-bold hover:opacity-95 disabled:opacity-40 cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  Schedule Reminder
                </button>
              )}
            </div>

            {scheduleFeedback && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  {scheduleFeedback}
                </span>
                {onNavigateToCalendar && (
                  <button
                    type="button"
                    onClick={onNavigateToCalendar}
                    className="font-bold underline cursor-pointer"
                  >
                    View Calendar
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
