import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  ScanSearch,
  Stethoscope,
  Sprout,
  Calendar,
  MessageCircle,
  BookOpen,
  Users,
  Settings,
  Crown,
  ChevronDown,
  Leaf,
  LogOut,
  LogIn,
  ShieldAlert,
  UserPlus,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSubscription } from '../hooks/useSubscription';
import { useScanQuota } from '../hooks/useScanQuota';
import { Tooltip } from './ui/Tooltip';

export type NavigationTab =
  | 'home'
  | 'identify'
  | 'diagnose'
  | 'garden'
  | 'calendar'
  | 'community'
  | 'guide'
  | 'chat'
  | 'reminders'
  | 'shop'
  | 'profile'
  | 'pricing'
  | 'privacy'
  | 'terms'
  | 'refund-policy'
  | 'cookie-policy'
  | 'community-guidelines'
  | 'about';

interface NavItem {
  id: NavigationTab;
  label: string;
  icon: LucideIcon;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'YOUR GARDEN',
    items: [
      { id: 'home', label: 'Overview', icon: LayoutGrid },
      { id: 'identify', label: 'Plant Scanner', icon: ScanSearch },
      { id: 'diagnose', label: 'Disease Check', icon: Stethoscope },
      { id: 'garden', label: 'My Plants', icon: Sprout },
      { id: 'calendar', label: 'Care Planner', icon: Calendar },
      { id: 'chat', label: 'Ask Sage', icon: MessageCircle },
    ],
  },
  {
    title: 'DISCOVER',
    items: [
      { id: 'guide', label: 'Plant Care Guide', icon: BookOpen },
      { id: 'community', label: 'Community', icon: Users },
    ],
  },
];

