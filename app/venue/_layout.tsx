import { Stack } from 'expo-router';

/**
 * Venue-owner portal.
 *
 * Lives beside app/admin/ on the same Expo web build (portal.weoutside.co.zw
 * and app.weoutside.co.zw are one deployment — see public/index.html) but it is
 * NOT under app/admin/, whose layout gates on the app_admins table. These
 * screens need only a signed-in session; what an owner may actually change is
 * decided server-side by owns_venue() in RLS, so a stranger reaching this route
 * sees an empty venue list and can write nothing.
 */
export default function VenueOwnerLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
