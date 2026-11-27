import React, { useEffect, useState } from 'react';
import { 
  Home, 
  Camera, 
  Sprout, 
  Calendar, 
  Users, 
  BookOpen, 
  Sparkles, 
  Bell, 
  ShoppingBag, 
  Settings, 
  Crown,
  ChevronDown,
  Leaf,
  LogOut,
  LogIn,
  ShieldAlert,
  UserPlus,
  PanelLeftClose
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSubscription } from '../hooks/useSubscription';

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
  | 'profile';

interface SidebarProps {
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  onOpenUpgradeModal: () => void;
  onOpenAuthModal?: (mode?: 'login' | 'signup' | 'verify-email') => void;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  activeTab, 
  setActiveTab,
  onOpenUpgradeModal,
  onOpenAuthModal,
  onToggleCollapse
}) => {
  const { user, isEmailVerified, signOut } = useAuth();
  const { isPro, subscription } = useSubscription();
  const [showUserMenu, setShowUserMenu] = React.useState(false);
  const activePlan = isPro ? (subscription?.planName || 'Floravia Pro Plan') : null;

  const navItems: { id: NavigationTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'identify', label: 'Identify Plant', icon: Camera },
    { id: 'garden', label: 'My Garden', icon: Sprout },
    { id: 'calendar', label: 'Care Calendar', icon: Calendar },
    { id: 'community', label: 'Community Forum', icon: Users },
    { id: 'guide', label: 'Plant Care Guide', icon: BookOpen },
    { id: 'chat', label: 'AI Assistant', icon: Sparkles },
    { id: 'reminders', label: 'Reminders', icon: Bell },
    { id: 'shop', label: 'Shop', icon: ShoppingBag },
    { id: 'profile', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-[var(--surface)] border-r border-[var(--border)] flex flex-col justify-between h-full shrink-0 z-40 select-none shadow-[var(--shadow)]">
      {/* Top Brand / Logo & Collapse Button */}
      <div className="p-4 pb-2 flex items-center justify-between gap-2">
        <div 
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-3 cursor-pointer group flex-1 min-w-0"
        >
          <div className="w-9 h-9 rounded-[var(--radius-component)] bg-[var(--primary-soft)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)] group-hover:scale-105 transition-transform shrink-0">
            <Leaf className="w-5 h-5 text-[var(--primary)]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-1.5 truncate">
              Floravia
            </h1>
            <p className="text-[11px] text-[var(--text-secondary)] font-medium tracking-wide truncate">
              AI Plant Care Companion
            </p>
          </div>
        </div>

        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--primary)] rounded-lg hover:bg-[var(--surface-muted)] border border-transparent hover:border-[var(--border)] transition-colors cursor-pointer shrink-0"
            title="Collapse sidebar (Ctrl+B)"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Middle Navigation Menu */}
      <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto hide-scrollbar">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[var(--radius-component)] text-sm font-medium transition-all text-left group cursor-pointer ${
                isActive
                  ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--accent-strong)] font-semibold shadow-sm'
                  : 'text-[#4D5E54] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] border border-transparent'
              }`}
            >
              <Icon 
                className={`w-4 h-4 transition-transform duration-200 group-hover:scale-110 ${
                  isActive ? 'text-[var(--primary)]' : 'text-[var(--text-secondary)] group-hover:text-[var(--primary)]'
                }`} 
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Bottom Area: Premium Card + User Profile Pill */}
      <div className="p-3 pt-0 space-y-3">
        {/* Premium Card */}
        <div className="p-3.5 rounded-[var(--radius-card)] bg-[var(--surface-muted)] border border-[var(--border)] relative overflow-hidden group">
          <div className="flex items-center gap-2 mb-1.5">
            <Crown className={`w-4 h-4 ${activePlan ? 'text-[var(--primary)]' : 'text-amber-600'}`} />
            <span className="text-xs font-bold text-[var(--primary)] tracking-wide">
              {activePlan ? `${activePlan} Active` : 'Premium Plan'}
            </span>
          </div>
          <p className="text-[11px] text-[#5A6D57] mb-3 leading-tight">
            {activePlan ? 'Unlimited neural scans & diagnostic AI active' : 'You have 23 scans left this month'}
          </p>
          <button 
            onClick={onOpenUpgradeModal}
            className="w-full py-2 px-3 bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] font-bold text-xs rounded-[var(--radius-component)] transition-all shadow-[var(--shadow)] cursor-pointer"
          >
            {activePlan ? 'Manage Plan' : 'Upgrade Plan'}
          </button>
        </div>

        {/* User Profile Pill */}
        <div className="relative">
          <div 
            onClick={() => setShowUserMenu(!showUserMenu)}
            className={`flex items-center justify-between p-2 rounded-[var(--radius-component)] border transition-colors cursor-pointer ${
              user && !isEmailVerified
                ? 'bg-[var(--warning-bg)] border-amber-300 hover:border-amber-400'
                : 'bg-[var(--surface-muted)] border-[var(--border)] hover:border-[var(--accent-strong)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <img 
                  src={user?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'} 
                  alt="Avatar" 
                  className="w-8 h-8 rounded-full object-cover border border-[var(--border)]" 
                />
                {user && !isEmailVerified && (
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-[var(--surface)]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {user ? (user.displayName || user.email?.split('@')[0]) : 'Guest Botanist'}
                </p>
                <p className="text-[10px] text-[var(--text-secondary)] truncate">
                  {user ? (isEmailVerified ? 'Verified Member' : 'Verification Pending') : 'Click to Sign In'}
                </p>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          </div>

          {/* User Popover Menu */}
          {showUserMenu && (
            <div className="absolute bottom-full left-0 right-0 mb-2 p-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-component)] shadow-[var(--shadow)] z-50 space-y-1">
              {user && !isEmailVerified && (
                <button 
                  onClick={() => {
                    onOpenAuthModal?.('verify-email');
                    setShowUserMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-amber-800 hover:bg-[var(--warning-bg)] rounded-lg text-left font-bold"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                  Verify Email
                </button>
              )}

              <button 
                onClick={() => {
                  setActiveTab('profile');
                  setShowUserMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--text-primary)] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)] rounded-lg text-left"
              >
                <Settings className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                Profile & Settings
              </button>

              {user ? (
                <button 
                  onClick={() => {
                    signOut();
                    setShowUserMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-lg text-left"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              ) : (
                <>
                  <button 
                    onClick={() => {
                      onOpenAuthModal?.('login');
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[var(--primary)] hover:bg-[var(--primary-soft)] rounded-lg text-left font-semibold"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In
                  </button>
                  <button 
                    onClick={() => {
                      onOpenAuthModal?.('signup');
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-teal-800 hover:bg-[var(--accent)] rounded-lg text-left font-semibold"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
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
