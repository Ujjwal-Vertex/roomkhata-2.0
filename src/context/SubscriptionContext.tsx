import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { subscriptionService } from '../services/subscriptionService';
import { ProBudgetSettings } from '../types';
import { triggerHaptic } from '../lib/haptics';

interface SubscriptionContextType {
  budgetSettings: ProBudgetSettings;
  saveBudgetSettings: (next: ProBudgetSettings) => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export const SubscriptionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile } = useAuth();
  const uid = currentUser?.uid || '';

  const [budgetSettings, setBudgetSettings] = useState<ProBudgetSettings>(() =>
    subscriptionService.getMonthlyBudget('')
  );

  useEffect(() => {
    if (!uid) {
      setBudgetSettings(subscriptionService.getMonthlyBudget(''));
      return;
    }

    if (userProfile?.proBudgetSettings) {
      setBudgetSettings(userProfile.proBudgetSettings);
    } else {
      setBudgetSettings(subscriptionService.getMonthlyBudget(uid));
    }
  }, [uid, userProfile?.proBudgetSettings]);

  const saveBudgetSettings = useCallback(
    async (next: ProBudgetSettings) => {
      const saved = await subscriptionService.saveMonthlyBudget(uid, next);
      setBudgetSettings(saved);
      triggerHaptic('success');
    },
    [uid]
  );

  return (
    <SubscriptionContext.Provider
      value={{
        budgetSettings,
        saveBudgetSettings,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscription = () => {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return ctx;
};
