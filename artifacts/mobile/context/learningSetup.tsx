import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { useAuth } from "@/context/auth";
import api, { SetupStatus } from "@/services/api";
import { initialLearningSource, LearningSource, sourcePreferenceKey } from "@/services/learningSetup";

type SetupContext = {
  mode: LearningSource;
  sourceChosen: boolean;
  loading: boolean;
  error: string;
  status: SetupStatus | null;
  generation: number;
  chooseSource: (mode: LearningSource) => void;
  backToChoices: () => void;
  retry: () => void;
  saved: (learningTermsSaved: boolean) => void;
  takeInitialSource: () => LearningSource | null;
};
const Context = createContext<SetupContext | null>(null);

export function LearningSetupProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  // Account switches must discard every pending request, form and agreement draft.
  return <SessionSetup key={user?.id ?? "signed-out"}>{children}</SessionSetup>;
}

function SessionSetup({ children }: { children: React.ReactNode }) {
  const { user, runAuthenticatedRequest } = useAuth();
  const [mode, setMode] = useState<LearningSource>("own");
  const [sourceChosen, setChosen] = useState(false);
  const [preferenceLoading, setPreferenceLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(true);
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const initialSource = useRef<LearningSource | null>(null);
  const live = useRef(true);
  const request = useRef(0);
  const initialUser = useRef(user);
  const userId = user?.id;

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; request.current++; };
  }, []);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      if (!userId || !initialUser.current) { setPreferenceLoading(false); return; }
      try {
        const saved = await AsyncStorage.getItem(sourcePreferenceKey(userId));
        if (!active) return;
        const next = initialLearningSource(initialUser.current, saved);
        setMode(next.mode);
        setChosen(next.sourceChosen);
        initialSource.current = next.sourceChosen ? next.mode : null;
      } catch {
        if (active) setError("We could not load your learning preference. Please try again.");
      } finally { if (active) setPreferenceLoading(false); }
    };
    void initialize();
    return () => { active = false; };
  }, [userId]);

  const loadStatus = useCallback(async () => {
    if (!userId) { setStatusLoading(false); return; }
    const id = ++request.current;
    setStatusLoading(true); setError("");
    try {
      const next = await runAuthenticatedRequest(token => api.onboarding.getStatus(token));
      if (live.current && id === request.current) setStatus(next);
    } catch {
      if (live.current && id === request.current) {
        setStatus(null);
        setError("We could not load your profile setup. Please try again.");
      }
    } finally {
      if (live.current && id === request.current) setStatusLoading(false);
    }
  }, [runAuthenticatedRequest, userId]);
  useEffect(() => { void loadStatus(); }, [loadStatus]);

  const chooseSource = useCallback((next: LearningSource) => {
    setMode(next); setChosen(true); setGeneration(value => value + 1);
    if (userId) {
      void AsyncStorage.setItem(sourcePreferenceKey(userId), next).catch(() => {
        if (live.current) setError("Your source was selected, but could not be saved on this device. Please try again.");
      });
      void runAuthenticatedRequest(token => api.onboarding.event(token, "source_mode_selected", next)).catch(() => {});
    }
  }, [userId, runAuthenticatedRequest]);
  const backToChoices = useCallback(() => { setChosen(false); setGeneration(value => value + 1); }, []);
  const saved = useCallback((termsSaved: boolean) => {
    if (termsSaved) setStatus(current => current ? { ...current, requires_terms: false } : current);
    // Readiness is always recomputed from the returned user, never from a
    // successful HTTP status or the legacy profile_complete compatibility flag.
    setGeneration(value => value + 1);
    // A class-request partial save must leave its confirmation/retry state
    // mounted. There is nothing to re-fetch when terms were already current.
    if (!termsSaved && status?.requires_terms) void loadStatus();
  }, [loadStatus, status?.requires_terms]);
  const takeInitialSource = useCallback(() => {
    const next = initialSource.current;
    initialSource.current = null;
    return next;
  }, []);

  return <Context.Provider value={{
    mode, sourceChosen, loading: preferenceLoading || statusLoading,
    error, status, generation, chooseSource, backToChoices,
    retry: () => { void loadStatus(); }, saved, takeInitialSource,
  }}>{children}</Context.Provider>;
}

export function useLearningSetup() {
  const context = useContext(Context);
  if (!context) throw new Error("Learning setup must be used inside its provider.");
  return context;
}
