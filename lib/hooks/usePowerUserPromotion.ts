import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface PowerUserPromotionData {
  doseCount: number;
  lastShownDate: string | null;
  hasActiveSubscription: boolean;
  plan: string;
}

const POWER_USER_STORAGE_KEY = 'powerUserPromotion_v2'; // Added v2 to force fresh start
const MIN_DOSES_FOR_PROMOTION = 4;
const DAYS_BETWEEN_PROMOTIONS = 14; // 2 weeks

export interface UsePowerUserPromotionResult {
  /** The current dose count, promotion history, and subscription state. */
  promotionData: PowerUserPromotionData;
  /** Whether the initial load of promotion data is still in progress. */
  isLoading: boolean;
  /** Returns whether the promotion is currently eligible to be shown. */
  shouldShowPromotion: () => boolean;
  /** Increments and persists the current user's dose count. */
  incrementDoseCount: () => Promise<void>;
  /** Records and persists the time when the promotion was shown. */
  markPromotionShown: () => Promise<void>;
  /** Removes persisted promotion data and restores the default state. */
  clearPromotionData: () => Promise<void>;
}

/**
 * Tracks whether the current user should see the power-user subscription promotion.
 * Eligibility requires enough recorded doses, no active subscription, and a
 * completed cooldown if the promotion has been shown before.
 *
 * Takes no parameters. The current user is read from `useAuth()`.
 *
 * @returns The stored promotion data and loading state, a synchronous eligibility
 * check, and async actions to increment the dose count, record that the promotion
 * was shown, or clear the promotion data.
 *
 * @remarks On mount and whenever the authenticated user changes, the hook reads
 * promotion data from AsyncStorage. For a signed-in, non-anonymous user it also
 * reads the user's plan from Firestore. The returned actions update React state
 * and persist promotion data to AsyncStorage; `clearPromotionData` removes it.
 * Read and write failures are logged and are not thrown to callers.
 */
