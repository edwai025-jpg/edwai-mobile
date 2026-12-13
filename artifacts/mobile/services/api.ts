import { Platform } from "react-native";
import type { ImagePickerAsset } from "expo-image-picker";
import { PhotoValidationError, prepareProfilePhotoUpload, type ProfilePhotoUpload } from "./profilePhotoUpload";
import { readAnswerStream } from "./answerStream";

const PROD_URL = "https://edwai-api-953672603784.asia-south1.run.app";
export const PHOTO_ENDPOINT = `${PROD_URL}/api/student/profile/photo`;

/** The storage key in /auth/me is not an image URL. Keep credentials in headers. */
export function getProfilePhotoSource(token: string, userId?: number, revision = 0) {
  return {
    uri: resolveUrl(`/api/student/profile/photo?v=${revision}`),
    headers: { Authorization: `Bearer ${token}`, "Cache-Control": "no-cache" },
    cacheKey: `student-photo:${userId ?? "current"}:${revision}`,
  };
}

const PROXY_BASE = process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/edwai`
  : null;

export function resolveUrl(path: string): string {
  const apiPath = path.replace(/^\/api/, "");

  if (Platform.OS === "web") {
    /* 1. Prefer the env-var-configured proxy (set at bundle time) */
    if (PROXY_BASE) {
      return `${PROXY_BASE}${apiPath}`;
    }
    /* 2. Fallback: derive proxy from window.location so web canvas always
          routes through the API-server proxy and avoids production-API CORS.
          Replit Expo web domain:  *.expo.janeway.replit.dev
          Replit proxy domain:     *.janeway.replit.dev  (drops "expo." prefix) */
    if (typeof window !== "undefined" && window.location?.hostname) {
      const h = window.location.hostname;
      const proxyHost = h.replace(/\.expo\.janeway\.replit\.dev$/, ".janeway.replit.dev");
      if (proxyHost !== h) {
        return `https://${proxyHost}/api/edwai${apiPath}`;
      }
      /* Generic Replit preview — same origin proxy path */
      if (h.endsWith(".replit.dev") || h.endsWith(".janeway.replit.dev")) {
        return `https://${h}/api/edwai${apiPath}`;
      }
    }
  }

  // Native builds may use the supplied public API base (with or without /api).
  // Web previews continue through the existing proxy for CORS isolation.
  const configured = process.env.EXPO_PUBLIC_EDUWAI_API_BASE_URL?.trim().replace(/\/+$/, "");
  if (configured) {
    const url = new URL(configured);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
      throw new Error("The EDUwAI API base must be a public HTTPS URL without credentials or query parameters.");
    }
    const base = url.pathname === "/" ? `${url.origin}/api` : configured;
    return `${base}${apiPath}`;
  }
  return `${PROD_URL}${path}`;
}

export type SetupStatus = {
  requires_terms: boolean;
  terms_version: string;
  privacy_notice_version: string;
};
export type OtpSendResponse = {
  sent: boolean;
  retry_after?: number;
  otp_expires_in?: number;
};
export type LearningTerms = {
  accepted: true;
  terms_version: string;
  privacy_notice_version: string;
};
/** Age band and, for under-18 students, the parent/guardian's consent (DPDP Act 2023 s.9).
 *  The backend must store these with a server timestamp: see store/PARENT-CONSENT-BACKEND.md. */
export type AgeGroup = "18_plus" | "under_18";
export type GuardianConsent = {
  accepted: true;
  guardian_name: string;
  guardian_contact: string;
  relationship: "parent" | "guardian";
  terms_version?: string;
  privacy_notice_version?: string;
};
export type SetupProfilePayload = {
  full_name: string;
  state_id?: number;
  board_id?: number;
  class_id?: number;
  medium_id?: number;
  learning_terms?: LearningTerms;
  age_group?: AgeGroup;
  guardian_consent?: GuardianConsent;
};
export type SetupOption = { id: number; name: string; ready_count?: number };
export type SetupCatalogue = {
  states: SetupOption[];
  boards: SetupOption[];
  classes: SetupOption[];
};

