import { Stack } from 'expo-router';

/**
 * Public venue-onboarding form.
 *
 * Reachable with NO session at all — `partner` is on the allow-list in
 * lib/auth-validation.ts, so the root gate in app/_layout.tsx lets it through.
 * That is the point: this link goes to a restaurant we are pitching, over
 * WhatsApp, before they have any reason to make an account.
 *
 * Nothing here touches the Supabase client. Every read and write goes through
 * the `partner-intake` edge function with the invite token as the credential,
 * so `partner_invites` keeps its admin-only RLS and a stranger who guesses the
 * route without a token sees an error card and nothing else.
 */
export default function PartnerLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
