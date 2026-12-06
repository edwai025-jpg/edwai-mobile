export function getAuthRedirect(
  state: {
    isRestored: boolean;
    isLoggedIn: boolean;
    isProfileComplete: boolean;
    canUseOwnResources?: boolean;
    requiresOrgTerms?: boolean;
  },
  segments: readonly string[],
): "/login" | "/complete-profile" | "/(tabs)" | null {
  if (!state.isRestored) return null;
  const inTabs = segments[0] === "(tabs)";
  const inProfile = segments[0] === "complete-profile";
  const inLogin = segments.length === 0 || segments[0] === "index" || segments[0] === "login";
  const inOtp = segments[0] === "otp";
  if (!state.isLoggedIn && (inTabs || inProfile)) return "/login";
  // A session exists before public learning setup. Only organization terms
  // remain a separate entry gate; the dashboard owns public setup readiness.
  if (state.isLoggedIn && state.requiresOrgTerms && !inProfile) return "/complete-profile";
  if (state.isLoggedIn && !state.requiresOrgTerms && (inLogin || inOtp || inProfile)) return "/(tabs)";
  return null;
}
