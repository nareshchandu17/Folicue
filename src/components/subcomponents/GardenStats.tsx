import React from 'react';
import { motion } from 'motion/react';

interface GardenStatsProps {
  stats: {
    avgHealth: number;
    mood: string;
  } | null;
  count: number;
}

export const GardenStats: React.FC<GardenStatsProps> = ({ stats, count }) => {
  if (!stats) return null;

  return (
    <motion.div 
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-10"
    >
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-lg flex flex-col items-center justify-center gap-2">
        <div className="text-[10px] uppercase font-bold text-[#5A6D57] tracking-widest text-center">Avg. Health</div>
        <div className={`text-3xl font-display font-bold ${stats.avgHealth > 70 ? 'text-[var(--primary)]' : 'text-amber-700'}`}>
          {stats.avgHealth}%
        </div>
        <div className="w-full h-1.5 bg-[var(--surface-muted)] rounded-full overflow-hidden mt-1 border border-[var(--border)]">
          <div className="h-full bg-[var(--primary)] shadow-glow-green" style={{ width: `${stats.avgHealth}%` }} />
        </div>
      </div>
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-lg flex flex-col items-center justify-center gap-2">
        <div className="text-[10px] uppercase font-bold text-[#5A6D57] tracking-widest text-center">General Mood</div>
        <div className="text-2xl font-display font-bold text-[var(--primary)]">
          {stats.mood}
        </div>
        <p className="text-[10px] text-[#5A6D57] font-ui">Based on {count} plants</p>
      </div>
      <div className="hidden md:flex bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-lg flex-col items-center justify-center gap-2">
        <div className="text-[10px] uppercase font-bold text-[#5A6D57] tracking-widest text-center">Care Horizon</div>
        <div className="text-2xl font-display font-bold text-[var(--primary)]">
          3 Tasks
        </div>
        <p className="text-[10px] text-[#5A6D57] font-ui">Next 48 hours</p>
      </div>
    </motion.div>
  );
};
