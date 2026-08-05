import { Tabs, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Text, View, TouchableOpacity, useWindowDimensions } from "react-native";
import { BlurView } from "expo-blur";
import { useAuth } from "@/context/AuthContext";
import { getAdminSelf, type AdminSelf } from "@/lib/admin";
import { serif, sans, RADIUS } from "@/lib/design";
import { TiltCard } from "@/components/ui";
import {
  AuroraBackground, Btn, Field, LoadingState, PortalWordmark, Reveal, useAdminTheme,
} from "@/components/admin/ui";
import {
  Building2,
  Image as ImageIcon,
  CreditCard,
  Shield,
  LogIn,
  Users,
  UserPlus,
  UserCheck,
  TicketPercent,
  LayoutDashboard,
  LogOut,
} from "lucide-react-native";

const EMPTY_ADMIN_SELF: AdminSelf = { isAdmin: false, mustSetPassword: false, role: null };

// ── Admin-session cache (web only) ────────────────────────────────────────────
// When an admin navigates to another browser tab/window and returns, Supabase
// fires a token-refresh event that re-triggers the checkAccess effect. Without
// a cache this causes a full spinner + re-route to the dashboard, discarding
// any unsaved work. We persist the verified admin state in sessionStorage for
// ADMIN_CACHE_TTL_MS (30 min) so the layout can restore it instantly on the
// next mount/focus without hitting the server again.
const ADMIN_CACHE_KEY = "we_outside_admin_self_cache";
const ADMIN_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface AdminCacheEntry {
  userId: string;
  adminSelf: AdminSelf;
  cachedAt: number;
}

function readAdminCache(userId: string): AdminSelf | null {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(ADMIN_CACHE_KEY);
    if (!raw) return null;
    const entry: AdminCacheEntry = JSON.parse(raw);
    if (entry.userId !== userId) return null; // Different account — ignore.
    if (Date.now() - entry.cachedAt > ADMIN_CACHE_TTL_MS) {
      sessionStorage.removeItem(ADMIN_CACHE_KEY);
      return null; // Expired.
    }
    return entry.adminSelf;
  } catch {
    return null;
  }
}

function writeAdminCache(userId: string, adminSelf: AdminSelf) {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return;
  // Never cache the mid-setup state: it flips to false as soon as the invited
  // admin sets their password, and a stale `true` here bounces them straight
  // back to /set-admin-password for the rest of the TTL.
  if (adminSelf.mustSetPassword) return;
  try {
    const entry: AdminCacheEntry = { userId, adminSelf, cachedAt: Date.now() };
    sessionStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // sessionStorage not available — silently skip.
  }
}

function clearAdminCache() {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return;
  try { sessionStorage.removeItem(ADMIN_CACHE_KEY); } catch { /* ignore */ }
}

/** Frosted obsidian plate used by the auth cards; tilts subtly in 3D. */
function GlassCard({ children, glowColor }: { children: React.ReactNode; glowColor?: string }) {
  const admin = useAdminTheme();
  return (
    <TiltCard maxTilt={5} liftTo={1.015} passThroughTap>
      <View
        style={{
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: glowColor ? glowColor + "55" : admin.colors.borderStrong,
          overflow: "hidden",
          shadowColor: glowColor ?? "#000",
          shadowOffset: { width: 0, height: 16 },
          shadowOpacity: glowColor ? 0.25 : 0.5,
          shadowRadius: 28,
        }}
      >
        <BlurView intensity={40} tint="dark" style={{ backgroundColor: "rgba(20, 27, 23, 0.82)", padding: 24 }}>
          {children}
        </BlurView>
      </View>
    </TiltCard>
  );
}

