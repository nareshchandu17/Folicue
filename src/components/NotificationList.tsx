import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  X,
  Check,
  CheckCheck,
  Trash2,
  Info,
  AlertTriangle,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications';
import { EmptyState } from './EmptyState';

interface NotificationListProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatRelativeTime(createdAt: any): string {
  try {
    const date: Date | null = createdAt?.toDate?.()
      ? createdAt.toDate()
      : createdAt
        ? new Date(createdAt)
        : null;
    if (!date || Number.isNaN(date.getTime())) return 'Just now';

    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return 'Just now';
  }
}

function getCategoryLabel(type: string): string {
  switch (type) {
    case 'reminder':
      return 'Care Reminder';
    case 'warning':
      return 'Attention';
    case 'error':
      return 'Action Needed';
    case 'success':
      return 'Update';
    default:
      return 'Account';
  }
}

export const NotificationList: React.FC<NotificationListProps> = ({ isOpen, onClose }) => {
  const { notifications, markRead, removeNotification } = useNotifications();
  const unreadCount = notifications.filter((n) => !n.read).length;

  const getIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-[#1B4332]" strokeWidth={2} />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-700" strokeWidth={2} />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-rose-700" strokeWidth={2} />;
      case 'reminder':
        return <Bell className="w-4 h-4 text-sky-700" strokeWidth={2} />;
      default:
        return <Info className="w-4 h-4 text-[#2F6A4A]" strokeWidth={2} />;
    }
  };

  const getIconContainerStyle = (type: string) => {
    switch (type) {
      case 'success':
        return 'bg-[#EBF5EE] border-[#CFE5D6]';
      case 'warning':
        return 'bg-amber-50 border-amber-200';
      case 'error':
        return 'bg-rose-50 border-rose-200';
      case 'reminder':
        return 'bg-sky-50 border-sky-200';
      default:
        return 'bg-[#F2F7F4] border-[#DCE8E0]';
    }
  };

  const handleMarkAllRead = () => {
    notifications
      .filter((n) => !n.read && n.id)
      .forEach((n) => {
        void markRead(n.id!);
      });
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
            className="fixed inset-0 bg-[#18241D]/35 backdrop-blur-sm z-[100]"
          />
          <motion.div
            initial={{ opacity: 0, x: 40, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.97 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="fixed top-20 right-4 md:right-8 w-[calc(100vw-2rem)] max-w-[400px] bg-[#FEFEFE] border border-[#E2EBE5] rounded-2xl z-[101] shadow-[0_20px_50px_rgba(27,67,50,0.14)] overflow-hidden flex flex-col max-h-[75vh] font-ui"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E8EFEC] flex items-start justify-between gap-3 bg-[#FAFDFB]">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="font-display text-xl tracking-tight text-[#1E2B23] leading-none">
                    Notifications
                  </h3>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#EBF5EE] text-[#1B4332] text-[11px] font-semibold">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#5C7065] mt-1">
                  Plant care reminders and account updates
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    title="Mark all as read"
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#1B4332] hover:bg-[#EBF5EE] transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close notifications"
                  className="p-1.5 hover:bg-[#EDF3EF] rounded-lg text-[#5C7065] hover:text-[#1E2B23] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2 hide-scrollbar bg-[#F3F6F4]">
              {notifications.length === 0 ? (
                <EmptyState
                  variant="compact"
                  icon={Bell}
                  title="No Notifications"
                  description="You're all caught up. Plant care reminders and account updates will appear here."
                />
              ) : (
                notifications.map((n) => (
                  <motion.div
                    key={n.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3 rounded-xl border transition-all relative ${
                      n.link ? 'cursor-pointer hover:border-[#9ECBAE]' : ''
                    } ${
                      !n.read
                        ? 'bg-[#EEF7F1] border-[#B6DBC3] shadow-[0_2px_8px_rgba(27,67,50,0.06)]'
                        : 'bg-[#FAFBFB] border-[#E3E9E5] opacity-85'
                    }`}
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
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${getIconContainerStyle(
                          n.type
                        )}`}
                      >
                        {getIcon(n.type)}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!n.read && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[#1B4332] shrink-0"
                                title="Unread"
                              />
                            )}
                            <span
                              className={`text-[11px] font-medium truncate ${
                                !n.read ? 'text-[#24523B]' : 'text-[#6A7B71]'
                              }`}
                            >
                              {getCategoryLabel(n.type)} · {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!n.read && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (n.id) void markRead(n.id);
                                }}
                                title="Mark as read"
                                className="px-2 py-0.5 bg-white/80 hover:bg-[#DCEFE3] border border-[#C6E2D0] rounded-md text-[#1B4332] text-[10.5px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Check className="w-2.5 h-2.5" />
                                <span>Read</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (n.id) void removeNotification(n.id);
                              }}
                              aria-label="Delete notification"
                              title="Delete"
                              className="p-1 hover:bg-rose-50 rounded-md text-[#7A8F82] hover:text-rose-600 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <h4
                          className={`text-[13.5px] font-semibold tracking-tight mt-0.5 leading-snug ${
                            !n.read ? 'text-[#132219]' : 'text-[#4E5F55]'
                          }`}
                        >
                          {n.title}
                        </h4>

                        <p
                          className={`text-[12.5px] mt-0.5 leading-snug ${
                            !n.read ? 'text-[#2F4538]' : 'text-[#65786D]'
                          }`}
                        >
                          {n.body}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>

            {/* Footer */}
            {notifications.length > 0 && (
              <div className="px-5 py-3 border-t border-[#E8EFEC] bg-[#FAFDFB] flex items-center justify-between text-[11px] text-[#5C7065]">
                <span>
                  {unreadCount === 0
                    ? 'All caught up'
                    : `${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}`}
                </span>
                <span>Synced with your account</span>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
