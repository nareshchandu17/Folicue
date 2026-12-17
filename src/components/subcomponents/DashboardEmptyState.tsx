import React from 'react';
import { motion } from 'motion/react';
import {
  Camera,
  Stethoscope,
  BookOpen,
  Calendar,
  MessageSquare,
  ArrowRight,
  Droplets,
  Sun,
  ShieldCheck,
  Sprout
} from 'lucide-react';

interface DashboardEmptyStateProps {
  onNavigateToTab: (tab: any) => void;
  onLoadStarterPlants?: () => void;
}

export const DashboardEmptyState: React.FC<DashboardEmptyStateProps> = ({
  onNavigateToTab
}) => {
  return (
    <div className="w-full max-w-5xl mx-auto pb-16 px-4 md:px-6 space-y-8 text-[#202B26]">
      {/* 1. Hero Welcome Banner */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative overflow-hidden rounded-[var(--radius-card)] bg-[var(--surface)] border border-[var(--border)] p-6 md:p-10 shadow-[var(--shadow)]"
      >
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EBF5EE] border border-[#D4E8DA] text-[#1B4332] text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-[var(--primary)] animate-pulse" />
            <span>Welcome to Floravia</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-display font-bold text-[#202B26] tracking-tight leading-tight">
            Bring your plants to life
          </h2>

          <p className="text-[#4D5E54] text-sm sm:text-[16px] leading-relaxed">
            Keep your house and garden plants healthy, thriving, and on schedule. Add your first plant to get personalized care routines, watering reminders, and health tracking.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => onNavigateToTab('identify')}
              className="px-5 py-3 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-sm flex items-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Add Your First Plant</span>
              <ArrowRight className="w-4 h-4 ml-0.5" />
            </button>

            <button
              onClick={() => onNavigateToTab('diagnose')}
              className="px-5 py-3 rounded-xl bg-[var(--surface-muted)] hover:bg-[#EBF5EE] border border-[var(--border)] text-[#202B26] font-semibold text-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <Stethoscope className="w-4 h-4 text-rose-600" />
              <span>Diagnose a Sick Plant</span>
            </button>
          </div>
        </div>
      </motion.div>

      {/* 2. Action Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.06 }}
          onClick={() => onNavigateToTab('identify')}
          className="group relative p-6 rounded-[var(--radius-card)] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent-strong)] transition-all duration-200 cursor-pointer flex flex-col justify-between shadow-[var(--shadow)]"
        >
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#EBF5EE] border border-[#D4E8DA] flex items-center justify-center text-[#1B4332] group-hover:scale-105 transition-transform">
              <Camera className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-display font-bold text-[#202B26] group-hover:text-[#2C4718] transition-colors">
              Scan & Identify
            </h3>
            <p className="text-sm text-[#4D5E54] leading-relaxed">
              Take or upload a photo of any leaf, flower, or succulent. Get the exact species name, care needs, and light requirements in seconds.
            </p>
          </div>

          <div className="pt-5 flex items-center gap-1.5 text-xs font-bold text-[#1B4332] group-hover:translate-x-1 transition-transform">
            <span>Scan a photo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          onClick={() => onNavigateToTab('diagnose')}
          className="group relative p-6 rounded-[var(--radius-card)] bg-[var(--surface)] border border-[var(--border)] hover:border-rose-200 transition-all duration-200 cursor-pointer flex flex-col justify-between shadow-[var(--shadow)]"
        >
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 group-hover:scale-105 transition-transform">
              <Stethoscope className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-display font-bold text-[#202B26] group-hover:text-rose-700 transition-colors">
              Plant Doctor & Health Check
            </h3>
            <p className="text-sm text-[#4D5E54] leading-relaxed">
              Notice yellowing leaves, brown tips, or sudden wilting? Upload a close-up photo to check for root rot, pests, or nutrient deficiencies with treatment steps.
            </p>
          </div>

          <div className="pt-5 flex items-center gap-1.5 text-xs font-bold text-rose-700 group-hover:translate-x-1 transition-transform">
            <span>Check symptoms</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </motion.div>
      </div>

      {/* 3. Helpful Tools & Resources */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#4D5E54]">
          Helpful Plant Tools
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <button
            onClick={() => onNavigateToTab('guide')}
            className="p-4 rounded-2xl bg-[var(--surface)] hover:bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--accent-strong)] text-left transition-all cursor-pointer group flex items-start gap-3.5 shadow-sm"
          >
            <div className="p-2.5 rounded-xl bg-[var(--warning-bg)] text-amber-700 shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#202B26] group-hover:text-[#2C4718] transition-colors">
                Plant Care Library
              </div>
              <p className="text-xs text-[#4D5E54] mt-0.5 leading-snug">
                Browse detailed watering, soil, and light specs for popular houseplants.
              </p>
            </div>
          </button>

          <button
            onClick={() => onNavigateToTab('calendar')}
            className="p-4 rounded-2xl bg-[var(--surface)] hover:bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--accent-strong)] text-left transition-all cursor-pointer group flex items-start gap-3.5 shadow-sm"
          >
            <div className="p-2.5 rounded-xl bg-[#EBF5EE] text-[#1B4332] shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#202B26] group-hover:text-[#2C4718] transition-colors">
                Care Calendar
              </div>
              <p className="text-xs text-[#4D5E54] mt-0.5 leading-snug">
                View your upcoming watering and feeding schedule in one place.
              </p>
            </div>
          </button>

          <button
            onClick={() => onNavigateToTab('chat')}
            className="p-4 rounded-2xl bg-[var(--surface)] hover:bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--accent-strong)] text-left transition-all cursor-pointer group flex items-start gap-3.5 shadow-sm"
          >
            <div className="p-2.5 rounded-xl bg-[var(--primary-soft)] text-[#2C4718] shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#202B26] group-hover:text-[#2C4718] transition-colors">
                Gardening Assistant
              </div>
              <p className="text-xs text-[#4D5E54] mt-0.5 leading-snug">
                Ask any question about repotting, pruning, sunlight, or fertilizers.
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* 4. Quick Houseplant Care Essentials */}
      <div className="p-5 md:p-6 rounded-[var(--radius-card)] bg-[var(--surface)] border border-[var(--border)] space-y-4 shadow-[var(--shadow)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sprout className="w-4 h-4 text-[var(--primary)]" />
            <h4 className="text-sm font-bold text-[#202B26]">
              Quick Houseplant Care Essentials
            </h4>
          </div>
          <button
            onClick={() => onNavigateToTab('guide')}
            className="text-xs font-bold text-[#1B4332] hover:underline transition-colors cursor-pointer flex items-center gap-1"
          >
            <span>View all guides</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#202B26]">
              <Droplets className="w-3.5 h-3.5 text-[#1B4332]" />
              <span>Watering Rule of Thumb</span>
            </div>
            <p className="text-xs text-[#4D5E54] leading-relaxed">
              When in doubt, wait one more day. Most indoor plants recover faster from slight dryness than from soggy root rot.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#202B26]">
              <Sun className="w-3.5 h-3.5 text-amber-600" />
              <span>Bright Indirect Light</span>
            </div>
            <p className="text-xs text-[#4D5E54] leading-relaxed">
              Position plants within 3–5 feet of an east or south window protected by sheer curtains to prevent leaf sunburn.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#202B26]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1B4332]" />
              <span>Proper Drainage</span>
            </div>
            <p className="text-xs text-[#4D5E54] leading-relaxed">
              Always use pots with drainage holes and empty decorative drip saucers 20 minutes after watering.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
