import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  ChevronDown,
  Plus,
  PanelRight,
  X,
  Paperclip,
  Mic,
  Square,
  Send,
  Copy,
  Volume2,
  VolumeX,
  ThumbsUp,
  ThumbsDown,
  Check,
  Trash2,
  AlertCircle,
  Loader2,
  Sprout,
  Droplets,
  Sun,
  Calendar,
  ArrowRight,
  Clock,
  RotateCcw,
  WifiOff,
  ShieldAlert
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { useChatBot, type Message } from '../hooks/useChatBot';
import { useGarden } from '../hooks/useGarden';
import { useVoice } from '../hooks/useVoice';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { compressImage } from '../utils/imageCompressor';
import { AuthModal } from './AuthModal';
import { Tooltip } from './ui/Tooltip';

const EASE_DAMPED: [number, number, number, number] = [0.22, 1, 0.36, 1];
const FALLBACK_PLANT_IMAGE =
  'https://images.unsplash.com/photo-1463936575829-25148e1db1b8?auto=format&fit=crop&w=800&q=80';

export interface ChatBotProps {
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

function VoiceWaveform({ durationSeconds }: { durationSeconds: number }) {
  const mins = Math.floor(durationSeconds / 60);
  const secs = String(durationSeconds % 60).padStart(2, '0');
  return (
    <div className="flex items-center gap-3 h-[24px]">
      <div className="flex items-center gap-1 h-4">
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <motion.span
            key={idx}
            animate={{ scaleY: [0.4, 1.3, 0.4] }}
            transition={{
              duration: 0.72,
              repeat: Infinity,
              delay: idx * 0.08,
              ease: 'easeInOut'
            }}
            className="w-[2.5px] h-3.5 rounded-full bg-[var(--primary)] origin-center"
          />
        ))}
      </div>
      <span className="text-xs font-medium text-[var(--primary)] tabular-nums">
        Listening · {mins}:{secs}
      </span>
    </div>
  );
}

