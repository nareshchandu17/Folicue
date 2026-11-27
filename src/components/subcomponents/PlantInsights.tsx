import React from 'react';
import { Sparkles, Droplets, Sun } from 'lucide-react';

interface PlantInsightsProps {
  insights: string[];
  predictedNeeds: {
    watering: string;
    light: string;
  };
}

export const PlantInsights: React.FC<PlantInsightsProps> = ({ insights, predictedNeeds }) => {
  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 flex flex-col justify-between shadow-lg">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="text-[10px] uppercase tracking-widest text-[var(--primary)] font-bold">Neural Insights</div>
          <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
        </div>
        <div className="space-y-4">
          {insights.map((insight, idx) => (
            <div key={idx} className="flex gap-3 items-start group">
              <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] group-hover:scale-150 transition-transform shrink-0" />
              <p className="text-xs text-[#425449] font-ui leading-relaxed">{insight}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 pt-4 border-t border-[var(--border)]">
        <div className="text-[10px] uppercase tracking-widest text-[#5A6D57] font-bold mb-3">Priority Adjustments</div>
        <div className="flex flex-col gap-2">
          <div className="px-3 py-2 bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl text-[10px] font-bold text-[var(--text-primary)] flex items-center justify-between group overflow-hidden">
            <div className="flex items-center gap-2">
              <button className="cursor-pointer"><Droplets className="w-3.5 h-3.5 text-teal-700" /></button>
              <span className="text-[#5A6D57]">Soil Hydro</span>
            </div>
            <span className="text-teal-700 bg-[var(--accent)]/60 border border-[var(--accent-strong)] px-2 py-0.5 rounded-lg truncate max-w-[100px]">
              {predictedNeeds.watering}
            </span>
          </div>
          <div className="px-3 py-2 bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl text-[10px] font-bold text-[var(--text-primary)] flex items-center justify-between group overflow-hidden">
            <div className="flex items-center gap-2">
              <button className="cursor-pointer"><Sun className="w-3.5 h-3.5 text-amber-700" /></button>
              <span className="text-[#5A6D57]">Luminance</span>
            </div>
            <span className="text-amber-700 bg-[var(--warning-bg)] border border-amber-300/80 px-2 py-0.5 rounded-lg truncate max-w-[100px]">
              {predictedNeeds.light}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
