import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, Modal, Alert, Platform,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';
import {
  moderateRestaurantPhoto, adminUploadRestaurantPhoto, deleteRestaurantPhoto,
  type RestaurantPhoto,
} from '@/lib/photos';
import { upsertPopularTime } from '@/lib/occupancy';
import { VIBE_CATEGORIES, VIBES_BY_CATEGORY } from '@/lib/vibes';
import { CUISINE_COUNTRY, ACTIVITY_REGEXES } from '@/lib/venue-tags';
import { WebSafeSlider } from '@/components/WebSafeSlider';
import {
  ChevronLeft, Plus, Pencil, Trash2, X, Check,
  Save, MapPin, Flame, ChevronDown, ChevronUp,
  Eye, EyeOff, Upload, Download, AlertCircle, FileSpreadsheet,
} from 'lucide-react-native';

// ─── Types ───────────────────────────────────────────────────────────────────

type Restaurant = {
  id: string; name: string; slug: string;
  description: string | null; price_range: string | null;
  vibes: string[]; cuisines: string[]; activities: string[];
  is_active: boolean;
};

type Location = {
  id: string; title: string | null; address: string | null;
  latitude: number | null; longitude: number | null;
  status: string; category: string | null;
  phone: string | null; website: string | null; thumbnail: string | null;
  is_active: boolean;
};

type Category = { id: string; name: string; restaurant_id: string };
type MenuItem = {
  id: string; category_id: string; name: string;
  price: number | null; description: string | null; item_type: string;
};

type Section = 'INFO' | 'BRANCHES' | 'MENU' | 'PHOTOS' | 'PULSE';

// ── CSV row shape (matches the per-restaurant template) ─────────────────────
type MenuCsvRow = {
  menu_section: string;
  item_name: string;
  item_description: string;
  item_price: string;
};
type MenuCsvResult = { row: number; status: 'ok' | 'error'; message?: string };

const MENU_CSV_HEADERS = 'menu_section,item_name,item_description,item_price';
const MENU_CSV_EXAMPLE =
  'Mains,Grilled Chicken,Herb-marinated grilled chicken breast,12.50\n' +
  'Drinks,Sparkling Water,500ml bottle,2.00\n' +
  'Starters,Spring Rolls,Crispy veggie spring rolls x4,6.00';

function parseMenuCsv(text: string): MenuCsvRow[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rows: MenuCsvRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols: string[] = [];
    let cur = '';
    let inQuote = false;
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '"') { inQuote = !inQuote; }
      else if (ch === ',' && !inQuote) { cols.push(cur); cur = ''; }
      else { cur += ch; }
    }
    cols.push(cur);
    if (cols.length < 2) continue;
    rows.push({
      menu_section: cols[0]?.trim() ?? '',
      item_name: cols[1]?.trim() ?? '',
      item_description: cols[2]?.trim() ?? '',
      item_price: cols[3]?.trim() ?? '',
    });
  }
  return rows;
}

async function downloadMenuCsvTemplate() {
  const content = `${MENU_CSV_HEADERS}\n${MENU_CSV_EXAMPLE}\n`;
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'menu_upload_template.csv'; a.click();
    URL.revokeObjectURL(url);
  } else {
    const path = FileSystem.cacheDirectory + 'menu_upload_template.csv';
    await FileSystem.writeAsStringAsync(path, content, { encoding: FileSystem.EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: 'text/csv' });
  }
}

const CUISINE_KEYS = Object.keys(CUISINE_COUNTRY);
const ACTIVITY_KEYS = Object.keys(ACTIVITY_REGEXES);
const SECTIONS: Section[] = ['INFO', 'BRANCHES', 'MENU', 'PHOTOS', 'PULSE'];
const HOURS = Array.from({ length: 14 }, (_, i) => i + 9);
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const titleCase = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase());
const toggle = (arr: string[], k: string): string[] =>
  arr.includes(k) ? arr.filter(x => x !== k) : [...arr, k];

