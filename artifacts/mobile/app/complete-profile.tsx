import { Redirect, useRouter } from "expo-router";
import React from "react";

import OrgTerms from "@/components/onboarding/OrgTerms";
import { useAuth } from "@/context/auth";

/** Preserve the institute agreement route; public setup now lives in the dashboard. */
export default function CompleteProfileScreen() {
  const { user, isRestored, isLoggedIn } = useAuth();
  const router = useRouter();
  if (!isRestored) return null;
  if (!isLoggedIn) return <Redirect href="/login" />;
  if (user?.isPreRegistered && !user.termsAcceptedAt) {
    return <OrgTerms onDone={() => router.replace("/(tabs)")} />;
  }
  return <Redirect href="/(tabs)" />;
}
