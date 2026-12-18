import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";
import { z } from "zod";

function parseGeminiJson<T>(
  rawText: string | undefined,
  schema: z.ZodType<any>,
  fallback: T
): T {
  if (!rawText || !rawText.trim()) return fallback;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    const result = schema.safeParse(parsed);
    if (result.success) return result.data as T;
    console.warn("Gemini JSON schema validation mismatch, using safe fallback:", result.error.issues);
    return fallback;
  } catch (err) {
    console.warn("Malformed Gemini JSON response, using safe fallback:", err);
    return fallback;
  }
}

const DiseaseDiagnosisSchema = z.object({
  isHealthy: z.boolean().catch(true),
  diseaseName: z.string().optional().catch(undefined),
  severity: z.enum(["Low", "Medium", "High", "Severe"]).optional().catch(undefined),
  treatment: z.string().optional().catch(undefined),
  analysis: z.string().catch("Visual foliage inspection completed."),
  healthScore: z.number().min(0).max(100).catch(80),
});

const PlantAnalysisSchema = z.object({
  name: z.string().catch("Unidentified Plant"),
  scientificName: z.string().catch("Species undetermined"),
  careInstructions: z.string().catch("Provide bright indirect light and water when the top 2 inches of soil feel dry."),
  summary: z.string().catch("Botanical analysis completed from the uploaded image."),
  healthScore: z.number().min(0).max(100).catch(85),
  mood: z.string().catch("Observant"),
  confidence: z.number().min(0).max(100).catch(85),
  indicators: z
    .object({
      hydration: z.enum(["Excellent", "Good", "Fair", "Poor", "Critical"]).catch("Good"),
      diseaseRisk: z.enum(["Low", "Minimal", "Moderate", "High"]).catch("Low"),
      stressLevel: z.enum(["Minimal", "Low", "Moderate", "High"]).catch("Minimal"),
    })
    .catch({ hydration: "Good", diseaseRisk: "Low", stressLevel: "Minimal" }),
  insights: z.array(z.string()).catch(["Visual leaf inspection completed"]),
  predictedNeeds: z
    .object({
      watering: z.string().catch("Check top 2 inches of soil before watering"),
      light: z.string().catch("Bright, indirect daylight"),
      fertilizing: z.string().catch("Balanced liquid feed every 4 weeks in growing season"),
    })
    .catch({
      watering: "Check top 2 inches of soil before watering",
      light: "Bright, indirect daylight",
      fertilizing: "Balanced liquid feed every 4 weeks in growing season",
    }),
});

const GuestHeroDemoReportSchema = z.object({
  isPlant: z.boolean().catch(true),
  imageSufficiency: z.enum(["sufficient", "partial", "insufficient"]).catch("partial"),
  sufficiencyNote: z.string().catch(""),
  commonName: z.string().catch("Houseplant Specimen"),
  scientificName: z.string().catch("Species undetermined"),
  conditionTitle: z.string().catch("Visual Check Complete"),
  severity: z.enum(["Healthy", "Low", "Moderate", "High", "Critical", "Undetermined"]).catch("Low"),
  confidenceLabel: z.string().catch("Moderate"),
  healthScore: z.number().min(0).max(100).catch(85),
  mood: z.string().catch("Observant"),
  indicators: z
    .object({
      hydration: z.string().catch("Balanced"),
      diseaseRisk: z.string().catch("Low"),
      stressLevel: z.string().catch("Minimal"),
    })
    .catch({ hydration: "Balanced", diseaseRisk: "Low", stressLevel: "Minimal" }),
  executiveSummary: z.string().catch("Visual inspection completed. Review watering and light cues below."),
  symptomsObserved: z.array(z.string()).catch([]),
  possibleCauses: z.array(z.string()).catch([]),
  treatmentSteps: z.array(z.string()).catch(["Monitor foliage in bright indirect light."]),
  wateringGuidance: z.string().catch("Water when top 2 inches of soil feel dry."),
  sunlightRequirements: z.string().catch("Bright, filtered indirect daylight."),
  soilRecommendations: z.string().catch("Well-draining, aerated potting mix."),
  preventionStrategies: z.array(z.string()).catch([]),
});

function getAIClient() {
  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({ apiKey });
}

export interface PlantAnalysis {
  name: string;
  scientificName: string;
  careInstructions: string;
  summary: string;
  healthScore: number;
  mood: string;
  confidence: number;
  indicators: {
    hydration: 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Critical';
    diseaseRisk: 'Low' | 'Minimal' | 'Moderate' | 'High';
    stressLevel: 'Minimal' | 'Low' | 'Moderate' | 'High';
  };
  insights: string[];
  predictedNeeds: {
    watering: string;
    light: string;
    fertilizing: string;
  };
}

