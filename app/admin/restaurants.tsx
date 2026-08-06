import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, Alert, Platform, FlatList,
} from 'react-native';
import { Image } from 'expo-image';
import { supabase } from '@/lib/supabase';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  Search, Plus, X, CheckCircle2,
  RefreshCw, ChevronRight, Trash2, EyeOff, Eye,
} from 'lucide-react-native';
import { vibeLabel } from '@/lib/vibes';
import { serif, sans, SOFT_SHADOW_SM } from '@/lib/design';
import { Chip, EmptyState, useAdminTheme } from '@/components/admin/ui';
import { AddVenueWizard } from '@/components/admin/AddVenueWizard';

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

type FilterKey = 'all' | 'live' | 'no_menu' | 'no_location' | 'no_coords' | 'no_tags' | 'hidden';

// Live = what the app feed actually serves: is_active (restaurant_list_view WHERE)
// AND menu_item_count > 0 (lib/restaurants.ts getRestaurants filter).
const isLive = (r: RestaurantCard) => r.is_active && r.menu_item_count > 0;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live' },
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
  // Hidden venues live only under the Hidden filter — every other tab is visible-only.
  if (filter === 'hidden') return items.filter(r => !r.is_active);
  const visible = items.filter(r => r.is_active);
  switch (filter) {
    case 'live': return visible.filter(isLive);
    case 'no_menu': return visible.filter(r => r.menu_item_count === 0);
    case 'no_location': return visible.filter(r => r.location_count === 0);
    case 'no_coords': return visible.filter(r => !r.has_coords);
    case 'no_tags': return visible.filter(r => r.vibes.length === 0);
    default: return visible;
  }
}


// ════════════════════════════════════════════════════════════════════════════
// Component
// ════════════════════════════════════════════════════════════════════════════