interface SidebarProps {
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  onOpenUpgradeModal: () => void;
  onOpenAuthModal?: (mode?: 'login' | 'signup' | 'verify-email') => void;
  onToggleCollapse?: () => void;
  isCollapsed?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onOpenUpgradeModal,
  onOpenAuthModal,
  onToggleCollapse,
  isCollapsed = false,
}) => {
  const { user, isEmailVerified, signOut } = useAuth();
  const { isPro, subscription } = useSubscription();
  const { remaining, limit } = useScanQuota();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  const activePlan = isPro ? (subscription?.planName || 'Folicue Pro') : null;

  useEffect(() => {
    if (!showUserMenu) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showUserMenu]);

  return (
    <aside
      className={`bg-[#FEFEFE] border-r border-[#E8EFEC] h-screen sticky top-0 flex flex-col shrink-0 z-40 select-none transition-[width] duration-200 ease-in-out ${
        isCollapsed ? 'w-[72px] px-3 py-5' : 'w-[256px] px-4 py-5'
      }`}
    >
      {/* Header */}
      <div
        className={`border-b border-[#E8EFEC] pb-4 mb-5 flex ${
          isCollapsed ? 'flex-col items-center gap-3' : 'items-center justify-between gap-2'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          title={isCollapsed ? 'Folicue — Overview' : undefined}
          className={`flex items-center cursor-pointer group text-left ${
            isCollapsed ? 'justify-center' : 'flex-1 min-w-0'
          }`}
        >
          {isCollapsed ? (
            <div className="w-9 h-9 rounded-xl bg-[#EBF5EE] border border-[#DDEBE2] flex items-center justify-center group-hover:bg-[#E2EFE6] transition-colors shrink-0">
              <img
                src="/extras/symbol-color.svg"
                alt="Folicue"
                className="w-5 h-5 object-contain"
              />
            </div>
          ) : (
            <div className="min-w-0">
              <img
                src="/logo-dark.svg"
                alt="Folicue"
                className="h-7 w-auto object-contain"
              />
              <p className="text-[11px] text-[#7A8F82] font-normal truncate mt-1">
                Your plant-care companion
              </p>
            </div>
          )}
        </button>

        {onToggleCollapse && (
          <Tooltip content={isCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'} side="right">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 text-[#5C7065] hover:text-[#1B4332] rounded-lg hover:bg-[#F4F8F6] transition-colors duration-150 cursor-pointer shrink-0 active:scale-95"
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" strokeWidth={1.6} />
              ) : (
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.6} />
              )}
            </button>
          </Tooltip>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto hide-scrollbar" aria-label="Primary Navigation">
        {NAV_SECTIONS.map((section, sectionIndex) => (
          <div
            key={section.title}
            className={sectionIndex > 0 ? 'mt-5 pt-5 border-t border-[#EEF3F1]' : ''}
          >
            {!isCollapsed && (
              <div className="text-[11px] font-medium tracking-[0.08em] uppercase text-[#7A8F82] px-3 mb-2">
                {section.title}
              </div>
            )}

            <div className="space-y-1">
              {section.items.map((item) => {
                const isActive =
                  activeTab === item.id ||
                  (item.id === 'calendar' && activeTab === 'reminders');
                const Icon = item.icon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    title={isCollapsed ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`h-10 flex items-center rounded-xl text-[14px] transition-colors duration-150 cursor-pointer ${
                      isCollapsed
                        ? 'w-10 mx-auto justify-center px-0'
                        : 'w-full gap-3 py-2.5 px-3 text-left'
                    } ${
                      isActive
                        ? 'bg-[#EBF5EE] text-[#1B4332] font-semibold'
                        : 'text-[#24332B] font-medium hover:bg-[#F4F8F6]'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                        isActive ? 'text-[#1B4332]' : 'text-[#5C7065]'
                      }`}
                      strokeWidth={1.6}
                    />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Clean Footer */}
      <div className="mt-auto pt-4 border-t border-[#E8EFEC] space-y-2.5" ref={userMenuRef}>
        {!isCollapsed && (
          <div className="px-3 text-[12px] text-[#5C7065] flex items-center gap-1 truncate">
            {activePlan ? (
              <>
                <span className="truncate">
                  {remaining}/{limit} scans left
                </span>
                <button
                  type="button"
                  onClick={onOpenUpgradeModal}
                  className="text-[#1B4332] font-medium hover:underline cursor-pointer shrink-0 ml-auto"
                >
                  Manage
                </button>
              </>
            ) : (
              <>
                <span>
                  {remaining} of {limit} {remaining === 1 ? 'scan' : 'scans'} left ·
                </span>
                <button
                  type="button"
                  onClick={onOpenUpgradeModal}
                  className="text-[#1B4332] font-medium hover:underline cursor-pointer"
                >
                  Upgrade
                </button>
              </>
            )}
          </div>
        )}

        {/* Profile Row & Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowUserMenu((prev) => !prev)}
            title={isCollapsed ? 'Account & Settings' : undefined}
            aria-expanded={showUserMenu}
            aria-haspopup="menu"
            className={`w-full flex items-center rounded-xl transition-colors duration-150 cursor-pointer hover:bg-[#F4F8F6] ${
              isCollapsed ? 'justify-center p-1.5' : 'justify-between px-2.5 py-2 gap-2.5'
            }`}
          >
            <div className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
              <div className="relative shrink-0">
                {!avatarError && user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User avatar'}
                    onError={() => setAvatarError(true)}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-[#E8EFEC]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#EBF5EE] text-[#1B4332] border border-[#D4E8DA] flex items-center justify-center text-xs font-bold">
                    {(user?.displayName || user?.email || 'G').charAt(0).toUpperCase()}
                  </div>
                )}
                {user && !isEmailVerified && (
                  <span
                    className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-[#FEFEFE]"
                    title="Email verification pending"
                  />
                )}
              </div>

              {!isCollapsed && (
                <div className="min-w-0 text-left">
                  <p className="text-[13px] font-medium text-[#24332B] truncate leading-tight">
                    {user ? user.displayName || user.email?.split('@')[0] : 'Guest Botanist'}
                  </p>
                  <p className="text-[11px] text-[#7A8F82] truncate mt-0.5">
                    {user && !isEmailVerified ? 'Verification pending' : (user?.email || 'Profile & settings')}
                  </p>
                </div>
              )}
            </div>

            {!isCollapsed && (
              <ChevronDown
                className={`w-4 h-4 text-[#7A8F82] shrink-0 transition-transform duration-150 ${
                  showUserMenu ? 'rotate-180' : ''
                }`}
                strokeWidth={1.6}
              />
            )}
          </button>

          {showUserMenu && (
            <div
              role="menu"
              className={`absolute z-50 p-1.5 bg-[#FEFEFE] border border-[#E8EFEC] rounded-xl shadow-[0_8px_24px_rgba(27,67,50,0.08)] space-y-0.5 ${
                isCollapsed
                  ? 'left-full bottom-0 ml-2 w-56'
                  : 'bottom-full left-0 right-0 mb-2'
              }`}
            >
              {user && !isEmailVerified && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onOpenAuthModal?.('verify-email');
                    setShowUserMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-amber-800 hover:bg-amber-50 rounded-lg text-left font-medium transition-colors cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" strokeWidth={1.6} />
                  Verify Email
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setActiveTab('profile');
                  setShowUserMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#24332B] hover:bg-[#F4F8F6] hover:text-[#1B4332] rounded-lg text-left font-medium transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[#5C7065] shrink-0" strokeWidth={1.6} />
                Account & Settings
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenUpgradeModal();
                  setShowUserMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#24332B] hover:bg-[#F4F8F6] hover:text-[#1B4332] rounded-lg text-left font-medium transition-colors cursor-pointer"
              >
                <Crown className="w-4 h-4 text-[#5C7065] shrink-0" strokeWidth={1.6} />
                {activePlan ? 'Manage Subscription' : 'Manage Subscription / Upgrade'}
              </button>

              <div className="my-1 border-t border-[#EEF3F1]" />

              {user ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('folicue_request_signout'));
                    setShowUserMenu(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-rose-600 hover:bg-rose-50 rounded-lg text-left font-medium transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                  Sign out
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenAuthModal?.('login');
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#1B4332] hover:bg-[#EBF5EE] rounded-lg text-left font-medium transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenAuthModal?.('signup');
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-[#24332B] hover:bg-[#F4F8F6] rounded-lg text-left font-medium transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4 text-[#5C7065] shrink-0" strokeWidth={1.6} />
                    Create Account
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
