import { supabase } from "./supabase";

export async function isCurrentUserAdmin(): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return false;

  const { data, error } = await (supabase as any).rpc("is_app_admin", {
    check_user_id: user.id,
  });

  if (error) return false;
  return Boolean(data);
}
