import { useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Camera, Upload, Zap } from 'lucide-react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';

function getDeepseekKey(): string | null {
  return process.env.EXPO_PUBLIC_DEEPSEEK_API_KEY ?? null;
}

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
      mediaTypes: ['images'],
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
      Alert.alert('Permission needed', 'Camera access is required to scan menus.');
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

    const apiKey = getDeepseekKey();
    if (!apiKey) {
      Alert.alert('Configuration Error', 'Deepseek API key not set. Add EXPO_PUBLIC_DEEPSEEK_API_KEY to your .env');
      return;
    }

    setAnalyzing(true);
    try {
      const response = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `You are a menu OCR assistant for a Harare, Zimbabwe restaurant guide app. 
Analyze this menu image and extract every item with its price.

Return ONLY valid JSON with this exact structure (no markdown, no explanation):
{
  "restaurant": "Restaurant name if visible, or 'Unknown'",
  "items": [
    { "name": "Item Name", "price": 12.50, "category": "Main|Starter|Side|Drink|Dessert" }
  ]
}

Rules:
- Prices are in USD. If you see ZWL prices (thousands), divide by roughly 5000 to get USD.
- If a price is unclear, use 0.
- Categorize each item as Main, Starter, Side, Drink, or Dessert.
- Include ALL items you can read, even partially.`
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:image/jpeg;base64,${imageBase64}`
                  }
                }
              ]
            }
          ],
          response_format: { type: 'json_object' }
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.message || 'Deepseek API Error');
      }

      const raw = data.choices?.[0]?.message?.content?.replace(/```json\n?|```\n?/g, '').trim() ?? '';
      const parsed = JSON.parse(raw || '{}');

      // Navigate to results screen with the extracted data
      router.push({
        pathname: '/scan',
        params: {
          restaurant: parsed.restaurant ?? 'Unknown Menu',
          items: JSON.stringify(parsed.items ?? []),
        },
      });
    } catch (err: any) {
      console.error('[scan] Deepseek OCR error:', err);
      Alert.alert('Analysis Failed', 'Could not extract menu items. Try a clearer photo.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="px-5 pt-14 pb-4 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2">
          <ArrowLeft size={22} color="#ffffff" />
        </Pressable>
        <Text className="text-xl font-bold text-white flex-1">Scan Menu</Text>
      </View>

      <View className="px-5 gap-5">
        {/* Preview */}
        <View className="h-80 rounded-2xl bg-surface-dark border border-white/10 overflow-hidden">
          {image ? (
            <Image source={{ uri: image }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
          ) : (
            <View className="flex-1 items-center justify-center gap-4">
              <View className="w-20 h-20 rounded-full bg-primary/10 items-center justify-center">
                <Camera size={40} color="#13ec5b" />
              </View>
              <Text className="text-text-muted text-center px-8">
                Take a photo of a menu or upload one from your gallery to get instant insights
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
            className={`rounded-xl py-4 items-center flex-row justify-center gap-2 ${analyzing ? 'bg-primary/50' : 'bg-primary'}`}
          >
            {analyzing ? (
              <>
                <ActivityIndicator color="#112217" />
                <Text className="text-background-dark font-bold text-base">Analyzing...</Text>
              </>
            ) : (
              <>
                <Zap size={20} color="#112217" />
                <Text className="text-background-dark font-bold text-base">Analyze Menu</Text>
              </>
            )}
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}
