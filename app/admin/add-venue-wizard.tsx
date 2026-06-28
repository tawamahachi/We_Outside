import { useState, useEffect, useRef } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  Modal, ActivityIndicator, Alert, Platform, KeyboardAvoidingView,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';
import { VIBE_CATEGORIES, VIBES_BY_CATEGORY } from '@/lib/vibes';
import { CUISINE_COUNTRY, ACTIVITY_REGEXES } from '@/lib/venue-tags';
import { X, Download, Upload, Trash2 } from 'lucide-react-native';

// ─── Constants ────────────────────────────────────────────────────────────────

const CUISINE_KEYS = Object.keys(CUISINE_COUNTRY);
const ACTIVITY_KEYS = Object.keys(ACTIVITY_REGEXES);

const CATEGORY_GROUPS: { label: string; items: { key: string; label: string }[] }[] = [
  {
    label: 'Dining',
    items: [
      { key: 'Restaurant', label: 'Restaurant' },
      { key: 'Fine Dining', label: 'Fine Dining' },
      { key: 'Family Restaurant', label: 'Family' },
      { key: 'Grill / Steakhouse', label: 'Grill / Steakhouse' },
      { key: 'Fast Food', label: 'Fast Food' },
      { key: 'Café / Coffee Shop', label: 'Café / Coffee' },
      { key: 'Takeaway', label: 'Takeaway' },
    ],
  },
  {
    label: 'Drinks & Nightlife',
    items: [
      { key: 'Bar / Pub', label: 'Bar / Pub' },
      { key: 'Lounge', label: 'Lounge' },
      { key: 'Rooftop Bar', label: 'Rooftop Bar' },
      { key: 'Nightclub', label: 'Nightclub' },
    ],
  },
  {
    label: 'Activities',
    items: [
      { key: 'Cinema / Movie Theatre', label: 'Cinema' },
      { key: 'Bowling Alley', label: 'Bowling' },
      { key: 'Park / Gardens', label: 'Park / Gardens' },
      { key: 'Entertainment Venue', label: 'Entertainment' },
      { key: 'Hotel Restaurant', label: 'Hotel' },
    ],
  },
];

const ITEM_TYPES = ['starter', 'main', 'dessert', 'drink', 'side'] as const;
type ItemType = typeof ITEM_TYPES[number];

const STEP_LABELS = ['BASICS', 'TAGS', 'BRANCH', 'MENU'] as const;

const CSV_HEADERS = 'section,item_name,item_description,item_price';
const CSV_EXAMPLE =
  'Mains,Grilled Chicken,Herb-marinated chicken breast,12.50\n' +
  'Drinks,Sparkling Water,500ml bottle,2.00\n' +
  'Starters,Spring Rolls,Crispy veggie spring rolls,6.00';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const toSlug = (t: string) =>
  t.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

const titleCase = (s: string) =>
  s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

const toggle = (arr: string[], k: string): string[] =>
  arr.includes(k) ? arr.filter(x => x !== k) : [...arr, k];

