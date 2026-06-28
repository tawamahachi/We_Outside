import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, Modal, Alert, Platform, FlatList,
} from 'react-native';
import { Image } from 'expo-image';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  Search, Plus, X, AlertCircle, CheckCircle2,
  RefreshCw, ChevronRight, Trash2, EyeOff,
} from 'lucide-react-native';
import { vibeLabel } from '@/lib/vibes';

// ─── Types ──────────────────────────────────────────────────────────────────

type RestaurantCard = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price_range: string | null;
  vibes: string[];
  thumbnail: string | null;
  location_count: number;
  menu_item_count: number;
  has_coords: boolean;
  is_active: boolean;
};

type FilterKey = 'all' | 'no_menu' | 'no_location' | 'no_coords' | 'no_tags' | 'hidden';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'no_menu', label: 'No Menu' },
  { key: 'no_location', label: 'No Location' },
  { key: 'no_coords', label: 'No Coords' },
  { key: 'no_tags', label: 'No Tags' },
  { key: 'hidden', label: 'Hidden' },
];

const showAlert = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${msg}`);
  else Alert.alert(title, msg);
};

function completeness(r: RestaurantCard): number {
  let score = 0;
  if (r.menu_item_count > 0) score++;
  if (r.location_count > 0) score++;
  if (r.has_coords) score++;
  if (r.description) score++;
  if (r.price_range) score++;
  if (r.vibes.length > 0) score++;
  return Math.round((score / 6) * 100);
}

function applyFilter(items: RestaurantCard[], filter: FilterKey): RestaurantCard[] {
  switch (filter) {
    case 'no_menu': return items.filter(r => r.menu_item_count === 0);
    case 'no_location': return items.filter(r => r.location_count === 0);
    case 'no_coords': return items.filter(r => !r.has_coords);
    case 'no_tags': return items.filter(r => r.vibes.length === 0);
    case 'hidden': return items.filter(r => !r.is_active);
    default: return items;
  }
}

const emptyVenueForm = { name: '', slug: '', description: '', price_range: '' };

// ════════════════════════════════════════════════════════════════════════════
// Component
// ════════════════════════════════════════════════════════════════════════════

export default function AdminRestaurantList() {
  const { colors } = useTheme();
  const router = useRouter();

  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');

  // Add-venue modal
  const [venueModal, setVenueModal] = useState(false);
  const [venueForm, setVenueForm] = useState(emptyVenueForm);
  const [venueSaving, setVenueSaving] = useState(false);

  // ─── Fetch ───────────────────────────────────────────────────────────────

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const PAGE = 1000;
      async function fetchAll(table: string, columns: string) {
        let all: any[] = [], from = 0;
        for (;;) {
          const { data, error } = await (supabase as any).from(table).select(columns).range(from, from + PAGE - 1);
          if (error) throw error;
          all = all.concat(data || []);
          if ((data?.length ?? 0) < PAGE) break;
          from += PAGE;
        }
        return all;
      }

      const [rData, lData, miData] = await Promise.all([
        (supabase as any).from('restaurants').select('id, name, slug, description, price_range, vibes, is_active').order('name').range(0, 9999),
        fetchAll('locations', 'id, restaurant_id, latitude, longitude, thumbnail'),
        fetchAll('menu_items', 'id, restaurant_id'),
      ]);

      const rRows = rData.data || [];

      const locsByRestaurant: Record<string, { count: number; has_coords: boolean; thumbnail: string | null }> = {};
      for (const l of lData) {
        if (!locsByRestaurant[l.restaurant_id]) {
          locsByRestaurant[l.restaurant_id] = { count: 0, has_coords: false, thumbnail: null };
        }
        locsByRestaurant[l.restaurant_id].count++;
        if (l.latitude && l.longitude) locsByRestaurant[l.restaurant_id].has_coords = true;
        if (l.thumbnail && !locsByRestaurant[l.restaurant_id].thumbnail) {
          locsByRestaurant[l.restaurant_id].thumbnail = l.thumbnail;
        }
      }

      const menuCountByRestaurant: Record<string, number> = {};
      for (const mi of miData) {
        menuCountByRestaurant[mi.restaurant_id] = (menuCountByRestaurant[mi.restaurant_id] || 0) + 1;
      }

      const cards: RestaurantCard[] = rRows.map((r: any) => {
        const locInfo = locsByRestaurant[r.id];
        return {
          id: r.id,
          name: r.name,
          slug: r.slug,
          description: r.description,
          price_range: r.price_range,
          vibes: Array.isArray(r.vibes) ? r.vibes : [],
          thumbnail: locInfo?.thumbnail ?? null,
          location_count: locInfo?.count ?? 0,
          menu_item_count: menuCountByRestaurant[r.id] ?? 0,
          has_coords: locInfo?.has_coords ?? false,
          is_active: r.is_active !== false,
        };
      });

      setRestaurants(cards);
    } catch (e: any) {
      showAlert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchData(true); }, [fetchData]));

  // ─── Derived ─────────────────────────────────────────────────────────────

  const filtered = applyFilter(
    restaurants.filter(r => r.name.toLowerCase().includes(search.toLowerCase())),
    activeFilter,
  );

  const stats = {
    total: restaurants.length,
    noMenu: restaurants.filter(r => r.menu_item_count === 0).length,
    noLocation: restaurants.filter(r => r.location_count === 0).length,
    hidden: restaurants.filter(r => !r.is_active).length,
  };

  // ─── Venue CRUD ──────────────────────────────────────────────────────────

  async function saveVenue() {
    if (!venueForm.name || !venueForm.slug) { showAlert('Error', 'Name and slug are required'); return; }
    setVenueSaving(true);
    try {
      const { error } = await (supabase as any).from('restaurants').insert([venueForm] as any);
      if (error) throw error;
      setVenueModal(false);
      setVenueForm(emptyVenueForm);
      await fetchData(true);
    } catch (e: any) { showAlert('Error', e.message); } finally { setVenueSaving(false); }
  }

  async function deleteVenue(id: string, name: string) {
    const msg = `Delete "${name}" and all its locations + menus?`;
    const doDelete = async () => {
      try {
        const { error } = await (supabase as any).from('restaurants').delete().eq('id', id);
        if (error) throw error;
        await fetchData(true);
      } catch (e: any) { showAlert('Error', e.message); }
    };
    if (Platform.OS === 'web') { if (window.confirm(msg)) doDelete(); }
    else Alert.alert('Delete Venue', msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: doDelete }]);
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
     <View style={{ flex: 1, width: '100%', maxWidth: 820, alignSelf: 'center' }}>

      {/* Stats bar */}
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: 12, paddingVertical: 10 }}>
        {[
          { label: 'Total', value: String(stats.total), color: colors.accent },
          { label: 'No Menu', value: String(stats.noMenu), color: stats.noMenu > 0 ? '#ef4444' : '#22c55e' },
          { label: 'No Location', value: String(stats.noLocation), color: stats.noLocation > 0 ? '#ef4444' : '#22c55e' },
          { label: 'Hidden', value: String(stats.hidden), color: stats.hidden > 0 ? '#f59e0b' : '#22c55e' },
        ].map((s, i, arr) => (
          <View key={s.label} style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center', marginRight: i < arr.length - 1 ? 8 : 0 }}>
            <Text style={{ color: loading ? colors.textSecondary : s.color, fontSize: 20, fontWeight: '800' }}>{loading ? '…' : s.value}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 10, fontWeight: '600', marginTop: 1 }}>{s.label}</Text>
          </View>
        ))}
      </View>

      {/* Search + Add + Refresh */}
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginRight: 8 }}>
          <Search size={16} color={colors.textSecondary} style={{ marginRight: 8 }} />
          <TextInput placeholder="Search restaurants…" placeholderTextColor={colors.textSecondary} style={{ flex: 1, color: colors.textPrimary, fontSize: 15 }} value={search} onChangeText={setSearch} />
          {search.length > 0 && <TouchableOpacity onPress={() => setSearch('')}><X size={14} color={colors.textSecondary} /></TouchableOpacity>}
        </View>
        <TouchableOpacity onPress={() => { setVenueForm(emptyVenueForm); setVenueModal(true); }} style={{ backgroundColor: colors.accent, borderRadius: 12, padding: 11, marginRight: 8 }}>
          <Plus size={20} color={colors.background} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => fetchData(true)} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 11 }}>
          <RefreshCw size={20} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginTop: 8, marginBottom: 4 }} contentContainerStyle={{ paddingHorizontal: 12, alignItems: 'center' }}>
        {FILTERS.map((f, i) => {
          const active = activeFilter === f.key;
          const count = f.key === 'all' ? restaurants.length : applyFilter(restaurants, f.key).length;
          return (
            <TouchableOpacity key={f.key} onPress={() => setActiveFilter(f.key)} style={{ backgroundColor: active ? colors.accent : colors.surface, borderColor: active ? colors.accent : colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, marginRight: i < FILTERS.length - 1 ? 8 : 0 }}>
              <Text style={{ color: active ? colors.background : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
                {f.label}{!loading ? ` (${count})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Result count */}
      <View style={{ paddingHorizontal: 12, marginBottom: 8 }}>
        <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
          {loading ? 'Loading…' : `${filtered.length} restaurant${filtered.length !== 1 ? 's' : ''}`}
        </Text>
      </View>

      {/* List */}
      {loading ? (
        <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40 }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 60 }}>
              <AlertCircle size={40} color={colors.textSecondary} style={{ marginBottom: 8 }} />
              <Text style={{ color: colors.textSecondary, fontSize: 16, fontWeight: '600' }}>No restaurants match</Text>
            </View>
          }
          renderItem={({ item: r }) => {
            const pct = completeness(r);
            const pctColor = pct >= 80 ? '#22c55e' : pct >= 50 ? '#f59e0b' : '#ef4444';
            const displayVibes = r.vibes.slice(0, 3);

            return (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push(`/admin/restaurant/${r.id}` as any)}
                style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden', opacity: r.is_active ? 1 : 0.6 }}
              >
                {/* Thumbnail */}
                <View style={{ height: 120, backgroundColor: colors.border }}>
                  {r.thumbnail ? (
                    <Image source={{ uri: r.thumbnail }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                  ) : (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: colors.textSecondary, fontSize: 36, fontWeight: '800' }}>{r.name[0]?.toUpperCase()}</Text>
                    </View>
                  )}
                  {/* Completeness bar overlay at top */}
                  <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: 'rgba(0,0,0,0.2)' }}>
                    <View style={{ width: `${pct}%`, height: 3, backgroundColor: pctColor }} />
                  </View>
                  {/* Hidden badge overlay */}
                  {!r.is_active && (
                    <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.7)', borderColor: '#f59e0b', borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <EyeOff size={11} color="#f59e0b" />
                      <Text style={{ color: '#f59e0b', fontWeight: '800', fontSize: 10, letterSpacing: 0.5 }}>HIDDEN</Text>
                    </View>
                  )}
                  {/* Delete button overlay */}
                  <TouchableOpacity
                    onPress={() => deleteVenue(r.id, r.name)}
                    style={{ position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 8, padding: 6 }}
                  >
                    <Trash2 size={14} color="#ef4444" />
                  </TouchableOpacity>
                  {/* Completeness badge */}
                  <View style={{ position: 'absolute', bottom: 8, right: 8, backgroundColor: pctColor + 'ee', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{pct}%</Text>
                  </View>
                </View>

                {/* Card body */}
                <View style={{ padding: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={{ color: colors.textPrimary, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>{r.name}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 1 }}>
                        /{r.slug}{r.price_range ? ` · ${r.price_range}` : ''}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={colors.textSecondary} style={{ marginTop: 3 }} />
                  </View>

                  {/* Vibe tags */}
                  {displayVibes.length > 0 && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      {displayVibes.map(v => (
                        <View key={v} style={{ backgroundColor: colors.accent + '20', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>{vibeLabel(v)}</Text>
                        </View>
                      ))}
                      {r.vibes.length > 3 && (
                        <View style={{ backgroundColor: colors.border, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                          <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700' }}>+{r.vibes.length - 3}</Text>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Stats row */}
                  <View style={{ flexDirection: 'row', marginTop: 10, gap: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: r.location_count > 0 ? '#22c55e' : '#ef4444', marginRight: 5 }} />
                      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                        {r.location_count} branch{r.location_count !== 1 ? 'es' : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: r.menu_item_count > 0 ? '#22c55e' : '#ef4444', marginRight: 5 }} />
                      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                        {r.menu_item_count} menu item{r.menu_item_count !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    {!r.has_coords && r.location_count > 0 && (
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <CheckCircle2 size={11} color="#f59e0b" style={{ marginRight: 4 }} />
                        <Text style={{ color: '#f59e0b', fontSize: 12, fontWeight: '600' }}>No GPS</Text>
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
     </View>

      {/* ── Add Venue Modal ───────────────────────────────────────────────── */}
      <Modal visible={venueModal} animationType="slide" transparent onRequestClose={() => setVenueModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Add New Venue</Text>
              <TouchableOpacity onPress={() => setVenueModal(false)} style={{ padding: 4 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Name *</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14 }}
                placeholder="e.g. The Fat Cat" placeholderTextColor={colors.textSecondary}
                value={venueForm.name}
                onChangeText={t => setVenueForm({ ...venueForm, name: t, slug: t.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') })}
              />
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Slug *</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14 }}
                placeholder="e.g. the-fat-cat" placeholderTextColor={colors.textSecondary} autoCapitalize="none"
                value={venueForm.slug} onChangeText={t => setVenueForm({ ...venueForm, slug: t })}
              />
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Description</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14, height: 80, textAlignVertical: 'top' }}
                placeholder="Brief description" placeholderTextColor={colors.textSecondary} multiline
                value={venueForm.description} onChangeText={t => setVenueForm({ ...venueForm, description: t })}
              />
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Price Range</Text>
              <View style={{ flexDirection: 'row', marginBottom: 24 }}>
                {['$', '$$', '$$$', '$$$$'].map((p, i, arr) => (
                  <TouchableOpacity key={p} onPress={() => setVenueForm({ ...venueForm, price_range: p })}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: venueForm.price_range === p ? colors.accent : colors.surface, borderColor: venueForm.price_range === p ? colors.accent : colors.border, borderWidth: 1, marginRight: i < arr.length - 1 ? 8 : 0 }}>
                    <Text style={{ color: venueForm.price_range === p ? colors.background : colors.textPrimary, fontWeight: '700' }}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={{ color: colors.textSemi, fontSize: 12, marginBottom: 16 }}>
                Tags, branches, menus, and photos are added in the restaurant detail page after creation.
              </Text>
              <TouchableOpacity onPress={saveVenue} disabled={venueSaving} style={{ backgroundColor: colors.accent, borderRadius: 14, padding: 16, alignItems: 'center' }}>
                {venueSaving ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: '800', fontSize: 16 }}>Create Venue</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

    </View>
  );
}
