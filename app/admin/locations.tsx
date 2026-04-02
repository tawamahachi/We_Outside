import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Plus, Pencil, Trash2, ChevronLeft } from 'lucide-react-native';
import { useTheme } from '@/context/ThemeContext';

type Restaurant = { id: string; name: string; };
type Location = { id: string; restaurant_id: string; title: string | null; address: string | null; latitude: number | null; longitude: number | null; status: string; restaurants?: Restaurant; };

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

export default function AdminLocations() {
  const { colors } = useTheme();
  const [locations, setLocations] = useState<Location[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ restaurant_id: '', title: '', address: '', latitude: '', longitude: '', status: 'Open' });

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const [locationsRes, restaurantsRes] = await Promise.all([
        (supabase as any).from('locations').select('*, restaurants(id, name)').order('title', { ascending: true, nullsFirst: false }),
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
      restaurant_id: formData.restaurant_id, title: formData.title || null, address: formData.address || null,
      latitude: formData.latitude ? parseFloat(formData.latitude) : null, longitude: formData.longitude ? parseFloat(formData.longitude) : null, status: formData.status,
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

  function resetForm() { setEditingId(null); setFormData({ restaurant_id: '', title: '', address: '', latitude: '', longitude: '', status: 'Open' }); }

  function openEditForm(loc: Location) {
    setFormData({
      restaurant_id: loc.restaurant_id, title: loc.title || '', address: loc.address || '',
      latitude: loc.latitude ? loc.latitude.toString() : '', longitude: loc.longitude ? loc.longitude.toString() : '', status: loc.status || 'Open',
    });
    setEditingId(loc.id); setIsFormOpen(true);
  }

  if (isFormOpen) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16 }}>
        <View className="flex-row items-center mb-6 mt-2">
          <TouchableOpacity onPress={() => setIsFormOpen(false)} className="mr-3 p-2 rounded-full" style={{ backgroundColor: colors.surface, zIndex: 10 }}>
            <View style={{ pointerEvents: 'none' }}><ChevronLeft size={24} color={colors.textPrimary} /></View>
          </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}>{editingId ? 'Edit Location' : 'Add New Location'}</Text>
        </View>

        <View className="space-y-4">
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 8, fontWeight: '600' }}>Venue (Restaurant) *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
              {restaurants.map(r => (
                <TouchableOpacity
                  key={r.id} onPress={() => setFormData({ ...formData, restaurant_id: r.id })}
                  style={{ backgroundColor: formData.restaurant_id === r.id ? colors.primary : colors.surface, borderColor: formData.restaurant_id === r.id ? colors.primary : colors.border, borderWidth: 1 }}
                  className="px-5 py-2.5 rounded-full mr-3 shadow-sm"
                >
                  <Text style={{ color: formData.restaurant_id === r.id ? colors.background : colors.textPrimary, fontWeight: formData.restaurant_id === r.id ? '700' : '500' }}>{r.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Branch Name/Title</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="e.g. Samora Machel Ave" placeholderTextColor={colors.textSemi} value={formData.title} onChangeText={(text) => setFormData({ ...formData, title: text })} />
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Address</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="Full address string" placeholderTextColor={colors.textSemi} value={formData.address} onChangeText={(text) => setFormData({ ...formData, address: text })} />
          </View>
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
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Status</Text>
            <View className="flex-row rounded-lg overflow-hidden border" style={{ borderColor: colors.border }}>
              <TouchableOpacity onPress={() => setFormData({ ...formData, status: 'Open' })} style={{ backgroundColor: formData.status === 'Open' ? colors.primary : colors.surface }} className="flex-1 py-3 items-center">
                <Text style={{ color: formData.status === 'Open' ? colors.background : colors.textPrimary, fontWeight: '700' }}>Open</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setFormData({ ...formData, status: 'Temporarily closed' })} style={{ backgroundColor: formData.status === 'Temporarily closed' ? '#ef4444' : colors.surface }} className="flex-1 py-3 items-center border-l">
                <Text style={{ color: formData.status === 'Temporarily closed' ? '#ffffff' : colors.textPrimary, fontWeight: '700' }}>Closed</Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity style={{ backgroundColor: colors.primary, shadowColor: colors.cardShadow, shadowOpacity: 0.1, shadowRadius: 4 }} className="p-4 rounded-xl mt-6 items-center shadow-sm" onPress={handleSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: 'bold', fontSize: 18 }}>{editingId ? 'Save Changes' : 'Create Location'}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="px-4 py-6 flex-row justify-between items-center">
        <Text style={{ color: colors.textPrimary, fontSize: 32, fontWeight: '800' }}>Locations</Text>
        <TouchableOpacity style={{ backgroundColor: colors.primary, zIndex: 10 }} className="flex-row items-center px-4 py-2.5 rounded-full shadow-sm" onPress={() => { resetForm(); setIsFormOpen(true); }}>
          <View style={{ pointerEvents: 'none' }}><Plus size={20} color={colors.background} className="mr-1.5" /></View>
          <Text style={{ color: colors.background, fontWeight: '700' }}>Add New</Text>
        </TouchableOpacity>
      </View>

      {loading ? <ActivityIndicator size="large" color={colors.primary} className="mt-10" /> : locations.length === 0 ? <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>No locations found.</Text> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
          {locations.map((loc) => (
            <View key={loc.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="p-5 rounded-2xl mb-4 flex-row justify-between items-center shadow-sm">
              <View className="flex-1 pr-4">
                <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700', marginBottom: 2 }}>{loc.restaurants?.name} {loc.title ? `- ${loc.title}` : ''}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 14 }} className="mt-1 mb-1" numberOfLines={1}>{loc.address || 'No address provided'}</Text>
                <View className="flex-row">
                  <View style={{ backgroundColor: loc.status === 'Open' ? '#22c55e20' : '#ef444420', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Text style={{ color: loc.status === 'Open' ? '#22c55e' : '#ef4444', fontSize: 12, fontWeight: '700' }}>{loc.status}</Text>
                  </View>
                </View>
              </View>
              <View className="flex-row gap-3">
                <TouchableOpacity onPress={() => openEditForm(loc)} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, zIndex: 10 }} className="p-2.5 rounded-xl">
                  <View style={{ pointerEvents: 'none' }}><Pencil size={20} color={colors.primary} /></View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(loc.id)} style={{ backgroundColor: '#ef444420', zIndex: 10 }} className="p-2.5 rounded-xl">
                  <View style={{ pointerEvents: 'none' }}><Trash2 size={20} color="#ef4444" /></View>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
