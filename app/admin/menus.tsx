import { useState, useEffect, useRef } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  Alert, ActivityIndicator, Platform,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/lib/supabase';
import { parsePrice } from '@/lib/parse-price';
import { Plus, Pencil, Trash2, X, ChevronLeft, Upload, Download, CheckCircle, AlertCircle } from 'lucide-react-native';
import { useAdminTheme } from '@/components/admin/ui';

type Restaurant = { id: string; name: string };
type Category = { id: string; name: string; restaurant_id: string };
type MenuItem = {
  id: string; category_id: string; restaurant_id: string;
  name: string; price: number | null; description: string | null;
  item_type: string; menu_categories?: Category;
};

// ── CSV row shape (matches the template) ───────────────────────────────────
type CsvRow = {
  restaurant_name: string;
  menu_section: string;
  item_name: string;
  item_description: string;
  item_price: string;
};

type UploadResult = { row: number; status: 'ok' | 'error'; message?: string };

const CSV_HEADERS = 'restaurant_name,menu_section,item_name,item_description,item_price';
const CSV_EXAMPLE =
  'The Fat Cat,Mains,Grilled Chicken,Herb-marinated grilled chicken breast,12.50\n' +
  'The Fat Cat,Drinks,Sparkling Water,500ml bottle,2.00\n' +
  'Corner Cafe,Starters,Spring Rolls,Crispy veggie spring rolls x4,6.00';

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

// ── CSV parser ──────────────────────────────────────────────────────────────
function parseCsv(text: string): CsvRow[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rows: CsvRow[] = [];
  // skip header line
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    // handle quoted fields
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
    if (cols.length < 3) continue;
    rows.push({
      restaurant_name: cols[0]?.trim() ?? '',
      menu_section: cols[1]?.trim() ?? '',
      item_name: cols[2]?.trim() ?? '',
      item_description: cols[3]?.trim() ?? '',
      item_price: cols[4]?.trim() ?? '',
    });
  }
  return rows;
}

// ── Download template ───────────────────────────────────────────────────────
async function downloadTemplate() {
  const content = `${CSV_HEADERS}\n${CSV_EXAMPLE}\n`;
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
    else showAlert('Saved', 'Template saved to app cache.');
  }
}