function ContextTrace({ title, steps }: { title: string; steps: string[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] hover:bg-[var(--primary-soft)]/50 transition-colors text-xs text-[var(--text-secondary)] cursor-pointer"
      >
        <Check className="w-3.5 h-3.5 text-[var(--primary)]" />
        <span>{title}</span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2, ease: EASE_DAMPED }}
          className="flex items-center"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_DAMPED }}
            className="overflow-hidden"
          >
            <div className="mt-2 pl-3 ml-2 border-l border-[var(--border)] flex flex-col gap-1">
              {steps.map((step, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 text-xs text-[var(--text-secondary)] py-0.5"
                >
                  <Check className="w-3.5 h-3.5 text-[var(--primary)] mt-0.5 shrink-0" />
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const ChatBot: React.FC<ChatBotProps> = ({
  initialPrompt,
  onClearInitialPrompt
}) => {
  const { user } = useAuth();
  const { setToast } = useNotifications();
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const {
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
    promptLimit,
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
  } = useChatBot();

  const {
    plants,
    reminders,
    careLogs,
    handleAddReminder
  } = useGarden();

  const {
    isRecording,
    isTranscribing,
    isSpeaking,
    recordingDuration,
    voiceError,
    setVoiceError,
    startRecording,
    stopRecording,
    speak,
    stopSpeaking
  } = useVoice();

  const [isSpecimenOpen, setIsSpecimenOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [isSessionMenuOpen, setIsSessionMenuOpen] = useState(false);
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [isAddingReminder, setIsAddingReminder] = useState(false);
  const [reminderAddedFor, setReminderAddedFor] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingMsgKey, setSpeakingMsgKey] = useState<string | null>(null);

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, setInput, onClearInitialPrompt]);

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsSessionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-select matching plant from chat or first plant in garden
  const activePlant = useMemo(() => {
    if (plants.length === 0) return null;
    if (selectedPlantId) {
      const found = plants.find((p) => p.id === selectedPlantId);
      if (found) return found;
    }
    const lastUserText = [...messages]
      .reverse()
      .find((m) => m.role === 'user')?.text?.toLowerCase() || '';
    if (lastUserText) {
      const mentioned = plants.find(
        (p) =>
          (p.name && lastUserText.includes(p.name.toLowerCase())) ||
          (p.nickname && lastUserText.includes(p.nickname.toLowerCase()))
      );
      if (mentioned) return mentioned;
    }
    return plants[0];
  }, [plants, selectedPlantId, messages]);

  const lastMessageText = messages[messages.length - 1]?.text || '';
  const isWaitingForFirstToken =
    isLoading &&
    (messages[messages.length - 1]?.role !== 'model' || !lastMessageText);

  // Auto-scroll on new messages and streaming token chunks
  useEffect(() => {
    requestAnimationFrame(() => {
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTo({
          top: chatScrollRef.current.scrollHeight,
          behavior: isLoading ? 'auto' : 'smooth'
        });
      }
    });
  }, [messages.length, lastMessageText, isLoading, currentThreadId]);

  const currentThread = threads.find((t) => t.id === currentThreadId) || null;
  const hasUserMessages = messages.some((m) => m.role === 'user');

  const activeSuggestions = useMemo(() => {
    const lastModel = [...messages].reverse().find((m) => m.role === 'model');
    if (lastModel?.suggestions && lastModel.suggestions.length > 0) {
      return lastModel.suggestions;
    }
    if (latestSuggestions.length > 0) return latestSuggestions;
    return [];
  }, [messages, latestSuggestions]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const compressed = await compressImage(file, {
        maxDimension: 1200,
        targetMaxSizeBytes: 500 * 1024
      });
      setSelectedImage(compressed.base64);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSelectedImage(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleToggleVoice = async () => {
    if (isRecording) {
      const transcript = await stopRecording();
      if (transcript && transcript.trim()) {
        setInput((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
      }
    } else {
      setVoiceError(null);
      await startRecording();
    }
  };

  const handleCopyMessage = (msg: Message, key: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(msg.text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
      setToast({ title: 'Copied', body: 'Response copied to clipboard.', type: 'success' });
    }
  };

  const handleSpeakMessage = (msg: Message, key: string) => {
    if (isSpeaking && speakingMsgKey === key) {
      stopSpeaking();
      setSpeakingMsgKey(null);
    } else {
      setSpeakingMsgKey(key);
      speak(msg.text);
    }
  };

  const handleScheduleWatering = async () => {
    if (!activePlant?.id) return;
    setIsAddingReminder(true);
    try {
      await handleAddReminder(activePlant.id, 'water', '2', '09:00');
      setReminderAddedFor(activePlant.id);
      setToast({
        title: 'Reminder Scheduled',
        body: `Watering reminder set for ${activePlant.nickname || activePlant.name}.`,
        type: 'success'
      });
    } catch (err: any) {
      const raw = String(err?.message || '');
      const friendly = raw.trim().startsWith('{')
        ? 'Could not save reminder due to account permissions. Please refresh and try again.'
        : raw || 'Unable to save reminder right now.';
      setToast({
        title: 'Could Not Schedule',
        body: friendly,
        type: 'error'
      });
    } finally {
      setIsAddingReminder(false);
    }
  };

  const renderSpecimenPanel = () => {
    const plantReminders = activePlant?.id ? reminders[activePlant.id] || [] : [];
    const plantLogs = activePlant?.id ? careLogs[activePlant.id] || [] : [];
    const isAdded = Boolean(activePlant?.id && reminderAddedFor === activePlant.id);

    return (
      <div className="w-[340px] max-w-[92vw] lg:w-[350px] h-full flex flex-col bg-[var(--surface-muted)]">
        {/* Panel Header */}
        <div className="h-[56px] shrink-0 px-5 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center gap-2">
            <Sprout className="w-4 h-4 text-[var(--primary)]" />
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              Garden Context
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
              {plants.length} {plants.length === 1 ? 'plant' : 'plants'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsSpecimenOpen(false)}
            title="Close panel"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Panel Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col gap-4">
          {!activePlant ? (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 text-center space-y-2.5 my-auto">
              <div className="w-11 h-11 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center mx-auto">
                <Sprout className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg text-[var(--text-primary)]">
                No Saved Plants Yet
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Scan a plant or add one from the Plant Care Guide so Sage can track its health and tailor answers to your garden.
              </p>
            </div>
          ) : (
            <>
              {/* Plant Selector if user has multiple plants */}
              {plants.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {plants.map((p) => {
                    const selected = p.id === activePlant.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlantId(p.id || null)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                          selected
                            ? 'bg-[var(--primary)] text-[var(--surface)] border-[var(--primary)]'
                            : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {p.nickname || p.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Active Specimen Card */}
              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
                <div className="aspect-[16/10] w-full bg-[var(--surface-muted)] relative overflow-hidden">
                  <img
                    src={activePlant.imageUrl || FALLBACK_PLANT_IMAGE}
                    alt={activePlant.name}
                    className="w-full h-full object-cover"
                  />
                  {typeof activePlant.healthScore === 'number' && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[var(--surface)]/90 backdrop-blur-sm border border-[var(--border)] text-xs font-semibold text-[var(--primary)] tabular-nums">
                      {activePlant.healthScore}% Health
                    </span>
                  )}
                </div>
                <div className="p-4">
                  <h3 className="font-display text-xl text-[var(--text-primary)] leading-tight">
                    {activePlant.nickname || activePlant.name}
                  </h3>
                  <p className="text-xs italic text-[var(--text-secondary)] mt-0.5">
                    {activePlant.scientificName}
                  </p>
                  <div className="flex items-center gap-1.5 mt-2.5 text-xs text-[var(--text-secondary)]">
                    <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />
                    <span>Status: {activePlant.mood || 'Healthy'}</span>
                  </div>
                </div>
              </div>

              {/* Care Needs */}
              <div className="grid grid-cols-1 gap-2">
                <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3 flex items-start gap-2.5">
                  <Droplets className="w-4 h-4 text-[var(--primary)] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                      Watering
                    </div>
                    <div className="text-xs text-[var(--text-primary)] mt-0.5 leading-snug">
                      {activePlant.predictedNeeds?.watering || 'Water when top layer feels dry'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3 flex items-start gap-2.5">
                  <Sun className="w-4 h-4 text-[var(--primary)] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                      Light
                    </div>
                    <div className="text-xs text-[var(--text-primary)] mt-0.5 leading-snug">
                      {activePlant.predictedNeeds?.light || 'Bright indirect light'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[var(--primary)]" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Active Reminders
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--primary)] tabular-nums">
                    {plantReminders.length}
                  </span>
                </div>

                {plantLogs.length > 0 && (
                  <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-3 flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">Last Care Action</span>
                    <span className="text-xs font-medium text-[var(--text-primary)] capitalize">
                      {plantLogs[0].type}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Panel Footer */}
        {activePlant?.id && (
          <div className="shrink-0 p-4 border-t border-[var(--border)] bg-[var(--surface)]">
            <button
              type="button"
              disabled={isAddingReminder}
              onClick={handleScheduleWatering}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                isAdded
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border)]'
                  : 'bg-[var(--primary)] hover:opacity-95 text-[var(--surface)]'
              }`}
            >
              {isAddingReminder ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isAdded ? (
                <Check className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {isAddingReminder
                  ? 'Scheduling...'
                  : isAdded
                    ? 'Watering Reminder Added'
                    : 'Add Watering Reminder (2 days)'}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)] h-[calc(100dvh-104px)] min-h-[540px] w-full overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] font-ui">
      {/* ZONE 1: EDITORIAL CHAT WORKSPACE */}
      <main className="flex flex-col h-full min-h-0 min-w-0 overflow-hidden bg-[var(--surface)] relative">
        {/* 56px Top Bar */}
        <header className="h-[56px] shrink-0 px-4 sm:px-6 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] z-20">
          {/* Left: Session Switcher */}
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setIsSessionMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 py-1.5 px-2.5 -ml-2.5 rounded-xl hover:bg-[var(--surface-muted)] transition-colors text-left cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                <Sprout className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate max-w-[180px] sm:max-w-[280px]">
                {currentThread ? currentThread.title : 'New Garden Chat'}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[var(--text-secondary)] transition-transform ${
                  isSessionMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {isSessionMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: EASE_DAMPED }}
                  className="absolute left-0 top-[46px] w-[300px] bg-[var(--surface)] border border-[var(--border)] rounded-xl p-1.5 z-50 shadow-xl"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Conversations
                  </div>
                  <div className="max-h-60 overflow-y-auto flex flex-col gap-0.5">
                    {threads.length === 0 ? (
                      <div className="px-2.5 py-3 text-xs text-[var(--text-secondary)]">
                        No saved conversations yet.
                      </div>
                    ) : (
                      threads.map((t) => {
                        const isActive = t.id === currentThreadId;
                        return (
                          <div
                            key={t.id}
                            className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 transition-colors ${
                              isActive
                                ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                                : 'hover:bg-[var(--surface-muted)] text-[var(--text-primary)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (t.id) switchThread(t.id);
                                setIsSessionMenuOpen(false);
                              }}
                              className="flex-1 text-left min-w-0 cursor-pointer"
                            >
                              <div className="text-xs font-medium truncate">{t.title}</div>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (t.id) void deleteThread(t.id);
                              }}
                              aria-label="Delete conversation"
                              className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-secondary)] hover:text-rose-600 transition-opacity cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="my-1.5 border-t border-[var(--border)]" />
                  <button
                    type="button"
                    onClick={() => {
                      createNewChat();
                      setIsSessionMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)]/70 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Garden Chat</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right: Real-World Weather Pill + Garden Context Toggle */}
          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-xs text-[var(--text-secondary)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
              <span>{contextMeta.weatherLabel}</span>
            </div>

            {!isSpecimenOpen && (
              <button
                type="button"
                onClick={() => setIsSpecimenOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/60 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <PanelRight className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span className="hidden sm:inline">Garden Context</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Editorial Stream */}
        <div
          ref={chatScrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pt-6 pb-4"
        >
          <div className="max-w-[700px] mx-auto flex flex-col gap-6">
            {isHistoryLoading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
                <span>Loading conversation...</span>
              </div>
            ) : !hasUserMessages ? (
              /* Empty / Starter State */
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: EASE_DAMPED }}
                className="pt-6 pb-4 flex flex-col items-start gap-5"
              >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
                  <span>Sage · Connected to your garden ({plants.length} plants)</span>
                </div>

                <div>
                  <h1 className="font-display text-3xl sm:text-4xl leading-tight text-[var(--text-primary)]">
                    What are we tending today?
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)] mt-2 max-w-[540px] leading-relaxed">
                    Ask a question, upload a leaf photo, or check in on your saved plants using live local weather.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                  {activePlant ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleSend(
                          `How is my ${activePlant.nickname || activePlant.name} doing and what care does it need next?`
                        )
                      }
                      className="text-left p-4 rounded-2xl bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 border border-[var(--border)] transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                        Your Garden
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] mt-1">
                        Check on {activePlant.nickname || activePlant.name}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Review health, watering & next steps
                      </div>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void handleSend('What are the easiest indoor plants to start with in my climate?')
                      }
                      className="text-left p-4 rounded-2xl bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 border border-[var(--border)] transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                        Getting Started
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] mt-1">
                        Best starter plants for my area
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Tailored to local temperature & humidity
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      void handleSend('My plant has yellowing leaves or brown edges. How do I diagnose it?')
                    }
                    className="text-left p-4 rounded-2xl bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 border border-[var(--border)] transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                      Diagnostics
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] mt-1">
                      Diagnose yellow or brown leaves
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Watering, light & root health check
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-left p-4 rounded-2xl bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 border border-[var(--border)] transition-colors sm:col-span-2 flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                        Photo Check
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] mt-1">
                        Upload a plant photo for Sage to inspect
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Attach a clear photo of leaves, stems, or soil
                      </div>
                    </div>
                    <span className="w-9 h-9 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </button>
                </div>
              </motion.div>
            ) : (
              /* Conversation Messages */
              <AnimatePresence initial={false}>
                {messages.map((msg, index) => {
                  const key = msg.id || `msg-${index}`;
                  if (msg.role === 'user') {
                    return (
                      <motion.div
                        key={key}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.24, ease: EASE_DAMPED }}
                        className="flex justify-end group"
                      >
                        <div className="max-w-[85%] sm:max-w-[78%] bg-[var(--surface-muted)] border border-[var(--border)] rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed text-[var(--text-primary)] space-y-2">
                          {msg.image && (
                            <img
                              src={msg.image}
                              alt="Uploaded plant"
                              className="max-h-48 rounded-xl object-cover border border-[var(--border)]"
                            />
                          )}
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        </div>
                      </motion.div>
                    );
                  }

                  return (
                    <motion.article
                      key={key}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, ease: EASE_DAMPED }}
                      className="flex flex-col gap-3"
                    >
                      {index > 0 && (
                        <ContextTrace
                          title={`Checked your garden (${contextMeta.plantCount} ${
                            contextMeta.plantCount === 1 ? 'plant' : 'plants'
                          }) & climate`}
                          steps={contextMeta.steps}
                        />
                      )}

                      <div className="prose prose-sm max-w-none text-[var(--text-primary)] prose-headings:font-display prose-headings:text-[var(--text-primary)] prose-headings:font-normal prose-p:leading-relaxed prose-strong:text-[var(--primary)] prose-li:my-0.5">
                        <Markdown>{msg.text}</Markdown>
                        {isLoading && index === messages.length - 1 && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--primary)] font-medium mt-1">
                            <span className="w-1.5 h-3.5 bg-[var(--primary)] rounded-sm animate-pulse" />
                          </span>
                        )}
                      </div>

                      {msg.text && !(isLoading && index === messages.length - 1) && (
                        <div className="flex items-center gap-1 pt-0.5 text-[var(--text-secondary)]">
                          <Tooltip content={copiedId === key ? 'Copied' : 'Copy response'}>
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg, key)}
                              aria-label="Copy response"
                              className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer active:scale-95"
                            >
                              {copiedId === key ? (
                                <Check className="w-3.5 h-3.5 text-[var(--primary)]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </Tooltip>
                          <Tooltip content={isSpeaking && speakingMsgKey === key ? 'Stop reading' : 'Read aloud'}>
                            <button
                              type="button"
                              onClick={() => handleSpeakMessage(msg, key)}
                              aria-label={isSpeaking && speakingMsgKey === key ? 'Stop reading' : 'Read aloud'}
                              className="p-1.5 rounded-lg hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer active:scale-95"
                            >
                              {isSpeaking && speakingMsgKey === key ? (
                                <VolumeX className="w-3.5 h-3.5 text-[var(--primary)]" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </Tooltip>
                          {msg.id && (
                            <>
                              <Tooltip content="Helpful">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void setMessageFeedback(
                                      msg.id!,
                                      msg.feedback === 'like' ? null : 'like'
                                    )
                                  }
                                  aria-label="Helpful"
                                  className={`p-1.5 rounded-lg hover:bg-[var(--surface-muted)] transition-colors cursor-pointer active:scale-95 ${
                                    msg.feedback === 'like'
                                      ? 'text-[var(--primary)]'
                                      : 'hover:text-[var(--primary)]'
                                  }`}
                                >
                                  <ThumbsUp className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip content="Not helpful">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void setMessageFeedback(
                                      msg.id!,
                                      msg.feedback === 'dislike' ? null : 'dislike'
                                    )
                                  }
                                  aria-label="Not helpful"
                                  className={`p-1.5 rounded-lg hover:bg-[var(--surface-muted)] transition-colors cursor-pointer active:scale-95 ${
                                    msg.feedback === 'dislike'
                                      ? 'text-rose-600'
                                      : 'hover:text-rose-600'
                                  }`}
                                >
                                  <ThumbsDown className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip content="Delete turn">
                                <button
                                  type="button"
                                  onClick={() => void deleteMessage(msg.id!)}
                                  aria-label="Delete turn"
                                  className="p-1.5 rounded-lg hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer active:scale-95"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                            </>
                          )}
                        </div>
                      )}
                    </motion.article>
                  );
                })}

                {isWaitingForFirstToken && (
                  <motion.div
                    key="thinking-pill"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] w-fit"
                  >
                    <motion.span
                      animate={{ opacity: [0.35, 1, 0.35], scale: [0.85, 1, 0.85] }}
                      transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="w-2 h-2 rounded-full bg-[var(--primary)]"
                    />
                    <span className="text-xs text-[var(--text-secondary)]">
                      Checking your garden & preparing answer...
                    </span>
                  </motion.div>
                )}

                {(errorInfo || error) && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] p-4 sm:p-5 shadow-sm"
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                          errorInfo?.kind === 'rate_limit'
                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                            : errorInfo?.kind === 'auth'
                              ? 'bg-sky-50 border-sky-200 text-sky-700'
                              : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        {errorInfo?.kind === 'rate_limit' ? (
                          <Clock className="w-5 h-5" />
                        ) : errorInfo?.kind === 'network' ? (
                          <WifiOff className="w-5 h-5" />
                        ) : errorInfo?.kind === 'auth' ? (
                          <ShieldAlert className="w-5 h-5" />
                        ) : (
                          <AlertCircle className="w-5 h-5" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-display text-lg text-[var(--text-primary)] leading-snug">
                            {errorInfo?.title || 'Unable to get a response'}
                          </h4>
                          {rateLimitResetSec > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold tabular-nums">
                              Wait {rateLimitResetSec}s
                            </span>
                          )}
                        </div>

                        <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                          {errorInfo?.message || error}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 mt-3.5">
                          <button
                            type="button"
                            disabled={rateLimitResetSec > 0}
                            onClick={handleRetry}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--surface)] text-xs font-semibold hover:opacity-95 disabled:opacity-45 transition-opacity cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>
                              {rateLimitResetSec > 0
                                ? `Retry in ${rateLimitResetSec}s`
                                : 'Try again'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={createNewChat}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] text-xs font-medium hover:bg-[var(--primary-soft)]/50 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>New chat</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>
        </div>

        {/* Bottom Dock: Follow-up Suggestions + Floating Pill Composer */}
        <div className="shrink-0 px-4 sm:px-8 pb-4 pt-2 bg-[var(--surface)] border-t border-[var(--border)]/60">
          <div className="max-w-[700px] mx-auto flex flex-col gap-2.5">
            {/* 2–3 Follow-up Suggestion Chips */}
            {!isLoading && activeSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {activeSuggestions.map((suggestion, idx) => (
                  <button
                    key={`${suggestion}-${idx}`}
                    type="button"
                    onClick={() => void handleSend(suggestion)}
                    className="px-3 py-1.5 rounded-full bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/70 border border-[var(--border)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <span>{suggestion}</span>
                    <ArrowRight className="w-3 h-3 text-[var(--primary)]" />
                  </button>
                ))}
              </div>
            )}

            {/* Selected Image Preview */}
            {selectedImage && (
              <div className="relative w-fit">
                <img
                  src={selectedImage}
                  alt="Attachment preview"
                  className="h-16 w-16 rounded-xl object-cover border border-[var(--border)]"
                />
                <button
                  type="button"
                  onClick={() => setSelectedImage(null)}
                  aria-label="Remove image"
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[var(--text-primary)] text-[var(--surface)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {voiceError && (
              <div className="text-xs text-rose-700 px-1">{voiceError}</div>
            )}

            {/* Floating Pill Composer */}
            <div className="bg-[var(--surface-muted)] border border-[var(--border)] focus-within:border-[var(--primary)]/50 rounded-3xl px-3 py-2 flex items-end gap-2 transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <Tooltip content="Attach plant photo">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach plant photo"
                  className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer active:scale-95"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
              </Tooltip>

              <div className="flex-1 min-w-0 py-1.5">
                {isRecording ? (
                  <VoiceWaveform durationSeconds={recordingDuration} />
                ) : isTranscribing ? (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] h-[24px]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
                    <span>Transcribing voice...</span>
                  </div>
                ) : (
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = 'auto';
                      e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (!user) {
                          setAuthModalOpen(true);
                          return;
                        }
                        void handleSend();
                      }
                    }}
                    placeholder="Ask Sage about your plants, watering, or upload a leaf photo..."
                    className="w-full bg-transparent resize-none outline-none text-sm leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/75 max-h-[120px] block"
                  />
                )}
              </div>

              <Tooltip content={isRecording ? 'Stop recording' : 'Voice input'}>
                <button
                  type="button"
                  onClick={() => void handleToggleVoice()}
                  aria-label={isRecording ? 'Stop recording' : 'Voice input'}
                  className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer active:scale-95 ${
                    isRecording
                      ? 'bg-rose-100 text-rose-700'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]'
                  }`}
                >
                  {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4" />}
                </button>
              </Tooltip>

              <Tooltip content={rateLimitResetSec > 0 ? `Wait ${rateLimitResetSec}s` : 'Send message'}>
                <button
                  type="button"
                  disabled={isLoading || rateLimitResetSec > 0 || (!input.trim() && !selectedImage)}
                  onClick={() => {
                    if (!user) {
                      setAuthModalOpen(true);
                      return;
                    }
                    void handleSend();
                  }}
                  aria-label={rateLimitResetSec > 0 ? `Wait ${rateLimitResetSec}s` : 'Send message'}
                  className="w-9 h-9 shrink-0 rounded-full bg-[var(--primary)] hover:opacity-95 text-[var(--surface)] flex items-center justify-center transition-opacity disabled:opacity-40 cursor-pointer active:scale-95"
                >
                  <Send className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-[var(--text-secondary)]">
              <span>AI guidance only (not a guaranteed diagnosis). Uploaded photos are processed securely for your reply.</span>
              <span className="tabular-nums font-medium">
                {rateLimitResetSec > 0
                  ? `Rate limit · Wait ${rateLimitResetSec}s`
                  : `${promptsRemaining}/${promptLimit} prompts left / min`}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* ZONE 2: LIVE GARDEN CONTEXT PANEL */}
      {isDesktop ? (
        <AnimatePresence initial={false}>
          {isSpecimenOpen && (
            <motion.aside
              key="desktop-specimen"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 350, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: EASE_DAMPED }}
              className="h-full overflow-hidden border-l border-[var(--border)] bg-[var(--surface-muted)]"
            >
              {renderSpecimenPanel()}
            </motion.aside>
          )}
        </AnimatePresence>
      ) : (
        <AnimatePresence>
          {isSpecimenOpen && (
            <>
              <motion.div
                key="mobile-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsSpecimenOpen(false)}
                className="fixed inset-0 bg-black/25 backdrop-blur-[2px] z-40"
              />
              <motion.aside
                key="mobile-specimen"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: 0.28, ease: EASE_DAMPED }}
                className="fixed top-0 right-0 bottom-0 z-50 border-l border-[var(--border)] bg-[var(--surface-muted)]"
              >
                {renderSpecimenPanel()}
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode="login"
      />
    </div>
  );
};
