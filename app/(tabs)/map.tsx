import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, ActivityIndicator, FlatList, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Search, Star, Navigation, Bookmark, X, Utensils, DollarSign, ChevronDown, MapPin, Locate, Radar, Heart, Sparkles } from 'lucide-react-native';
import { getAllRestaurants, getMapLocations, getDistanceKm, type MapLocation, type RestaurantListItem } from '@/lib/restaurants';
import { generateRestaurantCombos, generateDateIdeas, type MealOption, type DateIdea } from '@/lib/ai-planner';
import { MapView, Marker } from '@/components/MapView';
import { WebSafeSlider } from '@/components/WebSafeSlider';
import * as Location from 'expo-location';
import { useTheme } from '@/context/ThemeContext';
import { blurActiveElementWeb } from '@/lib/web-a11y';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

export default function InteractiveMapScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const [locations, setLocations] = useState<MapLocation[]>([]);
  const [allRestaurants, setAllRestaurants] = useState<RestaurantListItem[]>([]);
  const [search, setSearch] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [previewLoc, setPreviewLoc] = useState<MapLocation | null>(null);

  // Bottom sheet state
  const [selectedRestaurant, setSelectedRestaurant] = useState<RestaurantListItem | null>(null);
  const [comboBudget, setComboBudget] = useState(30);
  const [comboPeople, setComboPeople] = useState(2);
  const [comboState, setComboState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [combos, setCombos] = useState<MealOption[]>([]);
  const [comboError, setComboError] = useState('');

  // User location & radius
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [radiusKm, setRadiusKm] = useState(3); // default 3 km
  const [showRadiusControl, setShowRadiusControl] = useState(false);
  const [locating, setLocating] = useState(false);

  // Date ideas state
  const [showDateSheet, setShowDateSheet] = useState(false);
  const [dateBudget, setDateBudget] = useState(50);
  const [datePeople, setDatePeople] = useState(2);
  const [dateStops, setDateStops] = useState(2);
  const [dateState, setDateState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [dateIdeas, setDateIdeas] = useState<DateIdea[]>([]);
  const [dateError, setDateError] = useState('');

  // Map ref for programmatic moves (avoids region feedback loop / glitching)
  const mapRef = useRef<any>(null);

  const initialRegion = {
    latitude: -17.8292,
    longitude: 31.0522,
    latitudeDelta: 0.1,
    longitudeDelta: 0.1,
  };

  const animateTo = useCallback((lat: number, lng: number, delta = 0.02) => {
    if (Platform.OS === 'web') {
      // Web MapView doesn't use ref — it listens to region prop changes
      // We handle this via a light state that only updates on explicit navigate
      setWebRegion({ latitude: lat, longitude: lng, latitudeDelta: delta, longitudeDelta: delta });
    } else {
      mapRef.current?.animateToRegion({
        latitude: lat,
        longitude: lng,
        latitudeDelta: delta,
        longitudeDelta: delta,
      }, 400);
    }
  }, []);

  // Light region state only for web (Leaflet panning)
  const [webRegion, setWebRegion] = useState(initialRegion);

  useEffect(() => {
    getMapLocations().then(setLocations);
    getAllRestaurants().then(setAllRestaurants);
  }, []);

  // Filter suggestions as user types
  const suggestions = useMemo(() => {
    if (!search.trim() || search.length < 2) return [];
    const q = search.toLowerCase();
    return allRestaurants
      .filter(r => r.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [search, allRestaurants]);

  // Filter map markers by search AND radius
  const filtered = useMemo(() => {
    let result = locations;

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(l => l.name.toLowerCase().includes(q));
    }

    if (userLocation && showRadiusControl) {
      result = result.filter(l => {
        const dist = getDistanceKm(userLocation.latitude, userLocation.longitude, l.lat, l.lng);
        return dist <= radiusKm;
      });
    }

    return result;
  }, [locations, search, userLocation, radiusKm, showRadiusControl]);

  // Count of nearby locations
  const nearbyCount = filtered.length;

  function requestLocation() {
    setLocating(true);

    if (Platform.OS === 'web') {
      // Web: use browser geolocation API
      if (!navigator.geolocation) { setLocating(false); return; }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setUserLocation(loc);
          animateTo(loc.latitude, loc.longitude, 0.05);
          setShowRadiusControl(true);
          setLocating(false);
        },
        () => setLocating(false),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      // Native: use expo-location
      (async () => {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') { setLocating(false); return; }
          const position = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });
          const loc = { latitude: position.coords.latitude, longitude: position.coords.longitude };
          setUserLocation(loc);
          animateTo(loc.latitude, loc.longitude, 0.05);
          setShowRadiusControl(true);
        } catch (_) {}
        setLocating(false);
      })();
    }
  }

  function selectRestaurant(restaurant: RestaurantListItem) {
    blurActiveElementWeb();
    setSearch(restaurant.name);
    setShowSuggestions(false);
    setPreviewLoc(null);
    setSelectedRestaurant(restaurant);
    setCombos([]);
    setComboState('idle');
    setComboError('');

    // Try to center map on this restaurant
    const loc = locations.find(l => l.name === restaurant.name);
    if (loc) {
      animateTo(loc.lat, loc.lng, 0.02);
    }
  }

  function onPinPress(loc: MapLocation) {
    setPreviewLoc(loc);
    animateTo(loc.lat, loc.lng, 0.02);
  }

  function openComboSheet() {
    if (!previewLoc) return;
    const r = allRestaurants.find(r => r.name === previewLoc.name);
    if (r) {
      setPreviewLoc(null);
      selectRestaurant(r);
    }
  }

  async function fetchCombos() {
    if (!selectedRestaurant) return;
    setComboState('loading');
    setComboError('');
    try {
      const result = await generateRestaurantCombos(selectedRestaurant.name, comboBudget, comboPeople);
      setCombos(result);
      setComboState('ready');
    } catch (err: any) {
      setComboError(err?.message ?? 'Something went wrong');
      setComboState('error');
    }
  }

  function closeSheet() {
    blurActiveElementWeb();
    setSelectedRestaurant(null);
    setCombos([]);
    setComboState('idle');
  }

  // ─── Date Ideas ───────────────────────────────────────────────────────

  function openDateSheet() {
    blurActiveElementWeb();
    setShowDateSheet(true);
    setDateState('idle');
    setDateIdeas([]);
    setDateError('');
  }

  function closeDateSheet() {
    blurActiveElementWeb();
    setShowDateSheet(false);
    setDateIdeas([]);
    setDateState('idle');
  }

  async function fetchDateIdeas() {
    setDateState('loading');
    setDateError('');
    try {
      const nearbyVenues = filtered.map(loc => ({
        name: loc.name,
        type: loc.type,
        price: loc.price,
      }));
      const ideas = await generateDateIdeas(nearbyVenues, dateBudget, datePeople, dateStops);
      setDateIdeas(ideas);
      setDateState('ready');
    } catch (err: any) {
      setDateError(err?.message ?? 'Something went wrong');
      setDateState('error');
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Map */}
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        initialRegion={initialRegion}
        {...(Platform.OS === 'web' ? { region: webRegion } : {})}
        mapType="standard"
        userLocation={userLocation}
        radiusMeters={showRadiusControl ? radiusKm * 1000 : undefined}
      >
        {filtered.map((loc) => (
          <Marker
            key={loc.id}
            coordinate={{ latitude: loc.lat, longitude: loc.lng }}
            title={Platform.OS === 'web' ? loc.name : undefined}
            description={Platform.OS === 'web' ? `${loc.type} • ${loc.price}` : undefined}
            onPress={() => {
              if (Platform.OS === 'web') {
                const r = allRestaurants.find(r => r.name === loc.name);
                if (r) {
                  setPreviewLoc(null);
                  selectRestaurant(r);
                }
              } else {
                onPinPress(loc);
              }
            }}
          />
        ))}
      </MapView>

      {/* Header Badge */}
      <View style={{ position: 'absolute', top: 48, left: 16, flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 20 }}>
        {userLocation && (
          <View style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.background, paddingHorizontal: 8, paddingVertical: 4 }}>
            <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textPrimary, letterSpacing: 2 }}>GPS: ACTIVE</Text>
          </View>
        )}
      </View>

      {/* Search Overlay */}
      <View style={{ position: 'absolute', top: 92, left: 16, right: 16, zIndex: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.95)', borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 12, paddingVertical: 10 }}>
          <Search size={16} color={colors.textPrimary} />
          <TextInput
            style={{ flex: 1, marginLeft: 8, color: colors.textPrimary, fontFamily: mono, fontSize: 12 }}
            placeholder="SEARCH RESTAURANTS..."
            placeholderTextColor={colors.textSecondary}
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
          />
          {search.length > 0 && (
            <Pressable onPress={() => { setSearch(''); setShowSuggestions(false); }}>
              <X size={14} color={colors.textPrimary} />
            </Pressable>
          )}
        </View>

        {/* Suggestions Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <View style={{ backgroundColor: colors.background, borderWidth: 1, borderColor: colors.textPrimary, borderTopWidth: 0, overflow: 'hidden' }}>
            {suggestions.map((r, idx) => (
              <Pressable
                key={r.id}
                onPress={() => selectRestaurant(r)}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10,
                  borderBottomWidth: idx < suggestions.length - 1 ? 1 : 0, borderBottomColor: colors.border,
                }}
              >
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary }}>▸</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textPrimary, fontWeight: '700' }} numberOfLines={1}>{r.name}</Text>
                  <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }} numberOfLines={1}>{r.location}</Text>
                </View>
                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary }}>{r.rating.toFixed(1)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* Radius Control Panel */}
      {showRadiusControl && userLocation && (
        <View style={{ position: 'absolute', top: 140, left: 16, right: 16, zIndex: 20 }}>
          <View style={{ backgroundColor: 'rgba(0,0,0,0.95)', borderWidth: 1, borderColor: colors.textPrimary, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Radar size={14} color={colors.textPrimary} />
                <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textPrimary, fontWeight: '700', textTransform: 'uppercase' }}>Radius</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary }}>{radiusKm} KM</Text>
                <Pressable onPress={() => setShowRadiusControl(false)}>
                  <X size={14} color={colors.textPrimary} />
                </Pressable>
              </View>
            </View>
            <WebSafeSlider
              minimumValue={0.5}
              maximumValue={15}
              step={0.5}
              value={radiusKm}
              onValueChange={setRadiusKm}
              minimumTrackTintColor={colors.textPrimary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.textPrimary}
              style={{ width: '100%', height: 32 }}
            />
            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, textAlign: 'center' }}>
              {nearbyCount} SPOT{nearbyCount !== 1 ? 'S' : ''} IN RANGE
            </Text>
            {nearbyCount > 0 && (
              <Pressable
                onPress={openDateSheet}
                style={{ marginTop: 10, borderWidth: 1, borderColor: colors.textPrimary, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.textPrimary }}
              >
                <Heart size={14} color={colors.background} />
                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, textTransform: 'uppercase', letterSpacing: 2 }}>
                  DATE PLANNER
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Floating Actions */}
      <View style={{ position: 'absolute', right: 16, bottom: 100, gap: 8, zIndex: 10 }}>
        <Pressable
          onPress={requestLocation}
          style={{
            width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
            borderWidth: 1, borderColor: colors.textPrimary,
            backgroundColor: userLocation ? colors.textPrimary : colors.background,
          }}
        >
          {locating ? (
            <ActivityIndicator size="small" color={userLocation ? colors.background : colors.textPrimary} />
          ) : (
            <Locate size={18} color={userLocation ? colors.background : colors.textPrimary} />
          )}
        </Pressable>
        {userLocation && (
          <Pressable
            onPress={() => setShowRadiusControl(!showRadiusControl)}
            style={{
              width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
              borderWidth: 1, borderColor: colors.textPrimary,
              backgroundColor: showRadiusControl ? colors.textPrimary : colors.background,
            }}
          >
            <Radar size={18} color={showRadiusControl ? colors.background : colors.textPrimary} />
          </Pressable>
        )}
        <Pressable style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.background }}>
          <Navigation size={18} color={colors.textPrimary} />
        </Pressable>
        <Pressable style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.background }}>
          <Bookmark size={18} color={colors.textPrimary} />
        </Pressable>
      </View>

      {/* Floating Preview Card */}
      {previewLoc && !selectedRestaurant && (
        <View style={{ position: 'absolute', bottom: 100, left: 16, right: 72, zIndex: 20 }}>
          <Pressable
            onPress={openComboSheet}
            style={{
              borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.background,
              shadowColor: colors.textPrimary, shadowOffset: { width: 6, height: 6 }, shadowOpacity: 1, shadowRadius: 0, elevation: 8,
            }}
          >
            <View style={{ padding: 16 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }} numberOfLines={1}>
                    {previewLoc.name}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 6, paddingVertical: 2, letterSpacing: 1 }}>
                      {previewLoc.type.toUpperCase()}
                    </Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>{previewLoc.price}</Text>
                    <Pressable onPress={() => router.push(`/restaurant/${previewLoc.slug}`)}>
                      <Text style={{ fontFamily: mono, fontSize: 10, color: colors.background, backgroundColor: colors.textPrimary, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 6, paddingVertical: 2, letterSpacing: 1, overflow: 'hidden' }}>
                        MENU &rarr;
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <Pressable onPress={() => setPreviewLoc(null)} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 4 }}>
                  <X size={12} color={colors.textPrimary} />
                </Pressable>
              </View>
              <Pressable
                onPress={openComboSheet}
                style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingVertical: 10, marginTop: 12, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}
              >
                <Utensils size={12} color={colors.background} />
                <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>
                  MEAL COMBOS
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </View>
      )}

      {/* Bottom Sheet — Restaurant Meal Combos */}
      {selectedRestaurant && !showDateSheet && (
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 30, maxHeight: '68%', borderTopWidth: 1, borderTopColor: colors.textPrimary }}>
          <View style={{ backgroundColor: colors.background }}>
            {/* Handle */}
            <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 6 }}>
              <View style={{ width: 40, height: 2, backgroundColor: colors.textPrimary }} />
            </View>

            <ScrollView style={{ paddingHorizontal: 16 }} contentContainerStyle={{ paddingBottom: 100 }}>
              {/* Header */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ fontFamily: mono, fontSize: 16, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }} numberOfLines={1}>
                    {selectedRestaurant.name}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 6, paddingVertical: 2 }}>
                      ★ {selectedRestaurant.rating.toFixed(1)}
                    </Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>{selectedRestaurant.priceLevel}</Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }} numberOfLines={1}>{selectedRestaurant.location}</Text>
                  </View>
                </View>
                <Pressable onPress={closeSheet} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 6 }}>
                  <X size={14} color={colors.textPrimary} />
                </Pressable>
              </View>

              {/* Budget & People Controls */}
              <View style={{ borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>MEAL BUDGET</Text>
                  <Text style={{ fontFamily: mono, fontSize: 28, fontWeight: '900', color: colors.textPrimary }}>${comboBudget}</Text>
                </View>
                <WebSafeSlider
                  minimumValue={5}
                  maximumValue={150}
                  step={5}
                  value={comboBudget}
                  onValueChange={setComboBudget}
                  minimumTrackTintColor={colors.textPrimary}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.textPrimary}
                  style={{ width: '100%', height: 36 }}
                />

                {/* People toggle */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>DINING AS</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[1, 2, 3].map(n => (
                      <Pressable
                        key={n}
                        onPress={() => setComboPeople(n)}
                        style={{
                          paddingHorizontal: 14, paddingVertical: 6,
                          borderWidth: 1, borderColor: colors.textPrimary,
                          backgroundColor: comboPeople === n ? colors.textPrimary : colors.background,
                        }}
                      >
                        <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '700', color: comboPeople === n ? colors.background : colors.textPrimary }}>
                          {n === 1 ? 'SOLO' : n === 2 ? 'DUO' : 'CREW'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              {/* Generate Button */}
              {comboState !== 'loading' && (
                <Pressable
                  onPress={fetchCombos}
                  style={{ backgroundColor: colors.textPrimary, paddingVertical: 14, alignItems: 'center', marginBottom: 16, flexDirection: 'row', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.textPrimary }}
                >
                  <Sparkles size={14} color={colors.background} />
                  <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>
                    {comboState === 'ready' ? 'REGENERATE' : 'GET COMBOS'}
                  </Text>
                </Pressable>
              )}

              {/* Loading */}
              {comboState === 'loading' && (
                <View style={{ alignItems: 'center', paddingVertical: 32, marginBottom: 16 }}>
                  <ActivityIndicator size="large" color={colors.textPrimary} />
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 12, letterSpacing: 2 }}>DESIGNING COMBOS...</Text>
                </View>
              )}

              {/* Error */}
              {comboState === 'error' && (
                <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 16, marginBottom: 16, alignItems: 'center' }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textPrimary, textAlign: 'center' }}>{comboError}</Text>
                  <Pressable onPress={fetchCombos} style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingHorizontal: 20, paddingVertical: 8, marginTop: 10 }}>
                    <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.background }}>RETRY</Text>
                  </Pressable>
                </View>
              )}

              {/* Combo Results */}
              {comboState === 'ready' && combos.length > 0 && (
                <View>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2, marginBottom: 12 }}>
                    {combos.length} COMBO{combos.length !== 1 ? 'S' : ''} CURATED
                  </Text>
                  {combos.map((combo, ci) => (
                    <View key={ci} style={{ marginBottom: 12, borderWidth: 1, borderColor: colors.textPrimary, shadowColor: colors.textPrimary, shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 4 }}>
                      {/* Combo header */}
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Utensils size={12} color={colors.textPrimary} />
                          <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary }}>{combo.combo_name}</Text>
                        </View>
                        <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary }}>${combo.combo_total}</Text>
                      </View>
                      {/* Items */}
                      <View style={{ padding: 12 }}>
                        {combo.items.filter(i => !i.is_extra).map((item, ii) => (
                          <View key={ii} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3, borderBottomWidth: 1, borderBottomColor: '#1a1a1a' }}>
                            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>· {item.dish}</Text>
                            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginLeft: 8 }}>${item.price}</Text>
                          </View>
                        ))}
                        {combo.items.some(i => i.is_extra) && (
                          <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                            <Text style={{ fontFamily: mono, fontSize: 9, color: '#f87171', letterSpacing: 1, marginBottom: 4 }}>+ OVER BUDGET OPTIONAL SUGGESTIONS</Text>
                            {combo.items.filter(i => i.is_extra).map((item, ii) => (
                              <View key={ii} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
                                <Text style={{ fontFamily: mono, fontSize: 10, color: '#f87171', flex: 1 }} numberOfLines={1}>⊕ {item.dish}</Text>
                                <Text style={{ fontFamily: mono, fontSize: 10, color: '#f87171', fontWeight: '700' }}>+${item.price}</Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      )}

      {/* Bottom Sheet — Date Ideas */}
      {showDateSheet && (
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 30, maxHeight: '78%', borderTopWidth: 1, borderTopColor: colors.textPrimary }}>
          <View style={{ backgroundColor: colors.background }}>
            {/* Handle */}
            <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 6 }}>
              <View style={{ width: 40, height: 2, backgroundColor: colors.textPrimary }} />
            </View>

            <ScrollView style={{ paddingHorizontal: 16 }} contentContainerStyle={{ paddingBottom: 100 }}>
              {/* Header */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Heart size={18} color={colors.textPrimary} />
                    <Text style={{ fontFamily: mono, fontSize: 18, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }}>Date Night</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>
                      {nearbyCount} SPOT{nearbyCount !== 1 ? 'S' : ''} · {radiusKm} KM
                    </Text>
                  </View>
                </View>
                <Pressable onPress={closeDateSheet} style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 6 }}>
                  <X size={14} color={colors.textPrimary} />
                </Pressable>
              </View>

              {/* Budget & People & Stops Controls */}
              <View style={{ borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>DATE BUDGET</Text>
                  <Text style={{ fontFamily: mono, fontSize: 28, fontWeight: '900', color: colors.textPrimary }}>${dateBudget}</Text>
                </View>
                <WebSafeSlider
                  minimumValue={10}
                  maximumValue={200}
                  step={5}
                  value={dateBudget}
                  onValueChange={setDateBudget}
                  minimumTrackTintColor={colors.textPrimary}
                  maximumTrackTintColor={colors.border}
                  thumbTintColor={colors.textPrimary}
                  style={{ width: '100%', height: 36 }}
                />

                {/* People toggle */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>DINING AS</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[1, 2, 3].map(n => (
                      <Pressable
                        key={n}
                        onPress={() => setDatePeople(n)}
                        style={{
                          paddingHorizontal: 14, paddingVertical: 6,
                          borderWidth: 1, borderColor: colors.textPrimary,
                          backgroundColor: datePeople === n ? colors.textPrimary : colors.background,
                        }}
                      >
                        <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '700', color: datePeople === n ? colors.background : colors.textPrimary }}>
                          {n === 1 ? 'SOLO' : n === 2 ? 'DUO' : 'CREW'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* Stops picker */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, letterSpacing: 2 }}>STOPS</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[1, 2, 3, 4].map(n => (
                      <Pressable
                        key={n}
                        onPress={() => setDateStops(n)}
                        style={{
                          width: 36, height: 36, alignItems: 'center', justifyContent: 'center',
                          borderWidth: 1, borderColor: colors.textPrimary,
                          backgroundColor: dateStops === n ? colors.textPrimary : colors.background,
                        }}
                      >
                        <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: dateStops === n ? colors.background : colors.textPrimary }}>
                          {n}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              {/* Generate Button */}
              {dateState !== 'loading' && (
                <Pressable
                  onPress={fetchDateIdeas}
                  style={{ backgroundColor: colors.textPrimary, paddingVertical: 14, alignItems: 'center', marginBottom: 16, flexDirection: 'row', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.textPrimary }}
                >
                  <Sparkles size={14} color={colors.background} />
                  <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background, letterSpacing: 2 }}>
                    {dateState === 'ready' ? 'REGENERATE' : 'GENERATE IDEAS'}
                  </Text>
                </Pressable>
              )}

              {/* Loading */}
              {dateState === 'loading' && (
                <View style={{ alignItems: 'center', paddingVertical: 32, marginBottom: 16 }}>
                  <ActivityIndicator size="large" color={colors.textPrimary} />
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textSecondary, marginTop: 12, letterSpacing: 2 }}>CURATING DATE...</Text>
                </View>
              )}

              {/* Error */}
              {dateState === 'error' && (
                <View style={{ borderWidth: 1, borderColor: colors.textPrimary, padding: 16, marginBottom: 16, alignItems: 'center' }}>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: colors.textPrimary, textAlign: 'center' }}>{dateError}</Text>
                  <Pressable onPress={fetchDateIdeas} style={{ borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingHorizontal: 20, paddingVertical: 8, marginTop: 10 }}>
                    <Text style={{ fontFamily: mono, fontSize: 10, fontWeight: '900', color: colors.background }}>RETRY</Text>
                  </Pressable>
                </View>
              )}

              {/* Date Ideas Results */}
              {dateState === 'ready' && dateIdeas.length > 0 && (
                <View>
                  {dateIdeas.map((idea, di) => (
                    <View key={di} style={{ marginBottom: 20, borderWidth: 1, borderColor: colors.textPrimary, shadowColor: colors.textPrimary, shadowOffset: { width: 4, height: 4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 4 }}>
                      {/* Idea header */}
                      <View style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary, textTransform: 'uppercase' }}>{idea.idea_title}</Text>
                            <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, fontStyle: 'italic', marginTop: 2 }}>{idea.tagline}</Text>
                          </View>
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textPrimary, borderWidth: 1, borderColor: colors.textPrimary, paddingHorizontal: 6, paddingVertical: 2, letterSpacing: 1 }}>
                              {idea.vibe?.toUpperCase()}
                            </Text>
                            <Text style={{ fontFamily: mono, fontSize: 14, fontWeight: '900', color: colors.textPrimary }}>${idea.total_estimated_spend}</Text>
                          </View>
                        </View>
                      </View>

                      {/* Stops */}
                      <View style={{ padding: 12 }}>
                        {idea.stops.map((stop, si) => (
                          <View key={si} style={{ flexDirection: 'row', marginBottom: 16 }}>
                            {/* Timeline rail */}
                            <View style={{ alignItems: 'center', marginRight: 12, width: 28 }}>
                              <View style={{ width: 28, height: 28, backgroundColor: colors.textPrimary, alignItems: 'center', justifyContent: 'center' }}>
                                <Text style={{ fontFamily: mono, fontSize: 11, fontWeight: '900', color: colors.background }}>{si + 1}</Text>
                              </View>
                              {si < idea.stops.length - 1 && (
                                <View style={{ width: 1, flex: 1, backgroundColor: colors.border, marginTop: 4 }} />
                              )}
                            </View>

                            {/* Stop content */}
                            <View style={{ flex: 1, paddingBottom: 4 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                <Text style={{ fontFamily: mono, fontSize: 12, fontWeight: '700', color: colors.textPrimary, textTransform: 'uppercase' }}>{stop.venue}</Text>
                                <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, fontWeight: '700' }}>${stop.estimated_cost_usd}</Text>
                              </View>
                              <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary, marginBottom: 8 }}>{stop.activity}</Text>

                              {/* Meal options */}
                              {stop.meal_options && stop.meal_options.length > 0 && (
                                <View style={{ gap: 6 }}>
                                  {stop.meal_options.map((mo, mi) => (
                                    <View key={mi} style={{ borderWidth: 1, borderColor: colors.border, padding: 10 }}>
                                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                                        <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, fontWeight: '700' }}>{mo.combo_name}</Text>
                                        <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textPrimary, fontWeight: '900' }}>${mo.combo_total}</Text>
                                      </View>
                                      {mo.items.filter(i => !i.is_extra).map((item, ii) => (
                                        <View key={ii} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 1 }}>
                                          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>· {item.dish}</Text>
                                          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary }}>${item.price}</Text>
                                        </View>
                                      ))}
                                      {mo.items.some(i => i.is_extra) && (
                                        <View style={{ marginTop: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.border }}>
                                          <Text style={{ fontFamily: mono, fontSize: 8, color: '#f87171', letterSpacing: 1, marginBottom: 2 }}>OVER BUDGET SUGGESTIONS</Text>
                                          {mo.items.filter(i => i.is_extra).map((item, ii) => (
                                            <View key={ii} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 1 }}>
                                              <Text style={{ fontFamily: mono, fontSize: 9, color: '#f87171', flex: 1 }} numberOfLines={1}>⊕ {item.dish}</Text>
                                              <Text style={{ fontFamily: mono, fontSize: 9, color: '#f87171', fontWeight: '700' }}>+${item.price}</Text>
                                            </View>
                                          ))}
                                        </View>
                                      )}
                                    </View>
                                  ))}
                                </View>
                              )}
                            </View>
                          </View>
                        ))}
                      </View>

                      {/* Pro tip */}
                      {idea.pro_tip && (
                        <View style={{ marginHorizontal: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.border, padding: 10 }}>
                          <Text style={{ fontFamily: mono, fontSize: 9, color: colors.textSecondary, letterSpacing: 1, marginBottom: 4 }}>// PRO TIP</Text>
                          <Text style={{ fontFamily: mono, fontSize: 10, color: colors.textSecondary }}>{idea.pro_tip}</Text>
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
}
