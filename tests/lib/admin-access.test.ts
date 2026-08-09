import { describe, expect, it } from "vitest";
import { canOpenAdminTab } from "../../lib/auth-validation";

// Mirrors the server split in supabase/migrations/20260805010000_admin_editor_roles.sql.
// If these diverge, the UI hides the wrong things (or shows tabs that error).
describe("canOpenAdminTab", () => {
  it("lets a full admin open everything", () => {
    for (const tab of ["users", "payments", "owners", "team", "partners", "restaurants", undefined]) {
      expect(canOpenAdminTab("admin", tab)).toBe(true);
    }
  });

  it("keeps editors on content tabs and the dashboard", () => {
    expect(canOpenAdminTab("editor", undefined)).toBe(true); // dashboard
    expect(canOpenAdminTab("editor", "restaurants")).toBe(true);
    expect(canOpenAdminTab("editor", "photos")).toBe(true);
    expect(canOpenAdminTab("editor", "promos")).toBe(true);
  });

  it("blocks editors from access- and money-granting tabs", () => {
    expect(canOpenAdminTab("editor", "team")).toBe(false);
    expect(canOpenAdminTab("editor", "users")).toBe(false);
    expect(canOpenAdminTab("editor", "payments")).toBe(false);
    expect(canOpenAdminTab("editor", "owners")).toBe(false);
    // A partner link is write access to the catalogue for whoever holds it.
    expect(canOpenAdminTab("editor", "partners")).toBe(false);
  });

  it("blocks a non-member outright", () => {
    expect(canOpenAdminTab(null, undefined)).toBe(false);
    expect(canOpenAdminTab(null, "restaurants")).toBe(false);
  });
});