export default function AdminLayout() {
  const admin = useAdminTheme();
  const { colors } = admin;
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user, authLoading, signInWithAdminPassword, signOut } = useAuth();
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [adminSelf, setAdminSelf] = useState<AdminSelf>(EMPTY_ADMIN_SELF);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Track the last verified user ID so token-refreshes for the same account
  // don't re-trigger a full server round-trip.
  const verifiedUserIdRef = useRef<string | null>(null);

  // On wide web viewports the tab bar docks as a left sidebar.
  const sidebar = Platform.OS === "web" && width >= 1024;

  useEffect(() => {
    let mounted = true;

    async function checkAccess() {
      if (!user) {
        if (mounted) {
          verifiedUserIdRef.current = null;
          clearAdminCache();
          setAdminSelf(EMPTY_ADMIN_SELF);
          setCheckingAdmin(false);
        }
        return;
      }

      // ── Grace-window fast-path ─────────────────────────────────────────────
      // If the user identity hasn't changed (e.g. a token refresh fired), check
      // sessionStorage first. If a recent, valid cache entry exists for this
      // user we can restore it instantly — no spinner, no server call, no
      // dashboard reset. This is what prevents the re-auth loop when the admin
      // briefly leaves the portal tab.
      if (user.id === verifiedUserIdRef.current) {
        // Same user — token refreshed, not a new sign-in. Skip re-check.
        return;
      }

      const cached = readAdminCache(user.id);
      if (cached) {
        // Different React mount cycle (e.g. hard reload) but cache is fresh.
        if (mounted) {
          verifiedUserIdRef.current = user.id;
          setAdminSelf(cached);
          setCheckingAdmin(false);
        }
        return;
      }

      // ── Full server check (cold load or expired cache) ─────────────────────
      setCheckingAdmin(true);
      const self = await getAdminSelf();
      if (mounted) {
        verifiedUserIdRef.current = user.id;
        writeAdminCache(user.id, self);
        setAdminSelf(self);
        setCheckingAdmin(false);
      }
    }

    checkAccess();

    return () => {
      mounted = false;
    };
  }, [user]);

  // Durable fallback: catches an invited admin who has an app_admins row but
  // never finished setting a password (e.g. closed the tab mid-setup),
  // regardless of how their current session was established.
  useEffect(() => {
    if (user && adminSelf.isAdmin && adminSelf.mustSetPassword) {
      router.replace("/set-admin-password" as any);
    }
  }, [user, adminSelf.isAdmin, adminSelf.mustSetPassword, router]);

  async function handleSignOut() {
    // Drop the cached admin verdict first — signOut nulls `user`, which makes
    // checkAccess clear it too, but an explicit clear means the 30-minute
    // sessionStorage entry can never outlive the session on a shared machine.
    clearAdminCache();
    verifiedUserIdRef.current = null;
    await signOut();
  }

  async function handleSignIn() {
    setFormError(null);
    setSigningIn(true);
    const result = await signInWithAdminPassword(identifier, password);
    setSigningIn(false);
    if (!result.ok) {
      setFormError(result.message);
    }
  }

  if (authLoading || checkingAdmin) {
    return <LoadingState label="Checking admin access…" />;
  }

  if (!user) {
    return (
      <AuroraBackground>
        <View style={{ width: "100%", maxWidth: 410 }}>
          <Reveal>
            <PortalWordmark />
          </Reveal>

          <Reveal index={1} style={{ marginTop: 30 }}>
            <GlassCard>
              <Text
                style={{
                  fontFamily: serif,
                  color: colors.textPrimary,
                  fontSize: 20,
                  fontWeight: "700",
                  marginBottom: 4,
                }}
              >
                Sign in
              </Text>
              <Text
                style={{
                  fontFamily: sans,
                  color: colors.textSecondary,
                  fontSize: 13,
                  lineHeight: 19,
                  marginBottom: 18,
                }}
              >
                Use your admin email or username and password.
              </Text>

              <Field
                label="Email or username"
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="you@weoutside.co.zw"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!signingIn}
                containerStyle={{ marginBottom: 14 }}
              />
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                secureTextEntry
                editable={!signingIn}
                onSubmitEditing={identifier && password ? handleSignIn : undefined}
                containerStyle={{ marginBottom: 16 }}
              />

              {formError && (
                <View
                  style={{
                    backgroundColor: admin.danger + "1E",
                    borderWidth: 1,
                    borderColor: admin.danger + "44",
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    marginBottom: 14,
                  }}
                >
                  <Text style={{ fontFamily: sans, color: admin.danger, fontSize: 13, fontWeight: "600", textAlign: "center" }}>
                    {formError}
                  </Text>
                </View>
              )}

              <Btn
                label="Sign in"
                onPress={handleSignIn}
                loading={signingIn}
                disabled={!identifier || !password}
                icon={<LogIn size={16} color={colors.background} />}
              />
            </GlassCard>
          </Reveal>

          <Reveal index={2}>
            <Text
              style={{
                fontFamily: sans,
                color: colors.textSemi,
                fontSize: 12,
                lineHeight: 18,
                textAlign: "center",
                marginTop: 18,
                paddingHorizontal: 12,
              }}
            >
              New admins are added by an existing admin from the Team tab — there's
              no self-service sign-up here.
            </Text>
          </Reveal>
        </View>
      </AuroraBackground>
    );
  }

  if (!adminSelf.isAdmin) {
    return (
      <AuroraBackground>
        <View style={{ width: "100%", maxWidth: 430 }}>
          <Reveal>
            <PortalWordmark />
          </Reveal>
          <Reveal index={1} style={{ marginTop: 30 }}>
            <GlassCard glowColor={admin.danger}>
              <View style={{ alignItems: "center" }}>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    backgroundColor: admin.danger + "1E",
                    borderWidth: 1,
                    borderColor: admin.danger + "44",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 14,
                  }}
                >
                  <Shield size={24} color={admin.danger} />
                </View>
                <Text
                  style={{
                    fontFamily: serif,
                    color: colors.textPrimary,
                    fontSize: 20,
                    fontWeight: "700",
                    marginBottom: 8,
                  }}
                >
                  Access denied
                </Text>
                <Text
                  style={{
                    fontFamily: sans,
                    color: colors.textSecondary,
                    fontSize: 13,
                    textAlign: "center",
                    lineHeight: 20,
                  }}
                >
                  {user.email ?? "This account"} is signed in, but it does not have an
                  admin role. Ask an existing admin to invite this account from the
                  Team tab, or add it directly in Supabase.
                </Text>
                {/* A signed-in non-admin who reached the portal is almost always a
                    venue owner following the link we gave them, not a stray. Send
                    them on rather than dead-ending — this reuses the admin check
                    that already ran (and its 30-min cache) instead of resolving
                    the role a second time up in the root layout. */}
                <Text
                  style={{
                    fontFamily: sans,
                    color: colors.textSecondary,
                    fontSize: 13,
                    textAlign: "center",
                    lineHeight: 20,
                    marginTop: 16,
                  }}
                >
                  Here to manage a venue?
                </Text>
                <Btn
                  label="Go to the venue portal"
                  onPress={() => router.replace("/venue" as any)}
                  style={{ marginTop: 10 }}
                />
              </View>
            </GlassCard>
          </Reveal>
        </View>
      </AuroraBackground>
    );
  }

  if (adminSelf.mustSetPassword) {
    // The redirect effect above sends this to /set-admin-password; render a
    // loader for the one frame before that navigation lands.
    return <LoadingState label="Opening password setup…" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: {
          backgroundColor: colors.background,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          ...(Platform.OS === "web" ? { boxShadow: "none" } : {}),
        },
        headerShadowVisible: false,
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { fontFamily: serif, fontWeight: "700", fontSize: 19 },
        // No headerLeft: every screen here is a top-level tab. Detail screens
        // (restaurant/[id]) hide this header and render their own <BackBtn />,
        // which navigates to its parent rather than through history.
        headerRight: () => (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginRight: 16 }}>
            {width >= 700 && user?.email ? (
              <Text style={{ fontFamily: sans, color: colors.textSemi, fontSize: 12 }} numberOfLines={1}>
                {user.email}
              </Text>
            ) : null}
            <TouchableOpacity
              onPress={handleSignOut}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 11,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceRaised,
              }}
            >
              <View style={{ pointerEvents: "none" }}><LogOut size={15} color={colors.textSecondary} /></View>
              <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12.5, fontWeight: "700" }}>
                Sign out
              </Text>
            </TouchableOpacity>
          </View>
        ),
        tabBarPosition: sidebar ? "left" : "bottom",
        tabBarVariant: sidebar ? "material" : "uikit",
        tabBarLabelPosition: sidebar ? "beside-icon" : undefined,
        tabBarStyle: {
          backgroundColor: sidebar ? "#0D1310" : colors.background,
          ...(sidebar
            ? {
                borderRightWidth: 1,
                borderRightColor: colors.border,
                minWidth: 224,
                paddingTop: 14,
              }
            : {
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingBottom: 5,
                paddingTop: 5,
              }),
        },
        tabBarActiveTintColor: admin.green,
        tabBarInactiveTintColor: colors.textSemi,
        tabBarLabelStyle: { fontFamily: sans, fontWeight: "700" },
        ...(sidebar
          ? {
              tabBarActiveBackgroundColor: admin.greenSoft,
              tabBarItemStyle: {
                borderRadius: 12,
                marginHorizontal: 10,
                marginVertical: 2,
              },
            }
          : {}),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="restaurants"
        options={{
          title: "Restaurants",
          tabBarIcon: ({ color, size }) => <Building2 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="users"
        options={{
          title: "Users",
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="payments"
        options={{
          title: "Payments",
          tabBarIcon: ({ color, size }) => <CreditCard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="photos"
        options={{
          title: "Photos",
          tabBarIcon: ({ color, size }) => <ImageIcon size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="promos"
        options={{
          title: "Promos",
          tabBarIcon: ({ color, size }) => <TicketPercent size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="owners"
        options={{
          title: "Claims",
          tabBarIcon: ({ color, size }) => <UserCheck size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="team"
        options={{
          title: "Team",
          tabBarIcon: ({ color, size }) => <UserPlus size={size} color={color} />,
        }}
      />
      {/* Detail screen — reached from Restaurants, renders its own header */}
      <Tabs.Screen
        name="restaurant/[id]"
        options={{
          href: null,
          tabBarStyle: { display: "none" },
          headerShown: false,
        }}
      />
    </Tabs>
  );
}
