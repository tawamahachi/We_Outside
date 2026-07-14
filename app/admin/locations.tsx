import { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Plus, Pencil, Trash2, ChevronLeft } from 'lucide-react-native';
import { useAdminTheme, Chip } from '@/components/admin/ui';
import { CITIES, DEFAULT_CITY } from '@/lib/location-config';

type Restaurant = { id: string; name: string; city?: string | null; };
type Location = {
  id: string;
  restaurant_id: string;
  title: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  category: string | null;
  phone: string | null;
  website: string | null;
  restaurants?: Restaurant;
};

type ThemeColors = ReturnType<typeof useAdminTheme>['colors'];

/**
 * Location category vocab — drives deriveVibes() and classifyActivities() in
 * lib/restaurants.ts. Chips here write the `locations.category` column so the
 * classifier gets a clean, recognised signal instead of free-text.
 *
 * Each entry has a `key` (written to DB) and a display `label`. Grouped by
 * section so the large set stays scannable.
 */
const CATEGORY_GROUPS: { label: string; items: { key: string; label: string }[] }[] = [
  {
    label: "Dining",
    items: [
      { key: "Restaurant", label: "Restaurant" },
      { key: "Fine Dining", label: "Fine Dining" },
      { key: "Family Restaurant", label: "Family" },
      { key: "Grill / Steakhouse", label: "Grill / Steakhouse" },
      { key: "Fast Food", label: "Fast Food" },
      { key: "Café / Coffee Shop", label: "Café / Coffee" },
      { key: "Takeaway", label: "Takeaway" },
    ],
  },
  {
    label: "Drinks & Nightlife",
    items: [
      { key: "Bar / Pub", label: "Bar / Pub" },
      { key: "Lounge", label: "Lounge" },
      { key: "Rooftop Bar", label: "Rooftop Bar" },
      { key: "Nightclub", label: "Nightclub" },
    ],
  },
  {
    label: "Activities",
    items: [
      { key: "Cinema / Movie Theatre", label: "Cinema" },
      { key: "Bowling Alley", label: "Bowling" },
      { key: "Park / Gardens", label: "Park / Gardens" },
      { key: "Entertainment Venue", label: "Entertainment" },
      { key: "Hotel Restaurant", label: "Hotel" },
    ],
  },
];

const ALL_CATEGORIES = CATEGORY_GROUPS.flatMap((g) => g.items);

const emptyForm = {
  restaurant_id: '', title: '', address: '',
  latitude: '', longitude: '', status: 'Open',
  category: '', phone: '', website: '',
};

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