export type ApiUser = {
  id: number;
  email?: string;
  phone?: string;
  full_name?: string;
  state?: string;
  state_id?: number;
  board?: string;
  board_id?: number;
  class_id?: number;
  class_name?: string;
  medium_id?: number;
  medium_name?: string;
  is_admin: boolean;
  role: string;
  org_role?: string | null;
  org_id?: number | null;
  org_name?: string | null;
  org_slug?: string | null;
  org_payment_type?: string | null;
  is_pre_registered?: boolean;
  terms_accepted_at?: string | null;
  org_subdomain?: string | null;
  auth_provider: "phone" | "email" | "google";
  phone_verified: boolean;
  email_verified: boolean;
  profile_complete: boolean;
  google_id?: boolean;
  profile_photo_url?: string | null;
  age_group?: AgeGroup | null;
  guardian_consent_at?: string | null;
};

export type AuthResponse = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  is_new_user: boolean;
  profile_complete: boolean;
  user: ApiUser;
};

export type WhatsNewItem = {
  name: string;
  state: string;
  type: "board" | "class";
  date: string | null;
  created_at?: string | null;
  is_new: boolean;
};

export type WhatsNewResponse = {
  items: WhatsNewItem[];
  total_boards: number;
};

export type AppConfig = {
  social_youtube?: string;
  social_telegram?: string;
  social_instagram?: string;
  social_resources?: string;
  [key: string]: string | undefined;
};

export type StateItem = { id: number; name: string };
export type BoardItem = {
  id: number;
  name: string;
  is_restricted: boolean;
  processing_delay_minutes: number;
  page_display_mode: string;
};
export type ClassItem = { id: number; name: string };
export type MediumItem = { id: number; name: string };

export type SessionInfo = {
  id: number;
  device_hint: string;
  auth_method: string;
  ip_address: string | null;
  created_at: string | null;
  last_used_at: string | null;
  is_current: boolean;
};

export type UsageInfo = {
  status: "active" | "grace_period" | "past_due" | "free" | "cancelled" | (string & {});
  user_id?: number;
  tier_slug?: string;
  tier_name?: string;
  plan_name?: string;
  questions_used: number;
  question_limit: number;
  questions_limit?: number;
  percent_used?: number;
  period_start?: string;
  period_end?: string;
  days_remaining?: number;
  grace_period_ends?: string | null;
  payment_method_update_url?: string | null;
  autopay_enabled?: boolean;
  warning_80_sent?: boolean;
  limit_reached_sent?: boolean;
  renewal_date?: string;
  /* Fields from GET /api/billing/usage/me used by the question meter (web parity, Dec 2026). */
  cancellation_state?: string | null;
  cancellation_effective_at?: string | null;
  renewal_stopped?: boolean;
  org_payment_type?: string | null;
  org_id?: number | null;
  org_name?: string | null;
  explain_voice_limit?: number;
  voice_question_limit?: number;
};

/* Free plan: the UI shows only the first 10 questions. Display-only — the server
   still enforces its own limit until the backend is updated. */
export const FREE_QUESTION_DISPLAY_LIMIT = 10;

export function applyFreeDisplayLimit(usage: UsageInfo): UsageInfo {
  if (!usage) return usage;
  const isFree = !usage.tier_slug || usage.tier_slug === "free";
  if (!isFree) return usage;
  const used = typeof usage.questions_used === "number" && Number.isFinite(usage.questions_used) ? usage.questions_used : 0;
  return {
    ...usage,
    question_limit: FREE_QUESTION_DISPLAY_LIMIT,
    questions_limit: FREE_QUESTION_DISPLAY_LIMIT,
    percent_used: Math.min(100, (used / FREE_QUESTION_DISPLAY_LIMIT) * 100),
  };
}

export type BoardStatus = {
  has_board: boolean;
  board_id?: number;
  board_name?: string;
  is_restricted: boolean;
  processing_status: null | "processing" | "completed" | "not_started" | "in_progress" | "failed";
  processing_delay_minutes: number;
  remaining_seconds?: number;
};

export type DocumentItem = {
  id: number;
  title: string;
  book_type?: string;
  source_type: "pdf" | "youtube";
  youtube_url?: string | null;
  file_size_bytes?: number;
  page_count?: number;
  processing_status: "uploaded" | "processing" | "completed" | "failed";
  processing_progress?: number;
  is_ready: boolean;
  created_at: string;
  last_queried_at?: string | null;
};

