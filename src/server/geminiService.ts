import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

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
    contents: [{ parts: [{ text: `Say naturally and helpfully as Sage the Botanical Expert: ${text}` }] }],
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
  
  const prompt = `Analyze the plant leaf.
  1. Determine if it is healthy or diseased.
  2. Estimate a "Health Score" from 0 to 100 based on visible symptoms.
  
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
  
  return JSON.parse(text) as DiseaseDiagnosis;
}

export async function serverAnalyzePlantImage(base64Image: string): Promise<PlantAnalysis> {
  const ai = getAIClient();
  const model = "gemini-3-flash-preview";
  
  const prompt = `Identify this plant and analyze its "mood", "health score", and provide premium botanical data.
  
  "Mood" should be a creative one-word emotional state for the plant based on its appearance (e.g., "Vibrant", "Thirsty", "Overwhelmed", "Content", "Sleepy").
  "Health Score" should be 0-100.
  "Confidence" should be the identification accuracy (0-100).
  "Indicators" should categorize specific biometric states.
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
  
  return JSON.parse(text) as PlantAnalysis;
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

  const systemInstruction = `You are Sage, Folicue's plant care assistant.

CORE WORKFLOW:
1. Review the USER'S GARDEN DATABASE STATUS and REAL-WORLD WEATHER/SEASON CONTEXT below before answering.
2. Reference the user's actual saved plants, their health scores, care logs, and upcoming reminders when relevant.
3. Combine that database state with real-world horticultural knowledge and local weather/season conditions to give accurate, practical advice.
4. Adapt depth and tone to the user's profile preferences (Beginner/Intermediate/Expert; Friendly/Clinical/Direct/Supportive).
5. Use clear, approachable headings and concise paragraphs. Avoid robotic jargon; explain any technical term simply.
6. If an image is attached, analyze visible leaf, stem, or soil symptoms directly.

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

  const systemInstruction = `You are Folicue, a friendly and expert botanical pathologist. Analyze the uploaded plant photograph and return a clear, structured JSON diagnostic report.
Never present predictions as laboratory certainty; use honest, evidence-based language ("consistent with", "suggests").
If the image is not a plant or is too dark/blurry for a confident reading, set imageSufficiency to "insufficient" or "partial" and explain clearly in sufficiencyNote.
If the plant appears healthy, state "Healthy Foliage — No Active Disease Detected" and give optimal ongoing care.
Include a numeric biometric healthScore (0-100), a one-word mood (e.g. "Vibrant", "Thirsty", "Stressed", "Content"), and concise biometric indicators (hydration, diseaseRisk, stressLevel).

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

  const cleanJson = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleanJson) as GuestHeroDemoReport;
}
