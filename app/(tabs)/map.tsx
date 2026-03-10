import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, ActivityIndicator, FlatList, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Search, Star, Navigation, Bookmark, X, Utensils, DollarSign, ChevronDown, MapPin, Locate, Radar, Heart, Sparkles } from 'lucide-react-native';
import { getAllRestaurants, getMapLocations, getDistanceKm, type MapLocation, type RestaurantListItem } from '@/lib/restaurants';
import { generateRestaurantCombos, generateDateIdeas, type MealOption, type DateIdea } from '@/lib/ai-planner';
import { MapView, Marker } from '@/components/MapView';
import Slider from '@react-native-community/slider';
import * as Location from 'expo-location';

export default function InteractiveMapScreen() {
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
    setSelectedRestaurant(null);
    setCombos([]);
    setComboState('idle');
  }

  // ─── Date Ideas ───────────────────────────────────────────────────────

  function openDateSheet() {
    setShowDateSheet(true);
    setDateState('idle');
    setDateIdeas([]);
    setDateError('');
  }

  function closeDateSheet() {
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
    <View className="flex-1 bg-background-dark">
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

      {/* Search Overlay + Auto-suggest */}
      <View className="absolute top-14 left-4 right-4 z-20">
        <View className="flex-row items-center bg-background-dark/95 rounded-2xl border border-white/10 px-4 py-3">
          <Search size={18} color="#92c9a4" />
          <TextInput
            className="flex-1 ml-2 text-white text-sm"
            placeholder="Search restaurants..."
            placeholderTextColor="#92c9a4"
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
          />
          {search.length > 0 && (
            <Pressable onPress={() => { setSearch(''); setShowSuggestions(false); }}>
              <X size={16} color="#92c9a4" />
            </Pressable>
          )}
        </View>

        {/* Suggestions Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <View className="bg-surface-dark rounded-2xl border border-white/10 mt-1 overflow-hidden">
            {suggestions.map((r, idx) => (
              <Pressable
                key={r.id}
                onPress={() => selectRestaurant(r)}
                className={`flex-row items-center gap-3 px-4 py-3 ${idx < suggestions.length - 1 ? 'border-b border-white/5' : ''}`}
              >
                <MapPin size={14} color="#13ec5b" />
                <View className="flex-1">
                  <Text className="text-white text-sm font-medium" numberOfLines={1}>{r.name}</Text>
                  <Text className="text-text-muted text-xs" numberOfLines={1}>{r.location}</Text>
                </View>
                <View className="flex-row items-center gap-1">
                  <Star size={10} color="#fcd116" fill="#fcd116" />
                  <Text className="text-xs text-white">{r.rating.toFixed(1)}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* Radius Control Panel */}
      {showRadiusControl && userLocation && (
        <View className="absolute top-28 left-4 right-4 z-20">
          <View className="bg-background-dark/95 rounded-2xl border border-white/10 px-4 py-3">
            <View className="flex-row items-center justify-between mb-1">
              <View className="flex-row items-center gap-2">
                <Radar size={14} color="#4285F4" />
                <Text className="text-white text-sm font-semibold">Nearby radius</Text>
              </View>
              <View className="flex-row items-center gap-3">
                <Text className="text-primary font-bold text-sm">{radiusKm} km</Text>
                <Pressable onPress={() => setShowRadiusControl(false)}>
                  <X size={14} color="#92c9a4" />
                </Pressable>
              </View>
            </View>
            <Slider
              minimumValue={0.5}
              maximumValue={15}
              step={0.5}
              value={radiusKm}
              onValueChange={setRadiusKm}
              minimumTrackTintColor="#4285F4"
              maximumTrackTintColor="#1a2f23"
              thumbTintColor="#4285F4"
              style={{ width: '100%', height: 32 }}
            />
            <Text className="text-text-muted text-xs text-center">
              {nearbyCount} spot{nearbyCount !== 1 ? 's' : ''} within {radiusKm} km
            </Text>
            {/* Plan a Date button */}
            {nearbyCount > 0 && (
              <Pressable
                onPress={openDateSheet}
                className="mt-3 bg-pink-600 rounded-xl py-2.5 flex-row items-center justify-center gap-2"
              >
                <Heart size={16} color="#ffffff" />
                <Text className="text-white font-bold text-sm">Plan a Date Nearby</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Floating Actions */}
      <View className="absolute right-4 bottom-24 gap-3" style={{ zIndex: 10 }}>
        <Pressable
          onPress={requestLocation}
          className={`h-12 w-12 items-center justify-center rounded-full border border-white/10 ${
            userLocation ? 'bg-[#4285F4]' : 'bg-background-dark/90'
          }`}
        >
          {locating ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Locate size={20} color="#ffffff" />
          )}
        </Pressable>
        {userLocation && (
          <Pressable
            onPress={() => setShowRadiusControl(!showRadiusControl)}
            className={`h-12 w-12 items-center justify-center rounded-full border border-white/10 ${
              showRadiusControl ? 'bg-[#4285F4]' : 'bg-background-dark/90'
            }`}
          >
            <Radar size={20} color="#ffffff" />
          </Pressable>
        )}
        <Pressable className="h-12 w-12 items-center justify-center rounded-full bg-background-dark/90 border border-white/10">
          <Navigation size={20} color="#ffffff" />
        </Pressable>
        <Pressable className="h-12 w-12 items-center justify-center rounded-full bg-background-dark/90 border border-white/10">
          <Bookmark size={20} color="#ffffff" />
        </Pressable>
      </View>

      {/* Floating Preview Card */}
      {previewLoc && !selectedRestaurant && (
        <View className="absolute bottom-24 left-4 right-16" style={{ zIndex: 20 }}>
          <Pressable
            onPress={openComboSheet}
            className="rounded-2xl overflow-hidden"
            style={{ shadowColor: '#13ec5b', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 16, elevation: 8 }}
          >
            {/* Accent strip */}
            <View className="h-[3px] bg-primary" />
            <View className="bg-surface-dark p-4 border-x border-b border-white/8">
              <View className="flex-row justify-between items-start">
                <View className="flex-1 mr-3">
                  <Text className="text-white font-extrabold text-lg" style={{ letterSpacing: -0.3 }} numberOfLines={1}>
                    {previewLoc.name}
                  </Text>
                  <View className="flex-row items-center gap-2 mt-1.5">
                    <View className="bg-primary/15 rounded-full px-2.5 py-0.5">
                      <Text className="text-primary text-[10px] font-bold" style={{ letterSpacing: 1 }}>
                        {previewLoc.type.toUpperCase()}
                      </Text>
                    </View>
                    <Text className="text-text-muted text-xs font-medium">{previewLoc.price}</Text>
                  </View>
                </View>
                <Pressable onPress={() => setPreviewLoc(null)} className="bg-white/5 rounded-full p-1.5">
                  <X size={14} color="#92c9a4" />
                </Pressable>
              </View>
              <View className="bg-primary rounded-xl py-2.5 mt-3 flex-row items-center justify-center gap-2">
                <Utensils size={13} color="#112217" />
                <Text className="text-background-dark font-extrabold text-xs" style={{ letterSpacing: 0.5 }}>
                  EXPLORE MEAL COMBOS
                </Text>
              </View>
            </View>
          </Pressable>
        </View>
      )}

      {/* Bottom Sheet — Restaurant Meal Combos */}
      {selectedRestaurant && !showDateSheet && (
        <View className="absolute bottom-0 left-0 right-0 rounded-t-3xl overflow-hidden" style={{ zIndex: 30, maxHeight: '68%' }}>
          {/* Accent line */}
          <View className="h-[2px] bg-primary" />
          <View className="bg-surface-dark">
            {/* Handle */}
            <View className="items-center pt-3 pb-2">
              <View className="w-12 h-1 bg-primary/30 rounded-full" />
            </View>

            <ScrollView className="px-5 pb-8" contentContainerStyle={{ paddingBottom: 100 }}>
              {/* Header */}
              <View className="flex-row items-start justify-between mb-4">
                <View className="flex-1 mr-3">
                  <Text className="text-white font-extrabold text-xl" style={{ letterSpacing: -0.5 }} numberOfLines={1}>
                    {selectedRestaurant.name}
                  </Text>
                  <View className="flex-row items-center gap-1.5 mt-2 flex-wrap">
                    <View className="flex-row items-center bg-accent-yellow/15 rounded-full px-2.5 py-0.5 gap-1">
                      <Star size={10} color="#fcd116" fill="#fcd116" />
                      <Text className="text-accent-yellow text-[11px] font-bold">{selectedRestaurant.rating.toFixed(1)}</Text>
                    </View>
                    <View className="bg-white/5 rounded-full px-2.5 py-0.5">
                      <Text className="text-text-muted text-[11px] font-medium">{selectedRestaurant.priceLevel}</Text>
                    </View>
                    <View className="bg-white/5 rounded-full px-2.5 py-0.5">
                      <Text className="text-text-muted text-[11px]" numberOfLines={1}>{selectedRestaurant.location}</Text>
                    </View>
                  </View>
                </View>
                <Pressable onPress={closeSheet} className="bg-white/5 rounded-full p-2 mt-0.5">
                  <X size={16} color="#92c9a4" />
                </Pressable>
              </View>

              {/* Budget & People Controls */}
              <View className="bg-background-dark/60 rounded-2xl p-4 mb-4 border border-white/5">
                <View className="flex-row justify-between items-end mb-3">
                  <Text className="text-text-muted text-[10px] font-bold" style={{ letterSpacing: 1.5 }}>MEAL BUDGET</Text>
                  <View className="flex-row items-baseline">
                    <Text className="text-primary/60 text-lg font-medium">$</Text>
                    <Text className="text-primary font-extrabold text-3xl" style={{ letterSpacing: -1 }}>{comboBudget}</Text>
                  </View>
                </View>
                <Slider
                  minimumValue={5}
                  maximumValue={150}
                  step={5}
                  value={comboBudget}
                  onValueChange={setComboBudget}
                  minimumTrackTintColor="#13ec5b"
                  maximumTrackTintColor="#1a2f23"
                  thumbTintColor="#13ec5b"
                  style={{ width: '100%', height: 36 }}
                />

                {/* People toggle */}
                <View className="flex-row items-center justify-between mt-4">
                  <Text className="text-text-muted text-[10px] font-bold" style={{ letterSpacing: 1.5 }}>DINING AS</Text>
                  <View className="flex-row gap-1.5">
                    {[1, 2, 3].map(n => (
                      <Pressable
                        key={n}
                        onPress={() => setComboPeople(n)}
                        className={`px-4 py-1.5 rounded-full ${comboPeople === n ? 'bg-primary' : 'bg-white/5 border border-white/10'}`}
                      >
                        <Text className={`text-xs font-bold ${comboPeople === n ? 'text-background-dark' : 'text-text-muted'}`}>
                          {n === 1 ? 'Solo' : n === 2 ? 'Couple' : 'Group'}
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
                  className="bg-primary rounded-2xl py-3.5 items-center mb-4 flex-row justify-center gap-2"
                  style={{ shadowColor: '#13ec5b', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 6 }}
                >
                  <Sparkles size={15} color="#112217" />
                  <Text className="text-background-dark font-extrabold text-sm" style={{ letterSpacing: 0.3 }}>
                    {comboState === 'ready' ? 'REGENERATE COMBOS' : 'GET MEAL COMBOS'}
                  </Text>
                </Pressable>
              )}

              {/* Loading */}
              {comboState === 'loading' && (
                <View className="items-center py-8 mb-4">
                  <ActivityIndicator size="large" color="#13ec5b" />
                  <Text className="text-text-muted text-sm mt-3 font-medium">Designing your combos…</Text>
                </View>
              )}

              {/* Error */}
              {comboState === 'error' && (
                <View className="bg-red-500/10 rounded-2xl p-4 mb-4 items-center border border-red-500/20">
                  <Text className="text-red-400 text-sm text-center">{comboError}</Text>
                  <Pressable onPress={fetchCombos} className="bg-primary rounded-xl px-5 py-2 mt-3">
                    <Text className="text-background-dark font-bold text-xs">Retry</Text>
                  </Pressable>
                </View>
              )}

              {/* Combo Results */}
              {comboState === 'ready' && combos.length > 0 && (
                <View>
                  <Text className="text-text-muted text-[10px] font-bold mb-3" style={{ letterSpacing: 1.5 }}>
                    {combos.length} COMBO{combos.length !== 1 ? 'S' : ''} CURATED
                  </Text>
                  {combos.map((combo, ci) => (
                    <View key={ci} className="mb-3 rounded-2xl overflow-hidden border border-white/5">
                      {/* Combo header */}
                      <View className="bg-primary/8 px-4 py-3 flex-row justify-between items-center">
                        <View className="flex-row items-center gap-2">
                          <View className="bg-primary/20 rounded-full p-1.5">
                            <Utensils size={11} color="#13ec5b" />
                          </View>
                          <Text className="text-white font-bold text-sm">{combo.combo_name}</Text>
                        </View>
                        <View className="bg-primary/20 rounded-full px-3 py-1">
                          <Text className="text-primary font-extrabold text-sm">${combo.combo_total}</Text>
                        </View>
                      </View>
                      {/* Items */}
                      <View className="bg-black/20 px-4 py-2.5">
                        {combo.items.filter(i => !i.is_extra).map((item, ii) => (
                          <View key={ii} className="flex-row justify-between items-center py-1.5 border-b border-white/5">
                            <View className="flex-row items-center gap-2 flex-1">
                              <View className="w-1 h-1 rounded-full bg-primary/50" />
                              <Text className="text-white/80 text-xs flex-1" numberOfLines={1}>{item.dish}</Text>
                            </View>
                            <Text className="text-text-muted text-xs ml-2 font-medium">${item.price}</Text>
                          </View>
                        ))}
                        {combo.items.some(i => i.is_extra) && (
                          <View className="mt-2 pt-2 border-t border-amber-500/20">
                            <Text className="text-amber-400 text-[10px] font-bold mb-1" style={{ letterSpacing: 0.8 }}>⊕ OPTIONAL ADD-ON</Text>
                            {combo.items.filter(i => i.is_extra).map((item, ii) => (
                              <View key={ii} className="flex-row justify-between items-center py-1">
                                <View className="flex-row items-center gap-2 flex-1">
                                  <View className="w-1 h-1 rounded-full bg-amber-400/50" />
                                  <Text className="text-amber-400/80 text-xs flex-1" numberOfLines={1}>{item.dish}</Text>
                                </View>
                                <Text className="text-amber-400 text-xs font-bold ml-2">+${item.price}</Text>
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
        <View className="absolute bottom-0 left-0 right-0 rounded-t-3xl overflow-hidden" style={{ zIndex: 30, maxHeight: '78%' }}>
          {/* Accent line */}
          <View className="h-[2px] bg-pink-500" />
          <View className="bg-surface-dark">
            {/* Handle */}
            <View className="items-center pt-3 pb-2">
              <View className="w-12 h-1 bg-pink-500/30 rounded-full" />
            </View>

            <ScrollView className="px-5 pb-8" contentContainerStyle={{ paddingBottom: 100 }}>
              {/* Header */}
              <View className="flex-row items-start justify-between mb-4">
                <View className="flex-1">
                  <View className="flex-row items-center gap-2.5">
                    <View className="bg-pink-500/15 rounded-full p-2">
                      <Heart size={16} color="#ec4899" />
                    </View>
                    <View>
                      <Text className="text-white font-extrabold text-xl" style={{ letterSpacing: -0.5 }}>Date Night</Text>
                      <Text className="text-pink-300 text-xs font-medium mt-0.5">Planner</Text>
                    </View>
                  </View>
                  <View className="flex-row items-center gap-1.5 mt-2.5">
                    <View className="bg-pink-500/10 rounded-full px-2.5 py-0.5">
                      <Text className="text-pink-300 text-[11px] font-medium">
                        {nearbyCount} spot{nearbyCount !== 1 ? 's' : ''} nearby
                      </Text>
                    </View>
                    <View className="bg-white/5 rounded-full px-2.5 py-0.5">
                      <Text className="text-text-muted text-[11px]">{radiusKm} km radius</Text>
                    </View>
                  </View>
                </View>
                <Pressable onPress={closeDateSheet} className="bg-white/5 rounded-full p-2 mt-0.5">
                  <X size={16} color="#92c9a4" />
                </Pressable>
              </View>

              {/* Budget & People & Stops Controls */}
              <View className="bg-background-dark/60 rounded-2xl p-4 mb-4 border border-white/5">
                <View className="flex-row justify-between items-end mb-3">
                  <Text className="text-text-muted text-[10px] font-bold" style={{ letterSpacing: 1.5 }}>DATE BUDGET</Text>
                  <View className="flex-row items-baseline">
                    <Text className="text-pink-400/60 text-lg font-medium">$</Text>
                    <Text className="text-pink-400 font-extrabold text-3xl" style={{ letterSpacing: -1 }}>{dateBudget}</Text>
                  </View>
                </View>
                <Slider
                  minimumValue={10}
                  maximumValue={200}
                  step={5}
                  value={dateBudget}
                  onValueChange={setDateBudget}
                  minimumTrackTintColor="#ec4899"
                  maximumTrackTintColor="#1a2f23"
                  thumbTintColor="#ec4899"
                  style={{ width: '100%', height: 36 }}
                />

                {/* People toggle */}
                <View className="flex-row items-center justify-between mt-4">
                  <Text className="text-text-muted text-[10px] font-bold" style={{ letterSpacing: 1.5 }}>DINING AS</Text>
                  <View className="flex-row gap-1.5">
                    {[1, 2, 3].map(n => (
                      <Pressable
                        key={n}
                        onPress={() => setDatePeople(n)}
                        className={`px-4 py-1.5 rounded-full ${datePeople === n ? 'bg-pink-600' : 'bg-white/5 border border-white/10'}`}
                      >
                        <Text className={`text-xs font-bold ${datePeople === n ? 'text-white' : 'text-text-muted'}`}>
                          {n === 1 ? 'Solo' : n === 2 ? 'Couple' : 'Group'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* Stops picker */}
                <View className="flex-row items-center justify-between mt-3">
                  <Text className="text-text-muted text-[10px] font-bold" style={{ letterSpacing: 1.5 }}>STOPS</Text>
                  <View className="flex-row gap-1.5">
                    {[1, 2, 3, 4].map(n => (
                      <Pressable
                        key={n}
                        onPress={() => setDateStops(n)}
                        className={`w-9 h-9 rounded-full items-center justify-center ${dateStops === n ? 'bg-pink-600' : 'bg-white/5 border border-white/10'}`}
                      >
                        <Text className={`text-xs font-bold ${dateStops === n ? 'text-white' : 'text-text-muted'}`}>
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
                  className="bg-pink-600 rounded-2xl py-3.5 items-center mb-4 flex-row justify-center gap-2"
                  style={{ shadowColor: '#ec4899', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 6 }}
                >
                  <Sparkles size={15} color="#ffffff" />
                  <Text className="text-white font-extrabold text-sm" style={{ letterSpacing: 0.3 }}>
                    {dateState === 'ready' ? 'REGENERATE IDEAS' : 'GENERATE DATE IDEAS'}
                  </Text>
                </Pressable>
              )}

              {/* Loading */}
              {dateState === 'loading' && (
                <View className="items-center py-8 mb-4">
                  <ActivityIndicator size="large" color="#ec4899" />
                  <Text className="text-text-muted text-sm mt-3 font-medium">Curating your perfect date…</Text>
                </View>
              )}

              {/* Error */}
              {dateState === 'error' && (
                <View className="bg-red-500/10 rounded-2xl p-4 mb-4 items-center border border-red-500/20">
                  <Text className="text-red-400 text-sm text-center">{dateError}</Text>
                  <Pressable onPress={fetchDateIdeas} className="bg-pink-600 rounded-xl px-5 py-2 mt-3">
                    <Text className="text-white font-bold text-xs">Retry</Text>
                  </Pressable>
                </View>
              )}

              {/* Date Ideas Results */}
              {dateState === 'ready' && dateIdeas.length > 0 && (
                <View>
                  {dateIdeas.map((idea, di) => (
                    <View key={di} className="mb-5 rounded-2xl overflow-hidden border border-white/5">
                      {/* Idea header */}
                      <View className="bg-pink-600/8 px-4 py-3">
                        <View className="flex-row justify-between items-start">
                          <View className="flex-1 mr-2">
                            <Text className="text-white font-extrabold text-base" style={{ letterSpacing: -0.3 }}>{idea.idea_title}</Text>
                            <Text className="text-pink-300/70 text-xs mt-0.5" style={{ fontStyle: 'italic' }}>{idea.tagline}</Text>
                          </View>
                          <View className="flex-row items-center gap-1.5">
                            <View className="bg-pink-500/15 rounded-full px-2.5 py-1">
                              <Text className="text-pink-400 font-bold text-[10px]" style={{ letterSpacing: 0.5 }}>{idea.vibe?.toUpperCase()}</Text>
                            </View>
                            <View className="bg-pink-500/15 rounded-full px-2.5 py-1">
                              <Text className="text-pink-400 font-extrabold text-xs">${idea.total_estimated_spend}</Text>
                            </View>
                          </View>
                        </View>
                      </View>

                      {/* Stops */}
                      <View className="bg-black/20 px-4 py-3">
                        {idea.stops.map((stop, si) => (
                          <View key={si} className="flex-row mb-4">
                            {/* Timeline rail */}
                            <View className="items-center mr-3" style={{ width: 24 }}>
                              <View className="bg-pink-600 rounded-full w-6 h-6 items-center justify-center">
                                <Text className="text-white text-[10px] font-extrabold">{si + 1}</Text>
                              </View>
                              {si < idea.stops.length - 1 && (
                                <View className="w-[2px] flex-1 bg-pink-600/20 mt-1" />
                              )}
                            </View>

                            {/* Stop content */}
                            <View className="flex-1 pb-2">
                              <View className="flex-row items-center justify-between mb-1">
                                <Text className="text-white font-bold text-sm">{stop.venue}</Text>
                                <View className="bg-white/5 rounded-full px-2 py-0.5">
                                  <Text className="text-text-muted text-[10px] font-medium">${stop.estimated_cost_usd}</Text>
                                </View>
                              </View>
                              <Text className="text-text-muted text-xs mb-2">{stop.activity}</Text>

                              {/* Meal options for this stop */}
                              {stop.meal_options && stop.meal_options.length > 0 && (
                                <View className="gap-1.5">
                                  {stop.meal_options.map((mo, mi) => (
                                    <View key={mi} className="bg-white/5 rounded-xl px-3 py-2.5 border border-white/5">
                                      <View className="flex-row justify-between items-center mb-1.5">
                                        <Text className="text-white text-xs font-bold">{mo.combo_name}</Text>
                                        <Text className="text-pink-400 text-xs font-extrabold">${mo.combo_total}</Text>
                                      </View>
                                      {mo.items.filter(i => !i.is_extra).map((item, ii) => (
                                        <View key={ii} className="flex-row justify-between py-0.5">
                                          <View className="flex-row items-center gap-1.5 flex-1">
                                            <View className="w-1 h-1 rounded-full bg-pink-400/40" />
                                            <Text className="text-white/70 text-[11px] flex-1" numberOfLines={1}>{item.dish}</Text>
                                          </View>
                                          <Text className="text-text-muted text-[11px] ml-1 font-medium">${item.price}</Text>
                                        </View>
                                      ))}
                                      {mo.items.some(i => i.is_extra) && (
                                        <View className="mt-1.5 pt-1.5 border-t border-amber-500/20">
                                          {mo.items.filter(i => i.is_extra).map((item, ii) => (
                                            <View key={ii} className="flex-row justify-between py-0.5">
                                              <View className="flex-row items-center gap-1.5 flex-1">
                                                <View className="w-1 h-1 rounded-full bg-amber-400/50" />
                                                <Text className="text-amber-400/80 text-[11px] flex-1" numberOfLines={1}>{item.dish}</Text>
                                              </View>
                                              <Text className="text-amber-400 text-[11px] font-bold ml-1">+${item.price}</Text>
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
                        <View className="mx-4 mb-3 flex-row items-start gap-2 bg-pink-500/8 rounded-xl px-3 py-2.5 border-l-2 border-pink-500/40">
                          <Text className="text-sm">💡</Text>
                          <Text className="text-pink-300/80 text-xs flex-1 font-medium">{idea.pro_tip}</Text>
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
