import { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  auth, 
  resendVerificationEmail, 
  reloadCurrentUser, 
  signOut as firebaseSignOut 
} from '../services/firebase';
import type { CommunityRole } from '../types/forum';

function parseRoleFromClaims(claims: Record<string, unknown> | undefined): CommunityRole {
  if (!claims) return 'member';
  if (claims.role === 'admin' || claims.admin === true) return 'admin';
  if (claims.role === 'moderator' || claims.moderator === true) return 'moderator';
  return 'member';
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [isCheckingVerification, setIsCheckingVerification] = useState(false);
  const [userRole, setUserRole] = useState<CommunityRole>('member');
  const [, setProfileVersion] = useState(0);

  const resolveUserRole = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setUserRole('member');
      return;
    }

    let role: CommunityRole = 'member';
    try {
      const tokenResult = await currentUser.getIdTokenResult();
      role = parseRoleFromClaims(tokenResult.claims as Record<string, unknown>);
    } catch {
      // Fallback to backend authoritative role endpoint
    }

    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/community/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.role === 'admin' || data?.role === 'moderator' || data?.role === 'member') {
          role = data.role;
        }
      }
    } catch {
      // Non-fatal if backend is unreachable during offline mode
    }

    setUserRole(role);
  }, []);

  const syncUserState = useCallback((currentUser: User | null) => {
    setUser(currentUser);
    // Google accounts or verified emails have emailVerified = true
    setIsEmailVerified(currentUser ? !!currentUser.emailVerified : false);
    setLoading(false);
    void resolveUserRole(currentUser);
  }, [resolveUserRole]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      syncUserState(currentUser);
    });

    const handleProfileUpdated = () => {
      if (auth.currentUser) {
        setUser(auth.currentUser);
        setProfileVersion((v) => v + 1);
      }
    };
    window.addEventListener('floravia_profile_updated', handleProfileUpdated);

    return () => {
      unsubscribe();
      window.removeEventListener('floravia_profile_updated', handleProfileUpdated);
    };
  }, [syncUserState]);

  // Reload current user state from Firebase
  const reloadUser = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setIsCheckingVerification(true);
    try {
      await reloadCurrentUser();
      await auth.currentUser.getIdToken(true);
      const refreshedUser = auth.currentUser;
      syncUserState(refreshedUser);
      setProfileVersion((v) => v + 1);
      return !!refreshedUser?.emailVerified;
    } catch (err) {
      console.warn("Failed to reload user:", err);
      return false;
    } finally {
      setIsCheckingVerification(false);
    }
  }, [syncUserState]);

  // Auto-reload user on window focus / tab switch so clicking email verification link is detected immediately
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && auth.currentUser && !auth.currentUser.emailVerified) {
        reloadUser();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [reloadUser]);

  const resendVerification = useCallback(async () => {
    await resendVerificationEmail();
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut();
    setUser(null);
    setIsEmailVerified(false);
    setUserRole('member');
  }, []);

  return { 
    user, 
    loading, 
    isEmailVerified, 
    isCheckingVerification,
    userRole,
    isModerator: userRole === 'moderator' || userRole === 'admin',
    isAdmin: userRole === 'admin',
    reloadUser, 
    resendVerification, 
    signOut 
  };
}
