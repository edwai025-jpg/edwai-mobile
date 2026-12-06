import type { UserProfile } from "@/context/auth";
import { validateName } from "@/services/onboarding";

export type LearningSource = "curated" | "own";

export function sourcePreferenceKey(userId: number): string {
  return `eduwai:learning-source:${userId}`;
}

export function initialLearningSource(user: UserProfile, saved: string | null) {
  const preference = saved === "curated" || saved === "own" ? saved : null;
  return {
    mode: preference ?? (user.classId || user.orgId ? "curated" : "own") as LearningSource,
    sourceChosen: !!(user.orgId || preference || (user.name?.trim() && user.classId)),
  };
}

export function learningSetupReady(
  user: UserProfile | null,
  mode: LearningSource,
  sourceChosen: boolean,
  requiresTerms: boolean,
  editingCurriculum = false,
): boolean {
  if (!user || requiresTerms || !sourceChosen || editingCurriculum) return false;
  const validName = validateName(user.name ?? "") === "";
  const basicReady = !!user.orgId || validName;
  const academicReady = !!user.orgId || !!(user.boardId && user.classId);
  return basicReady && (mode === "own" || academicReady);
}
