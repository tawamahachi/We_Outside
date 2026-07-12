import { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Plus, Pencil, Trash2, ChevronLeft } from 'lucide-react-native';
import { useAdminTheme } from '@/components/admin/ui';
import { CUISINE_COUNTRY, ACTIVITY_REGEXES } from '@/lib/venue-tags';
import { VIBE_CATEGORIES, VIBES_BY_CATEGORY, vibeLabel } from '@/lib/vibes';

type Venue = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price_range: string;
  city?: string | null;
  cuisines?: string[] | null;
  activities?: string[] | null;
  vibes?: string[] | null;
};

type ThemeColors = ReturnType<typeof useAdminTheme>['colors'];

// Tag vocabularies — single sources of truth shared with the classifier and the
// home filter, so admin-tagged values match exactly what the planner queries.
const CUISINE_KEYS = Object.keys(CUISINE_COUNTRY);
const ACTIVITY_KEYS = Object.keys(ACTIVITY_REGEXES);

// Cities we operate in — single source for the venue city picker + list filter.
// ponytail: fixed list (matches the DB default of 'Harare'); add a city here
// when we expand. Free-text would fragment the filter.
const CITIES = ['Harare', 'Bulawayo', 'Gweru', 'Mutare', 'Victoria Falls'];
const DEFAULT_CITY = 'Harare';

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const emptyForm = {
  name: '', slug: '', description: '', price_range: '', city: DEFAULT_CITY,
  cuisines: [] as string[], activities: [] as string[], vibes: [] as string[],
};

const toggle = (arr: string[], key: string): string[] =>
  arr.includes(key) ? arr.filter((k) => k !== key) : [...arr, key];

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

