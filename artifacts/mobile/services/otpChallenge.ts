import { ApiError, OtpSendResponse } from "@/services/api";

type Channel = "phone" | "email";
export type OtpChallenge = { type: Channel; value: string; retryAt: number; expiresAt: number; notice: string };
const pending = new Map<string, OtpChallenge>();
let active: OtpChallenge | null = null;
const key = (type: Channel, value: string) => `${type}:${value}`;
const seconds = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

/** Contact and challenge stay in memory; no OTPs, tokens or recipient URLs. */
export function resumeChallenge(type: Channel, value: string): OtpChallenge | null {
  const challenge = pending.get(key(type, value));
  if (!challenge || challenge.expiresAt <= Date.now()) return null;
  active = { ...challenge, notice: "A code was already sent. Enter it below." };
  return active;
}
export function rememberChallenge(type: Channel, value: string, response: OtpSendResponse, notice = ""): OtpChallenge {
  const now = Date.now();
  active = {
    type, value, retryAt: now + seconds(response.retry_after) * 1000,
    expiresAt: now + seconds(response.otp_expires_in) * 1000, notice,
  };
  pending.set(key(type, value), active);
  return active;
}
export function recoverPendingChallenge(type: Channel, value: string, error: unknown): OtpChallenge | null {
  if (!(error instanceof ApiError) || error.statusCode !== 429) return null;
  const data = error.data as Record<string, unknown> | null;
  if (!data || data.otp_pending !== true || seconds(data.otp_expires_in) <= 0) return null;
  const identifier = typeof data.otp_identifier === "string" ? data.otp_identifier : value;
  return rememberChallenge(type, identifier, {
    sent: true, retry_after: Math.max(seconds(data.retry_after), seconds(error.retryAfter)),
    otp_expires_in: seconds(data.otp_expires_in),
  }, "A code was already sent. Enter it below.");
}
export function getActiveChallenge() { return active; }
export function forgetChallenge() {
  if (active) pending.delete(key(active.type, active.value));
  active = null;
}
export function retryDeadline(error: unknown): number {
  if (!(error instanceof ApiError) || error.statusCode !== 429) return 0;
  const data = error.data as Record<string, unknown> | null;
  return Date.now() + Math.max(seconds(data?.retry_after), seconds(error.retryAfter)) * 1000;
}
