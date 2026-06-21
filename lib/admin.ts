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

export async function bootstrapFirstAdmin(): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data, error } = await (supabase as any).rpc("bootstrap_first_admin");
  if (error) return false;
  return Boolean(data);
}

export async function ensureCurrentUserAdmin(): Promise<boolean> {
  const alreadyAdmin = await isCurrentUserAdmin();
  if (alreadyAdmin) return true;

  const bootstrapped = await bootstrapFirstAdmin();
  if (!bootstrapped) return false;

  return isCurrentUserAdmin();
}
