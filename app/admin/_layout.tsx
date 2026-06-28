import { Tabs } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { ensureCurrentUserAdmin } from "@/lib/admin";
import {
  Building2,
  Image as ImageIcon,
  CreditCard,
  Shield,
  LogIn,
  Users,
  LayoutDashboard,
} from "lucide-react-native";

export default function AdminLayout() {
  const { colors } = useTheme();
  const { user, authLoading, signInWithGoogle } = useAuth();
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function checkAccess() {
      if (!user) {
        if (mounted) {
          setIsAdmin(false);
          setCheckingAdmin(false);
        }
        return;
      }

      setCheckingAdmin(true);
      const allowed = await ensureCurrentUserAdmin();
      if (mounted) {
        setIsAdmin(allowed);
        setCheckingAdmin(false);
      }
    }

    checkAccess();

    return () => {
      mounted = false;
    };
  }, [user]);

  /* --- AUTH CHECKS COMMENTED OUT FOR NOW ---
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
          Sign in with the account that should manage venues, locations, menus,
          and payments. The first signed-in user will be bootstrapped as admin
          automatically.
        </Text>
        <Pressable
          onPress={signInWithGoogle}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            backgroundColor: colors.textPrimary,
            paddingHorizontal: 20,
            paddingVertical: 12,
            borderWidth: 1,
            borderColor: colors.textPrimary,
          }}
        >
          <LogIn size={16} color={colors.background} />
          <Text
            style={{
              color: colors.background,
              fontSize: 13,
              fontWeight: "800",
              letterSpacing: 1,
            }}
          >
            SIGN IN WITH GOOGLE
          </Text>
        </Pressable>
      </View>
    );
  }

  if (!isAdmin) {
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
          admin role in `app_admins`. Sign in with the bootstrap account or add
          this user to `public.app_admins`.
        </Text>
      </View>
    );
  }
  --- END AUTH CHECKS COMMENTED OUT --- */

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
