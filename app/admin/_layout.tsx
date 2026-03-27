import { Tabs } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { ActivityIndicator, View, Text, Pressable } from "react-native";
import {
  LayoutDashboard,
  Store,
  MapPin,
  Menu as MenuIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { isCurrentUserAdmin } from "@/lib/admin";

export default function AdminLayout() {
  const { user, authLoading } = useAuth();
  const { colors } = useTheme();
  const [adminLoading, setAdminLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadAdminState = useCallback(async () => {
    if (!user) {
      setIsAdmin(false);
      setAdminLoading(false);
      return;
    }

    setAdminLoading(true);
    const next = await isCurrentUserAdmin().catch(() => false);
    setIsAdmin(next);
    setAdminLoading(false);
  }, [user]);

  useEffect(() => {
    loadAdminState().catch(() => {
      setIsAdmin(false);
      setAdminLoading(false);
    });
  }, [loadAdminState]);

  if (authLoading || adminLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.background,
          paddingHorizontal: 24,
        }}
      >
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.textPrimary,
            padding: 24,
            width: "100%",
          }}
        >
          <Text
            style={{
              color: colors.textPrimary,
              fontSize: 24,
              fontWeight: "800",
              marginBottom: 10,
            }}
          >
            Admin Only
          </Text>
          <Text style={{ color: colors.textSecondary, lineHeight: 22 }}>
            Your account does not have an admin role in the `app_admins` table
            yet.
          </Text>
          <Pressable
            onPress={() => loadAdminState().catch(() => {})}
            style={{
              marginTop: 18,
              borderWidth: 1,
              borderColor: colors.textPrimary,
              paddingVertical: 12,
              alignItems: "center",
            }}
          >
            <Text style={{ color: colors.textPrimary, fontWeight: "700" }}>
              REFRESH ACCESS
            </Text>
          </Pressable>
        </View>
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
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="venues"
        options={{
          title: "Venues",
          tabBarIcon: ({ color, size }) => <Store size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="locations"
        options={{
          title: "Locations",
          tabBarIcon: ({ color, size }) => <MapPin size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="menus"
        options={{
          title: "Menus",
          tabBarIcon: ({ color, size }) => (
            <MenuIcon size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
