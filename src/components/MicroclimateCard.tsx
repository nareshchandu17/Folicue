import React, { useState } from 'react';
import { 
  Cloud, 
  Sun, 
  Droplets, 
  Wind, 
  Thermometer, 
  Gauge, 
  ShieldAlert, 
  ShieldCheck, 
  MapPin, 
  ChevronDown, 
  Sparkles, 
  CheckCircle2, 
  AlertTriangle, 
  Activity,
  X,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  WeatherData, 
  POPULAR_CITY_WEATHER, 
  getMicroclimateTailoredAdvice,
  MicroclimateAdvice 
} from '../services/weather';
import { useSubscription } from '../hooks/useSubscription';

interface MicroclimateCardProps {
  weather?: WeatherData;
  selectedCity?: string;
  onChangeCity?: (city: string) => void;
  plantName?: string;
  onQuickMist?: () => void;
  isMisting?: boolean;
}

export const MicroclimateCard: React.FC<MicroclimateCardProps> = ({
  weather,
  selectedCity = 'Bhimavaram',
  onChangeCity,
  plantName = 'your plant',
  onQuickMist,
  isMisting = false
}) => {
  const { isPro } = useSubscription();
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [localMisted, setLocalMisted] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Resolve current active weather data:
  // Prefer provided weather object, fallback to POPULAR_CITY_WEATHER, or default to Bhimavaram
  const activeWeather: WeatherData = weather || POPULAR_CITY_WEATHER[selectedCity] || {
    city: selectedCity,
    temp: 29,
    humidity: 73,
    condition: 'Clouds Conditions',
    icon: '04d'
  };

  const advice: MicroclimateAdvice = getMicroclimateTailoredAdvice(activeWeather, plantName);

  const popularCityList = Object.keys(POPULAR_CITY_WEATHER);

  const handleSelectCity = (city: string) => {
    if (onChangeCity) {
      onChangeCity(city);
    }
    setShowCityDropdown(false);
  };

  const handleMistClick = () => {
    if (onQuickMist) {
      onQuickMist();
    } else {
      setLocalMisted(true);
      setTimeout(() => setLocalMisted(false), 2500);
    }
    setActionFeedback("Leaves refreshed with gentle misting.");
    setTimeout(() => setActionFeedback(null), 3500);
  };

  const [acknowledgedAirflow, setAcknowledgedAirflow] = useState(false);

  const handleVentilationAction = () => {
    setAcknowledgedAirflow(true);
    setActionFeedback("Ventilation protocol acknowledged. Ensure 15–20 cm space between plant pots.");
    setTimeout(() => setActionFeedback(null), 4000);
  };

  const isHighHumidity = activeWeather.humidity >= 70;
  const isHighHeat = activeWeather.temp >= 30;

  return (
    <div className="botanical-card p-6 relative flex flex-col justify-between gap-5 h-full text-[var(--text-primary)]">
      <div className="flex flex-col gap-5">
        {/* Card Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 relative z-20">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-2xl font-normal text-[var(--text-primary)] leading-none">
                Micro-climate
              </h3>
              {isPro ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--warning-bg)] text-[var(--text-primary)] text-xs font-semibold">
                  Heat &amp; Humidity Alert
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.history.pushState({ tab: 'pricing' }, '', '/pricing');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }}
                  className="px-2.5 py-0.5 rounded-full bg-[var(--warning-bg)] hover:opacity-90 text-[var(--text-primary)] text-xs font-semibold transition-opacity cursor-pointer"
                >
                  Heat &amp; Humidity Alert
                </button>
              )}
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Atmospheric guidance tailored to {activeWeather.city} ambient sensors
            </p>
          </div>

          {/* City Selector Pill */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCityDropdown(!showCityDropdown)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/40 border border-[var(--border)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
              <span className="truncate max-w-[130px]">{activeWeather.city}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform ${showCityDropdown ? 'rotate-180' : ''}`} />
            </button>

            {/* City Selection Dropdown */}
            <AnimatePresence>
              {showCityDropdown && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  className="absolute right-0 top-full mt-2 w-64 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-component)] shadow-lg p-2 z-50 max-h-72 overflow-y-auto"
                >
                  <div className="px-2 py-1.5 text-[11px] uppercase font-semibold text-[var(--text-secondary)] tracking-wider border-b border-[var(--border)] mb-1 flex items-center justify-between">
                    <span>Select Location</span>
                    <X
                      className="w-3.5 h-3.5 cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      onClick={() => setShowCityDropdown(false)}
                    />
                  </div>
                  <div className="space-y-1">
                    {popularCityList.map((c) => {
                      const cData = POPULAR_CITY_WEATHER[c];
                      const isSelected = c === activeWeather.city;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => handleSelectCity(c)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                              : 'text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                          }`}
                        >
                          <div className="truncate pr-2">
                            <span className="block truncate">{c}</span>
                            <span className="text-[11px] text-[var(--text-secondary)] block font-normal">
                              {cData.condition}
                            </span>
                          </div>
                          <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                            <span className="text-[var(--text-primary)]">{cData.temp}°C</span>
                            <span className="text-[var(--primary)] ml-1.5">{cData.humidity}%</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Tailored Advice Banner */}
        <div className="rounded-[var(--radius-component)] bg-[var(--warning-bg)]/80 border border-amber-200/70 p-4 flex items-start gap-3">
          <span className="w-8 h-8 rounded-full bg-[var(--warning-bg)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
            {isHighHeat ? (
              <Sun className="w-4 h-4 text-amber-800" aria-hidden="true" />
            ) : (
              <Wind className="w-4 h-4 text-[var(--text-primary)]" aria-hidden="true" />
            )}
          </span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[13px] font-semibold text-[var(--text-primary)]">
              {advice.headline}
            </span>
            <p className="text-[13px] text-[var(--text-primary)]/90 leading-relaxed">
              {advice.secondaryAdvice}
            </p>
          </div>
        </div>

        {/* 4-Up Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="botanical-subcard p-3.5 flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Ambient Temp</span>
            <span className="font-display text-2xl font-normal text-[var(--text-primary)] tabular-nums">
              {activeWeather.temp}°C
            </span>
            <span className={`text-xs font-semibold ${isHighHeat ? 'text-amber-800' : 'text-[#1A7F4B]'}`}>
              {isHighHeat ? 'Elevated Heat' : 'Comfort Range'}
            </span>
          </div>

          <div className="botanical-subcard p-3.5 flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Humidity</span>
            <span className="font-display text-2xl font-normal text-[var(--text-primary)] tabular-nums">
              {activeWeather.humidity}%
            </span>
            <span className={`text-xs font-semibold ${isHighHumidity || activeWeather.humidity < 40 ? 'text-amber-800' : 'text-[#1A7F4B]'}`}>
              {isHighHumidity ? 'High Moisture' : activeWeather.humidity < 40 ? 'Arid Air' : 'Balanced RH'}
            </span>
          </div>

          <div className="botanical-subcard p-3.5 flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">VPD Index</span>
            <span className="font-display text-2xl font-normal text-[var(--text-primary)] tabular-nums">
              {advice.vpdIndex}
            </span>
            <span className={`text-xs font-semibold ${advice.vpdStatus === 'optimal' ? 'text-[#1A7F4B]' : 'text-amber-800'}`}>
              {advice.vpdStatus === 'optimal' ? 'Optimal' : advice.vpdStatus === 'low' ? 'Sluggish' : 'High Tension'}
            </span>
          </div>

          <div className="botanical-subcard p-3.5 flex flex-col gap-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Solar</span>
            <span className="font-display text-2xl font-normal text-[var(--text-primary)] truncate">
              {isHighHeat ? 'Direct' : 'Filtered'}
            </span>
            <span className={`text-xs font-semibold ${isHighHeat ? 'text-amber-800' : 'text-[var(--text-secondary)]'}`}>
              {isHighHeat ? 'Shade Midday' : 'Diffused Light'}
            </span>
          </div>
        </div>

        {/* 2x2 Protocol Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {advice.actionItems.map((item, idx) => {
            const isSunlight = item.category === 'Sunlight';
            const isVentilation = item.category === 'Ventilation';
            const isHydration = item.category === 'Hydration';

            const iconBg = isSunlight
              ? 'bg-[var(--success-bg)] text-[var(--text-primary)]'
              : isVentilation
              ? 'bg-[var(--warning-bg)] text-[var(--text-primary)]'
              : isHydration
              ? 'bg-[var(--humidity-bg)] text-[var(--text-primary)]'
              : 'bg-[var(--primary-soft)] text-[var(--primary)]';

            const badgeBg = item.isWarning
              ? 'bg-[var(--warning-bg)] text-[var(--text-primary)]'
              : isSunlight
              ? 'bg-[var(--success-bg)] text-[var(--text-primary)]'
              : isHydration
              ? 'bg-[var(--humidity-bg)] text-[var(--text-primary)]'
              : 'bg-[var(--primary-soft)] text-[var(--primary)]';

            return (
              <div key={idx} className="botanical-subcard p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}>
                      {isSunlight ? (
                        <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : isVentilation ? (
                        <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : isHydration ? (
                        <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Thermometer className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {item.category}
                    </span>
                  </div>

                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${badgeBg}`}>
                    {item.badge}
                  </span>
                </div>

                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border)]">
        <span className="text-[13px] text-[var(--text-secondary)]">
          Synchronized with {activeWeather.city} ambient conditions
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {isHighHumidity && (
            <button
              type="button"
              onClick={handleVentilationAction}
              className={`px-4 py-2 rounded-full border text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                acknowledgedAirflow
                  ? 'bg-[var(--success-bg)] border-[var(--success-bg)] text-[var(--text-primary)]'
                  : 'bg-[var(--surface)] hover:bg-[var(--surface-muted)] border-[var(--border)] text-[var(--text-primary)]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
              <span>{acknowledgedAirflow ? 'Airflow Acknowledged' : 'Acknowledge Airflow'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleMistClick}
            disabled={isMisting}
            className={`px-4 py-2 rounded-full text-[13px] font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              localMisted
                ? 'bg-[var(--success-bg)] text-[var(--text-primary)]'
                : 'botanical-btn-primary'
            }`}
          >
            <Droplets className={`w-4 h-4 ${isMisting ? 'animate-bounce' : ''}`} aria-hidden="true" />
            <span>{localMisted ? 'Misted Just Now' : 'Quick Mist Foliage'}</span>
          </button>
        </div>
      </div>

      {/* Toast Feedback Notification */}
      <AnimatePresence>
        {actionFeedback && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--primary)] text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <span>{actionFeedback}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
