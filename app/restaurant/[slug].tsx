import { useState, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { ArrowLeft, Star, MapPin, Clock, Car, Heart, Share2, Phone, Globe } from 'lucide-react-native';
import { getRestaurantBySlug, type RestaurantDetail } from '@/lib/restaurants';
import { MapView, Marker } from '@/components/MapView';

export default function RestaurantDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (slug) {
      getRestaurantBySlug(slug).then((data) => {
        setRestaurant(data);
        setLoading(false);
      });
    }
  }, [slug]);

  if (loading) {
    return (
      <View className="flex-1 bg-background-dark items-center justify-center">
        <ActivityIndicator size="large" color="#13ec5b" />
      </View>
    );
  }

  if (!restaurant) {
    return (
      <View className="flex-1 bg-background-dark items-center justify-center px-5">
        <Text className="text-white text-lg font-bold mb-2">Not Found</Text>
        <Text className="text-text-muted text-sm text-center mb-4">This restaurant couldn't be found.</Text>
        <Pressable onPress={() => router.back()} className="bg-primary px-6 py-3 rounded-xl">
          <Text className="text-background-dark font-bold">Go Back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background-dark">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Hero Image */}
        <View className="relative h-72">
          <Image
            source={{ uri: restaurant.image }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
          <View className="absolute inset-0 bg-black/30" />
          <View className="absolute top-14 left-4 right-4 flex-row justify-between">
            <Pressable onPress={() => router.back()} className="bg-black/50 rounded-full p-2.5">
              <ArrowLeft size={22} color="#ffffff" />
            </Pressable>
            <View className="flex-row gap-2">
              <Pressable className="bg-black/50 rounded-full p-2.5">
                <Heart size={22} color="#ffffff" />
              </Pressable>
              <Pressable className="bg-black/50 rounded-full p-2.5">
                <Share2 size={22} color="#ffffff" />
              </Pressable>
            </View>
          </View>
          <View className="absolute bottom-4 left-4">
            <View className="flex-row gap-2 mb-2">
              {restaurant.vibes.map((v, i) => (
                <View key={`vibe-${v}-${i}`} className="bg-primary/90 px-3 py-1 rounded-full">
                  <Text className="text-background-dark text-xs font-bold uppercase">{v}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* Info */}
        <View className="px-5 pt-5">
          <Text className="text-2xl font-bold text-white mb-1">{restaurant.name}</Text>
          <View className="flex-row items-center gap-2 mb-3">
            <MapPin size={14} color="#92c9a4" />
            <Text className="text-sm text-text-muted flex-1" numberOfLines={1}>{restaurant.location}</Text>
          </View>

          {/* Stats Row */}
          <View className="flex-row gap-4 mb-5">
            <View className="flex-row items-center gap-1 bg-surface-dark px-3 py-2 rounded-xl border border-white/5">
              <Star size={14} color="#fcd116" fill="#fcd116" />
              <Text className="text-white font-bold text-sm">{restaurant.rating.toFixed(1)}</Text>
              <Text className="text-text-muted text-xs ml-1">{restaurant.reviews}</Text>
            </View>
            <View className="flex-row items-center gap-1 bg-surface-dark px-3 py-2 rounded-xl border border-white/5">
              <Text className="text-primary font-bold text-sm">{restaurant.priceLevel}</Text>
              <Text className="text-text-muted text-xs">~${restaurant.costPerPerson}/person</Text>
            </View>
            <View className="flex-row items-center gap-1 bg-surface-dark px-3 py-2 rounded-xl border border-white/5">
              <Car size={14} color="#92c9a4" />
              <Text className="text-text-muted text-xs">~${restaurant.estimatedTaxi}</Text>
            </View>
          </View>

          {/* Hours */}
          <View className="flex-row items-center gap-2 mb-5">
            <Clock size={14} color="#13ec5b" />
            <Text className="text-sm text-text-muted">{restaurant.openHours}</Text>
          </View>

          {/* Map Preview */}
          <View className="rounded-2xl overflow-hidden h-44 mb-5 border border-white/10">
            <MapView
              style={{ flex: 1 }}
              initialRegion={{
                latitude: restaurant.lat,
                longitude: restaurant.lng,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
              }}
              scrollEnabled={false}
              zoomEnabled={false}
            >
              <Marker
                coordinate={{ latitude: restaurant.lat, longitude: restaurant.lng }}
                title={restaurant.name}
              />
            </MapView>
          </View>

          {/* Menu */}
          {restaurant.menu.length > 0 && (
            <View className="mb-5">
              <Text className="text-lg font-bold text-white mb-3">Menu</Text>
              <View className="gap-2">
                {restaurant.menu.slice(0, 20).map((item, idx) => (
                  <View key={`menu-${idx}`} className="bg-surface-dark rounded-xl p-3 border border-white/5 flex-row justify-between items-center">
                    <View className="flex-1 mr-3">
                      <Text className="text-white font-medium text-sm" numberOfLines={1}>{item.name}</Text>
                      <Text className="text-text-muted text-xs mt-0.5">{item.description}</Text>
                    </View>
                    {item.price > 0 && (
                      <Text className="text-primary font-bold text-sm">${item.price.toFixed(2)}</Text>
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Contact Info */}
          {restaurant.locations.length > 0 && (
            <View className="mb-5">
              <Text className="text-lg font-bold text-white mb-3">Contact</Text>
              {restaurant.locations.map((loc, idx) => (
                <View key={`loc-${idx}`} className="bg-surface-dark rounded-xl p-4 border border-white/5 gap-2">
                  <Text className="text-white font-medium">{loc.title}</Text>
                  {loc.address && (
                    <View className="flex-row items-center gap-2">
                      <MapPin size={12} color="#92c9a4" />
                      <Text className="text-text-muted text-xs flex-1">{loc.address}</Text>
                    </View>
                  )}
                  {loc.phone && (
                    <View className="flex-row items-center gap-2">
                      <Phone size={12} color="#92c9a4" />
                      <Text className="text-text-muted text-xs">{loc.phone}</Text>
                    </View>
                  )}
                  {loc.website && (
                    <View className="flex-row items-center gap-2">
                      <Globe size={12} color="#92c9a4" />
                      <Text className="text-primary text-xs" numberOfLines={1}>{loc.website}</Text>
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View className="absolute bottom-0 left-0 right-0 p-5 bg-background-dark/95 border-t border-white/10">
        <Pressable
          onPress={() => router.push(`/route/amanzi`)}
          className="bg-primary rounded-xl py-4 items-center flex-row justify-center gap-2"
        >
          <Car size={20} color="#112217" />
          <Text className="text-background-dark font-bold text-base">Plan Your Trip</Text>
        </Pressable>
      </View>
    </View>
  );
}
