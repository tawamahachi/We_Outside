import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { ArrowLeft, Camera, MapPin, Plus } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { supabase } from "@/lib/supabase";
import { getStorageImageUrl } from "@/lib/image";
import { decode } from "base64-arraybuffer";
import { useTheme } from "@/context/ThemeContext";
import { OffsetShadowCard, ExtrudedText, ScanlineOverlay } from "@/components/ui";
import { mono, TRACK, DEPTH } from "@/lib/design";

export default function AddLocationScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
      setImageBase64(result.assets[0].base64 ?? null);
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert("Missing Info", "Please enter a restaurant name");
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl: string | null = null;
      if (imageBase64) {
        const fileName = `submissions/${Date.now()}-${name.replace(/\s+/g, "-").toLowerCase()}.jpg`;
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("restaurant-images")
          .upload(fileName, decode(imageBase64), {
            contentType: "image/jpeg",
            upsert: false,
          });

        if (!uploadError && uploadData) {
          imageUrl = getStorageImageUrl("restaurant-images", uploadData.path, {
            width: 1400,
            quality: 78,
            resize: "cover",
          });
        }
      }

      const { error } = await (supabase as any).from("submissions").insert({
        name: name.trim(),
        address: address.trim() || null,
        category: category.trim() || null,
        image_url: imageUrl,
        source: "app_form",
      });

      if (error) throw error;

      Alert.alert(
        "Submitted!",
        `${name} has been submitted for review. We'll add it once verified.`,
        [{ text: "OK", onPress: () => router.back() }],
      );
    } catch (err: any) {
      Alert.alert("Error", err?.message ?? "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const fieldStyle = {
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: 4,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontFamily: mono,
    fontSize: 12,
  } as const;

  const Label = ({ children }: { children: string }) => (
    <Text
      style={{
        fontFamily: mono,
        fontSize: 10,
        color: colors.accent,
        letterSpacing: TRACK.label,
        textTransform: "uppercase",
        marginBottom: 8,
      }}
    >
      {children}
    </Text>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* Header */}
      <View style={{ paddingHorizontal: 20, paddingTop: 60, paddingBottom: 8, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Pressable
          onPress={() => router.back()}
          style={{
            width: 42,
            height: 42,
            borderWidth: 1.5,
            borderColor: colors.textPrimary,
            borderRadius: 4,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ArrowLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <View>
          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.accent, letterSpacing: TRACK.wide, marginBottom: 4 }}>
            // submit a venue
          </Text>
          <ExtrudedText color={colors.textPrimary} shadowColor={colors.accent} fontSize={24} depth={3} step={1.5}>
            ADD A SPOT
          </ExtrudedText>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 20, marginTop: 18 }}>
        {/* Image upload */}
        <Pressable onPress={pickImage}>
          <View
            style={{
              height: 188,
              borderWidth: 1.5,
              borderColor: colors.textPrimary,
              borderStyle: image ? "solid" : "dashed",
              borderRadius: 8,
              backgroundColor: colors.surface,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            {image ? (
              <>
                <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                <ScanlineOverlay opacity={0.06} />
              </>
            ) : (
              <View style={{ alignItems: "center", gap: 10 }}>
                <Camera size={32} color={colors.accent} />
                <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, letterSpacing: 1 }}>
                  TAP TO ADD A PHOTO
                </Text>
              </View>
            )}
          </View>
        </Pressable>

        <View>
          <Label>Restaurant Name</Label>
          <TextInput
            style={fieldStyle}
            placeholder="e.g. News Cafe"
            placeholderTextColor={colors.textSecondary}
            value={name}
            onChangeText={setName}
          />
        </View>

        <View>
          <Label>Address</Label>
          <View style={[fieldStyle, { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 0 }]}>
            <MapPin size={16} color={colors.accent} />
            <TextInput
              style={{ flex: 1, color: colors.textPrimary, fontFamily: mono, fontSize: 12, paddingVertical: 13 }}
              placeholder="Enter address..."
              placeholderTextColor={colors.textSecondary}
              value={address}
              onChangeText={setAddress}
            />
          </View>
        </View>

        <View>
          <Label>Category</Label>
          <TextInput
            style={fieldStyle}
            placeholder="e.g. Café, Bar, Fine Dining"
            placeholderTextColor={colors.textSecondary}
            value={category}
            onChangeText={setCategory}
          />
        </View>

        {/* Submit */}
        <View style={{ marginTop: 8 }}>
          <OffsetShadowCard
            depth={DEPTH.md}
            fill={colors.textPrimary}
            shadowColor={colors.accent}
            onPress={submitting ? () => {} : handleSubmit}
            contentStyle={{ paddingVertical: 16, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 10, opacity: submitting ? 0.6 : 1 }}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={colors.background} />
            ) : (
              <Plus size={18} color={colors.background} />
            )}
            <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: "900", color: colors.background, letterSpacing: TRACK.label, textTransform: "uppercase" }}>
              {submitting ? "Submitting..." : "Submit Spot"}
            </Text>
          </OffsetShadowCard>
        </View>
      </View>
    </ScrollView>
  );
}
