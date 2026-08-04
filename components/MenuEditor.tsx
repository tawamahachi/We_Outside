import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  Alert, ActivityIndicator, Platform,
} from 'react-native';
import { Plus, Pencil, Trash2, X, ChevronLeft } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAdminTheme } from '@/components/admin/ui';

/**
 * Single-venue menu CRUD: categories + items.
 *
 * The one implementation, shared by the venue-owner portal (app/venue/[id].tsx)
 * and available to the admin portal, whose per-venue editor lives in the MENU
 * section of app/admin/restaurant/[id].tsx. Both callers hit the same policies —
 * "Admins manage menu categories/items", widened in 20260804020000 to
 * `is_app_admin() OR owns_venue(restaurant_id)` — so this component needs no
 * notion of who the caller is. RLS decides; a non-owner's write just fails.
 */

type Category = { id: string; name: string; restaurant_id: string };
type MenuItem = {
  id: string; category_id: string; restaurant_id: string;
  name: string; price: number | null; description: string | null;
  item_type: string; menu_categories?: Category;
};

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

const EMPTY_ITEM = { name: '', price: '', description: '', category_id: '', item_type: 'main' };

export function MenuEditor({ restaurantId }: { restaurantId: string }) {
  const { colors } = useAdminTheme();
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isItemFormOpen, setIsItemFormOpen] = useState(false);
  const [isCatFormOpen, setIsCatFormOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormData, setItemFormData] = useState(EMPTY_ITEM);
  const [catName, setCatName] = useState('');

  const fetchMenuData = useCallback(async () => {
    if (!restaurantId) { setCategories([]); setMenuItems([]); setLoading(false); return; }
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
  }, [restaurantId]);

  useEffect(() => { fetchMenuData(); }, [fetchMenuData]);

  async function handleAddCategory() {
    if (!catName.trim() || !restaurantId) return;
    try {
      setLoading(true);
      const { error } = await (supabase as any).from('menu_categories').insert([{ restaurant_id: restaurantId, name: catName.trim() }] as any);
      if (error) throw error;
      setCatName(''); setIsCatFormOpen(false); await fetchMenuData();
    } catch (error: any) { showAlert('Error', error.message); setLoading(false); }
  }

  function handleDeleteCategory(id: string) {
    const confirmMsg = 'Deleting a category deletes all its items. Proceed?';
    if (Platform.OS === 'web') {
      if (window.confirm(confirmMsg)) deleteCat(id);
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
      await fetchMenuData();
    } catch (error: any) { showAlert('Error', error.message); setLoading(false); }
  }

  async function handleSaveItem() {
    if (!restaurantId || !itemFormData.name || !itemFormData.category_id) {
      showAlert('Error', 'Name and Category are required'); return;
    }
    const payload = {
      restaurant_id: restaurantId, category_id: itemFormData.category_id,
      name: itemFormData.name, price: itemFormData.price ? parseFloat(itemFormData.price) : null,
      description: itemFormData.description || null, item_type: itemFormData.item_type,
    };
    try {
      setLoading(true);
      const { error } = editingItemId
        ? await (supabase as any).from('menu_items').update(payload as any).eq('id', editingItemId)
        : await (supabase as any).from('menu_items').insert([payload] as any);
      if (error) throw error;
      setIsItemFormOpen(false); setEditingItemId(null); setItemFormData(EMPTY_ITEM);
      await fetchMenuData();
    } catch (error: any) { showAlert('Error', error.message); setLoading(false); }
  }

  function handleDeleteItem(id: string) {
    const confirmMsg = 'Delete this menu item?';
    if (Platform.OS === 'web') {
      if (window.confirm(confirmMsg)) deleteItm(id);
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
      await fetchMenuData();
    } catch (error: any) { showAlert('Error', error.message); setLoading(false); }
  }

  function openEditItem(item: MenuItem) {
    setItemFormData({
      name: item.name, price: item.price !== null ? item.price.toString() : '',
      description: item.description || '', category_id: item.category_id, item_type: item.item_type || 'main',
    });
    setEditingItemId(item.id); setIsItemFormOpen(true);
  }

  // ── Item form ─────────────────────────────────────────────────────────────
  if (isItemFormOpen) {
    return (
      <View style={{ paddingBottom: 24 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24 }}>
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
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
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
      </View>
    );
  }

  if (loading) return <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: 40 }} />;

  // ── Categories + items ────────────────────────────────────────────────────
  return (
    <View>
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

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Items ({menuItems.length})</Text>
        <TouchableOpacity
          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.accent, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, zIndex: 10 }}
          onPress={() => { setEditingItemId(null); setItemFormData({ ...EMPTY_ITEM, category_id: categories[0]?.id || '' }); setIsItemFormOpen(true); }}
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
    </View>
  );
}