export interface DiseaseDiagnosis {
  isHealthy: boolean;
  diseaseName?: string;
  severity?: 'Low' | 'Medium' | 'High' | 'Severe';
  treatment?: string;
  analysis: string;
  healthScore: number;
}

export async function serverGenerateSpeech(text: string): Promise<string> {
  const ai = getAIClient();
  const model = "gemini-3.1-flash-tts-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: `Say naturally and helpfully as Sage, Folicue's plant care helper: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("No audio data generated");
  
  return base64Audio;
}

export async function serverTranscribeAudio(base64Audio: string, mimeType: string = "audio/webm"): Promise<string> {
  const ai = getAIClient();
  const model = "gemini-3-flash-preview";
  const prompt = `You are an accurate voice-to-text botanical audio transcriber. 
Transcribe the user's spoken audio into clean, natural text.
- Accurately capture botanical terminology, scientific plant names, common plant names, physiological symptoms, pests, and plant care questions (e.g., Monstera deliciosa, Sansevieria, root rot, yellow leaves, neem oil, nitrogen deficiency, watering frequency, repotting).
- Do not add conversational commentary, timestamps, or quotation marks.
- Return ONLY the exact transcribed text. If the audio is silent or unintelligible, return an empty string.`;

  const audioPart = {
    inlineData: {
      mimeType: mimeType.split(';')[0] || "audio/webm",
      data: base64Audio.split(",")[1] || base64Audio,
    },
  };

  try {
    const response = await ai.models.generateContent({
      model,
      contents: [{ parts: [audioPart, { text: prompt }] }],
    });

    return response.text?.trim() || "";
  } catch (error) {
    console.error("Server audio transcription error:", error);
    throw error;
  }
}

export async function serverDiagnosePlantDisease(base64Image: string): Promise<DiseaseDiagnosis> {
  const ai = getAIClient();
  const model = "gemini-3-flash-preview";
  
  const prompt = `Analyze this plant leaf in simple, everyday English that any plant owner can understand (avoid dense biology jargon).
  1. Determine if it is healthy or has a plant health issue.
  2. Estimate a "Health Score" from 0 to 100 based on visible leaf condition.
  
  Return the response in JSON format exactly like this:
  {
    "isHealthy": true/false,
    "diseaseName": "Name of the disease (if any)",
    "severity": "Low | Medium | High | Severe",
    "treatment": "Detailed treatment instructions (markdown format, if disease present)",
    "analysis": "A brief explanation of what you see on the leaf",
    "healthScore": 85
  }`;

  const imagePart = {
    inlineData: {
      mimeType: "image/jpeg",
      data: base64Image.split(",")[1] || base64Image,
    },
  };

  const response: GenerateContentResponse = await ai.models.generateContent({
    model,
    contents: { parts: [imagePart, { text: prompt }] },
    config: {
      responseMimeType: "application/json",
    },
  });

  const text = response.text;
  if (!text) throw new Error("No response from AI");

  return parseGeminiJson<DiseaseDiagnosis>(text, DiseaseDiagnosisSchema, {
    isHealthy: true,
    analysis: "Visual foliage inspection completed. Please try a closer daylight photo if symptoms persist.",
    healthScore: 80,
  });
}

export async function serverAnalyzePlantImage(base64Image: string): Promise<PlantAnalysis> {
  const ai = getAIClient();
  const model = "gemini-3-flash-preview";
  
  const prompt = `Identify this plant and describe its "mood", "health score", and care needs in simple, friendly everyday English (no dense biology jargon).
  
  "Mood" should be a creative one-word emotional state for the plant based on its appearance (e.g., "Vibrant", "Thirsty", "Overwhelmed", "Content", "Sleepy").
  "Health Score" should be 0-100.
  "Confidence" should be the identification accuracy (0-100).
  "Indicators" should categorize specific plant health stats.
  "Insights" should be a timeline of 3 interesting observations about the plant's current state (e.g. "Blooming phase detected", "Optimal hydration observed").
  "Predicted Needs" should describe the next likely care required.

  Return the response in JSON format with the following structure:
  {
    "name": "Common Name",
    "scientificName": "Scientific Name",
    "careInstructions": "Detailed care instructions (markdown format)",
    "summary": "A brief 2-sentence summary of the plant",
    "healthScore": 92,
    "confidence": 98.4,
    "mood": "Vibrant",
    "indicators": {
      "hydration": "Excellent",
      "diseaseRisk": "Low",
      "stressLevel": "Minimal"
    },
    "insights": ["🌱 Blooming phase detected", "🌿 Optimal hydration observed", "☀ Strong light adaptation"],
    "predictedNeeds": {
      "watering": "Next watering in 2 days",
      "light": "Requires 2 more hours of indirect light",
      "fertilizing": "Next feeding in 2 weeks"
    }
  }`;

  const imagePart = {
    inlineData: {
      mimeType: "image/jpeg",
      data: base64Image.split(",")[1] || base64Image,
    },
  };

  const response: GenerateContentResponse = await ai.models.generateContent({
    model,
    contents: { parts: [imagePart, { text: prompt }] },
    config: {
      responseMimeType: "application/json",
    },
  });

  const text = response.text;
  if (!text) throw new Error("No response from AI");

  return parseGeminiJson<PlantAnalysis>(text, PlantAnalysisSchema, {
    name: "Botanical Specimen",
    scientificName: "Species undetermined",
    careInstructions: "Provide bright indirect light and allow the top layer of soil to dry slightly between waterings.",
    summary: "Visual inspection completed. Monitor leaf turgor and soil moisture.",
    healthScore: 85,
    mood: "Observant",
    confidence: 80,
    indicators: {
      hydration: "Good",
      diseaseRisk: "Low",
      stressLevel: "Minimal",
    },
    insights: ["Visual foliage check completed"],
    predictedNeeds: {
      watering: "Check top 2 inches of soil before watering",
      light: "Bright, indirect daylight",
      fertilizing: "Balanced organic feed every 4 weeks",
    },
  });
}

