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

export interface ScannedItem {
  name: string;
  price: number;
  category: string;
}

export default function ScanCaptureScreen() {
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
      Alert.alert(
        "Permission needed",
        "Camera access is required to scan menus.",
      );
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
        body: {
          action: "analyzeMenuImage",
          imageBase64,
          mimeType: "image/jpeg",
        },
      });

      if (error || data?.error) {
        throw new Error(
          error?.message ?? data?.error ?? "Menu analysis failed",
        );
      }

      const parsed = data?.data ?? {};

      // Navigate to results screen with the extracted data
      router.push({
        pathname: "/scan",
        params: {
          restaurant: parsed.restaurant ?? "Unknown Menu",
          items: JSON.stringify(parsed.items ?? []),
        },
      });
    } catch (err: any) {
      console.error("[scan] OCR error:", err);
      Alert.alert(
        "Analysis Failed",
        "Could not extract menu items. Try a clearer photo.",
      );
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-background-dark"
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      {/* Header */}
      <View className="px-5 pt-14 pb-4 flex-row items-center gap-3">
        <Pressable
          onPress={() => router.back()}
          className="bg-surface-dark rounded-full p-2"
        >
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <Text className="text-xl font-bold text-white flex-1">Scan Menu</Text>
      </View>

      <View className="px-5 gap-5">
        {/* Preview */}
        <View className="h-80 rounded-2xl bg-surface-dark border border-white/10 overflow-hidden">
          {image ? (
            <Image
              source={{ uri: image }}
              style={{ width: "100%", height: "100%" }}
              contentFit="contain"
            />
          ) : (
            <View className="flex-1 items-center justify-center gap-4">
              <View className="w-20 h-20 rounded-full bg-primary/10 items-center justify-center">
                <Camera size={40} color="#13ec5b" />
              </View>
              <Text className="text-text-muted text-center px-8">
                Take a photo of a menu or upload one from your gallery to get
                instant insights
              </Text>
            </View>
          )}
        </View>

        {/* Action Buttons */}
        <View className="flex-row gap-3">
          <Pressable
            onPress={takePhoto}
            className="flex-1 bg-surface-dark border border-white/10 rounded-xl py-4 items-center flex-row justify-center gap-2"
          >
            <Camera size={20} color="#13ec5b" />
            <Text className="text-white font-semibold">Camera</Text>
          </Pressable>
          <Pressable
            onPress={pickImage}
            className="flex-1 bg-surface-dark border border-white/10 rounded-xl py-4 items-center flex-row justify-center gap-2"
          >
            <Upload size={20} color="#13ec5b" />
            <Text className="text-white font-semibold">Gallery</Text>
          </Pressable>
        </View>

        {/* Analyze Button */}
        {image && (
          <Pressable
            onPress={analyzeMenu}
            disabled={analyzing}
            className={`rounded-xl py-4 items-center flex-row justify-center gap-2 ${analyzing ? "bg-primary/50" : "bg-primary"}`}
          >
            {analyzing ? (
              <>
                <ActivityIndicator color="#112217" />
                <Text className="text-background-dark font-bold text-base">
                  Analyzing...
                </Text>
              </>
            ) : (
              <>
                <Zap size={20} color="#112217" />
                <Text className="text-background-dark font-bold text-base">
                  Analyze Menu
                </Text>
              </>
            )}
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}
