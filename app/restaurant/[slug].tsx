import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Platform, Linking, TextInput } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import Slider from '@react-native-community/slider';
import { ArrowLeft, Star, MapPin, Clock, Car, Heart, Share2, Phone, Globe, Sparkles, Utensils } from 'lucide-react-native';
import { getRestaurantBySlug, type RestaurantDetail } from '@/lib/restaurants';
import { generateRestaurantCombos, type MealOption } from '@/lib/ai-planner';
import { isSaved as checkSaved, toggleSave } from '@/lib/favourites';
import { MapView, Marker } from '@/components/MapView';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { getReviews, getMyReview, submitReview, computeAvgRating, type UserReview } from '@/lib/reviews';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function RestaurantDetailScreen() {
  const { colors, isDark } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [comboBudget, setComboBudget] = useState(30);
  const [comboPeople, setComboPeople] = useState(2);
  const [comboState, setComboState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [combos, setCombos] = useState<MealOption[]>([]);
  const [previousCombos, setPreviousCombos] = useState<MealOption[]>([]);
  const [comboError, setComboError] = useState('');
  const [menuPage, setMenuPage] = useState(0);
  const [selectedMenuItems, setSelectedMenuItems] = useState<string[]>([]);
  const ITEMS_PER_PAGE = 20;

  // Primary phone/maps for sticky CTA
  const primaryPhone = restaurant?.locations?.find(l => l.phone)?.phone ?? null;
  const primaryMapsLink = restaurant?.locations?.find(l => l.googleMapsLink)?.googleMapsLink ?? null;

  // Reviews state
  const { user } = useAuth();
  const [reviews, setReviews] = useState<UserReview[]>([]);
  const [myReview, setMyReview] = useState<UserReview | null>(null);
  const [reviewRating, setReviewRating] = useState(0); // 0 = unset
  const [reviewBody, setReviewBody] = useState('');
  const [reviewFormVisible, setReviewFormVisible] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  useEffect(() => {
    if (slug) {
      getRestaurantBySlug(slug).then((data) => {
        setRestaurant(data);
        setMenuPage(0);
        setSelectedMenuItems([]);
        setPreviousCombos([]);
        setLoading(false);
      });
      checkSaved(slug as string).then(setSaved);
      // Load reviews
      getReviews(slug as string).then(setReviews);
      getMyReview(slug as string).then(existing => {
        if (existing) {
          setMyReview(existing);
          setReviewRating(existing.rating);
          setReviewBody(existing.body ?? '');
        }
      });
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
      const results = await generateRestaurantCombos(restaurant.name, comboBudget, comboPeople, selectedMenuItems, previousCombos);
      setPreviousCombos(prev => [...prev, ...results]);
      setCombos(results);
      setComboState('ready');
    } catch (e: any) {
      setComboError(e.message ?? 'Failed to generate combos.');
      setComboState('error');
    }
  }

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.textPrimary} />
        <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 12, letterSpacing: 2 }}>LOADING...</Text>
      </View>
    );
  }

  if (!restaurant) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 32, alignItems: 'center', width: '100%' }}>
          <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>NOT FOUND_</Text>
          <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 8, textAlign: 'center' }}>This restaurant couldn't be found.</Text>
          <Pressable
            onPress={() => router.back()}
            style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingHorizontal: 24, paddingVertical: 10, marginTop: 16 }}
          >
            <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>GO BACK</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const contentPaddingBottom = (primaryPhone || primaryMapsLink) ? 160 : 100;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: contentPaddingBottom }}>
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
            <Pressable onPress={() => router.back()} style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: 'rgba(0,0,0,0.7)', padding: 8 }}>
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={handleToggleSave}
                style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: saved ? colors.textPrimary : 'rgba(0,0,0,0.7)', padding: 8 }}
              >
                <Heart size={20} color={saved ? colors.background : colors.textPrimary} fill={saved ? colors.background : 'transparent'} />
              </Pressable>
              <Pressable style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: 'rgba(0,0,0,0.7)', padding: 8 }}>
                <Share2 size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {/* Vibe Tags at bottom of hero */}
          <View style={{ position: 'absolute', bottom: 12, left: 16, flexDirection: 'row', gap: 6 }}>
            {restaurant.vibes.map((v, i) => (
              <View key={`vibe-${v}-${i}`} style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, fontWeight: '900', color: colors.background, textTransform: 'uppercase', letterSpacing: 2 }}>{v}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Info Section */}
        <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
          {/* Name */}
          <Text style={{ fontFamily: mono, fontSize: 22, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: -0.5 }}>
            {restaurant.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <MapPin size={12} color={colors.textPrimary} />
            <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>{restaurant.location}</Text>
          </View>

          {/* Divider */}
          <View style={{ height: 1, backgroundColor: colors.textPrimary, marginVertical: 16 }} />

          {/* Stats Row */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            <View style={{ borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, letterSpacing: 1 }}>★</Text>
              <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary }}>{restaurant.rating.toFixed(1)}</Text>
              <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>{restaurant.reviews}</Text>
            </View>
            <View style={{ borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary }}>{restaurant.priceLevel}</Text>
              <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>~${restaurant.costPerPerson}/PP</Text>
            </View>
            <View style={{ borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Car size={12} color={colors.textPrimary} />
              <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>TAXI ~${restaurant.estimatedTaxi}</Text>
            </View>
          </View>

          {/* Hours */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Clock size={12} color={colors.textPrimary} />
            <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary }}>{restaurant.openHours}</Text>
          </View>

          {/* Map Preview */}
          <View style={{ borderWidth: 1, borderColor: colors.textPrimary, height: 180, marginBottom: 24, overflow: 'hidden' }}>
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
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[01]</Text>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>MENU</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>{restaurant.menu.length} ITEMS</Text>
              </View>
              <View style={{ gap: 0 }}>
                {restaurant.menu.slice(menuPage * ITEMS_PER_PAGE, (menuPage + 1) * ITEMS_PER_PAGE).map((item, idx) => {
                  const isSelected = selectedMenuItems.includes(item.name);
                  return (
                    <Pressable
                      key={`menu-${idx}`}
                      onPress={() => {
                        if (isSelected) {
                          setSelectedMenuItems(prev => prev.filter(n => n !== item.name));
                        } else {
                          setSelectedMenuItems(prev => [...prev, item.name]);
                        }
                      }}
                      style={{
                        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                        paddingVertical: 10, paddingHorizontal: 12,
                        borderBottomWidth: 1, borderBottomColor: '#1a1a1a',
                        backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
                        ...(idx === 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : {}),
                      }}
                    >
                      <View style={{ flex: 1, marginRight: 12 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View style={{ width: 12, height: 12, borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: isSelected ? colors.textPrimary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                            {isSelected && <Text style={{ fontFamily: mono, fontSize: 8, color: colors.background, fontWeight: '900', lineHeight: 10 }}>✓</Text>}
                          </View>
                          <Text style={{ fontFamily: mono, fontSize: 12, color: colors.textPrimary, fontWeight: '700' }} numberOfLines={1}>{item.name}</Text>
                        </View>
                        {item.description ? (
                          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginTop: 4, marginLeft: 18 }}>{item.description}</Text>
                        ) : null}
                      </View>
                      {item.price > 0 && (
                        <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: colors.textPrimary }}>${item.price.toFixed(2)}</Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
              {restaurant.menu.length > ITEMS_PER_PAGE && (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
                  <Pressable
                    onPress={() => setMenuPage(p => Math.max(0, p - 1))}
                    disabled={menuPage === 0}
                    style={{ borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 16, paddingVertical: 8, opacity: menuPage === 0 ? 0.3 : 1 }}
                  >
                    <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.textPrimary, letterSpacing: 2 }}>PREV</Text>
                  </Pressable>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>
                    PAGE {menuPage + 1} OF {Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE)}
                  </Text>
                  <Pressable
                    onPress={() => setMenuPage(p => Math.min(Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE) - 1, p + 1))}
                    disabled={menuPage >= Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE) - 1}
                    style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingHorizontal: 16, paddingVertical: 8, opacity: menuPage >= Math.ceil(restaurant.menu.length / ITEMS_PER_PAGE) - 1 ? 0.3 : 1 }}
                  >
                    <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>NEXT</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {/* Section: Contact */}
          {restaurant.locations.length > 0 && (
            <View style={{ marginBottom: 24 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[02]</Text>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>CONTACT</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
              </View>
              {restaurant.locations.map((loc, idx) => (
                <View key={`loc-${idx}`} style={{ borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase', marginBottom: 8 }}>{loc.title}</Text>
                  {loc.address && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <MapPin size={10} color={colors.textPrimary} />
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, flex: 1 }}>{loc.address}</Text>
                    </View>
                  )}
                  {loc.phone && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <Phone size={10} color={colors.textPrimary} />
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>{loc.phone}</Text>
                    </View>
                  )}
                  {loc.website && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Globe size={10} color={colors.textPrimary} />
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary }} numberOfLines={1}>{loc.website}</Text>
                    </View>
                  )}
                  {/* Action buttons */}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    {loc.phone ? (
                      <Pressable
                        onPress={() => Linking.openURL(`tel:${loc.phone}`)}
                        style={({ pressed }) => ({
                          flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                          paddingVertical: 10,
                          borderWidth: 1, borderColor: colors.textPrimary,
                          backgroundColor: colors.textPrimary,
                          opacity: pressed ? 0.75 : 1,
                        })}
                      >
                        <Phone size={12} color={colors.background} />
                        <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>CALL TO RESERVE</Text>
                      </Pressable>
                    ) : null}
                    {loc.googleMapsLink ? (
                      <Pressable
                        onPress={() => Linking.openURL(loc.googleMapsLink!)}
                        style={({ pressed }) => ({
                          flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                          paddingVertical: 10,
                          borderWidth: 1, borderColor: colors.textPrimary,
                          backgroundColor: 'transparent',
                          opacity: pressed ? 0.75 : 1,
                        })}
                      >
                        <MapPin size={12} color={colors.textPrimary} />
                        <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.textPrimary, letterSpacing: 2 }}>VIEW ON MAP</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          )}
          {/* Section: Meal Combos */}
          <View style={{ marginBottom: 40 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[03]</Text>
              <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>MEAL COMBOS</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
            </View>

            {/* Preselected Items Indicator */}
            {selectedMenuItems.length > 0 && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, letterSpacing: 1 }}>{selectedMenuItems.length} ITEM(S) PRESELECTED</Text>
                <Pressable onPress={() => setSelectedMenuItems([])}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textDecorationLine: 'underline' }}>CLEAR</Text>
                </Pressable>
              </View>
            )}

            {/* Budget Slider */}
            <View style={{ borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>BUDGET</Text>
                <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary }}>${comboBudget}</Text>
              </View>
              <Slider
                minimumValue={5}
                maximumValue={150}
                step={5}
                value={comboBudget}
                onValueChange={(v: number) => setComboBudget(Math.round(v))}
                minimumTrackTintColor={colors.textPrimary}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.textPrimary}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>$5</Text>
                <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>$150</Text>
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
                    borderColor: comboPeople === n ? colors.textPrimary : colors.border,
                    backgroundColor: comboPeople === n ? colors.textPrimary : colors.background,
                  }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: comboPeople === n ? colors.background : colors.textSecondary, letterSpacing: 2 }}>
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
                borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary,
                paddingVertical: 16, alignItems: 'center', flexDirection: 'row',
                justifyContent: 'center', gap: 8,
                shadowColor: colors.textPrimary, shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1, shadowRadius: 0,
                opacity: comboState === 'loading' ? 0.6 : 1,
              }}
            >
              {comboState === 'loading' ? (
                <ActivityIndicator size="small" color={colors.background} />
              ) : (
                <Sparkles size={14} color={colors.background} />
              )}
              <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: colors.background, textTransform: 'uppercase', letterSpacing: 4 }}>
                {comboState === 'loading' ? 'GENERATING...' : 'GET COMBOS'}
              </Text>
            </Pressable>

            {/* Error State */}
            {comboState === 'error' && (
              <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 16, marginTop: 8 }}>
                <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textPrimary, textAlign: 'center' }}>ERROR: {comboError}</Text>
              </View>
            )}

            {/* Combo Results */}
            {comboState === 'ready' && combos.map((combo, i) => (
              <View key={i} style={{
                borderWidth: 1, borderColor: colors.border, marginTop: 12,
                shadowColor: colors.textPrimary, shadowOffset: { width: 4, height: 4 },
                shadowOpacity: 1, shadowRadius: 0,
              }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <Utensils size={12} color={colors.textPrimary} />
                    <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', flex: 1 }} numberOfLines={1}>{combo.combo_name}</Text>
                  </View>
                  <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, marginLeft: 8 }}>${combo.combo_total.toFixed(2)}</Text>
                </View>
                {combo.items.map((item, j) => (
                  <View key={j} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: j < combo.items.length - 1 ? 1 : 0, borderBottomColor: '#1a1a1a' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      {item.is_extra && <Text style={{ fontFamily: mono, fontSize: 8, color: colors.textSecondary, borderWidth: 1, borderColor: colors.textSecondary, paddingHorizontal: 4, paddingVertical: 1 }}>ADD</Text>}
                      <Text style={{ fontFamily: mono, fontSize: 11, color: item.is_extra ? colors.textSecondary : colors.textPrimary, flex: 1 }} numberOfLines={1}>{item.dish}</Text>
                    </View>
                    <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginLeft: 8 }}>${item.price.toFixed(2)}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>

          {/* ── [04] REVIEWS ──────────────────────────── */}
          <View style={{ marginBottom: 40 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>[04]</Text>
              <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase', letterSpacing: 2 }}>REVIEWS</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>
                {reviews.length === 0 ? 'NO REVIEWS YET' : `★ ${computeAvgRating(reviews)}  (${reviews.length})`}
              </Text>
            </View>

            {/* Write a review */}
            {user ? (
              <View style={{ marginBottom: 16 }}>
                {!reviewFormVisible && !myReview ? (
                  <Pressable
                    onPress={() => setReviewFormVisible(true)}
                    style={{ borderWidth: 1, borderColor: colors.textPrimary, paddingVertical: 14, alignItems: 'center' }}>
                    <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.textPrimary, letterSpacing: 2 }}>+ WRITE A REVIEW</Text>
                  </Pressable>
                ) : (
                  <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 16, gap: 12 }}>
                    {/* Star picker */}
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>YOUR RATING</Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[1,2,3,4,5].map(s => (
                        <Pressable key={s} onPress={() => setReviewRating(s)} style={{ padding: 4 }}>
                          <Text style={{ fontSize: 24, opacity: s <= reviewRating ? 1 : 0.25 }}>★</Text>
                        </Pressable>
                      ))}
                    </View>
                    {/* Body */}
                    <TextInput
                      placeholder="TELL OTHERS WHAT YOU THOUGHT..."
                      placeholderTextColor={colors.textSecondary}
                      value={reviewBody}
                      onChangeText={setReviewBody}
                      multiline
                      numberOfLines={3}
                      style={{
                        fontFamily: mono, fontSize: 11, color: colors.textPrimary,
                        borderWidth: 1, borderColor: colors.border,
                        padding: 10, minHeight: 72, textAlignVertical: 'top',
                      }}
                    />
                    {/* Actions */}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable
                        onPress={async () => {
                          if (reviewRating === 0) return;
                          setReviewSubmitting(true);
                          try {
                            const saved = await submitReview(restaurant!.slug, reviewRating, reviewBody);
                            setMyReview(saved);
                            setReviewFormVisible(false);
                            const fresh = await getReviews(restaurant!.slug);
                            setReviews(fresh);
                          } catch { /* silent */ }
                          finally { setReviewSubmitting(false); }
                        }}
                        disabled={reviewRating === 0 || reviewSubmitting}
                        style={({ pressed }) => ({
                          flex: 1, paddingVertical: 12, alignItems: 'center',
                          borderWidth: 1, borderColor: colors.textPrimary,
                          backgroundColor: colors.textPrimary,
                          opacity: (reviewRating === 0 || reviewSubmitting || pressed) ? 0.6 : 1,
                        })}
                      >
                        {reviewSubmitting
                          ? <ActivityIndicator size="small" color={colors.background} />
                          : <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>{myReview ? 'UPDATE' : 'SUBMIT'}</Text>
                        }
                      </Pressable>
                      <Pressable
                        onPress={() => { setReviewFormVisible(false); if (myReview) { setReviewRating(myReview.rating); setReviewBody(myReview.body ?? ''); } }}
                        style={{ flex: 1, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border }}>
                        <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, letterSpacing: 2 }}>CANCEL</Text>
                      </Pressable>
                    </View>
                    {myReview && (
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textAlign: 'center' }}>
                        You reviewed this place · <Text style={{ textDecorationLine: 'underline' }} onPress={() => setReviewFormVisible(true)}>EDIT</Text>
                      </Text>
                    )}
                  </View>
                )}
                {myReview && !reviewFormVisible && (
                  <View style={{ borderWidth: 1, borderColor: colors.border, padding: 12, marginTop: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>YOUR REVIEW</Text>
                      <Text style={{ fontFamily: mono, fontSize: 14, color: colors.textPrimary, marginTop: 4 }}>{'★'.repeat(myReview.rating)}{'☆'.repeat(5 - myReview.rating)}</Text>
                      {myReview.body ? <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginTop: 4 }}>{myReview.body}</Text> : null}
                    </View>
                    <Pressable onPress={() => { setReviewFormVisible(true); }}>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, textDecorationLine: 'underline' }}>EDIT</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ) : (
              <Pressable
                onPress={() => router.push('/settings')}
                style={{ borderWidth: 1, borderColor: colors.border, padding: 16, alignItems: 'center', marginBottom: 16 }}>
                <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 }}>
                  SIGN IN TO LEAVE A REVIEW
                </Text>
              </Pressable>
            )}

            {/* Review list */}
            {reviews.filter(r => r.id !== myReview?.id).slice(0, 5).map((r) => (
              <View key={r.id} style={{ borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={{ fontFamily: mono, fontSize: 14, color: colors.textPrimary }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
                  <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>
                    {new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()}
                  </Text>
                </View>
                {r.body ? (
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, lineHeight: 18 }}>{r.body}</Text>
                ) : (
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.border, fontStyle: 'italic' }}>No comment left.</Text>
                )}
              </View>
            ))}
            {reviews.length === 0 && (
              <Text style={{ fontFamily: mono, fontSize: 11, color: colors.border, textAlign: 'center', marginTop: 8 }}>NO REVIEWS YET. BE THE FIRST.</Text>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Sticky bottom CTA */}
      {(primaryPhone || primaryMapsLink) && (
        <View style={{
          position: 'absolute', bottom: 0, left: 0, right: 0,
          backgroundColor: colors.background,
          borderTopWidth: 1, borderTopColor: colors.textPrimary,
          flexDirection: 'row', padding: 12, gap: 8,
        }}>
          {primaryPhone ? (
            <Pressable
              onPress={() => Linking.openURL(`tel:${primaryPhone}`)}
              style={({ pressed }) => ({
                flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                paddingVertical: 16,
                borderWidth: 2, borderColor: colors.textPrimary,
                backgroundColor: colors.textPrimary,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Phone size={16} color={colors.background} />
              <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: '900', color: colors.background, letterSpacing: 3 }}>CALL TO RESERVE</Text>
            </Pressable>
          ) : primaryMapsLink ? (
            <Pressable
              onPress={() => Linking.openURL(primaryMapsLink)}
              style={({ pressed }) => ({
                flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                paddingVertical: 16,
                borderWidth: 2, borderColor: colors.textPrimary,
                backgroundColor: colors.textPrimary,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <MapPin size={16} color={colors.background} />
              <Text style={{ fontFamily: mono, fontSize: 13, fontWeight: '900', color: colors.background, letterSpacing: 3 }}>VIEW ON MAPS</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}
