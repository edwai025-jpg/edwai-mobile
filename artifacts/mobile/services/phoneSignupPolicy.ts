import { ApiError } from "@/services/api";

export const PHONE_SIGNUP_REQUIRED_CODE = "phone_signup_required";
export const PHONE_SIGNUP_REQUIRED_MESSAGE =
  "Please Sign up with your phone number. You can link and use email or Google for future logins.";

export function isPhoneSignupRequiredError(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.statusCode !== 403) return false;
  const data = error.data as { detail?: unknown; code?: unknown } | null;
  if (!data || typeof data !== "object") return false;
  if (data.code === PHONE_SIGNUP_REQUIRED_CODE) return true;
  if (data.detail && typeof data.detail === "object") {
    return (data.detail as { code?: unknown }).code === PHONE_SIGNUP_REQUIRED_CODE;
  }
  return false;
}

/** Client-side email validation matching the EDUwAI web login spec (section 3.3). */
export function validateLoginEmail(raw: string): string | null {
  const email = raw.trim();
  if (!email) return "Please enter your email address";
  if (email.length < 5 || email.length > 254) return "Invalid email address";
  if ((email.match(/@/g) ?? []).length !== 1) return "Email must contain exactly one @ symbol";
  const [local, domain] = email.split("@");
  if (!local || local.length > 64) return "Invalid email format";
  if (/\s/.test(local) || !/^[A-Za-z0-9_]/.test(local)) return "Invalid email format";
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return "Invalid email format";
  if (!domain || /\s/.test(domain) || !domain.includes(".")) return "Invalid email domain";
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return "Invalid email domain";
  const tld = domain.split(".").pop() ?? "";
  if (tld.length < 2) return "Invalid email domain";
  return null;
}

export type GoogleRedirectOutcome =
  | { type: "success"; token: string; refreshToken?: string; profileComplete: boolean }
  | { type: "phone_signup_required" }
  | { type: "cancel" }
  | { type: "error"; message: string };

/** Parse a post-OAuth redirect URL from either the web host or the edwai:// callback scheme. */
export function parseGoogleAuthRedirectUrl(
  rawUrl: string,
  knownHosts: readonly string[],
): GoogleRedirectOutcome | null {
  if (!rawUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const isMobileCallback = parsed.protocol === "edwai:";
  const isKnownWebHost =
    (parsed.protocol === "https:" || parsed.protocol === "http:") &&
    knownHosts.some((host) => parsed.hostname === host);

  if (!isMobileCallback && !isKnownWebHost) return null;

  const params = new URLSearchParams(parsed.search);
  const hashQuery = parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash;
  if (hashQuery.includes("=")) {
    const hashParams = new URLSearchParams(hashQuery);
    hashParams.forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }

  const token = params.get("token");
  if (token) {
    const refreshToken = params.get("refresh_token") ?? undefined;
    const profileParam = params.get("profile_complete");
    const profileComplete =
      profileParam !== null
        ? profileParam === "true"
        : parsed.pathname.includes("/student");
    return { type: "success", token, refreshToken, profileComplete };
  }

  const errorCode = params.get("error");
  if (errorCode === PHONE_SIGNUP_REQUIRED_CODE) {
    return { type: "phone_signup_required" };
  }
  if (errorCode) {
    return { type: "error", message: "Google sign-in failed. Please try again." };
  }

  // Backend redirects cancelled consent to {frontend_base}/login without token or error.
  if (isKnownWebHost && (parsed.pathname === "/login" || parsed.pathname === "/login/")) {
    return { type: "cancel" };
  }

  return null;
}