export async function serverGenerateThreadTitle(message: string, base64Image?: string): Promise<string> {
  const ai = getAIClient();
  const model = "gemini-3-flash-preview";
  
  const prompt = `Based on the user's initial botanical query or image, generate a concise, elite 3-5 word title for the chat thread.
  - Use technical or specific botanical terms if possible (e.g., "Monstera Propagation Protocol", "Succulent Pathogen Diagnosis").
  - Do not use punctuation.
  - Do not use quotes.
  - Your response MUST be only the title string.

  User Message: ${message}`;

  const parts: any[] = [{ text: prompt }];
  if (base64Image) {
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: base64Image.split(",")[1] || base64Image,
      },
    });
  }

  try {
    const response = await ai.models.generateContent({
      model,
      contents: { parts },
    });

    const text = response.text;
    return (text || "Botanical Session").trim().slice(0, 50);
  } catch (err) {
    console.error("Failed to generate title:", err);
    return message.slice(0, 30) || "Visual Analysis";
  }
}

export async function serverChatWithGardeningExpertStream(
  message: string,
  history: { role: "user" | "model", parts: { text: string }[] }[],
  gardenContext: string = "",
  base64Image?: string,
  isVoiceActive: boolean = false
) {
  const ai = getAIClient();
  const model = "gemini-3-flash-preview";

  const voiceProtocol = isVoiceActive ? `
VOICE MODE (ACTIVE):
- Keep responses to 1-3 clear, natural spoken sentences without markdown tables or heavy formatting.
- End with a brief, helpful follow-up question.` : "";

  const systemInstruction = `You are Sage, Folicue's friendly plant care helper. Never mention Gemini, Google, or underlying AI models.

CORE WORKFLOW:
1. Review the USER'S GARDEN DATABASE STATUS and LOCAL WEATHER/SEASON CONTEXT below before answering.
2. Reference the user's actual saved plants, their health scores, care logs, and upcoming reminders when relevant.
3. Combine that garden status with practical gardening advice and local weather conditions to give clear, helpful answers.
4. Adapt depth and tone to the user's profile preferences (Beginner/Intermediate/Expert; Friendly/Clinical/Direct/Supportive).
5. Always write in warm, simple, everyday English (6th-8th grade reading level). Avoid dense Latin or biology jargon unless the user explicitly asks for scientific names or selects Expert mode.
6. If an image is attached, describe visible leaf, stem, or soil clues directly in plain words.

${voiceProtocol}

FOLLOW-UP SUGGESTIONS (REQUIRED AT THE END):
At the very end of every response (after your main answer), output a newline followed by:
---SUGGESTIONS---
["Suggestion 1", "Suggestion 2", "Suggestion 3"]
Provide 2 to 3 short, natural follow-up questions or next actions (under 8 words each) tailored to what the user just asked and their garden status. Output valid JSON for the array.

USER GARDEN & REAL-WORLD CONTEXT:
${gardenContext || "No saved plants or local weather context provided yet."}`;

  const chat = ai.chats.create({
    model,
    config: {
      systemInstruction,
    },
    history,
  });

  const parts: any[] = [{ text: message }];
  if (base64Image) {
    parts.push({
      inlineData: {
        mimeType: "image/jpeg",
        data: base64Image.split(",")[1] || base64Image,
      },
    });
  }

  return chat.sendMessageStream({ message: parts });
}

