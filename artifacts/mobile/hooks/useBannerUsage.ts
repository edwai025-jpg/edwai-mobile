import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { useAuth } from "@/context/auth";
import api, { ApiError, type UsageInfo } from "@/services/api";
import { isUsageComplete, parseBackendDate } from "@/services/questionMeter";

/** Question meter data from GET /api/billing/usage/me, the same single source as the web header card.
 *  Refreshes on screen focus, app resume, completed answers and pull-to-refresh: no timer, no polling,
 *  never a local counter. On a failed refresh the last good value stays, marked stale. */
export function useBannerUsage() {
  const { accessToken, user, refreshUser, probeHasPhoto } = useAuth();
  const accountKey = user?.id ?? null;
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [usageLoading, setUsageLoading] = useState(true);
  const [usageStale, setUsageStale] = useState(false);
  const epoch = useRef(0);
  const inFlight = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const usageRef = useRef(usage);
  usageRef.current = usage;

  // New account (or logout): drop the previous student's meter; ignore their late responses.
  useEffect(() => {
    epoch.current++;
    inFlight.current = null;
    again.current = false;
    setUsage(null);
    setUsageStale(false);
    setUsageLoading(!!accountKey);
  }, [accountKey]);

  const fetchOnce = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return;
    const mine = epoch.current;
    try {
      const fresh = await api.study.getUsage(token);
      if (mine !== epoch.current) return;
      if (!isUsageComplete(fresh) || (accountKey != null && fresh.user_id != null && fresh.user_id !== accountKey)) {
        // Malformed or someone else's data: show "unavailable", never a guessed quota.
        setUsage(null); setUsageStale(false);
      } else {
        setUsage(fresh); setUsageStale(false);
      }
    } catch (e) {
      if (mine !== epoch.current) return;
      // 401/403 are handled by the auth layer; for any failure keep the last good value as stale.
      if (e instanceof ApiError && e.statusCode === 403) { setUsage(null); setUsageStale(false); }
      else setUsageStale(true);
    } finally {
      if (mine === epoch.current) setUsageLoading(false);
    }
  }, [accountKey]);

  /** Coalesced: calls made while a request is running share it, then one more request runs after. */
  const refreshUsage = useCallback((): Promise<void> => {
    if (!tokenRef.current) return Promise.resolve();
    if (inFlight.current) { again.current = true; return inFlight.current; }
    const mine = epoch.current;
    const run = (async () => {
      do { again.current = false; await fetchOnce(); } while (again.current && mine === epoch.current);
    })().finally(() => { if (mine === epoch.current) inFlight.current = null; });
    inFlight.current = run;
    return run;
  }, [fetchOnce]);

  useFocusEffect(useCallback(() => {
    const refresh = () => {
      void refreshUsage();
      void refreshUser();
      void probeHasPhoto();
    };
    refresh();
    const resume = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    if (Platform.OS === "web") window.addEventListener("focus", refresh);
    // A cached cycle date that has passed: ask the server again (it moves the cycle, not the app).
    const end = parseBackendDate(usageRef.current?.period_end);
    const ms = end ? end.getTime() - Date.now() : -1;
    const rollover = ms > 0 && ms < 24 * 60 * 60 * 1000 ? setTimeout(() => void refreshUsage(), ms + 5000) : null;
    return () => {
      resume.remove();
      if (rollover) clearTimeout(rollover);
      if (Platform.OS === "web") window.removeEventListener("focus", refresh);
    };
  }, [refreshUsage, refreshUser, probeHasPhoto]));

  return { usage, usageLoading, usageStale, refreshUsage };
}
