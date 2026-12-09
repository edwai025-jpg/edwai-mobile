import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import api, { ApiError } from "./api";
import { sourcePreferenceKey } from "./learningSetup";
import { forgetAgeAnswer } from "./ageConsentStore";

/* Account deletion, matching the web Profile → Account → Danger Zone (delete-account handoff, Dec 2026).
   One DELETE /api/student/profile call, never repeated automatically. Only a confirmed success signs
   the student out; failures keep the account signed in, and an unclear result says so honestly. */

/** Exact uppercase DELETE, no trimming or case folding (same as the web). */
export const DELETE_CONFIRM_WORD = "DELETE";
export const isDeleteConfirmed = (typed: string) => typed === DELETE_CONFIRM_WORD;

export type DeleteOutcome =
  | { kind: "deleted" }
  /** The request clearly failed before deleting anything: keep the account and let the student retry. */
  | { kind: "failed"; message: string }
  /** We can't tell whether the server deleted the account (lost connection, odd response, account not found). */
  | { kind: "uncertain"; message: string };

const GENERIC_FAILURE = "Failed to delete account. Please try again.";
const UNCERTAIN =
  "We couldn't confirm whether your account was deleted because the connection was interrupted. " +
  "Check your connection and try again. If you can no longer sign in, your account has been deleted.";

export async function requestAccountDeletion(accessToken: string | null): Promise<DeleteOutcome> {
  if (!accessToken) return { kind: "failed", message: "Please sign in again, then try deleting your account." };
  try {
    const res = await api.profile.deleteAccount(accessToken);
    if (res && res.success === true) return { kind: "deleted" };
    return {
      kind: "uncertain",
      message: "The server responded, but we couldn't confirm your account was deleted. Please try again, or contact support@eduwai.in.",
    };
  } catch (e) {
    if (e instanceof ApiError) {
      // 401 can just mean an expired sign-in: never treat it as proof of deletion.
      if (e.statusCode === 401) return { kind: "failed", message: "Your sign-in has expired. Please sign in again, then try deleting your account." };
      if (e.statusCode === 404) {
        return { kind: "uncertain", message: "We couldn't find your account. It may already have been deleted. You can sign out on this phone." };
      }
      if (e.statusCode === 408 || e.statusCode === 0) return { kind: "uncertain", message: UNCERTAIN };
      return { kind: "failed", message: GENERIC_FAILURE }; // 5xx and others: no raw server details
    }
    if ((e as Error)?.name === "AbortError") return { kind: "uncertain", message: UNCERTAIN };
    return { kind: "uncertain", message: UNCERTAIN }; // network failure: the server may have finished
  }
}

/** Remove what this app kept on the phone for that student, beyond what sign-out already clears:
 *  their saved learning-source choice and any temporary answer audio. Nothing else on the phone. */
export async function clearLocalAccountData(userId: number | undefined): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  if (userId !== undefined) tasks.push(AsyncStorage.removeItem(sourcePreferenceKey(userId)), forgetAgeAnswer(userId));
  const dir = FileSystem.cacheDirectory;
  if (dir) {
    tasks.push(
      FileSystem.readDirectoryAsync(dir)
        .then(names => Promise.all(names.filter(n => n.startsWith("study-audio-"))
          .map(n => FileSystem.deleteAsync(dir + n, { idempotent: true }))))
    );
  }
  await Promise.allSettled(tasks);
}
