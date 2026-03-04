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
    setLocations(getMapLocations());
    setAllRestaurants(getAllRestaurants());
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

      {/* Floating Preview Card (acts as the popup) */}
      {previewLoc && !selectedRestaurant && (
        <View className="absolute bottom-24 left-4 right-20" style={{ zIndex: 20 }}>
          <Pressable 
            onPress={openComboSheet}
            className="bg-[#1a2f23] rounded-2xl p-4 border border-white/10 shadow-lg"
          >
            <View className="flex-row justify-between items-start mb-1">
              <Text className="text-white font-bold text-base flex-1 mr-2" numberOfLines={1}>
                {previewLoc.name}
              </Text>
              <Pressable onPress={() => setPreviewLoc(null)} className="bg-black/20 rounded-full p-1 -mt-1 -mr-1">
                <X size={14} color="#92c9a4" />
              </Pressable>
            </View>
            <Text className="text-[#92c9a4] text-xs mb-3">
              {previewLoc.type} • {previewLoc.price}
            </Text>
            <View className="bg-primary rounded-xl py-2 px-4 self-start flex-row items-center">
              <Text className="text-background-dark font-bold text-xs">Get Meal Combos →</Text>
            </View>
          </Pressable>
        </View>
      )}

      {/* Bottom Sheet — Restaurant Meal Combos */}
      {selectedRestaurant && !showDateSheet && (
        <View className="absolute bottom-0 left-0 right-0 bg-surface-dark rounded-t-3xl border-t border-white/10" style={{ zIndex: 30, maxHeight: '65%' }}>
          {/* Handle */}
          <View className="items-center pt-3 pb-1">
            <View className="w-10 h-1 bg-white/20 rounded-full" />
          </View>

          <ScrollView className="px-5 pb-8" contentContainerStyle={{ paddingBottom: 100 }}>
            {/* Header */}
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-1">
                <Text className="text-white font-bold text-lg" numberOfLines={1}>{selectedRestaurant.name}</Text>
                <View className="flex-row items-center gap-2 mt-0.5">
                  <Star size={12} color="#fcd116" fill="#fcd116" />
                  <Text className="text-xs text-white">{selectedRestaurant.rating.toFixed(1)}</Text>
                  <Text className="text-xs text-text-muted">•</Text>
                  <Text className="text-xs text-text-muted">{selectedRestaurant.priceLevel}</Text>
                  <Text className="text-xs text-text-muted">•</Text>
                  <Text className="text-xs text-text-muted">{selectedRestaurant.location}</Text>
                </View>
              </View>
              <Pressable onPress={closeSheet} className="bg-white/10 rounded-full p-2">
                <X size={16} color="#ffffff" />
              </Pressable>
            </View>

            {/* Budget & People Controls */}
            <View className="bg-black/20 rounded-2xl p-4 mb-4">
              <View className="flex-row justify-between items-center mb-2">
                <Text className="text-sm font-semibold text-white">Meal budget</Text>
                <Text className="text-primary font-bold text-lg">${comboBudget}</Text>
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
              <View className="flex-row items-center gap-2 mt-3">
                <Text className="text-xs text-text-muted">For:</Text>
                {[1, 2, 3].map(n => (
                  <Pressable
                    key={n}
                    onPress={() => setComboPeople(n)}
                    className={`px-3 py-1.5 rounded-full border ${comboPeople === n ? 'bg-primary border-primary' : 'bg-transparent border-white/10'}`}
                  >
                    <Text className={`text-xs font-semibold ${comboPeople === n ? 'text-background-dark' : 'text-white'}`}>
                      {n === 1 ? 'Solo' : n === 2 ? 'Couple' : 'Group'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Generate Button */}
            {comboState !== 'loading' && (
              <Pressable onPress={fetchCombos} className="bg-primary rounded-2xl py-3.5 items-center mb-4">
                <Text className="text-background-dark font-bold text-sm">
                  {comboState === 'ready' ? 'Regenerate Combos' : 'Get Meal Combos ✨'}
                </Text>
              </Pressable>
            )}

            {/* Loading */}
            {comboState === 'loading' && (
              <View className="items-center py-6 mb-4">
                <ActivityIndicator size="large" color="#13ec5b" />
                <Text className="text-text-muted text-sm mt-3">Designing your combos...</Text>
              </View>
            )}

            {/* Error */}
            {comboState === 'error' && (
              <View className="bg-red-500/10 rounded-2xl p-4 mb-4 items-center">
                <Text className="text-red-400 text-sm text-center">{comboError}</Text>
                <Pressable onPress={fetchCombos} className="bg-primary rounded-xl px-5 py-2 mt-3">
                  <Text className="text-background-dark font-bold text-xs">Retry</Text>
                </Pressable>
              </View>
            )}

            {/* Combo Results */}
            {comboState === 'ready' && combos.length > 0 && (
              <View>
                <Text className="text-xs font-bold text-text-muted uppercase tracking-wider mb-3">
                  {combos.length} combo{combos.length !== 1 ? 's' : ''} available
                </Text>
                {combos.map((combo, ci) => (
                  <View key={ci} className="bg-black/20 rounded-2xl p-4 mb-3 border border-white/5">
                    <View className="flex-row justify-between items-center mb-2.5">
                      <View className="flex-row items-center gap-2">
                        <View className="bg-primary/20 rounded-full p-1.5">
                          <Utensils size={12} color="#13ec5b" />
                        </View>
                        <Text className="text-white font-bold text-sm">{combo.combo_name}</Text>
                      </View>
                      <View className="bg-primary/20 rounded-full px-3 py-1">
                        <Text className="text-primary font-bold text-sm">${combo.combo_total}</Text>
                      </View>
                    </View>
                    {combo.items.filter(i => !i.is_extra).map((item, ii) => (
                      <View key={ii} className="flex-row justify-between items-center py-1.5 border-b border-white/5">
                        <Text className="text-text-muted text-xs flex-1" numberOfLines={1}>• {item.dish}</Text>
                        <Text className="text-text-muted text-xs ml-2">${item.price}</Text>
                      </View>
                    ))}
                    {combo.items.some(i => i.is_extra) && (
                      <View className="mt-1 pt-1 border-t border-amber-500/20">
                        <Text className="text-amber-400 text-[10px] font-semibold mb-0.5">⊕ Optional add-on</Text>
                        {combo.items.filter(i => i.is_extra).map((item, ii) => (
                          <View key={ii} className="flex-row justify-between items-center py-1">
                            <Text className="text-amber-400/80 text-xs flex-1" numberOfLines={1}>⊕ {item.dish}</Text>
                            <Text className="text-amber-400 text-xs font-semibold ml-2">+${item.price}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      )}

      {/* Bottom Sheet — Date Ideas */}
      {showDateSheet && (
        <View className="absolute bottom-0 left-0 right-0 bg-surface-dark rounded-t-3xl border-t border-white/10" style={{ zIndex: 30, maxHeight: '75%' }}>
          {/* Handle */}
          <View className="items-center pt-3 pb-1">
            <View className="w-10 h-1 bg-white/20 rounded-full" />
          </View>

          <ScrollView className="px-5 pb-8" contentContainerStyle={{ paddingBottom: 100 }}>
            {/* Header */}
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-1">
                <View className="flex-row items-center gap-2">
                  <Heart size={18} color="#ec4899" />
                  <Text className="text-white font-bold text-lg">Date Night Planner</Text>
                </View>
                <Text className="text-text-muted text-xs mt-1">
                  {nearbyCount} spot{nearbyCount !== 1 ? 's' : ''} within {radiusKm} km
                </Text>
              </View>
              <Pressable onPress={closeDateSheet} className="bg-white/10 rounded-full p-2">
                <X size={16} color="#ffffff" />
              </Pressable>
            </View>

            {/* Budget & People Controls */}
            <View className="bg-black/20 rounded-2xl p-4 mb-4">
              <View className="flex-row justify-between items-center mb-2">
                <Text className="text-sm font-semibold text-white">Date budget</Text>
                <Text className="text-pink-400 font-bold text-lg">${dateBudget}</Text>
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
              <View className="flex-row items-center gap-2 mt-3">
                <Text className="text-xs text-text-muted">For:</Text>
                {[1, 2, 3].map(n => (
                  <Pressable
                    key={n}
                    onPress={() => setDatePeople(n)}
                    className={`px-3 py-1.5 rounded-full border ${datePeople === n ? 'bg-pink-600 border-pink-600' : 'bg-transparent border-white/10'}`}
                  >
                    <Text className={`text-xs font-semibold ${datePeople === n ? 'text-white' : 'text-white'}`}>
                      {n === 1 ? 'Solo' : n === 2 ? 'Couple' : 'Group'}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Stops picker */}
              <View className="flex-row items-center gap-2 mt-3">
                <Text className="text-xs text-text-muted">Stops:</Text>
                {[1, 2, 3, 4].map(n => (
                  <Pressable
                    key={n}
                    onPress={() => setDateStops(n)}
                    className={`px-3 py-1.5 rounded-full border ${dateStops === n ? 'bg-pink-600 border-pink-600' : 'bg-transparent border-white/10'}`}
                  >
                    <Text className={`text-xs font-semibold ${dateStops === n ? 'text-white' : 'text-white'}`}>
                      {n}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Generate Button */}
            {dateState !== 'loading' && (
              <Pressable onPress={fetchDateIdeas} className="bg-pink-600 rounded-2xl py-3.5 items-center mb-4 flex-row justify-center gap-2">
                <Sparkles size={16} color="#ffffff" />
                <Text className="text-white font-bold text-sm">
                  {dateState === 'ready' ? 'Regenerate Ideas' : 'Generate Date Ideas ✨'}
                </Text>
              </Pressable>
            )}

            {/* Loading */}
            {dateState === 'loading' && (
              <View className="items-center py-6 mb-4">
                <ActivityIndicator size="large" color="#ec4899" />
                <Text className="text-text-muted text-sm mt-3">Curating your perfect date...</Text>
              </View>
            )}

            {/* Error */}
            {dateState === 'error' && (
              <View className="bg-red-500/10 rounded-2xl p-4 mb-4 items-center">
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
                  <View key={di} className="bg-black/20 rounded-2xl p-4 mb-4 border border-white/5">
                    {/* Idea header */}
                    <View className="flex-row justify-between items-start mb-2">
                      <View className="flex-1 mr-2">
                        <Text className="text-white font-bold text-base">{idea.idea_title}</Text>
                        <Text className="text-pink-300 text-xs mt-0.5">{idea.tagline}</Text>
                      </View>
                      <View className="flex-row items-center gap-1.5">
                        <View className="bg-pink-600/20 rounded-full px-2.5 py-1">
                          <Text className="text-pink-400 font-bold text-xs">{idea.vibe}</Text>
                        </View>
                        <View className="bg-pink-600/20 rounded-full px-2.5 py-1">
                          <Text className="text-pink-400 font-bold text-xs">${idea.total_estimated_spend}</Text>
                        </View>
                      </View>
                    </View>

                    {/* Stops */}
                    {idea.stops.map((stop, si) => (
                      <View key={si} className="ml-2 mb-3 border-l-2 border-pink-600/30 pl-3">
                        <View className="flex-row items-center gap-2 mb-1">
                          <View className="bg-pink-600 rounded-full w-5 h-5 items-center justify-center">
                            <Text className="text-white text-[10px] font-bold">{si + 1}</Text>
                          </View>
                          <Text className="text-white font-semibold text-sm">{stop.venue}</Text>
                          <Text className="text-text-muted text-[10px]">${stop.estimated_cost_usd}</Text>
                        </View>
                        <Text className="text-text-muted text-xs mb-1.5">{stop.activity}</Text>

                        {/* Meal options for this stop */}
                        {stop.meal_options && stop.meal_options.length > 0 && (
                          <View className="gap-1.5">
                            {stop.meal_options.map((mo, mi) => (
                              <View key={mi} className="bg-white/5 rounded-lg px-3 py-2">
                                <View className="flex-row justify-between items-center mb-1">
                                  <Text className="text-white text-xs font-semibold">{mo.combo_name}</Text>
                                  <Text className="text-pink-400 text-xs font-bold">${mo.combo_total}</Text>
                                </View>
                                {mo.items.filter(i => !i.is_extra).map((item, ii) => (
                                  <View key={ii} className="flex-row justify-between">
                                    <Text className="text-text-muted text-[11px] flex-1" numberOfLines={1}>• {item.dish}</Text>
                                    <Text className="text-text-muted text-[11px] ml-1">${item.price}</Text>
                                  </View>
                                ))}
                                {mo.items.some(i => i.is_extra) && (
                                  <View className="mt-0.5 pt-0.5 border-t border-amber-500/20">
                                    {mo.items.filter(i => i.is_extra).map((item, ii) => (
                                      <View key={ii} className="flex-row justify-between">
                                        <Text className="text-amber-400/80 text-[11px] flex-1" numberOfLines={1}>⊕ {item.dish}</Text>
                                        <Text className="text-amber-400 text-[11px] font-semibold ml-1">+${item.price}</Text>
                                      </View>
                                    ))}
                                  </View>
                                )}
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    ))}

                    {/* Pro tip */}
                    {idea.pro_tip && (
                      <View className="bg-pink-600/10 rounded-lg px-3 py-2 mt-1">
                        <Text className="text-pink-300 text-xs">💡 {idea.pro_tip}</Text>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
