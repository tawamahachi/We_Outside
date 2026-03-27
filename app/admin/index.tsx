import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import { useRouter } from "expo-router";
import {
  Store,
  MapPin,
  Menu as MenuIcon,
  ChevronRight,
  Flame,
  Image as ImageIcon,
} from "lucide-react-native";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export default function AdminDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="px-6 pt-8 pb-6">
        <Text
          style={{
            color: colors.textPrimary,
            fontSize: 32,
            fontWeight: "800",
            marginBottom: 8,
          }}
        >
          Overview
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          Welcome back{user?.email ? `, ${user.email}` : ""}
        </Text>
      </View>

      <View className="px-4 flex-col gap-y-4">
        {/* Venues Card */}
        <TouchableOpacity
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-6 flex-row items-center justify-between"
          onPress={() => router.push("/admin/venues")}
        >
          <View className="flex-row items-center flex-1">
            <View
              style={{ backgroundColor: colors.primary + "20" }}
              className="p-4 rounded-xl mr-4"
            >
              <Store size={28} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text
                style={{
                  color: colors.textPrimary,
                  fontSize: 20,
                  fontWeight: "700",
                  marginBottom: 4,
                }}
              >
                Venues
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Manage restaurants and brands
              </Text>
            </View>
          </View>
          <ChevronRight size={24} color={colors.textSecondary} />
        </TouchableOpacity>

        {/* Locations Card */}
        <TouchableOpacity
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-6 flex-row items-center justify-between"
          onPress={() => router.push("/admin/locations")}
        >
          <View className="flex-row items-center flex-1">
            <View
              style={{ backgroundColor: colors.accent + "20" }}
              className="p-4 rounded-xl mr-4"
            >
              <MapPin size={28} color={colors.accent} />
            </View>
            <View className="flex-1">
              <Text
                style={{
                  color: colors.textPrimary,
                  fontSize: 20,
                  fontWeight: "700",
                  marginBottom: 4,
                }}
              >
                Locations
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Manage physical branches
              </Text>
            </View>
          </View>
          <ChevronRight size={24} color={colors.textSecondary} />
        </TouchableOpacity>

        {/* Menus Card */}
        <TouchableOpacity
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-6 flex-row items-center justify-between"
          onPress={() => router.push("/admin/menus")}
        >
          <View className="flex-row items-center flex-1">
            <View
              style={{ backgroundColor: colors.primary + "20" }}
              className="p-4 rounded-xl mr-4"
            >
              <MenuIcon size={28} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text
                style={{
                  color: colors.textPrimary,
                  fontSize: 20,
                  fontWeight: "700",
                  marginBottom: 4,
                }}
              >
                Menu Items
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Customize dishes and prices
              </Text>
            </View>
          </View>
          <ChevronRight size={24} color={colors.textSecondary} />
        </TouchableOpacity>

        {/* Popularity Card */}
        <TouchableOpacity
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-6 flex-row items-center justify-between"
          onPress={() => router.push("/admin/popularity" as any)}
        >
          <View className="flex-row items-center flex-1">
            <View
              style={{ backgroundColor: colors.accent + "20" }}
              className="p-4 rounded-xl mr-4"
            >
              <Flame size={28} color={colors.accent} />
            </View>
            <View className="flex-1">
              <Text
                style={{
                  color: colors.textPrimary,
                  fontSize: 20,
                  fontWeight: "700",
                  marginBottom: 4,
                }}
              >
                Popularity
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Self-report live busy signals
              </Text>
            </View>
          </View>
          <ChevronRight size={24} color={colors.textSecondary} />
        </TouchableOpacity>

        {/* Photo Moderation Card */}
        <TouchableOpacity
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-6 flex-row items-center justify-between"
          onPress={() => router.push("/admin/photos" as any)}
        >
          <View className="flex-row items-center flex-1">
            <View
              style={{ backgroundColor: colors.primary + "20" }}
              className="p-4 rounded-xl mr-4"
            >
              <ImageIcon size={28} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text
                style={{
                  color: colors.textPrimary,
                  fontSize: 20,
                  fontWeight: "700",
                  marginBottom: 4,
                }}
              >
                Photo Queue
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                Approve or reject user uploads
              </Text>
            </View>
          </View>
          <ChevronRight size={24} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
