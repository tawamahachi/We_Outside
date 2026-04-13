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

type SearchResult = {
  display_name: string;
  lat: string;
  lon: string;
};

// ── Shared search helper (Nominatim/OSM) ───────────────────────────
async function searchLocation(query: string): Promise<SearchResult[]> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`,
      { headers: { 'Accept-Language': 'en', 'User-Agent': 'we-outside-admin/1.0' } },
    );
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

// ── Shared reverse-geocode helper (Nominatim/OSM) ───────────────────────────
async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      { headers: { 'Accept-Language': 'en', 'User-Agent': 'we-outside-admin/1.0' } },
    );
    if (!res.ok) return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    const json = await res.json();
    return json.display_name ?? `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  } catch {
    return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  }
}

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
        zoom: initialLat ? 16 : 13,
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

      // Place initial pin if coordinates exist
      if (initialLat && initialLng) {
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
  const [pinned, setPinned] = useState<{ latitude: number; longitude: number } | null>(
    initialLat && initialLng ? { latitude: initialLat, longitude: initialLng } : null,
  );

  useEffect(() => {
    import('react-native-maps').then((mod) => {
      setRNMapView(() => mod.default);
      setMarker(() => mod.Marker);
    });
    if (initialLat && initialLng) {
      onPick(initialLat, initialLng);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!RNMapView) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#f97316" />
      </View>
    );
  }

  return (
    <RNMapView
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
  const [pinLat, setPinLat] = useState<number | null>(null);
  const [pinLng, setPinLng] = useState<number | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [address, setAddress] = useState('');
  
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedLocations, setSelectedLocations] = useState<PinnedLocation[]>([]);

  // Reset when modal opens
  useEffect(() => {
    if (visible) {
      if (initialLatitude && initialLongitude) {
        setPinLat(initialLatitude);
        setPinLng(initialLongitude);
        fetchAddress(initialLatitude, initialLongitude);
        if (multiSelect) {
            reverseGeocode(initialLatitude, initialLongitude).then((addr) => {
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
    }
  }, [visible]);

  async function handleSearch() {
    if (!searchQuery.trim()) return;
    Keyboard.dismiss();
    setIsSearching(true);
    const results = await searchLocation(searchQuery);
    setSearchResults(results);
    setIsSearching(false);
  }

  function handleSelectSearchResult(result: SearchResult) {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    setPinLat(lat);
    setPinLng(lng);
    setAddress(result.display_name);
    setSearchResults([]);
    setSearchQuery('');
  }

  async function fetchAddress(lat: number, lng: number) {
    setGeocoding(true);
    const result = await reverseGeocode(lat, lng);
    setAddress(result);
    setGeocoding(false);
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
              placeholder="Search for a place..."
              placeholderTextColor={colors.textSemi}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
            />
            {isSearching && <ActivityIndicator size="small" color={colors.primary} />}
          </View>
          
          {searchResults.length > 0 && (
            <View style={{ maxHeight: 200, backgroundColor: colors.surface, borderRadius: 8, borderWidth: 1, borderColor: colors.border, marginTop: 8 }}>
              <FlatList
                data={searchResults}
                keyExtractor={(item, idx) => item.lat + item.lon + idx}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <TouchableOpacity 
                    style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}
                    onPress={() => handleSelectSearchResult(item)}
                  >
                    <Text style={{ color: colors.textPrimary }} numberOfLines={2}>{item.display_name}</Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          )}
        </View>

        {/* ── Map ── */}
        <View style={{ flex: 1 }}>
          {Platform.OS === 'web'
            ? <LeafletPicker onPick={handlePick} initialLat={pinLat || initialLatitude} initialLng={pinLng || initialLongitude} />
            : <NativePicker onPick={handlePick} initialLat={pinLat || initialLatitude} initialLng={pinLng || initialLongitude} />}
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
