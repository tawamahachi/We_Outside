/**
 * Address inputs with as-you-type suggestions.
 *
 * Someone types "sam" and wants "Samora Machel Ave, Harare" offered back.
 * Suggestions come from `searchLocations` (Google when a key is configured,
 * otherwise Photon — see lib/location-search.ts) and carry coordinates, so a
 * pick can also fill in a pin or lat/lng fields.
 *
 * Three screens need this and all three style their own input differently
 * (portal `Field`, the consumer tab's `fieldStyle`, the wizard's). So the
 * shared piece is the BEHAVIOUR — `useAddressSuggestions` — plus a themed
 * `<AddressSuggestions>` list to render under whatever input already exists.
 * `AddressField` is just the two glued to the portal `Field`.
 *
 * ponytail: the list renders INLINE below the input rather than as an absolute
 * overlay — an overflowing absolute child gets clipped on Android and inside a
 * ScrollView. Content shifting down for a moment beats a dropdown that is
 * invisible on one platform.
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, type TextInputProps } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { sans, RADIUS } from '@/lib/design';
import { Field, useAdminTheme } from '@/components/admin/ui';
import { searchLocations, type LocationSearchResult } from '@/lib/location-search';

const MIN_QUERY = 3;
const DEBOUNCE_MS = 350;

/** The slice of either theme palette the list needs. */
export interface SuggestionColors {
  surface: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
}

export function useAddressSuggestions(value: string, onChangeText: (next: string) => void) {
  const [results, setResults] = useState<LocationSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  // What the user last accepted. Re-searching it would reopen the list on top
  // of the answer they just chose.
  const settled = useRef<string | null>(null);

  useEffect(() => {
    const query = value.trim();
    if (query.length < MIN_QUERY || query === settled.current) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        setResults(await searchLocations(query, controller.signal));
      } catch {
        setResults([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, DEBOUNCE_MS);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [value]);

  function accept(result: LocationSearchResult, onPick?: (result: LocationSearchResult) => void) {
    settled.current = result.address;
    onChangeText(result.address);
    setResults([]);
    onPick?.(result);
  }

  return { results, searching, accept };
}

export function AddressSuggestions({
  results, searching, colors, onPick,
}: {
  results: LocationSearchResult[];
  searching: boolean;
  colors: SuggestionColors;
  onPick: (result: LocationSearchResult) => void;
}) {
  if (searching && results.length === 0) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingHorizontal: 4 }}>
        <ActivityIndicator size="small" color={colors.textSecondary} />
        <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 12 }}>Looking up addresses…</Text>
      </View>
    );
  }

  if (results.length === 0) return null;

  return (
    <View
      style={{
        marginTop: 8,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.soft,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
    >
      {results.map((result, i) => (
        <Pressable
          key={result.id}
          onPress={() => onPick(result)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 13,
            paddingVertical: 11,
            borderTopWidth: i === 0 ? 0 : 1,
            borderTopColor: colors.border,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <MapPin size={15} color={colors.accent} />
          <Text style={{ flex: 1, fontFamily: sans, color: colors.textPrimary, fontSize: 13.5 }} numberOfLines={2}>
            {result.address}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export interface AddressFieldProps extends Omit<TextInputProps, 'onChange'> {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  /** Fired when a suggestion is tapped — carries the coordinates too. */
  onPick?: (result: LocationSearchResult) => void;
}

/** Portal-styled address input (admin + partner surfaces). */
export function AddressField({ label, value, onChangeText, onPick, ...inputProps }: AddressFieldProps) {
  const { colors, green } = useAdminTheme();
  const { results, searching, accept } = useAddressSuggestions(value, onChangeText);

  return (
    <View>
      <Field
        label={label}
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
        {...inputProps}
      />
      <AddressSuggestions
        results={results}
        searching={searching}
        colors={{ ...colors, surface: colors.surfaceRaised, border: colors.borderStrong, accent: green }}
        onPick={(result) => accept(result, onPick)}
      />
    </View>
  );
}
