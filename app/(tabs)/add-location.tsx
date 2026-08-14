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
import { SignInPrompt } from "@/components/SignInPrompt";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { serif, sans, RADIUS, SOFT_SHADOW_SM } from "@/lib/design";
import { tapHaptic } from "@/lib/haptics";
import { AddressSuggestions, useAddressSuggestions } from "@/components/AddressField";

export default function AddLocationScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const router = useRouter();
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  // Only set by picking a suggestion. Editing the text by hand drops them again
  // rather than pinning the venue to whatever was picked before the edit.
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const changeAddress = (next: string) => { setAddress(next); setCoords(null); };
  const addressHints = useAddressSuggestions(address, changeAddress);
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
    // submissions INSERT is authed-only (RLS) — prompt instead of a raw error.
    if (!session) {
      setShowSignInPrompt(true);
      return;
    }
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

      const { error } = await supabase.from("submissions").insert({
        name: name.trim(),
        address: address.trim() || null,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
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
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: RADIUS.soft,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontFamily: sans,
    fontSize: 14,
  } as const;

  const Label = ({ children }: { children: string }) => (
    <Text
      style={{
        fontFamily: sans,
        fontSize: 13,
        fontWeight: "600",
        color: colors.textPrimary,
        marginBottom: 8,
      }}
    >
      {children}
    </Text>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 130 }}
      showsVerticalScrollIndicator={false}
    >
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
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: serif, fontSize: 26, fontWeight: "600", color: colors.textPrimary }}>
            Add a spot
          </Text>
          <Text style={{ fontFamily: sans, fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
            Know a place we're missing? Submit it for review.
          </Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 20, marginTop: 18 }}>
        {/* Image upload */}
        <Pressable onPress={() => { tapHaptic().catch(() => {}); pickImage(); }}>
          <View
            style={{
              height: 188,
              borderWidth: image ? 0 : 1.5,
              borderColor: colors.border,
              borderStyle: image ? "solid" : "dashed",
              borderRadius: RADIUS.xl,
              backgroundColor: colors.surface,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              ...(image ? SOFT_SHADOW_SM : {}),
            }}
          >
            {image ? (
              <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
            ) : (
              <View style={{ alignItems: "center", gap: 10 }}>
                <View
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    backgroundColor: `${colors.accent}14`,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Camera size={24} color={colors.accent} />
                </View>
                <Text style={{ fontFamily: sans, fontSize: 13, color: colors.textSecondary }}>
                  Tap to add a photo
                </Text>
              </View>
            )}
          </View>
        </Pressable>

        <View>
          <Label>Restaurant name</Label>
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
              style={{ flex: 1, color: colors.textPrimary, fontFamily: sans, fontSize: 14, paddingVertical: 13 }}
              placeholder="Enter address…"
              placeholderTextColor={colors.textSecondary}
              autoCorrect={false}
              value={address}
              onChangeText={changeAddress}
            />
          </View>
          <AddressSuggestions
            results={addressHints.results}
            searching={addressHints.searching}
            colors={colors}
            onPick={(result) => addressHints.accept(result, ({ latitude, longitude }) => {
              setCoords({ latitude, longitude });
            })}
          />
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
        <Pressable
          onPress={submitting ? undefined : () => { tapHaptic().catch(() => {}); handleSubmit(); }}
          style={({ pressed }) => ({
            marginTop: 8,
            borderRadius: RADIUS.xl,
            backgroundColor: colors.accent,
            paddingVertical: 15,
            alignItems: "center",
            flexDirection: "row",
            justifyContent: "center",
            gap: 10,
            opacity: submitting ? 0.6 : pressed ? 0.85 : 1,
            ...SOFT_SHADOW_SM,
            shadowColor: colors.accent,
            shadowOpacity: 0.35,
          })}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Plus size={16} color="#FFFFFF" />
          )}
          <Text style={{ fontFamily: sans, fontSize: 14, fontWeight: "700", color: "#FFFFFF" }}>
            {submitting ? "Submitting…" : "Submit spot"}
          </Text>
        </Pressable>
      </View>

      <SignInPrompt
        visible={showSignInPrompt}
        onDismiss={() => setShowSignInPrompt(false)}
      />
    </ScrollView>
  );
}
