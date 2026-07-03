import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Platform, Alert } from 'react-native';
import { Plus, X } from 'lucide-react-native';
import { VIBE_CATEGORIES, VIBES_BY_CATEGORY } from '@/lib/vibes';
import { CUISINE_COUNTRY, ACTIVITY_REGEXES } from '@/lib/venue-tags';
import { addCustomTag, deleteCustomTag, normalizeTagKey, type CustomTag, type TagType } from '@/lib/custom-tags';

/**
 * Shared vibe/cuisine/activity chip picker for the venue tag editors
 * (add-venue-wizard, restaurant/[id]). Renders the fixed taxonomy
 * (lib/vibes.ts / lib/venue-tags.ts) plus any admin-added `custom_tags`,
 * and lets an admin type a brand new tag or remove one they added — built-in
 * tags can't be removed here since venue matching depends on their keys.
 */

const CUISINE_KEYS = Object.keys(CUISINE_COUNTRY);
const ACTIVITY_KEYS = Object.keys(ACTIVITY_REGEXES);
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const showAlert = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}: ${msg}`);
  else Alert.alert(title, msg);
};

const confirmRemove = (label: string, onConfirm: () => void) => {
  const msg = `Remove "${label}" from the tag list? Venues already tagged with it keep it, but it won't be selectable anymore.`;
  if (Platform.OS === 'web') {
    if (window.confirm(msg)) onConfirm();
  } else {
    Alert.alert('Remove tag', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: onConfirm },
    ]);
  }
};

type Option = { key: string; label: string; custom?: CustomTag };

function builtInKeys(type: TagType, category?: string): { key: string; label: string }[] {
  if (type === 'vibe') return VIBES_BY_CATEGORY[category as keyof typeof VIBES_BY_CATEGORY].map((v) => ({ key: v.key, label: v.label }));
  if (type === 'cuisine') return CUISINE_KEYS.map((k) => ({ key: k, label: titleCase(k) }));
  return ACTIVITY_KEYS.map((k) => ({ key: k, label: titleCase(k) }));
}

/** One row of quick-select chips + an inline "add new tag" box. */
function ChipRow({
  options, selected, onToggle, onRemove, onAdd, busy, placeholder, colors,
}: {
  options: Option[];
  selected: string[];
  onToggle: (key: string) => void;
  onRemove: (tag: CustomTag) => void;
  onAdd: (label: string) => void;
  busy: boolean;
  placeholder: string;
  colors: any;
}) {
  const [draft, setDraft] = useState('');

  function submit() {
    const label = draft.trim();
    if (!label) return;
    setDraft('');
    onAdd(label);
  }

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      {options.map((opt) => {
        const on = selected.includes(opt.key);
        return (
          <View key={opt.key} style={{ position: 'relative' }}>
            <TouchableOpacity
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
            {opt.custom ? (
              <TouchableOpacity
                onPress={() => onRemove(opt.custom!)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={{
                  position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 9,
                  backgroundColor: colors.textPrimary, alignItems: 'center', justifyContent: 'center',
                  borderWidth: 1.5, borderColor: colors.background,
                }}
              >
                <X size={10} color={colors.background} />
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={colors.textSemi}
          onSubmitEditing={submit}
          editable={!busy}
          style={{
            backgroundColor: colors.background, color: colors.textPrimary,
            borderColor: colors.border, borderWidth: 1, borderStyle: 'dashed',
            borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, fontSize: 13, minWidth: 110,
          }}
        />
        <TouchableOpacity
          onPress={submit}
          disabled={busy || !draft.trim()}
          style={{
            backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 999,
            width: 30, height: 30, alignItems: 'center', justifyContent: 'center',
            opacity: busy || !draft.trim() ? 0.5 : 1,
          }}
        >
          {busy ? <ActivityIndicator size="small" color={colors.accent} /> : <Plus size={15} color={colors.accent} />}
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function TagPicker({
  type, selected, onToggle, customTags, onCustomTagsChange, colors,
}: {
  type: TagType;
  selected: string[];
  onToggle: (key: string) => void;
  customTags: CustomTag[];
  onCustomTagsChange: (next: CustomTag[]) => void;
  colors: any;
}) {
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const myCustomTags = customTags.filter((t) => t.type === type);

  async function handleAdd(label: string, category: string | undefined, rowKey: string) {
    const key = normalizeTagKey(label);
    const taken =
      builtInKeys(type, category).some((o) => o.key === key) ||
      myCustomTags.some((t) => t.key === key);
    if (taken) { showAlert('Already exists', `"${label}" is already in the list.`); return; }

    setBusyRow(rowKey);
    try {
      const tag = await addCustomTag({ type, label, category });
      onCustomTagsChange([...customTags, tag]);
      onToggle(tag.key);
    } catch (e: any) {
      showAlert('Error adding tag', e.message);
    } finally {
      setBusyRow(null);
    }
  }

  function handleRemove(tag: CustomTag) {
    confirmRemove(tag.label, async () => {
      setBusyRow(tag.category ?? '_flat');
      try {
        await deleteCustomTag(tag.id);
        onCustomTagsChange(customTags.filter((t) => t.id !== tag.id));
      } catch (e: any) {
        showAlert('Error removing tag', e.message);
      } finally {
        setBusyRow(null);
      }
    });
  }

  if (type === 'vibe') {
    return (
      <>
        {VIBE_CATEGORIES.map((cat) => {
          const options: Option[] = [
            ...builtInKeys('vibe', cat.key),
            ...myCustomTags.filter((t) => t.category === cat.key).map((t) => ({ key: t.key, label: t.label, custom: t })),
          ];
          return (
            <View key={cat.key} style={{ marginBottom: 18 }}>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700', marginBottom: 8 }}>
                {cat.label.toUpperCase()} · {cat.blurb}
              </Text>
              <ChipRow
                options={options}
                selected={selected}
                onToggle={onToggle}
                onRemove={handleRemove}
                onAdd={(label) => handleAdd(label, cat.key, cat.key)}
                busy={busyRow === cat.key}
                placeholder="Add vibe…"
                colors={colors}
              />
            </View>
          );
        })}
      </>
    );
  }

  const options: Option[] = [
    ...builtInKeys(type),
    ...myCustomTags.map((t) => ({ key: t.key, label: t.label, custom: t })),
  ];
  return (
    <ChipRow
      options={options}
      selected={selected}
      onToggle={onToggle}
      onRemove={handleRemove}
      onAdd={(label) => handleAdd(label, undefined, '_flat')}
      busy={busyRow === '_flat'}
      placeholder={type === 'cuisine' ? 'Add cuisine…' : 'Add activity…'}
      colors={colors}
    />
  );
}
