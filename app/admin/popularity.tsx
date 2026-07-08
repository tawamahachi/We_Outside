import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronLeft, Flame } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useAdminTheme } from '@/components/admin/ui';
import { upsertPopularTime } from "@/lib/occupancy";
import { supabase } from "@/lib/supabase";
import { WebSafeSlider } from "@/components/WebSafeSlider";

type AdminLocation = {
  id: string;
  title: string | null;
  restaurantName: string;
};

const HOURS = Array.from({ length: 14 }, (_, index) => index + 9);
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function getCurrentDayOfWeek() {
  const day = new Date().getDay();
  return day === 0 ? 6 : day - 1;
}

export default function AdminPopularityScreen() {
  const router = useRouter();
  const { colors } = useAdminTheme();
  const [locations, setLocations] = useState<AdminLocation[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [selectedDay, setSelectedDay] = useState(getCurrentDayOfWeek());
  const [values, setValues] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const selectedLocation = useMemo(
    () =>
      locations.find((location) => location.id === selectedLocationId) ?? null,
    [locations, selectedLocationId],
  );

  useEffect(() => {
    let mounted = true;

    async function loadLocations() {
      setLoading(true);
      const [{ data: locationRows }, { data: restaurantRows }] =
        await Promise.all([
          supabase
            .from("locations")
            .select("id, title, restaurant_id")
            .order("title"),
          supabase.from("restaurants").select("id, name"),
        ]);

      if (!mounted) return;

      const restaurantNames = new Map(
        (restaurantRows ?? []).map((restaurant) => [
          restaurant.id,
          restaurant.name,
        ]),
      );

      const rows: AdminLocation[] = (locationRows ?? []).map((location) => ({
        id: location.id,
        title: location.title,
        restaurantName:
          restaurantNames.get(location.restaurant_id) ?? "Restaurant",
      }));

      setLocations(rows);
      setSelectedLocationId(rows[0]?.id ?? "");
      setLoading(false);
    }

    loadLocations();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadValues() {
      if (!selectedLocationId) return;
      const { data } = await supabase
        .from("popular_times")
        .select("hour, busyness_pct")
        .eq("location_id", selectedLocationId)
        .eq("day_of_week", selectedDay);

      if (!mounted) return;

      const nextValues: Record<number, number> = {};
      for (const hour of HOURS) nextValues[hour] = 0;
      for (const row of data ?? []) {
        nextValues[row.hour] = row.busyness_pct ?? 0;
      }
      setValues(nextValues);
    }

    loadValues();
    return () => {
      mounted = false;
    };
  }, [selectedDay, selectedLocationId]);

  async function handleSave() {
    if (!selectedLocationId) return;
    setSaving(true);
    try {
      await Promise.all(
        HOURS.map((hour) =>
          upsertPopularTime({
            locationId: selectedLocationId,
            dayOfWeek: selectedDay,
            hour,
            busynessPct: values[hour] ?? 0,
          }),
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={colors.textPrimary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          marginBottom: 20,
          marginTop: 6,
        }}
      >
        <TouchableOpacity
          onPress={() => router.canGoBack() ? router.back() : router.push('/admin' as any)}
          style={{
            marginRight: 12,
            padding: 10,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: colors.textPrimary,
              fontSize: 24,
              fontWeight: "800",
            }}
          >
            Popularity Signals
          </Text>
          <Text style={{ color: colors.textSecondary, marginTop: 4 }}>
            Update the live busyness schedule used in discovery and restaurant
            pages.
          </Text>
        </View>
      </View>

      <View
        style={{
          borderWidth: 1,
          borderColor: colors.border,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <Text
          style={{
            color: colors.textSecondary,
            marginBottom: 10,
            fontWeight: "600",
          }}
        >
          Location
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {locations.map((location) => (
            <TouchableOpacity
              key={location.id}
              onPress={() => setSelectedLocationId(location.id)}
              style={{
                marginRight: 8,
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor:
                  selectedLocationId === location.id
                    ? colors.textPrimary
                    : colors.background,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              <Text
                style={{
                  color:
                    selectedLocationId === location.id
                      ? colors.background
                      : colors.textPrimary,
                  fontWeight: "700",
                }}
              >
                {location.restaurantName}
                {location.title ? ` - ${location.title}` : ""}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View
        style={{
          borderWidth: 1,
          borderColor: colors.border,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <Text
          style={{
            color: colors.textSecondary,
            marginBottom: 10,
            fontWeight: "600",
          }}
        >
          Day
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DAY_LABELS.map((label, index) => (
            <TouchableOpacity
              key={label}
              onPress={() => setSelectedDay(index)}
              style={{
                borderWidth: 1,
                borderColor: colors.textPrimary,
                backgroundColor:
                  selectedDay === index
                    ? colors.textPrimary
                    : colors.background,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              <Text
                style={{
                  color:
                    selectedDay === index
                      ? colors.background
                      : colors.textPrimary,
                  fontWeight: "700",
                }}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={{ borderWidth: 1, borderColor: colors.border, padding: 16 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginBottom: 12,
          }}
        >
          <Flame size={16} color={colors.textPrimary} />
          <Text
            style={{
              color: colors.textPrimary,
              fontSize: 18,
              fontWeight: "700",
            }}
          >
            {selectedLocation?.restaurantName}
            {selectedLocation?.title ? ` - ${selectedLocation.title}` : ""}
          </Text>
        </View>

        {HOURS.map((hour) => (
          <View key={hour} style={{ marginBottom: 16 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <Text style={{ color: colors.textSecondary, fontWeight: "600" }}>
                {hour}:00 - {hour + 1}:00
              </Text>
              <Text style={{ color: colors.textPrimary, fontWeight: "700" }}>
                {values[hour] ?? 0}%
              </Text>
            </View>
            <WebSafeSlider
              minimumValue={0}
              maximumValue={100}
              step={5}
              value={values[hour] ?? 0}
              onValueChange={(value) =>
                setValues((prev) => ({ ...prev, [hour]: Math.round(value) }))
              }
              minimumTrackTintColor={colors.textPrimary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.textPrimary}
              style={{ width: "100%", height: 32 }}
            />
          </View>
        ))}

        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          style={{
            marginTop: 8,
            borderWidth: 1,
            borderColor: colors.textPrimary,
            backgroundColor: colors.textPrimary,
            paddingVertical: 14,
            alignItems: "center",
          }}
        >
          {saving ? (
            <ActivityIndicator color={colors.background} />
          ) : (
            <Text
              style={{
                color: colors.background,
                fontWeight: "800",
                letterSpacing: 1,
              }}
            >
              SAVE LIVE PULSE
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
