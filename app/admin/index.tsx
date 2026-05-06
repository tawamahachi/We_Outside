import { useState, useCallback } from 'react';

import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, Modal, Alert, Platform, FlatList,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';
import { useRouter, useFocusEffect } from 'expo-router';

import {
  MapPin, Menu as MenuIcon, Search, ChevronDown,
  ChevronUp, Pencil, Trash2, Plus, X, AlertCircle,
  CheckCircle2, RefreshCw,
} from 'lucide-react-native';
import { LocationPickerModal, type PinnedLocation } from '@/components/LocationPickerModal';
import { OpenLocationCode } from 'open-location-code';



// ─── Types ──────────────────────────────────────────────────────────────────

type LocationRow = {
  id: string;
  title: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
};

type RestaurantAudit = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price_range: string | null;
  locations: LocationRow[];
  menu_item_count: number;
  menu_category_count: number;
};

type FilterKey =
  | 'all'
  | 'no_menu'
  | 'no_location'
  | 'no_coordinates'
  | 'missing_description'
  | 'missing_price';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'no_menu', label: 'No Menu' },
  { key: 'no_location', label: 'No Location' },
  { key: 'no_coordinates', label: 'No Coords' },
  { key: 'missing_description', label: 'No Description' },
  { key: 'missing_price', label: 'No Price Range' },
];

// ─── Helpers ────────────────────────────────────────────────────────────────