export type Phase2Status = {
  enabled: boolean;
  max_file_size_mb: number;
  max_books_per_user: number;
  max_videos_per_user: number;
  answer_model: string;
};

export type Phase1Document = {
  id: number;
  title: string;
  subject: string;
  class_id: number;
  board_id: number;
  page_display_mode?: string;
};

export type PageCitation = {
  page: number;
  base64_images?: Phase1CitationImage[];
};

export type DiagramImage = {
  page: number;
  data: string;
};

export type CitationImage = {
  page_number: number;
  base64_image: string;
};

export type Phase1CitationImage = {
  page: number;
  pdf_page?: number;
  data: string | null;
  filename?: string;
  ncert_url?: string;
  image_role?: string;
};

export type QueryImagesResponse = {
  diagram_images: DiagramImage[];
  citation_images: Phase1CitationImage[];
  page_display_mode?: string;
};

export type TypographySettings = {
  font_size: string;
  line_height: string;
  font_family: string;
};

export type DisclaimerMessages = {
  ai_warning_text: string;
  page_context_text: string;
  source_citation_text: string;
};

export type BoardPageConfig = {
  board_id: number;
  page_display_mode: "original" | "edwai_generated" | "embedded";
  ncert_book_code: string | null;
};

export type ValidationResult = {
  is_reliable: boolean;
  confidence: number;
  validated_facts: number;
  partial_facts: number;
  unverified_facts: number;
  warnings: string[];
};

export type QueryResponse = {
  answer: string;
  /** Client-only transport marker; JSON responses already contain backend presentation data. */
  answerTransport?: "json";
  language?: string;
  answer_language?: string;
  sources?: PageCitation[];
  diagram_images?: DiagramImage[];
  citation_images?: CitationImage[];
  phase1_citations?: Phase1CitationImage[];
  validation?: ValidationResult;
  cached?: boolean;
  image_source_pages?: number[];
  image_primary_pages?: number[];
  is_visual_question?: boolean;
  document_id?: number;
  answer_not_found?: boolean;
  material_not_found?: boolean;
  general_fallback?: boolean;
};

export type Flashcard = {
  type: "definition" | "concept" | "process" | "fact" | "diagram";
  front: string;
  back: string;
};

export type QueryHistoryItem = {
  id: number;
  question: string;
  mode: string | null;
  answer_preview?: string | null;
  sources?: (number | null)[] | null;
  is_bookmarked: boolean;
  created_at: string | null;
};
export type BookmarkResult = { id: number; is_bookmarked: boolean };

async function request<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`;
  }

  const res = await fetch(resolveUrl(path), {
    ...options,
    headers,
  });

  return readApiResponse<T>(res);
}

/** Share HTTP/error decoding with the native file uploader. */
async function readApiResponse<T>(res: Pick<Response, "status" | "ok" | "text"> & { headers?: Pick<Headers, "get"> }): Promise<T> {
  const text = await res.text();
  if (res.status === 204) return undefined as T;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    if (res.ok) {
      throw new ApiError("The API returned an unexpected response. Please try again.", res.status, null);
    }
    data = { detail: text };
  }

  if (!res.ok) {
    const rawDetail = (data as { detail?: unknown })?.detail;
    const detail = typeof rawDetail === "string" ? rawDetail
      : Array.isArray(rawDetail)
        ? rawDetail.map((item: { msg?: string }) => item?.msg).filter(Boolean).join("; ") || `HTTP ${res.status}`
        : rawDetail && typeof rawDetail === "object" && typeof (rawDetail as { message?: unknown }).message === "string"
          ? (rawDetail as { message: string }).message
          : `HTTP ${res.status}`;
    const retryHeader = res.headers?.get("Retry-After");
    const retrySeconds = retryHeader ? (/^\d+$/.test(retryHeader)
      ? Number(retryHeader) : Math.max(0, Math.ceil((Date.parse(retryHeader) - Date.now()) / 1000))) : undefined;
    throw new ApiError(detail, res.status, data, retrySeconds);
  }

  return data as T;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public data: unknown,
    public retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/* ── Generic SSE streaming helper ─────────────────────────────────────── */
async function fetchStream(
  path: string,
  body: Record<string, unknown>,
  accessToken: string,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal
): Promise<QueryResponse> {
  const url = resolveUrl(path);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text();
    let detail = `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(errText) as { detail?: string | { message?: string } };
      if (typeof parsed.detail === "string") detail = parsed.detail;
      else if (typeof parsed.detail === "object" && parsed.detail?.message) detail = parsed.detail.message;
    } catch {}
    throw new ApiError(detail, res.status, null);
  }

  return readAnswerStream(res, onChunk, signal);
}

