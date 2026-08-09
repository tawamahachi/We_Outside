/**
 * Tap-a-map coordinate picker.
 *
 * Built for the public partner-onboarding form (`app/partner/[token].tsx`),
 * where the person filling it in knows exactly where their restaurant is but
 * has no idea what its latitude is. Everywhere else in the app a venue's pin is
 * still typed as two numbers (AddVenueWizard, admin/restaurant/[id]) — this is
 * the first surface that needed a real picker.
 *
 * Both platforms go through the shared `MapView` wrapper: native passes onPress
 * straight to react-native-maps, web binds a Leaflet click. The numeric readout
 * stays visible so a mis-tap is obvious before submitting.
 */
import { useState } from 'react';
import { Text, View } from 'react-native';
import { MapView, Marker, type MapPressEvent } from '@/components/MapView';
import { DEFAULT_MAP_REGION } from '@/lib/location-config';
import { sans, mono, RADIUS } from '@/lib/design';
import { useAdminTheme } from '@/components/admin/ui';

export interface LocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (coords: { latitude: number; longitude: number }) => void;
  height?: number;
}

export function LocationPicker({
  latitude,
  longitude,
  onChange,
  height = 280,
}: LocationPickerProps) {
  const { colors } = useAdminTheme();
  const hasPin = latitude !== null && longitude !== null;

  // Region is set once from the initial value and then left alone. Re-centring
  // on every tap would yank the map out from under the finger mid-adjustment.
  const [initialRegion] = useState(() => ({
    ...DEFAULT_MAP_REGION,
    ...(hasPin
      ? { latitude: latitude as number, longitude: longitude as number, latitudeDelta: 0.02, longitudeDelta: 0.02 }
      : {}),
  }));

  function handlePress(e: MapPressEvent) {
    const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
    onChange({ latitude: lat, longitude: lng });
  }

  return (
    <View>
      <View
        style={{
          height,
          overflow: 'hidden',
          borderRadius: RADIUS.soft,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <MapView
          style={{ flex: 1 }}
          initialRegion={initialRegion}
          onPress={handlePress}
        >
          {hasPin ? (
            <Marker
              coordinate={{ latitude: latitude as number, longitude: longitude as number }}
              title="Your venue"
            />
          ) : null}
        </MapView>
      </View>

      <Text
        style={{
          fontFamily: hasPin ? mono : sans,
          color: hasPin ? colors.textPrimary : colors.textSecondary,
          fontSize: 12.5,
          marginTop: 8,
        }}
      >
        {hasPin
          ? `Pin set — ${(latitude as number).toFixed(5)}, ${(longitude as number).toFixed(5)}. Tap again to move it.`
          : 'Tap the map on your venue to drop a pin.'}
      </Text>
    </View>
  );
}
