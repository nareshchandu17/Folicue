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
    setActionFeedback("Foliar turgor restored via localized misting.");
    setTimeout(() => setActionFeedback(null), 3500);
  };

  const handleVentilationAction = () => {
    setActionFeedback("Ventilation protocol acknowledged. Ensure 15–20 cm space between plant pots.");
    setTimeout(() => setActionFeedback(null), 4000);
  };

  const isHighHumidity = activeWeather.humidity >= 70;
  const isHighHeat = activeWeather.temp >= 30;

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-lg relative overflow-hidden group">
      {/* Dynamic Ambient Background Glow */}
      <div 
        className="absolute -right-16 -top-16 w-52 h-52 rounded-full blur-[80px] pointer-events-none bg-[var(--primary-soft)]" 
      />

      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 relative z-10">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/25 text-[var(--primary)]">
            <Gauge className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[16px] font-display font-bold text-[var(--text-primary)] tracking-tight">
                Micro-climate
              </h3>
              {isPro ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary-soft)] border border-[var(--primary)]/25 text-[var(--primary)] font-mono font-bold uppercase">
                  Proactive Alerts Active
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    window.history.pushState({ tab: 'pricing' }, '', '/pricing');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] border border-[var(--border)] text-[#5A6D57] hover:text-[var(--primary)] font-mono font-bold uppercase transition-colors cursor-pointer"
                >
                  Grower: Heat &amp; Humidity Alerts
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#5A6D57] font-ui mt-0.5">
              Atmospheric guidance tailored to your local environment
            </p>
          </div>
        </div>

        {/* City Selector Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowCityDropdown(!showCityDropdown)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-semibold text-[var(--primary)] transition-all cursor-pointer shadow-sm"
          >
            <MapPin className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <span className="truncate max-w-[130px]">{activeWeather.city}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-[var(--primary)] transition-transform ${showCityDropdown ? 'rotate-180' : ''}`} />
          </button>

          {/* City Selection Dropdown */}
          <AnimatePresence>
            {showCityDropdown && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                className="absolute right-0 top-full mt-2 w-64 bg-[var(--surface)] border border-[var(--primary)]/25 rounded-[var(--radius-card)] shadow-2xl p-2 z-50 max-h-72 overflow-y-auto"
              >
                <div className="px-2 py-1.5 text-[10px] uppercase font-bold text-[var(--primary)] tracking-wider border-b border-[var(--border)] mb-1 flex items-center justify-between">
                  <span>Select Micro-climate Location</span>
                  <X 
                    className="w-3.5 h-3.5 cursor-pointer text-[#5A6D57] hover:text-[var(--primary)]" 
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
                        onClick={() => handleSelectCity(c)}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold border border-[var(--primary)]/25'
                            : 'text-[#425449] hover:bg-[var(--primary-soft)] hover:text-[var(--primary)]'
                        }`}
                      >
                        <div className="truncate pr-2">
                          <span className="block truncate">{c}</span>
                          <span className="text-[10px] text-[#5A6D57] block font-normal">
                            {cData.condition}
                          </span>
                        </div>
                        <div className="text-right shrink-0 font-mono text-[11px]">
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

      {/* Prominent Tailored Advice Hero Banner */}
      <div 
        className="p-4 rounded-2xl border mb-4 relative overflow-hidden transition-all bg-gradient-to-r from-[var(--surface)] to-[var(--primary-soft)]/45 border-[var(--primary)]/25 shadow-[var(--shadow)]"
      >
        <div className="flex items-start gap-3.5">
          <div 
            className="p-2.5 rounded-xl shrink-0 mt-0.5 bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/25"
          >
            {isHighHeat ? (
              <Sun className="w-5 h-5 text-amber-700 animate-pulse" />
            ) : isHighHumidity ? (
              <Wind className="w-5 h-5 text-[var(--primary)] animate-pulse" />
            ) : (
              <Wind className="w-5 h-5 text-[var(--primary)]" />
            )}
          </div>

          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm md:text-[16px] font-display font-bold text-[var(--text-primary)] tracking-wide">
                {advice.headline}
              </h4>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border ${
                advice.urgencyLevel === 'warning'
                  ? 'bg-[var(--warning-bg)] text-amber-700 border-amber-300/80'
                  : 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/25'
              }`}>
                {advice.urgencyLevel === 'warning' ? 'Immediate Advisory' : 'Microclimate Alert'}
              </span>
            </div>

            <p className="text-xs text-[#425449] leading-relaxed font-ui">
              {advice.secondaryAdvice}
            </p>
          </div>
        </div>
      </div>

      {/* Atmospheric Telemetry Dials Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
        {/* Temperature */}
        <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-center space-y-1">
          <div className="flex items-center justify-center gap-1 text-[10px] uppercase font-bold text-[#5A6D57]">
            <Thermometer className="w-3.5 h-3.5 text-amber-700" />
            <span>Ambient Temp</span>
          </div>
          <p className="text-[16px] font-mono font-bold text-[var(--text-primary)]">
            {activeWeather.temp}°C
          </p>
          <span className={`text-[9px] font-bold block truncate uppercase ${
            isHighHeat ? 'text-amber-700' : 'text-[var(--primary)]'
          }`}>
            {isHighHeat ? 'Elevated Heat' : 'Comfort Range'}
          </span>
        </div>

        {/* Humidity */}
        <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-center space-y-1">
          <div className="flex items-center justify-center gap-1 text-[10px] uppercase font-bold text-[#5A6D57]">
            <Droplets className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>Relative Humidity</span>
          </div>
          <p className="text-[16px] font-mono font-bold text-[var(--primary)]">
            {activeWeather.humidity}%
          </p>
          <span className={`text-[9px] font-bold block truncate uppercase ${
            isHighHumidity ? 'text-[var(--primary)]' : activeWeather.humidity < 40 ? 'text-amber-700' : 'text-[var(--primary)]'
          }`}>
            {isHighHumidity ? 'High Moisture' : activeWeather.humidity < 40 ? 'Arid Air' : 'Balanced RH'}
          </span>
        </div>

        {/* Vapor Pressure Deficit */}
        <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-center space-y-1">
          <div className="flex items-center justify-center gap-1 text-[10px] uppercase font-bold text-[#5A6D57]">
            <Activity className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>VPD Index</span>
          </div>
          <p className="text-[16px] font-mono font-bold text-[var(--primary)]">
            {advice.vpdIndex}
          </p>
          <span className={`text-[9px] font-bold block truncate uppercase ${
            advice.vpdStatus === 'optimal' ? 'text-[var(--primary)]' : 'text-amber-700'
          }`}>
            {advice.vpdStatus === 'optimal' ? 'Optimal Transpiration' : advice.vpdStatus === 'low' ? 'Sluggish Gas Exchange' : 'Evaporative Tension'}
          </span>
        </div>

        {/* Solar Radiation */}
        <div className="p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-center space-y-1">
          <div className="flex items-center justify-center gap-1 text-[10px] uppercase font-bold text-[#5A6D57]">
            <Sun className="w-3.5 h-3.5 text-amber-700" />
            <span>Solar Intensity</span>
          </div>
          <p className="text-xs font-mono font-bold text-[var(--text-primary)] pt-0.5 truncate">
            {isHighHeat ? 'High Irradiance' : 'Filtered / Mild'}
          </p>
          <span className={`text-[9px] font-bold block truncate uppercase ${
            isHighHeat ? 'text-amber-700' : 'text-[var(--primary)]'
          }`}>
            {isHighHeat ? 'Avoid Direct Light' : 'Diffused Light'}
          </span>
        </div>
      </div>

      {/* Tailored Action Recommendations Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        {advice.actionItems.map((item, idx) => {
          const isSunlight = item.category === 'Sunlight';
          const isVentilation = item.category === 'Ventilation';

          return (
            <div 
              key={idx} 
              className="p-3.5 rounded-xl border transition-all bg-[var(--surface-muted)] border-[var(--border)]"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5">
                  {isSunlight ? (
                    <Sun className="w-3.5 h-3.5 text-amber-700" />
                  ) : isVentilation ? (
                    <Wind className="w-3.5 h-3.5 text-[var(--primary)]" />
                  ) : item.category === 'Hydration' ? (
                    <Droplets className="w-3.5 h-3.5 text-[var(--primary)]" />
                  ) : (
                    <Gauge className="w-3.5 h-3.5 text-[var(--primary)]" />
                  )}
                  <span className="text-[11px] font-bold text-[#425449] uppercase tracking-wider">
                    {item.category} Protocol
                  </span>
                </div>

                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase ${
                  item.isWarning 
                    ? 'bg-[var(--warning-bg)] text-amber-700 border border-amber-300/80' 
                    : 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border)]'
                }`}>
                  {item.badge}
                </span>
              </div>

              <p className="text-xs font-semibold text-[var(--text-primary)] mb-1">
                {item.headline}
              </p>
              
              <p className="text-[11px] text-[#5A6D57] leading-relaxed font-ui">
                {item.detail}
              </p>
            </div>
          );
        })}
      </div>

      {/* Actionable Execution Bar & Feedback */}
      <div className="pt-3 border-t border-[var(--border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#425449]">
          <ShieldCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <span className="text-[11px] text-[#5A6D57]">
            Synchronized with <span className="text-[var(--primary)] font-semibold">{activeWeather.city}</span> ambient conditions
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isHighHumidity && (
            <button
              type="button"
              onClick={handleVentilationAction}
              className="px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)] border border-[var(--primary)]/25 text-[var(--primary)] text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Wind className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>Acknowledge Airflow</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleMistClick}
            disabled={isMisting}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
              localMisted
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/25'
                : 'bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] shadow-[var(--shadow)] hover:scale-105 active:scale-95'
            }`}
          >
            <Droplets className={`w-3.5 h-3.5 ${isMisting ? 'animate-bounce' : ''}`} />
            <span>{localMisted ? 'Foliage Misted ✓' : 'Quick Mist Foliage'}</span>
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
            className="mt-3 p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--primary)]/25 text-[var(--primary)] text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <span className="font-ui">{actionFeedback}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