/** A row of quick-select multi-toggle chips. */
function ChipGroup({
  options, selected, onToggle, colors,
}: {
  options: { key: string; label: string }[];
  selected: string[];
  onToggle: (key: string) => void;
  colors: ThemeColors;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((opt) => {
        const on = selected.includes(opt.key);
        return (
          <TouchableOpacity
            key={opt.key}
            onPress={() => onToggle(opt.key)}
            style={{
              backgroundColor: on ? colors.accent : colors.surface,
              borderColor: on ? colors.accent : colors.border,
              borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, zIndex: 10,
            }}
          >
            <Text style={{ color: on ? colors.background : colors.textPrimary, fontWeight: on ? '700' : '500', fontSize: 13 }}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** A row of single-select chips — used for the city picker (form) and the city
 *  filter (list, where an 'All' pseudo-option shows every venue). */
function CityChips({
  options, selected, onSelect, colors,
}: {
  options: string[];
  selected: string;
  onSelect: (value: string) => void;
  colors: ThemeColors;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((opt) => {
        const on = selected === opt;
        return (
          <TouchableOpacity
            key={opt}
            onPress={() => onSelect(opt)}
            style={{
              backgroundColor: on ? colors.accent : colors.surface,
              borderColor: on ? colors.accent : colors.border,
              borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, zIndex: 10,
            }}
          >
            <Text style={{ color: on ? colors.background : colors.textPrimary, fontWeight: on ? '700' : '500', fontSize: 13 }}>
              {opt}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** Read-only tag pills shown on each venue card. */
function TagPills({ items, colors }: { items: string[]; colors: ThemeColors }) {
  if (!items.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
      {items.map((label) => (
        <View key={label} style={{ backgroundColor: colors.accent + '20', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export default function AdminVenues() {
  const router = useRouter();
  const { colors } = useAdminTheme();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ ...emptyForm });
  const [cityFilter, setCityFilter] = useState('All');

  useEffect(() => { fetchVenues(); }, []);

  async function fetchVenues() {
    try {
      setLoading(true);
      // Not `*`: menu_raw is REVOKE'd from authenticated (20260720010000).
      const { data, error } = await (supabase as any).from('restaurants').select('id, name, slug, description, price_range, created_at, updated_at, is_active, needs_reembed, cuisines, country, activities, vibes, city').order('name');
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
      setIsFormOpen(false); setEditingId(null); setFormData({ ...emptyForm });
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
      city: venue.city || DEFAULT_CITY,
      cuisines: venue.cuisines || [], activities: venue.activities || [], vibes: venue.vibes || [],
    });
    setEditingId(venue.id);
    setIsFormOpen(true);
  }

  if (isFormOpen) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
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

          {/* ── City — single-select (which city this venue is in) ── */}
          <View style={{ marginTop: 8 }}>
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 8 }}>City</Text>
            <CityChips
              options={CITIES}
              selected={formData.city}
              onSelect={(c) => setFormData((f) => ({ ...f, city: c }))}
              colors={colors}
            />
          </View>

          {/* ── Vibes — grouped quick-select chips (a venue can carry several) ── */}
          <View style={{ marginTop: 8 }}>
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 2 }}>Vibes & Aesthetic</Text>
            <Text style={{ color: colors.textSemi, fontSize: 12, marginBottom: 12 }}>
              Tap to tag the mood of this place — the planner matches users to these.
            </Text>
            {VIBE_CATEGORIES.map((cat) => (
              <View key={cat.key} style={{ marginBottom: 14 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>
                  {cat.label.toUpperCase()} · {cat.blurb}
                </Text>
                <ChipGroup
                  options={VIBES_BY_CATEGORY[cat.key].map((v) => ({ key: v.key, label: v.label }))}
                  selected={formData.vibes}
                  onToggle={(k) => setFormData((f) => ({ ...f, vibes: toggle(f.vibes, k) }))}
                  colors={colors}
                />
              </View>
            ))}
          </View>

          {/* ── Cuisines ── */}
          <View style={{ marginTop: 4 }}>
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 8 }}>Cuisines</Text>
            <ChipGroup
              options={CUISINE_KEYS.map((k) => ({ key: k, label: titleCase(k) }))}
              selected={formData.cuisines}
              onToggle={(k) => setFormData((f) => ({ ...f, cuisines: toggle(f.cuisines, k) }))}
              colors={colors}
            />
          </View>

          {/* ── Activities ── */}
          <View style={{ marginTop: 16 }}>
            <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 8 }}>Activities</Text>
            <ChipGroup
              options={ACTIVITY_KEYS.map((k) => ({ key: k, label: titleCase(k) }))}
              selected={formData.activities}
              onToggle={(k) => setFormData((f) => ({ ...f, activities: toggle(f.activities, k) }))}
              colors={colors}
            />
          </View>

          <TouchableOpacity style={{ backgroundColor: colors.accent, shadowColor: colors.cardShadow, shadowOpacity: 0.1, shadowRadius: 4 }} className="p-4 rounded-xl mt-6 items-center shadow-sm" onPress={handleSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: 'bold', fontSize: 18 }}>{editingId ? 'Save Changes' : 'Create Venue'}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  const shownVenues = cityFilter === 'All'
    ? venues
    : venues.filter((v) => (v.city || DEFAULT_CITY) === cityFilter);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="px-4 py-6 flex-row justify-between items-center">
        <View className="flex-row items-center gap-3">
          <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.push('/admin' as any)} className="p-2 rounded-full" style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }}>
              <View style={{ pointerEvents: 'none' }}><ChevronLeft size={20} color={colors.textPrimary} /></View>
            </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 32, fontWeight: '800' }}>Venues</Text>
        </View>
        <TouchableOpacity style={{ backgroundColor: colors.accent }} className="flex-row items-center px-4 py-2.5 rounded-full shadow-sm" onPress={() => { setEditingId(null); setFormData({ ...emptyForm }); setIsFormOpen(true); }}>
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
        <CityChips options={['All', ...CITIES]} selected={cityFilter} onSelect={setCityFilter} colors={colors} />
      </ScrollView>

      {loading ? <ActivityIndicator size="large" color={colors.accent} className="mt-10" /> : shownVenues.length === 0 ? (
        <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>
          {cityFilter === 'All' ? 'No venues found.' : `No venues in ${cityFilter}.`}
        </Text>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
          {shownVenues.map((venue) => {
            const vibeLabels = (venue.vibes || []).map(vibeLabel);
            const cuisineLabels = (venue.cuisines || []).map(titleCase);
            const activityLabels = (venue.activities || []).map(titleCase);
            return (
              <View key={venue.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="p-5 rounded-2xl mb-4 shadow-sm">
                <View className="flex-row justify-between items-start">
                  <View className="flex-1 pr-4">
                    <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700', marginBottom: 2 }}>{venue.name}</Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 14 }}>/{venue.slug} • {venue.price_range || 'No pricing defined'} • {venue.city || DEFAULT_CITY}</Text>
                  </View>
                  <View className="flex-row gap-3 pointer-events-auto">
                    <TouchableOpacity onPress={() => openEditForm(venue)} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, zIndex: 10 }} className="p-2.5 rounded-xl">
                      <View style={{ pointerEvents: 'none' }}><Pencil size={20} color={colors.accent} /></View>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDelete(venue.id)} style={{ backgroundColor: '#F27D6620', zIndex: 10 }} className="p-2.5 rounded-xl">
                      <View style={{ pointerEvents: 'none' }}><Trash2 size={20} color="#F27D66" /></View>
                    </TouchableOpacity>
                  </View>
                </View>

                <TagPills items={vibeLabels} colors={colors} />
                {(cuisineLabels.length > 0 || activityLabels.length > 0) && (
                  <Text style={{ color: colors.textSemi, fontSize: 12, marginTop: 8 }}>
                    {cuisineLabels.length > 0 ? `🍽 ${cuisineLabels.join(', ')}` : ''}
                    {cuisineLabels.length > 0 && activityLabels.length > 0 ? '   ' : ''}
                    {activityLabels.length > 0 ? `🎬 ${activityLabels.join(', ')}` : ''}
                  </Text>
                )}
                {vibeLabels.length === 0 && cuisineLabels.length === 0 && activityLabels.length === 0 && (
                  <Text style={{ color: colors.textSemi, fontSize: 12, marginTop: 8, fontStyle: 'italic' }}>No tags yet — tap edit to add vibes.</Text>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
