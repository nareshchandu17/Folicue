import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { CommunityRole } from '../../types/forum';
import { isPrivilegedRole } from '../../utils/moderation';

interface MemberAvatarProps {
  name: string;
  avatarUrl?: string | null;
  role?: CommunityRole | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-7 h-7 text-[11px]',
  md: 'w-9 h-9 text-xs',
  lg: 'w-11 h-11 text-sm',
};

function getInitials(name: string): string {
  const cleaned = (name || 'B').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  name,
  avatarUrl,
  role,
  size = 'md',
}) => {
  const isMod = isPrivilegedRole(role);
  return (
    <div className="relative shrink-0">
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name || 'Community member'}
          loading="lazy"
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-[var(--border)] bg-[var(--surface-muted)]`}
        />
      ) : (
        <div
          aria-hidden="true"
          className={`${SIZE_CLASSES[size]} rounded-full bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] font-bold flex items-center justify-center select-none`}
        >
          {getInitials(name)}
        </div>
      )}
      {isMod && (
        <span
          title={role === 'admin' ? 'Community Administrator' : 'Community Moderator'}
          className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[var(--primary)] text-[var(--surface)] flex items-center justify-center border border-[var(--surface)]"
        >
          <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
        </span>
      )}
    </div>
  );
};

export const RoleBadge: React.FC<{ role?: CommunityRole | null }> = ({ role }) => {
  if (!isPrivilegedRole(role)) return null;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] text-[10px] font-semibold">
      <ShieldCheck className="w-3 h-3" aria-hidden="true" />
      <span>{role === 'admin' ? 'Admin' : 'Moderator'}</span>
    </span>
  );
};
