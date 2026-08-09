import { Tabs, useRouter, useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Text, View, TouchableOpacity, useWindowDimensions } from "react-native";
import { BlurView } from "expo-blur";
import { useAuth } from "@/context/AuthContext";
import { AdminRoleContext, getAdminRole, type AdminRole } from "@/lib/admin";
import {
  canOpenAdminTab,
  isCompleteOtp,
  isValidEmail,
  normalizeEmail,
  normalizeOtp,
} from "@/lib/auth-validation";
import { serif, sans, RADIUS } from "@/lib/design";
import { TiltCard } from "@/components/ui";
import {
  AuroraBackground, Badge, Btn, Field, LoadingState, PortalWordmark, Reveal, useAdminTheme,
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
  Handshake,
  TicketPercent,
  LayoutDashboard,
  LogOut,
} from "lucide-react-native";

// ── Admin-session cache (web only) ────────────────────────────────────────────
// When an admin navigates to another browser tab/window and returns, Supabase
// fires a token-refresh event that re-triggers the checkAccess effect. Without
// a cache this causes a full spinner + re-route to the dashboard, discarding
// any unsaved work. We persist the verified admin state in sessionStorage for
// ADMIN_CACHE_TTL_MS (30 min) so the layout can restore it instantly on the
// next mount/focus without hitting the server again.
const ADMIN_CACHE_KEY = "we_outside_admin_self_cache";
const ADMIN_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const RESEND_COOLDOWN = 60;

// `null` = resolved, not an admin. `undefined` = not resolved yet.
type CachedRole = AdminRole | null;

interface AdminCacheEntry {
  userId: string;
  role: CachedRole;
  cachedAt: number;
}

function readAdminCache(userId: string): CachedRole | undefined {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(ADMIN_CACHE_KEY);
    if (!raw) return undefined;
    const entry: AdminCacheEntry = JSON.parse(raw);
    if (entry.userId !== userId) return undefined; // Different account — ignore.
    if (Date.now() - entry.cachedAt > ADMIN_CACHE_TTL_MS) {
      sessionStorage.removeItem(ADMIN_CACHE_KEY);
      return undefined; // Expired.
    }
    return entry.role;
  } catch {
    return undefined;
  }
}

