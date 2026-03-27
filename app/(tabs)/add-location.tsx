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
import {
  ArrowLeft,
  Camera,
  MapPin,
  Clock,
  DollarSign,
  Plus,
} from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { supabase } from "@/lib/supabase";
import { getStorageImageUrl } from "@/lib/image";
import { decode } from "base64-arraybuffer";

export default function AddLocationScreen() {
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
      // Upload image to Supabase Storage (if selected)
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

      // Insert into submissions table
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
      Alert.alert(
        "Error",
        err?.message ?? "Something went wrong. Please try again.",
      );
    } finally {
      setSubmitting(false);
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
        <Text className="text-xl font-bold text-white flex-1">Add a Spot</Text>
      </View>

      <View className="px-5 gap-5">
        {/* Image upload */}
        <Pressable
          onPress={pickImage}
          className="h-48 rounded-2xl bg-surface-dark border-2 border-dashed border-white/20 items-center justify-center overflow-hidden"
        >
          {image ? (
            <Image
              source={{ uri: image }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
            />
          ) : (
            <View className="items-center gap-2">
              <Camera size={32} color="#92c9a4" />
              <Text className="text-text-muted text-sm">
                Tap to add a photo
              </Text>
            </View>
          )}
        </Pressable>

        {/* Name */}
        <View>
          <Text className="text-sm font-semibold text-white mb-2">
            Restaurant Name
          </Text>
          <TextInput
            className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white"
            placeholder="e.g. News Cafe"
            placeholderTextColor="#92c9a4"
            value={name}
            onChangeText={setName}
          />
        </View>

        {/* Address */}
        <View>
          <Text className="text-sm font-semibold text-white mb-2">Address</Text>
          <View className="flex-row items-center bg-surface-dark border border-white/10 rounded-xl px-4 py-3">
            <MapPin size={16} color="#92c9a4" />
            <TextInput
              className="flex-1 ml-2 text-white"
              placeholder="Enter address..."
              placeholderTextColor="#92c9a4"
              value={address}
              onChangeText={setAddress}
            />
          </View>
        </View>

        {/* Category */}
        <View>
          <Text className="text-sm font-semibold text-white mb-2">
            Category
          </Text>
          <TextInput
            className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white"
            placeholder="e.g. Café, Bar, Fine Dining"
            placeholderTextColor="#92c9a4"
            value={category}
            onChangeText={setCategory}
          />
        </View>

        {/* Submit */}
        <Pressable
          onPress={handleSubmit}
          disabled={submitting}
          className={`rounded-xl py-4 items-center flex-row justify-center gap-2 mt-4 ${submitting ? "bg-primary/50" : "bg-primary"}`}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#112217" />
          ) : (
            <>
              <Plus size={20} color="#112217" />
              <Text className="text-background-dark font-bold text-base">
                Submit Spot
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}
