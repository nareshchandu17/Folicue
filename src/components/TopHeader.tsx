import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  MapPin, 
  ChevronDown, 
  Cloud, 
  Droplets, 
  Bell, 
  Menu, 
  X, 
  Mic, 
  MicOff, 
  Loader2, 
  Sparkles, 
  AlertCircle, 
  Check,
  Sprout,
  Volume2,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { useVoice } from '../hooks/useVoice';
import { DashboardPlant } from '../types/botanical';

interface TopHeaderProps {
  onSearch: (query: string) => void;
  selectedCity: string;
  onChangeCity: (city: string) => void;
  weatherTemp: number;
  weatherHumidity: number;
  onOpenNotifications: () => void;
  onToggleMobileSidebar?: () => void;
  gardenPlants?: DashboardPlant[];
  onSelectPlant?: (plant: DashboardPlant) => void;
  onOpenAuthModal?: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  onSearch,
  selectedCity,
  onChangeCity,
  weatherTemp,
  weatherHumidity,
  onOpenNotifications,
  onToggleMobileSidebar,
  gardenPlants = [],
  onSelectPlant,
  onOpenAuthModal,
  isSidebarOpen = true,
  onToggleSidebar
}) => {
  const { user, isEmailVerified } = useAuth();
  const { notifications } = useNotifications();
  const [searchQuery, setSearchQuery] = useState('');
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [lastVoiceMatch, setLastVoiceMatch] = useState<DashboardPlant | null>(null);
  const [voiceToast, setVoiceToast] = useState<string | null>(null);

  const {
    isRecording,
    isTranscribing,
    recordingDuration,
    audioLevel,
    interimTranscript,
    voiceError,
    setVoiceError,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoice();

  const unreadCount = notifications.filter(n => !n.read).length;

  const popularCities = [
    'Bhimavaram',
    'Phoenix (Arid Desert)',
    'Denver (Low Humidity)',
    'Dubai (Dry Heat)',
    'Hyderabad',
    'Bangalore',
    'San Francisco',
    'London',
    'Tokyo',
    'Singapore',
    'Sydney'
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchQuery);
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleVoiceTrigger = async () => {
    if (isRecording) {
      await handleStopVoiceSearch();
    } else {
      setVoiceError(null);
      setLastVoiceMatch(null);
      await startRecording();
    }
  };

  const handleStopVoiceSearch = async () => {
    const transcribedText = await stopRecording();
    if (transcribedText && transcribedText.trim()) {
      const cleanQuery = transcribedText.trim();
      setSearchQuery(cleanQuery);
      onSearch(cleanQuery);

      // Try matching against saved garden plants
      const match = gardenPlants.find(p => 
        p.name.toLowerCase().includes(cleanQuery.toLowerCase()) ||
        p.scientificName.toLowerCase().includes(cleanQuery.toLowerCase()) ||
        (p.nickname && p.nickname.toLowerCase().includes(cleanQuery.toLowerCase()))
      );

      if (match) {
        setLastVoiceMatch(match);
        setVoiceToast(`Found "${match.name}" in your garden`);
        if (onSelectPlant) {
          onSelectPlant(match);
        }
      } else {
        setVoiceToast(`Searched for "${cleanQuery}"`);
      }

      setTimeout(() => {
        setVoiceToast(null);
        setLastVoiceMatch(null);
      }, 4000);
    }
  };

  const handleCancelVoice = () => {
    cancelRecording();
  };

  return (
    <header className="h-16 px-4 md:px-6 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)] flex items-center justify-between gap-4 sticky top-0 z-30">
      {/* Left: Mobile Menu Trigger + Search Bar */}
      <div className="flex items-center gap-2.5 flex-1 max-w-xl relative">
        {onToggleMobileSidebar && (
          <button 
            onClick={onToggleMobileSidebar}
            className="md:hidden p-2 text-[var(--primary)] hover:bg-[var(--primary-soft)] rounded-[var(--radius-component)] border border-[var(--border)] cursor-pointer shrink-0"
            title="Open Mobile Navigation"
            aria-label="Open Mobile Navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        {/* ACTIVE VOICE RECORDING SEARCH BAR */}
        {isRecording ? (
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full bg-[var(--surface-muted)] border border-[var(--accent-strong)] rounded-[var(--radius-pill)] px-3.5 py-1.5 flex items-center justify-between gap-2 shadow-[var(--shadow)] relative overflow-hidden"
          >
            {/* Pulsing Recording Indicator */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
              <span className="text-[11px] font-mono font-bold text-red-600">
                {formatDuration(recordingDuration)}
              </span>
            </div>

            {/* Audio Waveform Bars */}
            <div className="flex items-center gap-0.5 h-4 px-1 shrink-0">
              {[0.6, 1.3, 0.9, 1.8, 1.2, 0.7].map((factor, idx) => {
                const height = Math.max(4, Math.min(16, (audioLevel / 5) * factor + 3));
                return (
                  <motion.div
                    key={idx}
                    animate={{ height }}
                    transition={{ duration: 0.1 }}
                    className="w-0.5 bg-[var(--primary)] rounded-full"
                  />
                );
              })}
            </div>

            {/* Spoken Text / Placeholder */}
            <div className="flex-1 min-w-0 px-2 text-left">
              <p className="text-xs text-[var(--text-primary)] truncate italic">
                {interimTranscript ? `"${interimTranscript}"` : "Listening... Speak a plant name (e.g., 'Monstera')"}
              </p>
            </div>

            {/* Voice Actions: Cancel & Search */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleCancelVoice}
                className="p-1 rounded-full text-[var(--text-secondary)] hover:text-red-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Cancel voice search"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleStopVoiceSearch}
                className="px-2.5 py-1 rounded-[var(--radius-pill)] bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                title="Search spoken query"
              >
                <Check className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Search</span>
              </button>
            </div>
          </motion.div>
        ) : (
          /* STANDARD SEARCH INPUT WITH VOICE SEARCH TRIGGER BUTTON */
          <form onSubmit={handleSearchSubmit} className="relative w-full">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input 
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onSearch(e.target.value);
              }}
              placeholder="Search plants, symptoms, or click mic to speak..."
              className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-[var(--radius-pill)] pl-10 pr-16 py-2 text-xs md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)] transition-all"
            />
            
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {/* Clear Query Button */}
              {searchQuery && (
                <button 
                  type="button" 
                  onClick={() => { setSearchQuery(''); onSearch(''); }}
                  className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  title="Clear input"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* VOICE SEARCH MIC TRIGGER BUTTON */}
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={handleVoiceTrigger}
                className={`p-1.5 rounded-full transition-all cursor-pointer flex items-center justify-center ${
                  isTranscribing 
                    ? 'text-[var(--primary)] bg-[var(--primary-soft)] border border-[var(--accent-strong)]' 
                    : 'text-[var(--primary)] hover:bg-[var(--primary-soft)]'
                }`}
                title="Voice Search (Speak plant name)"
              >
                {isTranscribing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </motion.button>
            </div>
          </form>
        )}

        {/* VOICE TRANSCRIBING OVERLAY / FEEDBACK TOAST */}
        <AnimatePresence>
          {isTranscribing && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="absolute top-full left-0 mt-2 z-50 px-3 py-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-component)] shadow-[var(--shadow)] flex items-center gap-2 text-[var(--text-primary)] text-xs"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
              <span>Transcribing voice query with Gemini AI...</span>
            </motion.div>
          )}

          {voiceToast && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              className="absolute top-full left-0 mt-2 z-50 px-3.5 py-2 bg-[var(--surface)] border border-[var(--accent-strong)] rounded-[var(--radius-component)] shadow-[var(--shadow)] flex items-center gap-2 text-[var(--text-primary)] text-xs backdrop-blur-md"
            >
              <Sprout className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span className="font-semibold">{voiceToast}</span>
              {lastVoiceMatch && (
                <span className="text-[10px] px-2 py-0.5 rounded-[var(--radius-pill)] bg-[var(--primary-soft)] text-[var(--primary)] font-bold ml-1">
                  Matched
                </span>
              )}
            </motion.div>
          )}

          {voiceError && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="absolute top-full left-0 mt-2 z-50 px-3.5 py-2 bg-rose-50 border border-rose-200 rounded-[var(--radius-component)] shadow-[var(--shadow)] flex items-center justify-between gap-3 text-rose-700 text-xs"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>{voiceError}</span>
              </div>
              <button 
                onClick={() => setVoiceError(null)}
                className="p-1 hover:text-rose-900 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Right: Location, Weather, Notifications, Profile Avatar */}
      <div className="flex items-center gap-3 md:gap-4 shrink-0">
        {/* Location Dropdown */}
        <div className="relative">
          <button 
            onClick={() => setShowCityPicker(!showCityPicker)}
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)] px-3 py-1.5 rounded-[var(--radius-pill)] bg-[var(--surface-muted)] border border-[var(--border)] transition-colors cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span className="truncate max-w-[100px]">{selectedCity}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          </button>

          {showCityPicker && (
            <div className="absolute top-full right-0 mt-2 w-48 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-component)] shadow-[var(--shadow)] p-2 z-50">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-bold px-2 py-1">
                Select Location
              </p>
              <div className="max-h-48 overflow-y-auto space-y-0.5">
                {popularCities.map((city) => (
                  <button
                    key={city}
                    onClick={() => {
                      onChangeCity(city);
                      setShowCityPicker(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors cursor-pointer ${
                      selectedCity === city 
                        ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold' 
                        : 'text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    {city}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Weather Indicator */}
        <div className="hidden sm:flex items-center gap-3 text-xs font-medium text-[var(--text-primary)] bg-[var(--surface-muted)] px-3 py-1.5 rounded-[var(--radius-pill)] border border-[var(--border)]">
          <div className="flex items-center gap-1">
            <Cloud className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span className="tabular-nums">{weatherTemp}°C</span>
          </div>
          <div className="w-px h-3 bg-[var(--border)]" />
          <div className="flex items-center gap-1 text-[var(--primary)]">
            <Droplets className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span className="tabular-nums">{weatherHumidity}%</span>
          </div>
        </div>

        {/* Notifications Icon Button */}
        <button 
          onClick={onOpenNotifications}
          className="relative p-2 rounded-[var(--radius-pill)] bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-primary)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
          title="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-[var(--surface)]" />
          )}
        </button>

        {/* Header Avatar / Auth Trigger */}
        <div className="shrink-0">
          {user ? (
            <button
              onClick={onOpenAuthModal}
              className="relative rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer"
              title={isEmailVerified ? `${user.displayName || user.email} (Verified)` : 'Click to complete email verification'}
            >
              <img 
                src={user?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'} 
                alt="User avatar" 
                className="w-8 h-8 rounded-full object-cover border border-[var(--border)]"
              />
              {!isEmailVerified && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-amber-500 border-2 border-[var(--surface)] rounded-full" />
              )}
            </button>
          ) : (
            <button
              onClick={onOpenAuthModal}
              className="px-4 py-1.5 rounded-[var(--radius-pill)] bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs transition-all shadow-sm cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
