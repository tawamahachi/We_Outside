import { useState, useEffect } from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Search, SlidersHorizontal, Star, CheckCircle, Navigation, Bookmark } from 'lucide-react-native';
import { getMapLocations, type MapLocation } from '@/lib/restaurants';
import { MapView, Marker, Callout } from '@/components/MapView';

export default function InteractiveMapScreen() {
  const router = useRouter();
  const [locations, setLocations] = useState<MapLocation[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLocations(getMapLocations());
  }, []);

  const filtered = search.trim()
    ? locations.filter(l => l.name.toLowerCase().includes(search.toLowerCase()))
    : locations;

  return (
    <View className="flex-1 bg-background-dark">
      {/* Map */}
      <MapView
        style={{ flex: 1 }}
        initialRegion={{
          latitude: -17.8292,
          longitude: 31.0522,
          latitudeDelta: 0.1,
          longitudeDelta: 0.1,
        }}
        mapType="standard"
      >
        {filtered.map((loc) => (
          <Marker
            key={loc.id}
            coordinate={{ latitude: loc.lat, longitude: loc.lng }}
            title={loc.name}
            description={`${loc.type} • ${loc.price}`}
          >
            <Callout onPress={() => router.push(`/restaurant/${loc.slug}`)}>
              <View className="p-2 min-w-[150px]">
                <Text className="font-bold text-sm">{loc.name}</Text>
                <Text className="text-xs text-gray-500">{loc.type}</Text>
                <View className="flex-row items-center gap-1 mt-1">
                  <CheckCircle size={12} color="#13ec5b" />
                  <Text className="text-xs text-green-600">{loc.price}</Text>
                </View>
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>

      {/* Search Overlay */}
      <View className="absolute top-14 left-4 right-4 z-10">
        <View className="flex-row gap-2">
          <View className="flex-1 flex-row items-center bg-background-dark/90 rounded-full border border-white/10 px-4 py-3">
            <Search size={18} color="#92c9a4" />
            <TextInput
              className="flex-1 ml-2 text-white text-sm"
              placeholder="Find a spot in Harare..."
              placeholderTextColor="#92c9a4"
              value={search}
              onChangeText={setSearch}
            />
          </View>
        </View>
      </View>

      {/* Floating Actions */}
      <View className="absolute right-4 bottom-24 gap-3">
        <Pressable className="h-12 w-12 items-center justify-center rounded-full bg-background-dark/90 border border-white/10">
          <Navigation size={20} color="#ffffff" />
        </Pressable>
        <Pressable className="h-12 w-12 items-center justify-center rounded-full bg-background-dark/90 border border-white/10">
          <Bookmark size={20} color="#ffffff" />
        </Pressable>
      </View>
    </View>
  );
}
