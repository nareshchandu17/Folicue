export type CareDifficulty = 'Beginner Friendly' | 'Easy Care' | 'Moderate';

export type ReviewStatus = 'reference_cited' | 'editorial_draft' | 'needs_review';

export interface EditorialMeta {
  sourceTitle: string;
  sourceUrl: string;
  reviewStatus: ReviewStatus;
  lastReviewed: string;
  reviewer: string;
  contentVersion: string;
}

export type PetToxicityLevel = 'non_toxic_known' | 'mild_irritant' | 'toxic' | 'unknown';

export interface PlantSpeciesGuide {
  id: string;
  commonName: string;
  scientificName: string;
  synonyms: string[];
  commonSymptoms: string[];
  family: string;
  nativeHabitat: string;
  difficulty: CareDifficulty;
  imageUrl: string;
  summary: string;
  quickSpecs: {
    light: string;
    water: string;
    soil: string;
    humidity: string;
  };
  lightRequirement: {
    level: string;
    plainDescription: string;
    idealSpot: string;
  };
  wateringGuidance: {
    routine: string;
    estimatedRange: string;
    moistureCheck: string;
    exceptions: string[];
    recommendedCheckIntervalDays: number;
    plainDescription: string;
    howToCheck: string;
    dangerSign: string;
  };
  soilAndDrainage: {
    soilType: string;
    plainDescription: string;
    potRecommendation: string;
  };
  temperatureAndHumidity: {
    idealTemp: string;
    humidityNeeds: string;
    plainDescription: string;
  };
  careTips: string[];
  toxicity: {
    isToxic: boolean;
    petSafe: boolean;
    catToxicity: PetToxicityLevel;
    dogToxicity: PetToxicityLevel;
    humanToxicity?: string;
    details: string;
    sourceTitle: string;
    sourceUrl: string;
    disclaimer: string;
  };
  advancedDetails: {
    botanicalFamily: string;
    growthHabit: string;
    propagationMethod: string;
  };
  editorialMeta: EditorialMeta;
  tags: string[];
}

export interface PlantProblemGuide {
  id: string;
  symptom: string;
  shortDescription: string;
  category: 'watering' | 'light' | 'pests' | 'nutrition' | 'environment';
  severity: 'Low' | 'Moderate' | 'High';
  whatItMeans: string;
  whatToCheck: string[];
  whatToDo: string[];
  whatToAvoid: string[];
  whenToSeekHelp: string;
  relatedPlantIds: string[];
  editorialMeta: EditorialMeta;
  tags: string[];
}

export interface CareTopicGuide {
  id: string;
  title: string;
  plainHeading: string;
  category: 'watering' | 'sunlight' | 'soil' | 'repotting' | 'pruning' | 'fertilizing';
  summary: string;
  iconName: 'Droplets' | 'Sun' | 'Layers' | 'RefreshCw' | 'Scissors' | 'FlaskConical';
  goldenRule: string;
  actionSteps: {
    title: string;
    description: string;
  }[];
  thingsToAvoid: string[];
  beginnerAdvice: string;
  editorialMeta: EditorialMeta;
  tags: string[];
}

const DEFAULT_PET_DISCLAIMER =
  'ASPCA and extension plant lists are not exhaustive and individual animal sensitivity varies. Keep unfamiliar plants out of reach and contact a veterinarian if ingestion is suspected.';

