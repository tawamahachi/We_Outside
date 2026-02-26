import { useState } from 'react';
import { View, Text, ScrollView, TextInput, Pressable, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Camera, MapPin, Clock, DollarSign, Plus } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';

export default function AddLocationScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState('');
  const [image, setImage] = useState<string | null>(null);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      Alert.alert('Missing Info', 'Please enter a restaurant name');
      return;
    }
    Alert.alert('Success', `${name} has been submitted for review!`, [
      { text: 'OK', onPress: () => router.back() },
    ]);
  };

  return (
    <ScrollView className="flex-1 bg-background-dark" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="px-5 pt-14 pb-4 flex-row items-center gap-3">
        <Pressable onPress={() => router.back()} className="bg-surface-dark rounded-full p-2">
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
            <Image source={{ uri: image }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          ) : (
            <View className="items-center gap-2">
              <Camera size={32} color="#92c9a4" />
              <Text className="text-text-muted text-sm">Tap to add a photo</Text>
            </View>
          )}
        </Pressable>

        {/* Name */}
        <View>
          <Text className="text-sm font-semibold text-white mb-2">Restaurant Name</Text>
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
          <Text className="text-sm font-semibold text-white mb-2">Category</Text>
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
          className="bg-primary rounded-xl py-4 items-center flex-row justify-center gap-2 mt-4"
        >
          <Plus size={20} color="#112217" />
          <Text className="text-background-dark font-bold text-base">Submit Spot</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
