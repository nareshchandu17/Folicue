import { useState, useEffect, useCallback, useRef } from 'react';
import { chatWithGardeningExpert, generateThreadTitle } from '../services/gemini';
import { 
  getUserPlants, 
  getPlantHealthHistory,
  getCareLogs,
  getPlantReminders,
  getUserFeedback, 
  getUserPreferences,
  saveChatMessage, 
  getChatHistory,
  getUserThreads,
  createChatThread,
  deleteChatThread,
  updateChatThread,
  deleteMessagePair,
  updateMessageFeedback,
  ChatThread,
  parseFirestoreError
} from '../services/firebase';
import { getCurrentWeather, getWeatherForecast } from '../services/weather';
import { useAuth } from './useAuth';

export interface Message {
  id?: string;
  role: 'user' | 'model';
  text: string;
  image?: string;
  feedback?: 'like' | 'dislike' | null;
  suggestions?: string[];
}

export interface ChatContextMeta {
  plantCount: number;
  weatherLabel: string;
  steps: string[];
}

const DEFAULT_GREETING =
  "Hi! I'm **Sage**, your plant care assistant. Ask me anything about your garden, watering, or plant health.";

function parseSuggestionsFromText(raw: string): { cleanText: string; suggestions: string[] } {
  const marker = '---SUGGESTIONS---';
  const idx = raw.indexOf(marker);
  if (idx === -1) {
    // Hide partial marker while streaming
    const partialIdx = raw.lastIndexOf('---');
    const clean = partialIdx !== -1 && marker.startsWith(raw.slice(partialIdx))
      ? raw.slice(0, partialIdx).trimEnd()
      : raw;
    return { cleanText: clean, suggestions: [] };
  }

  const cleanText = raw.slice(0, idx).trim();
  const tail = raw.slice(idx + marker.length).trim();
  let suggestions: string[] = [];
  try {
    const match = tail.match(/\[[\s\S]*\]/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed)) {
        suggestions = parsed
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 3);
      }
    }
  } catch {
    // ignore incomplete JSON during streaming
  }
  return { cleanText, suggestions };
}

export interface ChatErrorInfo {
  kind: 'rate_limit' | 'network' | 'auth' | 'generic';
  title: string;
  message: string;
  retryAfterSec?: number;
}

export const CHAT_RATE_LIMIT = 12;
export const CHAT_WINDOW_MS = 60_000;

