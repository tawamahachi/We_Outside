import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Plus, Pencil, Trash2, X, ChevronLeft } from 'lucide-react-native';
import { useTheme } from '@/context/ThemeContext';

type Restaurant = { id: string; name: string; };
type Category = { id: string; name: string; restaurant_id: string; };
type MenuItem = { id: string; category_id: string; restaurant_id: string; name: string; price: number | null; description: string | null; item_type: string; menu_categories?: Category; };

const showAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${message}`);
  else Alert.alert(title, message);
};

export default function AdminMenus() {
  const { colors } = useTheme();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState<string | null>(null);
  
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [isItemFormOpen, setIsItemFormOpen] = useState(false);
  const [isCatFormOpen, setIsCatFormOpen] = useState(false);
  
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormData, setItemFormData] = useState({ name: '', price: '', description: '', category_id: '', item_type: 'main' });
  const [catName, setCatName] = useState('');

  useEffect(() => { fetchRestaurants(); }, []);
  useEffect(() => { if (selectedRestaurant) fetchMenuData(selectedRestaurant); else { setCategories([]); setMenuItems([]); } }, [selectedRestaurant]);

  async function fetchRestaurants() {
    try {
      setLoading(true);
      const { data, error } = await (supabase as any).from('restaurants').select('id, name').order('name');
      if (error) throw error;
      setRestaurants(data || []);
      if (data && data.length > 0) setSelectedRestaurant(data[0].id);
    } catch (error: any) { showAlert('Error', error.message); } finally { setLoading(false); }
  }

  async function fetchMenuData(restaurantId: string) {
    try {
      setLoading(true);
      const [catsRes, itemsRes] = await Promise.all([
        (supabase as any).from('menu_categories').select('*').eq('restaurant_id', restaurantId).order('name'),
        (supabase as any).from('menu_items').select('*, menu_categories(id, name)').eq('restaurant_id', restaurantId).order('name')
      ]);
      if (catsRes.error) throw catsRes.error;
      if (itemsRes.error) throw itemsRes.error;
      setCategories(catsRes.data || []); setMenuItems((itemsRes.data as MenuItem[]) || []);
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
        { text: 'Delete', style: 'destructive', onPress: () => deleteCat(id) }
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
    if (!selectedRestaurant || !itemFormData.name || !itemFormData.category_id) { showAlert('Error', 'Name and Category are required'); return; }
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
      setIsItemFormOpen(false); setEditingItemId(null); setItemFormData({ name: '', price: '', description: '', category_id: '', item_type: 'main' });
      await fetchMenuData(selectedRestaurant);
    } catch (error: any) { showAlert('Error', error.message); console.error(error); } finally { setLoading(false); }
  }

  async function handleDeleteItem(id: string) {
    const confirmMsg = 'Delete this menu item?';
    if (Platform.OS === 'web') {
      if (!window.confirm(confirmMsg)) return;
      deleteItm(id);
    } else {
      Alert.alert('Delete', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteItm(id) }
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
      description: item.description || '', category_id: item.category_id, item_type: item.item_type || 'main'
    });
    setEditingItemId(item.id); setIsItemFormOpen(true);
  }

  if (isItemFormOpen) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16 }}>
        <View className="flex-row items-center mb-6 mt-2">
          <TouchableOpacity onPress={() => setIsItemFormOpen(false)} className="mr-3 p-2 rounded-full" style={{ backgroundColor: colors.surface, zIndex: 10 }}>
            <View pointerEvents="none"><ChevronLeft size={24} color={colors.textPrimary} /></View>
          </TouchableOpacity>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '700' }}>{editingItemId ? 'Edit Item' : 'Add Menu Item'}</Text>
        </View>

        <View className="space-y-4">
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 8, fontWeight: '600' }}>Category *</Text>
            {categories.length === 0 ? (
              <Text style={{ color: '#ef4444' }}>Create a category in the previous screen first.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
                {categories.map(c => (
                  <TouchableOpacity
                    key={c.id} onPress={() => setItemFormData({ ...itemFormData, category_id: c.id })}
                    style={{ backgroundColor: itemFormData.category_id === c.id ? colors.primary : colors.surface, borderColor: itemFormData.category_id === c.id ? colors.primary : colors.border, borderWidth: 1 }}
                    className="px-5 py-2.5 rounded-full mr-3 shadow-sm"
                  >
                    <Text style={{ color: itemFormData.category_id === c.id ? colors.background : colors.textPrimary, fontWeight: itemFormData.category_id === c.id ? '700' : '500' }}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Dish/Drink Name *</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="e.g. Margherita Pizza" placeholderTextColor={colors.textSemi} value={itemFormData.name} onChangeText={(text) => setItemFormData({ ...itemFormData, name: text })} />
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Price</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="p-4 rounded-xl text-base" placeholder="e.g. 15.00" placeholderTextColor={colors.textSemi} keyboardType="numeric" value={itemFormData.price} onChangeText={(text) => setItemFormData({ ...itemFormData, price: text })} />
          </View>
          <View>
            <Text style={{ color: colors.textSecondary, marginBottom: 4, fontWeight: '600' }}>Description & Ingredients</Text>
            <TextInput style={{ backgroundColor: colors.surface, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1, height: 100, textAlignVertical: 'top' }} className="p-4 rounded-xl text-base" placeholder="Details about the dish..." placeholderTextColor={colors.textSemi} multiline value={itemFormData.description} onChangeText={(text) => setItemFormData({ ...itemFormData, description: text })} />
          </View>
          <TouchableOpacity style={{ backgroundColor: colors.primary, shadowColor: colors.cardShadow, shadowOpacity: 0.1, shadowRadius: 4 }} className="p-4 rounded-xl mt-6 items-center shadow-sm" onPress={handleSaveItem} disabled={loading}>
            {loading ? <ActivityIndicator color={colors.background} /> : <Text style={{ color: colors.background, fontWeight: 'bold', fontSize: 18 }}>Save Item</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View className="px-4 pt-6 pb-2">
        <Text style={{ color: colors.textPrimary, fontSize: 32, fontWeight: '800', marginBottom: 12 }}>Menu Items</Text>
        <Text style={{ color: colors.textSecondary, marginBottom: 8, fontWeight: '600' }}>Select Venue</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
          {restaurants.map(r => (
            <TouchableOpacity
              key={r.id} onPress={() => setSelectedRestaurant(r.id)}
              style={{ backgroundColor: selectedRestaurant === r.id ? colors.textPrimary : colors.surface, borderColor: selectedRestaurant === r.id ? colors.textPrimary : colors.border, borderWidth: 1 }}
              className="px-5 py-2 rounded-full mr-3 shadow-sm"
            >
              <Text style={{ color: selectedRestaurant === r.id ? colors.background : colors.textPrimary, fontWeight: selectedRestaurant === r.id ? '700' : '600' }}>{r.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && !isItemFormOpen ? <ActivityIndicator size="large" color={colors.primary} className="mt-10" /> : !selectedRestaurant ? <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 40 }}>Select a venue to manage its menu.</Text> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
          <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="p-5 rounded-2xl mb-6 shadow-sm">
            <View className="flex-row justify-between items-center mb-4">
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Categories</Text>
              <TouchableOpacity onPress={() => setIsCatFormOpen(!isCatFormOpen)} style={{ backgroundColor: colors.primary + '20', zIndex: 10 }} className="p-2 rounded-full">
                <View pointerEvents="none"><Plus size={20} color={colors.primary} /></View>
              </TouchableOpacity>
            </View>
            {isCatFormOpen && (
              <View className="flex-row mb-4">
                <TextInput style={{ backgroundColor: colors.background, color: colors.textPrimary, borderColor: colors.border, borderWidth: 1 }} className="flex-1 p-3 rounded-l-xl text-base" placeholder="New Category Name" placeholderTextColor={colors.textSemi} value={catName} onChangeText={setCatName} />
                <TouchableOpacity onPress={handleAddCategory} style={{ backgroundColor: colors.primary, zIndex: 10 }} className="px-5 justify-center items-center rounded-r-xl">
                  <Text style={{ color: colors.background, fontWeight: '700' }}>Add</Text>
                </TouchableOpacity>
              </View>
            )}
            <View className="flex-row flex-wrap gap-2">
              {categories.map(c => (
                <View key={c.id} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }} className="flex-row items-center rounded-full px-3 py-1.5">
                  <Text style={{ color: colors.textPrimary, fontWeight: '600' }} className="mr-2">{c.name}</Text>
                  <TouchableOpacity onPress={() => handleDeleteCategory(c.id)} style={{ zIndex: 10 }}>
                    <View pointerEvents="none"><X size={16} color="#ef4444" /></View>
                  </TouchableOpacity>
                </View>
              ))}
              {categories.length === 0 && <Text style={{ color: colors.textSecondary }}>No categories yet.</Text>}
            </View>
          </View>

          <View className="mb-4">
            <View className="flex-row justify-between items-center mb-4">
              <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Items ({menuItems.length})</Text>
              <TouchableOpacity 
                style={{ backgroundColor: colors.primary, zIndex: 10 }} className="flex-row items-center px-4 py-2 rounded-full shadow-sm"
                onPress={() => { setEditingItemId(null); setItemFormData({ name: '', price: '', description: '', category_id: categories[0]?.id || '', item_type: 'main' }); setIsItemFormOpen(true); }}
              >
                <View pointerEvents="none"><Plus size={16} color={colors.background} className="mr-1" /></View>
                <Text style={{ color: colors.background, fontSize: 14, fontWeight: '700' }}>New Item</Text>
              </TouchableOpacity>
            </View>
            {menuItems.map(item => (
              <View key={item.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="p-5 rounded-2xl mb-3 flex-row justify-between items-center shadow-sm">
                <View className="flex-1 pr-4">
                  <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '700', marginBottom: 2 }}>{item.name}</Text>
                  <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 15 }} className="mb-1">{item.menu_categories?.name} <Text style={{ color: colors.textSecondary, fontWeight: '400' }}>• ${item.price ?? 'N/A'}</Text></Text>
                  {item.description && <Text style={{ color: colors.textSecondary, fontSize: 13 }} numberOfLines={2}>{item.description}</Text>}
                </View>
                <View className="flex-row gap-2">
                  <TouchableOpacity onPress={() => openEditItem(item)} style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1, zIndex: 10 }} className="p-2.5 rounded-xl">
                    <View pointerEvents="none"><Pencil size={18} color={colors.primary} /></View>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeleteItem(item.id)} style={{ backgroundColor: '#ef444420', zIndex: 10 }} className="p-2.5 rounded-xl">
                    <View pointerEvents="none"><Trash2 size={18} color="#ef4444" /></View>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {menuItems.length === 0 && <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: 20 }}>No items in this menu.</Text>}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
