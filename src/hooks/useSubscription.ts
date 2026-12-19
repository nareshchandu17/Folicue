/**
 * useSubscription Hook
 * React hook providing reactive, server-authoritative subscription state and Pro entitlements.
 * Eliminates reliance on client-side localStorage as source of truth.
 */

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import { UserSubscriptionState } from '../types/payment';
import { fetchSubscriptionStatus } from '../services/razorpay';

export function useSubscription() {
  const { user } = useAuth();
  const [subscription, setSubscription] = useState<UserSubscriptionState | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadSubscription = useCallback(async () => {
    if (!user) {
      setSubscription({
        status: 'none',
        planId: 'free',
        planName: 'Folicue Free',
        isPro: false
      });
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const token = await user.getIdToken();
      const authoritativeSub = await fetchSubscriptionStatus(token);
      setSubscription(authoritativeSub);
    } catch (err: any) {
      console.warn('Could not fetch server-authoritative subscription:', err?.message || err);
      // Fail closed: never trust client-side localStorage to grant Pro access
      setSubscription({
        status: 'none',
        planId: 'free',
        planName: 'Folicue Free',
        isPro: false
      });
      setError(err?.message || 'Failed to load subscription status.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSubscription();

    const handleSubscriptionChange = () => {
      loadSubscription();
    };

    window.addEventListener('floravia_subscription_changed', handleSubscriptionChange);
    window.addEventListener('storage', handleSubscriptionChange);

    return () => {
      window.removeEventListener('floravia_subscription_changed', handleSubscriptionChange);
      window.removeEventListener('storage', handleSubscriptionChange);
    };
  }, [loadSubscription]);

  return {
    subscription,
    isPro: subscription?.isPro ?? false,
    isLoading,
    error,
    refetch: loadSubscription
  };
}