function formatFriendlyChatError(err: any): ChatErrorInfo {
  const raw = String(err?.message || err || '');
  const lower = raw.toLowerCase();

  if (
    raw.includes('429') ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('high demand')
  ) {
    const secMatch = raw.match(/wait\s+(\d+)\s*s/i);
    const retrySec = secMatch ? Number(secMatch[1]) : 15;
    return {
      kind: 'rate_limit',
      title: 'Sage is taking a short breather',
      message: `You've reached the prompt rate limit or AI service quota. Please wait ${retrySec} seconds before sending your next message.`,
      retryAfterSec: retrySec
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('offline')) {
    return {
      kind: 'network',
      title: 'Connection interrupted',
      message: 'Could not reach the server. Check your internet connection and try again.'
    };
  }

  // Never show raw JSON blobs to the user
  const looksLikeJson = raw.trim().startsWith('{') || raw.includes('"error":');
  return {
    kind: 'generic',
    title: 'Unable to get a response',
    message: looksLikeJson
      ? 'Sage could not complete this request right now. Please try again in a moment.'
      : raw || 'Sage could not complete this request right now. Please try again.'
  };
}

export function useChatBot() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([
    { role: 'model', text: DEFAULT_GREETING }
  ]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [currentThreadId, setCurrentThreadId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorInfo, setErrorInfo] = useState<ChatErrorInfo | null>(null);
  const [lastRequest, setLastRequest] = useState<{ text: string, image?: string | null, isVoice: boolean } | null>(null);
  const [contextStack, setContextStack] = useState<string>('');
  const [weatherContext, setWeatherContext] = useState<string>('');
  const [contextMeta, setContextMeta] = useState<ChatContextMeta>({
    plantCount: 0,
    weatherLabel: 'Local climate',
    steps: ['Checking your saved garden plants and local weather...']
  });
  const [latestSuggestions, setLatestSuggestions] = useState<string[]>([]);
  const promptTimestampsRef = useRef<number[]>([]);
  const [promptsRemaining, setPromptsRemaining] = useState<number>(CHAT_RATE_LIMIT);
  const [rateLimitResetSec, setRateLimitResetSec] = useState<number>(0);

  useEffect(() => {
    if (rateLimitResetSec <= 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      const cutoff = now - CHAT_WINDOW_MS;
      promptTimestampsRef.current = promptTimestampsRef.current.filter((t) => t > cutoff);
      const remaining = Math.max(0, CHAT_RATE_LIMIT - promptTimestampsRef.current.length);
      setPromptsRemaining(remaining);
      if (remaining > 0) {
        setRateLimitResetSec(0);
      } else {
        const oldest = promptTimestampsRef.current[0] || now;
        setRateLimitResetSec(Math.max(0, Math.ceil((oldest + CHAT_WINDOW_MS - now) / 1000)));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitResetSec]);

  // Fetch Threads
  const fetchThreads = useCallback(async () => {
    if (!user) return;
    try {
      const allThreads = await getUserThreads();
      setThreads(allThreads);
    } catch (err) {
      console.error("Failed to load threads:", err);
    }
  }, [user]);

  useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  const skipNextHistoryFetchRef = useRef<string | null>(null);

  // Fetch History ONLY when switching to an existing thread (never wipe on fresh page load or after sending)
  useEffect(() => {
    const fetchHistory = async () => {
      if (!user) return;
      if (!currentThreadId) {
        setMessages([{ role: 'model', text: DEFAULT_GREETING }]);
        setLatestSuggestions([]);
        return;
      }
      if (skipNextHistoryFetchRef.current === currentThreadId) {
        skipNextHistoryFetchRef.current = null;
        return;
      }
      setIsHistoryLoading(true);
      try {
        const history = await getChatHistory(currentThreadId, 50);
        if (history.length > 0) {
          const parsedMessages: Message[] = history.map((m) => {
            if (m.role === 'model') {
              const { cleanText, suggestions } = parseSuggestionsFromText(m.text);
              return { ...m, text: cleanText, suggestions };
            }
            return { ...m };
          });
          setMessages(parsedMessages);
          const lastModel = [...parsedMessages].reverse().find((m) => m.role === 'model');
          setLatestSuggestions(lastModel?.suggestions || []);
        } else {
          setMessages([{ role: 'model', text: DEFAULT_GREETING }]);
          setLatestSuggestions([]);
        }
      } catch (err) {
        console.error("Failed to load chat history:", err);
      } finally {
        setIsHistoryLoading(false);
      }
    };
    void fetchHistory();
  }, [user, currentThreadId]);

  const [isRefreshingContext, setIsRefreshingContext] = useState(false);

  // 2. Build Botanical Context Stack
  const fetchContextStack = useCallback(async () => {
      if (!user) return;
      setIsRefreshingContext(true);
      try {
        const [plants, feedback, prefs, threads] = await Promise.all([
          getUserPlants().catch(() => []),
          getUserFeedback().catch(() => []),
          getUserPreferences().catch(() => null),
          getUserThreads().catch(() => [])
        ]);

        if (plants.length === 0 && threads.length === 0) {
          setContextStack("USER_STATUS: NEW_GARDENER\nINVENTORY: EMPTY\nSTRATEGY: Onboarding/Guidance");
          return;
        }

        let stack = "GARDEN_SYSTEM_INVENTORY:\n";
        
        const plantData = await Promise.all(plants.map(async (p) => {
          if (!p.id) return "";
          
          const [history, logs, reminders] = await Promise.all([
            getPlantHealthHistory(p.id).catch(() => []),
            getCareLogs(p.id).catch(() => []),
            getPlantReminders(p.id).catch(() => [])
          ]);

          const recentHistory = history.slice(-10).map(h => {
             const date = new Date(h.createdAt?.toDate?.() || h.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
             return `- [${date}]: Vigor ${h.healthScore}% (${h.mood})${h.note ? ` Observation: ${h.note}` : ''}`;
          }).join('\n');

          const recentLogs = logs.slice(0, 7).map(l => {
             const date = new Date(l.createdAt?.toDate?.() || l.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
             return `- [${date}]: Care Record: ${l.type.toUpperCase()}`;
          }).join('\n');

          const upcomingReminders = reminders
            .filter(r => !r.notified)
            .slice(0, 3)
            .map(r => `- [${new Date(r.dueDate?.toDate?.() || r.dueDate).toLocaleDateString()}]: ${r.type.toUpperCase()}`)
            .join('\n');

          // Calculate trend
          let trend = "STABLE";
          if (history.length >= 2) {
            const last = history[history.length - 1].healthScore;
            const prev = history[history.length - 2].healthScore;
            if (last > prev + 5) trend = "RECOVERING/IMPROVING";
            else if (last < prev - 5) trend = "DECLINING/STRUGGLING";
          }

          return `ENTITY_PROFILE: ${p.nickname || p.name} (${p.scientificName})
  - CURRENT_VITALITY: ${p.healthScore}% (${p.mood})
  - RECENT_TREND: ${trend}
  - BIOMETRIC_HISTORY (Chronological):
${recentHistory || "    No biometric history found."}
  - INTERVENTION_LOGS (Reverse Chronological):
${recentLogs || "    No recent care recorded."}
  - UPCOMING_CARE_TASKS:
${upcomingReminders || "    No pending tasks."}`;
        }));

        stack += plantData.filter(d => d !== "").join('\n\n');
        
        // 3. Historical Interaction Memory (Threads)
        const threadSummary = threads
          .filter(t => t.id !== currentThreadId) // Exclude current
          .slice(0, 5)
          .map(t => `- [${new Date(t.updatedAt?.toDate?.() || t.updatedAt).toLocaleDateString()}]: "${t.title}" ${t.snippet ? `(${t.snippet})` : ''}`)
          .join('\n');

        stack += `\n\nLONGITUDINAL_CHAT_MEMORY:
  - RECENT_TOPICS:
${threadSummary || "    No previous botanical continuums found."}
  - MEMORY_DEPTH: ${threads.length} threads archived`;

        // Elite Preference Memory
        if (prefs) {
          stack += `\n\nUSER_ELITE_PROFILE:
  - EXPERTISE: ${prefs.expertise || 'Intermediate'}
  - STYLE: ${prefs.gardeningStyle || 'Sustainable'}
  - INTERESTS: ${prefs.specialInterests?.join(', ') || 'General Botany'}
  - PREFERRED_TONE: ${prefs.sageTone || 'Elite/Clinical'}`;
        }
        
        const recentFeedback = feedback.slice(0, 5).map(f => 
          `- [${f.analysisType.toUpperCase()}]: ${f.isPositive ? 'Satisfactory' : 'Anomalous/Needs Adjustment'}`
        ).join('\n');

        stack += `\n\nSYSTEM_EXPERIENCE_LOGS:
${recentFeedback || "No historical experience recorded yet."}`;
        
        const now = new Date();
        const month = now.toLocaleString('default', { month: 'long' });
        const season = ['December', 'January', 'February'].includes(month) ? 'Winter' :
                       ['March', 'April', 'May'].includes(month) ? 'Spring' :
                       ['June', 'July', 'August'].includes(month) ? 'Summer' : 'Autumn';
        
        stack += `\n\nSPATIOTEMPORAL_DATA:
- DATE: ${now.toLocaleDateString()}
- SEASONAL_CYCLE: ${season} (${month})
- GROWTH_VELOCITY: ${season === 'Winter' ? 'STAGNANT/DORMANT' : 'ACCELERATED'}`;

        setContextStack(stack);
        setContextMeta((prev) => ({
          ...prev,
          plantCount: plants.length,
          steps: [
            plants.length > 0
              ? `Checked ${plants.length} ${plants.length === 1 ? 'plant' : 'plants'} in your garden database`
              : 'Checked your garden database (no saved plants yet)',
            prefs ? `Applied your preferences (${prefs.expertise || 'intermediate'} level)` : 'Using default care preferences',
            prev.weatherLabel !== 'Local climate'
              ? `Loaded real-world weather: ${prev.weatherLabel}`
              : `Loaded seasonal context (${season} ${month})`
          ]
        }));
      } catch (err) {
        console.error("Context Stack Failure:", err);
      } finally {
        setIsRefreshingContext(false);
      }
  }, [user]);

  useEffect(() => {
    fetchContextStack();
  }, [fetchContextStack]);

  // 3. Atmosphere Context
  useEffect(() => {
    const fetchLocalAtmosphere = async () => {
      if (!navigator.geolocation) return;

      navigator.geolocation.getCurrentPosition(async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const [weather, forecast] = await Promise.all([
            getCurrentWeather(latitude, longitude),
            getWeatherForecast(latitude, longitude)
          ]);

          const label = `${weather.city} · ${Math.round(weather.temp)}°C · ${weather.humidity}% RH`;
          setContextMeta((prev) => ({
            ...prev,
            weatherLabel: label,
            steps: [
              prev.plantCount > 0
                ? `Checked ${prev.plantCount} ${prev.plantCount === 1 ? 'plant' : 'plants'} in your garden database`
                : 'Checked your garden database',
              `Loaded real-world weather: ${label}`
            ]
          }));
          setWeatherContext(`LOCAL ATMOSPHERE (CURRENT):
- Location: ${weather.city}
- Temp: ${weather.temp}°C
- Humidity: ${weather.humidity}%
- Conditions: ${weather.condition}

${forecast}

ELITE_DIRECTIVE: Use these 3-day projections to anticipate "Fungal Thresholds" or "Turgor Stress" before symptoms manifest.`);
        } catch (err) {
          console.error("Failed to sync weather for Sage:", err);
        }
      });
    };
    fetchLocalAtmosphere();
  }, []);

  const handleSend = useCallback(async (overrideText?: string, isVoice: boolean = false) => {
    const messageText = overrideText || input.trim();
    if ((!messageText && !selectedImage) || isLoading) return;

    // Client-side sliding-window prompt rate limit check
    const now = Date.now();
    const cutoff = now - CHAT_WINDOW_MS;
    promptTimestampsRef.current = promptTimestampsRef.current.filter((t) => t > cutoff);
    if (promptTimestampsRef.current.length >= CHAT_RATE_LIMIT) {
      const oldest = promptTimestampsRef.current[0] || now;
      const waitSec = Math.max(1, Math.ceil((oldest + CHAT_WINDOW_MS - now) / 1000));
      setPromptsRemaining(0);
      setRateLimitResetSec(waitSec);
      const limitErr: ChatErrorInfo = {
        kind: 'rate_limit',
        title: "You're sending prompts too quickly",
        message: `To keep Sage responsive, you can send up to ${CHAT_RATE_LIMIT} prompts per minute. Please wait ${waitSec} seconds.`,
        retryAfterSec: waitSec
      };
      setError(limitErr.message);
      setErrorInfo(limitErr);
      return;
    }

    promptTimestampsRef.current.push(now);
    const remainingAfter = Math.max(0, CHAT_RATE_LIMIT - promptTimestampsRef.current.length);
    setPromptsRemaining(remainingAfter);
    if (remainingAfter === 0) {
      const oldest = promptTimestampsRef.current[0] || now;
      setRateLimitResetSec(Math.max(1, Math.ceil((oldest + CHAT_WINDOW_MS - now) / 1000)));
    }

    const userMessage = messageText;
    const userImage = selectedImage;
    
    let threadId = currentThreadId;
    
    setInput('');
    setSelectedImage(null);
    setError(null);
    setErrorInfo(null);
    setLastRequest({ text: userMessage, image: userImage, isVoice });
    setMessages(prev => [...prev, { role: 'user', text: userMessage, image: userImage || undefined }]);
    setIsLoading(true);

    try {
      // 1. Ensure thread exists
      if (!threadId) {
        const initialTitle = userMessage.slice(0, 30) || "Botanical Scan";
        threadId = await createChatThread(initialTitle);
        skipNextHistoryFetchRef.current = threadId;
        setCurrentThreadId(threadId);
        fetchThreads();
        
        // Background title generation for refined semantics
        generateThreadTitle(userMessage, userImage || undefined).then(refinedTitle => {
          if (threadId) {
            updateChatThread(threadId, { title: refinedTitle }).then(() => {
              fetchThreads();
            });
          }
        }).catch(err => console.error("Title refinement failed:", err));
      }

      await fetchContextStack(); // Ensure context is fresh before sending
      
      const userMsgId = await saveChatMessage(userMessage, 'user', userImage || undefined, threadId);
      if (userMsgId) {
        setMessages(prev => {
          const newMessages = [...prev];
          const lastUserIndex = [...newMessages].reverse().findIndex(m => m.role === 'user');
          if (lastUserIndex !== -1) {
            const actualIndex = newMessages.length - 1 - lastUserIndex;
            newMessages[actualIndex] = { ...newMessages[actualIndex], id: userMsgId };
          }
          return newMessages;
        });
      }
      fetchThreads();

      const history = messages.map(msg => {
        const parts: any[] = [{ text: msg.text }];
        if (msg.image) {
          parts.push({
            inlineData: {
              mimeType: "image/jpeg",
              data: msg.image.split(",")[1] || msg.image,
            },
          });
        }
        return {
          role: msg.role,
          parts
        };
      });
      
      const fullContext = `${contextStack}\n\n${weatherContext}`.trim();
      const streamingResponse = await chatWithGardeningExpert(userMessage, history, fullContext, userImage || undefined, isVoice);
      
      setMessages(prev => [...prev, { role: 'model', text: '' }]);
      
      let botText = '';
      let parsedSuggestions: string[] = [];
      for await (const chunk of streamingResponse) {
        const chunkText = chunk.text;
        botText += chunkText;
        const { cleanText, suggestions } = parseSuggestionsFromText(botText);
        if (suggestions.length > 0) {
          parsedSuggestions = suggestions;
        }
        setMessages(prev => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1] = {
            ...newMessages[newMessages.length - 1],
            text: cleanText,
            suggestions: parsedSuggestions
          };
          return newMessages;
        });
      }

      const { cleanText: finalCleanText, suggestions: finalSuggestions } = parseSuggestionsFromText(botText);
      setLatestSuggestions(finalSuggestions);

      const botMsgId = await saveChatMessage(finalCleanText, 'model', undefined, threadId);
      if (botMsgId) {
        setMessages(prev => {
          const newMessages = [...prev];
          newMessages[newMessages.length - 1] = { ...newMessages[newMessages.length - 1], id: botMsgId };
          return newMessages;
        });
      }
      fetchThreads();
    } catch (error: any) {
      console.error('Chat error:', error);
      const parsed = parseFirestoreError(error);
      if (parsed.isPermissionError || parsed.isUnverifiedEmail) {
        setError(parsed.userMessage);
        setErrorInfo({
          kind: 'auth',
          title: 'Account verification needed',
          message: parsed.userMessage
        });
      } else {
        const friendly = formatFriendlyChatError(error);
        setError(friendly.message);
        setErrorInfo(friendly);
        if (friendly.kind === 'rate_limit' && friendly.retryAfterSec) {
          setRateLimitResetSec((prev) => Math.max(prev, friendly.retryAfterSec!));
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [messages, input, selectedImage, isLoading, contextStack, weatherContext, currentThreadId, fetchThreads, fetchContextStack]);

  const createNewChat = useCallback(() => {
    setCurrentThreadId(null);
    setError(null);
    setErrorInfo(null);
    setLatestSuggestions([]);
    setMessages([{ role: 'model', text: DEFAULT_GREETING }]);
  }, []);

  const handleRetry = useCallback(() => {
    if (lastRequest) {
      // Remove the last model error message if it was added (though in new logic we show error separately)
      // Actually, we don't add the error message to messages anymore, so just re-run
      handleSend(lastRequest.text, lastRequest.isVoice);
    }
  }, [lastRequest, handleSend]);

  const switchThread = useCallback((id: string) => {
    setCurrentThreadId(id);
  }, []);

  const deleteThread = useCallback(async (id: string) => {
    try {
      await deleteChatThread(id);
      if (currentThreadId === id) {
        createNewChat();
      }
      fetchThreads();
    } catch (err) {
      console.error("Failed to delete thread:", err);
    }
  }, [currentThreadId, createNewChat, fetchThreads]);

  const deleteMessage = useCallback(async (messageId: string) => {
    if (!currentThreadId) return;
    try {
      await deleteMessagePair(currentThreadId, messageId);
      // Refresh messages
      const history = await getChatHistory(currentThreadId, 50);
      setMessages(history.length > 0 ? history : [
        { role: 'model', text: "Systems initialized. I am **Sage, your botanical intelligence core**. How shall we safeguard your sanctuary today?" }
      ]);
    } catch (err) {
      console.error("Failed to delete message:", err);
    }
  }, [currentThreadId]);

  const setMessageFeedback = useCallback(async (messageId: string, feedback: 'like' | 'dislike' | null) => {
    try {
      await updateMessageFeedback(messageId, feedback);
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, feedback } : m));
    } catch (err) {
      console.error("Failed to set feedback:", err);
    }
  }, []);

  return {
    messages,
    input,
    setInput,
    selectedImage,
    setSelectedImage,
    isLoading,
    isHistoryLoading,
    threads,
    currentThreadId,
    error,
    errorInfo,
    promptsRemaining,
    promptLimit: CHAT_RATE_LIMIT,
    rateLimitResetSec,
    contextMeta,
    latestSuggestions,
    handleSend,
    handleRetry,
    createNewChat,
    switchThread,
    deleteThread,
    deleteMessage,
    setMessageFeedback
  };
}
