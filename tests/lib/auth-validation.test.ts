import { describe, expect, it } from "vitest";
import {
  isValidEmail,
  normalizeEmail,
  normalizeUsername,
  isValidUsername,
  isValidNewPassword,
  normalizeOtp,
  isCompleteOtp,
  mapAuthError,
  isPublicRoute,
} from "../../lib/auth-validation";

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Foo@Example.COM ")).toBe("foo@example.com");
  });
  it("handles empty/nullish input", () => {
    expect(normalizeEmail("")).toBe("");
    expect(normalizeEmail(undefined as unknown as string)).toBe("");
  });
});

describe("isValidEmail", () => {
  it("accepts well-formed addresses (any domain)", () => {
    expect(isValidEmail("user@gmail.com")).toBe(true);
    expect(isValidEmail("user@outlook.co.uk")).toBe(true);
    expect(isValidEmail("  MixedCase@Domain.io ")).toBe(true);
  });
  it("rejects malformed addresses", () => {
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("nope")).toBe(false);
    expect(isValidEmail("no@domain")).toBe(false);
    expect(isValidEmail("no domain@x.com")).toBe(false);
    expect(isValidEmail("two@@x.com")).toBe(false);
  });
  it("rejects absurdly long input", () => {
    expect(isValidEmail(`${"a".repeat(250)}@x.com`)).toBe(false);
  });
});

describe("normalizeUsername", () => {
  it("trims and lowercases", () => {
    expect(normalizeUsername("  JSmith ")).toBe("jsmith");
  });
  it("handles empty/nullish input", () => {
    expect(normalizeUsername("")).toBe("");
    expect(normalizeUsername(undefined as unknown as string)).toBe("");
  });
});

describe("isValidUsername", () => {
  it("accepts 3-32 chars of letters, numbers, underscore, period", () => {
    expect(isValidUsername("jsmith")).toBe(true);
    expect(isValidUsername("j.smith_02")).toBe(true);
    expect(isValidUsername("  MixedCase ")).toBe(true); // normalized first
  });
  it("rejects out-of-range or invalid characters", () => {
    expect(isValidUsername("ab")).toBe(false); // too short
    expect(isValidUsername("a".repeat(33))).toBe(false); // too long
    expect(isValidUsername("has space")).toBe(false);
    expect(isValidUsername("has@symbol")).toBe(false);
    expect(isValidUsername("")).toBe(false);
  });
});

describe("isValidNewPassword", () => {
  it("requires at least 8 characters", () => {
    expect(isValidNewPassword("12345678")).toBe(true);
    expect(isValidNewPassword("1234567")).toBe(false);
    expect(isValidNewPassword("")).toBe(false);
  });
  it("handles non-string input", () => {
    expect(isValidNewPassword(undefined as unknown as string)).toBe(false);
  });
});

describe("normalizeOtp", () => {
  it("strips non-digits and clamps to 6", () => {
    expect(normalizeOtp("12-34 56")).toBe("123456");
    expect(normalizeOtp("abc123456789")).toBe("123456");
    expect(normalizeOtp("  0 0 0 ")).toBe("000");
  });
  it("handles nullish input", () => {
    expect(normalizeOtp(undefined as unknown as string)).toBe("");
  });
});

describe("isCompleteOtp", () => {
  it("is true only for exactly 6 digits", () => {
    expect(isCompleteOtp("123456")).toBe(true);
    expect(isCompleteOtp("1234")).toBe(false);
    expect(isCompleteOtp("12a4b6")).toBe(false);
    expect(isCompleteOtp("1234567")).toBe(true); // clamps then checks length
  });
});

describe("mapAuthError", () => {
  it("maps rate limiting (429 / code)", () => {
    expect(mapAuthError({ status: 429, message: "Too many" })).toEqual({
      ok: false,
      code: "rate_limited",
      message: expect.any(String),
    });
    expect(mapAuthError({ code: "over_email_send_rate_limit" }).ok).toBe(false);
    expect(
      (mapAuthError({ code: "over_email_send_rate_limit" }) as { code: string }).code,
    ).toBe("rate_limited");
  });

  it("maps expired before invalid", () => {
    expect((mapAuthError({ code: "otp_expired" }) as { code: string }).code).toBe(
      "expired_otp",
    );
    expect(
      (mapAuthError({ message: "Token has expired or is invalid" }) as { code: string })
        .code,
    ).toBe("expired_otp");
  });

  it("maps invalid codes", () => {
    expect(
      (mapAuthError({ status: 403, message: "Invalid login" }) as { code: string }).code,
    ).toBe("invalid_otp");
  });

  it("maps password-grant failures to invalid_credentials, not invalid_otp", () => {
    expect(
      (mapAuthError({ code: "invalid_credentials", message: "Invalid login credentials" }) as {
        code: string;
      }).code,
    ).toBe("invalid_credentials");
  });

  it("maps network failures (no status)", () => {
    expect(
      (mapAuthError({ name: "AuthRetryableFetchError", message: "Failed to fetch" }) as {
        code: string;
      }).code,
    ).toBe("network");
  });

  it("maps invalid email validation (422)", () => {
    expect(
      (mapAuthError({ status: 422, message: "Unable to validate email address" }) as {
        code: string;
      }).code,
    ).toBe("invalid_email");
  });

  it("falls back to unknown", () => {
    expect((mapAuthError({}) as { code: string }).code).toBe("unknown");
    expect((mapAuthError(null) as { code: string }).code).toBe("unknown");
  });
});

describe("isPublicRoute", () => {
  it("treats the auth group and shared-content routes as public", () => {
    expect(isPublicRoute(["(auth)", "sign-in"])).toBe(true);
    expect(isPublicRoute(["shared-plan", "[token]"])).toBe(true);
    expect(isPublicRoute(["poll", "[token]"])).toBe(true);
    expect(isPublicRoute(["legal", "privacy"])).toBe(true);
    expect(isPublicRoute(["set-admin-password"])).toBe(true);
  });
  it("treats guest-browsable surfaces as public", () => {
    expect(isPublicRoute(["(tabs)"])).toBe(true);
    expect(isPublicRoute(["(tabs)", "map"])).toBe(true);
    expect(isPublicRoute(["onboarding"])).toBe(true);
    expect(isPublicRoute([])).toBe(true); // app root "/" renders the tabs home
  });
  it("treats protected areas as not public", () => {
    expect(isPublicRoute(["admin"])).toBe(false);
    expect(isPublicRoute(["settings"])).toBe(false);
    // Backstop for guests: full menus and food listings require sign-in.
    expect(isPublicRoute(["restaurant", "some-slug"])).toBe(false);
    expect(isPublicRoute(["food-category"])).toBe(false);
  });
});
