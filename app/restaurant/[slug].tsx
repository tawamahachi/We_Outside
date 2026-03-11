import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import Slider from '@react-native-community/slider';
import { ArrowLeft, Star, MapPin, Clock, Car, Heart, Share2, Phone, Globe, Sparkles, Utensils } from 'lucide-react-native';
import { getRestaurantBySlug, type RestaurantDetail } from '@/lib/restaurants';
import { generateRestaurantCombos, type MealOption } from '@/lib/ai-planner';
import { isSaved as checkSaved, toggleSave } from '@/lib/favourites';
import { MapView, Marker } from '@/components/MapView';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function RestaurantDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [comboBudget, setComboBudget] = useState(30);
  const [comboPeople, setComboPeople] = useState(2);
  const [comboState, setComboState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [combos, setCombos] = useState<MealOption[]>([]);
  const [comboError, setComboError] = useState('');

  useEffect(() => {
    if (slug) {
      getRestaurantBySlug(slug).then((data) => {
        setRestaurant(data);
        setLoading(false);
      });
      checkSaved(slug as string).then(setSaved);
    }
  }, [slug]);

  const handleToggleSave = useCallback(async () => {
    if (!restaurant) return;
    const next = await toggleSave(restaurant.slug, restaurant.name);
    setSaved(next);
  }, [restaurant]);

  async function fetchCombos() {
    if (!restaurant) return;
    setComboState('loading');
    setCombos([]);
    setComboError('');
    try {
      const results = await generateRestaurantCombos(restaurant.name, comboBudget, comboPeople);
      setCombos(results);
      setComboState('ready');
    } catch (e: any) {
      setComboError(e.message ?? 'Failed to generate combos.');
      setComboState('error');
    }
  }

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#3D3830" />
        <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', marginTop: 12, letterSpacing: 2 }}>LOADING...</Text>
      </View>
    );
  }

  if (!restaurant) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <View style={{ borderWidth: 1, borderColor: '#3D3830', padding: 32, alignItems: 'center', width: '100%' }}>
          <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', letterSpacing: 2 }}>NOT FOUND_</Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', marginTop: 8, textAlign: 'center' }}>This restaurant couldn't be found.</Text>
          <Pressable
            onPress={() => router.back()}
            style={{ borderWidth: 1, borderColor: '#3D3830', backgroundColor: '#3D3830', paddingHorizontal: 24, paddingVertical: 10, marginTop: 16 }}
          >
            <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: '#F4F1EA', letterSpacing: 2 }}>GO BACK</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#F4F1EA' }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Hero Image */}
        <View style={{ height: 280, position: 'relative' }}>
          <Image
            source={{ uri: restaurant.image }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
          {/* Dark overlay */}
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' }} />

          {/* Top nav */}
          <View style={{ position: 'absolute', top: 48, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable onPress={() => router.back()} style={{ borderWidth: 1, borderColor: '#3D3830', backgroundColor: 'rgba(0,0,0,0.7)', padding: 8 }}>
              <ArrowLeft size={20} color="#3D3830" />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={handleToggleSave}
                style={{ borderWidth: 1, borderColor: '#3D3830', backgroundColor: saved ? '#3D3830' : 'rgba(0,0,0,0.7)', padding: 8 }}
              >
                <Heart size={20} color={saved ? '#F4F1EA' : '#3D3830'} fill={saved ? '#F4F1EA' : 'transparent'} />
              </Pressable>
              <Pressable style={{ borderWidth: 1, borderColor: '#3D3830', backgroundColor: 'rgba(0,0,0,0.7)', padding: 8 }}>
                <Share2 size={20} color="#3D3830" />
              </Pressable>
            </View>
          </View>

          {/* Vibe Tags at bottom of hero */}
          <View style={{ position: 'absolute', bottom: 12, left: 16, flexDirection: 'row', gap: 6 }}>
            {restaurant.vibes.map((v, i) => (
              <View key={`vibe-${v}-${i}`} style={{ borderWidth: 1, borderColor: '#3D3830', backgroundColor: '#3D3830', paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: '900', color: '#F4F1EA', textTransform: 'uppercase', letterSpacing: 2 }}>{v}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Info Section */}
        <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
          {/* Name */}
          <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', letterSpacing: -0.5 }}>
            {restaurant.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <MapPin size={12} color="#3D3830" />
            <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', flex: 1 }} numberOfLines={1}>{restaurant.location}</Text>
          </View>

          {/* Divider */}
          <View style={{ height: 1, backgroundColor: '#3D3830', marginVertical: 16 }} />

          {/* Stats Row */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            <View style={{ borderWidth: 1, borderColor: '#3D3830', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: '#3D3830', letterSpacing: 1 }}>★</Text>
              <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#3D3830' }}>{restaurant.rating.toFixed(1)}</Text>
              <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B' }}>{restaurant.reviews}</Text>
            </View>
            <View style={{ borderWidth: 1, borderColor: '#3D3830', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#3D3830' }}>{restaurant.priceLevel}</Text>
              <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B' }}>~${restaurant.costPerPerson}/PP</Text>
            </View>
            <View style={{ borderWidth: 1, borderColor: '#3D3830', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Car size={12} color="#3D3830" />
              <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B' }}>TAXI ~${restaurant.estimatedTaxi}</Text>
            </View>
          </View>

          {/* Hours */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Clock size={12} color="#3D3830" />
            <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B' }}>{restaurant.openHours}</Text>
          </View>

          {/* Map Preview */}
          <View style={{ borderWidth: 1, borderColor: '#3D3830', height: 180, marginBottom: 24, overflow: 'hidden' }}>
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

          {/* Section: Menu */}
          {restaurant.menu.length > 0 && (
            <View style={{ marginBottom: 24 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', letterSpacing: 2 }}>[01]</Text>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', letterSpacing: 2 }}>MENU</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: '#D2C9B3' }} />
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B' }}>{restaurant.menu.length} ITEMS</Text>
              </View>
              <View style={{ gap: 0 }}>
                {restaurant.menu.slice(0, 20).map((item, idx) => (
                  <View
                    key={`menu-${idx}`}
                    style={{
                      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                      paddingVertical: 10, paddingHorizontal: 12,
                      borderBottomWidth: 1, borderBottomColor: '#1a1a1a',
                      ...(idx === 0 ? { borderTopWidth: 1, borderTopColor: '#D2C9B3' } : {}),
                    }}
                  >
                    <View style={{ flex: 1, marginRight: 12 }}>
                      <Text style={{ fontFamily: mono, fontSize: 12, color: '#3D3830', fontWeight: '700' }} numberOfLines={1}>{item.name}</Text>
                      {item.description ? (
                        <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B', marginTop: 2 }} numberOfLines={1}>{item.description}</Text>
                      ) : null}
                    </View>
                    {item.price > 0 && (
                      <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: '#3D3830' }}>${item.price.toFixed(2)}</Text>
                    )}
                  </View>
                ))}
              </View>
              {restaurant.menu.length > 20 && (
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', textAlign: 'center', marginTop: 8 }}>
                  + {restaurant.menu.length - 20} MORE ITEMS
                </Text>
              )}
            </View>
          )}

          {/* Section: Contact */}
          {restaurant.locations.length > 0 && (
            <View style={{ marginBottom: 24 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', letterSpacing: 2 }}>[02]</Text>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', letterSpacing: 2 }}>CONTACT</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: '#D2C9B3' }} />
              </View>
              {restaurant.locations.map((loc, idx) => (
                <View key={`loc-${idx}`} style={{ borderWidth: 1, borderColor: '#D2C9B3', padding: 16, marginBottom: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: '#3D3830', textTransform: 'uppercase', marginBottom: 8 }}>{loc.title}</Text>
                  {loc.address && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <MapPin size={10} color="#3D3830" />
                      <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', flex: 1 }}>{loc.address}</Text>
                    </View>
                  )}
                  {loc.phone && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <Phone size={10} color="#3D3830" />
                      <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B' }}>{loc.phone}</Text>
                    </View>
                  )}
                  {loc.website && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Globe size={10} color="#3D3830" />
                      <Text style={{ fontFamily: mono, fontSize: 10, color: '#3D3830' }} numberOfLines={1}>{loc.website}</Text>
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
          {/* Section: Meal Combos */}
          <View style={{ marginBottom: 40 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', letterSpacing: 2 }}>[03]</Text>
              <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', letterSpacing: 2 }}>MEAL COMBOS</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: '#D2C9B3' }} />
            </View>

            {/* Budget Slider */}
            <View style={{ borderWidth: 1, borderColor: '#D2C9B3', padding: 16, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: '#7A756B', letterSpacing: 2 }}>BUDGET</Text>
                <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: '#3D3830' }}>${comboBudget}</Text>
              </View>
              <Slider
                minimumValue={5}
                maximumValue={150}
                step={5}
                value={comboBudget}
                onValueChange={(v: number) => setComboBudget(Math.round(v))}
                minimumTrackTintColor="#3D3830"
                maximumTrackTintColor="#D2C9B3"
                thumbTintColor="#3D3830"
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B' }}>$5</Text>
                <Text style={{ fontFamily: mono, fontSize: 9, color: '#7A756B' }}>$150</Text>
              </View>
            </View>

            {/* People Toggle */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {([1, 2, 3] as const).map((n) => (
                <Pressable
                  key={n}
                  onPress={() => setComboPeople(n)}
                  style={{
                    flex: 1, paddingVertical: 10, alignItems: 'center',
                    borderWidth: 1,
                    borderColor: comboPeople === n ? '#3D3830' : '#D2C9B3',
                    backgroundColor: comboPeople === n ? '#3D3830' : '#F4F1EA',
                  }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: comboPeople === n ? '#F4F1EA' : '#7A756B', letterSpacing: 2 }}>
                    {n === 1 ? 'SOLO' : n === 2 ? 'DUO' : 'CREW'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Get Combos Button */}
            <Pressable
              onPress={fetchCombos}
              disabled={comboState === 'loading'}
              style={{
                borderWidth: 1, borderColor: '#3D3830', backgroundColor: '#3D3830',
                paddingVertical: 16, alignItems: 'center', flexDirection: 'row',
                justifyContent: 'center', gap: 8,
                shadowColor: '#3D3830', shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1, shadowRadius: 0,
                opacity: comboState === 'loading' ? 0.6 : 1,
              }}
            >
              {comboState === 'loading' ? (
                <ActivityIndicator size="small" color="#F4F1EA" />
              ) : (
                <Sparkles size={14} color="#F4F1EA" />
              )}
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: '#F4F1EA', textTransform: 'uppercase', letterSpacing: 4 }}>
                {comboState === 'loading' ? 'GENERATING...' : 'GET COMBOS'}
              </Text>
            </Pressable>

            {/* Error State */}
            {comboState === 'error' && (
              <View style={{ borderWidth: 1, borderColor: '#3D3830', padding: 16, marginTop: 8 }}>
                <Text style={{ fontFamily: mono, fontSize: 11, color: '#3D3830', textAlign: 'center' }}>ERROR: {comboError}</Text>
              </View>
            )}

            {/* Combo Results */}
            {comboState === 'ready' && combos.map((combo, i) => (
              <View key={i} style={{
                borderWidth: 1, borderColor: '#D2C9B3', marginTop: 12,
                shadowColor: '#3D3830', shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1, shadowRadius: 0,
              }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: '#D2C9B3', backgroundColor: '#E8E2D1' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <Utensils size={12} color="#3D3830" />
                    <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: '#3D3830', textTransform: 'uppercase', flex: 1 }} numberOfLines={1}>{combo.combo_name}</Text>
                  </View>
                  <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: '#3D3830', marginLeft: 8 }}>${combo.combo_total.toFixed(2)}</Text>
                </View>
                {combo.items.map((item, j) => (
                  <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: j < combo.items.length - 1 ? 1 : 0, borderBottomColor: '#1a1a1a' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      {item.is_extra && <Text style={{ fontFamily: mono, fontSize: 8, color: '#7A756B', borderWidth: 1, borderColor: '#7A756B', paddingHorizontal: 4, paddingVertical: 1 }}>ADD</Text>}
                      <Text style={{ fontFamily: mono, fontSize: 11, color: item.is_extra ? '#7A756B' : '#3D3830', flex: 1 }} numberOfLines={1}>{item.dish}</Text>
                    </View>
                    <Text style={{ fontFamily: mono, fontSize: 11, color: '#7A756B', marginLeft: 8 }}>${item.price.toFixed(2)}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
