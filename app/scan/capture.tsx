import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Camera, Upload, Zap } from "lucide-react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/context/ThemeContext";
import { SoftCard } from "@/components/ui";
import { serif, sans, RADIUS, SOFT_SHADOW, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";

export interface ScannedItem {
  name: string;
  price: number;
  category: string;
}

export default function ScanCaptureScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [image, setImage] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled) {
      setImage(result.assets[0].uri);
      setImageBase64(result.assets[0].base64 ?? null);
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", "Camera access is required to scan menus.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled) {
      setImage(result.assets[0].uri);
      setImageBase64(result.assets[0].base64 ?? null);
    }
  };

  const analyzeMenu = async () => {
    if (!image || !imageBase64) return;
    setAnalyzing(true);
    try {
      const { data, error } = await supabase.functions.invoke("curate-vibe", {
        body: { action: "analyzeMenuImage", imageBase64, mimeType: "image/jpeg" },
      });
      if (error || data?.error) {
        throw new Error(error?.message ?? data?.error ?? "Menu analysis failed");
      }
      const parsed = data?.data ?? {};
      router.push({
        pathname: "/scan",
        params: {
          restaurant: parsed.restaurant ?? "Unknown Menu",
          items: JSON.stringify(parsed.items ?? []),
        },
      });
    } catch (err: any) {
      console.error("[scan] OCR error:", err);
      Alert.alert("Analysis Failed", "Could not extract menu items. Try a clearer photo.");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 8, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pressable
          onPress={() => { tapHaptic().catch(() => {}); router.back(); }}
          style={{
            width: 36,
            height: 36,
            borderRadius: RADIUS.soft,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surface,
            ...SOFT_SHADOW_SM,
          }}
        >
          <ArrowLeft size={16} color={colors.textPrimary} />
        </Pressable>
        <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary }}>
          Scan a menu
        </Text>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 16, marginTop: 16 }}>
        {/* Preview */}
        <View
          style={{
            height: 320,
            borderRadius: RADIUS.xl,
            backgroundColor: colors.surface,
            overflow: "hidden",
            ...SOFT_SHADOW,
          }}
        >
          {image ? (
            <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 }}>
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: `${colors.accent}14`,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Camera size={30} color={colors.accent} />
              </View>
              <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 }}>
                Take a photo of a menu or upload one from your gallery to extract items instantly.
              </Text>
            </View>
          )}
        </View>

        {/* Action Buttons */}
        <View style={{ flexDirection: "row", gap: 12 }}>
          {[
            { label: "Camera", icon: Camera, onPress: takePhoto },
            { label: "Gallery", icon: Upload, onPress: pickImage },
          ].map(({ label, icon: Icon, onPress }) => (
            <View key={label} style={{ flex: 1 }}>
              <SoftCard
                onPress={onPress}
                contentStyle={{
                  paddingVertical: 15,
                  alignItems: "center",
                  flexDirection: "row",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <Icon size={16} color={colors.accent} />
                <Text style={{ fontFamily: sans, fontSize: 13, fontWeight: "700", color: colors.textPrimary }}>
                  {label}
                </Text>
              </SoftCard>
            </View>
          ))}
        </View>

        {/* Analyze Button */}
        {image && (
          <Pressable
            onPress={analyzing ? undefined : () => { tapHaptic().catch(() => {}); analyzeMenu(); }}
            style={({ pressed }) => ({
              borderRadius: RADIUS.xl,
              backgroundColor: colors.accent,
              paddingVertical: 15,
              alignItems: "center",
              flexDirection: "row",
              justifyContent: "center",
              gap: 10,
              opacity: analyzing ? 0.6 : pressed ? 0.85 : 1,
              ...SOFT_SHADOW_SM,
              shadowColor: colors.accent,
              shadowOpacity: 0.35,
            })}
          >
            {analyzing ? <ActivityIndicator color="#FFFFFF" /> : <Zap size={18} color="#FFFFFF" />}
            <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
              {analyzing ? "Analyzing…" : "Analyze menu"}
            </Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}
