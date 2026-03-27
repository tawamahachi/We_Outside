/**
 * MapView component for NATIVE platforms (iOS/Android).
 * Wraps react-native-maps with user location + radius circle support.
 */
import React, { forwardRef } from "react";
import RNMapView, {
  Marker as RNMarker,
  Callout as RNCallout,
  Circle as RNCircle,
} from "react-native-maps";
import type { Region, MapPressEvent } from "react-native-maps";

export { RNMarker as Marker, RNCallout as Callout, RNCircle as Circle };
export type { Region, MapPressEvent };

interface NativeMapViewProps extends React.ComponentProps<typeof RNMapView> {
  userLocation?: { latitude: number; longitude: number } | null;
  radiusMeters?: number;
}

export const MapView = forwardRef<RNMapView, NativeMapViewProps>(
  ({ userLocation, radiusMeters, children, ...rest }, ref) => {
    return (
      <RNMapView
        ref={ref}
        showsUserLocation={!!userLocation}
        showsMyLocationButton={false}
        {...rest}
      >
        {children}
        {userLocation && radiusMeters && radiusMeters > 0 && (
          <RNCircle
            center={userLocation}
            radius={radiusMeters}
            fillColor="rgba(66,133,244,0.08)"
            strokeColor="#4285F4"
            strokeWidth={2}
          />
        )}
      </RNMapView>
    );
  },
);