function writeAdminCache(userId: string, role: CachedRole) {
  if (Platform.OS !== "web" || typeof sessionStorage === "undefined") return;
  try {
    const entry: AdminCacheEntry = { userId, role, cachedAt: Date.now() };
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
  const { user, authLoading, signInWithEmailOtp, verifyEmailOtp, signOut } = useAuth();
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [role, setRole] = useState<CachedRole>(null);
  const segments = useSegments();

  // Email-OTP sign-in — the same two steps the app uses, in portal skin.
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [resendIn, setResendIn] = useState(0);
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
          setRole(null);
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
      if (cached !== undefined) {
        // Different React mount cycle (e.g. hard reload) but cache is fresh.
        if (mounted) {
          verifiedUserIdRef.current = user.id;
          setRole(cached);
          setCheckingAdmin(false);
        }
        return;
      }

      // ── Full server check (cold load or expired cache) ─────────────────────
      setCheckingAdmin(true);
      const resolved = await getAdminRole();
      if (mounted) {
        verifiedUserIdRef.current = user.id;
        writeAdminCache(user.id, resolved);
        setRole(resolved);
        setCheckingAdmin(false);
      }
    }

    checkAccess();

    return () => {
      mounted = false;
    };
  }, [user]);

  // Editor typed (or bookmarked) an admin-only URL — the tab isn't rendered for
  // them, so there's nothing to go "back" to. Send them to the dashboard. The
  // server refuses those surfaces regardless (migration 20260805010000); this
  // just avoids a screen full of permission errors.
  useEffect(() => {
    if (role !== "editor") return;
    if (!canOpenAdminTab(role, (segments as string[])[1])) {
      router.replace("/admin" as any);
    }
  }, [role, segments, router]);

  // Resend cooldown, only while the code step is up.
  useEffect(() => {
    if (step !== "code" || resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, resendIn]);

  async function handleSignOut() {
    // Drop the cached admin verdict first — signOut nulls `user`, which makes
    // checkAccess clear it too, but an explicit clear means the 30-minute
    // sessionStorage entry can never outlive the session on a shared machine.
    clearAdminCache();
    verifiedUserIdRef.current = null;
    await signOut();
  }

  async function handleSendCode() {
    if (signingIn) return;
    setFormError(null);
    const normalized = normalizeEmail(email);
    if (!isValidEmail(normalized)) {
      setFormError("Enter a valid email address.");
      return;
    }
    setSigningIn(true);
    const result = await signInWithEmailOtp(normalized);
    setSigningIn(false);
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    setEmail(normalized);
    setCode("");
    setResendIn(RESEND_COOLDOWN);
    setStep("code");
  }

  async function handleVerify() {
    if (signingIn) return;
    setFormError(null);
    if (!isCompleteOtp(code)) {
      setFormError("Enter the 6-digit code.");
      return;
    }
    setSigningIn(true);
    const result = await verifyEmailOtp(email, normalizeOtp(code));
    setSigningIn(false);
    // Success flows through onAuthStateChange → checkAccess.
    if (!result.ok) setFormError(result.message);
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
                {step === "email" ? "Sign in" : "Check your email"}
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
                {step === "email"
                  ? "Enter your admin email and we'll send you a 6-digit code."
                  : `We sent a 6-digit code to ${email}.`}
              </Text>

              {step === "email" ? (
                <Field
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@weoutside.co.zw"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  returnKeyType="go"
                  editable={!signingIn}
                  onSubmitEditing={handleSendCode}
                  containerStyle={{ marginBottom: 16 }}
                />
              ) : (
                <Field
                  label="6-digit code"
                  value={code}
                  onChangeText={(t) => setCode(normalizeOtp(t))}
                  placeholder="••••••"
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={6}
                  autoFocus
                  editable={!signingIn}
                  onSubmitEditing={handleVerify}
                  style={{ fontSize: 22, letterSpacing: 8, textAlign: "center" }}
                  containerStyle={{ marginBottom: 16 }}
                />
              )}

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

              {step === "email" ? (
                <Btn
                  label="Send code"
                  onPress={handleSendCode}
                  loading={signingIn}
                  disabled={!email}
                  icon={<LogIn size={16} color={colors.background} />}
                />
              ) : (
                <>
                  <Btn
                    label="Verify & continue"
                    onPress={handleVerify}
                    loading={signingIn}
                    disabled={!code}
                    icon={<LogIn size={16} color={colors.background} />}
                  />
                  <Btn
                    label={resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
                    kind="ghost"
                    onPress={handleSendCode}
                    disabled={resendIn > 0 || signingIn}
                    style={{ marginTop: 10 }}
                  />
                  <Btn
                    label="← Use a different email"
                    kind="ghost"
                    onPress={() => {
                      setStep("email");
                      setFormError(null);
                    }}
                    style={{ marginTop: 10 }}
                  />
                </>
              )}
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
              Same sign-in as the app. Admin access itself is granted by an existing
              admin from the Team tab — signing in here doesn't grant it.
            </Text>
          </Reveal>
        </View>
      </AuroraBackground>
    );
  }

  if (!role) {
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

  // `href: null` removes a tab from the bar entirely; `undefined` leaves it at
  // its default. Editors get the content tabs only.
  const adminOnly = role === "admin" ? undefined : null;

  return (
    <AdminRoleContext.Provider value={role}>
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
            <Badge label={role} tone={role === "admin" ? "green" : "info"} />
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
        name="partners"
        options={{
          href: adminOnly,
          title: "Partners",
          tabBarIcon: ({ color, size }) => <Handshake size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="users"
        options={{
          href: adminOnly,
          title: "Users",
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
      {/* ponytail: hidden from nav (href: null) — routes still work if linked directly.
          Restore by swapping href back to `adminOnly` / removing it. */}
      <Tabs.Screen
        name="payments"
        options={{
          href: null,
          title: "Payments",
          tabBarIcon: ({ color, size }) => <CreditCard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="photos"
        options={{
          href: null,
          title: "Photos",
          tabBarIcon: ({ color, size }) => <ImageIcon size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="promos"
        options={{
          href: null,
          title: "Promos",
          tabBarIcon: ({ color, size }) => <TicketPercent size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="owners"
        options={{
          href: null,
          title: "Claims",
          tabBarIcon: ({ color, size }) => <UserCheck size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="team"
        options={{
          href: adminOnly,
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
    </AdminRoleContext.Provider>
  );
}
