import { supabase } from "./supabase";

/** True when the signed-in account has a public.app_admins row. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data, error } = await supabase.rpc("is_app_admin", {
    check_user_id: user.id,
  });

  if (error) return false;
  return Boolean(data);
}

export interface AdminRosterEntry {
  user_id: string;
  email: string | null;
  role: "admin" | "editor";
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

/** Revokes an admin's role. Does not touch their underlying auth.users account. */
export async function removeAdmin(userId: string): Promise<void> {
  const { error } = await (supabase as any).rpc("admin_remove_admin", {
    p_user_id: userId,
  });
  if (error) throw error;
}

export interface GrantAdminInput {
  email: string;
  role: "admin" | "editor";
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