/* ── Phase 1 query stream ──────────────────────────────────────────────── */
export async function streamQuery(
  path: string,
  body: Record<string, unknown>,
  accessToken: string,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal
): Promise<QueryResponse> {
  return fetchStream(path, body, accessToken, onChunk, signal);
}

/* ── Phase 2 query stream ──────────────────────────────────────────────── */
export async function streamQueryPhase2(
  documentId: number,
  body: { question: string; mode: "retrieve" | "explain" },
  accessToken: string,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal
): Promise<QueryResponse> {
  const path = `/api/phase2/documents/${documentId}/query/stream`;
  return fetchStream(path, body, accessToken, onChunk, signal);
}

const api = {
  auth: {
    sendPhoneOtp: (phone: string) =>
      request<OtpSendResponse>("/api/auth/phone/send-otp", {
        method: "POST",
        body: JSON.stringify({ phone }),
      }),

    verifyPhoneOtp: (phone: string, otp: string) =>
      request<AuthResponse>("/api/auth/phone/verify-otp", {
        method: "POST",
        body: JSON.stringify({ phone, otp }),
      }),

    sendEmailOtp: (email: string) =>
      request<OtpSendResponse>("/api/auth/email/send-otp", {
        method: "POST",
        body: JSON.stringify({ email }),
      }),

    /** Sign in with Apple. Backend verifies the identity token with Apple and returns a session. */
    appleSignIn: (body: { identity_token: string; authorization_code: string | null; full_name: string | null; email: string | null }) =>
      request<AuthResponse>("/api/auth/apple", {
        method: "POST",
        body: JSON.stringify(body),
      }),

    verifyEmailOtp: (email: string, otp: string) =>
      request<AuthResponse>("/api/auth/email/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      }),

    refreshToken: (refresh_token: string, signal?: AbortSignal) =>
      request<{ access_token: string; token_type: string; user: ApiUser }>(
        "/api/auth/token/refresh",
        {
          method: "POST",
          body: JSON.stringify({ refresh_token }),
          signal,
        }
      ),

    getMe: (accessToken: string, signal?: AbortSignal) =>
      request<ApiUser>("/api/auth/me", { signal }, accessToken),

    logout: (accessToken: string, refresh_token: string) =>
      request<{ message: string }>(
        "/api/auth/logout",
        {
          method: "POST",
          body: JSON.stringify({ refresh_token }),
        },
        accessToken
      ),

    saveProfile: (
      accessToken: string,
      data: {
        full_name?: string;
        state_id?: number | null;
        board_id?: number | null;
        class_id?: number | null;
        medium_id?: number | null;
        learning_terms?: LearningTerms;
        phone?: string;
        terms_accepted?: boolean;
        age_group?: AgeGroup;
        guardian_consent?: GuardianConsent;
      }
    ) =>
      request<{ success: boolean; profile_complete: boolean; learning_terms_saved?: boolean; user: ApiUser }>(
        "/api/auth/me/profile",
        {
          method: "PATCH",
          body: JSON.stringify(data),
        },
        accessToken
      ),

    verifyPhoneForProfile: (
      accessToken: string,
      phone: string,
      otp: string
    ) =>
      request<{ success: boolean; user: ApiUser }>(
        "/api/auth/phone/verify-for-profile",
        {
          method: "POST",
          body: JSON.stringify({ phone, otp }),
        },
        accessToken
      ),
  },

  onboarding: {
    getStatus: async (token: string): Promise<SetupStatus> => {
      const result = await request<SetupStatus>("/api/onboarding/status", {}, token);
      if (!result || typeof result.requires_terms !== "boolean"
        || typeof result.terms_version !== "string" || !result.terms_version
        || typeof result.privacy_notice_version !== "string" || !result.privacy_notice_version) {
        throw new Error("We could not load your profile setup. Please try again.");
      }
      return result;
    },
    getCatalogue: async (stateId?: number, boardId?: number): Promise<SetupCatalogue> => {
      const params = new URLSearchParams();
      if (stateId !== undefined) params.set("state_id", String(stateId));
      if (boardId !== undefined) params.set("board_id", String(boardId));
      const result = await request<SetupCatalogue>(`/api/onboarding/catalogue${params.size ? `?${params}` : ""}`);
      if (!result || !["states", "boards", "classes"].every(key => {
        const options = result[key as keyof SetupCatalogue];
        return Array.isArray(options) && options.every(option => option
          && Number.isInteger(option.id) && option.id > 0 && typeof option.name === "string"
          && (option.ready_count === undefined || (typeof option.ready_count === "number"
            && Number.isFinite(option.ready_count) && option.ready_count >= 0)));
      })) throw new Error("We could not load the curriculum choices. Please try again.");
      return result;
    },
    sendEmailCode: (token: string, email: string) =>
      request<{ sent: boolean }>("/api/auth/email/send-for-profile", {
        method: "POST", body: JSON.stringify({ email }),
      }, token),
    verifyEmail: (token: string, email: string, otp: string) =>
      request<{ success: boolean; user: ApiUser; reward_questions_awarded?: number }>(
        "/api/auth/email/verify-for-profile",
        { method: "POST", body: JSON.stringify({ email, otp }) }, token),
    getAllowances: (token: string) =>
      request<{ eligible_for_email_reward: boolean; email_reward_questions: number }>(
        "/api/billing/free-allowances/me", {}, token),
    event: (token: string, event: "dashboard_viewed" | "source_mode_selected" | "basic_details_saved" | "curriculum_saved" | "source_ready", mode: "curated" | "own" | "none") =>
      request<unknown>("/api/onboarding/events", { method: "POST", body: JSON.stringify({ event, mode }) }, token),
    requestCurriculum: (
      accessToken: string,
      data: {
        state_id: number | null;
        board_id: number | null;
        board_name: string | null;
        class_name_requested: string | null;
      },
    ) => request<{ success: boolean; id: number }>("/api/class-requests", {
      method: "POST",
      body: JSON.stringify(data),
    }, accessToken),
  },

  data: {
    getStates: () => request<StateItem[]>("/api/states"),
    getBoards: (stateId: number) => request<BoardItem[]>(`/api/boards/${stateId}`),
    getClasses: (boardId: number) => request<ClassItem[]>(`/api/classes/${boardId}`),
    getClassesForBoard: (boardId: number) =>
      request<ClassItem[]>(`/api/classes?board_id=${boardId}`),
    getMediums: (boardId: number, classId: number) =>
      request<MediumItem[]>(`/api/mediums?board_id=${boardId}&class_id=${classId}`),
    getMediumsForClass: async (classId: number) => {
      const list = await request<MediumItem[]>(`/api/mediums?class_id=${classId}`);
      if (!Array.isArray(list) || !list.every(item => item && Number.isInteger(item.id) && item.id > 0 && typeof item.name === "string")) {
        throw new Error("We could not load the mediums. Please try again.");
      }
      return list;
    },
    getWhatsNew: () => request<WhatsNewResponse>("/api/whats-new"),
    getAppConfig: () => request<AppConfig>("/api/app-config"),
  },

  profile: {
    getBoards: (stateId: number) => request<BoardItem[]>(`/api/profile/boards?state_id=${stateId}`),
    getClasses: (boardId: number) => request<ClassItem[]>(`/api/profile/classes?board_id=${boardId}`),
    updateAccount: async (
      token: string,
      data: {
        full_name?: string;
        email?: string;
        phone?: string;
        password?: string;
      }
    ): Promise<{ user: ApiUser }> => {
      // The live OpenAPI specifies the input but not the write response.
      // Read the canonical user instead of assuming that response has a user.
      await request<unknown>(
        "/api/student/profile/account",
        { method: "PUT", body: JSON.stringify(data) },
        token
      );
      return { user: await request<ApiUser>("/api/auth/me", {}, token) };
    },

    // Keep the mutation separate from its read-back: a 401 during GET must not
    // cause the caller to replay a possibly committed account/password write.
    saveAccount: (token: string, data: {
      full_name?: string; email?: string; phone?: string; password?: string;
    }) => request<{ success: boolean }>("/api/student/profile/account", {
      method: "PUT", body: JSON.stringify(data),
    }, token),

    /* Correct endpoint for saving education details (board + class + medium) */
    saveEducation: (
      token: string,
      data: { board_id: number; class_id?: number | null; medium_id?: number | null }
    ) =>
      request<{ user: ApiUser }>(
        "/api/student/profile/education",
        { method: "PUT", body: JSON.stringify(data) },
        token
      ),

    probePhoto: async (token: string): Promise<boolean> => {
      const response = await fetch(resolveUrl("/api/student/profile/photo"), {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (response.status === 404) return false;
      if (!response.ok) throw new ApiError(`Could not load photo (HTTP ${response.status}).`, response.status, null);
      if (!response.headers.get("content-type")?.toLowerCase().startsWith("image/jpeg")) {
        throw new ApiError("The photo endpoint returned an unexpected image response.", response.status, null);
      }
      return true;
    },

    uploadPhoto: async (token: string, asset: ImagePickerAsset) => {
      let upload: ProfilePhotoUpload;
      try { upload = await prepareProfilePhotoUpload(asset); }
      catch (error) { throw new PhotoValidationError(error instanceof Error ? error.message : "Could not read the selected photo."); }
      return request<{ success: boolean; profile_photo_url: string }>(
        "/api/student/profile/photo",
        { method: "POST", body: upload.body, headers: upload.headers },
        token
      );
    },

    deletePhoto: (token: string) =>
      request<{ success: boolean }>(
        "/api/student/profile/photo",
        { method: "DELETE" },
        token
      ),

    getSessions: async (token: string): Promise<SessionInfo[]> => {
      const result = await request<unknown>("/api/auth/sessions", {}, token);
      if (!Array.isArray(result) || !result.every((row) =>
        row !== null && typeof row === "object"
        && Number.isInteger(row.id)
        && typeof row.device_hint === "string"
        && typeof row.auth_method === "string"
        && typeof row.is_current === "boolean"
        && (row.ip_address === null || typeof row.ip_address === "string")
        && (row.created_at === null || typeof row.created_at === "string")
        && (row.last_used_at === null || typeof row.last_used_at === "string")
      )) {
        throw new Error("The sessions response could not be read. Please try again.");
      }
      return result as SessionInfo[];
    },

    deleteSession: (token: string, sessionId: number) =>
      request<{ success: boolean }>(
        `/api/auth/sessions/${sessionId}`,
        { method: "DELETE" },
        token
      ),

    /** DELETE /api/student/profile — same call as the web Danger Zone. No body, no user ID: the server
     *  takes the account from the token. Success is HTTP 200 with { success: true, message }. Never retried
     *  automatically: there is no idempotency key or status endpoint (delete-account handoff, Dec 2026). */
    deleteAccount: (token: string) =>
      request<{ success?: boolean; message?: string }>(
        "/api/student/profile",
        { method: "DELETE", headers: { Accept: "application/json" } },
        token
      ),

    toggleAutopay: (token: string) =>
      request<{ success: boolean; autopay_enabled: boolean }>(
        "/api/billing/autopay",
        { method: "PATCH" },
        token
      ),

    logoutAll: (token: string) =>
      request<{ success: boolean; sessions_revoked: number }>("/api/auth/logout-all", { method: "POST" }, token),

    sendPhoneOtp: (token: string, phone: string) =>
      request<{ sent: boolean }>(
        "/api/auth/phone/send-otp",
        { method: "POST", body: JSON.stringify({ phone }) },
        token
      ),

    verifyPhoneOtp: (token: string, phone: string, otp: string) =>
      request<{ success: boolean; user: ApiUser }>(
        "/api/auth/phone/verify-for-profile",
        { method: "POST", body: JSON.stringify({ phone, otp }) },
        token
      ),

    sendEmailOtp: (token: string, email: string) =>
      request<{ sent: boolean }>("/api/auth/email/send-otp", {
        method: "POST", body: JSON.stringify({ email }),
      }, token),

    verifyEmailOtp: (token: string, email: string, otp: string) =>
      request<{ success: boolean; user: ApiUser }>("/api/auth/email/verify-for-profile", {
        method: "POST", body: JSON.stringify({ email, otp }),
      }, token),
  },

  study: {
    /* Shows the server's real limit, like the web meter. Was: applyFreeDisplayLimit(...) — forced
       Free plans to display 10 questions; the handoff says never hardcode a limit. */
    getUsage: async (token: string): Promise<UsageInfo> =>
      request<UsageInfo>("/api/billing/usage/me", {}, token),

    getBoardStatus: async (token: string): Promise<BoardStatus> => {
      const result = await request<unknown>("/api/student/board-status", {}, token);
      // Match the web handler: no access record is null, an active record is
      // "processing", and no-board responses omit IDs and remaining_seconds.
      // Retain known legacy statuses, but never infer completion from a timer.
      if (!result || typeof result !== "object"
        || !("has_board" in result) || typeof result.has_board !== "boolean"
        || !("is_restricted" in result) || typeof result.is_restricted !== "boolean"
        || !("processing_status" in result)
        || !(result.processing_status === null
          || (typeof result.processing_status === "string"
            && ["processing", "not_started", "in_progress", "completed", "failed"].includes(result.processing_status)))
        || !("processing_delay_minutes" in result)
        || typeof result.processing_delay_minutes !== "number"
        || !Number.isFinite(result.processing_delay_minutes) || result.processing_delay_minutes < 0
        || ("remaining_seconds" in result && (typeof result.remaining_seconds !== "number"
          || !Number.isInteger(result.remaining_seconds) || result.remaining_seconds < 0))) {
        throw new Error("The textbook access response could not be read. Please retry.");
      }
      return result as BoardStatus;
    },

    startBoardProcessing: async (token: string): Promise<void> => {
      const result = await request<unknown>(
        "/api/student/process-documents",
        { method: "POST" },
        token
      );
      // No documented success envelope: callers must re-read board status.
      if (result && typeof result === "object"
        && (("success" in result && result.success === false)
          || ("processing_status" in result && result.processing_status === "failed"))) {
        throw new Error("The server could not start textbook processing. Please retry.");
      }
    },

    /* Server automatically applies board_id + medium_id from saved profile */
    getAvailableClasses: (token: string) =>
      request<{ id: number; name: string }[]>("/api/student/available-classes", {}, token),

    getAvailableSubjects: (token: string, classId: number) =>
      request<string[]>(`/api/student/available-subjects?class_id=${classId}`, {}, token),

    /* Server applies board_id + medium_id from saved profile — only pass class_id + subject */
    getDocuments: (token: string, classId: number, subject?: string) => {
      const params = new URLSearchParams();
      params.set("class_id", String(classId));
      if (subject) params.set("subject", subject);
      return request<Phase1Document[]>(`/api/documents?${params.toString()}`, {}, token);
    },

    getQueryHistory: (token: string, documentId: number, signal?: AbortSignal) =>
      request<QueryHistoryItem[]>(
        `/api/query-history/${documentId}`,
        { signal },
        token
      ),

    toggleBookmark: (token: string, historyId: number) =>
      request<BookmarkResult>(`/api/query-history/${historyId}/bookmark`, { method: "POST" }, token),

    streamQuery: (
      token: string,
      body: { document_id: number; question: string; mode: "retrieve" | "explain" },
      onChunk: (chunk: string) => void,
      signal?: AbortSignal
    ) => streamQuery("/api/query/stream", body, token, onChunk, signal),

    extractQuestionFromImage: (token: string, imageUri: string) => {
      const formData = new FormData();
      formData.append("image", {
        uri: imageUri,
        type: "image/jpeg",
        name: "question.jpg",
      } as unknown as Blob);
      return request<{ text: string }>(
        "/api/extract-question-from-image",
        { method: "POST", body: formData, headers: {} },
        token
      );
    },

    generateFlashcards: (token: string, question: string, answer: string) =>
      request<{ flashcards: Flashcard[] }>(
        "/api/flashcards",
        { method: "POST", body: JSON.stringify({ question, answer }) },
        token
      ),

    transliterate: (token: string, lang: string, word: string, signal?: AbortSignal) =>
      request<{ result: string[]; success: boolean; error?: string }>(
        `/api/transliterate/${lang}/${encodeURIComponent(word)}?num_suggestions=5`, { signal }, token),

    getVoiceQuestionUsage: (token: string, signal?: AbortSignal) =>
      request<import("./inputModes").VoiceQuestionUsage>("/api/billing/voice-question-usage", { signal }, token),

    transcribeVoiceQuestion: (token: string, body: FormData, signal?: AbortSignal) =>
      request<import("./inputModes").VoiceQuestionResult>("/api/transcribe-voice-question", { method: "POST", body, signal }, token),

    getTypographySettings: (token: string) =>
      request<TypographySettings>("/api/typography-settings", {}, token),

    getDisclaimerMessages: (token: string, signal?: AbortSignal) =>
      request<DisclaimerMessages>("/api/disclaimer-messages", { signal }, token),

    getBoardPageConfig: (token: string, boardId: number, signal?: AbortSignal) =>
      request<BoardPageConfig>(`/api/boards/${boardId}/page-config`, { signal }, token),

    fetchAiPage: async (token: string, documentId: number, filename: string, signal?: AbortSignal): Promise<string> => {
      const response = await fetch(resolveUrl(`/api/ai-images/${documentId}/${filename}`), {
        headers: { Authorization: `Bearer ${token}`, Accept: "image/png" }, signal,
      });
      if (!response.ok) throw new ApiError(`Could not load study page (HTTP ${response.status}).`, response.status, null);
      const blob = await response.blob();
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        const aborted = () => {
          reader.abort();
          const error = new Error("Study page request cancelled");
          error.name = "AbortError";
          reject(error);
        };
        const cleanup = () => signal?.removeEventListener("abort", aborted);
        reader.onload = () => { cleanup(); resolve(String(reader.result)); };
        reader.onerror = () => { cleanup(); reject(new Error("Could not decode study page.")); };
        reader.onabort = () => { cleanup(); const error = new Error("Study page request cancelled"); error.name = "AbortError"; reject(error); };
        if (signal?.aborted) { aborted(); return; }
        signal?.addEventListener("abort", aborted, { once: true });
        reader.readAsDataURL(blob);
      });
    },

    fetchQueryImages: (token: string, body: { document_id: number; pages: number[]; primary_pages?: number[]; include_diagrams: boolean }, signal?: AbortSignal) =>
      request<QueryImagesResponse>("/api/query/images", { method: "POST", body: JSON.stringify(body), signal }, token),
  },

  phase2: {
    getStatus: (token: string) =>
      request<Phase2Status>("/api/phase2/status", {}, token),

    listDocuments: (token: string) =>
      request<DocumentItem[]>("/api/phase2/documents", {}, token),

    getDocument: (token: string, id: number) =>
      request<DocumentItem>(`/api/phase2/documents/${id}`, {}, token),

    addYoutube: (token: string, url: string, title?: string) =>
      request<DocumentItem>(
        "/api/phase2/documents/youtube",
        { method: "POST", body: JSON.stringify({ url, title }) },
        token
      ),

    uploadPdf: async (token: string, asset: import("expo-document-picker").DocumentPickerAsset, title: string, bookType: string) => {
      const { sendPdfUpload } = await import("./pdfUpload");
      return readApiResponse<DocumentItem>(await sendPdfUpload(
        resolveUrl("/api/phase2/documents/upload"), token, asset, title, bookType,
      ));
    },

    deleteDocument: (token: string, id: number) =>
      request<{ status: string; message: string }>(
        `/api/phase2/documents/${id}`,
        { method: "DELETE" },
        token
      ),

    getQueryHistory: (token: string, documentId: number, signal?: AbortSignal) =>
      request<QueryHistoryItem[]>(
        `/api/phase2/documents/${documentId}/query-history`,
        { signal },
        token
      ),

    toggleBookmark: (token: string, historyId: number) =>
      request<BookmarkResult>(`/api/phase2/history/${historyId}/bookmark`, { method: "POST" }, token),

    streamQuery: (
      token: string,
      body: { document_id: number; question: string; mode: "retrieve" | "explain" },
      onChunk: (chunk: string) => void,
      signal?: AbortSignal
    ) => streamQueryPhase2(body.document_id, { question: body.question, mode: body.mode }, token, onChunk, signal),
  },

  /* Start Google sign-in on the same host Google returns to (api.eduwai.in), so the server's
     sign-in safety cookie is there on return. Was `${PROD_URL}/api/auth/google`, which failed with
     a CSRF error because the cookie stayed on the Cloud Run host. */
  googleAuthUrl: "https://api.eduwai.in/api/auth/google",
  googleRedirectBase: "https://edwai-prod-70474.web.app",
};

export default api;