/** Single-select chip row — category is one value, not an array. */
function CategoryChips({
  groups, selected, onSelect, colors,
}: {
  groups: typeof CATEGORY_GROUPS;
  selected: string;
  onSelect: (key: string) => void;
  colors: ThemeColors;
}) {
  return (
    <>
      {groups.map((group) => (
        <View key={group.label} style={{ marginBottom: 14 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>
            {group.label.toUpperCase()}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {group.items.map((item) => {
              const on = selected === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => onSelect(on ? '' : item.key)}
                  style={{
                    backgroundColor: on ? colors.accent : colors.surface,
                    borderColor: on ? colors.accent : colors.border,
                    borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8,
                    borderRadius: 999, zIndex: 10,
                  }}
                >
                  <Text style={{ color: on ? colors.background : colors.textPrimary, fontWeight: on ? '700' : '500', fontSize: 13 }}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}

export default function AdminLocations() {
  const router = useRouter();
  const { colors } = useAdminTheme();
  const [locations, setLocations] = useState<Location[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ ...emptyForm });
  const [cityFilter, setCityFilter] = useState('All');

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const [locationsRes, restaurantsRes] = await Promise.all([
        (supabase as any).from('locations').select('id, restaurant_id, title, address, latitude, longitude, status, category, phone, website, restaurants(id, name, city)').order('title', { ascending: true, nullsFirst: false }),
        (supabase as any).from('restaurants').select('id, name').order('name'),
      ]);
      if (locationsRes.error) throw locationsRes.error;
      if (restaurantsRes.error) throw restaurantsRes.error;
      setLocations((locationsRes.data as Location[]) || []);
      setRestaurants(restaurantsRes.data || []);
    } catch (error: any) { showAlert('Error fetching data', error.message); } finally { setLoading(false); }
  }

  async function handleSubmit() {
    if (!formData.restaurant_id) { showAlert('Error', 'Please select a venue (restaurant)'); return; }
    const payload = {
      restaurant_id: formData.restaurant_id,
      title: formData.title || null,
      address: formData.address || null,
      latitude: formData.latitude ? parseFloat(formData.latitude) : null,
      longitude: formData.longitude ? parseFloat(formData.longitude) : null,
      status: formData.status,
      category: formData.category || null,
      phone: formData.phone || null,
      website: formData.website || null,
    };
    try {
      setLoading(true);
      if (editingId) {
        const { error } = await (supabase as any).from('locations').update(payload as any).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('locations').insert([payload] as any);
        if (error) throw error;
      }
      setIsFormOpen(false); resetForm(); await fetchData();
    } catch (error: any) { showAlert('Error saving location', error.message); console.error(error); } finally { setLoading(false); }
  }

  async function handleDelete(id: string) {
    const confirmMsg = 'Are you sure you want to delete this location?';
    if (Platform.OS === 'web') {
      if (!window.confirm(confirmMsg)) return;
      deleteRecord(id);
    } else {
      Alert.alert('Delete Location', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteRecord(id) }
      ]);
    }
  }

  async function deleteRecord(id: string) {
    try {
      setLoading(true);
      const { error } = await (supabase as any).from('locations').delete().eq('id', id);
      if (error) throw error;
      await fetchData();
    } catch (error: any) { showAlert('Error deleting location', error.message); console.error(error); setLoading(false); }
  }

  function resetForm() {
    setEditingId(null);
    setFormData({ ...emptyForm });
  }

  function openEditForm(loc: Location) {
    setFormData({
      restaurant_id: loc.restaurant_id,
      title: loc.title || '',
      address: loc.address || '',
      latitude: loc.latitude ? loc.latitude.toString() : '',
      longitude: loc.longitude ? loc.longitude.toString() : '',
      status: loc.status || 'Open',
      category: loc.category || '',
      phone: loc.phone || '',
      website: loc.website || '',
    });
    setEditingId(loc.id);
    setIsFormOpen(true);
  }

  if (isFormOpen) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
        <View className="flex-row items-center mb-6 mt-2">
          <TouchableOpacity onPress={() => setIsFormOpen(false)} className="mr-3 p-2 rounded-full" style={{ backgroundColor: colors.surface, zIndex: 10 }}>
            <View style={{ pointerEvents: 'none' }}><ChevronLeft size={24} color={colors.textPrimary} /></View>
          </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}>{editingId ? 'Edit Location' : 'Add New Location'}</Text>
        </View>

        <View className="space-y-4">
          {/* Venue picker */}
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 8, fontWeight: '600' }}>Venue (Restaurant) *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
              {restaurants.map(r => (
                <TouchableOpacity
                  key={r.id} onPress={() => setFormData({ ...formData, restaurant_id: r.id })}
                  style={{ backgroundColor: formData.restaurant_id === r.id ? colors.accent : colors.surface, borderColor: formData.restaurant_id === r.id ? colors.accent : colors.border, borderWidth: 1 }}
                  className="px-5 py-2.5 rounded-full mr-3 shadow-sm"
                >
                  <Text style={{ color: formData.restaurant_id === r.id ? colors.background : colors.textPrimary, fontWeight: formData.restaurant_id === r.id ? '700' : '500' }}>{r.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Branch name */}
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Branch Name / Title</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="e.g. Samora Machel Ave" placeholderTextColor={colors.textSemi} value={formData.title} onChangeText={(text) => setFormData({ ...formData, title: text })} />
          </View>

          {/* Address */}
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Address</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="Full address string" placeholderTextColor={colors.textSemi} value={formData.address} onChangeText={(text) => setFormData({ ...formData, address: text })} />
          </View>

          {/* Coordinates */}
          <View className="flex-row justify-between">
            <View className="w-[48%]">
              <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Latitude</Text>
              <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="-17.82" placeholderTextColor={colors.textSemi} keyboardType="numeric" value={formData.latitude} onChangeText={(text) => setFormData({ ...formData, latitude: text })} />
            </View>
            <View className="w-[48%]">
              <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Longitude</Text>
              <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="31.05" placeholderTextColor={colors.textSemi} keyboardType="numeric" value={formData.longitude} onChangeText={(text) => setFormData({ ...formData, longitude: text })} />
            </View>
          </View>

          {/* Category — chip single-select. Drives deriveVibes() + classifyActivities(). */}
          <View style={{ marginTop: 8 }}>
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 2 }}>Category</Text>
            <Text style={{ color: colors.textSemi, fontSize: 12, marginBottom: 12 }}>
              Sets how this branch is classified — drives vibe derivation and activity matching for the planner.
            </Text>
            <CategoryChips
              groups={CATEGORY_GROUPS}
              selected={formData.category}
              onSelect={(k) => setFormData((f) => ({ ...f, category: k }))}
              colors={colors}
            />
          </View>

          {/* Contact */}
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Phone</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="+263 77 123 4567" placeholderTextColor={colors.textSemi} keyboardType="phone-pad" value={formData.phone} onChangeText={(text) => setFormData({ ...formData, phone: text })} />
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Website</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="https://..." placeholderTextColor={colors.textSemi} keyboardType="url" autoCapitalize="none" value={formData.website} onChangeText={(text) => setFormData({ ...formData, website: text })} />
          </View>

          {/* Status */}
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Status</Text>
            <View className="flex-row rounded-lg overflow-hidden border" style={{ borderColor: colors.border }}>
              <TouchableOpacity onPress={() => setFormData({ ...formData, status: 'Open' })} style={{ backgroundColor: formData.status === 'Open' ? colors.accent : colors.surface }} className="flex-1 py-3 items-center">
                <Text style={{ color: formData.status === 'Open' ? colors.background : colors.textPrimary, fontWeight: '700' }}>Open</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setFormData({ ...formData, status: 'Temporarily closed' })} style={{ backgroundColor: formData.status === 'Temporarily closed' ? '#F27D66' : colors.surface }} className="flex-1 py-3 items-center border-l">
                <Text style={{ color: formData.status === 'Temporarily closed' ? '#0B100D' : colors.textPrimary, fontWeight: '700' }}>Closed</Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity style={{ backgroundColor: colors.accent }} className="p-4 rounded-xl mt-6 items-center" onPress={handleSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: 'bold', fontSize: 18 }}>{editingId ? 'Save Changes' : 'Create Location'}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  const shownLocations = cityFilter === 'All'
    ? locations
    : locations.filter((l) => (l.restaurants?.city || DEFAULT_CITY) === cityFilter);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="px-4 py-6 flex-row justify-between items-center">
        <View className="flex-row items-center gap-3">
          <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.push('/admin' as any)} className="p-2 rounded-full" style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }}>
              <View style={{ pointerEvents: 'none' }}><ChevronLeft size={20} color={colors.textPrimary} /></View>
            </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 32, fontWeight: '800' }}>Locations</Text>
        </View>
        <TouchableOpacity style={{ backgroundColor: colors.accent, zIndex: 10 }} className="flex-row items-center px-4 py-2.5 rounded-full shadow-sm" onPress={() => { resetForm(); setIsFormOpen(true); }}>
          <View style={{ pointerEvents: 'none' }}><Plus size={20} color={colors.background} className="mr-1.5" /></View>
          <Text style={{ color: colors.background, fontWeight: '700' }}>Add New</Text>
        </TouchableOpacity>
      </View>

      {/* City filter — 'All' + each city. flexGrow:0 stops the row stretching on web. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginBottom: 8 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {['All', ...CITIES].map((c) => (
          <Chip key={c} label={c} active={cityFilter === c} onPress={() => setCityFilter(c)} />
        ))}
      </ScrollView>

      {loading ? <ActivityIndicator size="large" color={colors.accent} className="mt-10" /> : shownLocations.length === 0 ? (
        <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>
          {cityFilter === 'All' ? 'No locations found.' : `No locations in ${cityFilter}.`}
        </Text>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
          {shownLocations.map((loc) => {
            const categoryDef = ALL_CATEGORIES.find((c) => c.key === loc.category);
            return (
              <View key={loc.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="p-5 rounded-2xl mb-4 shadow-sm">
                <View className="flex-row justify-between items-start">
                  <View className="flex-1 pr-4">
                    <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700', marginBottom: 2 }}>
                      {loc.restaurants?.name}{loc.title ? ` — ${loc.title}` : ''}
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 8 }} numberOfLines={1}>
                      {loc.address || 'No address provided'}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <View style={{ backgroundColor: loc.status === 'Open' ? '#5FD6A420' : '#F27D6620', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
                        <Text style={{ color: loc.status === 'Open' ? '#5FD6A4' : '#F27D66', fontSize: 12, fontWeight: '700' }}>{loc.status}</Text>
                      </View>
                      {categoryDef ? (
                        <View style={{ backgroundColor: colors.accent + '20', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
                          <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>{categoryDef.label}</Text>
                        </View>
                      ) : loc.category ? (
                        <View style={{ backgroundColor: colors.accent + '15', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
                          <Text style={{ color: colors.textSemi, fontSize: 12 }}>{loc.category}</Text>
                        </View>
                      ) : (
                        <Text style={{ color: colors.textSemi, fontSize: 12, fontStyle: 'italic' }}>No category — tap edit to tag</Text>
                      )}
                    </View>
                  </View>
                  <View className="flex-row gap-3">
                    <TouchableOpacity onPress={() => openEditForm(loc)} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, zIndex: 10 }} className="p-2.5 rounded-xl">
                      <View style={{ pointerEvents: 'none' }}><Pencil size={20} color={colors.accent} /></View>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDelete(loc.id)} style={{ backgroundColor: '#F27D6620', zIndex: 10 }} className="p-2.5 rounded-xl">
                      <View style={{ pointerEvents: 'none' }}><Trash2 size={20} color="#F27D66" /></View>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
