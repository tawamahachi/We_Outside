/**
 * MapView component for WEB platform.
 * Uses a simple placeholder since react-native-maps doesn't support web.
 * Could be replaced with a Leaflet or Google Maps JS integration later.
 */
import React from 'react';
import { View, Text } from 'react-native';

interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

interface MapViewProps {
  style?: any;
  initialRegion?: Region;
  mapType?: string;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  children?: React.ReactNode;
}

interface MarkerProps {
  coordinate: { latitude: number; longitude: number };
  title?: string;
  description?: string;
  children?: React.ReactNode;
}

interface CalloutProps {
  onPress?: () => void;
  children?: React.ReactNode;
}

export function MapView({ style, initialRegion, children }: MapViewProps) {
  return (
    <View style={[{ backgroundColor: '#1a2f23', alignItems: 'center', justifyContent: 'center' }, style]}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 32 }}>🗺️</Text>
        <Text style={{ color: '#92c9a4', fontSize: 14, fontWeight: '600' }}>Map View</Text>
        {initialRegion && (
          <Text style={{ color: '#92c9a4', fontSize: 12, opacity: 0.7 }}>
            {initialRegion.latitude.toFixed(4)}, {initialRegion.longitude.toFixed(4)}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

export function Marker({ coordinate, title, description, children }: MarkerProps) {
  // On web, markers are not rendered visually in the placeholder
  return null;
}

export function Callout({ onPress, children }: CalloutProps) {
  return null;
}

export type { Region, MapViewProps as MapPressEvent };
