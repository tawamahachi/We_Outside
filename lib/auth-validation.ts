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
  | "invalid_credentials"
  | "weak_password"
  | "same_password"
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
  invalid_credentials: "Email/username or password is incorrect.",
  weak_password: "Password must be at least 8 characters.",
  same_password: "That's already your password. Choose a different one.",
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

// ── Admin username (portal login only) ───────────────────────────────────────

// Mirrors the CHECK constraint on public.app_admins.username (migration
// 20260701010000_admin_password_auth.sql) — keep in sync.
const USERNAME_RE = /^[a-z0-9_.]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return (raw ?? "").trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  return USERNAME_RE.test(normalizeUsername(raw));
}

/** Length-only on purpose — matches this file's pragmatic EMAIL_RE stance. */
export function isValidNewPassword(raw: string): boolean {
  return typeof raw === "string" && raw.length >= 8;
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
 * True when GoTrue rejected an `updateUser({password})` because the new password
 * matches the one already on the account (422 `same_password`). The message
 * fallback covers older GoTrue builds that omit the `code` field.
 */
export function isSamePasswordError(error: unknown): boolean {
  if (!error) return false;
  const e = error as SupabaseLikeError;
  return (
    (e.code ?? "").toLowerCase() === "same_password" ||
    (e.message ?? "")
      .toLowerCase()
      .includes("should be different from the old password")
  );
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

  // Password-policy rejections from updateUser (invited-admin setup). GoTrue's
  // own copy names the actual rule broken — min length, required character
  // classes, or leaked-password protection — and the client can't know the
  // project's policy, so pass it straight through. Must sit above the
  // "invalid"/422-email branches, which would otherwise swallow these.
  if (isSamePasswordError(e)) {
    return authFailure("same_password");
  }
  if (
    code === "weak_password" ||
    (status === 422 && message.includes("password"))
  ) {
    return authFailure("weak_password", e.message || undefined);
  }

  // Check "expired" before generic "invalid": Supabase's combined message is
  // "Token has expired or is invalid" — treat an explicit expiry as expired.
  if (code === "otp_expired" || message.includes("expired")) {
    return authFailure("expired_otp");
  }

  // Password-grant failures (portal sign-in) carry this exact code — must be
  // split out before the OTP fallback below, which would otherwise map it to
  // OTP's "that code isn't right" copy.
  if (code === "invalid_credentials") {
    return authFailure("invalid_credentials");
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
 *  - `set-admin-password` — invited-admin password setup, reached via an
 *    emailed link before any normal session/onboarding state is resolved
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
  "set-admin-password",
  "(tabs)",
  "onboarding",
]);

/**
 * True when the current expo-router segments point at a route that does not
 * require a session. An empty segment array (the app root "/") is public — it
 * renders the tabs home, which guests may browse.
 */
export function isPublicRoute(segments: string[]): boolean {
  if (!segments || segments.length === 0) return true;
  return PUBLIC_ROOT_SEGMENTS.has(segments[0]);
}
