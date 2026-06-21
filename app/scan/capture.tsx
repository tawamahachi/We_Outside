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
import { OffsetShadowCard, ScanlineOverlay } from "@/components/ui";
import { mono, TRACK, DEPTH } from "@/lib/design";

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
      <View style={{ paddingHorizontal: 20, paddingTop: 56, paddingBottom: 8, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pressable
          onPress={() => router.back()}
          style={{ width: 40, height: 40, borderWidth: 1.5, borderColor: colors.textPrimary, borderRadius: 4, alignItems: "center", justifyContent: "center" }}
        >
          <ArrowLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <View>
          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.accent, letterSpacing: TRACK.wide, textTransform: "uppercase", marginBottom: 3 }}>
            // scan menu
          </Text>
          <Text style={{ fontFamily: mono, fontSize: 20, fontWeight: "900", color: colors.textPrimary, textTransform: "uppercase", letterSpacing: TRACK.tight }}>
            SCAN MENU
          </Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 18, marginTop: 16 }}>
        {/* Preview */}
        <View style={{ height: 320, borderRadius: 10, borderWidth: 1.5, borderColor: colors.textPrimary, backgroundColor: colors.surface, overflow: "hidden" }}>
          {image ? (
            <>
              <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
              <ScanlineOverlay opacity={0.05} />
            </>
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 }}>
              <View style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 1.5, borderColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
                <Camera size={36} color={colors.accent} />
              </View>
              <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, textAlign: "center", lineHeight: 18 }}>
                Take a photo of a menu or upload one from your gallery to extract items instantly.
              </Text>
            </View>
          )}
        </View>

        {/* Action Buttons */}
        <View style={{ flexDirection: "row", gap: 12 }}>
          {[
            { label: "CAMERA", icon: Camera, onPress: takePhoto },
            { label: "GALLERY", icon: Upload, onPress: pickImage },
          ].map(({ label, icon: Icon, onPress }) => (
            <View key={label} style={{ flex: 1 }}>
              <OffsetShadowCard depth={DEPTH.sm} fill={colors.surface} onPress={onPress} contentStyle={{ paddingVertical: 16, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 }}>
                <Icon size={18} color={colors.accent} />
                <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: "900", color: colors.textPrimary, letterSpacing: 1 }}>{label}</Text>
              </OffsetShadowCard>
            </View>
          ))}
        </View>

        {/* Analyze Button */}
        {image && (
          <OffsetShadowCard
            depth={DEPTH.md}
            fill={colors.textPrimary}
            shadowColor={colors.accent}
            onPress={analyzing ? () => {} : analyzeMenu}
            contentStyle={{ paddingVertical: 16, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 10, opacity: analyzing ? 0.6 : 1 }}
          >
            {analyzing ? <ActivityIndicator color={colors.background} /> : <Zap size={20} color={colors.background} />}
            <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: "900", color: colors.background, textTransform: "uppercase", letterSpacing: TRACK.label }}>
              {analyzing ? "Analyzing..." : "Analyze Menu"}
            </Text>
          </OffsetShadowCard>
        )}
      </View>
    </ScrollView>
  );
}
