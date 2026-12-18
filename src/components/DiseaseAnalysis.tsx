import React, { useState } from 'react';
import { DiseaseDiagnosis } from '../services/gemini';
import Markdown from 'react-markdown';
import { motion } from 'motion/react';
import { Activity, AlertTriangle, CheckCircle, Stethoscope, HeartPulse, CalendarPlus, Check, Lock } from 'lucide-react';
import { useSubscription } from '../hooks/useSubscription';
import { useNotifications } from '../hooks/useNotifications';
import { saveUserAppState } from '../services/userStateDb';

interface DiseaseAnalysisProps {
  diagnosis: DiseaseDiagnosis;
}

import { FeedbackWidget } from './FeedbackWidget';

export const DiseaseAnalysis: React.FC<DiseaseAnalysisProps> = ({ diagnosis }) => {
  const { isPro } = useSubscription();
  const { setToast } = useNotifications();
  const [addedRecoveryToPlanner, setAddedRecoveryToPlanner] = useState(false);

  const handleAddRecoveryToPlanner = () => {
    if (!isPro) {
      setToast({
        title: 'Grower Plan Required',
        body: 'Full disease recovery timelines & Care Planner sync are included in the Grower plan.',
        type: 'info'
      });
      window.history.pushState({ tab: 'pricing' }, '', '/pricing');
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }

    const plantLabel = diagnosis.diseaseName ? `Recovery: ${diagnosis.diseaseName}` : 'Plant Recovery';
    const addDays = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toISOString().split('T')[0];
    };

    const recoveryEvents = [
      {
        id: `rec_${Date.now()}_1`,
        plantId: 'recovery',
        plantName: plantLabel,
        type: 'prune',
        date: addDays(0),
        time: '09:00',
        completed: false,
        notes: 'Isolate plant, prune severely affected leaves, and sanitize shears.'
      },
      {
        id: `rec_${Date.now()}_2`,
        plantId: 'recovery',
        plantName: plantLabel,
        type: 'mist',
        date: addDays(3),
        time: '08:30',
        completed: false,
        notes: 'Apply targeted treatment & inspect underside of leaves for spread.'
      },
      {
        id: `rec_${Date.now()}_3`,
        plantId: 'recovery',
        plantName: plantLabel,
        type: 'water',
        date: addDays(10),
        time: '08:30',
        completed: false,
        notes: 'Check new growth & adjust watering cadence for recovery.'
      }
    ];

    try {
      const existingRaw = localStorage.getItem('floravia_care_events');
      const existing = existingRaw ? JSON.parse(existingRaw) : [];
      const merged = Array.isArray(existing) ? [...recoveryEvents, ...existing] : recoveryEvents;
      void saveUserAppState('careEvents', merged, 'floravia_care_events');
    } catch {
      // ignore storage errors
    }

    setAddedRecoveryToPlanner(true);
    setToast({
      title: 'Recovery Timeline Added',
      body: '3 recovery milestones were added to your Care Planner.',
      type: 'success'
    });
  };
  const container: any = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15,
        ease: [0.25, 0.46, 0.45, 0.94]
      }
    }
  };

  const item: any = {
    hidden: { opacity: 0, y: 15, scale: 0.98 },
    show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] } }
  };

  const isHealthy = diagnosis.isHealthy;

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="w-full max-w-2xl mx-auto p-4 md:p-6 space-y-6 md:space-y-8"
    >
      <motion.div variants={item} className="space-y-4 text-center">
        <div className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl font-bold font-ui uppercase tracking-widest text-[10px] md:text-sm shadow-xl ${
          isHealthy 
            ? 'bg-[var(--surface)] text-[var(--primary)] border border-[var(--primary)]/25' 
            : 'bg-[var(--surface)] text-rose-700 border border-rose-200'
        }`}>
          {isHealthy ? <CheckCircle className="w-4 h-4 md:w-5 md:h-5 text-[var(--primary)] rounded-full bg-[var(--primary-soft)]" /> : <AlertTriangle className="w-4 h-4 md:w-5 md:h-5 bg-rose-50 rounded-full" />}
          {isHealthy ? 'Plant Appears Healthy' : 'Disease Detected'}
        </div>
        
        {!isHealthy && diagnosis.diseaseName && (
          <h2 className="text-3xl md:text-5xl font-display text-primary leading-tight mt-4 md:mt-6">
            {diagnosis.diseaseName}
          </h2>
        )}
      </motion.div>

      {/* Health Score Visualization */}
      <motion.div variants={item} className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 shadow-lg">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] uppercase tracking-widest text-[#5A6D57] font-bold">Health Vitality</span>
          <span className={`text-sm font-bold ${diagnosis.healthScore > 70 ? 'text-[var(--primary)]' : diagnosis.healthScore > 40 ? 'text-amber-700' : 'text-rose-700'}`}>
            {diagnosis.healthScore}%
          </span>
        </div>
        <div className="h-2 w-full bg-[var(--surface-muted)] rounded-full overflow-hidden shadow-inner border border-[var(--border)]">
          <motion.div 
            initial={{ width: 0 }}
            animate={{ width: `${diagnosis.healthScore}%` }}
            transition={{ duration: 1.5, ease: "easeOut" }}
            className={`h-full shadow-glow-sm ${
              diagnosis.healthScore > 70 ? 'bg-[var(--primary)] shadow-glow-green' : 
              diagnosis.healthScore > 40 ? 'bg-amber-500 shadow-glow-amber' : 
              'bg-rose-500 shadow-glow-red'
            }`}
          />
        </div>
      </motion.div>

      <motion.div variants={item} className={`bg-[var(--surface)] p-6 rounded-2xl border shadow-lg ${
        isHealthy ? 'border-[var(--border)]' : 'border-amber-500/20'
      }`}>
        <div className="flex items-center gap-3 mb-4 border-b border-[var(--border)] pb-4">
          <Stethoscope className={`w-6 h-6 ${isHealthy ? 'text-[var(--primary)]' : 'text-amber-700'}`} />
          <h3 className="font-ui font-semibold text-[var(--text-primary)] text-lg">Diagnosis Analysis</h3>
        </div>
        <p className="text-[var(--text-primary)] leading-relaxed font-ui text-base/7">
          {diagnosis.analysis}
        </p>
      </motion.div>

      {!isHealthy && (
        <>
          {diagnosis.severity && (
            <motion.div variants={item} className="grid grid-cols-1 gap-4">
              <div className="bg-[var(--surface)] border border-[var(--border)] p-5 rounded-[var(--radius-card)] flex items-center justify-between shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                    <Activity className="w-5 h-5 text-rose-700" />
                  </div>
                  <span className="font-semibold text-[var(--text-primary)] font-ui">Severity Level</span>
                </div>
                <div className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest ${
                  diagnosis.severity === 'Severe' || diagnosis.severity === 'High' 
                    ? 'bg-rose-50 text-rose-700 border border-rose-200' 
                    : diagnosis.severity === 'Medium'
                      ? 'bg-[var(--warning-bg)] text-amber-700 border border-amber-300/80'
                      : 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/25'
                }`}>
                  {diagnosis.severity}
                </div>
              </div>
            </motion.div>
          )}

          {diagnosis.treatment && (
            <motion.div variants={item} className="space-y-4">
              <h3 className="text-2xl md:text-3xl font-display text-[var(--text-primary)] flex items-center gap-3">
                <HeartPulse className="w-6 h-6 md:w-8 md:h-8 text-[var(--primary)] rounded-full" />
                Treatment Plan
              </h3>
              <div className="markdown-body bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 md:p-8 font-ui text-sm md:text-base text-[var(--text-primary)] shadow-lg">
                <Markdown>{diagnosis.treatment}</Markdown>
              </div>
            </motion.div>
          )}

          {/* Structured Disease Recovery Timeline (Grower Plan) */}
          <motion.div variants={item} className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 md:p-6 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-display font-bold text-[var(--text-primary)]">
                    Disease Recovery Timeline
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-[#E8EFE9] text-[#2D5A3C]">
                    Grower
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Structured 3-phase treatment & recovery milestones synced to your Care Planner.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddRecoveryToPlanner}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#18261B] hover:bg-[#2D5A3C] text-[#FAF9F6] text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                {!isPro ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Unlock Recovery Timeline</span>
                  </>
                ) : addedRecoveryToPlanner ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Added to Care Planner</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Add to Care Planner</span>
                  </>
                )}
              </button>
            </div>

            {isPro ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                {[
                  { phase: 'Day 1 · Isolate', detail: 'Separate from nearby plants, prune damaged foliage, and sanitize tools.' },
                  { phase: 'Day 3–7 · Treat', detail: 'Apply targeted treatment and monitor leaf undersides for halt in spread.' },
                  { phase: 'Week 2–3 · Recover', detail: 'Inspect fresh apical growth and resume balanced watering & airflow.' }
                ].map((step) => (
                  <div key={step.phase} className="p-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
                    <div className="font-mono text-[11px] font-semibold text-[#2D5A3C] uppercase tracking-wider">
                      {step.phase}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                      {step.detail}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs text-[var(--text-secondary)]">
                Upgrade to the <strong className="text-[var(--text-primary)]">Grower</strong> plan to unlock the 3-phase recovery schedule and 1-click Care Planner sync.
              </div>
            )}
          </motion.div>
        </>
      )}

      <motion.div variants={item}>
        <FeedbackWidget analysisType="diagnose" />
      </motion.div>
    </motion.div>
  );
};
