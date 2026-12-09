import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { ApiError, type AgeGroup, type GuardianConsent } from "./api";

/* Parent consent until the backend stores it (store/PARENT-CONSENT-BACKEND.md).
   - A profile save the server rejects because of the new fields is retried once without them,
     so the student can finish setup.
   - The answer is kept on this phone per account, so the age question is not asked again,
     and is sent to the server again later until the server returns age_group. */

export type AgeAnswer = { age_group: AgeGroup; guardian_consent?: GuardianConsent; answered_at: string };

const key = (userId: number) => `edwai_age_answer_v1:${userId}`;

export async function readAgeAnswer(userId: number | undefined): Promise<AgeAnswer | null> {
  if (userId === undefined) return null;
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    const v = raw ? JSON.parse(raw) : null;
    return v && (v.age_group === "under_18" || v.age_group === "18_plus") ? v as AgeAnswer : null;
  } catch { return null; }
}

export async function rememberAgeAnswer(userId: number, answer: Omit<AgeAnswer, "answered_at">): Promise<void> {
  const record: AgeAnswer = { ...answer, answered_at: new Date().toISOString() };
  try { await AsyncStorage.setItem(key(userId), JSON.stringify(record)); } catch { /* best effort */ }
}

export async function forgetAgeAnswer(userId: number | undefined): Promise<void> {
  if (userId === undefined) return;
  try { await AsyncStorage.removeItem(key(userId)); } catch { /* best effort */ }
}

/** The server refused the request body (unknown or invalid field), so nothing was saved. */
export const isFieldRejection = (e: unknown) =>
  e instanceof ApiError && (e.statusCode === 400 || e.statusCode === 422);

export function withoutAgeFields<T extends { age_group?: unknown; guardian_consent?: unknown }>(data: T) {
  const { age_group: _a, guardian_consent: _g, ...rest } = data;
  return rest;
}

let syncing = false;
/** Send a stored answer to the server again once it can keep it. Silent: never blocks the student.
 *  Clears the stored copy only when the server returns age_group for this account. */
export async function syncAgeAnswer(userId: number | undefined, serverAgeGroup: AgeGroup | null | undefined, token: string | null): Promise<void> {
  if (userId === undefined || !token || syncing) return;
  if (serverAgeGroup) { await forgetAgeAnswer(userId); return; }
  const answer = await readAgeAnswer(userId);
  if (!answer) return;
  syncing = true;
  try {
    const res = await api.auth.saveProfile(token, {
      age_group: answer.age_group,
      ...(answer.guardian_consent ? { guardian_consent: answer.guardian_consent } : {}),
    });
    if (res?.user?.id === userId && res.user.age_group) await forgetAgeAnswer(userId);
  } catch { /* backend not ready yet; try again next launch */ }
  finally { syncing = false; }
}