export default function AdminRestaurantList() {
  const { colors } = useAdminTheme();
  const admin = useAdminTheme();
  const router = useRouter();

  const [restaurants, setRestaurants] = useState<RestaurantCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');

  // Add-venue wizard
  const [wizardVisible, setWizardVisible] = useState(false);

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

      const [rData, lData, miData, coverData] = await Promise.all([
        (supabase as any).from('restaurants').select('id, name, slug, description, price_range, vibes, is_active').order('name').range(0, 9999),
        fetchAll('locations', 'id, restaurant_id, latitude, longitude, thumbnail'),
        fetchAll('menu_items', 'id, restaurant_id'),
        (supabase as any).from('restaurant_photos').select('restaurant_id, image_url').eq('kind', 'hero').eq('status', 'approved').order('created_at', { ascending: false }).range(0, 9999),
      ]);

      const rRows = rData.data || [];

      // Latest approved hero per restaurant — same precedence as restaurant_list_view's cover.
      const coverByRestaurant: Record<string, string> = {};
      for (const p of coverData.data || []) {
        if (!coverByRestaurant[p.restaurant_id]) coverByRestaurant[p.restaurant_id] = p.image_url;
      }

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
          thumbnail: coverByRestaurant[r.id] ?? locInfo?.thumbnail ?? null,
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
    total: restaurants.filter(r => r.is_active).length,
    live: restaurants.filter(isLive).length,
    noMenu: applyFilter(restaurants, 'no_menu').length,
    hidden: restaurants.filter(r => !r.is_active).length,
  };

  // ─── Venue CRUD ──────────────────────────────────────────────────────────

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

  async function toggleHide(id: string, currentlyActive: boolean) {
    try {
      const { error } = await (supabase as any)
        .from('restaurants')
        .update({ is_active: !currentlyActive })
        .eq('id', id);
      if (error) throw error;
      await fetchData(true);
    } catch (e: any) { showAlert('Error', e.message); }
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
     <View style={{ flex: 1, width: '100%', maxWidth: 820, alignSelf: 'center' }}>

      {/* Stats bar */}
      <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 12 }}>
        {[
          { label: 'Total', value: String(stats.total), color: admin.green },
          { label: 'Live', value: String(stats.live), color: admin.ok },
          { label: 'No Menu', value: String(stats.noMenu), color: stats.noMenu > 0 ? admin.danger : admin.ok },
          { label: 'Hidden', value: String(stats.hidden), color: stats.hidden > 0 ? admin.warn : admin.ok },
        ].map((s, i, arr) => (
          <View key={s.label} style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, paddingVertical: 10, alignItems: 'center', marginRight: i < arr.length - 1 ? 8 : 0, ...SOFT_SHADOW_SM }}>
            <Text style={{ fontFamily: serif, color: loading ? colors.textSecondary : s.color, fontSize: 20, fontWeight: '700' }}>{loading ? '…' : s.value}</Text>
            <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 10, fontWeight: '600', marginTop: 1 }}>{s.label}</Text>
          </View>
        ))}
      </View>

      {/* Search + Add + Refresh */}
      <View style={{ paddingHorizontal: 12, paddingBottom: 4, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, marginRight: 8 }}>
          <Search size={16} color={colors.textSecondary} style={{ marginRight: 8 }} />
          <TextInput placeholder="Search restaurants…" placeholderTextColor={colors.textSemi} style={{ flex: 1, color: colors.textPrimary, fontSize: 15, fontFamily: sans }} value={search} onChangeText={setSearch} />
          {search.length > 0 && <TouchableOpacity onPress={() => setSearch('')}><X size={14} color={colors.textSecondary} /></TouchableOpacity>}
        </View>
        <TouchableOpacity onPress={() => setWizardVisible(true)} style={{ backgroundColor: admin.green, borderRadius: 999, padding: 11, marginRight: 8 }}>
          <Plus size={20} color="#0B100D" />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => fetchData(true)} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 999, padding: 11 }}>
          <RefreshCw size={20} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginTop: 8, marginBottom: 4 }} contentContainerStyle={{ paddingHorizontal: 12, alignItems: 'center', gap: 8 }}>
        {FILTERS.map((f) => {
          const count = applyFilter(restaurants, f.key).length;
          return (
            <Chip
              key={f.key}
              label={`${f.label}${!loading ? ` (${count})` : ''}`}
              active={activeFilter === f.key}
              onPress={() => setActiveFilter(f.key)}
            />
          );
        })}
      </ScrollView>

      {/* Result count */}
      <View style={{ paddingHorizontal: 12, marginBottom: 8 }}>
        <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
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
            <EmptyState title="No restaurants match" message="Try a different search or filter." />
          }
          renderItem={({ item: r }) => {
            const pct = completeness(r);
            const pctColor = pct >= 80 ? admin.ok : pct >= 50 ? admin.warn : admin.danger;
            const displayVibes = r.vibes.slice(0, 3);

            return (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push(`/admin/restaurant/${r.id}` as any)}
                style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden', opacity: r.is_active ? 1 : 0.6, ...SOFT_SHADOW_SM }}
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
                    <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.7)', borderColor: '#D98F4A', borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <EyeOff size={11} color="#D98F4A" />
                      <Text style={{ color: '#D98F4A', fontWeight: '800', fontSize: 10, letterSpacing: 0.5 }}>HIDDEN</Text>
                    </View>
                  )}
                  {/* Hide button overlay */}
                  <TouchableOpacity
                    onPress={() => toggleHide(r.id, r.is_active)}
                    style={{ position: 'absolute', top: 8, right: 38, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 8, padding: 6 }}
                  >
                    {r.is_active
                      ? <Eye size={14} color="#D98F4A" />
                      : <EyeOff size={14} color="#D98F4A" />}
                  </TouchableOpacity>
                  {/* Delete button overlay */}
                  <TouchableOpacity
                    onPress={() => deleteVenue(r.id, r.name)}
                    style={{ position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 8, padding: 6 }}
                  >
                    <Trash2 size={14} color="#F27D66" />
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
                      <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 18, fontWeight: '700' }} numberOfLines={1}>{r.name}</Text>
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
                        <View key={v} style={{ backgroundColor: admin.greenSoft, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                          <Text style={{ fontFamily: sans, color: admin.green, fontSize: 11, fontWeight: '700' }}>{vibeLabel(v)}</Text>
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
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: r.location_count > 0 ? admin.ok : admin.danger, marginRight: 5 }} />
                      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                        {r.location_count} branch{r.location_count !== 1 ? 'es' : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: r.menu_item_count > 0 ? admin.ok : admin.danger, marginRight: 5 }} />
                      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                        {r.menu_item_count} menu item{r.menu_item_count !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    {!r.has_coords && r.location_count > 0 && (
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <CheckCircle2 size={11} color={admin.warn} style={{ marginRight: 4 }} />
                        <Text style={{ color: admin.warn, fontSize: 12, fontWeight: '600' }}>No GPS</Text>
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

      <AddVenueWizard
        visible={wizardVisible}
        onClose={() => setWizardVisible(false)}
        onComplete={(id) => {
          setWizardVisible(false);
          router.push(`/admin/restaurant/${id}` as any);
        }}
      />

    </View>
  );
}