export function usePowerUserPromotion(): UsePowerUserPromotionResult {
  const { user } = useAuth();
  const [promotionData, setPromotionData] = useState<PowerUserPromotionData>({
    doseCount: 0,
    lastShownDate: null,
    hasActiveSubscription: false,
    plan: 'free'
  });
  const [isLoading, setIsLoading] = useState(true);

  // Debug function to clear all promotion data (for troubleshooting)
  const clearPromotionData = useCallback(async () => {
    try {
      const userId = user?.uid || 'anonymous';
      const storageKey = `${POWER_USER_STORAGE_KEY}_${userId}`;
      await AsyncStorage.removeItem(storageKey);
      
      const defaultData = {
        doseCount: 0,
        lastShownDate: null,
        hasActiveSubscription: false,
        plan: 'free'
      };
      setPromotionData(defaultData);
      console.log('[PowerUserPromotion] ✅ Cleared all promotion data for user:', userId);
    } catch (error) {
      console.error('[PowerUserPromotion] ❌ Error clearing promotion data:', error);
    }
  }, [user]);

  // Load promotion data from storage
  const loadPromotionData = useCallback(async (isCurrent: () => boolean) => {
    try {
      const userId = user?.uid || 'anonymous';
      const storageKey = `${POWER_USER_STORAGE_KEY}_${userId}`;
      let data: PowerUserPromotionData = {
        doseCount: 0,
        lastShownDate: null,
        hasActiveSubscription: false,
        plan: 'free'
      };

      // A bad local record must not skip the plan check or keep another account's data.
      try {
        const stored = await AsyncStorage.getItem(storageKey);
        if (stored) {
          data = { ...data, ...JSON.parse(stored) };
        }
      } catch (error) {
        console.error('[PowerUserPromotion] Error reading saved promotion data:', error);
      }
      if (!isCurrent()) return;

      // For authenticated users, also check Firestore for subscription status
      if (user && !user.isAnonymous) {
        try {
          const [{ doc, getDoc }, { getDbInstance }] = await Promise.all([import('firebase/firestore'), import('../firebase')]);
          const db = await getDbInstance();
          const userDocRef = doc(db, 'users', user.uid);
          const userDoc = await getDoc(userDocRef);
          if (!isCurrent()) return;
          if (userDoc.exists()) {
            const userData = userDoc.data();
            data.plan = userData.plan || 'free';
            data.hasActiveSubscription = userData.plan === 'plus' || userData.plan === 'pro';
          }
        } catch (error) {
          console.error('[PowerUserPromotion] Error loading user subscription status:', error);
        }
      }

      if (!isCurrent()) return;
      setPromotionData(data);
      console.log(`[PowerUserPromotion] Loaded promotion data for ${userId}:`, data);
    } catch (error) {
      console.error('[PowerUserPromotion] Error loading promotion data:', error);
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  }, [user]);

  // Save promotion data to storage
  const savePromotionData = useCallback(async (data: PowerUserPromotionData) => {
    try {
      const userId = user?.uid || 'anonymous';
      const storageKey = `${POWER_USER_STORAGE_KEY}_${userId}`;
      await AsyncStorage.setItem(storageKey, JSON.stringify(data));
      console.log(`[PowerUserPromotion] Saved promotion data for ${userId}:`, data);
    } catch (error) {
      console.error('[PowerUserPromotion] Error saving promotion data:', error);
    }
  }, [user]);

  // Load data on mount and when user changes
  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    void loadPromotionData(() => isCurrent);
    return () => {
      isCurrent = false;
    };
  }, [loadPromotionData]);

  // Increment dose count
  const incrementDoseCount = useCallback(async () => {
    const newData = {
      ...promotionData,
      doseCount: promotionData.doseCount + 1
    };
    setPromotionData(newData);
    await savePromotionData(newData);
    console.log('[PowerUserPromotion] Incremented dose count to:', newData.doseCount);
  }, [promotionData, savePromotionData]);

  // Check if promotion should be shown
  const shouldShowPromotion = useCallback(() => {
    console.log('[PowerUserPromotion] === CHECKING IF PROMOTION SHOULD SHOW ===');
    console.log('[PowerUserPromotion] Current promotion data:', promotionData);
    console.log('[PowerUserPromotion] Is loading:', isLoading);
    console.log('[PowerUserPromotion] Min doses required:', MIN_DOSES_FOR_PROMOTION);
    
    // Don't show if loading
    if (isLoading) {
      console.log('[PowerUserPromotion] ❌ Not showing - still loading');
      return false;
    }

    // Don't show if user has active subscription
    if (promotionData.hasActiveSubscription) {
      console.log('[PowerUserPromotion] ❌ Not showing - user has active subscription:', promotionData.plan);
      return false;
    }

    // Don't show if user hasn't reached minimum dose count
    if (promotionData.doseCount < MIN_DOSES_FOR_PROMOTION) {
      console.log('[PowerUserPromotion] ❌ Not showing - dose count too low:', promotionData.doseCount, 'minimum:', MIN_DOSES_FOR_PROMOTION);
      return false;
    }

    // Check if enough time has passed since last shown
    if (promotionData.lastShownDate) {
      const lastShown = new Date(promotionData.lastShownDate);
      const daysSinceLastShown = Math.floor((Date.now() - lastShown.getTime()) / (1000 * 60 * 60 * 24));
      
      if (daysSinceLastShown < DAYS_BETWEEN_PROMOTIONS) {
        console.log('[PowerUserPromotion] ❌ Not showing - shown too recently:', daysSinceLastShown, 'days ago, minimum:', DAYS_BETWEEN_PROMOTIONS);
        return false;
      }
    }

    console.log('[PowerUserPromotion] ✅ Should show promotion - dose count:', promotionData.doseCount, 'last shown:', promotionData.lastShownDate);
    return true;
  }, [isLoading, promotionData]);

  // Mark promotion as shown
  const markPromotionShown = useCallback(async () => {
    const newData = {
      ...promotionData,
      lastShownDate: new Date().toISOString()
    };
    setPromotionData(newData);
    await savePromotionData(newData);
    console.log('[PowerUserPromotion] Marked promotion as shown at:', newData.lastShownDate);
  }, [promotionData, savePromotionData]);

  return {
    promotionData,
    isLoading,
    shouldShowPromotion,
    incrementDoseCount,
    markPromotionShown,
    clearPromotionData, // Debug function
  };
}