const showAlert = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${msg}`);
  else Alert.alert(title, msg);
};

// ─── Types ────────────────────────────────────────────────────────────────────

type WizardCsvRow = {
  section: string;
  item_name: string;
  item_description: string;
  item_price: string;
};

type ManualItem = {
  section: string;
  name: string;
  description: string;
  price: number | null;
  item_type: ItemType;
};

// ─── CSV helpers ──────────────────────────────────────────────────────────────

function parseWizardCsv(text: string): WizardCsvRow[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rows: WizardCsvRow[] = [];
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
      section: cols[0]?.trim() ?? '',
      item_name: cols[1]?.trim() ?? '',
      item_description: cols[2]?.trim() ?? '',
      item_price: cols[3]?.trim() ?? '',
    });
  }
  return rows;
}

async function downloadWizardTemplate() {
  const content = `${CSV_HEADERS}\n${CSV_EXAMPLE}\n`;
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'menu_template.csv'; a.click();
    URL.revokeObjectURL(url);
  } else {
    const path = FileSystem.cacheDirectory + 'menu_template.csv';
    await FileSystem.writeAsStringAsync(path, content, { encoding: FileSystem.EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: 'text/csv' });
    else showAlert('Saved', 'Template saved to app cache.');
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function FieldLabel({ children, colors }: { children: string; colors: any }) {
  return (
    <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>
      {children}
    </Text>
  );
}

function ChipGroup({
  options, selected, onToggle, colors,
}: {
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
          <TouchableOpacity
            key={opt.key}
            onPress={() => onToggle(opt.key)}
            style={{
              backgroundColor: on ? colors.accent : colors.surface,
              borderColor: on ? colors.accent : colors.border,
              borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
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

function SingleChipGroup({
  groups, selected, onSelect, colors,
}: {
  groups: typeof CATEGORY_GROUPS;
  selected: string;
  onSelect: (k: string) => void;
  colors: any;
}) {
  return (
    <>
      {groups.map(group => (
        <View key={group.label} style={{ marginBottom: 14 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8, letterSpacing: 0.5 }}>
            {group.label.toUpperCase()}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {group.items.map(item => {
              const on = selected === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => onSelect(on ? '' : item.key)}
                  style={{
                    backgroundColor: on ? colors.accent : colors.surface,
                    borderColor: on ? colors.accent : colors.border,
                    borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
                  }}
                >
                  <Text style={{ color: on ? colors.background : colors.textPrimary, fontWeight: on ? '700' : '500', fontSize: 13 }}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}

function StepIndicator({ step, colors }: { step: number; colors: any }) {
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
        {STEP_LABELS.map((label, idx) => {
          const n = idx + 1;
          const isActive = step === n;
          const isDone = step > n;
          return (
            <View key={label} style={{ alignItems: 'center', flex: 1 }}>
              <View style={{
                width: 28, height: 28, borderRadius: 14,
                backgroundColor: isActive ? colors.accent : isDone ? colors.accent + '33' : colors.background,
                borderWidth: 1,
                borderColor: isActive || isDone ? colors.accent : colors.border,
                alignItems: 'center', justifyContent: 'center', marginBottom: 4,
              }}>
                <Text style={{
                  color: isActive ? colors.background : isDone ? colors.accent : colors.textSecondary,
                  fontSize: 12, fontWeight: '800',
                }}>{n}</Text>
              </View>
              <Text style={{
                color: isActive ? colors.textPrimary : colors.textSecondary,
                fontSize: 9, fontWeight: isActive ? '700' : '500', letterSpacing: 0.5,
              }}>{label}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ height: 3, backgroundColor: colors.border, borderRadius: 999 }}>
        <View style={{ height: 3, width: `${((step - 1) / 3) * 100}%` as any, backgroundColor: colors.accent, borderRadius: 999 }} />
      </View>
    </View>
  );
}

// ─── Step content components ──────────────────────────────────────────────────

function Step1Basics({ name, setName, slug, setSlug, description, setDescription, priceRange, setPriceRange, colors }: any) {
  const fieldStyle = {
    backgroundColor: colors.surface, color: colors.textPrimary,
    borderColor: colors.border, borderWidth: 1, borderRadius: 12,
    padding: 14, fontSize: 15, marginBottom: 14,
  };
  return (
    <View>
      <FieldLabel colors={colors}>Name *</FieldLabel>
      <TextInput
        style={fieldStyle}
        placeholder="e.g. The Fat Cat"
        placeholderTextColor={colors.textSecondary}
        value={name}
        onChangeText={t => { setName(t); setSlug(toSlug(t)); }}
      />
      <FieldLabel colors={colors}>Slug *</FieldLabel>
      <Text style={{ color: colors.textSecondary, fontSize: 11, marginBottom: 6 }}>
        Auto-generated — edit only if needed
      </Text>
      <TextInput
        style={{ ...fieldStyle, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }}
        placeholder="e.g. the-fat-cat"
        placeholderTextColor={colors.textSecondary}
        autoCapitalize="none"
        value={slug}
        onChangeText={setSlug}
      />
      <FieldLabel colors={colors}>Description</FieldLabel>
      <TextInput
        style={{ ...fieldStyle, height: 80, textAlignVertical: 'top' }}
        placeholder="Brief description of the venue"
        placeholderTextColor={colors.textSecondary}
        multiline
        value={description}
        onChangeText={setDescription}
      />
      <FieldLabel colors={colors}>Price Range</FieldLabel>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        {['$', '$$', '$$$', '$$$$'].map(p => (
          <TouchableOpacity
            key={p}
            onPress={() => setPriceRange(priceRange === p ? '' : p)}
            style={{
              flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10,
              backgroundColor: priceRange === p ? colors.accent : colors.surface,
              borderColor: priceRange === p ? colors.accent : colors.border, borderWidth: 1,
            }}
          >
            <Text style={{ color: priceRange === p ? colors.background : colors.textPrimary, fontWeight: '700', fontSize: 14 }}>{p}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function Step2Tags({ cuisines, setCuisines, vibes, setVibes, activities, setActivities, colors }: any) {
  return (
    <View>
      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 4 }}>Cuisines</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 12 }}>Select all that apply</Text>
      <ChipGroup
        options={CUISINE_KEYS.map(k => ({ key: k, label: titleCase(k) }))}
        selected={cuisines}
        onToggle={k => setCuisines(toggle(cuisines, k))}
        colors={colors}
      />

      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 20 }} />

      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 4 }}>Vibes</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 12 }}>The mood and setting</Text>
      {VIBE_CATEGORIES.map(cat => (
        <View key={cat.key} style={{ marginBottom: 16 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8, letterSpacing: 0.5 }}>
            {cat.label.toUpperCase()} · {cat.blurb}
          </Text>
          <ChipGroup
            options={(VIBES_BY_CATEGORY[cat.key] || []).map((v: any) => ({ key: v.key, label: v.label }))}
            selected={vibes}
            onToggle={k => setVibes(toggle(vibes, k))}
            colors={colors}
          />
        </View>
      ))}

      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 20 }} />

      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 4 }}>Activities</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 12 }}>Things to do at this venue</Text>
      <ChipGroup
        options={ACTIVITY_KEYS.map(k => ({ key: k, label: titleCase(k) }))}
        selected={activities}
        onToggle={k => setActivities(toggle(activities, k))}
        colors={colors}
      />
    </View>
  );
}

function Step3Branch({
  branchTitle, setBranchTitle,
  branchAddress, setBranchAddress,
  branchLat, setBranchLat,
  branchLng, setBranchLng,
  branchCategory, setBranchCategory,
  branchPhone, setBranchPhone,
  branchWebsite, setBranchWebsite,
  branchStatus, setBranchStatus,
  colors,
}: any) {
  const fieldStyle = {
    backgroundColor: colors.surface, color: colors.textPrimary,
    borderColor: colors.border, borderWidth: 1, borderRadius: 12,
    padding: 14, fontSize: 15, marginBottom: 14,
  };
  return (
    <View>
      <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 16, lineHeight: 20 }}>
        Add the first physical branch. You can add more from the venue detail page.
      </Text>

      <FieldLabel colors={colors}>Branch Title</FieldLabel>
      <TextInput
        style={fieldStyle}
        placeholder="e.g. Main Branch / Borrowdale Rd"
        placeholderTextColor={colors.textSecondary}
        value={branchTitle}
        onChangeText={setBranchTitle}
      />

      <FieldLabel colors={colors}>Address</FieldLabel>
      <TextInput
        style={fieldStyle}
        placeholder="Full street address"
        placeholderTextColor={colors.textSecondary}
        value={branchAddress}
        onChangeText={setBranchAddress}
      />

      <FieldLabel colors={colors}>Coordinates (optional)</FieldLabel>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
        <TextInput
          style={{ ...fieldStyle, flex: 1, marginBottom: 0 }}
          placeholder="Latitude e.g. -17.82"
          placeholderTextColor={colors.textSecondary}
          keyboardType="numeric"
          value={branchLat}
          onChangeText={setBranchLat}
        />
        <TextInput
          style={{ ...fieldStyle, flex: 1, marginBottom: 0 }}
          placeholder="Longitude e.g. 31.05"
          placeholderTextColor={colors.textSecondary}
          keyboardType="numeric"
          value={branchLng}
          onChangeText={setBranchLng}
        />
      </View>

      <FieldLabel colors={colors}>Category</FieldLabel>
      <View style={{ marginBottom: 14 }}>
        <SingleChipGroup groups={CATEGORY_GROUPS} selected={branchCategory} onSelect={setBranchCategory} colors={colors} />
      </View>

      <FieldLabel colors={colors}>Phone</FieldLabel>
      <TextInput
        style={fieldStyle}
        placeholder="+263 77 000 0000"
        placeholderTextColor={colors.textSecondary}
        keyboardType="phone-pad"
        value={branchPhone}
        onChangeText={setBranchPhone}
      />

      <FieldLabel colors={colors}>Website</FieldLabel>
      <TextInput
        style={fieldStyle}
        placeholder="https://example.com"
        placeholderTextColor={colors.textSecondary}
        keyboardType="url"
        autoCapitalize="none"
        value={branchWebsite}
        onChangeText={setBranchWebsite}
      />

      <FieldLabel colors={colors}>Status</FieldLabel>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 8 }}>
        {(['Open', 'Temporarily closed'] as const).map(s => (
          <TouchableOpacity
            key={s}
            onPress={() => setBranchStatus(s)}
            style={{
              flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10,
              backgroundColor: branchStatus === s ? (s === 'Open' ? '#22c55e' : '#ef4444') : colors.surface,
              borderColor: branchStatus === s ? (s === 'Open' ? '#22c55e' : '#ef4444') : colors.border,
              borderWidth: 1,
            }}
          >
            <Text style={{ color: branchStatus === s ? '#fff' : colors.textPrimary, fontWeight: '700', fontSize: 13 }}>
              {s === 'Open' ? 'Open' : 'Closed'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function Step4Menu({
  menuMode, setMenuMode,
  csvRows, setCsvRows, csvFileName, setCsvFileName,
  manualItems, setManualItems,
  webFileRef,
  colors,
}: any) {
  const [section, setSection] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemType, setItemType] = useState<ItemType>('main');

  function addManualItem() {
    if (!itemName.trim() || !section.trim()) {
      showAlert('Required', 'Section and item name are required');
      return;
    }
    const price = parseFloat(itemPrice);
    setManualItems([...manualItems, {
      section: section.trim(),
      name: itemName.trim(),
      description: itemDesc.trim(),
      price: isNaN(price) ? null : price,
      item_type: itemType,
    }]);
    setItemName(''); setItemPrice(''); setItemDesc('');
  }

  function removeManualItem(idx: number) {
    setManualItems(manualItems.filter((_: any, i: number) => i !== idx));
  }

  async function pickCsv() {
    if (Platform.OS === 'web') {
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
        setCsvRows(parseWizardCsv(text));
        setCsvFileName(file.name);
      };
      webFileRef.current.click();
    } else {
      const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/plain'] });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const text = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
      setCsvRows(parseWizardCsv(text));
      setCsvFileName(asset.name);
    }
  }

  const fieldStyle = {
    backgroundColor: colors.surface, color: colors.textPrimary,
    borderColor: colors.border, borderWidth: 1, borderRadius: 12,
    padding: 14, fontSize: 15, marginBottom: 10,
  };

  // Group manual items by section for display
  const grouped: Record<string, ManualItem[]> = {};
  for (const item of manualItems) {
    if (!grouped[item.section]) grouped[item.section] = [];
    grouped[item.section].push(item);
  }

  return (
    <View>
      {/* Mode toggle */}
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 20 }}>
        {(['csv', 'manual'] as const).map(mode => (
          <TouchableOpacity
            key={mode}
            onPress={() => setMenuMode(mode)}
            style={{
              flex: 1, paddingVertical: 12, alignItems: 'center',
              borderBottomWidth: 2,
              borderBottomColor: menuMode === mode ? colors.accent : 'transparent',
            }}
          >
            <Text style={{ color: menuMode === mode ? colors.accent : colors.textSecondary, fontWeight: '700', fontSize: 13 }}>
              {mode === 'csv' ? 'CSV Import' : 'Manual Entry'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {menuMode === 'csv' ? (
        <View>
          <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 16, lineHeight: 20 }}>
            Upload a CSV with columns: <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>section, item_name, item_description, item_price</Text>
          </Text>

          {/* Download template */}
          <TouchableOpacity
            onPress={downloadWizardTemplate}
            style={{
              flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
              borderWidth: 1, borderColor: colors.border, borderRadius: 12,
              paddingVertical: 12, paddingHorizontal: 20, marginBottom: 14,
              backgroundColor: colors.surface, gap: 8,
            }}
          >
            <Download size={16} color={colors.textSecondary} />
            <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 13 }}>Download Template</Text>
          </TouchableOpacity>

          {/* File picker */}
          <TouchableOpacity
            onPress={pickCsv}
            style={{
              borderWidth: 2, borderColor: colors.border, borderStyle: 'dashed',
              borderRadius: 12, paddingVertical: 28, alignItems: 'center',
              marginBottom: 14, backgroundColor: colors.surface, gap: 8,
            }}
          >
            <Upload size={22} color={colors.textSecondary} />
            <Text style={{ color: colors.textSecondary, fontWeight: '600', fontSize: 13 }}>
              {csvFileName ? csvFileName : 'Tap to select CSV file'}
            </Text>
            {csvRows.length > 0 && (
              <Text style={{ color: '#22c55e', fontWeight: '700', fontSize: 12 }}>
                ✓ {csvRows.length} row{csvRows.length !== 1 ? 's' : ''} parsed
              </Text>
            )}
          </TouchableOpacity>

          {/* Preview */}
          {csvRows.length > 0 && (
            <View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '700' }}>PREVIEW (first 5 rows)</Text>
                <TouchableOpacity onPress={() => { setCsvRows([]); setCsvFileName(''); }}>
                  <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: '700' }}>Clear</Text>
                </TouchableOpacity>
              </View>
              {csvRows.slice(0, 5).map((row: WizardCsvRow, i: number) => (
                <View key={i} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 6 }}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '600', fontSize: 13 }}>{row.item_name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
                    {row.section}{row.item_price ? ` · $${row.item_price}` : ''}
                  </Text>
                </View>
              ))}
              {csvRows.length > 5 && (
                <Text style={{ color: colors.textSecondary, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
                  +{csvRows.length - 5} more rows
                </Text>
              )}
            </View>
          )}
        </View>
      ) : (
        <View>
          <FieldLabel colors={colors}>Section *</FieldLabel>
          <TextInput style={fieldStyle} placeholder="e.g. Mains" placeholderTextColor={colors.textSecondary} value={section} onChangeText={setSection} />

          <FieldLabel colors={colors}>Item Name *</FieldLabel>
          <TextInput style={fieldStyle} placeholder="e.g. Grilled Chicken" placeholderTextColor={colors.textSecondary} value={itemName} onChangeText={setItemName} />

          <FieldLabel colors={colors}>Price (optional)</FieldLabel>
          <TextInput style={fieldStyle} placeholder="12.50" placeholderTextColor={colors.textSecondary} keyboardType="numeric" value={itemPrice} onChangeText={setItemPrice} />

          <FieldLabel colors={colors}>Description (optional)</FieldLabel>
          <TextInput style={{ ...fieldStyle, height: 70, textAlignVertical: 'top' }} placeholder="Ingredients or description" placeholderTextColor={colors.textSecondary} multiline value={itemDesc} onChangeText={setItemDesc} />

          <FieldLabel colors={colors}>Type</FieldLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {ITEM_TYPES.map(t => (
              <TouchableOpacity
                key={t}
                onPress={() => setItemType(t)}
                style={{
                  backgroundColor: itemType === t ? colors.accent : colors.surface,
                  borderColor: itemType === t ? colors.accent : colors.border,
                  borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
                }}
              >
                <Text style={{ color: itemType === t ? colors.background : colors.textPrimary, fontWeight: itemType === t ? '700' : '500', fontSize: 13 }}>
                  {titleCase(t)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            onPress={addManualItem}
            style={{ backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginBottom: 20 }}
          >
            <Text style={{ color: colors.background, fontWeight: '800', fontSize: 14 }}>+ Add Item</Text>
          </TouchableOpacity>

          {/* Current items grouped by section */}
          {Object.keys(grouped).length > 0 && (
            <View>
              <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 10 }}>
                ADDED ITEMS ({manualItems.length})
              </Text>
              {Object.entries(grouped).map(([sectionName, items]) => (
                <View key={sectionName} style={{ marginBottom: 12 }}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 13, marginBottom: 6 }}>{sectionName}</Text>
                  {items.map((item: ManualItem, idx: number) => {
                    const globalIdx = manualItems.indexOf(item);
                    return (
                      <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 6 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.textPrimary, fontWeight: '600', fontSize: 13 }}>{item.name}</Text>
                          {item.price !== null && (
                            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>${item.price.toFixed(2)}</Text>
                          )}
                        </View>
                        <TouchableOpacity onPress={() => removeManualItem(globalIdx)} style={{ padding: 4 }}>
                          <Trash2 size={14} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// Main wizard component
// ═══════════════════════════════════════════════════════════════════════════════

interface AddVenueWizardProps {
  visible: boolean;
  onClose: () => void;
  onComplete: (newRestaurantId: string) => void;
}

// Required by expo-router (file is in app/); actual usage is via named export below.
export default function AddVenueWizardRoute() { return null; }

export function AddVenueWizard({ visible, onClose, onComplete }: AddVenueWizardProps) {
  const { colors } = useTheme();
  const webFileRef = useRef<HTMLInputElement | null>(null);

  // Navigation
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);

  // Step 1
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [priceRange, setPriceRange] = useState('');

  // Step 2
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [vibes, setVibes] = useState<string[]>([]);
  const [activities, setActivities] = useState<string[]>([]);

  // Step 3
  const [branchTitle, setBranchTitle] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchLat, setBranchLat] = useState('');
  const [branchLng, setBranchLng] = useState('');
  const [branchCategory, setBranchCategory] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchWebsite, setBranchWebsite] = useState('');
  const [branchStatus, setBranchStatus] = useState<'Open' | 'Temporarily closed'>('Open');

  // Step 4
  const [menuMode, setMenuMode] = useState<'csv' | 'manual'>('csv');
  const [csvRows, setCsvRows] = useState<WizardCsvRow[]>([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [manualItems, setManualItems] = useState<ManualItem[]>([]);

  // Reset all state when wizard re-opens
  useEffect(() => {
    if (visible) {
      setStep(1);
      setSubmitting(false);
      setName(''); setSlug(''); setDescription(''); setPriceRange('');
      setCuisines([]); setVibes([]); setActivities([]);
      setBranchTitle(''); setBranchAddress('');
      setBranchLat(''); setBranchLng('');
      setBranchCategory(''); setBranchPhone(''); setBranchWebsite('');
      setBranchStatus('Open');
      setMenuMode('csv');
      setCsvRows([]); setCsvFileName('');
      setManualItems([]);
    }
  }, [visible]);

  // ── Validation & navigation ─────────────────────────────────────────────────

  function handleNext1() {
    if (!name.trim()) { showAlert('Validation Error', 'Venue name is required'); return; }
    if (!slug.trim()) { showAlert('Validation Error', 'Slug is required'); return; }
    if (!/^[a-z0-9-]+$/.test(slug.trim())) { showAlert('Validation Error', 'Slug can only contain lowercase letters, numbers, and hyphens'); return; }
    setStep(2);
  }

  // ── Submit ──────────────────────────────────────────────────────────────────

  async function handleSubmit(skipMenu = false) {
    if (submitting) return;
    setSubmitting(true);
    try {
      // 1. Insert restaurant
      const { data: restData, error: restErr } = await (supabase as any)
        .from('restaurants')
        .insert([{
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim() || null,
          price_range: priceRange || null,
          cuisines,
          vibes,
          activities,
          is_active: true,
        }])
        .select('id')
        .single();
      if (restErr) throw restErr;
      if (!restData?.id) throw new Error('No restaurant ID returned after insert');
      const restaurantId: string = restData.id;

      // 2. Insert branch if any data was provided
      const hasBranch = branchTitle.trim() || branchAddress.trim();
      if (hasBranch) {
        const lat = parseFloat(branchLat);
        const lng = parseFloat(branchLng);
        const { error: locErr } = await (supabase as any).from('locations').insert([{
          restaurant_id: restaurantId,
          title: branchTitle.trim() || null,
          address: branchAddress.trim() || null,
          latitude: isNaN(lat) ? null : lat,
          longitude: isNaN(lng) ? null : lng,
          category: branchCategory || null,
          phone: branchPhone.trim() || null,
          website: branchWebsite.trim() || null,
          status: branchStatus,
          is_active: true,
        }] as any);
        if (locErr) throw locErr;
      }

      // 3. Insert menu items (unless skipped)
      if (!skipMenu) {
        const items: { section: string; name: string; description: string; price: number | null; item_type: string }[] =
          menuMode === 'csv'
            ? csvRows.map(r => ({
                section: r.section,
                name: r.item_name,
                description: r.item_description,
                price: parseFloat(r.item_price) || null,
                item_type: 'main',
              }))
            : manualItems;

        const categoryCache: Record<string, string> = {};
        for (const item of items) {
          if (!item.section || !item.name) continue;
          const catKey = item.section.toLowerCase();
          if (!categoryCache[catKey]) {
            const { data: upsertedCat, error: catErr } = await (supabase as any)
              .from('menu_categories')
              .upsert(
                [{ restaurant_id: restaurantId, name: item.section }],
                { onConflict: 'restaurant_id,name', ignoreDuplicates: true },
              )
              .select('id')
              .single();
            if (catErr || !upsertedCat) {
              const { data: fallback } = await (supabase as any)
                .from('menu_categories').select('id')
                .eq('restaurant_id', restaurantId).ilike('name', item.section).maybeSingle();
              if (fallback) categoryCache[catKey] = fallback.id;
              else throw new Error(`Failed to create category: ${item.section}`);
            } else {
              categoryCache[catKey] = upsertedCat.id;
            }
          }
          const { error: itemErr } = await (supabase as any).from('menu_items').insert([{
            restaurant_id: restaurantId,
            category_id: categoryCache[catKey],
            name: item.name,
            description: item.description || null,
            price: item.price,
            item_type: item.item_type || 'main',
          }] as any);
          if (itemErr) throw itemErr;
        }
      }

      onComplete(restaurantId);
    } catch (e: any) {
      showAlert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.background }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={{
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
          paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 56 : 20, paddingBottom: 14,
          backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
        }}>
          <Text style={{ color: colors.textPrimary, fontSize: 20, fontWeight: '800' }}>Add New Venue</Text>
          <TouchableOpacity onPress={onClose} disabled={submitting} style={{ padding: 4 }}>
            <X size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Step indicator */}
        <StepIndicator step={step} colors={colors} />

        {/* Scrollable content */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 20, paddingBottom: 8 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center' }}>
            {step === 1 && (
              <Step1Basics
                name={name} setName={setName}
                slug={slug} setSlug={setSlug}
                description={description} setDescription={setDescription}
                priceRange={priceRange} setPriceRange={setPriceRange}
                colors={colors}
              />
            )}
            {step === 2 && (
              <Step2Tags
                cuisines={cuisines} setCuisines={setCuisines}
                vibes={vibes} setVibes={setVibes}
                activities={activities} setActivities={setActivities}
                colors={colors}
              />
            )}
            {step === 3 && (
              <Step3Branch
                branchTitle={branchTitle} setBranchTitle={setBranchTitle}
                branchAddress={branchAddress} setBranchAddress={setBranchAddress}
                branchLat={branchLat} setBranchLat={setBranchLat}
                branchLng={branchLng} setBranchLng={setBranchLng}
                branchCategory={branchCategory} setBranchCategory={setBranchCategory}
                branchPhone={branchPhone} setBranchPhone={setBranchPhone}
                branchWebsite={branchWebsite} setBranchWebsite={setBranchWebsite}
                branchStatus={branchStatus} setBranchStatus={setBranchStatus}
                colors={colors}
              />
            )}
            {step === 4 && (
              <Step4Menu
                menuMode={menuMode} setMenuMode={setMenuMode}
                csvRows={csvRows} setCsvRows={setCsvRows}
                csvFileName={csvFileName} setCsvFileName={setCsvFileName}
                manualItems={manualItems} setManualItems={setManualItems}
                webFileRef={webFileRef}
                colors={colors}
              />
            )}
          </View>
        </ScrollView>

        {/* Footer navigation */}
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 32 : 20, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: 'row', gap: 10, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
            {/* Left: Cancel / Back */}
            <TouchableOpacity
              disabled={submitting}
              onPress={step === 1 ? onClose : () => setStep((step - 1) as any)}
              style={{
                flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center',
                backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
              }}
            >
              <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
                {step === 1 ? 'Cancel' : 'Back'}
              </Text>
            </TouchableOpacity>

            {/* Step 1: Next only */}
            {step === 1 && (
              <TouchableOpacity
                onPress={handleNext1}
                style={{ flex: 2, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: colors.accent }}
              >
                <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Next →</Text>
              </TouchableOpacity>
            )}

            {/* Steps 2 & 3: Skip + Next */}
            {(step === 2 || step === 3) && (
              <>
                <TouchableOpacity
                  onPress={() => setStep((step + 1) as any)}
                  style={{
                    flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center',
                    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
                  }}
                >
                  <Text style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 14 }}>Skip</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setStep((step + 1) as any)}
                  style={{ flex: 2, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: colors.accent }}
                >
                  <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Next →</Text>
                </TouchableOpacity>
              </>
            )}

            {/* Step 4: Add Later + Create Venue */}
            {step === 4 && (
              <>
                <TouchableOpacity
                  disabled={submitting}
                  onPress={() => handleSubmit(true)}
                  style={{
                    flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center',
                    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
                  }}
                >
                  <Text style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 13 }}>Add Later</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={submitting}
                  onPress={() => handleSubmit(false)}
                  style={{ flex: 2, paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: colors.accent }}
                >
                  {submitting
                    ? <ActivityIndicator color={colors.background} />
                    : <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>Create Venue</Text>}
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
