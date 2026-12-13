import React from 'react';
import { motion } from 'motion/react';
import { Sprout, Plus, Activity, CloudRain, History, TrendingUp, BookOpen } from 'lucide-react';
import { EmptyState } from '../EmptyState';

interface EmptyGardenProps {
  onNavigateToTab?: (tab: string) => void;
}

export const EmptyGarden: React.FC<EmptyGardenProps> = ({
  onNavigateToTab
}) => {
  return (
    <div className="max-w-3xl mx-auto py-4 px-2 sm:px-4 space-y-8">
      <EmptyState
        variant="hero"
        icon={Sprout}
        badge="Botanical Sanctuary"
        title="Your Garden is Empty"
        description="You haven't added or scanned any botanical specimens yet. Identify your first houseplant using AI camera vision to start building your personal sanctuary with automated care schedules."
        action={{
          label: 'Scan & Identify Plant',
          onClick: () => (onNavigateToTab ? onNavigateToTab('identify') : (window.location.hash = '#identify')),
          icon: Plus
        }}
        secondaryAction={{
          label: 'Browse Care Guides',
          onClick: () => (onNavigateToTab ? onNavigateToTab('guide') : (window.location.hash = '#guide')),
          icon: BookOpen
        }}
      >
        <div className="grid gap-3.5 sm:grid-cols-2 pt-6 text-left">
          {[
            {
              icon: Activity,
              title: 'Bio-Signature Monitoring',
              desc: 'Track health vigor, hydration status, and leaf stress indices over time with AI vision.'
            },
            {
              icon: CloudRain,
              title: 'Atmospheric Sync',
              desc: 'Watering intervals dynamically adjusted based on your local microclimate temperature and humidity.'
            },
            {
              icon: History,
              title: 'Temporal Care Logs',
              desc: 'Keep precise historical records of every hydration, misting, and nutrient feeding event.'
            },
            {
              icon: TrendingUp,
              title: 'Vitality Forecasting',
              desc: 'Predict upcoming watering and repotting dates based on seasonal shifts and light availability.'
            }
          ].map((feature, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 + i * 0.06 }}
              className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex gap-3.5 hover:border-[var(--accent-strong)] transition-all shadow-sm"
            >
              <div className="p-2.5 rounded-xl bg-[#EBF5EE] border border-[#D4E8DA] h-fit text-[#1B4332] shrink-0">
                <feature.icon className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-[#202B26] tracking-wide">{feature.title}</h4>
                <p className="text-[11px] text-[#4D5E54] leading-relaxed font-ui">{feature.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </EmptyState>
    </div>
  );
};
