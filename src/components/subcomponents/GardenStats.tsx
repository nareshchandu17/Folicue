import React from 'react';
import { motion } from 'motion/react';

interface GardenStatsProps {
  stats: {
    avgHealth: number;
    mood: string;
  } | null;
  count: number;
  pendingTasksCount?: number;
}

export const GardenStats: React.FC<GardenStatsProps> = ({
  stats,
  count,
  pendingTasksCount = 0
}) => {
  if (!stats) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6"
    >
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-[var(--shadow)] flex flex-col items-center justify-center gap-2">
        <div className="text-[10px] uppercase font-bold text-[#4D5E54] tracking-widest text-center">
          Avg. Health
        </div>
        <div
          className={`text-3xl font-display font-bold ${
            stats.avgHealth > 70 ? 'text-[#2C4718]' : 'text-amber-700'
          }`}
        >
          {stats.avgHealth}%
        </div>
        <div className="w-full h-1.5 bg-[var(--surface-muted)] rounded-full overflow-hidden mt-1 border border-[var(--border)]">
          <div
            className={`h-full ${stats.avgHealth > 70 ? 'bg-[var(--primary)]' : 'bg-amber-500'}`}
            style={{ width: `${stats.avgHealth}%` }}
          />
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-[var(--shadow)] flex flex-col items-center justify-center gap-2">
        <div className="text-[10px] uppercase font-bold text-[#4D5E54] tracking-widest text-center">
          General Mood
        </div>
        <div className="text-2xl font-display font-bold text-[#2C4718]">{stats.mood}</div>
        <p className="text-[11px] text-[#4D5E54] font-ui">
          Based on {count} {count === 1 ? 'plant' : 'plants'}
        </p>
      </div>

      <div className="hidden md:flex bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 shadow-[var(--shadow)] flex-col items-center justify-center gap-2">
        <div className="text-[10px] uppercase font-bold text-[#4D5E54] tracking-widest text-center">
          Active Reminders
        </div>
        <div className="text-2xl font-display font-bold text-[#2C4718]">
          {pendingTasksCount === 0
            ? 'All Caught Up'
            : `${pendingTasksCount} ${pendingTasksCount === 1 ? 'Task' : 'Tasks'}`}
        </div>
        <p className="text-[11px] text-[#4D5E54] font-ui">
          {pendingTasksCount === 0 ? 'No pending care due' : 'Scheduled across your garden'}
        </p>
      </div>
    </motion.div>
  );
};
