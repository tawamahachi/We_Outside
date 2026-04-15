/**
 * LocationPickerModal
 *
 * A full-screen map modal that lets the user drop a pin by tapping/clicking.
 * Works on both web (Leaflet) and native (react-native-maps).
 * On confirm it returns { latitude, longitude, address }.
 */
import { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, ActivityIndicator, Platform, Modal, TextInput, FlatList, Keyboard, ScrollView
} from 'react-native';
import { DEFAULT_MAP_REGION } from '@/lib/location-config';
import {
  reverseGeocodeLocation,
  searchLocations,
  type LocationSearchResult,
} from '@/lib/location-search';
import { useTheme } from '@/context/ThemeContext';
import { X, MapPin, Check, Search } from 'lucide-react-native';

export type PinnedLocation = {
  latitude: number;
  longitude: number;
  address: string;
};

type Props = {
  visible: boolean;
  initialLatitude?: number | null;
  initialLongitude?: number | null;
  multiSelect?: boolean;
  onConfirm: (loc: PinnedLocation | PinnedLocation[]) => void;
  onClose: () => void;
};

type SearchResult = LocationSearchResult;

// ── Shared search helper (Nominatim/OSM) ───────────────────────────

// ── Shared reverse-geocode helper (Nominatim/OSM) ───────────────────────────

// ════════════════════════════════════════════════════════════════════════════
// WEB – Leaflet implementation
// ════════════════════════════════════════════════════════════════════════════