export const PLANT_SPECIES_GUIDES: PlantSpeciesGuide[] = [
  {
    id: 'monstera',
    commonName: 'Monstera (Swiss Cheese Plant)',
    scientificName: 'Monstera deliciosa',
    synonyms: ['Swiss Cheese Plant', 'Split-Leaf Philodendron', 'Hurricane Plant', 'Ceriman'],
    commonSymptoms: ['yellow lower leaves', 'brown tips', 'leggy growth', 'no splits', 'root rot'],
    family: 'Araceae (Arum family)',
    nativeHabitat: 'Tropical rainforests of Southern Mexico and Central America',
    difficulty: 'Easy Care',
    imageUrl: 'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=800&q=80',
    summary: 'Famous for its dramatic leaves that develop natural splits and holes as it grows. Resilient and fast-growing when given bright indirect light and airy soil.',
    quickSpecs: {
      light: 'Bright indirect sunlight',
      water: 'Check soil (typically ~7–14 days)',
      soil: 'Chunky, airy potting mix',
      humidity: 'Prefers 50% or higher'
    },
    lightRequirement: {
      level: 'Bright, indirect sunlight',
      plainDescription: 'Place your Monstera near a bright window where it receives plenty of daylight, but keep it out of harsh midday sun which can scorch its leaves.',
      idealSpot: 'Within 3 to 6 feet of an east-facing or shaded south-facing window.'
    },
    wateringGuidance: {
      routine: 'Check soil moisture before watering (not a fixed schedule)',
      estimatedRange: 'Estimated range: roughly every 7–14 days in active growth, longer in winter',
      moistureCheck: 'Push your finger or a wooden chopstick 2–3 inches into the mix. Water only when the top 2–3 inches feel dry and no damp soil clings.',
      exceptions: [
        'Low light or cool winter rooms slow water use significantly—wait longer between waterings.',
        'Terracotta pots and chunky bark mixes dry faster than plastic pots with peat-heavy soil.',
        'Large floor pots hold moisture deep at the bottom even when the surface looks dry.'
      ],
      recommendedCheckIntervalDays: 5,
      plainDescription: 'Test the soil before watering. Push your finger 2 inches into the soil. If it feels dry, water thoroughly until liquid drips from the drainage holes. Empty the saucer so the pot does not sit in water.',
      howToCheck: 'Use your finger or a wooden chopstick. If soil clings damply, wait another 2–3 days.',
      dangerSign: 'Yellow lower leaves accompanied by wet soil usually indicate overwatering.'
    },
    soilAndDrainage: {
      soilType: 'Loose, well-draining houseplant mix',
      plainDescription: 'Soil that lets extra water drain away freely. A mix containing perlite, orchid bark, and peat moss or coco coir keeps roots oxygenated.',
      potRecommendation: 'Always use a container with bottom drainage holes.'
    },
    temperatureAndHumidity: {
      idealTemp: '65°F to 85°F (18°C to 29°C)',
      humidityNeeds: 'Moderate to high (50–70%)',
      plainDescription: 'Prefers warm household temperatures. Keep away from cold winter window drafts or heating vents.'
    },
    careTips: [
      'As your Monstera grows upright, give it a moss pole or trellis for support.',
      'Gently wipe dust off the large leaves once a month with a damp cloth so they can absorb light.',
      'Aerial roots that sprout from the stems can be gently tucked back into the soil or misted.'
    ],
    toxicity: {
      isToxic: true,
      petSafe: false,
      catToxicity: 'toxic',
      dogToxicity: 'toxic',
      humanToxicity: 'Insoluble calcium oxalates can irritate mouth, tongue, and throat if chewed.',
      details: 'Toxic to cats and dogs if chewed or swallowed. Contains insoluble calcium oxalate crystals that can cause oral irritation, drooling, and vomiting.',
      sourceTitle: 'ASPCA Animal Poison Control — Split Leaf Philodendron / Monstera',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/split-leaf-philodendron',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Araceae',
      growthHabit: 'Hemiepiphytic climbing vine',
      propagationMethod: 'Stem cuttings taken just below a leaf node and aerial root, rooted in water or moist moss.'
    },
    editorialMeta: {
      sourceTitle: 'Clemson Cooperative Extension — Houseplant Care & ASPCA',
      sourceUrl: 'https://hgic.clemson.edu/factsheet/indoor-plants-watering/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['monstera', 'swiss cheese', 'deliciosa', 'tropical', 'large leaves', 'vine', 'splits', 'fenestrated']
  },
  {
    id: 'snake_plant',
    commonName: 'Snake Plant (Mother-in-Law\'s Tongue)',
    scientificName: 'Dracaena trifasciata',
    synonyms: ['Sansevieria trifasciata', 'Mother-in-Law\'s Tongue', 'Viper\'s Bowstring Hemp', 'Saint George\'s Sword'],
    commonSymptoms: ['mushy base', 'wrinkled leaves', 'yellow leaves', 'leaning blades', 'root rot'],
    family: 'Asparagaceae (Asparagus family)',
    nativeHabitat: 'Tropical West Africa from Nigeria east to the Congo',
    difficulty: 'Beginner Friendly',
    imageUrl: 'https://images.unsplash.com/photo-1592150621744-aca64f48394a?auto=format&fit=crop&w=800&q=80',
    summary: 'Resilient houseplant with upright, sword-like leaves. Tolerates lower light and infrequent watering when planted in fast-draining soil.',
    quickSpecs: {
      light: 'Low to bright indirect light',
      water: 'Check soil (typically ~2–4+ wks; dry 100%)',
      soil: 'Gritty cactus or succulent mix',
      humidity: 'Average room humidity'
    },
    lightRequirement: {
      level: 'Adapts to almost any light',
      plainDescription: 'Thrives in moderate to bright indirect light, and tolerates lower-light rooms with slower growth.',
      idealSpot: 'Any corner with ambient light, from bedroom nightstands to bright living rooms.'
    },
    wateringGuidance: {
      routine: 'Water only after soil dries completely from top to bottom',
      estimatedRange: 'Estimated range: roughly every 2–4 weeks in bright warm rooms; every 4–6+ weeks in low light or winter',
      moistureCheck: 'Lift the pot to check weight and probe deep into the soil with a wooden skewer; it must be completely dry all the way down.',
      exceptions: [
        'In low light or winter, water demand drops sharply—often once a month or less.',
        'Avoid pouring water into the center of the leaf rosette, which can trap moisture and rot the crown.',
        'Plastic pots retain moisture much longer than porous terracotta.'
      ],
      recommendedCheckIntervalDays: 10,
      plainDescription: 'The biggest threat to a Snake Plant is too much water. Wait until the soil is completely dry all the way to the bottom before watering again. In winter, you may only need to water once a month.',
      howToCheck: 'Pick up the pot. If it feels feather-light and the soil is bone dry, it is ready for water.',
      dangerSign: 'Soft, mushy, or wrinkled yellowing leaves at the base mean the plant is sitting in wet soil.'
    },
    soilAndDrainage: {
      soilType: 'Fast-draining gritty cactus mix',
      plainDescription: 'A porous mix with coarse sand, pumice, or perlite that drains immediately and dries quickly.',
      potRecommendation: 'Terracotta or clay pots are ideal because their porous walls allow moisture to evaporate.'
    },
    temperatureAndHumidity: {
      idealTemp: '60°F to 85°F (15°C to 29°C)',
      humidityNeeds: 'Handles dry indoor air with ease',
      plainDescription: 'Thrives in normal heated home air. Avoid freezing temperatures below 50°F (10°C).'
    },
    careTips: [
      'When in doubt, wait a week before watering. It tolerates drought far better than dampness.',
      'Water around the edge of the pot rather than directly into the center of the leaf rosette to prevent crown rot.',
      'Fertilize lightly only once or twice a year in spring or summer.'
    ],
    toxicity: {
      isToxic: true,
      petSafe: false,
      catToxicity: 'mild_irritant',
      dogToxicity: 'mild_irritant',
      details: 'Mildly toxic to dogs and cats if chewed. Contains saponins that can cause nausea, drooling, vomiting, or diarrhea.',
      sourceTitle: 'ASPCA Animal Poison Control — Snake Plant (Sansevieria)',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/snake-plant',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Asparagaceae (formerly Sansevieria)',
      growthHabit: 'Rhizomatous clumping succulent perennial',
      propagationMethod: 'Division of underground rhizomes or leaf blade cuttings in moist soil.'
    },
    editorialMeta: {
      sourceTitle: 'Missouri Botanical Garden — Dracaena trifasciata & ASPCA',
      sourceUrl: 'https://www.missouribotanicalgarden.org/PlantFinder/PlantFinderDetails.aspx?taxonid=282330',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['snake plant', 'sansevieria', 'mother in law', 'low light', 'drought tolerant', 'easy', 'bedroom']
  },
  {
    id: 'pothos',
    commonName: 'Golden Pothos (Devil\'s Ivy)',
    scientificName: 'Epipremnum aureum',
    synonyms: ['Devil\'s Ivy', 'Pothos', 'Money Plant', 'Taro Vine', 'Silver Vine'],
    commonSymptoms: ['yellow leaves', 'drooping', 'brown leaf tips', 'loss of variegation', 'leggy vines'],
    family: 'Araceae (Arum family)',
    nativeHabitat: 'Mo\'orea in the Society Islands of French Polynesia',
    difficulty: 'Beginner Friendly',
    imageUrl: 'https://images.unsplash.com/photo-1596547609652-9cf5d8d76921?auto=format&fit=crop&w=800&q=80',
    summary: 'An adaptable vine with heart-shaped leaves splashed with gold. Grows well in hanging baskets or trailing along shelves.',
    quickSpecs: {
      light: 'Low to bright indirect light',
      water: 'Check soil (typically ~7–14 days)',
      soil: 'Standard potting soil',
      humidity: 'Average room air (40–60%)'
    },
    lightRequirement: {
      level: 'Tolerant of low to bright indirect light',
      plainDescription: 'Handles low light well, but leaf colors stay brightest and growth stays fullest in medium indirect daylight.',
      idealSpot: 'On a high shelf, mantle, or hanging near a window.'
    },
    wateringGuidance: {
      routine: 'Water when the top 1–2 inches of soil feel dry',
      estimatedRange: 'Estimated range: roughly every 7–14 days depending on light, pot size, and season',
      moistureCheck: 'Insert your finger 2 inches into the soil. Water when the top half feels dry and the pot feels noticeably lighter.',
      exceptions: [
        'In dim rooms, Pothos uses water slowly; soggy soil causes yellowing lower leaves.',
        'Hanging baskets near warm windows or vents dry out faster than shaded shelf pots.'
      ],
      recommendedCheckIntervalDays: 5,
      plainDescription: 'Let the top 2 inches dry out between waterings. If the leaves droop slightly and look limp, check the soil—if dry, the plant is telling you it is thirsty.',
      howToCheck: 'Insert your finger into the soil. If the top half feels dry, give it water.',
      dangerSign: 'Yellow leaves with black stems signify soggy, waterlogged soil.'
    },
    soilAndDrainage: {
      soilType: 'Standard houseplant potting mix',
      plainDescription: 'Rich, aerated potting soil with some perlite for drainage.',
      potRecommendation: 'Any pot or hanging basket with drainage holes.'
    },
    temperatureAndHumidity: {
      idealTemp: '65°F to 85°F (18°C to 29°C)',
      humidityNeeds: 'Average household air',
      plainDescription: 'Very forgiving of average indoor conditions. Keep away from cold drafts in winter.'
    },
    careTips: [
      'Trim trailing vines when they get too long. This encourages bushier growth at the crown.',
      'Place trimmed stems in a jar of water on a windowsill to watch roots grow within two weeks.',
      'If leaves lose their golden marbling and turn all green, move the plant to a brighter spot.'
    ],
    toxicity: {
      isToxic: true,
      petSafe: false,
      catToxicity: 'toxic',
      dogToxicity: 'toxic',
      details: 'Toxic to cats and dogs if ingested. Contains insoluble calcium oxalate crystals which cause oral irritation, swelling, and vomiting.',
      sourceTitle: 'ASPCA Animal Poison Control — Golden Pothos',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/golden-pothos',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Araceae',
      growthHabit: 'Evergreen trailing/climbing vine',
      propagationMethod: 'Single-node or multi-node stem cuttings rooted readily in plain water.'
    },
    editorialMeta: {
      sourceTitle: 'University of Maryland Extension — Indoor Plant Care & ASPCA',
      sourceUrl: 'https://extension.umd.edu/resource/watering-indoor-plants/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['pothos', 'devils ivy', 'trailing', 'vine', 'hanging', 'low light', 'easy care', 'beginner']
  },
  {
    id: 'zz_plant',
    commonName: 'ZZ Plant (Zanzibar Gem)',
    scientificName: 'Zamioculcas zamiifolia',
    synonyms: ['Zanzibar Gem', 'Eternity Plant', 'Aroid Palm', 'Zamioculcas'],
    commonSymptoms: ['yellowing stems', 'mushy tubers', 'dropping leaflets', 'slow growth'],
    family: 'Araceae (Arum family)',
    nativeHabitat: 'Drought-prone forests and grasslands of Eastern Africa (Kenya to South Africa)',
    difficulty: 'Beginner Friendly',
    imageUrl: 'https://images.unsplash.com/photo-1632207691143-643e2a9a9361?auto=format&fit=crop&w=800&q=80',
    summary: 'Features glossy, waxy leaves on arching stems. Underground potato-like rhizomes store water, making it very drought tolerant.',
    quickSpecs: {
      light: 'Low light to bright indirect light',
      water: 'Check soil (typically ~2–3+ wks; dry out)',
      soil: 'Well-draining potting soil with perlite',
      humidity: 'Any indoor humidity'
    },
    lightRequirement: {
      level: 'Extremely versatile light tolerance',
      plainDescription: 'Does great in low light, fluorescent office lighting, or bright indirect light. Avoid harsh direct sun which can yellow its waxy foliage.',
      idealSpot: 'Office desks, bedrooms, dark hallways, or living room tables.'
    },
    wateringGuidance: {
      routine: 'Water only when soil is completely dry',
      estimatedRange: 'Estimated range: roughly every 2–3 weeks in bright rooms; every 4–6 weeks in low light or winter',
      moistureCheck: 'Probe deep into the pot with a wooden chopstick or moisture meter; wait until the lower root zone is dry.',
      exceptions: [
        'Underground rhizomes store water—overwatering causes rapid rot.',
        'In winter or dim offices, a ZZ plant can often go 4–6 weeks between drinks.'
      ],
      recommendedCheckIntervalDays: 10,
      plainDescription: 'Its underground tubers store water. It tolerates dry spells far better than frequent watering. Water thoroughly, then let it dry out completely.',
      howToCheck: 'Make sure the soil is completely dry from top to bottom before adding more water.',
      dangerSign: 'Yellow, translucent, mushy stems indicate severe overwatering and rotting tubers.'
    },
    soilAndDrainage: {
      soilType: 'Porous potting mix with coarse perlite',
      plainDescription: 'A loose, airy potting mix that drains rapidly so tubers never sit in wet muck.',
      potRecommendation: 'A container with clear drainage holes. Don\'t repot too often; it likes being snug.'
    },
    temperatureAndHumidity: {
      idealTemp: '65°F to 80°F (18°C to 27°C)',
      humidityNeeds: 'Tolerates dry air without issue',
      plainDescription: 'Very comfortable in heated or air-conditioned rooms. Avoid freezing cold drafts.'
    },
    careTips: [
      'Wipe leaves occasionally with a clean damp cloth to remove household dust and keep them glossy.',
      'Only feed with diluted plant food 2 to 3 times a year in spring and summer.',
      'Never leave standing water in the saucer under the pot.'
    ],
    toxicity: {
      isToxic: true,
      petSafe: false,
      catToxicity: 'toxic',
      dogToxicity: 'toxic',
      humanToxicity: 'Sap and plant parts contain calcium oxalates; wash hands after pruning.',
      details: 'Toxic to pets and humans if chewed. Contains calcium oxalate crystals that irritate mouth and digestive tract.',
      sourceTitle: 'Missouri Botanical Garden & North Carolina Extension — Zamioculcas zamiifolia',
      sourceUrl: 'https://plants.ces.ncsu.edu/plants/zamioculcas-zamiifolia/',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Araceae',
      growthHabit: 'Rhizomatous perennial herb',
      propagationMethod: 'Division of rhizome clusters or individual leaflet cuttings in well-drained soil.'
    },
    editorialMeta: {
      sourceTitle: 'NC State Extension Gardener Plant Toolbox — Zamioculcas zamiifolia',
      sourceUrl: 'https://plants.ces.ncsu.edu/plants/zamioculcas-zamiifolia/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['zz plant', 'zanzibar gem', 'glossy', 'drought tolerant', 'office', 'low light', 'neglect']
  },
  {
    id: 'spider_plant',
    commonName: 'Spider Plant (Ribbon Plant)',
    scientificName: 'Chlorophytum comosum',
    synonyms: ['Ribbon Plant', 'Airplane Plant', 'Spider Ivy', 'Hen and Chickens'],
    commonSymptoms: ['brown leaf tips', 'pale leaves', 'limp foliage', 'rootbound'],
    family: 'Asparagaceae (Asparagus family)',
    nativeHabitat: 'Tropical and Southern Africa',
    difficulty: 'Beginner Friendly',
    imageUrl: 'https://images.unsplash.com/photo-1572688484438-313a6e50c333?auto=format&fit=crop&w=800&q=80',
    summary: 'A classic favorite with gracefully arching striped leaves. Produces miniature baby plants ("spiderettes") on long stems and is listed as non-toxic to cats and dogs.',
    quickSpecs: {
      light: 'Medium to bright indirect sunlight',
      water: 'Check soil (typically ~5–10 days)',
      soil: 'Standard, loose potting soil',
      humidity: 'Moderate (40–60%)'
    },
    lightRequirement: {
      level: 'Bright, indirect daylight',
      plainDescription: 'Enjoys plenty of indirect light. Keep away from harsh direct midday sun, which can bleach and crisp the striped leaves.',
      idealSpot: 'In a hanging planter or high plant stand near an east or west window.'
    },
    wateringGuidance: {
      routine: 'Water when the top 1 inch of soil feels dry',
      estimatedRange: 'Estimated range: roughly every 5–10 days in active growth; longer in cool low-light winter',
      moistureCheck: 'Touch the top inch of soil. If dry, water evenly with filtered, distilled, or rainwater when available.',
      exceptions: [
        'Fleshy tuberous roots store some water, so slight drying between waterings is safer than soggy soil.',
        'Fluoride, chlorine, and salts in tap water frequently cause harmless brown tips.'
      ],
      recommendedCheckIntervalDays: 5,
      plainDescription: 'Water evenly when the surface soil feels dry to the touch. Spider plants are sensitive to fluoride and salts in hard tap water which can cause brown leaf tips.',
      howToCheck: 'Touch the soil surface. If dry, water with filtered, distilled, or rainwater if tap water is heavily chlorinated.',
      dangerSign: 'Pale, washed-out limp leaves usually mean the plant is parched.'
    },
    soilAndDrainage: {
      soilType: 'Light, well-draining houseplant soil',
      plainDescription: 'Standard indoor potting soil with good aeration.',
      potRecommendation: 'Plastic or glazed ceramic pot with drainage.'
    },
    temperatureAndHumidity: {
      idealTemp: '60°F to 75°F (15°C to 24°C)',
      humidityNeeds: 'Average indoor humidity',
      plainDescription: 'Comfortable in most household rooms, including kitchens and bathrooms with indirect light.'
    },
    careTips: [
      'Snip off miniature baby plantlets and plant them in small pots to share with friends and family.',
      'Brown tips on the very ends of leaves are harmless and can be trimmed with clean scissors.',
      'Repot in spring if thick white tuberous roots push the plant up out of its pot.'
    ],
    toxicity: {
      isToxic: false,
      petSafe: true,
      catToxicity: 'non_toxic_known',
      dogToxicity: 'non_toxic_known',
      details: 'Listed as non-toxic to cats and dogs by the ASPCA. Note: cats are often attracted to the grassy leaves and may experience mild stomach upset if they eat large amounts.',
      sourceTitle: 'ASPCA Animal Poison Control — Spider Plant',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/spider-plant',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Asparagaceae',
      growthHabit: 'Clumping perennial with stoloniferous runners',
      propagationMethod: 'Rooting offset plantlets directly in moist potting mix or water.'
    },
    editorialMeta: {
      sourceTitle: 'Clemson Cooperative Extension & ASPCA — Spider Plant',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/spider-plant',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['spider plant', 'pet safe', 'non toxic', 'hanging', 'baby plants', 'beginner', 'safe for cats']
  },
  {
    id: 'peace_lily',
    commonName: 'Peace Lily',
    scientificName: 'Spathiphyllum wallisii',
    synonyms: ['Spathiphyllum', 'Spath', 'White Sails', 'Closet Plant'],
    commonSymptoms: ['dramatic drooping', 'brown tips', 'yellow leaves', 'no blooms', 'black leaf tips'],
    family: 'Araceae (Arum family)',
    nativeHabitat: 'Tropical rainforests of Central and South America',
    difficulty: 'Easy Care',
    imageUrl: 'https://images.unsplash.com/photo-1512428813834-c702c7702b78?auto=format&fit=crop&w=800&q=80',
    summary: 'A graceful tropical plant with deep green leaves and white spathes. Signals thirst by visibly drooping, then recovers after watering if roots are healthy.',
    quickSpecs: {
      light: 'Low to medium indirect light',
      water: 'Check soil (typically ~5–7 days; keep slightly moist)',
      soil: 'Rich, moisture-retaining potting mix',
      humidity: 'Enjoys higher humidity (50–70%)'
    },
    lightRequirement: {
      level: 'Low to medium indirect light',
      plainDescription: 'One of the best flowering houseplants for low-light rooms. Keep completely out of direct sun, which burns the foliage.',
      idealSpot: 'In a room with filtered light, a few feet away from a window.'
    },
    wateringGuidance: {
      routine: 'Keep soil lightly moist (never waterlogged)',
      estimatedRange: 'Estimated range: roughly every 5–7 days in warm bright rooms; slower in low light',
      moistureCheck: 'Feel the top 1 inch of soil. Water thoroughly when the surface feels slightly dry or just as leaves begin to soften.',
      exceptions: [
        'Drooping with wet soil indicates root rot, not thirst—always touch the soil before watering.',
        'Sensitive to chlorine, fluoride, and heavy fertilizer salts.'
      ],
      recommendedCheckIntervalDays: 4,
      plainDescription: 'Water when the top inch of soil feels dry, or when you notice the leaves start to gently sag. It will perk back up within hours of a good drink if roots are healthy.',
      howToCheck: 'Feel the top soil with your finger. If it feels slightly dry and leaves droop, water thoroughly.',
      dangerSign: 'Yellow leaves with black tips can indicate hard mineral salts in tap water or standing in water.'
    },
    soilAndDrainage: {
      soilType: 'Moisture-retaining, well-aerated potting mix',
      plainDescription: 'Rich soil containing peat moss or coco coir that holds gentle moisture while letting excess drain.',
      potRecommendation: 'Container with drainage holes to prevent root rot.'
    },
    temperatureAndHumidity: {
      idealTemp: '65°F to 80°F (18°C to 27°C)',
      humidityNeeds: 'Appreciates higher humidity',
      plainDescription: 'Loves warm rooms. Sensitive to cold air drafts and air conditioners below 60°F (15°C).'
    },
    careTips: [
      'If your Peace Lily is not blooming, move it to a slightly brighter spot with indirect daylight.',
      'Wipe dust off broad dark leaves once a month to keep them shiny and healthy.',
      'Use filtered room-temperature water if your tap water contains high chlorine.'
    ],
    toxicity: {
      isToxic: true,
      petSafe: false,
      catToxicity: 'toxic',
      dogToxicity: 'toxic',
      details: 'Toxic to cats and dogs if chewed. Contains insoluble calcium oxalates that cause intense oral irritation, drooling, and difficulty swallowing.',
      sourceTitle: 'ASPCA Animal Poison Control — Peace Lily',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/peace-lily',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Araceae',
      growthHabit: 'Herbaceous clumping evergreen',
      propagationMethod: 'Division of root clumps during spring repotting.'
    },
    editorialMeta: {
      sourceTitle: 'ASPCA & Clemson HGIC — Peace Lily Care',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/peace-lily',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['peace lily', 'spathiphyllum', 'flowering', 'white flowers', 'dramatic', 'low light', 'air purifying']
  },
  {
    id: 'fiddle_leaf_fig',
    commonName: 'Fiddle Leaf Fig',
    scientificName: 'Ficus lyrata',
    synonyms: ['FLF', 'Banjo Fig', 'Lyre Leaf Fig', 'Ficus'],
    commonSymptoms: ['brown spots', 'leaf drop', 'edema', 'drooping', 'spider mites'],
    family: 'Moraceae (Fig or Mulberry family)',
    nativeHabitat: 'Lowland tropical rainforests of Western Africa (Cameroon to Sierra Leone)',
    difficulty: 'Moderate',
    imageUrl: 'https://images.unsplash.com/photo-1545241047-6083a3684587?auto=format&fit=crop&w=800&q=80',
    summary: 'An indoor focal plant with large violin-shaped leaves. Rewards consistent bright light, steady temperatures, and careful soil moisture checks.',
    quickSpecs: {
      light: 'Lots of bright indirect sunlight',
      water: 'Check soil (typically ~7–10 days)',
      soil: 'Rich, chunky well-draining soil',
      humidity: 'Moderate to high (40–60%)'
    },
    lightRequirement: {
      level: 'Very bright indirect light',
      plainDescription: 'Needs plenty of natural daylight. Place it right next to an east-facing window or a few feet from a south or west window.',
      idealSpot: 'Within 2 to 4 feet of a bright window with unobstructed sky view.'
    },
    wateringGuidance: {
      routine: 'Water when top 2 inches of soil dry out',
      estimatedRange: 'Estimated range: roughly every 7–10 days in bright light; every 12–16 days in winter',
      moistureCheck: 'Stick your finger or soil probe 2–3 inches into the root ball. Water thoroughly only when the upper layer is dry.',
      exceptions: [
        'Low light or cold drafts trigger sudden leaf drop—reduce watering if light is limited.',
        'Large tree containers hold moisture deep below the surface; check at least 3 inches down.'
      ],
      recommendedCheckIntervalDays: 6,
      plainDescription: 'Water thoroughly until water runs out the bottom drainage holes, then discard extra water from the saucer. Let the top 2 inches dry out before watering again.',
      howToCheck: 'Stick your finger 2 inches into the soil. If moist, wait a few days.',
      dangerSign: 'Large brown spots in the center of leaves often indicate overwatering and poor drainage.'
    },
    soilAndDrainage: {
      soilType: 'Chunky, nutrient-rich potting mix',
      plainDescription: 'Mix with bark chips, perlite, and potting soil to allow rapid drainage and healthy air pockets around roots.',
      potRecommendation: 'Sturdy heavy pot with ample drainage holes.'
    },
    temperatureAndHumidity: {
      idealTemp: '65°F to 80°F (18°C to 27°C)',
      humidityNeeds: 'Moderate to high',
      plainDescription: 'Avoid moving it frequently. Dislikes temperature fluctuations, AC vents, or cold winter drafts.'
    },
    careTips: [
      'Pick one ideal bright spot in your home and leave it there; Fiddle Leaf Figs drop leaves when moved frequently.',
      'Dust the large violin-shaped leaves monthly with a damp microfiber cloth so they can absorb light.',
      'Rotate the pot a quarter-turn each month so the trunk grows straight and foliage develops evenly.'
    ],
    toxicity: {
      isToxic: true,
      petSafe: false,
      catToxicity: 'toxic',
      dogToxicity: 'toxic',
      humanToxicity: 'Milky latex sap can irritate skin and eyes.',
      details: 'Toxic to cats and dogs. The milky sap contains ficin and psoralen compounds that can cause oral irritation, vomiting, and skin irritation.',
      sourceTitle: 'ASPCA Animal Poison Control — Fiddle Leaf Fig (Ficus)',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/fig',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Moraceae',
      growthHabit: 'Broadleaf evergreen banyan tree',
      propagationMethod: 'Stem tip cuttings or air layering during warm active growing months.'
    },
    editorialMeta: {
      sourceTitle: 'NC State Extension — Ficus lyrata & ASPCA',
      sourceUrl: 'https://plants.ces.ncsu.edu/plants/ficus-lyrata/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['fiddle leaf fig', 'ficus lyrata', 'tree', 'large leaves', 'statement plant', 'bright light']
  },
  {
    id: 'rubber_tree',
    commonName: 'Rubber Tree (Rubber Plant)',
    scientificName: 'Ficus elastica',
    synonyms: ['Rubber Plant', 'Indian Rubber Bush', 'Burgundy Ficus', 'Ficus elastica'],
    commonSymptoms: ['yellow lower leaves', 'leaf drop', 'dull leaves', 'sticky sap', 'slow growth'],
    family: 'Moraceae (Fig or Mulberry family)',
    nativeHabitat: 'Tropical rainforests of Eastern India, Nepal, Bhutan, and Indonesia',
    difficulty: 'Easy Care',
    imageUrl: 'https://images.unsplash.com/photo-1509423350716-97f9360b4e09?auto=format&fit=crop&w=800&q=80',
    summary: 'Features thick, glossy, leathery leaves in rich burgundy or deep green. Sturdy, architectural, and more forgiving than Fiddle Leaf Figs.',
    quickSpecs: {
      light: 'Medium to bright indirect light',
      water: 'Check soil (typically ~7–14 days)',
      soil: 'Aerated well-draining soil',
      humidity: 'Average room humidity'
    },
    lightRequirement: {
      level: 'Medium to bright indirect light',
      plainDescription: 'Grows best in bright daylight with gentle morning sun. Dark-leaved varieties need brighter indirect light to keep deep burgundy color.',
      idealSpot: 'Near a window with sheer curtains or next to an east-facing window.'
    },
    wateringGuidance: {
      routine: 'Water when top 2–3 inches of soil are dry',
      estimatedRange: 'Estimated range: roughly every 7–14 days in summer; every 14–21 days in winter',
      moistureCheck: 'Feel the top 2–3 inches of soil; water only when dry and crumbly, never while damp.',
      exceptions: [
        'Thick leathery leaves store moisture, so it tolerates slight dryness better than soggy soil.',
        'Reduce watering noticeably during winter dormancy.'
      ],
      recommendedCheckIntervalDays: 7,
      plainDescription: 'Let the top 2 to 3 inches of soil dry out between waterings. Reduce watering noticeably during winter months.',
      howToCheck: 'Feel the top few inches. Water only when it feels crumbly and dry.',
      dangerSign: 'Yellowing lower leaves dropping suddenly can signal overwatering or sudden cold.'
    },
    soilAndDrainage: {
      soilType: 'Standard potting mix with extra perlite',
      plainDescription: 'Well-draining indoor potting mix that never stays soggy.',
      potRecommendation: 'Container with drainage holes.'
    },
    temperatureAndHumidity: {
      idealTemp: '65°F to 80°F (18°C to 27°C)',
      humidityNeeds: 'Average household air',
      plainDescription: 'Comfortable in most heated and cooled indoor spaces. Keep away from cold drafty doors.'
    },
    careTips: [
      'Wipe down leaves with a soft damp cloth to keep their glossy shine and help the plant breathe.',
      'Pruning the top stem in spring encourages the tree to branch out and form a fuller canopy.',
      'Wear gardening gloves when pruning, as the milky white sap can cause skin irritation.'
    ],
    toxicity: {
      isToxic: true,
      petSafe: false,
      catToxicity: 'toxic',
      dogToxicity: 'toxic',
      humanToxicity: 'Milky white latex sap can cause contact dermatitis.',
      details: 'Toxic to cats and dogs. The milky latex sap causes digestive upset, drooling, and skin irritation.',
      sourceTitle: 'ASPCA Animal Poison Control — Indian Rubber Plant',
      sourceUrl: 'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/indian-rubber-plant',
      disclaimer: DEFAULT_PET_DISCLAIMER
    },
    advancedDetails: {
      botanicalFamily: 'Moraceae',
      growthHabit: 'Evergreen banyan tree with stout aerial roots',
      propagationMethod: 'Stem cuttings or air-layering in warm, humid conditions.'
    },
    editorialMeta: {
      sourceTitle: 'NC State Extension — Ficus elastica & ASPCA',
      sourceUrl: 'https://plants.ces.ncsu.edu/plants/ficus-elastica/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['rubber tree', 'rubber plant', 'ficus elastica', 'burgundy', 'glossy leaves', 'indoor tree']
  }
];

export const PLANT_PROBLEM_GUIDES: PlantProblemGuide[] = [
  {
    id: 'yellow_leaves',
    symptom: 'Yellow Leaves',
    shortDescription: 'Leaves losing their green color and turning pale or yellow',
    category: 'watering',
    severity: 'Moderate',
    whatItMeans: 'Yellowing leaves (called chlorosis) happen when a plant loses chlorophyll. It is the most common plant symptom, but it does NOT always mean one single thing. Most often it is caused by overwatering, poor drainage, underwatering, or natural aging of older lower leaves.',
    whatToCheck: [
      'Check the soil moisture deep down: Push your finger 2 inches into the soil. Is it wet, soggy, or dry?',
      'Check which leaves are yellowing: Are only the oldest, lowest leaves at the very base turning yellow? (This is often normal leaf aging).',
      'Check leaf texture: Are the yellow leaves soft, mushy, or limp (signs of overwatering), or are they crisp and dry (signs of underwatering or sunburn)?',
      'Check pot drainage: Is water trapped in the decorative outer pot or saucer?'
    ],
    whatToDo: [
      'If soil is soggy: Stop watering immediately. Allow the soil to dry out. Empty any standing water from the saucer.',
      'If the pot has no drainage holes: Repot into a container with drainage holes using fresh, airy potting mix.',
      'If soil is bone dry: Give the plant a thorough, slow drink of water until liquid flows out the bottom.',
      'If only 1 or 2 bottom leaves are yellowing naturally: Snip them off with clean scissors so the plant puts energy into fresh leaves.'
    ],
    whatToAvoid: [
      'Do not apply fertilizer to a plant with yellowing leaves; fertilizer can burn damaged roots.',
      'Do not keep watering on a rigid calendar schedule without checking soil moisture first.'
    ],
    whenToSeekHelp: 'If yellowing spreads quickly to new growth or leaves become black and mushy at the stem base.',
    relatedPlantIds: ['monstera', 'pothos', 'snake_plant', 'peace_lily'],
    editorialMeta: {
      sourceTitle: 'University of Maryland Extension — Houseplant Problems',
      sourceUrl: 'https://extension.umd.edu/resource/common-houseplant-problems/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['yellow leaves', 'chlorosis', 'overwatering', 'watering problem', 'soggy soil', 'root rot']
  },
  {
    id: 'brown_leaf_tips',
    symptom: 'Brown Leaf Tips & Crispy Edges',
    shortDescription: 'Dry, brown, or papery edges on leaf tips and borders',
    category: 'environment',
    severity: 'Low',
    whatItMeans: 'Brown tips usually happen when moisture cannot reach the furthest ends of the leaf tissue. This is commonly caused by dry indoor air (low humidity), allowing the soil to get too dry, or mineral buildup from tap water or fertilizer.',
    whatToCheck: [
      'Check air humidity and heating: Is the plant near an air conditioner, heat vent, or radiator?',
      'Check tap water type: Does your city tap water have high chlorine, fluoride, or hard mineral salts?',
      'Check watering consistency: Did the plant dry out completely and stay parched between waterings?',
      'Check fertilizer history: Have you applied full-strength fertilizer recently? (Fertilizer salt burn can scorch tips).'
    ],
    whatToDo: [
      'Boost humidity: Group plants together, run a small room humidifier, or place on a pebble tray with water.',
      'Switch water: For sensitive plants like Spider Plants or Peace Lilies, use filtered, distilled, or rainwater.',
      'Flush the soil: Once every few months, pour plenty of water through the pot to wash away accumulated mineral salts.',
      'Tidy up: Trim only the brown crispy edge with clean scissors, leaving a tiny sliver of brown to avoid cutting into live green tissue.'
    ],
    whatToAvoid: [
      'Do not mist leaves late in the evening; standing water on leaves overnight can encourage fungal spots.',
      'Do not cut into healthy green leaf tissue when trimming brown edges.'
    ],
    whenToSeekHelp: 'If brown patches are accompanied by a yellow halo and spreading across the leaf center, which may indicate a fungal issue.',
    relatedPlantIds: ['spider_plant', 'peace_lily', 'monstera'],
    editorialMeta: {
      sourceTitle: 'Clemson Cooperative Extension — Leaf Tip Burn',
      sourceUrl: 'https://hgic.clemson.edu/factsheet/indoor-plants-troubleshooting/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['brown tips', 'crispy leaves', 'dry edges', 'humidity', 'tap water', 'minerals']
  },
  {
    id: 'drooping_leaves',
    symptom: 'Drooping, Limp, or Wilting Leaves',
    shortDescription: 'Stems and foliage sagging, softening, or collapsing',
    category: 'watering',
    severity: 'Moderate',
    whatItMeans: 'Plant cells stay firm through water pressure (turgor pressure). When cells lose water, stems sag. This happens when the plant is very thirsty, OR ironically when roots have rotted from too much water and can no longer absorb moisture.',
    whatToCheck: [
      'Feel the soil: Is the soil completely dry and shrinking from the edges of the pot, or is it damp and heavy?',
      'Lift the pot: Does the pot feel extremely light (thirsty) or very heavy (waterlogged)?',
      'Look for recovery: If you water a thirsty plant, it should perk up within 2 to 6 hours.'
    ],
    whatToDo: [
      'If soil is bone dry: Water thoroughly. For very dry soil that repels water, bottom-water by placing the pot in a bowl of water for 20 minutes.',
      'If soil is wet and plant still droops: Carefully slide the plant out of its pot. Inspect the roots. Healthy roots are firm and white or tan. Rotting roots are brown, slimy, and smell foul.',
      'For root rot: Trim away mushy dark roots with clean shears, rinse remaining roots, and repot into fresh dry soil.'
    ],
    whatToAvoid: [
      'Do not assume drooping always means "needs more water" without touching the soil first.',
      'Do not let plants sit in standing runoff water inside decorative pots.'
    ],
    whenToSeekHelp: 'If roots smell sour or mushy and the plant does not perk up 24 hours after watering.',
    relatedPlantIds: ['peace_lily', 'pothos', 'fiddle_leaf_fig'],
    editorialMeta: {
      sourceTitle: 'University of Maryland Extension — Wilting & Root Health',
      sourceUrl: 'https://extension.umd.edu/resource/watering-indoor-plants/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['drooping', 'wilting', 'limp leaves', 'thirsty', 'dehydrated', 'root rot']
  },
  {
    id: 'common_pests',
    symptom: 'Common Plant Pests (Flies, Webs, or Cotton Spots)',
    shortDescription: 'Tiny insects, webbing, or sticky residue on foliage or soil',
    category: 'pests',
    severity: 'Moderate',
    whatItMeans: 'Common indoor pests include fungus gnats (tiny soil flies), spider mites (tiny specks with fine webs), and mealybugs (white cottony clusters). They enter homes through open windows or new store-bought plants.',
    whatToCheck: [
      'Tiny fruit-fly-like bugs flying around soil: These are Fungus Gnats. They feed on decaying organic matter in constantly wet soil.',
      'Fine cobwebs under leaves and dusty speckles: These are Spider Mites, which love warm, dry indoor air.',
      'White cotton-like fuzzy clumps tucked into stem joints: These are Mealybugs.'
    ],
    whatToDo: [
      'Isolate the affected plant from other houseplants to prevent pests from spreading.',
      'For Fungus Gnats: Allow the top 2 inches of soil to dry out completely. Place yellow sticky traps near the soil to catch adults.',
      'For Mealybugs: Dip a cotton swab in 70% rubbing alcohol and dab directly onto each white bug to dissolve them instantly.',
      'For Spider Mites: Wipe down both sides of leaves with a damp cloth, then spray with neem oil or insecticidal soap diluted in water.'
    ],
    whatToAvoid: [
      'Do not spray oil or insecticidal soap on plants sitting in direct hot sunlight, which can burn leaves.',
      'Do not keep soil perpetually damp; let it dry out between waterings.'
    ],
    whenToSeekHelp: 'If an infestation covers an entire plant and home remedies do not stop it after 2 to 3 weeks.',
    relatedPlantIds: ['monstera', 'pothos', 'fiddle_leaf_fig', 'rubber_tree'],
    editorialMeta: {
      sourceTitle: 'University of California IPM — Houseplant Pests',
      sourceUrl: 'https://ipm.ucanr.edu/PMG/PESTNOTES/pn74139.html',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['pests', 'bugs', 'fungus gnats', 'spider mites', 'mealybugs', 'insects', 'webs', 'sticky']
  },
  {
    id: 'slow_growth',
    symptom: 'Slow Growth or No New Leaves',
    shortDescription: 'Plant has stopped growing or producing fresh shoots',
    category: 'light',
    severity: 'Low',
    whatItMeans: 'During autumn and winter, most houseplants naturally rest and slow down their growth. If growth stops during spring or summer, it is usually due to insufficient sunlight, cramped roots, or lack of nutrients.',
    whatToCheck: [
      'Check the season: Is it winter? If yes, slow growth is completely normal and healthy.',
      'Check the light: Has the plant been moved to a darker corner where it gets very little daylight?',
      'Check the roots: Turn the pot over. Are roots densely circling the inside or growing out of the drainage holes? (Rootbound).',
      'Check feeding: Has it been more than a year since the plant received fresh soil or diluted fertilizer?'
    ],
    whatToDo: [
      'Move the plant to a spot with brighter, indirect sunlight.',
      'In spring or summer, apply a gentle balanced plant food diluted to half strength once a month.',
      'If roots are tightly packed, repot in spring into a new pot that is 1 to 2 inches larger in diameter.'
    ],
    whatToAvoid: [
      'Do not force winter growth with heavy fertilizer; plants need their natural seasonal rest period.',
      'Do not jump into an oversized pot when repotting; excess wet soil around small roots causes rot.'
    ],
    whenToSeekHelp: 'If new leaves that do emerge are deformed, black, or quickly die off.',
    relatedPlantIds: ['monstera', 'zz_plant', 'snake_plant', 'rubber_tree'],
    editorialMeta: {
      sourceTitle: 'University of Minnesota Extension — Indoor Plant Growth & Dormancy',
      sourceUrl: 'https://extension.umn.edu/houseplants/caring-houseplants',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['slow growth', 'stunted', 'no new leaves', 'dormancy', 'rootbound', 'fertilizer', 'light']
  }
];

export const CARE_TOPIC_GUIDES: CareTopicGuide[] = [
  {
    id: 'watering_fundamentals',
    title: 'Watering 101: How to Water Without Guessing',
    plainHeading: 'How and when should you water your plant?',
    category: 'watering',
    iconName: 'Droplets',
    summary: 'The number one cause of houseplant problems is overwatering. Learn how to tell when your plant actually needs a drink using simple physical checks.',
    goldenRule: 'Never water on a rigid calendar schedule. Always check soil moisture with your finger first.',
    actionSteps: [
      {
        title: 'Step 1: The Finger Test',
        description: 'Push your index finger 1 to 2 inches deep into the soil. If it feels cool and damp with soil clinging to your skin, wait a few days. If it feels dry and warm, it is time to water.'
      },
      {
        title: 'Step 2: Lift the Pot (Weight Check)',
        description: 'Get familiar with how heavy your pot feels when freshly watered compared to when bone dry. A light pot usually needs water.'
      },
      {
        title: 'Step 3: Water Thoroughly',
        description: 'Pour water evenly over the soil surface until you see it drain out of the drainage holes at the bottom. This ensures deep roots receive moisture.'
      },
      {
        title: 'Step 4: Empty the Saucer',
        description: 'After 15 minutes, dump out any pooled water in the saucer. Houseplant roots need oxygen and will suffocate if they sit in standing water.'
      }
    ],
    thingsToAvoid: [
      'Don\'t give small sips of water every day; this creates shallow, weak roots.',
      'Don\'t use ice cubes to water tropical plants; ice-cold temperatures shock warm tropical roots.',
      'Don\'t leave pots sitting in puddles inside decorative cachepots.'
    ],
    beginnerAdvice: 'When in doubt, wait one more day. Most houseplants recover much faster from slight underwatering than from soggy overwatering.',
    editorialMeta: {
      sourceTitle: 'University of Maryland Extension — Watering Indoor Plants',
      sourceUrl: 'https://extension.umd.edu/resource/watering-indoor-plants/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['watering', 'finger test', 'drainage', 'bottom watering', 'overwatering', 'moisture']
  },
  {
    id: 'sunlight_basics',
    title: 'How Much Sunlight Does Your Plant Need?',
    plainHeading: 'Understanding light levels in your home',
    category: 'sunlight',
    iconName: 'Sun',
    summary: 'Light is food for plants through photosynthesis. Demystify terms like "bright indirect light" with simple real-world room examples.',
    goldenRule: 'Bright indirect light means the plant can see the open sky, but the sun cannot directly touch and scorch its leaves.',
    actionSteps: [
      {
        title: 'Direct Sunlight',
        description: 'Sunbeams shine directly through the glass and hit the leaves. Great for cacti, succulents, and citrus trees. Can sunburn thin-leaved tropicals.'
      },
      {
        title: 'Bright Indirect Light',
        description: 'The sweet spot for 90% of houseplants. A bright room near a window, or protected by a sheer white curtain. Your hand casts a soft, fuzzy shadow.'
      },
      {
        title: 'Medium to Low Light',
        description: 'Spots further away from windows, or north-facing rooms. Great for tolerant champions like Snake Plants, ZZ Plants, and Pothos.'
      },
      {
        title: 'The Shadow Test',
        description: 'Hold your hand 12 inches above a piece of paper where the plant sits. A sharp shadow means high/direct light. A soft fuzzy shadow means bright indirect light. A faint or absent shadow means low light.'
      }
    ],
    thingsToAvoid: [
      'Don\'t place tropical foliage in intense direct midday sun without acclimating them first.',
      'Don\'t keep plants in pitch-black rooms without supplemental plant grow lights.'
    ],
    beginnerAdvice: 'If your plant is stretching with long, thin, weak stems ("getting leggy"), it is reaching for more light. Move it closer to a window.',
    editorialMeta: {
      sourceTitle: 'Clemson Cooperative Extension — Indoor Plants: Light',
      sourceUrl: 'https://hgic.clemson.edu/factsheet/indoor-plants-light/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['sunlight', 'bright indirect', 'low light', 'window', 'shadow test', 'lighting', 'burn']
  },
  {
    id: 'soil_and_drainage',
    title: 'Which Soil Should You Use?',
    plainHeading: 'Soil that lets extra water drain away safely',
    category: 'soil',
    iconName: 'Layers',
    summary: 'Why outdoor garden dirt suffocates indoor plants, and how to choose an airy potting mix that keeps roots healthy and oxygenated.',
    goldenRule: 'Healthy roots need oxygen just as much as water. Soil must contain air pockets and drain quickly.',
    actionSteps: [
      {
        title: 'Why Garden Soil Fails Indoors',
        description: 'Dirt from your backyard turns into a dense, heavy brick inside a container. It compacts, traps water, and suffocates roots.'
      },
      {
        title: 'The Standard Indoor Houseplant Mix',
        description: 'Look for potting mixes containing peat moss or coco coir (for moisture retention) combined with perlite or pumice (for aeration and drainage).'
      },
      {
        title: 'Chunky Tropical Aroid Mix',
        description: 'For Monsteras and Philodendrons, add orchid bark and coarse perlite to create loose, chunky soil that mimics tree bark in the wild.'
      },
      {
        title: 'Cactus & Succulent Mix',
        description: 'Contains coarse sand, pumice, and gravel. Dries very quickly to prevent rot in desert plants.'
      }
    ],
    thingsToAvoid: [
      'Don\'t put rocks in the bottom of a pot without drainage holes; this raises the water table and actually causes root rot faster.',
      'Always pick pots that have real drainage holes.'
    ],
    beginnerAdvice: 'If water takes more than 10 seconds to soak into the soil and pools on top, the soil has become compacted. Aerate it gently with a chopstick.',
    editorialMeta: {
      sourceTitle: 'University of Illinois Extension — Potting Soil & Containers',
      sourceUrl: 'https://extension.illinois.edu/houseplants',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['soil', 'potting mix', 'perlite', 'drainage', 'aroid mix', 'succulent soil', 'aeration']
  },
  {
    id: 'repotting_safely',
    title: 'When and How to Repot Your Plant',
    plainHeading: 'Giving your plant room to grow without shocking it',
    category: 'repotting',
    iconName: 'RefreshCw',
    summary: 'Plants only need repotting every 1 to 2 years. Learn the telltale signs that your plant has outgrown its pot and how to transfer it safely.',
    goldenRule: 'When sizing up, choose a new pot only 1 to 2 inches larger in diameter than the current one.',
    actionSteps: [
      {
        title: 'Signs It Is Time to Repot',
        description: 'Roots are growing out of the bottom drainage holes, water runs straight through without soaking in, or the plant dries out every 2 days.'
      },
      {
        title: 'Choose the Right Pot Size',
        description: 'Moving a plant into a pot that is too large means extra soil holds excess water, which leads to root rot. Go up just 1 to 2 inches.'
      },
      {
        title: 'Best Timing: Spring and Summer',
        description: 'Repot during the active growing season when the plant has plenty of daylight to recover and grow fresh roots.'
      },
      {
        title: 'Gentle Step-by-Step Repotting',
        description: 'Gently loosen the root ball with your fingers, place fresh potting mix in the new pot, set the plant at the same depth as before, fill around the sides, and water lightly.'
      }
    ],
    thingsToAvoid: [
      'Don\'t yank a plant out by its stems; gently squeeze the sides of plastic nursery pots or slide a butter knife around the edge.',
      'Don\'t fertilize immediately after repotting; let fresh roots settle in for 4 weeks first.'
    ],
    beginnerAdvice: 'If your plant is happy, growing well, and holding moisture for a week, you don\'t need to repot yet! Many plants prefer being slightly snug.',
    editorialMeta: {
      sourceTitle: 'Clemson Cooperative Extension — Repotting Houseplants',
      sourceUrl: 'https://hgic.clemson.edu/factsheet/indoor-plants-repotting/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['repotting', 'pot size', 'rootbound', 'transplanting', 'spring', 'containers']
  },
  {
    id: 'pruning_and_cleaning',
    title: 'How and Why to Prune Your Houseplants',
    plainHeading: 'Trimming dead growth and encouraging bushier leaves',
    category: 'pruning',
    iconName: 'Scissors',
    summary: 'Pruning helps your plant conserve energy, removes yellowing leaves, and stimulates full, bushy growth rather than long skinny stems.',
    goldenRule: 'Always use clean, sharp shears or scissors, and cut just above a leaf node.',
    actionSteps: [
      {
        title: 'Step 1: Sanitize Your Tools',
        description: 'Wipe scissors or pruning shears with rubbing alcohol or wash with soapy water to avoid transferring plant bacteria.'
      },
      {
        title: 'Step 2: Remove Dying Foliage',
        description: 'Cut yellow, brown, or dry dead leaves off at the base of their stem. This frees up energy for new shoots.'
      },
      {
        title: 'Step 3: Cut Above a Leaf Node',
        description: 'A leaf node is the small bump where a leaf meets the stem. Cutting right above a node triggers dormant buds to produce fresh stems.'
      },
      {
        title: 'Step 4: Clean the Leaves',
        description: 'Dust blocks sunlight. Wipe leaves every month with a damp microfiber cloth to keep them breathing and absorbing light.'
      }
    ],
    thingsToAvoid: [
      'Don\'t remove more than 25% of a plant\'s foliage at one time.',
      'Don\'t use dull household kitchen scissors that crush plant stems.'
    ],
    beginnerAdvice: 'Healthy clippings from Pothos or Monstera don\'t have to be thrown away! Pop them into a glass of clean water to grow new baby plants.',
    editorialMeta: {
      sourceTitle: 'University of Minnesota Extension — Caring for Houseplants',
      sourceUrl: 'https://extension.umn.edu/houseplants/caring-houseplants',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['pruning', 'shears', 'trimming', 'dusting', 'leaf node', 'bushy growth', 'propagation']
  },
  {
    id: 'plant_nutrition_basics',
    title: 'Plant Food & Nutrition: How Much is Enough?',
    plainHeading: 'Understanding fertilizer without complicated chemistry',
    category: 'fertilizing',
    iconName: 'FlaskConical',
    summary: 'Plants make their own sugar from sunlight, but need soil nutrients (Nitrogen, Phosphorus, Potassium) to build strong stems and vibrant leaves.',
    goldenRule: 'Always read your fertilizer\'s product label first, dilute for indoor containers, and pause feeding during winter dormancy.',
    actionSteps: [
      {
        title: 'What N-P-K Numbers Mean',
        description: 'Nitrogen (N) makes lush green leaves. Phosphorus (P) supports strong roots and blooms. Potassium (K) keeps the entire plant hardy.'
      },
      {
        title: 'Follow Label Instructions & Dilute for Indoors',
        description: 'Read the manufacturer dilution rate on your bottle or package. Indoor potted plants often do best at 25%–50% of outdoor label rates.'
      },
      {
        title: 'Pre-Moisten Soil First',
        description: 'Never pour fertilizer into bone-dry soil; dry roots absorb concentrated salts too fast, causing root damage. Water lightly first.'
      },
      {
        title: 'Pause in Winter',
        description: 'When daylight hours decrease in autumn and winter, stop feeding completely until active new growth restarts in spring.'
      }
    ],
    thingsToAvoid: [
      'Don\'t think fertilizer can fix a dying plant; if a plant is struggling with rot or low light, fertilizer will make it worse.',
      'Never fertilize carnivorous plants (like Venus flytraps), which get all their food from bugs.'
    ],
    beginnerAdvice: 'Use the Label-Based Fertilizer Calculator in Fertilizer & Soil Tools to convert your exact bottle or powder instructions accurately.',
    editorialMeta: {
      sourceTitle: 'Clemson Cooperative Extension — Fertilizing Indoor Plants',
      sourceUrl: 'https://hgic.clemson.edu/factsheet/indoor-plants-fertilizing/',
      reviewStatus: 'reference_cited',
      lastReviewed: '2026-12-12',
      reviewer: 'Folicue Content Team (External Citation)',
      contentVersion: '2.0.0'
    },
    tags: ['fertilizer', 'plant food', 'npk', 'dilution', 'spring feeding', 'root burn', 'liquid nutrients']
  }
];

export interface CareRoutineStep {
  stepNumber: number;
  title: string;
  frequency: string;
  description: string;
  actionText: string;
  actionTab: 'garden' | 'calendar' | 'chat';
  icon: string;
}

export const CARE_ROUTINE_STEPS: CareRoutineStep[] = [
  {
    stepNumber: 1,
    title: 'Weekly Soil Check (The Finger Test)',
    frequency: 'Check weekly, water only when dry',
    description: 'Pick a consistent day to touch the soil of each plant. Only water the ones whose soil moisture check indicates they are ready.',
    actionText: 'Open Care Calendar',
    actionTab: 'calendar',
    icon: 'Droplets'
  },
  {
    stepNumber: 2,
    title: 'Add Houseplants to My Garden',
    frequency: 'Once per plant specimen',
    description: 'Track plant care logs, watering reminders, and health check-ins in Folicue so each plant has an accurate care history.',
    actionText: 'View My Garden',
    actionTab: 'garden',
    icon: 'Sprout'
  },
  {
    stepNumber: 3,
    title: 'Monthly Quarter-Turn for Balanced Growth',
    frequency: 'First weekend of every month',
    description: 'Plants naturally lean toward the window. Give each pot a 90-degree quarter turn each month so foliage grows evenly on all sides.',
    actionText: 'Set a Reminder',
    actionTab: 'calendar',
    icon: 'RefreshCw'
  },
  {
    stepNumber: 4,
    title: 'Ask Sage for Microclimate Advice',
    frequency: 'Whenever you notice unusual changes',
    description: 'Have a personalized question about your room, season, or humidity? Ask Sage, your botanical AI companion, for practical next steps.',
    actionText: 'Ask Sage AI',
    actionTab: 'chat',
    icon: 'Sparkles'
  }
];

// ---------------------------------------------------------------------------
// Interactive Guided Troubleshooting Decision Trees
// ---------------------------------------------------------------------------

export interface TroubleshootingOption {
  id: string;
  label: string;
  hint?: string;
}

export interface TroubleshootingQuestion {
  id: string;
  prompt: string;
  options: TroubleshootingOption[];
}

export interface TroubleshootingDiagnosis {
  id: string;
  title: string;
  likelihood: 'Most Plausible' | 'Possible' | 'Rule Out First';
  whyPlausible: string;
  leastRiskyNextStep: string;
  avoidDoing: string;
  escalateToPhotoOrSage: boolean;
  matchConditions: Record<string, string[]>;
}

export interface TroubleshootingFlow {
  problemId: string;
  title: string;
  intro: string;
  questions: TroubleshootingQuestion[];
  diagnoses: TroubleshootingDiagnosis[];
  fallbackDiagnosis: TroubleshootingDiagnosis;
}

export const TROUBLESHOOTING_FLOWS: TroubleshootingFlow[] = [
  {
    problemId: 'yellow_leaves',
    title: 'Yellow Leaves Diagnostic Guide',
    intro: 'Answer a few quick observations so we can narrow down the most plausible cause without guessing.',
    questions: [
      {
        id: 'location',
        prompt: 'Where are the yellow leaves located?',
        options: [
          { id: 'bottom', label: 'Oldest leaves at the bottom/base' },
          { id: 'top_new', label: 'New or upper leaves near the top' },
          { id: 'all_over', label: 'Scattered across the whole plant' }
        ]
      },
      {
        id: 'soil',
        prompt: 'What does the soil feel like 2 inches down?',
        options: [
          { id: 'wet', label: 'Wet, soggy, or waterlogged' },
          { id: 'damp', label: 'Lightly damp / cool' },
          { id: 'bone_dry', label: 'Completely dry / pulling from pot edges' }
        ]
      },
      {
        id: 'texture',
        prompt: 'What is the texture of the yellow leaves?',
        options: [
          { id: 'soft', label: 'Soft, limp, or mushy' },
          { id: 'crispy', label: 'Dry, papery, or crispy' }
        ]
      },
      {
        id: 'recent_change',
        prompt: 'Have you changed watering, light, or placement recently?',
        options: [
          { id: 'yes_moved', label: 'Yes — moved spot or repotted recently' },
          { id: 'yes_fed', label: 'Yes — fertilized recently' },
          { id: 'no_change', label: 'No recent changes' }
        ]
      }
    ],
    diagnoses: [
      {
        id: 'overwatering_root_stress',
        title: 'Excess Moisture / Early Root Stress',
        likelihood: 'Most Plausible',
        whyPlausible: 'Wet soil paired with soft yellowing leaves strongly points to oxygen-starved roots from excess water or poor drainage.',
        leastRiskyNextStep: 'Pause watering immediately, empty any saucer water, and gently aerate the top inch of soil with a chopstick. Check drainage holes.',
        avoidDoing: 'Do not fertilize or water again until the top 2–3 inches dry out.',
        escalateToPhotoOrSage: true,
        matchConditions: {
          soil: ['wet'],
          texture: ['soft']
        }
      },
      {
        id: 'underwatering_stress',
        title: 'Dehydration / Underwatering Stress',
        likelihood: 'Most Plausible',
        whyPlausible: 'Bone-dry soil with dry or crispy yellowing leaves indicates the plant is shedding older foliage to conserve moisture.',
        leastRiskyNextStep: 'Water slowly and thoroughly until runoff exits the drainage holes (or bottom-water for 20 minutes if soil is hydrophobic).',
        avoidDoing: 'Do not fertilize bone-dry soil—rehydrate first.',
        escalateToPhotoOrSage: false,
        matchConditions: {
          soil: ['bone_dry'],
          texture: ['crispy']
        }
      },
      {
        id: 'natural_senescence',
        title: 'Natural Lower Leaf Aging',
        likelihood: 'Possible',
        whyPlausible: 'When only 1–2 oldest bottom leaves yellow while soil is lightly damp and new growth looks healthy, plants are often retiring old leaves.',
        leastRiskyNextStep: 'Leave soil alone if still damp, monitor upper foliage for 7 days, and snip off fully yellowed lower leaves with clean scissors.',
        avoidDoing: 'Do not overcorrect by repotting or changing watering drastically if upper growth is healthy.',
        escalateToPhotoOrSage: false,
        matchConditions: {
          location: ['bottom'],
          soil: ['damp']
        }
      },
      {
        id: 'acclimation_or_salt_stress',
        title: 'Acclimation Shock or Fertilizer Salt Stress',
        likelihood: 'Possible',
        whyPlausible: 'Recent relocation, repotting, or feeding can temporarily trigger chlorosis while roots adjust.',
        leastRiskyNextStep: 'Keep the plant in one steady bright-indirect spot and flush the pot with plain water if fertilizer was recently applied.',
        avoidDoing: 'Do not move the plant repeatedly or apply more plant food.',
        escalateToPhotoOrSage: true,
        matchConditions: {
          recent_change: ['yes_moved', 'yes_fed']
        }
      }
    ],
    fallbackDiagnosis: {
      id: 'yellow_general_check',
      title: 'Mixed Signals — Inspect Soil & Roots First',
      likelihood: 'Rule Out First',
      whyPlausible: 'Multiple factors (light, drainage, nutrient uptake, or pests) can cause yellowing when observations don\'t match a single pattern.',
      leastRiskyNextStep: 'Check underside of leaves for tiny pests, verify pot drainage holes are clear, and upload a photo to Plant Analysis for closer inspection.',
      avoidDoing: 'Avoid applying fertilizer until the root cause is clear.',
      escalateToPhotoOrSage: true,
      matchConditions: {}
    }
  },
  {
    problemId: 'brown_leaf_tips',
    title: 'Brown Tips & Crispy Edges Diagnostic Guide',
    intro: 'Narrow down whether dry air, tap-water minerals, or inconsistent watering is causing crispy edges.',
    questions: [
      {
        id: 'environment',
        prompt: 'Is the plant near a heat vent, radiator, or AC draft?',
        options: [
          { id: 'yes_draft', label: 'Yes — near heating/AC or dry air' },
          { id: 'no_draft', label: 'No — moderate room airflow' }
        ]
      },
      {
        id: 'water_source',
        prompt: 'What water or fertilizer have you used recently?',
        options: [
          { id: 'hard_tap', label: 'Unfiltered tap water / recent fertilizer' },
          { id: 'filtered', label: 'Filtered, distilled, or rainwater' }
        ]
      },
      {
        id: 'spread',
        prompt: 'Are brown areas only at the tips, or spreading with a yellow halo?',
        options: [
          { id: 'tips_only', label: 'Just dry tips or thin edges' },
          { id: 'yellow_halo', label: 'Dark spots with a yellow halo in leaf centers' }
        ]
      }
    ],
    diagnoses: [
      {
        id: 'fungal_spot_check',
        title: 'Possible Fungal/Bacterial Leaf Spot',
        likelihood: 'Rule Out First',
        whyPlausible: 'Brown lesions in the center of leaves surrounded by a yellow halo can indicate a fungal or bacterial issue rather than dry air.',
        leastRiskyNextStep: 'Isolate the plant, keep water off the leaves, improve air circulation, and upload a photo to Plant Analysis.',
        avoidDoing: 'Do not mist the foliage.',
        escalateToPhotoOrSage: true,
        matchConditions: { spread: ['yellow_halo'] }
      },
      {
        id: 'low_humidity_tips',
        title: 'Low Humidity / Desiccating Airflow',
        likelihood: 'Most Plausible',
        whyPlausible: 'Warm vents and dry indoor air pull moisture from leaf tips faster than roots can replace it.',
        leastRiskyNextStep: 'Move the plant at least 3–4 feet away from vents/radiators and group plants or use a humidifier.',
        avoidDoing: 'Do not mist late at night.',
        escalateToPhotoOrSage: false,
        matchConditions: { environment: ['yes_draft'], spread: ['tips_only'] }
      },
      {
        id: 'mineral_salt_buildup',
        title: 'Tap Water Minerals or Fertilizer Salt Buildup',
        likelihood: 'Possible',
        whyPlausible: 'Sensitive tropicals (Spider Plant, Peace Lily) accumulate fluoride and dissolved salts at leaf tips.',
        leastRiskyNextStep: 'Flush the pot thoroughly with filtered or rainwater to leach excess salts, and switch to filtered water going forward.',
        avoidDoing: 'Do not apply full-strength fertilizer.',
        escalateToPhotoOrSage: false,
        matchConditions: { water_source: ['hard_tap'], spread: ['tips_only'] }
      }
    ],
    fallbackDiagnosis: {
      id: 'tips_general',
      title: 'Mild Moisture Consistency Imbalance',
      likelihood: 'Possible',
      whyPlausible: 'Occasional brown tips often reflect minor drying cycles between waterings.',
      leastRiskyNextStep: 'Check soil moisture a day or two earlier than usual and trim only the dead brown edge with clean scissors.',
      avoidDoing: 'Avoid cutting into healthy green tissue.',
      escalateToPhotoOrSage: false,
      matchConditions: {}
    }
  },
  {
    problemId: 'drooping_leaves',
    title: 'Drooping or Wilting Leaves Diagnostic Guide',
    intro: 'Both thirsty plants and waterlogged plants droop. Check soil weight and moisture first.',
    questions: [
      {
        id: 'soil_state',
        prompt: 'What does the soil feel like right now?',
        options: [
          { id: 'dry_light', label: 'Dry and pot feels very light' },
          { id: 'wet_heavy', label: 'Wet/damp and pot feels heavy' }
        ]
      },
      {
        id: 'recovery',
        prompt: 'If you watered recently, did the plant perk up within 6 hours?',
        options: [
          { id: 'yes_perked', label: 'Haven\'t watered yet / usually perks up' },
          { id: 'no_recovery', label: 'Still drooping after watering' }
        ]
      }
    ],
    diagnoses: [
      {
        id: 'thirsty_turgor_loss',
        title: 'Thirsty Plant (Low Turgor Pressure)',
        likelihood: 'Most Plausible',
        whyPlausible: 'Dry soil and a light pot indicate the plant simply needs water to restore cell pressure.',
        leastRiskyNextStep: 'Water thoroughly until it drains from the bottom, or bottom-water for 20 minutes if water runs straight down the sides.',
        avoidDoing: 'Do not water just a tiny splash on top.',
        escalateToPhotoOrSage: false,
        matchConditions: { soil_state: ['dry_light'] }
      },
      {
        id: 'root_rot_wilt',
        title: 'Root Rot / Oxygen-Starved Roots',
        likelihood: 'Most Plausible',
        whyPlausible: 'When soil is wet and the plant stays wilted, damaged roots can no longer transport water up the stems.',
        leastRiskyNextStep: 'Slide the root ball out gently to inspect roots. Trim brown, mushy, foul-smelling roots and repot into fresh, airy mix.',
        avoidDoing: 'Do not add more water to already wet soil.',
        escalateToPhotoOrSage: true,
        matchConditions: { soil_state: ['wet_heavy'], recovery: ['no_recovery'] }
      }
    ],
    fallbackDiagnosis: {
      id: 'droop_check_roots',
      title: 'Check Root Health & Drainage',
      likelihood: 'Rule Out First',
      whyPlausible: 'Persistent wilting despite damp soil warrants a quick root and temperature check.',
      leastRiskyNextStep: 'Check for cold drafts, inspect drainage holes, and consult Sage or Plant Analysis if stems remain limp after 24 hours.',
      avoidDoing: 'Do not fertilize a wilted plant.',
      escalateToPhotoOrSage: true,
      matchConditions: {}
    }
  },
  {
    problemId: 'common_pests',
    title: 'Pest Identification & Safe Next Step',
    intro: 'Identify what you see on the soil or leaves so you can treat the right pest.',
    questions: [
      {
        id: 'appearance',
        prompt: 'What do you see on the plant or soil?',
        options: [
          { id: 'gnats', label: 'Tiny dark flies hovering near wet soil' },
          { id: 'webs', label: 'Fine webbing & dusty speckles under leaves' },
          { id: 'cotton', label: 'White cottony clumps in stem joints' }
        ]
      }
    ],
    diagnoses: [
      {
        id: 'fungus_gnats',
        title: 'Fungus Gnats',
        likelihood: 'Most Plausible',
        whyPlausible: 'Small flies around soil thrive in continuously damp potting mix.',
        leastRiskyNextStep: 'Let the top 2 inches of soil dry completely between waterings and place yellow sticky traps near the soil surface.',
        avoidDoing: 'Do not keep the top layer of soil constantly wet.',
        escalateToPhotoOrSage: false,
        matchConditions: { appearance: ['gnats'] }
      },
      {
        id: 'spider_mites',
        title: 'Spider Mites',
        likelihood: 'Most Plausible',
        whyPlausible: 'Fine webbing and stippled leaves are classic signs of spider mites, especially in warm, dry air.',
        leastRiskyNextStep: 'Isolate the plant, rinse/wipe both sides of leaves with a damp cloth, and apply diluted insecticidal soap or neem oil out of direct sun.',
        avoidDoing: 'Do not spray oils on plants in direct sunlight.',
        escalateToPhotoOrSage: true,
        matchConditions: { appearance: ['webs'] }
      },
      {
        id: 'mealybugs',
        title: 'Mealybugs',
        likelihood: 'Most Plausible',
        whyPlausible: 'White fuzzy clusters tucked into leaf axils are characteristic of mealybugs.',
        leastRiskyNextStep: 'Isolate the plant and dab visible clusters directly with a cotton swab dipped in 70% rubbing alcohol; repeat weekly for 3 weeks.',
        avoidDoing: 'Do not leave the plant touching neighboring houseplants.',
        escalateToPhotoOrSage: true,
        matchConditions: { appearance: ['cotton'] }
      }
    ],
    fallbackDiagnosis: {
      id: 'pest_photo',
      title: 'Isolate & Capture a Close-Up Photo',
      likelihood: 'Rule Out First',
      whyPlausible: 'Accurate pest ID prevents using the wrong treatment.',
      leastRiskyNextStep: 'Move the plant away from others and use Plant Analysis to inspect a close-up photo.',
      avoidDoing: 'Do not apply harsh broad-spectrum chemicals indoors without identifying the pest.',
      escalateToPhotoOrSage: true,
      matchConditions: {}
    }
  },
  {
    problemId: 'slow_growth',
    title: 'Slow Growth Diagnostic Guide',
    intro: 'Determine whether your plant is naturally resting for winter or needs better light or root space.',
    questions: [
      {
        id: 'season_light',
        prompt: 'What is the current season and light level?',
        options: [
          { id: 'winter_low', label: 'Autumn/Winter or dim corner' },
          { id: 'spring_bright', label: 'Spring/Summer in bright indirect light' }
        ]
      },
      {
        id: 'roots',
        prompt: 'Are roots circling tightly or poking out of drainage holes?',
        options: [
          { id: 'rootbound', label: 'Yes — roots are packed or emerging' },
          { id: 'roomy', label: 'No — plenty of soil space' }
        ]
      }
    ],
    diagnoses: [
      {
        id: 'seasonal_dormancy',
        title: 'Normal Seasonal Rest / Low Light Slowdown',
        likelihood: 'Most Plausible',
        whyPlausible: 'Shorter winter days or dim corners naturally pause new leaf production.',
        leastRiskyNextStep: 'Reduce watering frequency, skip fertilizer until spring, and optionally move closer to a bright window.',
        avoidDoing: 'Do not force growth with heavy fertilizer in winter.',
        escalateToPhotoOrSage: false,
        matchConditions: { season_light: ['winter_low'] }
      },
      {
        id: 'rootbound_needs_repot',
        title: 'Rootbound Container',
        likelihood: 'Most Plausible',
        whyPlausible: 'Tightly packed roots have exhausted space and nutrients during active growth.',
        leastRiskyNextStep: 'In spring or summer, step up to a pot just 1–2 inches wider with fresh potting mix.',
        avoidDoing: 'Do not jump into a huge pot more than 2 inches larger.',
        escalateToPhotoOrSage: false,
        matchConditions: { roots: ['rootbound'] }
      }
    ],
    fallbackDiagnosis: {
      id: 'light_or_feeding',
      title: 'Evaluate Light & Gentle Spring Feeding',
      likelihood: 'Possible',
      whyPlausible: 'During active spring/summer months, stagnant growth usually reflects insufficient light or depleted soil nutrients.',
      leastRiskyNextStep: 'Move to brighter indirect light and use the Label-Based Fertilizer Calculator at 25%–50% strength during active growth.',
      avoidDoing: 'Do not over-fertilize.',
      escalateToPhotoOrSage: false,
      matchConditions: {}
    }
  }
];

export function evaluateTroubleshooting(
  flow: TroubleshootingFlow,
  answers: Record<string, string>
): TroubleshootingDiagnosis[] {
  const scored = flow.diagnoses
    .map((diag) => {
      const entries = Object.entries(diag.matchConditions);
      if (entries.length === 0) return { diag, matches: 0, total: 0 };
      let matches = 0;
      for (const [qId, expectedOpts] of entries) {
        if (answers[qId] && expectedOpts.includes(answers[qId])) {
          matches += 1;
        }
      }
      return { diag, matches, total: entries.length };
    })
    .filter((item) => item.matches > 0)
    .sort((a, b) => b.matches - a.matches);

  if (scored.length === 0) {
    return [flow.fallbackDiagnosis];
  }
  return scored.map((s) => s.diag);
}

// ---------------------------------------------------------------------------
// Search Engine (Common names, Scientific names, Synonyms, Symptoms, Tags)
// ---------------------------------------------------------------------------

export interface SearchResultItem {
  type: 'plant' | 'problem' | 'topic';
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: string;
  snippet: string;
  data: PlantSpeciesGuide | PlantProblemGuide | CareTopicGuide;
}

export function searchPlantCareContent(query: string): SearchResultItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const matchesAllTokens = (haystack: string): boolean => {
    const lower = haystack.toLowerCase();
    return lower.includes(q) || (tokens.length > 1 && tokens.every((t) => lower.includes(t)));
  };

  const results: SearchResultItem[] = [];

  // 1. Search Plants
  for (const plant of PLANT_SPECIES_GUIDES) {
    const searchableText = [
      plant.commonName,
      plant.scientificName,
      plant.family,
      plant.summary,
      ...plant.synonyms,
      ...plant.commonSymptoms,
      ...plant.tags,
      plant.lightRequirement.plainDescription,
      plant.wateringGuidance.plainDescription,
      plant.toxicity.petSafe ? 'pet safe non toxic cat safe dog safe' : 'toxic'
    ].join(' ');

    if (matchesAllTokens(searchableText)) {
      results.push({
        type: 'plant',
        id: plant.id,
        title: plant.commonName,
        subtitle: plant.scientificName,
        badge: plant.difficulty,
        badgeColor: plant.difficulty === 'Beginner Friendly' ? 'emerald' : 'amber',
        snippet: plant.summary,
        data: plant
      });
    }
  }

  // 2. Search Problems & Symptoms
  for (const problem of PLANT_PROBLEM_GUIDES) {
    const searchableText = [
      problem.symptom,
      problem.shortDescription,
      problem.whatItMeans,
      ...problem.tags,
      ...problem.whatToCheck,
      ...problem.whatToDo
    ].join(' ');

    if (matchesAllTokens(searchableText)) {
      results.push({
        type: 'problem',
        id: problem.id,
        title: problem.symptom,
        subtitle: `Plant Problem • ${problem.category.toUpperCase()}`,
        badge: `${problem.severity} Severity`,
        badgeColor: problem.severity === 'High' ? 'rose' : problem.severity === 'Moderate' ? 'amber' : 'emerald',
        snippet: problem.whatItMeans,
        data: problem
      });
    }
  }

  // 3. Search Core Topics
  for (const topic of CARE_TOPIC_GUIDES) {
    const searchableText = [
      topic.title,
      topic.plainHeading,
      topic.summary,
      topic.goldenRule,
      ...topic.tags,
      ...topic.actionSteps.map((s) => `${s.title} ${s.description}`)
    ].join(' ');

    if (matchesAllTokens(searchableText)) {
      results.push({
        type: 'topic',
        id: topic.id,
        title: topic.title,
        subtitle: topic.plainHeading,
        badge: topic.category.toUpperCase(),
        badgeColor: 'emerald',
        snippet: topic.goldenRule,
        data: topic
      });
    }
  }

  return results;
}
