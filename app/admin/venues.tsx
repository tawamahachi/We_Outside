import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Plus, Pencil, Trash2, ChevronLeft } from 'lucide-react-native';
import { useTheme } from '@/context/ThemeContext';

type Venue = { id: string; name: string; slug: string; description: string; price_range: string; };

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

export default function AdminVenues() {
  const { colors } = useTheme();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: '', slug: '', description: '', price_range: '' });

  useEffect(() => { fetchVenues(); }, []);

  async function fetchVenues() {
    try {
      setLoading(true);
      const { data, error } = await (supabase as any).from('restaurants').select('*').order('name');
      if (error) throw error;
      setVenues(data || []);
    } catch (error: any) { showAlert('Error fetching venues', error.message); } finally { setLoading(false); }
  }

  async function handleSubmit() {
    if (!formData.name || !formData.slug) { showAlert('Error', 'Name and Slug are required'); return; }
    try {
      setLoading(true);
      if (editingId) {
        const { error } = await (supabase as any).from('restaurants').update(formData as any).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('restaurants').insert([formData] as any);
        if (error) throw error;
      }
      setIsFormOpen(false); setEditingId(null); setFormData({ name: '', slug: '', description: '', price_range: '' });
      await fetchVenues();
    } catch (error: any) { showAlert('Error saving venue', error.message); console.error(error); } finally { setLoading(false); }
  }

  async function handleDelete(id: string) {
    const confirmMsg = 'Deleting this venue deletes all its locations and menus. Proceed?';
    if (Platform.OS === 'web') {
      if (!window.confirm(confirmMsg)) return;
      deleteRecord(id);
    } else {
      Alert.alert('Delete Venue', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteRecord(id) }
      ]);
    }
  }

  async function deleteRecord(id: string) {
    try {
      setLoading(true);
      const { error } = await (supabase as any).from('restaurants').delete().eq('id', id);
      if (error) throw error;
      await fetchVenues();
    } catch (error: any) { showAlert('Error deleting venue', error.message); console.error(error); setLoading(false); }
  }

  function openEditForm(venue: Venue) {
    setFormData({
      name: venue.name, slug: venue.slug, description: venue.description || '', price_range: venue.price_range || '',
    });
    setEditingId(venue.id);
    setIsFormOpen(true);
  }

  if (isFormOpen) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16 }}>
        <View className="flex-row items-center mb-6 mt-2">
          <TouchableOpacity onPress={() => setIsFormOpen(false)} className="mr-3 p-2 rounded-full" style={{ backgroundColor: colors.surface }}>
            <View style={{ pointerEvents: 'none' }}><ChevronLeft size={24} color={colors.textPrimary} /></View>
          </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}>{editingId ? 'Edit Venue' : 'Add New Venue'}</Text>
        </View>

        <View className="space-y-4">
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Name *</Text>
            <TextInput
              style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }}
              className="p-4 rounded-xl text-base" placeholder="e.g. KFC" placeholderTextColor={colors.textSemi}
              value={formData.name} onChangeText={(text) => setFormData({ ...formData, name: text, slug: text.toLowerCase().replace(/\s+/g, '-') })}
            />
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Slug *</Text>
            <TextInput
              style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }}
              className="p-4 rounded-xl text-base" placeholder="e.g. kfc" placeholderTextColor={colors.textSemi}
              value={formData.slug} onChangeText={(text) => setFormData({ ...formData, slug: text })} autoCapitalize="none"
            />
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Description</Text>
            <TextInput
              style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, height: 100, textAlignVertical: 'top' }}
              className="p-4 rounded-xl text-base" placeholder="Brief description" placeholderTextColor={colors.textSemi}
              multiline value={formData.description} onChangeText={(text) => setFormData({ ...formData, description: text })}
            />
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Price Range</Text>
            <TextInput
              style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }}
              className="p-4 rounded-xl text-base" placeholder="e.g. $, $$, $$$" placeholderTextColor={colors.textSemi}
              value={formData.price_range} onChangeText={(text) => setFormData({ ...formData, price_range: text })}
            />
          </View>

          <TouchableOpacity style={{ backgroundColor: colors.primary, shadowColor: colors.cardShadow, shadowOpacity: 0.1, shadowRadius: 4 }} className="p-4 rounded-xl mt-6 items-center shadow-sm" onPress={handleSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: 'bold', fontSize: 18 }}>{editingId ? 'Save Changes' : 'Create Venue'}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="px-4 py-6 flex-row justify-between items-center">
        <Text style={{ color: colors.textPrimary, fontSize: 32, fontWeight: '800' }}>Venues</Text>
        <TouchableOpacity style={{ backgroundColor: colors.primary }} className="flex-row items-center px-4 py-2.5 rounded-full shadow-sm" onPress={() => { setEditingId(null); setFormData({ name: '', slug: '', description: '', price_range: '' }); setIsFormOpen(true); }}>
          <View style={{ pointerEvents: 'none' }}><Plus size={20} color={colors.background} className="mr-1.5" /></View>
          <Text style={{ color: colors.background, fontWeight: '700' }}>Add New</Text>
        </TouchableOpacity>
      </View>

      {loading ? <ActivityIndicator size="large" color={colors.primary} className="mt-10" /> : venues.length === 0 ? <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>No venues found.</Text> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
          {venues.map((venue) => (
            <View key={venue.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="p-5 rounded-2xl mb-4 flex-row justify-between items-center shadow-sm">
              <View className="flex-1 pr-4">
                <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700', marginBottom: 2 }}>{venue.name}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 14 }}>/{venue.slug} • {venue.price_range || 'No pricing defined'}</Text>
              </View>
              <View className="flex-row gap-3 pointer-events-auto">
                <TouchableOpacity onPress={() => openEditForm(venue)} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, zIndex: 10 }} className="p-2.5 rounded-xl">
                  <View style={{ pointerEvents: 'none' }}><Pencil size={20} color={colors.primary} /></View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(venue.id)} style={{ backgroundColor: '#ef444420', zIndex: 10 }} className="p-2.5 rounded-xl">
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