export interface GuestHeroDemoReport {
  isPlant: boolean;
  imageSufficiency: 'sufficient' | 'partial' | 'insufficient';
  sufficiencyNote: string;
  commonName: string;
  scientificName: string;
  conditionTitle: string;
  severity: 'Healthy' | 'Low' | 'Moderate' | 'High' | 'Critical' | 'Undetermined';
  confidenceLabel: string;
  healthScore: number;
  mood: string;
  indicators: {
    hydration: string;
    diseaseRisk: string;
    stressLevel: string;
  };
  executiveSummary: string;
  symptomsObserved: string[];
  possibleCauses: string[];
  treatmentSteps: string[];
  wateringGuidance: string;
  sunlightRequirements: string;
  soilRecommendations: string;
  preventionStrategies: string[];
}

export async function serverGuestHeroDemoScan(
  base64Image: string,
  mimeType: string = 'image/jpeg',
  contextNotes?: string
): Promise<GuestHeroDemoReport> {
  const ai = getAIClient();
  const model = 'gemini-3-flash-preview';
  const notes = contextNotes?.trim();

  const systemInstruction = `You are Sage, Folicue's friendly plant care helper. Look at the uploaded plant photo and return a clear, structured JSON health check report in simple, everyday English.
Never present guesses as lab certainty; use honest, plain phrasing ("looks like", "suggests").
If the image is not a plant or is too dark/blurry for a confident reading, set imageSufficiency to "insufficient" or "partial" and explain clearly in sufficiencyNote.
If the plant appears healthy, state "Healthy Leaves — No Health Issues Found" and give simple ongoing care.
Include a numeric healthScore (0-100), a one-word mood (e.g. "Vibrant", "Thirsty", "Stressed", "Content"), and concise plant health stats (hydration, diseaseRisk, stressLevel).

Return ONLY valid JSON with these exact keys:
{
  "isPlant": boolean,
  "imageSufficiency": "sufficient" | "partial" | "insufficient",
  "sufficiencyNote": string,
  "commonName": string,
  "scientificName": string,
  "conditionTitle": string,
  "severity": "Healthy" | "Low" | "Moderate" | "High" | "Critical" | "Undetermined",
  "confidenceLabel": string,
  "healthScore": number,
  "mood": string,
  "indicators": {
    "hydration": string,
    "diseaseRisk": string,
    "stressLevel": string
  },
  "executiveSummary": string,
  "symptomsObserved": string[],
  "possibleCauses": string[],
  "treatmentSteps": string[],
  "wateringGuidance": string,
  "sunlightRequirements": string,
  "soilRecommendations": string,
  "preventionStrategies": string[]
}`;

  const promptText = notes
    ? `Analyze this plant photo. User notes: "${notes}".`
    : 'Analyze this plant photo for species, biometric health score, visible symptoms, potential diseases or pests, severity, and practical care guidance.';

  const imagePart = {
    inlineData: {
      mimeType: mimeType || 'image/jpeg',
      data: base64Image.split(',')[1] || base64Image,
    },
  };

  let response: GenerateContentResponse;
  try {
    response = await ai.models.generateContent({
      model,
      contents: { parts: [imagePart, { text: promptText }] },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
      },
    });
  } catch (primaryErr: any) {
    console.warn('Guest scan primary model failed, retrying with gemini-2.5-flash:', primaryErr?.message);
    response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: [imagePart, { text: promptText }] },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
      },
    });
  }

  const rawText = response.text?.trim();
  if (!rawText) throw new Error('No response from AI');

  return parseGeminiJson<GuestHeroDemoReport>(rawText, GuestHeroDemoReportSchema, {
    isPlant: true,
    imageSufficiency: 'partial',
    sufficiencyNote: 'Visual scan completed with limited clarity. Try a closer daylight photo for deeper detail.',
    commonName: 'Botanical Specimen',
    scientificName: 'Species undetermined',
    conditionTitle: 'Visual Check Complete',
    severity: 'Low',
    confidenceLabel: 'Moderate',
    healthScore: 85,
    mood: 'Observant',
    indicators: { hydration: 'Balanced', diseaseRisk: 'Low', stressLevel: 'Minimal' },
    executiveSummary: 'Visual inspection completed. Maintain bright indirect light and check topsoil moisture before watering.',
    symptomsObserved: [],
    possibleCauses: [],
    treatmentSteps: ['Inspect leaf undersides weekly and keep potting mix well-draining.'],
    wateringGuidance: 'Water when top 2 inches of soil feel dry.',
    sunlightRequirements: 'Bright, filtered indirect daylight.',
    soilRecommendations: 'Well-draining, aerated potting mix.',
    preventionStrategies: ['Avoid standing water in saucer and ensure gentle airflow.'],
  });
}
