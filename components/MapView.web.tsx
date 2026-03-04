/**
 * MapView component for WEB platform.
 * Uses Leaflet + OpenStreetMap for an interactive map experience.
 */
import React, { useEffect, useRef, createContext, useContext, useState, useCallback } from 'react';

interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

interface MarkerData {
  id: string;
  coordinate: { latitude: number; longitude: number };
  title?: string;
  description?: string;
  onPress?: () => void;
}

interface MapContextType {
  registerMarker: (data: MarkerData) => void;
  unregisterMarker: (id: string) => void;
}

const MapContext = createContext<MapContextType | null>(null);

let _markerIdCounter = 0;

export function Marker({ coordinate, title, description, onPress }: {
  coordinate: { latitude: number; longitude: number };
  title?: string;
  description?: string;
  children?: React.ReactNode;
  onPress?: () => void;
}) {
  const ctx = useContext(MapContext);
  const idRef = useRef(String(++_markerIdCounter));
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;

  // Stable wrapper that always calls the latest onPress
  const stableOnPress = useCallback(() => {
    onPressRef.current?.();
  }, []);

  useEffect(() => {
    if (!ctx) return;
    const id = idRef.current;
    ctx.registerMarker({ id, coordinate, title, description, onPress: stableOnPress });
    return () => ctx.unregisterMarker(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coordinate.latitude, coordinate.longitude, title, description, stableOnPress]);

  return null;
}

export function Callout({ children }: { onPress?: () => void; tooltip?: boolean; children?: React.ReactNode }) {
  return null;
}

export function MapView({
  style,
  initialRegion,
  region,
  children,
  onRegionChangeComplete,
  userLocation,
  radiusMeters,
}: {
  style?: any;
  initialRegion?: Region;
  region?: Region;
  mapType?: string;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  children?: React.ReactNode;
  onRegionChangeComplete?: (r: Region) => void;
  userLocation?: { latitude: number; longitude: number } | null;
  radiusMeters?: number;
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);
  const markersRef = useRef<Map<string, any>>(new Map());
  const [markersState, setMarkersState] = useState<MarkerData[]>([]);
  const [mapReady, setMapReady] = useState(false);

  const registerMarker = useCallback((data: MarkerData) => {
    setMarkersState(prev => {
      const exists = prev.find(m => m.id === data.id);
      if (exists) return prev.map(m => (m.id === data.id ? data : m));
      return [...prev, data];
    });
  }, []);

  const unregisterMarker = useCallback((id: string) => {
    setMarkersState(prev => prev.filter(m => m.id !== id));
  }, []);

  const center = region ?? initialRegion;

  // Inject Leaflet CSS once
  useEffect(() => {
    if (document.getElementById('leaflet-css')) return;
    const link = document.createElement('link');
    link.id = 'leaflet-css';
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
  }, []);

  // Initialise Leaflet map
  useEffect(() => {
    if (!divRef.current || leafletMapRef.current) return;

    import('leaflet').then((L: any) => {
      if (!divRef.current || leafletMapRef.current) return;

      // Fix default icon paths broken by bundlers
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      leafletRef.current = L;

      const map = L.map(divRef.current, {
        center: center ? [center.latitude, center.longitude] : [-17.8292, 31.0522],
        zoom: 14,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      leafletMapRef.current = map;
      setMapReady(true);
    });

    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pan map when region prop changes
  useEffect(() => {
    if (!mapReady || !leafletMapRef.current || !center) return;
    leafletMapRef.current.setView([center.latitude, center.longitude], undefined, { animate: true });
  }, [center?.latitude, center?.longitude, mapReady]);

  // Sync markers
  useEffect(() => {
    const L = leafletRef.current;
    const map = leafletMapRef.current;
    if (!mapReady || !L || !map) return;

    // Remove stale markers
    markersRef.current.forEach(m => m.remove());
    markersRef.current.clear();

    // Add current markers
    markersState.forEach(data => {
      const marker = L.marker([data.coordinate.latitude, data.coordinate.longitude]).addTo(map);

      const popupContent = document.createElement('div');
      popupContent.style.fontFamily = 'sans-serif';
      popupContent.innerHTML = `
        <b style="font-size:14px">${data.title ?? ''}</b>
        ${data.description ? `<br/><span style="color:#555;font-size:12px">${data.description}</span>` : ''}
      `;

      if (data.onPress) {
        const btn = document.createElement('button');
        btn.textContent = 'Get Meal Combos \u2728';
        btn.style.cssText = 'margin-top:8px;width:100%;padding:6px 12px;border:none;border-radius:8px;background:#13ec5b;color:#193322;font-weight:700;font-size:12px;cursor:pointer;';
        btn.onmouseenter = () => { btn.style.background = '#10d450'; };
        btn.onmouseleave = () => { btn.style.background = '#13ec5b'; };
        btn.onclick = (e) => {
          e.stopPropagation();
          marker.closePopup();
          data.onPress?.();
        };
        popupContent.appendChild(btn);
      }

      marker.bindPopup(popupContent, { minWidth: 160, autoClose: true, closeOnClick: true });

      if (data.onPress) {
        let lastClickTime = 0;
        marker.on('dblclick', (e: any) => {
          // Double-click: close popup and open combo sheet
          e.originalEvent?.preventDefault?.();
          e.originalEvent?.stopPropagation?.();
          marker.closePopup();
          data.onPress?.();
        });
      }
      markersRef.current.set(data.id, marker);
    });
  }, [markersState, mapReady]);

  // User location blue dot + radius circle
  const userLayersRef = useRef<any[]>([]);
  useEffect(() => {
    const L = leafletRef.current;
    const map = leafletMapRef.current;
    if (!mapReady || !L || !map) return;

    // Clear previous user layers
    userLayersRef.current.forEach(layer => map.removeLayer(layer));
    userLayersRef.current = [];

    if (!userLocation) return;

    // Blue dot for user position
    const dot = L.circleMarker([userLocation.latitude, userLocation.longitude], {
      radius: 8,
      fillColor: '#4285F4',
      fillOpacity: 1,
      color: '#ffffff',
      weight: 3,
    }).addTo(map);
    dot.bindTooltip('You are here', { direction: 'top', offset: [0, -10] });
    userLayersRef.current.push(dot);

    // Radius circle
    if (radiusMeters && radiusMeters > 0) {
      const circle = L.circle([userLocation.latitude, userLocation.longitude], {
        radius: radiusMeters,
        fillColor: '#4285F4',
        fillOpacity: 0.08,
        color: '#4285F4',
        weight: 2,
        dashArray: '6 4',
      }).addTo(map);
      userLayersRef.current.push(circle);
    }
  }, [userLocation?.latitude, userLocation?.longitude, radiusMeters, mapReady]);

  // Flatten RN-style `style` prop to a CSS object
  const flatStyle: React.CSSProperties = {};
  const s = Array.isArray(style) ? Object.assign({}, ...style) : (style ?? {});
  if (s.flex) flatStyle.flex = s.flex;
  if (s.width !== undefined) flatStyle.width = s.width;
  if (s.height !== undefined) flatStyle.height = s.height;

  return (
    <MapContext.Provider value={{ registerMarker, unregisterMarker }}>
      <div
        style={{
          ...flatStyle,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          position: 'relative',
        }}
      >
        <div
          ref={divRef}
          style={{ flex: 1, width: '100%', minHeight: 0 }}
        />
      </div>
      {children}
    </MapContext.Provider>
  );
}

export type { Region, MapViewProps as MapPressEvent };
type MapViewProps = Parameters<typeof MapView>[0];
