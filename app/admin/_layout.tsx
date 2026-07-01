import { Tabs, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Text, View, useWindowDimensions } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { getAdminSelf, type AdminSelf } from "@/lib/admin";
import { serif, sans } from "@/lib/design";
import { AdminCard, Btn, Field, useAdminTheme } from "@/components/admin/ui";
import {
  Building2,
  Image as ImageIcon,
  CreditCard,
  Shield,
  LogIn,
  Users,
  UserPlus,
  LayoutDashboard,
} from "lucide-react-native";

const EMPTY_ADMIN_SELF: AdminSelf = { isAdmin: false, mustSetPassword: false, role: null };

/** Serif "We Outside" wordmark + green OPERATOR PORTAL kicker. */
function PortalWordmark() {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  return (
    <View style={{ alignItems: "center" }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 18,
          backgroundColor: admin.green,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 14,
        }}
      >
        <Text style={{ fontFamily: serif, color: "#F4F1EA", fontSize: 24, fontWeight: "700" }}>wo</Text>
      </View>
      <Text
        style={{
          fontFamily: serif,
          color: colors.textPrimary,
          fontSize: 30,
          fontWeight: "700",
          letterSpacing: -0.5,
        }}
      >
        We Outside
      </Text>
      <Text
        style={{
          fontFamily: sans,
          color: admin.green,
          fontSize: 11,
          fontWeight: "800",
          letterSpacing: 3,
          marginTop: 6,
        }}
      >
        OPERATOR PORTAL
      </Text>
    </View>
  );
}

/** Full-screen cream scaffold used by every pre-auth state. */
function PortalScaffold({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      {children}
    </View>
  );
}

export default function AdminLayout() {
  const { colors } = useTheme();
  const admin = useAdminTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { user, authLoading, signInWithAdminPassword } = useAuth();
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [adminSelf, setAdminSelf] = useState<AdminSelf>(EMPTY_ADMIN_SELF);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // On wide web viewports the tab bar docks as a left sidebar.
  const sidebar = Platform.OS === "web" && width >= 1024;

  useEffect(() => {
    let mounted = true;

    async function checkAccess() {
      if (!user) {
        if (mounted) {
          setAdminSelf(EMPTY_ADMIN_SELF);
          setCheckingAdmin(false);
        }
        return;
      }

      setCheckingAdmin(true);
      const self = await getAdminSelf();
      if (mounted) {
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
    return (
      <PortalScaffold>
        <ActivityIndicator size="large" color={admin.green} />
        <Text
          style={{
            fontFamily: sans,
            color: colors.textSecondary,
            marginTop: 14,
            fontSize: 14,
            fontWeight: "600",
          }}
        >
          Checking admin access…
        </Text>
      </PortalScaffold>
    );
  }

  if (!user) {
    return (
      <PortalScaffold>
        <View style={{ width: "100%", maxWidth: 400 }}>
          <PortalWordmark />

          <AdminCard style={{ marginTop: 28, padding: 24 }}>
            <Text
              style={{
                fontFamily: serif,
                color: colors.textPrimary,
                fontSize: 19,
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
                  backgroundColor: admin.danger + "16",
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
              icon={<LogIn size={16} color="#FBFAF5" />}
            />
          </AdminCard>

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
        </View>
      </PortalScaffold>
    );
  }

  if (!adminSelf.isAdmin) {
    return (
      <PortalScaffold>
        <View style={{ width: "100%", maxWidth: 420 }}>
          <PortalWordmark />
          <AdminCard style={{ marginTop: 28, padding: 24, alignItems: "center" }} stripe={admin.danger}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: admin.danger + "16",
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
          </AdminCard>
        </View>
      </PortalScaffold>
    );
  }

  if (adminSelf.mustSetPassword) {
    // The redirect effect above sends this to /set-admin-password; render a
    // spinner for the one frame before that navigation lands.
    return (
      <PortalScaffold>
        <ActivityIndicator size="large" color={admin.green} />
      </PortalScaffold>
    );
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
        tabBarPosition: sidebar ? "left" : "bottom",
        tabBarVariant: sidebar ? "material" : "uikit",
        tabBarLabelPosition: sidebar ? "beside-icon" : undefined,
        tabBarStyle: {
          backgroundColor: colors.background,
          ...(sidebar
            ? {
                borderRightWidth: 1,
                borderRightColor: colors.border,
                minWidth: 220,
                paddingTop: 12,
              }
            : {
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingBottom: 5,
                paddingTop: 5,
              }),
        },
        tabBarActiveTintColor: admin.green,
        tabBarInactiveTintColor: colors.textSecondary,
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
        name="team"
        options={{
          title: "Team",
          tabBarIcon: ({ color, size }) => <UserPlus size={size} color={color} />,
        }}
      />
      {/* Hidden routes — accessible via navigation, not tab bar */}
      <Tabs.Screen name="venues"     options={{ href: null }} />
      <Tabs.Screen name="locations"  options={{ href: null }} />
      <Tabs.Screen name="menus"      options={{ href: null }} />
      <Tabs.Screen name="popularity" options={{ href: null }} />
      <Tabs.Screen name="add-venue-wizard" options={{ href: null }} />
      <Tabs.Screen
        name="restaurant/[id]"
        options={{
          href: null,
          tabBarStyle: { display: "none" },
          headerTitle: "Restaurant",
        }}
      />
    </Tabs>
  );
}
