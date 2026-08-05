import { createContext, useContext } from "react";
import type { AdminRole } from "./auth-validation";
import { supabase } from "./supabase";

export type { AdminRole };

/**
 * The signed-in account's portal role, or null if it has none. `admin` is
 * everything; `editor` is content only — migration 20260805010000 holds the
 * authoritative split (RLS + RPC guards). Everything here only decides what
 * the UI shows; the server decides what actually happens.
 */
export async function getAdminRole(): Promise<AdminRole | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  // app_admins' "read your own role" RLS policy makes this a plain select.
  const { data, error } = await supabase
    .from("app_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) return null;
  return (data as { role: AdminRole }).role;
}

/**
 * The role app/admin/_layout.tsx already resolved, published to the screens
 * under it (expo-router gives layouts no way to pass props to their children).
 * Screens use it to hide what the caller can't do — never as the enforcement.
 */
export const AdminRoleContext = createContext<AdminRole | null>(null);

export function useAdminRole(): AdminRole | null {
  return useContext(AdminRoleContext);
}

export interface AdminRosterEntry {
  user_id: string;
  email: string | null;
  role: AdminRole;
  created_at: string;
  invited_at: string | null;
  invited_by_email: string | null;
}

/** Full admin roster — server-side enforces the caller is an admin. */
export async function listAdmins(): Promise<AdminRosterEntry[]> {
  const { data, error } = await (supabase as any).rpc("list_app_admins");
  if (error) throw error;
  return (data ?? []) as AdminRosterEntry[];
}

/**
 * Promotes/demotes an existing member. Server-side: full admins only, and never
 * your own row (you'd lose the Team tab and couldn't undo it).
 */
export async function setAdminRole(userId: string, role: AdminRole): Promise<void> {
  const { error } = await (supabase as any).rpc("admin_set_admin_role", {
    p_user_id: userId,
    p_role: role,
  });
  if (error) throw error;
}

/** Revokes an admin's role. Does not touch their underlying auth.users account. */
export async function removeAdmin(userId: string): Promise<void> {
  const { error } = await (supabase as any).rpc("admin_remove_admin", {
    p_user_id: userId,
  });
  if (error) throw error;
}

export interface GrantAdminInput {
  email: string;
  role: AdminRole;
}

export type GrantAdminPath = "granted_new" | "granted_existing";

/**
 * Grants admin rights to an email and emails them about it. Re-submitting the
 * same email changes their role and resends the notice.
 */
export async function grantAdmin(
  input: GrantAdminInput,
): Promise<{ userId: string; path: GrantAdminPath }> {
  const { data, error } = await supabase.functions.invoke("admin-invite", {
    body: input,
  });
  if (error) {
    // FunctionsHttpError's own .message is a generic "non-2xx" string; the
    // function's actual safe error message lives in the response body.
    const context = (error as { context?: Response }).context;
    const body = await context?.json().catch(() => null);
    throw new Error(body?.error ?? error.message ?? "Failed to add admin.");
  }
  return { userId: data.userId, path: data.path };
}
