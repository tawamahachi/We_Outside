import { supabase } from "./supabase";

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

export interface AdminSelf {
  isAdmin: boolean;
  mustSetPassword: boolean;
  role: "admin" | "editor" | null;
}

/** Admin status + password-setup state for the current session, in one read. */
export async function getAdminSelf(): Promise<AdminSelf> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { isAdmin: false, mustSetPassword: false, role: null };

  const { data, error } = await supabase
    .from("app_admins")
    .select("role, must_set_password")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) return { isAdmin: false, mustSetPassword: false, role: null };

  return {
    isAdmin: true,
    mustSetPassword: Boolean((data as any).must_set_password),
    role: (data as any).role,
  };
}

export interface AdminRosterEntry {
  user_id: string;
  email: string | null;
  username: string | null;
  role: "admin" | "editor";
  must_set_password: boolean;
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

export interface InviteAdminInput {
  email: string;
  username: string;
  role: "admin" | "editor";
}

export type InviteAdminPath = "invited_new" | "invited_existing";

/** Invites a new admin (or re-invites/resends by submitting the same email again). */
export async function inviteAdmin(
  input: InviteAdminInput,
): Promise<{ userId: string; path: InviteAdminPath }> {
  const { data, error } = await supabase.functions.invoke("admin-invite", {
    body: input,
  });
  if (error) {
    // FunctionsHttpError's own .message is a generic "non-2xx" string; the
    // function's actual safe error message lives in the response body.
    const context = (error as { context?: Response }).context;
    const body = await context?.json().catch(() => null);
    throw new Error(body?.error ?? error.message ?? "Failed to send invite.");
  }
  return { userId: data.userId, path: data.path };
}