export default function AdminMenus() {
  const router = useRouter();
  const { restaurant_id } = useLocalSearchParams<{ restaurant_id: string }>();
  const resolvedId = Array.isArray(restaurant_id) ? restaurant_id[0] : restaurant_id;

  const { colors } = useAdminTheme();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState<string | null>(resolvedId || null);

  useEffect(() => {
    if (resolvedId) {
      setSelectedRestaurant(resolvedId);
    }
  }, [resolvedId]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isItemFormOpen, setIsItemFormOpen] = useState(false);
  const [isCatFormOpen, setIsCatFormOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormData, setItemFormData] = useState({ name: '', price: '', description: '', category_id: '', item_type: 'main' });
  const [catName, setCatName] = useState('');

  // ── CSV upload state ──────────────────────────────────────────────────────
  const [isCsvPanelOpen, setIsCsvPanelOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<CsvRow[]>([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvUploading, setCsvUploading] = useState(false);
  const [csvResults, setCsvResults] = useState<UploadResult[]>([]);
  const webFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { fetchRestaurants(); }, []);
  useEffect(() => {
    if (selectedRestaurant) fetchMenuData(selectedRestaurant);
    else { setCategories([]); setMenuItems([]); }
  }, [selectedRestaurant]);

  async function fetchRestaurants() {
    try {
      setLoading(true);
      const { data, error } = await (supabase as any).from('restaurants').select('id, name').order('name');
      if (error) throw error;
      setRestaurants(data || []);
      if (!selectedRestaurant && data && data.length > 0) setSelectedRestaurant(data[0].id);
    } catch (error: any) { showAlert('Error', error.message); } finally { setLoading(false); }
  }

  async function fetchMenuData(restaurantId: string) {
    try {
      setLoading(true);
      const [catsRes, itemsRes] = await Promise.all([
        (supabase as any).from('menu_categories').select('*').eq('restaurant_id', restaurantId).order('name'),
        (supabase as any).from('menu_items').select('*, menu_categories(id, name)').eq('restaurant_id', restaurantId).order('name'),
      ]);
      if (catsRes.error) throw catsRes.error;
      if (itemsRes.error) throw itemsRes.error;
      setCategories(catsRes.data || []);
      setMenuItems((itemsRes.data as MenuItem[]) || []);
    } catch (error: any) { showAlert('Error', error.message); } finally { setLoading(false); }
  }

  async function handleAddCategory() {
    if (!catName.trim() || !selectedRestaurant) return;
    try {
      setLoading(true);
      const { error } = await (supabase as any).from('menu_categories').insert([{ restaurant_id: selectedRestaurant, name: catName.trim() }] as any);
      if (error) throw error;
      setCatName(''); setIsCatFormOpen(false); await fetchMenuData(selectedRestaurant);
    } catch (error: any) { showAlert('Error', error.message); } finally { setLoading(false); }
  }

  async function handleDeleteCategory(id: string) {
    const confirmMsg = 'Deleting a category deletes all its items. Proceed?';
    if (Platform.OS === 'web') {
      if (!window.confirm(confirmMsg)) return;
      deleteCat(id);
    } else {
      Alert.alert('Warning', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteCat(id) },
      ]);
    }
  }

  async function deleteCat(id: string) {
    try {
      setLoading(true);
      const { error } = await (supabase as any).from('menu_categories').delete().eq('id', id);
      if (error) throw error;
      if (selectedRestaurant) await fetchMenuData(selectedRestaurant);
    } catch (error: any) { showAlert('Error', error.message); setLoading(false); }
  }

  async function handleSaveItem() {
    if (!selectedRestaurant || !itemFormData.name || !itemFormData.category_id) {
      showAlert('Error', 'Name and Category are required'); return;
    }
    const payload = {
      restaurant_id: selectedRestaurant, category_id: itemFormData.category_id,
      name: itemFormData.name, price: itemFormData.price ? parseFloat(itemFormData.price) : null,
      description: itemFormData.description || null, item_type: itemFormData.item_type,
    };
    try {
      setLoading(true);
      if (editingItemId) {
        const { error } = await (supabase as any).from('menu_items').update(payload as any).eq('id', editingItemId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('menu_items').insert([payload] as any);
        if (error) throw error;
      }
      setIsItemFormOpen(false); setEditingItemId(null);
      setItemFormData({ name: '', price: '', description: '', category_id: '', item_type: 'main' });
      await fetchMenuData(selectedRestaurant);
    } catch (error: any) { showAlert('Error', error.message); } finally { setLoading(false); }
  }

  async function handleDeleteItem(id: string) {
    const confirmMsg = 'Delete this menu item?';
    if (Platform.OS === 'web') {
      if (!window.confirm(confirmMsg)) return;
      deleteItm(id);
    } else {
      Alert.alert('Delete', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteItm(id) },
      ]);
    }
  }

  async function deleteItm(id: string) {
    try {
      setLoading(true);
      const { error } = await (supabase as any).from('menu_items').delete().eq('id', id);
      if (error) throw error;
      if (selectedRestaurant) await fetchMenuData(selectedRestaurant);
    } catch (error: any) { showAlert('Error', error.message); setLoading(false); }
  }

  function openEditItem(item: MenuItem) {
    setItemFormData({
      name: item.name, price: item.price !== null ? item.price.toString() : '',
      description: item.description || '', category_id: item.category_id, item_type: item.item_type || 'main',
    });
    setEditingItemId(item.id); setIsItemFormOpen(true);
  }

  // ── CSV upload helpers ────────────────────────────────────────────────────

  async function pickCsvFile() {
    setCsvResults([]);
    if (Platform.OS === 'web') {
      // Use a hidden <input type="file"> on web
      if (!webFileRef.current) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.csv,text/csv';
        input.style.display = 'none';
        document.body.appendChild(input);
        webFileRef.current = input;
      }
      webFileRef.current.onchange = async (e: any) => {
        const file: File = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        const rows = parseCsv(text);
        setCsvFileName(file.name);
        setCsvRows(rows);
      };
      webFileRef.current.click();
    } else {
      const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/plain', 'text/comma-separated-values'] });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const text = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
      const rows = parseCsv(text);
      setCsvFileName(asset.name);
      setCsvRows(rows);
    }
  }

  async function runCsvUpload() {
    if (!csvRows.length) return;
    setCsvUploading(true);
    setCsvResults([]);
    const results: UploadResult[] = [];

    // Cache: restaurant name (lowercase) → id
    const restaurantCache: Record<string, string> = {};
    restaurants.forEach(r => { restaurantCache[r.name.toLowerCase()] = r.id; });

    // Cache: `${restaurantId}:${sectionName}` → category id
    const categoryCache: Record<string, string> = {};

    for (let i = 0; i < csvRows.length; i++) {
      const row = csvRows[i];
      const rowNum = i + 2; // 1-indexed + header

      try {
        // ── 1. Resolve restaurant ──────────────────────────────────────────
        const restKey = row.restaurant_name.toLowerCase();
        let restaurantId = restaurantCache[restKey];

        // Fuzzy match: if exact match fails, try finding the longest DB name that is contained in the CSV name 
        if (!restaurantId) {
          const dbNames = Object.keys(restaurantCache).sort((a, b) => b.length - a.length);
          for (const dbName of dbNames) {
            if (restKey.includes(dbName)) {
              restaurantId = restaurantCache[dbName];
              break;
            }
          }
        }

        if (!restaurantId) {
          results.push({ row: rowNum, status: 'error', message: `Restaurant "${row.restaurant_name}" not found in database.` });
          continue;
        }

        // ── 2. Validate required fields ────────────────────────────────────
        if (!row.menu_section) { results.push({ row: rowNum, status: 'error', message: 'menu_section is required.' }); continue; }
        if (!row.item_name) { results.push({ row: rowNum, status: 'error', message: 'item_name is required.' }); continue; }

        // ── 3. Upsert category ─────────────────────────────────────────────
        const catKey = `${restaurantId}:${row.menu_section.toLowerCase()}`;
        if (!categoryCache[catKey]) {
          // Use upsert with onConflict to avoid 409 errors when the category already exists
          const { data: upsertedCat, error: catErr } = await (supabase as any)
            .from('menu_categories')
            .upsert(
              [{ restaurant_id: restaurantId, name: row.menu_section }],
              { onConflict: 'restaurant_id,name', ignoreDuplicates: true }
            )
            .select('id')
            .single();

          if (catErr || !upsertedCat) {
            // Fallback: fetch the existing category if upsert didn't return a row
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

        // ── 4. Insert menu item ────────────────────────────────────────────
        const { error: itemErr } = await (supabase as any).from('menu_items').insert([{
          restaurant_id: restaurantId,
          category_id: categoryId,
          name: row.item_name,
          description: row.item_description || null,
          price: parsePrice(row.item_price),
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

    // Refresh the menu data if any rows succeeded
    const anyOk = results.some(r => r.status === 'ok');
    if (anyOk && selectedRestaurant) await fetchMenuData(selectedRestaurant);
    await fetchRestaurants();
  }

  const csvOk = csvResults.filter(r => r.status === 'ok').length;
  const csvErrors = csvResults.filter(r => r.status === 'error').length;

  // ── CSV panel ─────────────────────────────────────────────────────────────
  if (isCsvPanelOpen) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16 }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20, marginTop: 8 }}>
          <TouchableOpacity
            onPress={() => { setIsCsvPanelOpen(false); setCsvRows([]); setCsvResults([]); setCsvFileName(''); }}
            style={{ backgroundColor: colors.surface, marginRight: 12, padding: 8, borderRadius: 999, zIndex: 10 }}
          >
            <View style={{ pointerEvents: 'none' }}><ChevronLeft size={24} color={colors.textPrimary} /></View>
          </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}>Bulk CSV Upload</Text>
        </View>

        {/* Step 1: Template */}
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 16 }}>
          <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 17, marginBottom: 6 }}>Step 1 — Download Template</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 20, marginBottom: 14 }}>
            The CSV must have these exact columns:{'\n'}
            <Text style={{ color: colors.accent, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontSize: 12 }}>
              restaurant_name, menu_section, item_name, item_description, item_price
            </Text>
            {'\n\n'}• <Text style={{ fontWeight: '600' }}>restaurant_name</Text> must exactly match a restaurant already in the database (case-insensitive).{'\n'}
            • <Text style={{ fontWeight: '600' }}>menu_section</Text> will be created automatically if it doesn't exist.{'\n'}
            • <Text style={{ fontWeight: '600' }}>item_price</Text> is optional — leave blank if unknown.
          </Text>
          <TouchableOpacity
            onPress={downloadTemplate}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent + '18', borderColor: colors.accent, borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20 }}
          >
            <View style={{ pointerEvents: 'none', marginRight: 8 }}><Download size={18} color={colors.accent} /></View>
            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 15 }}>Download Template CSV</Text>
          </TouchableOpacity>
        </View>

        {/* Step 2: Pick file */}
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 16 }}>
          <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 17, marginBottom: 6 }}>Step 2 — Select Your CSV File</Text>
          <TouchableOpacity
            onPress={pickCsvFile}
            style={{ borderStyle: 'dashed', borderWidth: 2, borderColor: colors.border, borderRadius: 12, paddingVertical: 28, alignItems: 'center', backgroundColor: colors.background }}
          >
            <View style={{ pointerEvents: 'none', marginBottom: 10 }}><Upload size={28} color={colors.textSecondary} /></View>
            <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 14 }}>
              {csvFileName ? csvFileName : 'Tap to choose a CSV file'}
            </Text>
            {csvRows.length > 0 && (
              <Text style={{ color: colors.accent, fontWeight: '700', marginTop: 6, fontSize: 13 }}>
                {csvRows.length} item{csvRows.length !== 1 ? 's' : ''} parsed ✓
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Preview */}
        {csvRows.length > 0 && csvResults.length === 0 && (
          <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 16 }}>
            <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 17, marginBottom: 12 }}>
              Preview ({Math.min(csvRows.length, 5)} of {csvRows.length})
            </Text>
            {csvRows.slice(0, 5).map((r, idx) => {
              const parsed = parsePrice(r.item_price);
              return (
                <View key={idx} style={{ paddingVertical: 8, borderBottomWidth: idx < 4 ? 1 : 0, borderBottomColor: colors.border }}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '600', fontSize: 14 }}>{r.item_name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {r.restaurant_name} → {r.menu_section}
                    {parsed !== null ? `  ·  $${parsed.toFixed(2)}` : ''}
                  </Text>
                  {r.item_price !== '' && parsed === null && (
                    <Text style={{ color: '#F27D66', fontSize: 12, marginTop: 2 }}>
                      ⚠ price "{r.item_price}" can't be read — will upload without a price
                    </Text>
                  )}
                </View>
              );
            })}
            {csvRows.length > 5 && (
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 8, fontStyle: 'italic' }}>
                ...and {csvRows.length - 5} more rows
              </Text>
            )}
          </View>
        )}

        {/* Step 3: Upload */}
        {csvRows.length > 0 && (
          <TouchableOpacity
            onPress={runCsvUpload}
            disabled={csvUploading}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 15, marginBottom: 16 }}
          >
            {csvUploading
              ? <ActivityIndicator color={colors.background} />
              : <>
                  <View style={{ pointerEvents: 'none', marginRight: 8 }}><Upload size={18} color={colors.background} /></View>
                  <Text style={{ color: colors.background, fontWeight: '700', fontSize: 16 }}>Upload {csvRows.length} Item{csvRows.length !== 1 ? 's' : ''}</Text>
                </>
            }
          </TouchableOpacity>
        )}

        {/* Results */}
        {csvResults.length > 0 && (
          <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 24 }}>
            {/* Summary */}
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>
              <View style={{ flex: 1, backgroundColor: '#5FD6A418', borderColor: '#5FD6A4', borderWidth: 1, borderRadius: 10, padding: 12, alignItems: 'center' }}>
                <Text style={{ color: '#5FD6A4', fontSize: 24, fontWeight: '800' }}>{csvOk}</Text>
                <Text style={{ color: '#5FD6A4', fontSize: 12, fontWeight: '600' }}>Inserted</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: '#F27D6618', borderColor: '#F27D66', borderWidth: 1, borderRadius: 10, padding: 12, alignItems: 'center' }}>
                <Text style={{ color: '#F27D66', fontSize: 24, fontWeight: '800' }}>{csvErrors}</Text>
                <Text style={{ color: '#F27D66', fontSize: 12, fontWeight: '600' }}>Failed</Text>
              </View>
            </View>

            {/* Error details */}
            {csvResults.filter(r => r.status === 'error').map((r, idx) => (
              <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8, gap: 8 }}>
                <View style={{ pointerEvents: 'none' }}><AlertCircle size={16} color="#F27D66" /></View>
                <Text style={{ color: '#F27D66', fontSize: 13, flex: 1 }}>
                  Row {r.row}: {r.message}
                </Text>
              </View>
            ))}
            {csvOk > 0 && csvErrors === 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ pointerEvents: 'none' }}><CheckCircle size={18} color="#5FD6A4" /></View>
                <Text style={{ color: '#5FD6A4', fontWeight: '600' }}>All items uploaded successfully!</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    );
  }

  // ── Item form ─────────────────────────────────────────────────────────────
  if (isItemFormOpen) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24, marginTop: 8 }}>
          <TouchableOpacity onPress={() => setIsItemFormOpen(false)} style={{ backgroundColor: colors.surface, marginRight: 12, padding: 8, borderRadius: 999, zIndex: 10 }}>
            <View style={{ pointerEvents: 'none' }}><ChevronLeft size={24} color={colors.textPrimary} /></View>
          </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}>{editingItemId ? 'Edit Item' : 'Add Menu Item'}</Text>
        </View>

        <View style={{ gap: 16 }}>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 8, fontWeight: '600' }}>Category *</Text>
            {categories.length === 0 ? (
              <Text style={{ color: '#F27D66' }}>Create a category first.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {categories.map(c => (
                  <TouchableOpacity
                    key={c.id} onPress={() => setItemFormData({ ...itemFormData, category_id: c.id })}
                    style={{ backgroundColor: itemFormData.category_id === c.id ? colors.accent : colors.surface, borderColor: itemFormData.category_id === c.id ? colors.accent : colors.border, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999, marginRight: 12 }}
                  >
                    <Text style={{ color: itemFormData.category_id === c.id ? colors.background : colors.textPrimary, fontWeight: '700' }}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>

          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Dish/Drink Name *</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, padding: 14, borderRadius: 12, fontSize: 16 }} placeholder="e.g. Margherita Pizza" placeholderTextColor={colors.textSecondary} value={itemFormData.name} onChangeText={t => setItemFormData({ ...itemFormData, name: t })} />
          </View>

          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Price</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, padding: 14, borderRadius: 12, fontSize: 16 }} placeholder="e.g. 15.00" placeholderTextColor={colors.textSecondary} keyboardType="numeric" value={itemFormData.price} onChangeText={t => setItemFormData({ ...itemFormData, price: t })} />
          </View>

          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Description & Ingredients</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, padding: 14, borderRadius: 12, fontSize: 16, height: 100, textAlignVertical: 'top' }} placeholder="Details about the dish..." placeholderTextColor={colors.textSecondary} multiline value={itemFormData.description} onChangeText={t => setItemFormData({ ...itemFormData, description: t })} />
          </View>

          <TouchableOpacity onPress={handleSaveItem} disabled={loading} style={{ backgroundColor: colors.accent, borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 8 }}>
            {loading ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: '700', fontSize: 17 }}>Save Item</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  // ── Main list ─────────────────────────────────────────────────────────────
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.push((resolvedId ? `/admin/restaurant/${resolvedId}` : '/admin/restaurants') as any)} style={{ padding: 8, borderRadius: 999, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }}>
                <View style={{ pointerEvents: 'none' }}><ChevronLeft size={20} color={colors.textPrimary} /></View>
              </TouchableOpacity>
            <Text style={{ color: colors.textPrimary, fontSize: 32, fontWeight: '800' }}>Menu Items</Text>
          </View>
          {/* CSV Upload button */}
          <TouchableOpacity
            onPress={() => { setIsCsvPanelOpen(true); setCsvRows([]); setCsvResults([]); setCsvFileName(''); }}
            style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.accent + '18', borderColor: colors.accent, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, zIndex: 10 }}
          >
            <View style={{ pointerEvents: 'none', marginRight: 6 }}><Upload size={16} color={colors.accent} /></View>
            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>Bulk CSV</Text>
          </TouchableOpacity>
        </View>

        <Text style={{ color: colors.textSecondary, marginBottom: 8, fontWeight: '600' }}>Select Venue</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
          {restaurants.map(r => (
            <TouchableOpacity
              key={r.id} onPress={() => setSelectedRestaurant(r.id)}
              style={{ backgroundColor: selectedRestaurant === r.id ? colors.textPrimary : colors.surface, borderColor: selectedRestaurant === r.id ? colors.textPrimary : colors.border, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 8, borderRadius: 999, marginRight: 10 }}
            >
              <Text style={{ color: selectedRestaurant === r.id ? colors.background : colors.textPrimary, fontWeight: selectedRestaurant === r.id ? '700' : '600' }}>{r.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 40 }} />
      ) : !selectedRestaurant ? (
        <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>Select a venue to manage its menu.</Text>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
          {/* Categories */}
          <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Categories</Text>
              <TouchableOpacity onPress={() => setIsCatFormOpen(!isCatFormOpen)} style={{ backgroundColor: colors.accent + '20', padding: 8, borderRadius: 999, zIndex: 10 }}>
                <View style={{ pointerEvents: 'none' }}><Plus size={20} color={colors.accent} /></View>
              </TouchableOpacity>
            </View>
            {isCatFormOpen && (
              <View style={{ flexDirection: 'row', marginBottom: 12 }}>
                <TextInput style={{ flex: 1, backgroundColor: colors.background, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, padding: 12, borderTopLeftRadius: 10, borderBottomLeftRadius: 10, fontSize: 15 }} placeholder="New Category Name" placeholderTextColor={colors.textSecondary} value={catName} onChangeText={setCatName} />
                <TouchableOpacity onPress={handleAddCategory} style={{ backgroundColor: colors.accent, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center', borderTopRightRadius: 10, borderBottomRightRadius: 10, zIndex: 10 }}>
                  <Text style={{ color: colors.background, fontWeight: '700' }}>Add</Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {categories.map(c => (
                <View key={c.id} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '600', marginRight: 8 }}>{c.name}</Text>
                  <TouchableOpacity onPress={() => handleDeleteCategory(c.id)} style={{ zIndex: 10 }}>
                    <View style={{ pointerEvents: 'none' }}><X size={14} color="#F27D66" /></View>
                  </TouchableOpacity>
                </View>
              ))}
              {categories.length === 0 && <Text style={{ color: colors.textSecondary }}>No categories yet.</Text>}
            </View>
          </View>

          {/* Items header */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Items ({menuItems.length})</Text>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.accent, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, zIndex: 10 }}
              onPress={() => { setEditingItemId(null); setItemFormData({ name: '', price: '', description: '', category_id: categories[0]?.id || '', item_type: 'main' }); setIsItemFormOpen(true); }}
            >
              <View style={{ pointerEvents: 'none', marginRight: 4 }}><Plus size={16} color={colors.background} /></View>
              <Text style={{ color: colors.background, fontSize: 14, fontWeight: '700' }}>New Item</Text>
            </TouchableOpacity>
          </View>

          {menuItems.map(item => (
            <View key={item.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ color: colors.textPrimary, fontSize: 17, fontWeight: '700', marginBottom: 2 }}>{item.name}</Text>
                <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>
                  {item.menu_categories?.name}{' '}
                  <Text style={{ color: colors.textSecondary, fontWeight: '400' }}>• ${item.price ?? 'N/A'}</Text>
                </Text>
                {item.description ? <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={2}>{item.description}</Text> : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity onPress={() => openEditItem(item)} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, padding: 10, borderRadius: 10, zIndex: 10 }}>
                  <View style={{ pointerEvents: 'none' }}><Pencil size={17} color={colors.accent} /></View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDeleteItem(item.id)} style={{ backgroundColor: '#F27D6618', padding: 10, borderRadius: 10, zIndex: 10 }}>
                  <View style={{ pointerEvents: 'none' }}><Trash2 size={17} color="#F27D66" /></View>
                </TouchableOpacity>
              </View>
            </View>
          ))}
          {menuItems.length === 0 && <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 20 }}>No items in this menu.</Text>}
        </ScrollView>
      )}
    </View>
  );
}