const showAlert = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${msg}`);
  else Alert.alert(title, msg);
};

// ─── Chip group ───────────────────────────────────────────────────────────────

function ChipGroup({ options, selected, onToggle, colors }: {
  options: { key: string; label: string }[];
  selected: string[];
  onToggle: (k: string) => void;
  colors: any;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(opt => {
        const on = selected.includes(opt.key);
        return (
          <TouchableOpacity key={opt.key} onPress={() => onToggle(opt.key)}
            style={{ backgroundColor: on ? colors.accent : colors.surface, borderColor: on ? colors.accent : colors.border, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
            <Text style={{ color: on ? colors.background : colors.textPrimary, fontWeight: on ? '700' : '500', fontSize: 13 }}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionTitle({ children, colors }: { children: React.ReactNode; colors: any }) {
  return (
    <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 12, letterSpacing: 0.5 }}>
      {children}
    </Text>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Main Component
// ════════════════════════════════════════════════════════════════════════════

export default function AdminRestaurantDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const restaurantId = Array.isArray(id) ? id[0] : id;
  const { colors } = useTheme();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<Section>('INFO');

  // Core data
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [pendingPhotos, setPendingPhotos] = useState<RestaurantPhoto[]>([]);
  const [approvedPhotos, setApprovedPhotos] = useState<RestaurantPhoto[]>([]);

  // ── INFO section state ──
  const [infoForm, setInfoForm] = useState({ name: '', slug: '', description: '', price_range: '' });
  const [infoSaving, setInfoSaving] = useState(false);
  const [tagsForm, setTagsForm] = useState({ vibes: [] as string[], cuisines: [] as string[], activities: [] as string[] });
  const [tagsSaving, setTagsSaving] = useState(false);

  // ── BRANCHES section state ──
  const [expandedBranch, setExpandedBranch] = useState<string | null>(null);
  const [branchModal, setBranchModal] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchForm, setBranchForm] = useState({ title: '', address: '', latitude: '', longitude: '', status: 'Open', phone: '', website: '' });
  const [branchSaving, setBranchSaving] = useState(false);

  // ── MENU section state ──
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [itemModal, setItemModal] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState({ name: '', price: '', description: '', item_type: 'main', category_id: '' });
  const [itemSaving, setItemSaving] = useState(false);

  // ── CSV bulk upload state ──
  const [csvModal, setCsvModal] = useState(false);
  const [csvRows, setCsvRows] = useState<MenuCsvRow[]>([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvUploading, setCsvUploading] = useState(false);
  const [csvResults, setCsvResults] = useState<MenuCsvResult[]>([]);
  const webCsvInputRef = useRef<HTMLInputElement | null>(null);

  // ── PHOTOS section state ──
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadKind, setUploadKind] = useState<'hero' | 'ambiance' | 'dish'>('hero');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadDishName, setUploadDishName] = useState('');
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);

  // ── Visibility state ──
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [branchVisSaving, setBranchVisSaving] = useState<string | null>(null);

  // ── PULSE section state ──
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [selectedDay, setSelectedDay] = useState(() => { const d = new Date().getDay(); return d === 0 ? 6 : d - 1; });
  const [pulseValues, setPulseValues] = useState<Record<number, number>>({});
  const [pulseSaving, setPulseSaving] = useState(false);

  // ─── Fetch ─────────────────────────────────────────────────────────────────

  const fetchAll = useCallback(async () => {
    if (!restaurantId) return;
    setLoading(true);
    try {
      const [restRes, locsRes, catsRes, itemsRes, pendingRes, approvedRes] = await Promise.all([
        (supabase as any).from('restaurants').select('*').eq('id', restaurantId).single(),
        (supabase as any).from('locations').select('*').eq('restaurant_id', restaurantId).order('created_at'),
        (supabase as any).from('menu_categories').select('*').eq('restaurant_id', restaurantId).order('name'),
        (supabase as any).from('menu_items').select('*').eq('restaurant_id', restaurantId).order('name'),
        (supabase as any).from('restaurant_photos').select('*').eq('restaurant_id', restaurantId).eq('status', 'pending').order('created_at', { ascending: false }),
        (supabase as any).from('restaurant_photos').select('*').eq('restaurant_id', restaurantId).eq('status', 'approved').order('created_at', { ascending: false }).limit(12),
      ]);

      const r = restRes.data;
      if (r) {
        setRestaurant(r);
        setInfoForm({ name: r.name, slug: r.slug, description: r.description || '', price_range: r.price_range || '' });
        setTagsForm({ vibes: r.vibes || [], cuisines: r.cuisines || [], activities: r.activities || [] });
      }

      const locs: Location[] = locsRes.data || [];
      setLocations(locs);
      if (locs.length > 0 && !selectedLocationId) setSelectedLocationId(locs[0].id);

      const cats: Category[] = catsRes.data || [];
      setCategories(cats);
      if (cats.length > 0 && !selectedCategoryId) setSelectedCategoryId(cats[0].id);

      setItems(itemsRes.data || []);
      setPendingPhotos(pendingRes.data || []);
      setApprovedPhotos(approvedRes.data || []);
    } catch (e: any) {
      showAlert('Error', e.message);
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Load popularity data when location/day changes
  useEffect(() => {
    if (!selectedLocationId || activeSection !== 'PULSE') return;
    (async () => {
      const { data } = await (supabase as any)
        .from('popular_times').select('hour, busyness_pct')
        .eq('location_id', selectedLocationId).eq('day_of_week', selectedDay);
      const next: Record<number, number> = {};
      for (const h of HOURS) next[h] = 0;
      for (const row of data ?? []) next[row.hour] = row.busyness_pct ?? 0;
      setPulseValues(next);
    })();
  }, [selectedLocationId, selectedDay, activeSection]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!restaurant) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700' }}>Restaurant not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>← Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── INFO handlers ───────────────────────────────────────────────────────────

  async function saveInfo() {
    if (!infoForm.name || !infoForm.slug) { showAlert('Error', 'Name and slug are required'); return; }
    setInfoSaving(true);
    try {
      const { error } = await (supabase as any).from('restaurants').update({
        name: infoForm.name, slug: infoForm.slug,
        description: infoForm.description || null, price_range: infoForm.price_range || null,
      }).eq('id', restaurantId);
      if (error) throw error;
      await fetchAll();
    } catch (e: any) { showAlert('Error', e.message); } finally { setInfoSaving(false); }
  }

  async function saveTags() {
    setTagsSaving(true);
    try {
      const { error } = await (supabase as any).from('restaurants').update(tagsForm as any).eq('id', restaurantId);
      if (error) throw error;
      showAlert('Saved', 'Tags updated.');
    } catch (e: any) { showAlert('Error', e.message); } finally { setTagsSaving(false); }
  }

  // ── BRANCH handlers ─────────────────────────────────────────────────────────

  function openAddBranch() {
    setEditingBranchId(null);
    setBranchForm({ title: '', address: '', latitude: '', longitude: '', status: 'Open', phone: '', website: '' });
    setBranchModal(true);
  }

  function openEditBranch(loc: Location) {
    setEditingBranchId(loc.id);
    setBranchForm({
      title: loc.title || '', address: loc.address || '',
      latitude: loc.latitude ? String(loc.latitude) : '',
      longitude: loc.longitude ? String(loc.longitude) : '',
      status: loc.status || 'Open', phone: loc.phone || '', website: loc.website || '',
    });
    setBranchModal(true);
  }

  async function saveBranch() {
    setBranchSaving(true);
    try {
      const payload = {
        restaurant_id: restaurantId,
        title: branchForm.title || null, address: branchForm.address || null,
        latitude: branchForm.latitude ? parseFloat(branchForm.latitude) : null,
        longitude: branchForm.longitude ? parseFloat(branchForm.longitude) : null,
        status: branchForm.status,
        phone: branchForm.phone || null, website: branchForm.website || null,
      };
      if (editingBranchId) {
        const { error } = await (supabase as any).from('locations').update(payload as any).eq('id', editingBranchId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('locations').insert([payload] as any);
        if (error) throw error;
      }
      setBranchModal(false);
      await fetchAll();
    } catch (e: any) { showAlert('Error', e.message); } finally { setBranchSaving(false); }
  }

  async function deleteBranch(id: string) {
    const doIt = async () => {
      try {
        const { error } = await (supabase as any).from('locations').delete().eq('id', id);
        if (error) throw error;
        await fetchAll();
      } catch (e: any) { showAlert('Error', e.message); }
    };
    if (Platform.OS === 'web') { if (window.confirm('Remove this branch?')) doIt(); }
    else Alert.alert('Delete Branch', 'Remove this branch?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: doIt }]);
  }

  // ── MENU handlers ───────────────────────────────────────────────────────────

  async function addCategory() {
    if (!newCategoryName.trim()) return;
    setAddingCategory(true);
    try {
      const { data, error } = await (supabase as any).from('menu_categories').insert([{ name: newCategoryName.trim(), restaurant_id: restaurantId }] as any).select().single();
      if (error) throw error;
      setNewCategoryName('');
      setSelectedCategoryId(data?.id ?? null);
      await fetchAll();
    } catch (e: any) { showAlert('Error', e.message); } finally { setAddingCategory(false); }
  }

  async function deleteCategory(id: string, name: string) {
    const doIt = async () => {
      try {
        const { error } = await (supabase as any).from('menu_categories').delete().eq('id', id);
        if (error) throw error;
        if (selectedCategoryId === id) setSelectedCategoryId(null);
        await fetchAll();
      } catch (e: any) { showAlert('Error', e.message); }
    };
    if (Platform.OS === 'web') { if (window.confirm(`Delete "${name}" and all its items?`)) doIt(); }
    else Alert.alert('Delete Category', `Delete "${name}" and all its items?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: doIt }]);
  }

  function openAddItem(categoryId: string) {
    setEditingItemId(null);
    setItemForm({ name: '', price: '', description: '', item_type: 'main', category_id: categoryId });
    setItemModal(true);
  }

  function openEditItem(item: MenuItem) {
    setEditingItemId(item.id);
    setItemForm({ name: item.name, price: item.price ? String(item.price) : '', description: item.description || '', item_type: item.item_type || 'main', category_id: item.category_id });
    setItemModal(true);
  }

  async function saveItem() {
    if (!itemForm.name) { showAlert('Error', 'Item name is required'); return; }
    setItemSaving(true);
    try {
      const payload = {
        restaurant_id: restaurantId, category_id: itemForm.category_id,
        name: itemForm.name, price: itemForm.price ? parseFloat(itemForm.price) : null,
        description: itemForm.description || null, item_type: itemForm.item_type || 'main',
      };
      if (editingItemId) {
        const { error } = await (supabase as any).from('menu_items').update(payload as any).eq('id', editingItemId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('menu_items').insert([payload] as any);
        if (error) throw error;
      }
      setItemModal(false);
      await fetchAll();
    } catch (e: any) { showAlert('Error', e.message); } finally { setItemSaving(false); }
  }

  async function deleteItem(id: string) {
    const doIt = async () => {
      try {
        const { error } = await (supabase as any).from('menu_items').delete().eq('id', id);
        if (error) throw error;
        await fetchAll();
      } catch (e: any) { showAlert('Error', e.message); }
    };
    if (Platform.OS === 'web') { if (window.confirm('Delete this menu item?')) doIt(); }
    else Alert.alert('Delete Item', 'Delete this menu item?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: doIt }]);
  }

  // ── CSV bulk upload handlers ─────────────────────────────────────────────────

  function openCsvModal() {
    setCsvRows([]); setCsvResults([]); setCsvFileName('');
    setCsvModal(true);
  }

  async function pickMenuCsvFile() {
    setCsvResults([]);
    if (Platform.OS === 'web') {
      if (!webCsvInputRef.current) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.csv,text/csv';
        input.style.display = 'none';
        document.body.appendChild(input);
        webCsvInputRef.current = input;
      }
      webCsvInputRef.current.onchange = async (e: any) => {
        const file: File = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        setCsvFileName(file.name);
        setCsvRows(parseMenuCsv(text));
      };
      webCsvInputRef.current.click();
    } else {
      const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/plain', 'text/comma-separated-values'] });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const text = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
      setCsvFileName(asset.name);
      setCsvRows(parseMenuCsv(text));
    }
  }

  async function runMenuCsvUpload() {
    if (!csvRows.length || !restaurantId) return;
    setCsvUploading(true);
    setCsvResults([]);
    const results: MenuCsvResult[] = [];

    // Cache: category name (lowercase) → id, seeded with what's already loaded
    const categoryCache: Record<string, string> = {};
    categories.forEach(c => { categoryCache[c.name.toLowerCase()] = c.id; });

    for (let i = 0; i < csvRows.length; i++) {
      const row = csvRows[i];
      const rowNum = i + 2; // 1-indexed + header
      try {
        if (!row.menu_section) { results.push({ row: rowNum, status: 'error', message: 'menu_section is required.' }); continue; }
        if (!row.item_name) { results.push({ row: rowNum, status: 'error', message: 'item_name is required.' }); continue; }

        const catKey = row.menu_section.toLowerCase();
        if (!categoryCache[catKey]) {
          const { data: upsertedCat, error: catErr } = await (supabase as any)
            .from('menu_categories')
            .upsert(
              [{ restaurant_id: restaurantId, name: row.menu_section }],
              { onConflict: 'restaurant_id,name', ignoreDuplicates: true }
            )
            .select('id')
            .single();

          if (catErr || !upsertedCat) {
            const { data: fallbackCat } = await (supabase as any)
              .from('menu_categories')
              .select('id')
              .eq('restaurant_id', restaurantId)
              .ilike('name', row.menu_section)
              .maybeSingle();
            if (fallbackCat) {
              categoryCache[catKey] = fallbackCat.id;
            } else {
              throw new Error(`Category create failed: ${catErr?.message ?? 'unknown error'}`);
            }
          } else {
            categoryCache[catKey] = upsertedCat.id;
          }
        }
        const categoryId = categoryCache[catKey];

        const price = row.item_price ? parseFloat(row.item_price) : null;
        const { error: itemErr } = await (supabase as any).from('menu_items').insert([{
          restaurant_id: restaurantId,
          category_id: categoryId,
          name: row.item_name,
          description: row.item_description || null,
          price: isNaN(price as number) ? null : price,
          item_type: 'main',
        }] as any);
        if (itemErr) throw new Error(itemErr.message);

        results.push({ row: rowNum, status: 'ok' });
      } catch (err: any) {
        results.push({ row: rowNum, status: 'error', message: err.message });
      }
    }

    setCsvResults(results);
    setCsvUploading(false);
    if (results.some(r => r.status === 'ok')) await fetchAll();
  }

  // ── PHOTOS handlers ─────────────────────────────────────────────────────────

  async function handleModerate(photoId: string, status: 'approved' | 'rejected') {
    setModeratingId(photoId);
    try {
      await moderateRestaurantPhoto(photoId, status);
      await fetchAll();
    } finally { setModeratingId(null); }
  }

  async function handleAdminUpload() {
    if (!restaurantId) return;
    const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, quality: 0.85 });
    if (result.canceled || !result.assets?.length) return;
    setUploadingPhoto(true);
    try {
      await adminUploadRestaurantPhoto({
        restaurantId,
        uri: result.assets[0].uri,
        mimeType: result.assets[0].mimeType,
        caption: uploadCaption || undefined,
        kind: uploadKind,
        menuItemName: uploadKind === 'dish' ? (uploadDishName || undefined) : undefined,
      });
      setUploadCaption('');
      setUploadDishName('');
      await fetchAll();
    } catch (e: any) { showAlert('Error', e.message); } finally { setUploadingPhoto(false); }
  }

  function handleDeletePhoto(photo: RestaurantPhoto) {
    const doIt = async () => {
      setDeletingPhotoId(photo.id);
      try {
        await deleteRestaurantPhoto(photo.id, photo.storage_path);
        await fetchAll();
      } catch (e: any) { showAlert('Error', e.message); } finally { setDeletingPhotoId(null); }
    };
    if (Platform.OS === 'web') { if (window.confirm('Delete this photo permanently?')) doIt(); }
    else Alert.alert('Delete Photo', 'Delete this photo permanently?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: doIt }]);
  }

  // ── Visibility handlers ───────────────────────────────────────────────────────

  async function toggleVenueVisibility() {
    if (!restaurant) return;
    setVisibilitySaving(true);
    try {
      const next = restaurant.is_active === false; // currently hidden → make visible
      const { error } = await (supabase as any).from('restaurants').update({ is_active: next }).eq('id', restaurantId);
      if (error) throw error;
      setRestaurant({ ...restaurant, is_active: next });
    } catch (e: any) { showAlert('Error', e.message); } finally { setVisibilitySaving(false); }
  }

  async function toggleBranchVisibility(loc: Location) {
    setBranchVisSaving(loc.id);
    try {
      const next = loc.is_active === false; // currently hidden → make visible
      const { error } = await (supabase as any).from('locations').update({ is_active: next }).eq('id', loc.id);
      if (error) throw error;
      setLocations(prev => prev.map(l => l.id === loc.id ? { ...l, is_active: next } : l));
    } catch (e: any) { showAlert('Error', e.message); } finally { setBranchVisSaving(null); }
  }

  // ── PULSE handlers ──────────────────────────────────────────────────────────

  async function savePulse() {
    if (!selectedLocationId) return;
    setPulseSaving(true);
    try {
      await Promise.all(HOURS.map(hour => upsertPopularTime({ locationId: selectedLocationId, dayOfWeek: selectedDay, hour, busynessPct: pulseValues[hour] ?? 0 })));
    } catch (e: any) { showAlert('Error', e.message); } finally { setPulseSaving(false); }
  }

  // ── Delete restaurant ───────────────────────────────────────────────────────

  async function deleteRestaurant() {
    const msg = `Permanently delete "${restaurant!.name}" and all its data?`;
    const doIt = async () => {
      try {
        const { error } = await (supabase as any).from('restaurants').delete().eq('id', restaurantId);
        if (error) throw error;
        router.replace('/admin/restaurants' as any);
      } catch (e: any) { showAlert('Error', e.message); }
    };
    if (Platform.OS === 'web') { if (window.confirm(msg)) doIt(); }
    else Alert.alert('Delete Restaurant', msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: doIt }]);
  }

  const thumbnail = locations.find(l => l.thumbnail)?.thumbnail ?? null;

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>

      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12, padding: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 8 }}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        {thumbnail ? (
          <Image source={{ uri: thumbnail }} style={{ width: 36, height: 36, borderRadius: 8, marginRight: 10 }} contentFit="cover" />
        ) : (
          <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
            <Text style={{ color: colors.textSecondary, fontWeight: '800' }}>{restaurant.name[0]}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.textPrimary, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>{restaurant.name}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>/{restaurant.slug}</Text>
        </View>
      </View>

      {/* Section tab bar */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface }} contentContainerStyle={{ paddingHorizontal: 12, alignItems: 'center' }}>
        {SECTIONS.map(s => {
          const active = activeSection === s;
          return (
            <TouchableOpacity key={s} onPress={() => setActiveSection(s)}
              style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: active ? colors.accent : 'transparent', marginRight: 4 }}>
              <Text style={{ color: active ? colors.accent : colors.textSecondary, fontWeight: '700', fontSize: 13 }}>{s}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Section content */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
       <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>

        {/* ── INFO ─────────────────────────────────────────────────────────── */}
        {activeSection === 'INFO' && (
          <View>
            <SectionTitle colors={colors}>Basic Info</SectionTitle>

            <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Name *</Text>
            <TextInput value={infoForm.name} onChangeText={t => setInfoForm({ ...infoForm, name: t })}
              style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 12 }}
              placeholder="Restaurant name" placeholderTextColor={colors.textSecondary} />

            <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Slug *</Text>
            <TextInput value={infoForm.slug} onChangeText={t => setInfoForm({ ...infoForm, slug: t })}
              style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 12 }}
              placeholder="url-slug" placeholderTextColor={colors.textSecondary} autoCapitalize="none" />

            <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Description</Text>
            <TextInput value={infoForm.description} onChangeText={t => setInfoForm({ ...infoForm, description: t })} multiline
              style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 12, height: 90, textAlignVertical: 'top' }}
              placeholder="Brief description" placeholderTextColor={colors.textSecondary} />

            <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Price Range</Text>
            <View style={{ flexDirection: 'row', marginBottom: 20 }}>
              {['$', '$$', '$$$', '$$$$'].map((p, i, arr) => (
                <TouchableOpacity key={p} onPress={() => setInfoForm({ ...infoForm, price_range: p })}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, backgroundColor: infoForm.price_range === p ? colors.accent : colors.surface, borderColor: infoForm.price_range === p ? colors.accent : colors.border, borderWidth: 1, marginRight: i < arr.length - 1 ? 8 : 0 }}>
                  <Text style={{ color: infoForm.price_range === p ? colors.background : colors.textPrimary, fontWeight: '700' }}>{p}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity onPress={saveInfo} disabled={infoSaving}
              style={{ backgroundColor: colors.accent, borderRadius: 12, padding: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 32 }}>
              {infoSaving ? <ActivityIndicator color={colors.background} /> : <>
                <Save size={16} color={colors.background} />
                <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Save Info</Text>
              </>}
            </TouchableOpacity>

            {/* Visibility */}
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 24 }}>
              <SectionTitle colors={colors}>Visibility</SectionTitle>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderColor: restaurant.is_active === false ? '#B07818' : colors.border, borderWidth: 1, borderRadius: 12, padding: 16 }}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={{ color: restaurant.is_active === false ? '#B07818' : colors.textPrimary, fontWeight: '800', fontSize: 15 }}>
                    {restaurant.is_active === false ? 'Hidden from app' : 'Visible in app'}
                  </Text>
                  <Text style={{ color: colors.textSemi, fontSize: 12, marginTop: 4, lineHeight: 17 }}>
                    Hidden venues don't appear anywhere in the app (home, map, search) and are excluded from all AI plans. You can still edit them here.
                  </Text>
                </View>
                <TouchableOpacity onPress={toggleVenueVisibility} disabled={visibilitySaving}
                  style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 96, justifyContent: 'center' }}>
                  {visibilitySaving ? <ActivityIndicator size="small" color={colors.textPrimary} /> : <>
                    {restaurant.is_active === false ? <Eye size={15} color={colors.accent} /> : <EyeOff size={15} color="#B07818" />}
                    <Text style={{ color: restaurant.is_active === false ? colors.accent : '#B07818', fontWeight: '800', fontSize: 13 }}>
                      {restaurant.is_active === false ? 'Show' : 'Hide'}
                    </Text>
                  </>}
                </TouchableOpacity>
              </View>
            </View>

            {/* Tags */}
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 24 }}>
              <SectionTitle colors={colors}>Vibes & Tags</SectionTitle>
              <Text style={{ color: colors.textSemi, fontSize: 12, marginBottom: 16 }}>
                These tags drive AI plan matching and the home filter. A venue can have several.
              </Text>

              {VIBE_CATEGORIES.map(cat => (
                <View key={cat.key} style={{ marginBottom: 18 }}>
                  <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8 }}>
                    {cat.label.toUpperCase()} · {cat.blurb}
                  </Text>
                  <ChipGroup
                    options={VIBES_BY_CATEGORY[cat.key].map(v => ({ key: v.key, label: v.label }))}
                    selected={tagsForm.vibes}
                    onToggle={k => setTagsForm(f => ({ ...f, vibes: toggle(f.vibes, k) }))}
                    colors={colors}
                  />
                </View>
              ))}

              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8, marginTop: 8 }}>CUISINES</Text>
              <ChipGroup
                options={CUISINE_KEYS.map(k => ({ key: k, label: titleCase(k) }))}
                selected={tagsForm.cuisines}
                onToggle={k => setTagsForm(f => ({ ...f, cuisines: toggle(f.cuisines, k) }))}
                colors={colors}
              />

              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8, marginTop: 18 }}>ACTIVITIES</Text>
              <ChipGroup
                options={ACTIVITY_KEYS.map(k => ({ key: k, label: titleCase(k) }))}
                selected={tagsForm.activities}
                onToggle={k => setTagsForm(f => ({ ...f, activities: toggle(f.activities, k) }))}
                colors={colors}
              />

              <TouchableOpacity onPress={saveTags} disabled={tagsSaving}
                style={{ backgroundColor: colors.accent, borderRadius: 12, padding: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 20 }}>
                {tagsSaving ? <ActivityIndicator color={colors.background} /> : <>
                  <Save size={16} color={colors.background} />
                  <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Save Tags</Text>
                </>}
              </TouchableOpacity>
            </View>

            {/* Danger zone */}
            <View style={{ borderTopWidth: 1, borderTopColor: '#B4532E' + '40', marginTop: 32, paddingTop: 24 }}>
              <Text style={{ color: '#B4532E', fontSize: 14, fontWeight: '700', marginBottom: 12 }}>DANGER ZONE</Text>
              <TouchableOpacity onPress={deleteRestaurant}
                style={{ backgroundColor: '#B4532E20', borderColor: '#B4532E', borderWidth: 1, borderRadius: 12, padding: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                <Trash2 size={16} color="#B4532E" />
                <Text style={{ color: '#B4532E', fontWeight: '800', fontSize: 15 }}>Delete Restaurant</Text>
              </TouchableOpacity>
              <Text style={{ color: colors.textSemi, fontSize: 11, marginTop: 6, textAlign: 'center' }}>
                Removes all locations, menus, and photos. Cannot be undone.
              </Text>
            </View>
          </View>
        )}

        {/* ── BRANCHES ─────────────────────────────────────────────────────── */}
        {activeSection === 'BRANCHES' && (
          <View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <SectionTitle colors={colors}>Branches ({locations.length})</SectionTitle>
              <TouchableOpacity onPress={openAddBranch}
                style={{ backgroundColor: colors.accent, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Plus size={14} color={colors.background} />
                <Text style={{ color: colors.background, fontWeight: '700', fontSize: 13 }}>Add Branch</Text>
              </TouchableOpacity>
            </View>

            {locations.length === 0 ? (
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 24, alignItems: 'center' }}>
                <MapPin size={28} color={colors.textSecondary} style={{ marginBottom: 8 }} />
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>No branches yet</Text>
                <Text style={{ color: colors.textSemi, fontSize: 12, marginTop: 4 }}>Tap "Add Branch" to add this venue's first location.</Text>
              </View>
            ) : (
              locations.map(loc => {
                const isOpen = loc.status === 'Open';
                const hasCoords = !!(loc.latitude && loc.longitude);
                const expanded = expandedBranch === loc.id;
                return (
                  <View key={loc.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, marginBottom: 10, overflow: 'hidden' }}>
                    <TouchableOpacity onPress={() => setExpandedBranch(expanded ? null : loc.id)}
                      style={{ padding: 14, flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>{loc.title || '(Unnamed branch)'}</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{loc.address || 'No address'}</Text>
                        <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                          <View style={{ backgroundColor: isOpen ? '#3E7C4F20' : '#B4532E20', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
                            <Text style={{ color: isOpen ? '#3E7C4F' : '#B4532E', fontSize: 11, fontWeight: '700' }}>{loc.status}</Text>
                          </View>
                          <View style={{ backgroundColor: hasCoords ? '#3E7C4F20' : '#B0781820', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
                            <Text style={{ color: hasCoords ? '#3E7C4F' : '#B07818', fontSize: 11, fontWeight: '700' }}>{hasCoords ? 'GPS ✓' : 'No GPS'}</Text>
                          </View>
                          {loc.is_active === false && (
                            <View style={{ backgroundColor: '#B0781820', borderColor: '#B07818', borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
                              <Text style={{ color: '#B07818', fontSize: 11, fontWeight: '700' }}>HIDDEN</Text>
                            </View>
                          )}
                        </View>
                      </View>
                      {expanded ? <ChevronUp size={16} color={colors.textSecondary} /> : <ChevronDown size={16} color={colors.textSecondary} />}
                    </TouchableOpacity>

                    {expanded && (
                      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, padding: 14 }}>
                        {loc.phone && <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 4 }}>📞 {loc.phone}</Text>}
                        {loc.website && <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 4 }}>🌐 {loc.website}</Text>}
                        {loc.category && <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 4 }}>🏷 {loc.category}</Text>}
                        {hasCoords && <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 12 }}>📍 {loc.latitude?.toFixed(5)}, {loc.longitude?.toFixed(5)}</Text>}
                        <TouchableOpacity onPress={() => toggleBranchVisibility(loc)} disabled={branchVisSaving === loc.id}
                          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.background, borderColor: loc.is_active === false ? '#B07818' : colors.border, borderWidth: 1, borderRadius: 10, paddingVertical: 10, marginBottom: 10 }}>
                          {branchVisSaving === loc.id ? <ActivityIndicator size="small" color={colors.textSecondary} /> : <>
                            {loc.is_active === false ? <Eye size={14} color={colors.accent} /> : <EyeOff size={14} color="#B07818" />}
                            <Text style={{ color: loc.is_active === false ? colors.accent : '#B07818', fontWeight: '700', fontSize: 13 }}>
                              {loc.is_active === false ? 'Show this branch' : 'Hide this branch'}
                            </Text>
                          </>}
                        </TouchableOpacity>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <TouchableOpacity onPress={() => openEditBranch(loc)}
                            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, borderRadius: 10, paddingVertical: 10 }}>
                            <Pencil size={14} color={colors.accent} />
                            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => deleteBranch(loc.id)}
                            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#B4532E20', borderRadius: 10, paddingVertical: 10 }}>
                            <Trash2 size={14} color="#B4532E" />
                            <Text style={{ color: '#B4532E', fontWeight: '700', fontSize: 13 }}>Delete</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* ── MENU ─────────────────────────────────────────────────────────── */}
        {activeSection === 'MENU' && (
          <View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <SectionTitle colors={colors}>Menu</SectionTitle>
              <TouchableOpacity onPress={openCsvModal}
                style={{ backgroundColor: colors.accent + '18', borderColor: colors.accent, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <FileSpreadsheet size={14} color={colors.accent} />
                <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>Bulk CSV</Text>
              </TouchableOpacity>
            </View>

            {/* Add category */}
            <View style={{ flexDirection: 'row', marginBottom: 16, gap: 8 }}>
              <TextInput value={newCategoryName} onChangeText={setNewCategoryName}
                style={{ flex: 1, backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 14 }}
                placeholder="New category name…" placeholderTextColor={colors.textSecondary} />
              <TouchableOpacity onPress={addCategory} disabled={addingCategory || !newCategoryName.trim()}
                style={{ backgroundColor: newCategoryName.trim() ? colors.accent : colors.border, borderRadius: 12, padding: 12, alignItems: 'center', justifyContent: 'center', minWidth: 46 }}>
                {addingCategory ? <ActivityIndicator color={colors.background} size="small" /> : <Plus size={18} color={colors.background} />}
              </TouchableOpacity>
            </View>

            {/* Category tabs */}
            {categories.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 16 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
                {categories.map(cat => (
                  <View key={cat.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TouchableOpacity onPress={() => setSelectedCategoryId(cat.id)}
                      style={{ backgroundColor: selectedCategoryId === cat.id ? colors.accent : colors.surface, borderColor: selectedCategoryId === cat.id ? colors.accent : colors.border, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
                      <Text style={{ color: selectedCategoryId === cat.id ? colors.background : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>{cat.name}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => deleteCategory(cat.id, cat.name)} style={{ marginLeft: 4, padding: 4 }}>
                      <X size={12} color="#B4532E" />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            {categories.length === 0 ? (
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 24, alignItems: 'center' }}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>No menu categories yet</Text>
                <Text style={{ color: colors.textSemi, fontSize: 12, marginTop: 4 }}>Add a category above to get started.</Text>
              </View>
            ) : (
              <View>
                {/* Items for selected category */}
                {selectedCategoryId && (
                  <View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 13 }}>
                        {categories.find(c => c.id === selectedCategoryId)?.name ?? ''}
                      </Text>
                      <TouchableOpacity onPress={() => openAddItem(selectedCategoryId)}
                        style={{ backgroundColor: colors.accent + '20', borderColor: colors.accent, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Plus size={13} color={colors.accent} />
                        <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12 }}>Add Item</Text>
                      </TouchableOpacity>
                    </View>

                    {items.filter(it => it.category_id === selectedCategoryId).length === 0 ? (
                      <Text style={{ color: colors.textSemi, fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>No items in this category yet.</Text>
                    ) : (
                      items.filter(it => it.category_id === selectedCategoryId).map(item => (
                        <View key={item.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8, flexDirection: 'row', alignItems: 'flex-start' }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }}>{item.name}</Text>
                            {item.price != null && <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 13, marginTop: 2 }}>${item.price.toFixed(2)}</Text>}
                            {item.description && <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 3 }} numberOfLines={2}>{item.description}</Text>}
                          </View>
                          <View style={{ flexDirection: 'row', gap: 6, marginLeft: 8 }}>
                            <TouchableOpacity onPress={() => openEditItem(item)} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, padding: 7, borderRadius: 8 }}>
                              <Pencil size={13} color={colors.accent} />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => deleteItem(item.id)} style={{ backgroundColor: '#B4532E18', padding: 7, borderRadius: 8 }}>
                              <Trash2 size={13} color="#B4532E" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* ── PHOTOS ───────────────────────────────────────────────────────── */}
        {activeSection === 'PHOTOS' && (
          <View>
            {/* Admin upload */}
            <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, marginBottom: 24 }}>
              <SectionTitle colors={colors}>Upload Photo</SectionTitle>
              <Text style={{ color: colors.textSemi, fontSize: 12, marginBottom: 12, lineHeight: 17 }}>
                Admin uploads are approved instantly. "Cover" photos lead the restaurant page hero and replace the home-screen card image.
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                {([['hero', 'Cover'], ['ambiance', 'Ambiance'], ['dish', 'Dish']] as const).map(([k, label]) => (
                  <TouchableOpacity key={k} onPress={() => setUploadKind(k)}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10, backgroundColor: uploadKind === k ? colors.accent : colors.surface, borderColor: uploadKind === k ? colors.accent : colors.border, borderWidth: 1 }}>
                    <Text style={{ color: uploadKind === k ? colors.background : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput value={uploadCaption} onChangeText={setUploadCaption}
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 10 }}
                placeholder="Caption (optional)" placeholderTextColor={colors.textSecondary} />
              {uploadKind === 'dish' && (
                <TextInput value={uploadDishName} onChangeText={setUploadDishName}
                  style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 10 }}
                  placeholder="Menu item name (optional)" placeholderTextColor={colors.textSecondary} />
              )}
              <TouchableOpacity onPress={handleAdminUpload} disabled={uploadingPhoto}
                style={{ backgroundColor: colors.accent, borderRadius: 12, padding: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                {uploadingPhoto ? <ActivityIndicator color={colors.background} /> : <>
                  <Upload size={16} color={colors.background} />
                  <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Choose & Upload</Text>
                </>}
              </TouchableOpacity>
            </View>

            {/* Pending queue */}
            <SectionTitle colors={colors}>Pending Approval ({pendingPhotos.length})</SectionTitle>
            {pendingPhotos.length === 0 ? (
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 24, alignItems: 'center', marginBottom: 24 }}>
                <Check size={24} color="#3E7C4F" style={{ marginBottom: 6 }} />
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Queue is clear</Text>
              </View>
            ) : (
              pendingPhotos.map(photo => (
                <View key={photo.id} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, overflow: 'hidden', marginBottom: 14 }}>
                  <Image source={{ uri: photo.image_url }} style={{ width: '100%', height: 200 }} contentFit="cover" />
                  <View style={{ padding: 12 }}>
                    <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14 }}>{photo.kind.toUpperCase()}{photo.menu_item_name ? ` · ${photo.menu_item_name}` : ''}</Text>
                    {photo.caption && <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>{photo.caption}</Text>}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                      <TouchableOpacity onPress={() => handleModerate(photo.id, 'approved')} disabled={moderatingId === photo.id}
                        style={{ flex: 1, backgroundColor: colors.textPrimary, borderRadius: 10, paddingVertical: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
                        {moderatingId === photo.id ? <ActivityIndicator color={colors.background} size="small" /> : <>
                          <Check size={14} color={colors.background} />
                          <Text style={{ color: colors.background, fontWeight: '800' }}>APPROVE</Text>
                        </>}
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleModerate(photo.id, 'rejected')} disabled={moderatingId === photo.id}
                        style={{ flex: 1, borderColor: '#B4532E', borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
                        <X size={14} color="#B4532E" />
                        <Text style={{ color: '#B4532E', fontWeight: '800' }}>REJECT</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))
            )}

            {/* Approved gallery */}
            {approvedPhotos.length > 0 && (
              <View>
                <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20, marginBottom: 12 }}>
                  <SectionTitle colors={colors}>Approved Photos ({approvedPhotos.length})</SectionTitle>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {approvedPhotos.map(p => (
                    <View key={p.id} style={{ width: '31.5%', aspectRatio: 1, borderRadius: 8, overflow: 'hidden' }}>
                      <Image source={{ uri: p.image_url }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                      {p.kind === 'hero' && (
                        <View style={{ position: 'absolute', top: 4, left: 4, backgroundColor: 'rgba(0,0,0,0.65)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                          <Text style={{ color: '#fff', fontSize: 9, fontWeight: '800', letterSpacing: 0.5 }}>COVER</Text>
                        </View>
                      )}
                      <TouchableOpacity onPress={() => handleDeletePhoto(p)} disabled={deletingPhotoId === p.id}
                        style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 6, padding: 5 }}>
                        {deletingPhotoId === p.id ? <ActivityIndicator size="small" color="#fff" /> : <Trash2 size={13} color="#B4532E" />}
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {/* ── PULSE ────────────────────────────────────────────────────────── */}
        {activeSection === 'PULSE' && (
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Flame size={18} color={colors.accent} />
              <SectionTitle colors={colors}>Live Pulse</SectionTitle>
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 20 }}>
              Set the typical busyness per hour for each branch and day.
            </Text>

            {locations.length === 0 ? (
              <Text style={{ color: colors.textSemi, textAlign: 'center', paddingVertical: 20 }}>Add branches first to set popularity data.</Text>
            ) : (
              <>
                {/* Location selector */}
                <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 8 }}>Branch</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 16 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
                  {locations.map(loc => (
                    <TouchableOpacity key={loc.id} onPress={() => setSelectedLocationId(loc.id)}
                      style={{ backgroundColor: selectedLocationId === loc.id ? colors.textPrimary : colors.surface, borderColor: colors.textPrimary, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 }}>
                      <Text style={{ color: selectedLocationId === loc.id ? colors.background : colors.textPrimary, fontWeight: '700' }}>
                        {loc.title || '(Branch)'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* Day selector */}
                <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 8 }}>Day</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                  {DAY_LABELS.map((label, idx) => (
                    <TouchableOpacity key={label} onPress={() => setSelectedDay(idx)}
                      style={{ backgroundColor: selectedDay === idx ? colors.textPrimary : colors.surface, borderColor: colors.textPrimary, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 }}>
                      <Text style={{ color: selectedDay === idx ? colors.background : colors.textPrimary, fontWeight: '700' }}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Sliders */}
                {HOURS.map(hour => (
                  <View key={hour} style={{ marginBottom: 16 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>{hour}:00 – {hour + 1}:00</Text>
                      <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{pulseValues[hour] ?? 0}%</Text>
                    </View>
                    <WebSafeSlider minimumValue={0} maximumValue={100} step={5}
                      value={pulseValues[hour] ?? 0}
                      onValueChange={v => setPulseValues(prev => ({ ...prev, [hour]: Math.round(v) }))}
                      minimumTrackTintColor={colors.textPrimary} maximumTrackTintColor={colors.border}
                      thumbTintColor={colors.textPrimary} style={{ width: '100%', height: 32 }} />
                  </View>
                ))}

                <TouchableOpacity onPress={savePulse} disabled={pulseSaving}
                  style={{ backgroundColor: colors.textPrimary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 }}>
                  {pulseSaving ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: '800', letterSpacing: 1 }}>SAVE LIVE PULSE</Text>}
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
       </View>
      </ScrollView>

      {/* ── Branch Modal ─────────────────────────────────────────────────────── */}
      <Modal visible={branchModal} animationType="slide" transparent onRequestClose={() => setBranchModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>{editingBranchId ? 'Edit Branch' : 'Add Branch'}</Text>
              <TouchableOpacity onPress={() => setBranchModal(false)}><X size={22} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 500 }}>
              {[
                { label: 'Branch Name', key: 'title', placeholder: 'e.g. Samora Machel Ave' },
                { label: 'Address', key: 'address', placeholder: 'Full street address' },
                { label: 'Phone', key: 'phone', placeholder: '+263 77 123 4567' },
                { label: 'Website', key: 'website', placeholder: 'https://…' },
                { label: 'Latitude', key: 'latitude', placeholder: '-17.82' },
                { label: 'Longitude', key: 'longitude', placeholder: '31.05' },
              ].map(field => (
                <View key={field.key} style={{ marginBottom: 12 }}>
                  <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>{field.label}</Text>
                  <TextInput value={(branchForm as any)[field.key]} onChangeText={t => setBranchForm({ ...branchForm, [field.key]: t })}
                    style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15 }}
                    placeholder={field.placeholder} placeholderTextColor={colors.textSecondary}
                    keyboardType={field.key === 'latitude' || field.key === 'longitude' ? 'numeric' : 'default'} />
                </View>
              ))}
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Status</Text>
              <View style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, marginBottom: 20 }}>
                {[{ label: 'Open', val: 'Open' }, { label: 'Closed', val: 'Temporarily closed' }].map((s, i) => (
                  <TouchableOpacity key={s.val} onPress={() => setBranchForm({ ...branchForm, status: s.val })}
                    style={{ flex: 1, paddingVertical: 12, alignItems: 'center', backgroundColor: branchForm.status === s.val ? (s.val === 'Open' ? '#3E7C4F' : '#B4532E') : colors.surface, borderLeftWidth: i > 0 ? 1 : 0, borderLeftColor: colors.border }}>
                    <Text style={{ color: branchForm.status === s.val ? '#fff' : colors.textPrimary, fontWeight: '700' }}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity onPress={saveBranch} disabled={branchSaving} style={{ backgroundColor: colors.accent, borderRadius: 14, padding: 16, alignItems: 'center' }}>
                {branchSaving ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: '800', fontSize: 16 }}>{editingBranchId ? 'Save Changes' : 'Add Branch'}</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Item Modal ────────────────────────────────────────────────────────── */}
      <Modal visible={itemModal} animationType="slide" transparent onRequestClose={() => setItemModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>{editingItemId ? 'Edit Item' : 'Add Item'}</Text>
              <TouchableOpacity onPress={() => setItemModal(false)}><X size={22} color={colors.textSecondary} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Name *</Text>
              <TextInput value={itemForm.name} onChangeText={t => setItemForm({ ...itemForm, name: t })}
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 12 }}
                placeholder="e.g. Grilled Chicken" placeholderTextColor={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Price (USD)</Text>
              <TextInput value={itemForm.price} onChangeText={t => setItemForm({ ...itemForm, price: t })} keyboardType="numeric"
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 12 }}
                placeholder="12.50" placeholderTextColor={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Description</Text>
              <TextInput value={itemForm.description} onChangeText={t => setItemForm({ ...itemForm, description: t })} multiline
                style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 12, height: 70, textAlignVertical: 'top' }}
                placeholder="Short description" placeholderTextColor={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary, fontWeight: '600', marginBottom: 6 }}>Type</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                {['starter', 'main', 'dessert', 'drink', 'side'].map(t => (
                  <TouchableOpacity key={t} onPress={() => setItemForm({ ...itemForm, item_type: t })}
                    style={{ backgroundColor: itemForm.item_type === t ? colors.accent : colors.surface, borderColor: itemForm.item_type === t ? colors.accent : colors.border, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}>
                    <Text style={{ color: itemForm.item_type === t ? colors.background : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity onPress={saveItem} disabled={itemSaving} style={{ backgroundColor: colors.accent, borderRadius: 14, padding: 16, alignItems: 'center' }}>
                {itemSaving ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: '800', fontSize: 16 }}>{editingItemId ? 'Save Changes' : 'Add Item'}</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── CSV Bulk Upload Modal ────────────────────────────────────────────── */}
      <Modal visible={csvModal} animationType="slide" transparent onRequestClose={() => setCsvModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, maxHeight: '88%' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Bulk CSV Upload</Text>
              <TouchableOpacity onPress={() => setCsvModal(false)}><X size={22} color={colors.textSecondary} /></TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Step 1: Template */}
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 16, marginBottom: 14 }}>
                <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15, marginBottom: 6 }}>Step 1 — Download Template</Text>
                <Text style={{ color: colors.textSemi, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>
                  Columns:{' '}
                  <Text style={{ color: colors.accent, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontSize: 11 }}>
                    menu_section, item_name, item_description, item_price
                  </Text>
                  {'\n'}menu_section is created automatically if it doesn't exist. item_price is optional.
                </Text>
                <TouchableOpacity onPress={downloadMenuCsvTemplate}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent + '18', borderColor: colors.accent, borderWidth: 1, borderRadius: 10, paddingVertical: 10 }}>
                  <Download size={15} color={colors.accent} style={{ marginRight: 6 }} />
                  <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>Download Template CSV</Text>
                </TouchableOpacity>
              </View>

              {/* Step 2: Pick file */}
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 16, marginBottom: 14 }}>
                <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15, marginBottom: 10 }}>Step 2 — Select Your CSV File</Text>
                <TouchableOpacity onPress={pickMenuCsvFile}
                  style={{ borderStyle: 'dashed', borderWidth: 2, borderColor: colors.border, borderRadius: 10, paddingVertical: 22, alignItems: 'center', backgroundColor: colors.surface }}>
                  <Upload size={22} color={colors.textSecondary} style={{ marginBottom: 8 }} />
                  <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 13 }}>
                    {csvFileName || 'Tap to choose a CSV file'}
                  </Text>
                  {csvRows.length > 0 && (
                    <Text style={{ color: colors.accent, fontWeight: '700', marginTop: 6, fontSize: 12 }}>
                      {csvRows.length} item{csvRows.length !== 1 ? 's' : ''} parsed ✓
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* Preview */}
              {csvRows.length > 0 && csvResults.length === 0 && (
                <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 16, marginBottom: 14 }}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15, marginBottom: 10 }}>
                    Preview ({Math.min(csvRows.length, 5)} of {csvRows.length})
                  </Text>
                  {csvRows.slice(0, 5).map((r, idx) => (
                    <View key={idx} style={{ paddingVertical: 6, borderBottomWidth: idx < Math.min(csvRows.length, 5) - 1 ? 1 : 0, borderBottomColor: colors.border }}>
                      <Text style={{ color: colors.textPrimary, fontWeight: '600', fontSize: 13 }}>{r.item_name}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 2 }}>
                        {r.menu_section}{r.item_price ? `  ·  $${r.item_price}` : ''}
                      </Text>
                    </View>
                  ))}
                  {csvRows.length > 5 && (
                    <Text style={{ color: colors.textSemi, fontSize: 11, marginTop: 6, fontStyle: 'italic' }}>
                      ...and {csvRows.length - 5} more rows
                    </Text>
                  )}
                </View>
              )}

              {/* Step 3: Upload */}
              {csvRows.length > 0 && (
                <TouchableOpacity onPress={runMenuCsvUpload} disabled={csvUploading}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 14, marginBottom: 14 }}>
                  {csvUploading ? <ActivityIndicator color={colors.background} /> : <>
                    <Upload size={15} color={colors.background} style={{ marginRight: 8 }} />
                    <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Upload {csvRows.length} Item{csvRows.length !== 1 ? 's' : ''}</Text>
                  </>}
                </TouchableOpacity>
              )}

              {/* Results */}
              {csvResults.length > 0 && (
                <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 16 }}>
                  <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                    <View style={{ flex: 1, backgroundColor: '#3E7C4F18', borderColor: '#3E7C4F', borderWidth: 1, borderRadius: 10, padding: 10, alignItems: 'center' }}>
                      <Text style={{ color: '#3E7C4F', fontSize: 20, fontWeight: '800' }}>{csvResults.filter(r => r.status === 'ok').length}</Text>
                      <Text style={{ color: '#3E7C4F', fontSize: 11, fontWeight: '600' }}>Inserted</Text>
                    </View>
                    <View style={{ flex: 1, backgroundColor: '#B4532E18', borderColor: '#B4532E', borderWidth: 1, borderRadius: 10, padding: 10, alignItems: 'center' }}>
                      <Text style={{ color: '#B4532E', fontSize: 20, fontWeight: '800' }}>{csvResults.filter(r => r.status === 'error').length}</Text>
                      <Text style={{ color: '#B4532E', fontSize: 11, fontWeight: '600' }}>Failed</Text>
                    </View>
                  </View>
                  {csvResults.filter(r => r.status === 'error').map((r, idx) => (
                    <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8, gap: 8 }}>
                      <AlertCircle size={14} color="#B4532E" />
                      <Text style={{ color: '#B4532E', fontSize: 12, flex: 1 }}>Row {r.row}: {r.message}</Text>
                    </View>
                  ))}
                  {csvResults.every(r => r.status === 'ok') && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Check size={16} color="#3E7C4F" />
                      <Text style={{ color: '#3E7C4F', fontWeight: '600', fontSize: 13 }}>All items uploaded successfully!</Text>
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

    </View>
  );
}
