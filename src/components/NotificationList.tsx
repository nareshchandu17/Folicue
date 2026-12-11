import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, X, Check, Trash2, Info, AlertTriangle, AlertCircle, Sparkles } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications';
import { EmptyState } from './EmptyState';

interface NotificationListProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationList: React.FC<NotificationListProps> = ({ isOpen, onClose }) => {
  const { notifications, markRead, removeNotification } = useNotifications();
  
  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <Sparkles className="w-4 h-4 text-[var(--primary)]" />;
      case 'warning': return <AlertTriangle className="w-4 h-4 text-amber-700" />;
      case 'error': return <AlertCircle className="w-4 h-4 text-rose-700" />;
      case 'reminder': return <Bell className="w-4 h-4 text-sky-700" />;
      default: return <Info className="w-4 h-4 text-teal-700" />;
    }
  };

  const getBgColor = (type: string) => {
    switch (type) {
      case 'success': return 'bg-green-500/5 border-green-500/20';
      case 'warning': return 'bg-amber-500/5 border-amber-300/80';
      case 'error': return 'bg-red-500/5 border-red-500/20';
      case 'reminder': return 'bg-blue-500/5 border-blue-500/20';
      default: return 'bg-cyan-500/5 border-[var(--accent-strong)]';
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-void/60 backdrop-blur-sm z-[100]"
          />
          <motion.div
            initial={{ opacity: 0, x: 100, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 50, scale: 0.95 }}
            className="fixed top-20 right-4 md:right-8 w-full max-w-sm bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] z-[101] shadow-2xl overflow-hidden flex flex-col max-h-[70vh]"
          >
            <div className="p-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-muted)]">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-[var(--primary)]" />
                <h3 className="font-display font-bold text-lg tracking-tight text-[var(--text-primary)]">Intelligence Log</h3>
              </div>
              <button 
                onClick={onClose}
                className="p-1.5 hover:bg-[var(--primary-soft)]/50 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-2 space-y-2 hide-scrollbar">
              {notifications.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={Bell}
                  title="No Botanical Alerts"
                  description="Sage has not issued any alerts. All scheduled tasks and system diagnostics are currently up to date."
                />
              ) : (
                notifications.map((n) => (
                  <motion.div
                    key={n.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-4 rounded-2xl border transition-all relative group ${n.link ? 'cursor-pointer hover:border-[var(--primary)]/40' : ''} ${getBgColor(n.type)} ${!n.read ? 'ring-1 ring-green-500/20' : ''}`}
                    onClick={() => {
                      if (n.id && !n.read) {
                        void markRead(n.id);
                      }
                      if (n.link && typeof window !== 'undefined') {
                        window.history.pushState({}, '', n.link);
                        window.dispatchEvent(new PopStateEvent('popstate'));
                        onClose();
                      }
                    }}
                  >
                    {!n.read && (
                      <div className="absolute top-4 right-4 w-2 h-2 rounded-full bg-green-400 shadow-glow-green" />
                    )}
                    
                    <div className="flex gap-4">
                      <div className={`mt-1 p-2 rounded-xl border shrink-0 ${getBgColor(n.type)}`}>
                        {getIcon(n.type)}
                      </div>
                      <div className="flex-1 space-y-1">
                        <h4 className={`text-sm font-bold tracking-tight ${!n.read ? 'text-primary' : 'text-secondary'}`}>
                          {n.title}
                        </h4>
                        <p className="text-xs text-muted leading-relaxed">
                          {n.body}
                        </p>
                        <div className="flex items-center justify-between mt-3 pt-3 border-t border-[var(--border)] opacity-0 group-hover:opacity-100 transition-opacity">
                          <span className="text-[9px] font-mono text-muted uppercase">
                            {n.createdAt?.toDate?.() ? n.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                          </span>
                          <div className="flex items-center gap-2">
                            {!n.read && (
                              <button 
                                onClick={() => n.id && markRead(n.id)}
                                className="p-1 px-2 hover:bg-[var(--success-bg)] rounded-lg text-[var(--primary)] text-[10px] font-bold uppercase tracking-tighter flex items-center gap-1.5 transition-colors"
                              >
                                <Check className="w-3 h-3" />
                                Mark Seen
                              </button>
                            )}
                            <button 
                               onClick={() => n.id && removeNotification(n.id)}
                               className="p-1.5 hover:bg-rose-50 rounded-lg text-red-500 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
            
            {notifications.length > 0 && (
              <div className="p-4 border-t border-[var(--border)] bg-[var(--surface-muted)] text-center">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[var(--primary)] italic">Neural Archive Active</p>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