const showAlert = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${msg}`);
  else Alert.alert(title, msg);
};

function completeness(r: RestaurantAudit): number {
  let score = 0;
  const total = 5;
  if (r.menu_item_count > 0) score++;
  if (r.locations.length > 0) score++;
  if (r.locations.some(l => l.latitude && l.longitude)) score++;
  if (r.description) score++;
  if (r.price_range) score++;
  return Math.round((score / total) * 100);
}

function applyFilter(items: RestaurantAudit[], filter: FilterKey): RestaurantAudit[] {
  switch (filter) {
    case 'no_menu': return items.filter(r => r.menu_item_count === 0);
    case 'no_location': return items.filter(r => r.locations.length === 0);
    case 'no_coordinates':
      return items.filter(r =>
        r.locations.length > 0 &&
        r.locations.some(l => !l.latitude || !l.longitude)
      );
    case 'missing_description': return items.filter(r => !r.description);
    case 'missing_price': return items.filter(r => !r.price_range);
    default: return items;
  }
}

// ─── Status Tag ─────────────────────────────────────────────────────────────

function StatusTag({ ok, label }: { ok: boolean; label: string }) {
  const bg = ok ? '#22c55e18' : '#ef444418';
  const color = ok ? '#22c55e' : '#ef4444';
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, marginRight: 6, marginTop: 4, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ marginRight: 3 }}>
        {ok
          ? <CheckCircle2 size={11} color={color} />
          : <AlertCircle size={11} color={color} />}
      </View>
      <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

// ─── Form defaults ───────────────────────────────────────────────────────────

const emptyVenueForm = { name: '', slug: '', description: '', price_range: '' };
const emptyLocForm = { restaurant_id: '', title: '', address: '', latitude: '', longitude: '', plusCode: '', status: 'Open', multiLocations: [] as PinnedLocation[] };

// ════════════════════════════════════════════════════════════════════════════
// Main Component
// ════════════════════════════════════════════════════════════════════════════

export default function RestaurantAuditDashboard() {
  const { colors } = useTheme();
  const router = useRouter();

  const [restaurants, setRestaurants] = useState<RestaurantAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // Venue modal
  const [venueModal, setVenueModal] = useState(false);
  const [venueEditId, setVenueEditId] = useState<string | null>(null);
  const [venueForm, setVenueForm] = useState(emptyVenueForm);
  const [venueSaving, setVenueSaving] = useState(false);

  // Location modal
  const [locModal, setLocModal] = useState(false);
  const [locEditId, setLocEditId] = useState<string | null>(null);
  const [locForm, setLocForm] = useState(emptyLocForm);
  const [locSaving, setLocSaving] = useState(false);

  // Map picker
  const [mapPickerVisible, setMapPickerVisible] = useState(false);


  // ─── Fetch (paginated to bypass Supabase 1000-row limit) ──────────────────

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      // Helper: fetch ALL rows from a table in batches of 1000
      async function fetchAll(table: string, columns: string) {
        const PAGE_SIZE = 1000;
        let all: any[] = [];
        let from = 0;
        let hasMore = true;
        while (hasMore) {
          const { data, error } = await (supabase as any)
            .from(table)
            .select(columns)
            .range(from, from + PAGE_SIZE - 1);
          if (error) throw error;
          all = all.concat(data || []);
          hasMore = (data?.length ?? 0) === PAGE_SIZE;
          from += PAGE_SIZE;
        }
        return all;
      }

      // Fetch everything in parallel
      const [rData, lData, miData, mcData] = await Promise.all([
        (async () => {
          const { data, error } = await (supabase as any)
            .from('restaurants')
            .select('id, name, slug, description, price_range')
            .order('name')
            .range(0, 9999);
          if (error) throw error;
          return data || [];
        })(),
        fetchAll('locations', 'id, restaurant_id, title, address, latitude, longitude, status'),
        fetchAll('menu_items', 'id, restaurant_id'),
        fetchAll('menu_categories', 'id, restaurant_id'),
      ]);

      const locationsByRestaurant: Record<string, LocationRow[]> = {};
      for (const l of lData) {
        if (!locationsByRestaurant[l.restaurant_id]) locationsByRestaurant[l.restaurant_id] = [];
        locationsByRestaurant[l.restaurant_id].push(l);
      }

      const itemCountByRestaurant: Record<string, number> = {};
      for (const mi of miData) {
        itemCountByRestaurant[mi.restaurant_id] = (itemCountByRestaurant[mi.restaurant_id] || 0) + 1;
      }

      const catCountByRestaurant: Record<string, number> = {};
      for (const mc of mcData) {
        catCountByRestaurant[mc.restaurant_id] = (catCountByRestaurant[mc.restaurant_id] || 0) + 1;
      }

      const audits: RestaurantAudit[] = rData.map((r: any) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description,
        price_range: r.price_range,
        locations: locationsByRestaurant[r.id] || [],
        menu_item_count: itemCountByRestaurant[r.id] || 0,
        menu_category_count: catCountByRestaurant[r.id] || 0,
      }));

      setRestaurants(audits);
    } catch (e: any) {
      showAlert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }, []);


  // Refresh on every tab focus so menu/location edits made elsewhere show immediately
  useFocusEffect(
    useCallback(() => {
      fetchData(true);
    }, [fetchData])
  );



  // ─── Derived ─────────────────────────────────────────────────────────────

  const filtered = applyFilter(
    restaurants.filter(r => r.name.toLowerCase().includes(search.toLowerCase())),
    activeFilter,
  );

  const stats = {
    total: restaurants.length,
    noMenu: restaurants.filter(r => r.menu_item_count === 0).length,
    noLocation: restaurants.filter(r => r.locations.length === 0).length,
    noCoords: restaurants.filter(r =>
      r.locations.length > 0 && r.locations.some(l => !l.latitude || !l.longitude)
    ).length,
  };

  // ─── Toggle expand ───────────────────────────────────────────────────────

  function toggleExpand(id: string) {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  // ─── Venue CRUD ──────────────────────────────────────────────────────────

  function openAddVenue() {
    setVenueEditId(null);
    setVenueForm(emptyVenueForm);
    setVenueModal(true);
  }

  function openEditVenue(r: RestaurantAudit) {
    setVenueEditId(r.id);
    setVenueForm({ name: r.name, slug: r.slug, description: r.description || '', price_range: r.price_range || '' });
    setVenueModal(true);
  }

  async function saveVenue() {
    if (!venueForm.name || !venueForm.slug) { showAlert('Error', 'Name and slug are required'); return; }
    setVenueSaving(true);
    try {
      if (venueEditId) {
        const { error } = await (supabase as any).from('restaurants').update(venueForm as any).eq('id', venueEditId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('restaurants').insert([venueForm] as any);
        if (error) throw error;
      }
      setVenueModal(false);
      await fetchData(true);
    } catch (e: any) { showAlert('Error', e.message); } finally { setVenueSaving(false); }
  }

  async function deleteVenue(id: string) {
    const msg = 'Deleting this venue removes all its locations and menus. Proceed?';
    if (Platform.OS === 'web') {
      if (!window.confirm(msg)) return;
      try {
        const { error } = await (supabase as any).from('restaurants').delete().eq('id', id);
        if (error) throw error;
        await fetchData(true);
      } catch (e: any) { showAlert('Error', e.message); }
    } else {
      Alert.alert('Delete Venue', msg, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive', onPress: async () => {
            try {
              const { error } = await (supabase as any).from('restaurants').delete().eq('id', id);
              if (error) throw error;
              await fetchData(true);
            } catch (e: any) { showAlert('Error', e.message); }
          }
        },
      ]);
    }
  }

  // ─── Location CRUD ───────────────────────────────────────────────────────

  function openAddLocation(restaurantId: string) {
    setLocEditId(null);
    setLocForm({ ...emptyLocForm, restaurant_id: restaurantId });
    setLocModal(true);
  }

  function openEditLocation(loc: LocationRow, restaurantId: string) {
    setLocEditId(loc.id);
    setLocForm({
      restaurant_id: restaurantId,
      title: loc.title || '',
      address: loc.address || '',
      latitude: loc.latitude ? String(loc.latitude) : '',
      longitude: loc.longitude ? String(loc.longitude) : '',
      plusCode: '',
      status: loc.status || 'Open',
      multiLocations: []
    });
    setLocModal(true);
  }

  async function saveLocation() {
    if (!locForm.restaurant_id) { showAlert('Error', 'No restaurant linked'); return; }
    setLocSaving(true);
    try {
      if (locEditId) {
        const payload = {
          restaurant_id: locForm.restaurant_id,
          title: locForm.title || null,
          address: locForm.address || null,
          latitude: locForm.latitude ? parseFloat(locForm.latitude) : null,
          longitude: locForm.longitude ? parseFloat(locForm.longitude) : null,
          status: locForm.status,
        };
        const { error } = await (supabase as any).from('locations').update(payload as any).eq('id', locEditId);
        if (error) throw error;
      } else {
        if (locForm.multiLocations.length > 0) {
          const payloads = locForm.multiLocations.map(loc => ({
            restaurant_id: locForm.restaurant_id,
            title: locForm.title || null,
            address: loc.address || null,
            latitude: loc.latitude,
            longitude: loc.longitude,
            status: locForm.status,
          }));
          const { error } = await (supabase as any).from('locations').insert(payloads as any);
          if (error) throw error;
        } else {
          const payload = {
            restaurant_id: locForm.restaurant_id,
            title: locForm.title || null,
            address: locForm.address || null,
            latitude: locForm.latitude ? parseFloat(locForm.latitude) : null,
            longitude: locForm.longitude ? parseFloat(locForm.longitude) : null,
            status: locForm.status,
          };
          const { error } = await (supabase as any).from('locations').insert([payload] as any);
          if (error) throw error;
        }
      }
      setLocModal(false);
      await fetchData(true);
    } catch (e: any) { showAlert('Error', e.message); } finally { setLocSaving(false); }
  }

  async function deleteLocation(id: string) {
    const msg = 'Remove this location?';
    if (Platform.OS === 'web') {
      if (!window.confirm(msg)) return;
      try {
        const { error } = await (supabase as any).from('locations').delete().eq('id', id);
        if (error) throw error;
        await fetchData(true);
      } catch (e: any) { showAlert('Error', e.message); }
    } else {
      Alert.alert('Delete Location', msg, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive', onPress: async () => {
            try {
              const { error } = await (supabase as any).from('locations').delete().eq('id', id);
              if (error) throw error;
              await fetchData(true);
            } catch (e: any) { showAlert('Error', e.message); }
          }
        },
      ]);
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════════════════════

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>

      {/* ── Stats bar (always visible, non-scrolling) ──────────────────── */}
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: 12, paddingVertical: 10 }}>
        {[
          { label: 'Total', value: loading ? '…' : String(stats.total), color: colors.primary },
          { label: 'No Menu', value: loading ? '…' : String(stats.noMenu), color: !loading && stats.noMenu > 0 ? '#ef4444' : '#22c55e' },
          { label: 'No Location', value: loading ? '…' : String(stats.noLocation), color: !loading && stats.noLocation > 0 ? '#ef4444' : '#22c55e' },
          { label: 'No Coords', value: loading ? '…' : String(stats.noCoords), color: !loading && stats.noCoords > 0 ? '#f59e0b' : '#22c55e' },
        ].map((stat, idx, arr) => (
          <View
            key={stat.label}
            style={{
              flex: 1,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 10,
              paddingVertical: 8,
              alignItems: 'center',
              marginRight: idx < arr.length - 1 ? 8 : 0,
            }}
          >
            <Text style={{ color: stat.color, fontSize: 20, fontWeight: '800' }}>{stat.value}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 10, fontWeight: '600', marginTop: 1 }}>{stat.label}</Text>
          </View>
        ))}
      </View>

      {/* ── Search + Add + Refresh ─────────────────────────────────────── */}
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginRight: 8 }}>
          <View style={{ marginRight: 8 }}>
            <Search size={16} color={colors.textSecondary} />
          </View>
          <TextInput
            placeholder="Search restaurants…"
            placeholderTextColor={colors.textSecondary}
            style={{ flex: 1, color: colors.textPrimary, fontSize: 15 }}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} style={{ padding: 2 }}>
              <X size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          onPress={openAddVenue}
          style={{ backgroundColor: colors.primary, borderRadius: 12, padding: 11, marginRight: 8 }}
        >
          <Plus size={20} color={colors.background} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => fetchData(true)}
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 11 }}
        >
          <RefreshCw size={20} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* ── Filter chips ──────────────────────────────────────────────── */}
      <View style={{ height: 40, marginTop: 8, marginBottom: 4 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexShrink: 0 }}
          contentContainerStyle={{ paddingHorizontal: 12 }}
        >
          {FILTERS.map((f, idx) => {
            const active = activeFilter === f.key;
            const count = f.key !== 'all' ? applyFilter(restaurants, f.key).length : restaurants.length;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setActiveFilter(f.key)}
                style={{
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                  marginRight: idx < FILTERS.length - 1 ? 8 : 0,
                  justifyContent: 'center',
                  alignItems: 'center'
                }}
              >
                <Text style={{ color: active ? colors.background : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
                  {f.label}{!loading ? ` (${count})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── Result count ──────────────────────────────────────────────── */}
      <View style={{ paddingHorizontal: 12, marginBottom: 8 }}>
        <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
          {loading ? 'Loading…' : `${filtered.length} restaurant${filtered.length !== 1 ? 's' : ''}`}
          {!loading && activeFilter !== 'all' ? ` · ${FILTERS.find(f => f.key === activeFilter)?.label}` : ''}
        </Text>
      </View>

      {/* ── List ──────────────────────────────────────────────────────── */}
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40 }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', marginTop: 60 }}>
              <View style={{ marginBottom: 8 }}>
                <AlertCircle size={40} color={colors.textSecondary} />
              </View>
              <Text style={{ color: colors.textSecondary, fontSize: 16, fontWeight: '600' }}>No restaurants match</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>Try changing the filter or search term</Text>
            </View>
          }
          renderItem={({ item: r }) => {
            const expanded = expandedIds.has(r.id);
            const pct = completeness(r);
            const pctColor = pct >= 80 ? '#22c55e' : pct >= 40 ? '#f59e0b' : '#ef4444';
            const openLocs = r.locations.filter(l => l.status === 'Open').length;
            const missingCoords = r.locations.filter(l => !l.latitude || !l.longitude).length;

            return (
              <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden' }}>

                {/* Completeness colour bar at top */}
                <View style={{ height: 3, backgroundColor: colors.border }}>
                  <View style={{ width: `${pct}%`, height: 3, backgroundColor: pctColor }} />
                </View>

                <View style={{ padding: 14 }}>
                  {/* Name row */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={{ color: colors.textPrimary, fontSize: 17, fontWeight: '800' }}>{r.name}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                        /{r.slug}{r.price_range ? ` · ${r.price_range}` : ' · No price range'}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ backgroundColor: pctColor + '22', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, marginRight: 6 }}>
                        <Text style={{ color: pctColor, fontWeight: '800', fontSize: 13 }}>{pct}%</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => openEditVenue(r)}
                        style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, padding: 8, borderRadius: 9, marginRight: 6 }}
                      >
                        <Pencil size={15} color={colors.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => deleteVenue(r.id)}
                        style={{ backgroundColor: '#ef444418', padding: 8, borderRadius: 9 }}
                      >
                        <Trash2 size={15} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Status tags */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
                    <StatusTag ok={r.menu_item_count > 0} label={r.menu_item_count > 0 ? `${r.menu_item_count} items · ${r.menu_category_count} cats` : 'No menu'} />
                    <StatusTag ok={r.locations.length > 0} label={r.locations.length > 0 ? `${r.locations.length} location${r.locations.length !== 1 ? 's' : ''} · ${openLocs} open` : 'No location'} />
                    <StatusTag ok={!!r.description} label={r.description ? 'Has description' : 'No description'} />
                    {missingCoords > 0 && (
                      <StatusTag ok={false} label={`${missingCoords} missing GPS`} />
                    )}
                  </View>

                  {/* Action buttons */}
                  <View style={{ flexDirection: 'row', marginTop: 12 }}>
                    <TouchableOpacity
                      onPress={() => router.navigate('/admin/menus' as any)}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary + '18', borderColor: colors.primary, borderWidth: 1, borderRadius: 10, paddingVertical: 9, marginRight: 8 }}
                    >
                      <View style={{ marginRight: 5 }}>
                        <MenuIcon size={14} color={colors.primary} />
                      </View>
                      <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Manage Menu</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => openAddLocation(r.id)}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, paddingVertical: 9 }}
                    >
                      <View style={{ marginRight: 5 }}>
                        <Plus size={14} color={colors.textPrimary} />
                      </View>
                      <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13 }}>Add Location</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Expand locations toggle */}
                  {r.locations.length > 0 && (
                    <TouchableOpacity
                      onPress={() => toggleExpand(r.id)}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10 }}
                    >
                      <View style={{ marginRight: 4 }}>
                        <MapPin size={12} color={colors.textSecondary} />
                      </View>
                      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginRight: 3 }}>
                        {expanded ? 'Hide' : 'Show'} {r.locations.length} location{r.locations.length !== 1 ? 's' : ''}
                      </Text>
                      {expanded
                        ? <ChevronUp size={12} color={colors.textSecondary} />
                        : <ChevronDown size={12} color={colors.textSecondary} />}
                    </TouchableOpacity>
                  )}
                </View>

                {/* Expanded location accordion */}
                {expanded && r.locations.length > 0 && (
                  <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
                    {r.locations.map((loc, idx) => {
                      const hasCoords = !!(loc.latitude && loc.longitude);
                      return (
                        <View
                          key={loc.id}
                          style={{
                            paddingHorizontal: 14,
                            paddingVertical: 11,
                            borderBottomWidth: idx < r.locations.length - 1 ? 1 : 0,
                            borderBottomColor: colors.border,
                            backgroundColor: colors.background,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                          }}
                        >
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
                              {loc.title || '(Unnamed branch)'}
                            </Text>
                            <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                              {loc.address || 'No address'}
                            </Text>
                            <View style={{ flexDirection: 'row', marginTop: 5 }}>
                              <View style={{ backgroundColor: loc.status === 'Open' ? '#22c55e20' : '#ef444420', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, marginRight: 6 }}>
                                <Text style={{ color: loc.status === 'Open' ? '#22c55e' : '#ef4444', fontSize: 10, fontWeight: '700' }}>{loc.status}</Text>
                              </View>
                              <View style={{ backgroundColor: hasCoords ? '#22c55e20' : '#f59e0b20', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 }}>
                                <Text style={{ color: hasCoords ? '#22c55e' : '#f59e0b', fontSize: 10, fontWeight: '700' }}>
                                  {hasCoords ? `${loc.latitude?.toFixed(4)}, ${loc.longitude?.toFixed(4)}` : 'No GPS'}
                                </Text>
                              </View>
                            </View>
                          </View>
                          <View style={{ flexDirection: 'row' }}>
                            <TouchableOpacity
                              onPress={() => openEditLocation(loc, r.id)}
                              style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, padding: 7, borderRadius: 8, marginRight: 6 }}
                            >
                              <Pencil size={13} color={colors.primary} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => deleteLocation(loc.id)}
                              style={{ backgroundColor: '#ef444418', padding: 7, borderRadius: 8 }}
                            >
                              <Trash2 size={13} color="#ef4444" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      {/* ════ VENUE MODAL ════════════════════════════════════════════════════ */}
      <Modal visible={venueModal} animationType="slide" transparent onRequestClose={() => setVenueModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>
                {venueEditId ? 'Edit Venue' : 'Add New Venue'}
              </Text>
              <TouchableOpacity onPress={() => setVenueModal(false)} style={{ padding: 4 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Name *</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14 }}
                placeholder="e.g. KFC"
                placeholderTextColor={colors.textSecondary}
                value={venueForm.name}
                onChangeText={t => setVenueForm({ ...venueForm, name: t, slug: t.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') })}
              />

              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Slug *</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14 }}
                placeholder="e.g. kfc"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                value={venueForm.slug}
                onChangeText={t => setVenueForm({ ...venueForm, slug: t })}
              />

              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Description</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14, height: 90, textAlignVertical: 'top' }}
                placeholder="Brief description"
                placeholderTextColor={colors.textSecondary}
                multiline
                value={venueForm.description}
                onChangeText={t => setVenueForm({ ...venueForm, description: t })}
              />

              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Price Range</Text>
              <View style={{ flexDirection: 'row', marginBottom: 20 }}>
                {['$', '$$', '$$$', '$$$$'].map((p, idx, arr) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setVenueForm({ ...venueForm, price_range: p })}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: venueForm.price_range === p ? colors.primary : colors.surface, borderColor: venueForm.price_range === p ? colors.primary : colors.border, borderWidth: 1, marginRight: idx < arr.length - 1 ? 8 : 0 }}
                  >
                    <Text style={{ color: venueForm.price_range === p ? colors.background : colors.textPrimary, fontWeight: '700' }}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                onPress={saveVenue}
                disabled={venueSaving}
                style={{ backgroundColor: colors.primary, borderRadius: 14, padding: 16, alignItems: 'center' }}
              >
                {venueSaving
                  ? <ActivityIndicator color={colors.background} />
                  : <Text style={{ color: colors.background, fontWeight: '800', fontSize: 16 }}>{venueEditId ? 'Save Changes' : 'Create Venue'}</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ════ LOCATION MODAL ═════════════════════════════════════════════════ */}
      <Modal visible={locModal} animationType="slide" transparent onRequestClose={() => setLocModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>
                {locEditId ? 'Edit Location' : 'Add Location'}
              </Text>
              <TouchableOpacity onPress={() => setLocModal(false)} style={{ padding: 4 }}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Branch Name</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14 }}
                placeholder="e.g. Samora Machel Ave"
                placeholderTextColor={colors.textSecondary}
                value={locForm.title}
                onChangeText={t => setLocForm({ ...locForm, title: t })}
              />

              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Address</Text>
              <TextInput
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 14 }}
                placeholder="Full street address"
                placeholderTextColor={colors.textSecondary}
                value={locForm.address}
                onChangeText={t => setLocForm({ ...locForm, address: t })}
              />

              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Plus Code (Optional)</Text>
              <View style={{ flexDirection: 'row', marginBottom: 14 }}>
                <TextInput
                  style={{ flex: 1, backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15 }}
                  placeholder="e.g. 5GJH52RM+QJX"
                  placeholderTextColor={colors.textSecondary}
                  value={locForm.plusCode}
                  onChangeText={t => setLocForm({ ...locForm, plusCode: t })}
                  autoCapitalize="characters"
                />
                <TouchableOpacity
                  onPress={() => {
                    const code = locForm.plusCode.trim();
                    if (!code) return;
                    try {
                      // Attempt to decode full Plus Code
                      const olc = new OpenLocationCode();
                      // OpenLocationCode throws if it's not a valid or full code
                      const decoded = olc.decode(code);
                      if (decoded) {
                        setLocForm(prev => ({
                          ...prev,
                          latitude: decoded.latitudeCenter.toString(),
                          longitude: decoded.longitudeCenter.toString()
                        }));
                      }
                    } catch (e) {
                      Alert.alert('Error', 'Invalid or short Plus Code. Please provide a full code (e.g. 5GJH52RM+QJX) or fallback to manual entry.');
                    }
                  }}
                  style={{ marginLeft: 8, backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' }}
                >
                  <Text style={{ color: colors.background, fontWeight: '700' }}>Decode</Text>
                </TouchableOpacity>
              </View>

              {/* ── Pin on Map button ── */}
              <TouchableOpacity
                onPress={() => setMapPickerVisible(true)}
                style={{
                  flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
                  backgroundColor: '#f9731618', borderColor: '#f97316', borderWidth: 1,
                  borderRadius: 12, paddingVertical: 12, marginBottom: 14,
                }}
              >
                <View style={{ marginRight: 8 }}>
                  <MapPin size={16} color="#f97316" />
                </View>
                <Text style={{ color: '#f97316', fontWeight: '700', fontSize: 14 }}>
                  {locForm.multiLocations && locForm.multiLocations.length > 0 
                    ? `Change ${locForm.multiLocations.length} Pinned Location(s)`
                    : (locForm.latitude && locForm.longitude ? 'Change Pin on Map' : (!locEditId ? 'Pin Locations on Map' : 'Pin Location on Map'))}
                </Text>
              </TouchableOpacity>

              {/* Lat / Lng (read-only preview if pinned, or manual entry fallback) */}
              <View style={{ flexDirection: 'row', marginBottom: 14, display: (locForm.multiLocations && locForm.multiLocations.length > 0) ? 'none' : 'flex' }}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Latitude</Text>
                  <TextInput
                    style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: locForm.latitude ? '#f97316' : colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15 }}
                    placeholder="-17.82"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="numeric"
                    value={locForm.latitude}
                    onChangeText={t => setLocForm({ ...locForm, latitude: t })}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Longitude</Text>
                  <TextInput
                    style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: locForm.longitude ? '#f97316' : colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15 }}
                    placeholder="31.05"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="numeric"
                    value={locForm.longitude}
                    onChangeText={t => setLocForm({ ...locForm, longitude: t })}
                  />
                </View>
              </View>

              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Status</Text>
              <View style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, marginBottom: 20 }}>
                {[{ label: 'Open', val: 'Open' }, { label: 'Closed', val: 'Temporarily closed' }].map((s, i) => (
                  <TouchableOpacity
                    key={s.val}
                    onPress={() => setLocForm({ ...locForm, status: s.val })}
                    style={{
                      flex: 1,
                      paddingVertical: 12,
                      alignItems: 'center',
                      backgroundColor: locForm.status === s.val ? (s.val === 'Open' ? '#22c55e' : '#ef4444') : colors.surface,
                      borderLeftWidth: i > 0 ? 1 : 0,
                      borderLeftColor: colors.border,
                    }}
                  >
                    <Text style={{ color: locForm.status === s.val ? '#fff' : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                onPress={saveLocation}
                disabled={locSaving}
                style={{ backgroundColor: colors.primary, borderRadius: 14, padding: 16, alignItems: 'center' }}
              >
                {locSaving
                  ? <ActivityIndicator color={colors.background} />
                  : <Text style={{ color: colors.background, fontWeight: '800', fontSize: 16 }}>{locEditId ? 'Save Changes' : 'Add Location'}</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ════ MAP PICKER MODAL ══════════════════════════════════════════════════ */}
      <LocationPickerModal
        visible={mapPickerVisible}
        multiSelect={!locEditId}
        initialLatitude={locForm.latitude ? parseFloat(locForm.latitude) : null}
        initialLongitude={locForm.longitude ? parseFloat(locForm.longitude) : null}
        onClose={() => setMapPickerVisible(false)}
        onConfirm={(loc: PinnedLocation | PinnedLocation[]) => {
          if (Array.isArray(loc)) {
            setLocForm(prev => ({
              ...prev,
              multiLocations: loc,
            }));
          } else {
            setLocForm(prev => ({
              ...prev,
              latitude: String(loc.latitude),
              longitude: String(loc.longitude),
              address: prev.address || loc.address,
              multiLocations: [],
            }));
          }
          setMapPickerVisible(false);
        }}
      />

    </View>
  );
}



