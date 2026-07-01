import { Tabs, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { getAdminSelf, type AdminSelf } from "@/lib/admin";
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

export default function AdminLayout() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user, authLoading, signInWithAdminPassword } = useAuth();
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [adminSelf, setAdminSelf] = useState<AdminSelf>(EMPTY_ADMIN_SELF);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <ActivityIndicator size="large" color={colors.accent} />
        <Text
          style={{
            color: colors.textSecondary,
            marginTop: 14,
            fontSize: 14,
            fontWeight: "600",
          }}
        >
          Checking admin access...
        </Text>
      </View>
    );
  }

  if (!user) {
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
        <View
          style={{
            width: 64,
            height: 64,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 18,
          }}
        >
          <Shield size={28} color={colors.textPrimary} />
        </View>
        <Text
          style={{
            color: colors.textPrimary,
            fontSize: 24,
            fontWeight: "800",
            marginBottom: 8,
          }}
        >
          Admin Sign-In Required
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: 14,
            textAlign: "center",
            lineHeight: 22,
            marginBottom: 20,
            maxWidth: 420,
          }}
        >
          Sign in with your admin email or username and password. New admins are
          added by an existing admin from the Team tab — there's no self-service
          sign-up here.
        </Text>

        <View style={{ width: "100%", maxWidth: 320, gap: 10 }}>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="Email or username"
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!signingIn}
            style={{
              borderWidth: 1,
              borderColor: colors.border,
              color: colors.textPrimary,
              paddingHorizontal: 14,
              paddingVertical: 12,
              fontSize: 14,
            }}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={colors.textSecondary}
            secureTextEntry
            editable={!signingIn}
            style={{
              borderWidth: 1,
              borderColor: colors.border,
              color: colors.textPrimary,
              paddingHorizontal: 14,
              paddingVertical: 12,
              fontSize: 14,
            }}
          />

          {formError && (
            <Text style={{ color: "#ef4444", fontSize: 13, textAlign: "center" }}>
              {formError}
            </Text>
          )}

          <Pressable
            onPress={handleSignIn}
            disabled={signingIn || !identifier || !password}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              backgroundColor: colors.textPrimary,
              paddingHorizontal: 20,
              paddingVertical: 12,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              opacity: signingIn || !identifier || !password ? 0.6 : 1,
              marginTop: 4,
            }}
          >
            {signingIn ? (
              <ActivityIndicator size="small" color={colors.background} />
            ) : (
              <>
                <LogIn size={16} color={colors.background} />
                <Text
                  style={{
                    color: colors.background,
                    fontSize: 13,
                    fontWeight: "800",
                    letterSpacing: 1,
                  }}
                >
                  SIGN IN
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  if (!adminSelf.isAdmin) {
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
        <View
          style={{
            width: 64,
            height: 64,
            borderWidth: 1,
            borderColor: "#ef4444",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 18,
          }}
        >
          <Shield size={28} color="#ef4444" />
        </View>
        <Text
          style={{
            color: colors.textPrimary,
            fontSize: 24,
            fontWeight: "800",
            marginBottom: 8,
          }}
        >
          Admin Access Denied
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: 14,
            textAlign: "center",
            lineHeight: 22,
            maxWidth: 460,
          }}
        >
          {user.email ?? "This account"} is signed in, but it does not have an
          admin role in `app_admins`. Ask an existing admin to invite this
          account from the Team tab, or add it directly in Supabase.
        </Text>
      </View>
    );
  }

  if (adminSelf.mustSetPassword) {
    // The redirect effect above sends this to /set-admin-password; render a
    // spinner for the one frame before that navigation lands.
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: {
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { fontWeight: "700" },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingBottom: 5,
          paddingTop: 5,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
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
