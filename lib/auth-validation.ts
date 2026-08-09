/**
 * Pure, dependency-free auth helpers.
 *
 * Kept free of React / Supabase / Expo imports so they can be unit-tested in the
 * Node vitest environment (see tests/lib/auth-validation.test.ts) and reused by
 * both `context/AuthContext.tsx` and the `app/(auth)` screens.
 */

export type AuthErrorCode =
  | "invalid_email"
  | "rate_limited"
  | "invalid_otp"
  | "expired_otp"
  | "network"
  | "cancelled"
  | "unknown";

/** Discriminated result returned by every AuthContext sign-in method. */
export type AuthResult =
  | { ok: true }
  | { ok: false; code: AuthErrorCode; message: string };

/** Default user-facing copy per error code. Screens may override. */
export const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  invalid_email: "Enter a valid email address.",
  rate_limited: "Too many attempts. Wait a minute, then try again.",
  invalid_otp: "That code isn't right. Check it and try again.",
  expired_otp: "That code has expired. Request a new one.",
  network: "Network error. Check your connection and try again.",
  cancelled: "Sign-in was cancelled.",
  unknown: "Something went wrong. Please try again.",
};

export function authFailure(code: AuthErrorCode, message?: string): AuthResult {
  return { ok: false, code, message: message ?? AUTH_ERROR_MESSAGES[code] };
}

// ── Email ────────────────────────────────────────────────────────────────────

// Pragmatic (not RFC-exhaustive) email shape: one @, a dot in the domain, no spaces.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return (raw ?? "").trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length > 0 && email.length <= 254 && EMAIL_RE.test(email);
}

// ── OTP code ──────────────────────────────────────────────────────────────────

/** Strip everything but digits and clamp to the 6-digit OTP length. */
export function normalizeOtp(raw: string): string {
  return (raw ?? "").replace(/\D+/g, "").slice(0, 6);
}

export function isCompleteOtp(raw: string): boolean {
  return normalizeOtp(raw).length === 6;
}

// ── Supabase AuthError → typed AuthResult ────────────────────────────────────

interface SupabaseLikeError {
  status?: number;
  code?: string;
  message?: string;
  name?: string;
}

/**
 * Map a thrown error / Supabase `AuthError` to a typed {@link AuthResult} so the
 * UI can branch on `code` instead of string-matching messages at the call site.
 */
export function mapAuthError(error: unknown): AuthResult {
  if (!error) return authFailure("unknown");

  const e = error as SupabaseLikeError;
  const status = typeof e.status === "number" ? e.status : undefined;
  const code = (e.code ?? "").toLowerCase();
  const message = (e.message ?? "").toLowerCase();

  // Retryable fetch / connectivity failures carry no HTTP status.
  if (
    status === undefined &&
    (e.name === "AuthRetryableFetchError" ||
      message.includes("network") ||
      message.includes("failed to fetch") ||
      message.includes("fetch failed"))
  ) {
    return authFailure("network");
  }

  if (
    status === 429 ||
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    message.includes("rate limit")
  ) {
    return authFailure("rate_limited");
  }

  // Check "expired" before generic "invalid": Supabase's combined message is
  // "Token has expired or is invalid" — treat an explicit expiry as expired.
  if (code === "otp_expired" || message.includes("expired")) {
    return authFailure("expired_otp");
  }

  if (status === 403 || code === "otp_disabled" || message.includes("invalid")) {
    return authFailure("invalid_otp");
  }

  if (status === 422 && (message.includes("email") || code.includes("email"))) {
    return authFailure("invalid_email");
  }

  return authFailure("unknown");
}

// ── Route gating ──────────────────────────────────────────────────────────────

/**
 * Root route segments reachable WITHOUT authentication:
 *  - `(auth)`      — the sign-in / verify screens themselves
 *  - `shared-plan` — public token-shared plans (`app/shared-plan/[token].tsx`)
 *  - `poll`        — public token-shared polls (`app/poll/[token].tsx`)
 *  - `legal`       — privacy / terms, linked from the sign-in footer
 *  - `partner`     — token-gated venue onboarding (`app/partner/[token].tsx`).
 *    The whole point is that a restaurant we are pitching fills this in without
 *    an account; the invite token is the credential and every read/write goes
 *    through the `partner-intake` edge function, never the client's Supabase
 *    session (see migration 20260810000000)
 *  - `(tabs)`      — guest browsing: tab screens gate their own premium
 *    actions (AI combos/plans, full menus, concierge send) via SignInPrompt
 *  - `onboarding`  — first-run flow runs before any session exists (the
 *    marketing site links straight to /onboarding)
 *
 * `restaurant`, `food-category`, `settings`, `admin` stay non-public — the
 * root gate is the backstop that keeps guests out of full menus/listings.
 */
const PUBLIC_ROOT_SEGMENTS = new Set([
  "(auth)",
  "shared-plan",
  "poll",
  "legal",
  "partner",
  "(tabs)",
  "onboarding",
]);

/**
 * Portal roles (public.app_admins.role). `admin` is everything; `editor` is
 * content only. Lives here, not in `lib/admin.ts`, so the gating predicate
 * below stays importable from the Node test environment.
 */
export type AdminRole = "admin" | "editor";

/**
 * Portal tabs an `editor` may not open: they hand out access (team, claims) or
 * expose personal/payment data (users, payments). The server is what actually
 * enforces this — see migration 20260805010000 — this only drives the tab bar
 * and the direct-URL redirect in `app/admin/_layout.tsx`.
 */
const ADMIN_ONLY_TABS = new Set([
  "users",
  "payments",
  "owners",
  "team",
  // Generating a partner link is handing out write access to the catalogue.
  "partners",
]);

/** `tab` is the segment after "admin" (undefined on the dashboard itself). */
export function canOpenAdminTab(
  role: AdminRole | null,
  tab: string | undefined,
): boolean {
  if (!role) return false;
  if (role === "admin") return true;
  return !tab || !ADMIN_ONLY_TABS.has(tab);
}

/**
 * True when the current expo-router segments point at a route that does not
 * require a session. An empty segment array (the app root "/") is public — it
 * renders the tabs home, which guests may browse.
 */
export function isPublicRoute(segments: string[]): boolean {
  if (!segments || segments.length === 0) return true;
  return PUBLIC_ROOT_SEGMENTS.has(segments[0]);
}
