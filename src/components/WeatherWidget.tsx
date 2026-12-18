import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CloudRain, Sun, Thermometer, Droplets, MapPin, AlertCircle, RefreshCw } from 'lucide-react';
import { getCurrentWeather, WeatherData, getWateringAdvice, POPULAR_CITY_WEATHER } from '../services/weather';

interface WeatherWidgetProps {
  plantName: string;
  selectedCity?: string;
  weatherTemp?: number;
  weatherHumidity?: number;
}

export const WeatherWidget: React.FC<WeatherWidgetProps> = ({
  plantName,
  selectedCity,
  weatherTemp,
  weatherHumidity
}) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedCity) {
      const preset = POPULAR_CITY_WEATHER[selectedCity];
      setWeather({
        city: selectedCity,
        temp: weatherTemp ?? preset?.temp ?? 29,
        humidity: weatherHumidity ?? preset?.humidity ?? 73,
        condition: preset?.condition ?? 'Local Weather',
        icon: preset?.icon ?? '02d'
      });
      setError(null);
      setLoading(false);
    }
  }, [selectedCity, weatherTemp, weatherHumidity]);

  const handleRequestLocationWeather = () => {
    if (!navigator.geolocation) {
      setError('Location is not supported by this browser.');
      return;
    }
    setLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const data = await getCurrentWeather(latitude, longitude);
          setWeather(data);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Weather sync failed');
        } finally {
          setLoading(false);
        }
      },
      () => {
        setError('Location access denied. Please choose a city from the top bar instead.');
        setLoading(false);
      }
    );
  };

  if (loading) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 flex flex-col items-center justify-center gap-3 min-h-[160px]">
        <RefreshCw className="w-6 h-6 text-[var(--primary)] animate-spin" aria-hidden="true" />
        <span className="text-[11px] uppercase tracking-widest text-[var(--text-secondary)] font-semibold">Loading local weather...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 flex flex-col items-center justify-center gap-3 min-h-[160px]">
        <AlertCircle className="w-6 h-6 text-rose-700" aria-hidden="true" />
        <span className="text-xs text-[var(--text-secondary)] text-center font-ui">{error}</span>
      </div>
    );
  }

  if (!weather) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 flex flex-col items-center justify-center gap-3 min-h-[160px] text-center">
        <MapPin className="w-5 h-5 text-[var(--primary)]" aria-hidden="true" />
        <p className="text-xs text-[var(--text-secondary)] font-ui">
          Share your location only if you want live local weather care tips for {plantName}.
        </p>
        <button
          type="button"
          onClick={handleRequestLocationWeather}
          className="px-4 py-2 rounded-full bg-[var(--primary)] text-[var(--surface)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
        >
          Use My Location
        </button>
      </div>
    );
  }

  const advice = getWateringAdvice(weather, plantName);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 relative overflow-hidden group shadow-lg"
    >
      {/* Background Atmosphere Effect */}
      <div className={`absolute -right-10 -top-10 w-40 h-40 rounded-full blur-[60px] opacity-20 transition-colors duration-1000 ${
        weather.condition.toLowerCase().includes('rain') ? 'bg-cyan-500' : 'bg-emerald-400'
      }`} />

      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-[var(--primary)]" />
          <span className="text-[10px] uppercase tracking-widest text-[#425449] font-bold">{weather.city}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]">
            <Thermometer className="w-3 h-3 text-amber-700" />
            <span className="text-xs font-bold text-[var(--text-primary)]">{weather.temp}°C</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]">
            <Droplets className="w-3 h-3 text-teal-700" />
            <span className="text-xs font-bold text-[var(--text-primary)]">{weather.humidity}%</span>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-[var(--primary-soft)]/65 border border-[var(--border)]">
            {weather.condition.toLowerCase().includes('rain') ? (
              <CloudRain className="w-8 h-8 text-teal-700" />
            ) : (
              <Sun className="w-8 h-8 text-amber-700" />
            )}
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-[var(--primary)] font-bold">Weather Intelligence</div>
            <div className="text-xl font-display text-[var(--text-primary)] leading-tight">{weather.condition} Conditions</div>
          </div>
        </div>

        <div className={`p-4 rounded-xl border ${
          advice.intensity === 'high' 
            ? 'bg-rose-50 border-rose-200 text-rose-700' 
            : advice.intensity === 'medium'
            ? 'bg-[var(--accent)]/60 border-[var(--accent-strong)] text-teal-700'
            : 'bg-[var(--surface-muted)] border-[var(--primary)]/25 text-[var(--primary)]'
        }`}>
          <div className="flex gap-3 items-start">
            <AlertCircle className={`w-4 h-4 mt-0.5 shrink-0 ${
              advice.intensity === 'high' ? 'text-rose-700' : 'text-teal-700'
            }`} />
            <p className="text-xs font-ui leading-relaxed">
              {advice.advice}
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