function LeafletPicker({ onPick, initialLat, initialLng }: {
  onPick: (lat: number, lng: number) => void;
  initialLat?: number | null;
  initialLng?: number | null;
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const iconRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);

  useEffect(() => {
    if (!divRef.current || mapRef.current) return;

    // Ensure Leaflet CSS is loaded
    if (!document.getElementById('leaflet-css-picker')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css-picker';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    import('leaflet').then((L: any) => {
      if (!divRef.current || mapRef.current) return;
      leafletRef.current = L;

      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const startLat = initialLat ?? DEFAULT_MAP_REGION.latitude;
      const startLng = initialLng ?? DEFAULT_MAP_REGION.longitude;

      const map = L.map(divRef.current, {
        center: [startLat, startLng],
        zoom: initialLat != null && initialLng != null ? 16 : 13,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      // Custom orange icon for the pin
      const orangeIcon = L.divIcon({
        className: '',
        html: `<div style="
          width:32px;height:32px;border-radius:50% 50% 50% 0;
          background:#f97316;border:3px solid #fff;
          transform:rotate(-45deg);box-shadow:0 2px 8px rgba(0,0,0,0.4);
        "></div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 32],
      });
      iconRef.current = orangeIcon;

      // Place initial pin if coordinates exist
      if (initialLat != null && initialLng != null) {
        markerRef.current = L.marker([initialLat, initialLng], {
          draggable: true,
          icon: orangeIcon,
        }).addTo(map);

        markerRef.current.on('dragend', (e: any) => {
          const pos = e.target.getLatLng();
          onPick(pos.lat, pos.lng);
        });
        onPick(initialLat, initialLng);
      }

      // Hint overlay
      const hint = document.createElement('div');
      hint.style.cssText = `
        position:absolute;top:10px;left:50%;transform:translateX(-50%);
        background:rgba(0,0,0,0.7);color:#fff;padding:8px 16px;border-radius:20px;
        font-size:13px;font-weight:600;pointer-events:none;z-index:1000;white-space:nowrap;
      `;
      hint.textContent = 'Click or tap on the map to drop a pin';
      divRef.current.style.position = 'relative';
      divRef.current.appendChild(hint);

      // Click to drop/move pin
      map.on('click', (e: any) => {
        const { lat, lng } = e.latlng;
        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        } else {
          markerRef.current = L.marker([lat, lng], {
            draggable: true,
            icon: orangeIcon,
          }).addTo(map);

          markerRef.current.on('dragend', (ev: any) => {
            const pos = ev.target.getLatLng();
            onPick(pos.lat, pos.lng);
          });
        }
        hint.style.display = 'none';
        onPick(lat, lng);
      });

      mapRef.current = map;
    });

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;

    if (initialLat == null || initialLng == null) {
      if (markerRef.current) {
        mapRef.current.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }

    if (markerRef.current) {
      markerRef.current.setLatLng([initialLat, initialLng]);
    } else if (iconRef.current && leafletRef.current) {
      markerRef.current = leafletRef.current.marker([initialLat, initialLng], {
        draggable: true,
        icon: iconRef.current,
      }).addTo(mapRef.current);

      markerRef.current?.on('dragend', (event: any) => {
        const pos = event.target.getLatLng();
        onPick(pos.lat, pos.lng);
      });
    }

    mapRef.current.setView([initialLat, initialLng], Math.max(mapRef.current.getZoom(), 16), {
      animate: true,
    });
  }, [initialLat, initialLng, onPick]);

  return (
    <div
      ref={divRef}
      style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }}
    />
  );
}

// ════════════════════════════════════════════════════════════════════════════
// NATIVE – react-native-maps implementation
// ════════════════════════════════════════════════════════════════════════════

function NativePicker({ onPick, initialLat, initialLng }: {
  onPick: (lat: number, lng: number) => void;
  initialLat?: number | null;
  initialLng?: number | null;
}) {
  // Lazy import so web bundle doesn't pull in react-native-maps
  const [RNMapView, setRNMapView] = useState<any>(null);
  const [Marker, setMarker] = useState<any>(null);
  const mapRef = useRef<any>(null);
  const [pinned, setPinned] = useState<{ latitude: number; longitude: number } | null>(
    initialLat != null && initialLng != null ? { latitude: initialLat, longitude: initialLng } : null,
  );

  useEffect(() => {
    import('react-native-maps').then((mod) => {
      setRNMapView(() => mod.default);
      setMarker(() => mod.Marker);
    });
    if (initialLat != null && initialLng != null) {
      onPick(initialLat, initialLng);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialLat == null || initialLng == null) {
      setPinned(null);
      return;
    }

    setPinned({ latitude: initialLat, longitude: initialLng });
    mapRef.current?.animateToRegion({
      latitude: initialLat,
      longitude: initialLng,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    }, 250);
  }, [initialLat, initialLng]);

  if (!RNMapView) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#f97316" />
      </View>
    );
  }

  return (
    <RNMapView
      ref={mapRef}
      style={{ flex: 1 }}
      initialRegion={{
        latitude: initialLat ?? DEFAULT_MAP_REGION.latitude,
        longitude: initialLng ?? DEFAULT_MAP_REGION.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }}
      onPress={(e: any) => {
        const { latitude, longitude } = e.nativeEvent.coordinate;
        setPinned({ latitude, longitude });
        onPick(latitude, longitude);
      }}
    >
      {pinned && Marker && (
        <Marker
          coordinate={pinned}
          draggable
          onDragEnd={(e: any) => {
            const { latitude, longitude } = e.nativeEvent.coordinate;
            setPinned({ latitude, longitude });
            onPick(latitude, longitude);
          }}
          pinColor="#f97316"
        />
      )}
    </RNMapView>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Main Modal
// ════════════════════════════════════════════════════════════════════════════

export function LocationPickerModal({ visible, initialLatitude, initialLongitude, multiSelect, onConfirm, onClose }: Props) {
  const { colors } = useTheme();
  const searchAbortRef = useRef<AbortController | null>(null);
  const [pinLat, setPinLat] = useState<number | null>(null);
  const [pinLng, setPinLng] = useState<number | null>(initialLongitude ?? null);
  const [address, setAddress] = useState<string>('');
  const [geocoding, setGeocoding] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedLocations, setSelectedLocations] = useState<PinnedLocation[]>([]);

  // Reset when modal opens
  useEffect(() => {
    if (visible) {
      if (initialLatitude != null && initialLongitude != null) {
        setPinLat(initialLatitude);
        setPinLng(initialLongitude);
        fetchAddress(initialLatitude, initialLongitude);
        if (multiSelect) {
          reverseGeocodeLocation(initialLatitude, initialLongitude).then((addr) => {
            setSelectedLocations([{ latitude: initialLatitude, longitude: initialLongitude, address: addr }]);
          });
        }
      } else {
        setPinLat(null);
        setPinLng(null);
        setAddress('');
        setSelectedLocations([]);
      }
      setSearchQuery('');
      setSearchResults([]);
      setHasSearched(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      searchAbortRef.current?.abort();
      return;
    }

    const query = searchQuery.trim();
    if (query.length < 2) {
      searchAbortRef.current?.abort();
      setSearchResults([]);
      setHasSearched(false);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current?.abort();
    searchAbortRef.current = controller;

    const timeoutId = setTimeout(async () => {
      setIsSearching(true);
      setHasSearched(true);

      try {
        const results = await searchLocations(query, controller.signal);
        if (!controller.signal.aborted) {
          setSearchResults(results);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [searchQuery, visible]);

  function handleSearch() {
    Keyboard.dismiss();
  }

  function handleSelectSearchResult(result: SearchResult) {
    setPinLat(result.latitude);
    setPinLng(result.longitude);
    setAddress(result.address);
    setSearchResults([]);
    setHasSearched(false);
    setSearchQuery('');
    Keyboard.dismiss();
  }

  async function fetchAddress(lat: number, lng: number) {
    setGeocoding(true);
    try {
      const result = await reverseGeocodeLocation(lat, lng);
      setAddress(result);
    } finally {
      setGeocoding(false);
    }
  }

  function handlePick(lat: number, lng: number) {
    setPinLat(lat);
    setPinLng(lng);
    fetchAddress(lat, lng);
  }

  function handleAddLocation() {
    if (pinLat === null || pinLng === null) return;
    const newLoc = { latitude: pinLat, longitude: pinLng, address };
    if (!selectedLocations.some(l => l.latitude === pinLat && l.longitude === pinLng)) {
        setSelectedLocations([...selectedLocations, newLoc]);
    }
  }

  function removeLocation(index: number) {
    const newLocs = [...selectedLocations];
    newLocs.splice(index, 1);
    setSelectedLocations(newLocs);
  }

  function handleConfirm() {
    if (multiSelect) {
      if (selectedLocations.length === 0 && pinLat !== null && pinLng !== null) {
        onConfirm([{ latitude: pinLat, longitude: pinLng, address }]);
      } else {
        onConfirm(selectedLocations);
      }
    } else {
      if (pinLat === null || pinLng === null) return;
      onConfirm({ latitude: pinLat, longitude: pinLng, address });
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1, backgroundColor: colors.background }}>

        {/* ── Top bar ── */}
        <View style={{
          position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20,
          paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 54 : 14, paddingBottom: 12,
          backgroundColor: colors.surface + 'e0',
          borderBottomWidth: 1, borderBottomColor: colors.border,
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 17, fontWeight: '800' }}>Pin Location {multiSelect ? '(Multiple allowed)' : ''}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                {Platform.OS === 'web' ? 'Click on the map or search' : 'Tap on the map or search'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={{ padding: 8, marginLeft: 8 }}>
              <X size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: 8, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12 }}>
            <Search size={18} color={colors.textSemi} />
            <TextInput
              style={{ flex: 1, color: colors.textPrimary, paddingVertical: 10, paddingHorizontal: 8 }}
              placeholder="Search Google Maps or type an address..."
              placeholderTextColor={colors.textSemi}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
            />
            {isSearching && <ActivityIndicator size="small" color={colors.primary} />}
          </View>
          
          {(searchResults.length > 0 || (hasSearched && !isSearching)) && (
            <View style={{ maxHeight: 200, backgroundColor: colors.surface, borderRadius: 8, borderWidth: 1, borderColor: colors.border, marginTop: 8 }}>
              {searchResults.length > 0 ? (
                <FlatList
                  data={searchResults}
                  keyExtractor={(item, idx) => item.id + idx}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => (
                    <TouchableOpacity 
                      style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}
                      onPress={() => handleSelectSearchResult(item)}
                    >
                      <Text style={{ color: colors.textPrimary }} numberOfLines={2}>{item.address}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 4 }}>
                        {item.provider === 'google' ? 'Google Maps' : 'OpenStreetMap'}
                      </Text>
                    </TouchableOpacity>
                  )}
                />
              ) : (
                <View style={{ padding: 16 }}>
                  <Text style={{ color: colors.textSecondary, textAlign: 'center', fontSize: 13 }}>No matching locations found.</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* ── Map ── */}
        <View style={{ flex: 1 }}>
          {Platform.OS === 'web'
            ? <LeafletPicker onPick={handlePick} initialLat={pinLat ?? initialLatitude} initialLng={pinLng ?? initialLongitude} />
            : <NativePicker onPick={handlePick} initialLat={pinLat ?? initialLatitude} initialLng={pinLng ?? initialLongitude} />}
        </View>

        {/* ── Bottom confirmation bar ── */}
        <View style={{
          position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 20,
          backgroundColor: colors.surface + 'f8',
          borderTopWidth: 1, borderTopColor: colors.border,
          padding: 16, paddingBottom: Platform.OS === 'ios' ? 32 : 16,
        }}>
          {multiSelect && selectedLocations.length > 0 && (
            <View style={{ marginBottom: 12 }}>
              <Text style={{ color: colors.textPrimary, fontWeight: '700', marginBottom: 8 }}>Selected Locations ({selectedLocations.length})</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 60 }}>
                {selectedLocations.map((loc, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginRight: 8, borderWidth: 1, borderColor: colors.border }}>
                    <Text style={{ color: colors.textPrimary, fontSize: 12, marginRight: 6 }} numberOfLines={1}>
                      {loc.address.substring(0, 20)}...
                    </Text>
                    <TouchableOpacity onPress={() => removeLocation(i)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                      <X size={14} color={colors.textSecondary} />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
          {pinLat !== null && pinLng !== null ? (
            <>
              {/* Coords + address */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 }}>
                <View style={{ marginRight: 8, marginTop: 2 }}>
                  <MapPin size={16} color="#f97316" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
                    {pinLat.toFixed(6)}, {pinLng.toFixed(6)}
                  </Text>
                  {geocoding ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                      <ActivityIndicator size="small" color={colors.textSecondary} style={{ marginRight: 6 }} />
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Finding address…</Text>
                    </View>
                  ) : (
                    <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 3 }} numberOfLines={2}>
                      {address || 'Address not found'}
                    </Text>
                  )}
                </View>
                {multiSelect && (
                  <TouchableOpacity
                    onPress={handleAddLocation}
                    style={{ backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8, alignSelf: 'center' }}
                  >
                    <Text style={{ color: colors.primary, fontWeight: '600' }}>Add</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Confirm button */}
              <TouchableOpacity
                onPress={handleConfirm}
                style={{ backgroundColor: '#f97316', borderRadius: 14, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{ marginRight: 8 }}>
                  <Check size={18} color="#fff" />
                </View>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>
                  {multiSelect && selectedLocations.length > 0 ? `Confirm ${selectedLocations.length} Location(s)` : 'Confirm Location'}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
              <Text style={{ color: colors.textSecondary, fontSize: 14, fontWeight: '600', marginBottom: 8 }}>
                {Platform.OS === 'web' ? '👆 Click anywhere on the map or search to pin a location' : '👇 Tap anywhere on the map or search to pin a location'}
              </Text>
              {multiSelect && selectedLocations.length > 0 && (
                <TouchableOpacity
                  onPress={handleConfirm}
                  style={{ backgroundColor: '#f97316', borderRadius: 14, paddingVertical: 14, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}
                >
                  <View style={{ marginRight: 8 }}>
                    <Check size={18} color="#fff" />
                  </View>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Confirm {selectedLocations.length} Location(s)</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
